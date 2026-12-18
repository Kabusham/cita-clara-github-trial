import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transition } from "./engine.mjs";
import { ReportMonitor } from "./report-monitor.mjs";
import { createMonitorController } from "./monitor-controller.mjs";
import { notifyDesktop } from "./desktop-alert.mjs";
const PORT=8765, HOST="127.0.0.1", origin="http://"+HOST+":"+PORT;
const token=randomBytes(32).toString("hex");
const monitor=createMonitorController(new ReportMonitor({notify:notifyDesktop}));
const fixtures=[["DEMO-001","Zaragoza","Toma de huellas"],["DEMO-002","Madrid","Recogida de TIE"],["DEMO-003","Valencia","Toma de huellas"]];
let records=fixtures.map(([id,province,procedure])=>({id,province,procedure,state:"READY",archived:false,slots:[]}));
let logs=[];
const today=()=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());return ["year","month","day"].map(type=>parts.find(p=>p.type===type).value).join("-")};
const assets={"/":["index.html","text/html; charset=utf-8"],"/app.js":["app.js","text/javascript; charset=utf-8"],"/style.css":["style.css","text/css; charset=utf-8"],"/panel/":["../site/index.html","text/html; charset=utf-8"],"/panel/index.html":["../site/index.html","text/html; charset=utf-8"],"/panel/app.js":["../site/app.js","text/javascript; charset=utf-8"],"/panel/observations.mjs":["../site/observations.mjs","text/javascript; charset=utf-8"],"/panel/followups.mjs":["../site/followups.mjs","text/javascript; charset=utf-8"],"/panel/monitor.mjs":["../site/monitor.mjs","text/javascript; charset=utf-8"],"/panel/styles.css":["../site/styles.css","text/css; charset=utf-8"],"/panel/oficinas-extranjeria.json":["../site/oficinas-extranjeria.json","application/json; charset=utf-8"],"/demo-form":["demo-form.html","text/html; charset=utf-8"]};
// Exact allow-listed real panel assets. Same server, separate browser vault,
 // no applicant data or observations accepted by any server endpoint.
