const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const {WATCH_KEY,WATCH_TTL,makeWatch,liveWatch,classifyWatch,watchURL}=require("./watch.js");
const host="icp.administracionelectronica.gob.es",url="https://"+host+"/icpplus/acCitar";
const attempt={attemptId:"a7d86d00-8d01-4b56-8e3d-b8bf774069dd",recordId:"dcd7a141-0199-4bf1-9e90-e1d6a4ed6523",mode:"REAL",host,tabId:7,at:Date.now()};
const makeResult=state=>({state,official:true,demo:false,host,...(state==="POSSIBLE_SLOTS"?{slots:[{date:"2026-12-21",time:"09:30"}]}:{})});
test("watch only starts for a fresh real attempt and contains no applicant or record details",()=>{
  const watch=makeWatch({...attempt,nie:"SECRET",name:"SECRET"},"source");
  assert.deepEqual(Object.keys(watch).sort(),["at","attemptId","host","sourceDocument","tabId"]);
  assert.equal(liveWatch(watch,attempt),true);
  assert.equal(makeWatch({...attempt,mode:"DEMO"},"source"),null);
  assert.equal(makeWatch(attempt,"source",attempt.at+WATCH_TTL),null);
  assert.equal(liveWatch(watch,{...attempt,tabId:8}),false);
  assert.equal(liveWatch(watch,{...attempt,attemptId:"other"}),false);
  assert.equal(liveWatch(watch,attempt,attempt.at+WATCH_TTL),false);
});
test("readiness requires exact official origin and path; no results from original document or other environments",()=>{
  const w=makeWatch(attempt,"source");
  assert.equal(watchURL(url,host),true);
  for(const u of ["http://"+host+"/icpplus/","https://evil.example/icpplus/","https://"+host+"/other","https://"+host+":444/icpplus/"])assert.equal(watchURL(u,host),false);
  assert.equal(classifyWatch(w,attempt,makeResult("POSSIBLE_SLOTS"),"source"),null);
  assert.equal(classifyWatch(w,attempt,makeResult("NO_SIGNAL"),"result"),null);
  assert.equal(classifyWatch(w,attempt,{...makeResult("POSSIBLE_SLOTS"),demo:true},"result"),null);
  assert.equal(classifyWatch(w,attempt,{...makeResult("POSSIBLE_SLOTS"),host:"wrong"},"result"),null);
  const detected=classifyWatch(w,attempt,makeResult("CLAVE_SLOTS_INDICATED"),"result");
  assert.equal(detected.state,"CLAVE_SLOTS_INDICATED");
  assert.equal(classifyWatch(detected,attempt,makeResult("POSSIBLE_SLOTS"),"result2"),null);
});
function worker(state="POSSIBLE_SLOTS"){
  const data={citaClaraDemoAttempt:{...attempt,at:Date.now()}},hooks={},reads=[],badges=[],notices=[],alarms=[];
  let resultDocument="result",currentTab={url,status:"complete"},fail=false;
  const event=k=>({addListener:f=>hooks[k]=f});
  const api={
    storage:{session:{get:async k=>({[k]:data[k]}),set:async o=>Object.assign(data,JSON.parse(JSON.stringify(o))),remove:async k=>delete data[k]},onChanged:event("storage")},
    tabs:{onUpdated:event("update"),onRemoved:event("remove"),get:async()=>currentTab},
    scripting:{executeScript:async o=>{reads.push(JSON.parse(JSON.stringify(o)));assert.equal(o.func.name,"portalAction");if(fail)throw Error("access revoked");return [{documentId:resultDocument,result:makeResult(state)}]}},
    action:{setBadgeText:async b=>badges.push(b.text),setBadgeBackgroundColor:async()=>{},setTitle:async()=>{}},
    notifications:{create:async(id,o)=>notices.push({id,...o}),clear:async()=>{}},
    alarms:{create:async(name,o)=>alarms.push({name,...o}),clear:async()=>{},onAlarm:event("alarm")}
  };
  let context;
  context=vm.createContext({chrome:api,URL,importScripts:(...names)=>names.forEach(n=>vm.runInContext(fs.readFileSync(path.join(__dirname,n),"utf8"),context))});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"background.js"),"utf8"),context);
  const arm=async()=>{data[WATCH_KEY]=makeWatch(data.citaClaraDemoAttempt,"source");await hooks.storage({[WATCH_KEY]:{newValue:data[WATCH_KEY]}},"session")};
  const page=async (id=7,status="complete",u=url)=>{currentTab={url:u,status};await hooks.update(id,{status},currentTab)};
  return {data,reads,badges,notices,alarms,arm,page,hooks,setDocument:d=>resultDocument=d,fail:()=>fail=true};
}
test("background is dormant before arming, reads only a completed user-opened page and notifies once",async()=>{
  const h=worker();
  await h.page();assert.equal(h.reads.length,0);
  await h.arm();assert.equal(h.alarms.length,1);
  await h.page(8);await h.page(7,"loading");assert.equal(h.reads.length,0);
  await h.page();
  assert.equal(h.reads.length,1);
  assert.deepEqual(h.reads[0].args,[{mode:"observe"}]);
  assert.equal(h.data[WATCH_KEY].state,"POSSIBLE_SLOTS");
  assert.deepEqual(h.badges,["!"]);assert.equal(h.notices.length,1);
  assert.equal(h.notices[0].silent,false);
  assert.ok(h.notices[0].message.includes("2026-12-21 09:30"));
  assert.ok(!JSON.stringify(h.notices).includes(attempt.recordId));
  await h.page();assert.equal(h.notices.length,1);assert.equal(h.reads.length,1);
  await h.page(7,"loading");assert.equal(h.data[WATCH_KEY],undefined);
});
test("negative, conditional and error outcomes never send positive notification",async()=>{
  for(const state of ["NO_SLOTS","NO_SLOTS_WITHOUT_CLAVE","CLAVE_SLOTS_INDICATED","ERROR_TECNICO","NEEDS_ACTION","ACCESS_REJECTED"]){
    const h=worker(state);await h.arm();await h.page();await h.page();
    assert.equal(h.data[WATCH_KEY].state,state);assert.equal(h.notices.length,0);assert.equal(h.reads.length,1);
  }
});
test("unrecognized intermediate screens stay passive and a same-document signal is ignored",async()=>{
  const h=worker("NO_SIGNAL");await h.arm();await h.page();assert.equal(h.data[WATCH_KEY].state,undefined);assert.equal(h.notices.length,0);
  const same=worker();await same.arm();same.setDocument("source");await same.page();assert.equal(same.notices.length,0);
});
test("expired, closed, changed, foreign or inaccessible tab stops the watch",async()=>{
  const expired=worker();await expired.arm();expired.data.citaClaraDemoAttempt.at-=WATCH_TTL+1;await expired.page();assert.equal(expired.reads.length,0);assert.equal(expired.data[WATCH_KEY],undefined);
  const closed=worker();await closed.arm();await closed.hooks.remove(7);assert.equal(closed.data[WATCH_KEY],undefined);
  const foreign=worker();await foreign.arm();await foreign.page(7,"complete","https://example.com/");assert.equal(foreign.reads.length,0);assert.equal(foreign.data[WATCH_KEY],undefined);
  const changed=worker();await changed.arm();delete changed.data.citaClaraDemoAttempt;await changed.hooks.storage({citaClaraDemoAttempt:{oldValue:attempt}},"session");assert.equal(changed.data[WATCH_KEY],undefined);
  const rejected=worker();await rejected.arm();rejected.fail();await rejected.page();assert.equal(rejected.notices.length,0);assert.equal(rejected.data[WATCH_KEY],undefined);
});

test("watch requires normalized date/time evidence and does not retain extra fields",()=>{
  const w=makeWatch(attempt,"source");
  for(const slots of [undefined,[],[{date:"2026-02-31",time:"09:00"}],[{date:"2026-12-21",time:"25:31"}]]){
    assert.equal(classifyWatch(w,attempt,{...makeResult("POSSIBLE_SLOTS"),slots},"result"),null);
  }
  const result=classifyWatch(w,attempt,{...makeResult("POSSIBLE_SLOTS"),slots:[
    {date:"2026-12-21",time:"09:30",name:"PRIVATE"},
    {date:"2026-12-21",time:"09:30",token:"PRIVATE"}
  ]},"result");
  assert.deepEqual(result.slots,[{date:"2026-12-21",time:"09:30"}]);
  assert.ok(!JSON.stringify(result).includes("PRIVATE"));
});
