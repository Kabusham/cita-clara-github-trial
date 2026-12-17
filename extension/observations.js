"use strict";
const DEMO_STATES=["DEMO_SLOTS_FOUND","DEMO_NO_SLOTS","DEMO_ERROR","DEMO_VERIFICATION","DEMO_BLOCKED","DEMO_UNKNOWN"];
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isRecent=(at,now=Date.now())=>Number.isSafeInteger(at)&&at<=now&&now-at<=900000;
function createDemoAttempt(profile,chosen,tabId,attemptId,now=Date.now()){
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
  if(!profile?.testOnly||!uuidPattern.test(profile.recordId||"")||!uuidPattern.test(attemptId||"")||!Number.isInteger(tabId)||profile.nie!==chosen.nie||profile.name!==chosen.name||!norm(profile.nationality)||norm(profile.nationality)!==norm(chosen.nationality))return null;
  return {recordId:profile.recordId,attemptId,tabId,at:now};
}
function buildDemoObservation(attempt,result,tabId,now=Date.now()){
  if(!attempt||attempt.tabId!==tabId||!isRecent(attempt.at,now)||!uuidPattern.test(attempt.recordId||"")||!uuidPattern.test(attempt.attemptId||"")||result?.demo!==true||!DEMO_STATES.includes(result.state))return null;
  return {id:attempt.attemptId,recordId:attempt.recordId,state:result.state,at:now,mode:"DEMO"};
}
// Executed by the extension solely on an expressly unlocked local panel.
function stageDemoObservation(observation,env=globalThis){
  const u=env.location;
  if(u.origin!=="http://127.0.0.1:8765"||!["/panel/","/panel/index.html"].includes(u.pathname))return {state:"WRONG_PANEL"};
  const doc=env.document,workspace=doc.getElementById("workspace"),input=doc.getElementById("incoming-result");
  if(!workspace||workspace.hidden||!input)return {state:"PANEL_LOCKED"};
  const id=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const now=Date.now();
  if(!observation||observation.mode!=="DEMO"||!id.test(observation.id||"")||!id.test(observation.recordId||"")||!Number.isSafeInteger(observation.at)||observation.at>now||now-observation.at>900000||!["DEMO_SLOTS_FOUND","DEMO_NO_SLOTS","DEMO_ERROR","DEMO_VERIFICATION","DEMO_BLOCKED","DEMO_UNKNOWN"].includes(observation.state))return {state:"INVALID_OBSERVATION"};
  input.value=JSON.stringify({id:observation.id,recordId:observation.recordId,state:observation.state,at:observation.at,mode:"DEMO"});
  delete input.dataset.accepted;
  input.dispatchEvent(new env.Event("input",{bubbles:true}));
  return {state:input.dataset.accepted==="yes"?"STAGED":input.dataset.accepted==="duplicate"?"ALREADY_SAVED":"REJECTED"};
}
if(typeof module!=="undefined")module.exports={DEMO_STATES,isRecent,createDemoAttempt,buildDemoObservation,stageDemoObservation};

// Real and simulated histories use separate panel paths and separate encrypted vaults.
const REAL_STATES=["POSSIBLE_SLOTS","CLAVE_SLOTS_INDICATED","NO_SLOTS_WITHOUT_CLAVE","NO_SLOTS","ERROR_TECNICO","NEEDS_ACTION","ACCESS_REJECTED","REVIEW_MANUALLY"];
const officialHosts=["icp.administracionelectronica.gob.es","citaprevia.administracionelectronica.gob.es"];
function createRealAttempt(profile,chosen,tabId,attemptId,host,now=Date.now()){
  if(profile?.testOnly!==false||profile.realLocal!==true||!officialHosts.includes(host))return null;
  const demo=createDemoAttempt({...profile,testOnly:true},chosen,tabId,attemptId,now);
  return demo?{...demo,host,mode:"REAL"}:null;
}
function buildRealObservation(attempt,result,tabId,confirmed,now=Date.now()){
  if(confirmed!==true||attempt?.mode!=="REAL"||attempt.tabId!==tabId||!isRecent(attempt.at,now)||!uuidPattern.test(attempt.recordId||"")||!uuidPattern.test(attempt.attemptId||"")||result?.official!==true||result.demo!==false||!officialHosts.includes(result.host)||result.host!==attempt.host||!REAL_STATES.includes(result.state))return null;
  return {id:attempt.attemptId,recordId:attempt.recordId,state:result.state,at:now,mode:"REAL"};
}
// Injected into the exact real local panel; no remote transfer and no applicant data.
function stageRealObservation(observation,env=globalThis){
  const u=env.location;
  if(u.origin!=="http://127.0.0.1:8765"||!["/real-panel/","/real-panel/index.html"].includes(u.pathname))return {state:"WRONG_PANEL"};
  const doc=env.document,workspace=doc.getElementById("workspace"),input=doc.getElementById("incoming-result");
  if(!workspace||workspace.hidden||!input)return {state:"PANEL_LOCKED"};
  const id=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,now=Date.now();
  if(!observation||observation.mode!=="REAL"||!id.test(observation.id||"")||!id.test(observation.recordId||"")||!Number.isSafeInteger(observation.at)||observation.at>now||now-observation.at>900000||!["POSSIBLE_SLOTS","CLAVE_SLOTS_INDICATED","NO_SLOTS_WITHOUT_CLAVE","NO_SLOTS","ERROR_TECNICO","NEEDS_ACTION","ACCESS_REJECTED","REVIEW_MANUALLY"].includes(observation.state))return {state:"INVALID_OBSERVATION"};
  if(input.value)return {state:"PANEL_BUSY"};
  input.value=JSON.stringify({id:observation.id,recordId:observation.recordId,state:observation.state,at:observation.at,mode:"REAL"});
  delete input.dataset.accepted;
  input.dispatchEvent(new env.Event("input",{bubbles:true}));
  return {state:input.dataset.accepted==="yes"?"STAGED":input.dataset.accepted==="duplicate"?"ALREADY_SAVED":"REJECTED"};
}
if(typeof module!=="undefined")Object.assign(module.exports,{REAL_STATES,createRealAttempt,buildRealObservation,stageRealObservation});