for(const [route,value] of Object.entries(assets))if(route.startsWith("/panel/"))assets[route.replace("/panel/","/real-panel/")]=value;
const demoResults={
  "/demo-result/available":["DEMO_SLOTS_FOUND","Citas FICTICIAS disponibles","Ejemplo: una cita ficticia a las 09:30. No es una cita real ni reservable."],
  "/demo-result/empty":["DEMO_NO_SLOTS","No hay citas ficticias disponibles","Simulación de ausencia de citas."],
  "/demo-result/error":["DEMO_ERROR","Error técnico simulado","Detén la comprobación."],
  "/demo-result/verification":["DEMO_VERIFICATION","Verificación humana simulada","No se resuelve ninguna verificación."],
  "/demo-result/blocked":["DEMO_BLOCKED","Acceso rechazado simulado","No se reintenta automáticamente."],
  "/demo-result/unknown":["DEMO_UNKNOWN","Respuesta no reconocida (simulación)","Revisa manualmente."]
};
function demoResultHtml([state,title,description]){
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cita Clara — Resultado simulado</title><link rel="stylesheet" href="/style.css"></head><body><header><h1>Resultado de práctica</h1><p id="cita-clara-offline-demo">DEMO LOCAL SIN ENVÍO</p><p>نتيجة وهمية — لا يوجد حجز حقيقي</p></header><main><section><h2 id="cita-clara-demo-result" data-state="${state}">${title}</h2><p>${description}</p><p>Abre Cita Clara y pulsa Inspeccionar página para reconocer el resultado.</p><p><a href="/demo-form">Volver a formulario de práctica</a> · <a href="/panel/">Volver al panel de prueba</a></p></section></main></body></html>`;
}
function send(res,status,value,type="application/json; charset=utf-8",raw=false){res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","Referrer-Policy":"same-origin"});res.end(!raw&&type.startsWith("application/json")?JSON.stringify(value):value)}
function snapshot(){return {mode:"SIMULATION_ONLY",today:today(),records,logs}}
async function readJson(req){let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>4096)throw Error("TOO_LARGE");chunks.push(chunk)}return JSON.parse(Buffer.concat(chunks).toString("utf8"))}
const server=http.createServer(async(req,res)=>{
  try{
    if(req.headers.host!==HOST+":"+PORT)return send(res,403,{error:"INVALID_HOST"});
    if(req.headers.origin&&req.headers.origin!==origin)return send(res,403,{error:"INVALID_ORIGIN"});
    if(req.headers["sec-fetch-site"]==="cross-site")return send(res,403,{error:"CROSS_SITE"});
    if(req.method==="GET"&&Object.hasOwn(demoResults,req.url))return send(res,200,demoResultHtml(demoResults[req.url]),"text/html; charset=utf-8",true);
    if(req.method==="GET"&&Object.hasOwn(assets,req.url)){const [name,type]=assets[req.url];return send(res,200,await readFile(new URL(name,import.meta.url)),type,true)}
    if(req.method==="GET"&&req.url==="/api/session")return send(res,200,{token,...snapshot()});
    if(req.method==="GET"&&req.url==="/api/monitor/session")return send(res,200,{token,monitor:monitor.snapshot()});
    if(req.method==="GET"&&req.url==="/api/monitor/status"){
      if(req.headers["x-cita-token"]!==token)return send(res,403,{error:"SESSION_EXPIRED"});
      return send(res,200,{monitor:monitor.snapshot()});
    }
    const monitorAction=req.method==="POST"&&(req.url==="/api/monitor/start"||req.url==="/api/monitor/stop");
    if(monitorAction){
      if(req.headers.origin!==origin)return send(res,403,{error:"INVALID_ORIGIN"});
      if(req.headers["x-cita-token"]!==token)return send(res,403,{error:"SESSION_EXPIRED"});
      if(req.headers["content-type"]?.split(";")[0].trim().toLowerCase()!=="application/json")return send(res,415,{error:"INVALID_CONTENT_TYPE"});
      const action=await readJson(req);
      const result=req.url.endsWith("/start")?monitor.start(action):monitor.stop(action);
      return send(res,result.http,result.body);
    }
    if(req.method!=="POST"||req.url!=="/api/action")return send(res,404,{error:"NOT_FOUND"});
    if(req.headers.origin!==origin)return send(res,403,{error:"INVALID_ORIGIN"});
    if(req.headers["x-cita-token"]!==token)return send(res,403,{error:"SESSION_EXPIRED"});
    if(req.headers["content-type"]?.split(";")[0].trim().toLowerCase()!=="application/json")return send(res,415,{error:"INVALID_CONTENT_TYPE"});
    const action=await readJson(req);
    if(!action||typeof action!=="object"||Array.isArray(action))return send(res,400,{error:"INVALID_ACTION"});
    const index=records.findIndex(r=>r.id===action.id);
    if(index<0)return send(res,404,{error:"UNKNOWN_DEMO"});
    if(action.type==="test"&&(!action.criteria||!["available","empty","captcha","blocked","timeout","unknown"].includes(action.scenario)))return send(res,400,{error:"INVALID_SCENARIO"});
    const next=transition(records[index],action,today());
    if(next.error)return send(res,400,{error:next.error});
    records[index]=next;
    logs=[{at:new Date().toISOString(),id:next.id,state:next.state},...logs].slice(0,50);
    return send(res,200,snapshot());
  }catch(e){if(!res.headersSent&&!res.destroyed)send(res,400,{error:"INVALID_REQUEST"})}
});
server.on("error",e=>{console.error("No se pudo iniciar el simulador:",e.code||"ERROR");process.exitCode=1});
server.listen(PORT,HOST,()=>console.log("Cita Clara SIMULADOR: "+origin+" (Ctrl+C para cerrar). Sin conexión al portal oficial. Monitor de avisos públicos CitaEx disponible en /real-panel/."));
