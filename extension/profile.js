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
  const criteria=realLocal?{province:read("prepared-province"),city:read("prepared-city"),office:read("prepared-office"),procedure:read("prepared-procedure"),anyOffice:box.dataset.anyOffice==="true"}:null;
  const validCriteria=criteria&&["province","city","office","procedure"].every(k=>criteria[k]&&criteria[k].length<=300&&!/[\r\n]/.test(criteria[k]));
  return {state:"PROFILE_READY",profile:{nie,name,nationality,testOnly:local,...((local||realLocal)&&validId?{recordId}:{}),...(realLocal?{realLocal:true}:{}) ,...(validCriteria?{criteria}:{})}};
}
function isFreshProfile(entry,now=Date.now()){
  return !!entry&&typeof entry.at==="number"&&entry.at<=now&&now-entry.at<=(entry.profile?.realLocal===true?600000:300000)&&!!entry.profile;
}
function canUseProfile(profile,demo){return !!profile&&typeof profile.testOnly==="boolean"&&profile.testOnly===Boolean(demo)}
function findNationality(options,value){
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
  if(!norm(value))return -1;
  const matches=options.map((o,i)=>norm(o.label)===norm(value)?i:-1).filter(i=>i>=0);
  return matches.length===1?matches[0]:-1;
}
// Match only visible select choices read from the official page. No fuzzy matches.
// Province aliases are the catalog's explicit slash-separated bilingual names.
function findCriterionSuggestions(fields,criteria){
  if(!criteria)return [];
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ").replace(/\s*([-/,()])\s*/g,"$1");
  const role=f=>{
    const label=norm(f.label);
    if(f.kind!=="select")return null;
    const matches=[["province",/\bprovincias?\b/],["office",/\boficinas?\b/],["procedure",/\btramites?\b/]].filter(([,pattern])=>pattern.test(label));
    return matches.length===1?matches[0][0]:null;
  };
  const out=[];
  for(const key of ["province","office","procedure"]){
    if(!norm(criteria[key]))continue;
    if(key==="office"&&criteria.anyOffice&&norm(criteria.city)!=="cualquier localidad")continue;
    const target=key==="office"&&criteria.anyOffice?"cualquier oficina":norm(criteria[key]);
    const exact=[],aliases=[];
    for(const f of fields.filter(f=>role(f)===key)){
      for(const o of f.options||[]){
        const label=norm(o.label);
        const item={role:key,field:f,option:o};
        if(label===target)exact.push(item);
        else if(key==="province"&&target.split("/").includes(label)&&label)aliases.push(item);
      }
    }
    const matches=exact.length?exact:aliases;
    if(matches.length===1)out.push(matches[0]);
  }
  return out;
}
if(typeof module!=="undefined")module.exports={readPreparedProfile,isFreshProfile,canUseProfile,findNationality,findCriterionSuggestions};
