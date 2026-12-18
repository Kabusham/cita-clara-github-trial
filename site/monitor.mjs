// The server receives search criteria only; customer data stays in the encrypted vault.
const label=s=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=240&&!/[\x00-\x1f\x7f]/.test(s);
const validDate=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s};
export function criteriaForRecord(r,now=Date.now()){
  if(!r||r.mode!=="REAL"||!r.consentAt||!label(r.province)||!label(r.procedure)||!label(r.officeId))return null;
  if(r.officeId==="*"&&r.city!=="Cualquier localidad")return null;
  const office=r.officeId==="*"?"Cualquier oficina":r.office;
  if(!label(office))return null;
  const from=r.from||new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now)),to=r.to||"9999-12-31";
  if(!validDate(from)||!validDate(to)||from>to)return null;
  return {province:r.province,office,procedure:r.procedure,from,to,period:"any"};
}
export function createMonitorClient(fetcher=fetch){
  let token=null;
  async function request(path,body){
    const headers=token?{"X-Cita-Token":token}:{};
    const options={cache:"no-store",credentials:"same-origin",headers,signal:AbortSignal.timeout(8000)};
    if(body!==undefined){options.method="POST";headers["Content-Type"]="application/json";options.body=JSON.stringify(body)}
    const response=await fetcher("/api/monitor/"+path,options);
    const data=await response.json();
    if(data.error==="SESSION_EXPIRED")token=null;
    if(path==="session"&&response.ok)token=data.token;
    return {ok:response.ok,...data,token:undefined};
  }
  async function session(){return request("session")}
  return {session,status:async()=>token?request("status"):session(),
    start:async(jobId,criteria)=>{if(!token)await session();return request("start",{jobId,criteria})},
    stop:async(jobId)=>{if(!token)await session();return request("stop",{jobId})}};
}
