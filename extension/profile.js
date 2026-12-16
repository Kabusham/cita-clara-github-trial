"use strict";
// Runs only after the user presses Importar ficha del panel in the popup.
function readPreparedProfile(env=globalThis){
  const u=env.location;
  const local=u.origin==="http://127.0.0.1:8765"&&["/panel/","/panel/index.html"].includes(u.pathname);
  const realLocal=u.origin==="http://127.0.0.1:8765"&&["/real-panel/","/real-panel/index.html"].includes(u.pathname);
  const pages=u.origin==="https://kabusham.github.io"&&["/cita-clara-github-trial/","/cita-clara-github-trial/index.html"].includes(u.pathname);
  if(!local&&!realLocal&&!pages)return {state:"WRONG_PANEL"};
  const doc=env.document, box=doc.getElementById("prepared-profile");
  const now=Date.now(), preparedAt=Number(box?.dataset.preparedAt);
  if(!box||box.hidden||!box.getClientRects().length||!Number.isFinite(preparedAt)||preparedAt>now||now-preparedAt>120000)return {state:"NO_PROFILE"};
  const read=id=>doc.getElementById(id)?.textContent.trim()||"";
  const nie=read("prepared-nie"),name=read("prepared-name"),nationality=read("prepared-nationality");
  if(!nie||nie.length>30||!name||name.length>200||nationality.length>100||[nie,name,nationality].some(s=>/[\r\n]/.test(s)))return {state:"INVALID_PROFILE"};
  const recordId=box.dataset.recordId;
  const validId=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordId||"");
  if(realLocal&&(!validId||!/^[XYZ]\d{7}[A-Z]$/i.test(nie)||!nationality))return {state:"INVALID_PROFILE"};
  return {state:"PROFILE_READY",profile:{nie,name,nationality,testOnly:local,...((local||realLocal)&&validId?{recordId}:{}),...(realLocal?{realLocal:true}:{})}};
}
function isFreshProfile(entry,now=Date.now()){
  return !!entry&&typeof entry.at==="number"&&entry.at<=now&&now-entry.at<=300000&&!!entry.profile;
}
function canUseProfile(profile,demo){return !!profile&&typeof profile.testOnly==="boolean"&&profile.testOnly===Boolean(demo)}
function findNationality(options,value){
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
  if(!norm(value))return -1;
  const matches=options.map((o,i)=>norm(o.label)===norm(value)?i:-1).filter(i=>i>=0);
  return matches.length===1?matches[0]:-1;
}
if(typeof module!=="undefined")module.exports={readPreparedProfile,isFreshProfile,canUseProfile,findNationality};
