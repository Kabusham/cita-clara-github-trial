import test from "node:test";
import assert from "node:assert/strict";
import {AvailabilityScheduler,createProductionScheduler,normalizeCriteria,classifyReply,INTERVAL_MS} from "./availability-scheduler.mjs";
const initial=Date.parse("2026-12-18T09:00:00+01:00");
const criteria={province:"Zaragoza",office:"Cualquier oficina",procedure:"Toma de huellas",from:"2026-12-18",to:"2027-01-18",period:"any"};
function fakeClock(){
  let now=initial,id=0;const tasks=new Map();
  return {now:()=>now,setTimeout:(fn,delay)=>{tasks.set(++id,{fn,at:now+delay});return id;},clearTimeout:id=>tasks.delete(id),
    count:()=>tasks.size,async advance(ms){const end=now+ms;while(true){const next=[...tasks].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [k,v]=next;tasks.delete(k);now=v.at;v.fn();await Promise.resolve();await Promise.resolve();await Promise.resolve();}now=end;}};
}
function fixture(state,clock,fields={}){
  return {sourceId:"test-fixture",criteria,withoutDigitalIdentity:true,observedAt:clock.now(),state,slots:[],...fields};
}
function setup(responses){
  const clock=fakeClock(),calls=[],alerts=[];
  const source={id:"test-fixture",supports:()=>true,check:(c,ctx)=>{calls.push({c,ctx,at:clock.now()});const reply=responses.shift();return typeof reply==="function"?reply(clock,c,ctx):Promise.resolve(fixture(reply,clock));}};
  return {clock,calls,alerts,scheduler:new AvailabilityScheduler({source,clock,notify:s=>alerts.push(s)})};
}
test("production has no source, never starts a timer or emits a notification",()=>{
  let notified=false;const s=createProductionScheduler({notify:()=>notified=true});
  assert.deepEqual(s.start(criteria),{accepted:false,reason:"SOURCE_UNAVAILABLE"});
  assert.equal(s.snapshot().status,"SOURCE_UNAVAILABLE");assert.equal(s.snapshot().nextCheckAt,null);assert.equal(notified,false);
});
test("reject personal or unknown fields and malformed dates",()=>{
  assert.equal(normalizeCriteria({...criteria,nie:"example"}),null);
  assert.equal(normalizeCriteria({...criteria,from:"2026-02-30"}),null);
  assert.equal(normalizeCriteria({...criteria,to:"2025-01-01"}),null);
  assert.ok(normalizeCriteria(criteria));
});
test("unsupported criteria fail before invoking adapter",()=>{
  const clock=fakeClock();const s=new AvailabilityScheduler({clock,source:{id:"test-fixture",supports:()=>false,check:()=>assert.fail()}});
  assert.equal(s.start(criteria).reason,"SOURCE_UNAVAILABLE");assert.equal(clock.count(),0);
});
test("negative results schedule actual adapter calls no earlier than every ten minutes",async()=>{
  const {scheduler:s,clock,calls,alerts}=setup(["NO_SLOTS","CLAVE_ONLY","NO_SLOTS"]);
  assert.equal(s.start(criteria).accepted,true);
  await clock.advance(0);assert.equal(calls.length,1);assert.equal(s.snapshot().lastResult,"NO_SLOTS_WITHOUT_CLAVE");
  await clock.advance(INTERVAL_MS-1);assert.equal(calls.length,1);
  await clock.advance(1);assert.equal(calls.length,2);
  await clock.advance(INTERVAL_MS);assert.equal(calls.length,3);
  assert.deepEqual(calls.map(x=>x.at),[initial,initial+INTERVAL_MS,initial+2*INTERVAL_MS]);assert.equal(alerts.length,0);
  s.stop();await clock.advance(2*INTERVAL_MS);assert.equal(calls.length,3);
});
test("positive matching evidence stops polling and emits one notification",async()=>{
  const {scheduler:s,clock,calls,alerts}=setup(["NO_SLOTS",c=>fixture("AVAILABLE",c,{slots:[{date:"2026-12-19",time:"09:30"},{date:"2026-12-19",time:"09:30"}]})]);
  s.start(criteria);await clock.advance(0);await clock.advance(INTERVAL_MS);
  assert.equal(s.snapshot().status,"POSSIBLE_SLOTS");assert.equal(alerts.length,1);assert.deepEqual(alerts[0].slots,[{date:"2026-12-19",time:"09:30"}]);
  await clock.advance(2*INTERVAL_MS);assert.equal(calls.length,2);assert.equal(alerts.length,1);
});
test("nonmatching dates and expired same-day slots do not cause false alarms",async()=>{
  const c={...criteria,period:"morning"},clock=fakeClock();
  const reply=fixture("AVAILABLE",clock,{criteria:c,slots:[{date:"2026-12-18",time:"08:30"},{date:"2026-12-19",time:"15:30"},{date:"2027-01-19",time:"09:30"}]});
  assert.deepEqual(classifyReply(reply,c,"test-fixture",initial,initial),{state:"NO_MATCHING_SLOTS",slots:[]});
});
for(const state of ["ACCESS_REJECTED","NEEDS_ACTION","ERROR_TECNICO","UNKNOWN_RESULT"]){
  test(state+" stops without retry or alert",async()=>{
    const {scheduler:s,clock,calls,alerts}=setup([state]);s.start(criteria);await clock.advance(0);await clock.advance(2*INTERVAL_MS);
    assert.equal(s.snapshot().status,state);assert.equal(calls.length,1);assert.equal(alerts.length,0);assert.equal(clock.count(),0);
  });
}
test("reject stale, mismatched source, mismatched criteria, unclear identification or malformed slots",()=>{
  const clock=fakeClock();
  for(const field of [{observedAt:initial-1},{sourceId:"other"},{criteria:{...criteria,office:"Otra"}},{withoutDigitalIdentity:false},{slots:[{date:"2026-02-30",time:"09:00"}]},{slots:[]}]){
    const reply=fixture("AVAILABLE",clock,{slots:[{date:"2026-12-19",time:"09:30"}],...field});
    assert.equal(classifyReply(reply,criteria,"test-fixture",initial,initial).state,"UNKNOWN_RESULT");
  }
});
test("stop aborts pending adapter and ignores late positive result",async()=>{
  let resolve;const pending=new Promise(r=>resolve=r);
  const {scheduler:s,clock,calls,alerts}=setup([()=>pending]);
  s.start(criteria);await clock.advance(0);assert.equal(s.start(criteria).reason,"ALREADY_RUNNING");
  s.stop();assert.equal(calls[0].ctx.signal.aborted,true);assert.equal(s.start(criteria).reason,"ALREADY_RUNNING");
  resolve(fixture("AVAILABLE",clock,{slots:[{date:"2026-12-19",time:"09:30"}]}));await clock.advance(0);
  assert.equal(s.snapshot().status,"STOPPED");assert.equal(alerts.length,0);assert.equal(clock.count(),0);
});
test("timeout pauses, aborts, and cannot overlap an adapter that ignores cancellation",async()=>{
  let resolve;const pending=new Promise(r=>resolve=r);
  const {scheduler:s,clock,calls,alerts}=setup([()=>pending]);s.start(criteria);await clock.advance(0);await clock.advance(45_000);
  assert.equal(s.snapshot().status,"ERROR_TECNICO");assert.equal(calls[0].ctx.signal.aborted,true);
  assert.equal(s.start(criteria).reason,"ALREADY_RUNNING");
  resolve(fixture("AVAILABLE",clock,{slots:[{date:"2026-12-19",time:"09:30"}]}));await clock.advance(0);await clock.advance(2*INTERVAL_MS);
  assert.equal(calls.length,1);assert.equal(alerts.length,0);
});
test("manual restart cannot shorten global interval",async()=>{
  const {scheduler:s,clock,calls}=setup(["NEEDS_ACTION","NO_SLOTS"]);s.start(criteria);await clock.advance(0);
  s.start(criteria);await clock.advance(INTERVAL_MS-1);assert.equal(calls.length,1);await clock.advance(1);assert.equal(calls.length,2);s.stop();
});
