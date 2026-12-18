// Transport for a reviewed, read-only JSON availability feed, if one is identified.
// This is an internal contract, NOT a known API of ICP+. No provider is configured.
// Never send identity data, cookies, credentials, POSTs or redirects.
import {normalizeCriteria} from "./availability-scheduler.mjs";
const MAX_BYTES=128*1024;
const states=new Set(["AVAILABLE","NO_SLOTS","CLAVE_ONLY","ACCESS_REJECTED","NEEDS_ACTION","ERROR_TECNICO","UNKNOWN_RESULT"]);
function approvedURL(value){
  let url;
  try {url=new URL(value)}catch{return null}
  return url.protocol==="https:"&&url.hostname.includes(".")&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&url.pathname!=="/"?url:null;
}
async function boundedJSON(response){
  if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")||"")||!response.body)return null;
  let length=0;
  const reader=response.body.getReader(), chunks=[];
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>MAX_BYTES){await reader.cancel();return null}
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }catch{return null}
  finally{reader.releaseLock()}
}
function equalCriteria(a,b){
  const c=normalizeCriteria(b);
  return !!c&&Object.keys(a).every(k=>a[k]===c[k]);
}
// Explicit configuration in reviewed code only. There is deliberately no built-in
// government URL, discovery from user input, or activation from a browser message.
export function createPublicFeed({sourceId,endpoint,supports,fetchImpl=globalThis.fetch,now=Date.now}={}){
  const base=approvedURL(endpoint);
  if(!base||typeof sourceId!=="string"||!sourceId||typeof supports!=="function"||typeof fetchImpl!=="function")throw TypeError("INVALID_SOURCE");
  const checkedSupports=c=>!!normalizeCriteria(c)&&supports(c)===true;
  return Object.freeze({
    id:sourceId,
    supports:checkedSupports,
    async check(input,{signal}={}){
      const criteria=normalizeCriteria(input);
      if(!criteria||!checkedSupports(criteria))throw TypeError("UNSUPPORTED_CRITERIA");
      const stopped=state=>({sourceId,criteria,withoutDigitalIdentity:true,observedAt:now(),state,slots:[]});
      if(signal?.aborted)return stopped("ERROR_TECNICO");
      const url=new URL(base);
      for(const field of ["province","office","procedure","from","to","period"])url.searchParams.set(field,criteria[field]);
      let response;
      try{
        response=await fetchImpl(url,{method:"GET",redirect:"error",credentials:"omit",cache:"no-store",headers:{Accept:"application/json"},signal});
      }catch{return stopped("ERROR_TECNICO")}
      if(signal?.aborted)return stopped("ERROR_TECNICO");
      if([401,403,429].includes(response.status))return stopped("ACCESS_REJECTED");
      if(response.status!==200)return stopped("ERROR_TECNICO");
      const data=await boundedJSON(response);
      if(!data||!equalCriteria(criteria,data.criteria)||data.withoutDigitalIdentity!==true||!states.has(data.state)||
         !Number.isSafeInteger(data.observedAt)||!Array.isArray(data.slots)||data.slots.length>1000)return stopped("UNKNOWN_RESULT");
      // Strip all non-date fields. The scheduler separately enforces freshness,
      // slot validity, date/period filtering and explicit positive/negative semantics.
      return {sourceId,criteria,withoutDigitalIdentity:true,observedAt:data.observedAt,state:data.state,
        slots:data.slots.map(slot=>({date:slot?.date,time:slot?.time}))};
    }
  });
}
