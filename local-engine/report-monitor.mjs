// Public third-party report monitoring. Never treats historical detections as slots.
// A single GET covers all provinces; no client identity or search criteria leave localhost.
import {normalizeCriteria,INTERVAL_MS} from "./availability-scheduler.mjs";
import {INDEX_URL,INDEX_SOURCE} from "./province-diagnostics.mjs";
const OFFICIAL="https://icp.administracionelectronica.gob.es/icpplus/index.html";
const norm=s=>String(s).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const aliases={"araba-alava":"alava","balears-illes":"illes-balears","guipuzcoa-gipuzkoa":"gipuzkoa","vizcaya-bizkaia":"bizkaia","bizkaia":"bizkaia","vizcaya":"bizkaia","alava":"alava","illes-balears":"illes-balears","guipuzcoa":"gipuzkoa"};
export const provinceKey=s=>{const key=norm(s).replace(/ /g,"-");return aliases[key]||key};
const labelLimit=s=>typeof s==="string"&&s.length>0&&s.length<=500&&!/[\x00-\x1f\x7f]/.test(s);
export function reportCategory(procedure){
  const n=norm(procedure);
  if(/\b(regreso)\b/.test(n))return "regreso";
  if(/\b(asilo|proteccion internacional)\b/.test(n))return "asilo";
  if(/\b(recogida|entrega|entregas)\b/.test(n)&&/\b(tie|tarjeta)\b/.test(n))return "tie";
  if(/\bhuellas?\b|impresiones dactilares/.test(n)||/expedicion (de )?(tie|tarjeta de identidad)/.test(n))return "huellas";
  if(/\bnie\b/.test(n)&&!/concordancia/.test(n))return "nie";
  if(/\binvitacion\b/.test(n))return "invitacion";
  return null; // No guessing from the "otros" category.
}
const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2} (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(s)&&validDate(s.slice(0,10));
const entryValid=e=>e&&Number.isSafeInteger(e.count)&&e.count>0&&timestamp(e.last);
const obj=o=>o&&typeof o==="object"&&!Array.isArray(o);
const MAX=2*1024*1024;
// Do not infer the timestamp zone from the hour histogram. A report must plausibly
// be recent in either UTC or peninsular local time; present the raw provider mark.
export function recentlyReported(mark,now){
  if(!timestamp(mark))return false;
  const raw=Date.parse(mark.replace(" ","T")+"Z");
  const madrid=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  return [raw,raw-3600000,raw-7200000].some(at=>now-at>=0&&now-at<=90*60000&&(at===raw||madrid.format(new Date(at))===mark));
}
// Only exact normalized office names (optionally with CNP prefix) match; no
// widening to the province if no office-level record is available.
const officeKey=s=>norm(s).replace(/^cnp /,"").replace(/^policia nacional /,"").replace(/^comisaria local de /,"comisaria de ").replace(/^comisaria provincial de /,"comisaria de ");
function officeMatches(provider,selected){
  const target=officeKey(selected);
  if(!target||target.length<8)return false;
  return provider.split(",").slice(0,2).some(part=>officeKey(part)===target);
}
export function readPublicReport(payload,criteria){
  const category=reportCategory(criteria.procedure),province=provinceKey(criteria.province);
  if(!category)throw Error("UNSUPPORTED_CRITERIA");
  if(payload?.success!==true||!validDate(payload.data?.updated)||!obj(payload.data.alerts)||
      !Object.keys(payload.data.alerts).length)throw Error("UNKNOWN_RESULT");
  const provinceRow=payload.data.alerts[province];
  if(provinceRow!==undefined&&(!obj(provinceRow)||!obj(provinceRow.tramites)))throw Error("UNKNOWN_RESULT");
  const row=provinceRow?.tramites?.[category];
  if(row===undefined)return {report:null,coverage:"NO_INDEX_DATA",updated:payload.data.updated};
  if(!entryValid(row)||row.last.slice(0,10)>payload.data.updated||!obj(row.offices))throw Error("UNKNOWN_RESULT");
  const offices=Object.entries(row.offices).filter(([name,item])=>labelLimit(name)&&entryValid(item)&&item.last<=row.last);
  const any=criteria.office==="Cualquier oficina";
  const matching=any?offices:offices.filter(([name])=>officeMatches(name,criteria.office));
  if(!any&&!matching.length)return {report:null,coverage:"NO_OFFICE_DATA",updated:payload.data.updated};
  const mark=any?row.last:matching.map(([,e])=>e.last).sort().at(-1);
  const names=matching.filter(([,e])=>e.last===mark).map(([name])=>name).slice(0,12);
  return {coverage:"REPORTED_HISTORY",updated:payload.data.updated,report:{
    stamp:mark,province:criteria.province,category,procedure:criteria.procedure,offices:names,
    source:INDEX_SOURCE,booking:OFFICIAL,classification:"THIRD_PARTY_DETECTION",availabilityVerified:false
  }};
}
export async function fetchPublicIndex({fetchImpl=fetch,signal}={}){
  const response=await fetchImpl(INDEX_URL,{method:"GET",credentials:"omit",redirect:"error",cache:"no-store",headers:{Accept:"application/json"},signal});
  if([401,403,429].includes(response.status))throw Error("ACCESS_REJECTED");
  if(response.status!==200||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")||"")||!response.body)throw Error("ERROR_TECNICO");
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();throw Error("UNKNOWN_RESULT")}chunks.push(Buffer.from(value))}
    try{return JSON.parse(Buffer.concat(chunks).toString("utf8"))}catch{throw Error("UNKNOWN_RESULT")}
  }finally{reader.releaseLock()}
}
const errors=new Set(["ACCESS_REJECTED","UNKNOWN_RESULT","ERROR_TECNICO"]);
export class ReportMonitor{
  #load;#clock;#notify;#timer;#abort;#inFlight=false;#generation=0;#lastStart=null;#baseline=false;#highWater=null;#criteria;
  #state={status:"STOPPED",lastCheckedAt:null,nextCheckAt:null,slots:[],detection:null,coverage:null,sourceUpdated:null,lastResult:null};
  constructor({load=fetchPublicIndex,clock={now:Date.now,setTimeout,clearTimeout},notify=()=>{}}={}){this.#load=load;this.#clock=clock;this.#notify=notify}
  get sourceReady(){return true}
  snapshot(){return structuredClone({...this.#state,feedKind:"THIRD_PARTY_REPORTS",source:INDEX_SOURCE})}
  start(input){
    const c=normalizeCriteria(input);
    if(!c||!reportCategory(c.procedure))return {accepted:false,reason:"UNSUPPORTED_CRITERIA"};
    if(this.#inFlight||this.#state.status==="WAITING")return {accepted:false,reason:"ALREADY_RUNNING"};
    this.#criteria=c;this.#baseline=false;this.#highWater=null;
    const generation=++this.#generation,now=this.#clock.now(),earliest=this.#lastStart===null?now:Math.max(now,this.#lastStart+INTERVAL_MS);
    this.#state={status:"WAITING",lastCheckedAt:null,nextCheckAt:earliest,slots:[],detection:null,coverage:null,sourceUpdated:null,lastResult:"BASELINE_PENDING"};
    this.#schedule(earliest,generation);return {accepted:true};
  }
  #schedule(when,generation){this.#timer=this.#clock.setTimeout(()=>{this.#timer=undefined;void this.#run(generation)},Math.max(0,when-this.#clock.now()))}
  stop(){++this.#generation;if(this.#timer!==undefined)this.#clock.clearTimeout(this.#timer);this.#timer=undefined;this.#abort?.abort();this.#state={...this.#state,status:"STOPPED",nextCheckAt:null,detection:null};return this.snapshot()}
  async #run(generation){
    if(generation!==this.#generation||this.#inFlight)return;
    const start=this.#clock.now();
    if(this.#state.nextCheckAt>start){this.#schedule(this.#state.nextCheckAt,generation);return}
    this.#inFlight=true;this.#lastStart=start;this.#state={...this.#state,status:"CHECKING",nextCheckAt:null};
    const abort=new AbortController();this.#abort=abort;let timeout=false;
    const timer=this.#clock.setTimeout(()=>{timeout=true;abort.abort();if(generation===this.#generation)this.#state={...this.#state,status:"ERROR_TECNICO",nextCheckAt:null,lastResult:"TIMEOUT"}},20000);
    let parsed,error;
    try{parsed=readPublicReport(await this.#load({signal:abort.signal}),this.#criteria)}catch(e){error=errors.has(e?.message)?e.message:"ERROR_TECNICO"}
    finally{this.#clock.clearTimeout(timer);this.#inFlight=false;this.#abort=undefined}
    if(generation!==this.#generation||timeout)return;
    const now=this.#clock.now();
    if(error){this.#state={...this.#state,status:error,lastCheckedAt:now,nextCheckAt:null,lastResult:error};return}
    let report=null;
    const mark=parsed.report?.stamp;
    // First valid read establishes an initial baseline; counter changes are irrelevant.
    if(this.#baseline&&mark&&(!this.#highWater||mark>this.#highWater)&&recentlyReported(mark,now))report=parsed.report;
    if(mark&&(!this.#highWater||mark>this.#highWater))this.#highWater=mark;
    const lastResult=!this.#baseline?"BASELINE_SAVED":report?"NEW_REPORT":"NO_NEW_REPORT";
    this.#baseline=true;
    this.#state={...this.#state,status:"WAITING",lastCheckedAt:now,nextCheckAt:now+INTERVAL_MS,coverage:parsed.coverage,sourceUpdated:parsed.updated,lastResult,
      detection:report?{...report,id:report.category+"|"+report.stamp,receivedAt:now}:this.#state.detection};
    this.#schedule(this.#state.nextCheckAt,generation);
    if(report){try{await this.#notify(this.snapshot())}catch{}}
  }
}
