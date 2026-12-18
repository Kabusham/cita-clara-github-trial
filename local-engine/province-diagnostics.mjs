// Independent diagnostic: CitaEx's public historical index, not ICP+ availability.
// Never use this output as AVAILABLE, NO_SLOTS, or to send an availability alarm.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
export const INDEX_URL="https://api.citaex.com/api/availability-index";
export const INDEX_SOURCE="https://citaex.com/disponibilidad-citas";
const LIMIT=2*1024*1024;
const slug=s=>String(s).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const aliases={"araba-alava":"alava","balears-illes":"illes-balears","guipuzcoa-gipuzkoa":"gipuzkoa","vizcaya-bizkaia":"bizkaia","la-rioja":"la-rioja"};
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(s)&&date(s.slice(0,10));
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
const supported=new Set(["huellas","tie","nie","asilo","regreso","invitacion","otros"]);
export function rankHistoricalProvinces(payload,provinces,procedure="huellas"){
  if(payload?.success!==true||!date(payload.data?.updated)||!payload.data?.alerts||typeof payload.data.alerts!=="object"||Array.isArray(payload.data.alerts)||!supported.has(procedure))throw Error("UNRECOGNIZED_INDEX");
  const rows=provinces.map(p=>{
    if(typeof p.name!=="string")throw Error("INVALID_DIRECTORY");
    const key=slug(p.name),province=payload.data.alerts[aliases[key]||key],entry=province?.tramites?.[procedure];
    const valid=entry&&validCount(entry.count)&&entry.count>0&&timestamp(entry.last)&&entry.last.slice(0,10)<=payload.data.updated;
    // A lack of data is UNKNOWN, not proof of no free appointments.
    return {province:p.name,procedure,reportedDetections:valid?entry.count:null,lastReportedDetection:valid?entry.last:null,
      classification:valid?"HISTORICAL_DETECTION":"NO_INDEX_DATA",availabilityVerified:false};
  });
  rows.sort((a,b)=>(b.lastReportedDetection||"").localeCompare(a.lastReportedDetection||"")||(b.reportedDetections||0)-(a.reportedDetections||0)||a.province.localeCompare(b.province,"es"));
  return {classification:"HISTORICAL_INDEX",source:INDEX_SOURCE,updated:payload.data.updated,procedure,provinceCount:rows.length,availabilityVerified:false,rows};
}
export async function fetchProvinceDiagnostics({provinces,procedure="huellas",fetchImpl=fetch,signal=AbortSignal.timeout(15000)}={}){
  // One read covers all provinces; no identity, query string, cookies, or repeat on error.
  const response=await fetchImpl(INDEX_URL,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal});
  if([401,403,429].includes(response.status))throw Error("INDEX_ACCESS_REJECTED");
  if(response.status!==200||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")||"")||!response.body)throw Error("INDEX_UNAVAILABLE");
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>LIMIT){await reader.cancel();throw Error("INDEX_TOO_LARGE")}
      chunks.push(Buffer.from(value));
    }
  }finally{reader.releaseLock()}
  return rankHistoricalProvinces(JSON.parse(Buffer.concat(chunks).toString("utf8")),provinces,procedure);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const directory=JSON.parse(await readFile(new URL("../site/oficinas-extranjeria.json",import.meta.url),"utf8"));
    const result=await fetchProvinceDiagnostics({provinces:directory.provinces,procedure:process.argv[2]||"huellas"});
    console.log(JSON.stringify(result,null,2));
  }catch(error){console.error("Diagnóstico no disponible:",error.message);process.exitCode=1}
}
