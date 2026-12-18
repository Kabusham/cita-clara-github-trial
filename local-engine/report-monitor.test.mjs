import test from "node:test";
import assert from "node:assert/strict";
import {ReportMonitor,readPublicReport,fetchPublicIndex,reportCategory,provinceKey,recentlyReported} from "./report-monitor.mjs";
import {createMonitorController} from "./monitor-controller.mjs";
import {INTERVAL_MS} from "./availability-scheduler.mjs";
const criteria={province:"Vizcaya / Bizkaia",office:"Cualquier oficina",procedure:"POLICÍA-TOMA DE HUELLAS (EXPEDICIÓN DE TARJETA) INICIAL, RENOVACIÓN, DUPLICADO Y LEY 14/2013",from:"2026-12-18",to:"2027-01-18",period:"any"};
const office="CNP Comisaría de Bilbao, Calle Ejemplo, 1, Bilbao";
const make=(last,count=1)=>({success:true,data:{updated:"2026-12-18",alerts:{bizkaia:{count,tramites:{huellas:{count,last,offices:{[office]:{count,last}}}}}}}});
const base=Date.parse("2026-12-18T10:00:00Z");
function clock(){
 let now=base,id=0;const jobs=new Map();
 return {now:()=>now,setTimeout(fn,ms){jobs.set(++id,{fn,at:now+ms});return id},clearTimeout(i){jobs.delete(i)},async advance(ms){const end=now+ms;while(true){const next=[...jobs.entries()].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;jobs.delete(next[0]);now=next[1].at;next[1].fn();await new Promise(r=>setImmediate(r))}now=end;await new Promise(r=>setImmediate(r))}};
}
test("maps categories and province aliases; category cannot be inferred from misc",()=>{
 assert.equal(provinceKey(criteria.province),"bizkaia");assert.equal(provinceKey("Balears (Illes)"),"illes-balears");
 assert.equal(reportCategory(criteria.procedure),"huellas");
 assert.equal(reportCategory("Recogida de tarjeta de identidad de extranjero (TIE)"),"tie");
 assert.equal(reportCategory("Autorizaciones de Regreso"),"regreso");assert.equal(reportCategory("POLICÍA-SOLICITUD DE ASILO"),"asilo");
 assert.equal(reportCategory("Certificados y asignación de NIE"),"nie");assert.equal(reportCategory("Certificado concordancia DNI/NIE"),null);
 assert.equal(reportCategory("Reagrupación familiar"),null);
});
test("report is not a slot, office filter never silently broadens",()=>{
 const payload=make("2026-12-18 09:59:00");
 let p=readPublicReport(payload,criteria);assert.equal(p.report.availabilityVerified,false);assert.equal(p.report.stamp,"2026-12-18 09:59:00");assert.deepEqual(p.report.offices,[office]);assert.equal(p.report.date,undefined);
 assert.equal(readPublicReport(payload,{...criteria,office:"Comisaría de Bilbao"}).report.stamp,p.report.stamp);
 assert.equal(readPublicReport(payload,{...criteria,office:"Comisaría de Barakaldo"}).coverage,"NO_OFFICE_DATA");
 assert.equal(readPublicReport(payload,{...criteria,province:"Ceuta"}).coverage,"NO_INDEX_DATA");
 assert.throws(()=>readPublicReport({success:true,data:{updated:"2026-12-18",alerts:{}}},criteria),/UNKNOWN_RESULT/);
 assert.equal(recentlyReported("2026-12-18 04:00:00",base),false);
 assert.equal(recentlyReported("2026-12-18 11:10:00",base),false);
 assert.equal(recentlyReported("2026-12-18 10:59:00",base),true);
});
test("baseline, count-only changes, new timestamp, dedup and old backfill",async()=>{
 const c=clock(),notifications=[];let calls=0;
 const snapshots=[make("2026-12-18 09:59:00",1),make("2026-12-18 09:59:00",2),make("2026-12-18 10:15:00",3),make("2026-12-18 10:15:00",4),make("2026-12-18 09:59:00",8),make("2026-12-18 10:15:00",9)];
 const m=new ReportMonitor({clock:c,load:async()=>snapshots[calls++],notify:s=>notifications.push(s)});
 assert.equal(m.start(criteria).accepted,true);await c.advance(0);
 assert.equal(m.snapshot().lastResult,"BASELINE_SAVED");assert.equal(notifications.length,0);
 await c.advance(INTERVAL_MS);assert.equal(notifications.length,0);
 await c.advance(INTERVAL_MS);assert.equal(notifications.length,1);assert.equal(m.snapshot().detection.stamp,"2026-12-18 10:15:00");
 assert.equal(m.snapshot().slots.length,0);
 await c.advance(INTERVAL_MS*3);assert.equal(notifications.length,1);
 assert.equal(m.snapshot().status,"WAITING");m.stop();await c.advance(INTERVAL_MS*2);assert.equal(calls,6);
});
test("new but stale historical backfill does not notify",async()=>{
 const c=clock(),notices=[];let i=0;
 const m=new ReportMonitor({clock:c,load:async()=>[make("2026-12-18 03:00:00"),make("2026-12-18 04:00:00")][i++],notify:s=>notices.push(s)});
 m.start(criteria);await c.advance(0);await c.advance(INTERVAL_MS);assert.equal(notices.length,0);m.stop();
});
test("one request without identity or criteria; 429 stops polling",async()=>{
 const c=clock();let calls=0;
 const m=new ReportMonitor({clock:c,load:args=>fetchPublicIndex({...args,fetchImpl:async(url,options)=>{
   calls++;assert.equal(url,"https://api.citaex.com/api/availability-index");assert.equal(options.method,"GET");assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");return new Response("",{status:429})
 }})});
 m.start(criteria);await c.advance(0);assert.equal(m.snapshot().status,"ACCESS_REJECTED");await c.advance(INTERVAL_MS*2);assert.equal(calls,1);
});
test("controller rejects identity, supports report job and stop",async()=>{
 const c=clock(),m=new ReportMonitor({clock:c,load:async()=>make("2026-12-18 09:59:00")}),ctl=createMonitorController(m);
 const jobId="12345678-1234-4234-8234-123456789abc";
 assert.equal(ctl.start({jobId,criteria,name:"private"}).http,400);
 assert.equal(ctl.start({jobId,criteria}).http,200);
 await c.advance(0);assert.equal(ctl.snapshot().lastResult,"BASELINE_SAVED");assert.equal(ctl.stop({jobId}).http,200);
});
test("stop during network request discards late reply",async()=>{
 const c=clock();let resolve;const m=new ReportMonitor({clock:c,load:()=>new Promise(r=>{resolve=r})});
 m.start(criteria);await c.advance(0);m.stop();resolve(make("2026-12-18 09:59:00"));await c.advance(0);
 assert.equal(m.snapshot().status,"STOPPED");assert.equal(m.snapshot().detection,null);
});
