import test from "node:test";
import assert from "node:assert/strict";
import {configureFollowup,latestRealObservation,followupStatus,buildFollowupQueue,dueReminderKeys} from "./followups.mjs";
const now=Date.UTC(2026,11,17,22,0),min=60000;
const record={id:"synthetic-A",mode:"REAL",documentType:"NIE",documentNumber:"X0000000T",nationality:"Marruecos",clientName:"Persona ficticia",consentAt:"2026-12-17"};
const observed=(r,state,at,mode="REAL")=>({...r,observations:[...(r.observations||[]),{id:"synthetic",state,at,mode}]});
test("followup requires explicit activation, an eligible real local record and a supported interval",()=>{
  assert.equal(followupStatus(record,now),null);
  for(const r of [{...record,mode:"DEMO"},{...record,consentAt:null},{...record,documentType:"Pasaporte"}])assert.equal(configureFollowup(r,true,10,now),null);
  assert.equal(configureFollowup(record,true,1,now),null);
  const enabled=configureFollowup(record,true,10,now);
  assert.equal(record.followUp,undefined);
  assert.equal(followupStatus(enabled,now).state,"DUE");
});
test("a saved manual observation starts the next ten-minute interval",()=>{
  const enabled=configureFollowup(record,true,10,now);
  const checked=observed(enabled,"NO_SLOTS_WITHOUT_CLAVE",now+min);
  assert.equal(followupStatus(checked,now+min).state,"WAITING");
  assert.equal(followupStatus(checked,now+min).dueAt,now+11*min);
  assert.equal(followupStatus(checked,now+11*min).state,"DUE");
  assert.equal(followupStatus(checked,now+30*min).dueAt,now+11*min);
});
test("prior recent result is respected; old or never-checked records are immediately due",()=>{
  const recent=configureFollowup(observed(record,"NO_SLOTS",now-2*min),true,15,now);
  assert.equal(followupStatus(recent,now).dueAt,now+13*min);
  const old=configureFollowup(observed(record,"NO_SLOTS",now-60*min),true,15,now);
  assert.equal(followupStatus(old,now).state,"DUE");
});
test("Cl@ve notice counts only as lack of unauthenticated slots, not a positive alert",()=>{
  const enabled=configureFollowup(record,true,10,now);
  const checked=observed(enabled,"CLAVE_SLOTS_INDICATED",now+min);
  const state=followupStatus(checked,now+min);
  assert.equal(state.state,"WAITING");
  assert.equal(state.last.state,"CLAVE_SLOTS_INDICATED");
  assert.deepEqual(dueReminderKeys([state]),[]);
});
test("errors, verification, rejected access, unknown and positive candidate suspend reminders until manual reactivation",()=>{
  for(const state of ["ERROR_TECNICO","NEEDS_ACTION","ACCESS_REJECTED","REVIEW_MANUALLY","POSSIBLE_SLOTS"]){
    const checked=observed(configureFollowup(record,true,10,now),state,now+min);
    assert.equal(followupStatus(checked,now+100*min).state,"REVIEW");
    assert.deepEqual(dueReminderKeys(buildFollowupQueue([checked],now+100*min)),[]);
    const resumed=configureFollowup(checked,true,10,now+100*min);
    assert.equal(followupStatus(resumed,now+100*min).state,"DUE");
  }
});
test("latest observation ignores fictional, unknown or future entries and is ordered by actual timestamp",()=>{
  let r=observed(record,"NO_SLOTS",now-2*min);
  r=observed(r,"CLAVE_SLOTS_INDICATED",now-min);
  r=observed(r,"NO_SLOTS",now-3*min);
  r=observed(r,"POSSIBLE_SLOTS",now,"DEMO");
  r=observed(r,"POSSIBLE_SLOTS",now+min);
  r=observed(r,"INVENTED",now);
  assert.equal(latestRealObservation(r,now).state,"CLAVE_SLOTS_INDICATED");
});
test("queue prioritizes review, due, waiting, paused; one key per outstanding reminder cycle",()=>{
  const start=(id)=>configureFollowup({...record,id},true,10,now);
  const list=[configureFollowup(start("paused"),false,10,now),observed(start("wait"),"NO_SLOTS",now+min),start("due"),observed(start("review"),"ACCESS_REJECTED",now+min)];
  const q=buildFollowupQueue(list,now+min);
  assert.deepEqual(q.map(item=>item.state),["REVIEW","DUE","WAITING","PAUSED"]);
  assert.deepEqual(dueReminderKeys(q),[JSON.stringify(["due",now,now])]);
  assert.deepEqual(dueReminderKeys(buildFollowupQueue(list,now+2*min)),dueReminderKeys(q));
  const resumed=configureFollowup(list[2],true,10,now+2*min);
  assert.notDeepEqual(dueReminderKeys(buildFollowupQueue([resumed],now+2*min)),dueReminderKeys(q));
});
