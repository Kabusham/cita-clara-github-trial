"use strict";
// One user-authorized real attempt at a time; no portal requests or applicant data.
const WATCH_KEY="citaClaraPassiveWatch",WATCH_PREF="citaClaraPassiveEnabled";
const WATCH_TTL=900000;
const WATCH_RESULTS={
  POSSIBLE_SLOTS:{badge:"!",color:"#167348",title:"Posible cita: revisa la página oficial"},
  CLAVE_SLOTS_INDICATED:{badge:"NO",color:"#9a6608",title:"Sin citas sin Cl@ve; aviso con Cl@ve sin fecha comprobada"},
  NO_SLOTS_WITHOUT_CLAVE:{badge:"NO",color:"#526476",title:"Sin citas sin Cl@ve"},
  NO_SLOTS:{badge:"NO",color:"#526476",title:"Sin citas según la página"},
  ERROR_TECNICO:{badge:"!",color:"#a12d2d",title:"Error técnico: revisión manual"},
  ACCESS_REJECTED:{badge:"!",color:"#a12d2d",title:"Acceso rechazado: revisión manual"},
  NEEDS_ACTION:{badge:"!",color:"#a12d2d",title:"Verificación humana: revisión manual"}
};
const watchHosts=["icp.administracionelectronica.gob.es","citaprevia.administracionelectronica.gob.es"];
const watchUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function makeWatch(attempt,documentId,now=Date.now()){
  if(attempt?.mode!=="REAL"||!Number.isInteger(attempt.tabId)||attempt.tabId<0||!watchHosts.includes(attempt.host)||!watchUuid.test(attempt.attemptId||"")||!Number.isSafeInteger(attempt.at)||attempt.at>now||now-attempt.at>=WATCH_TTL||typeof documentId!=="string"||!documentId)return null;
  return {attemptId:attempt.attemptId,tabId:attempt.tabId,host:attempt.host,at:attempt.at,sourceDocument:documentId};
}
function liveWatch(w,attempt,now=Date.now()){
  const expected=makeWatch(attempt,w?.sourceDocument,now);
  return !!expected&&Object.entries(expected).every(([k,v])=>w[k]===v);
}
function watchURL(url,host){
  try{const u=new URL(url);return u.protocol==="https:"&&u.hostname===host&&watchHosts.includes(host)&&u.port===""&&/^\/icpplus(?:\/|$)/i.test(u.pathname)}catch{return false}
}
function validatedSlots(value){
  if(!Array.isArray(value)||!value.length||value.length>1000)return null;
  const slots=new Map();
  for(const entry of value){
    if(!entry||typeof entry.date!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(entry.date)||typeof entry.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time))return null;
    const date=new Date(entry.date+"T00:00:00Z");
    if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==entry.date)return null;
    slots.set(entry.date+" "+entry.time,{date:entry.date,time:entry.time});
  }
  return [...slots.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,slot])=>slot);
}
function classifyWatch(w,attempt,result,documentId,now=Date.now()){
  if(!liveWatch(w,attempt,now)||w.state||!documentId||documentId===w.sourceDocument||result?.official!==true||result.demo!==false||result.host!==w.host||!Object.hasOwn(WATCH_RESULTS,result.state))return null;
  const slots=result.state==="POSSIBLE_SLOTS"?validatedSlots(result.slots):undefined;
  if(result.state==="POSSIBLE_SLOTS"&&!slots)return null;
  return {...w,state:result.state,resultDocument:documentId,observedAt:now,...(slots?{slots}:{})};
}
if(typeof module!=="undefined")module.exports={WATCH_KEY,WATCH_PREF,WATCH_TTL,WATCH_RESULTS,makeWatch,liveWatch,watchURL,classifyWatch,validatedSlots};
