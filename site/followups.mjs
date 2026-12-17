// Scheduling local reminders only. No portal requests or background booking.
import {realStateLabels} from "./observations.mjs";
export const intervals=Object.freeze([10,15,30,60]);
const reviewStates=new Set(["ERROR_TECNICO","NEEDS_ACTION","ACCESS_REJECTED","REVIEW_MANUALLY","POSSIBLE_SLOTS"]);
const knownTime=(at,now)=>Number.isSafeInteger(at)&&at>=0&&at<=now;
export function latestRealObservation(record,now=Date.now()){
  const items=Array.isArray(record?.observations)?record.observations:[];
  return items.filter(o=>o&&o.mode==="REAL"&&knownTime(o.at,now)&&Object.hasOwn(realStateLabels,o.state)).reduce((latest,o)=>!latest||o.at>latest.at?o:latest,null);
}
export function eligibleFollowup(record){
  return record?.mode==="REAL"&&typeof record.id==="string"&&record.documentType==="NIE"&&!!record.clientName&&!!record.consentAt&&/^[XYZ]\d{7}[A-Z]$/i.test(record.documentNumber||"")&&!!record.nationality;
}
export function configureFollowup(record,enabled,minutes,now=Date.now()){
  if(!eligibleFollowup(record)||!intervals.includes(minutes)||!knownTime(now,now))return null;
  return {...record,followUp:{enabled:enabled===true,minutes,startedAt:now}};
}
export function followupStatus(record,now=Date.now()){
  const setup=record?.followUp;
  if(!eligibleFollowup(record)||!setup||!intervals.includes(setup.minutes)||typeof setup.enabled!=="boolean"||!knownTime(setup.startedAt,now))return null;
  const last=latestRealObservation(record,now);
  const base={record,minutes:setup.minutes,last,startedAt:setup.startedAt};
  if(!setup.enabled)return {...base,state:"PAUSED",dueAt:null};
  // After a verification, error, rejected access or potential positive result,
  // wait for the operator. Explicit reactivation allows a fresh manual check.
  if(last&&last.at>=setup.startedAt&&reviewStates.has(last.state))return {...base,state:"REVIEW",dueAt:null};
  const dueAt=last&&!reviewStates.has(last.state)?Math.max(setup.startedAt,last.at+setup.minutes*60000):setup.startedAt;
  return {...base,state:now>=dueAt?"DUE":"WAITING",dueAt};
}
const rank={REVIEW:0,DUE:1,WAITING:2,PAUSED:3};
export function buildFollowupQueue(records,now=Date.now()){
  return records.map(r=>followupStatus(r,now)).filter(Boolean).sort((a,b)=>rank[a.state]-rank[b.state]||(a.dueAt??a.startedAt)-(b.dueAt??b.startedAt)||a.record.id.localeCompare(b.record.id));
}
export function dueReminderKeys(queue){
  return queue.filter(item=>item.state==="DUE").map(item=>JSON.stringify([item.record.id,item.dueAt,item.startedAt]));
}
