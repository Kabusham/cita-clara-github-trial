const test=require("node:test");
const assert=require("node:assert/strict");
const {createDemoAttempt,buildDemoObservation,stageDemoObservation,DEMO_STATES}=require("./observations.js");
const {portalAction}=require("./portal.js");
const {readPreparedProfile}=require("./profile.js");
const recordId="dcd7a141-0199-4bf1-9e90-e1d6a4ed6523",attemptId="8dc4b391-6562-4a7d-9f31-cf9fe9568df3";
const profile={testOnly:true,recordId,nie:"DEMO-NIE",name:"Persona demo",nationality:"España"};
const chosen={nie:profile.nie,name:profile.name,nationality:"ESPANA"};
test("only unchanged demo profile links to a specific attempt",()=>{
  assert.deepEqual(createDemoAttempt(profile,chosen,21,attemptId,100),{recordId,attemptId,tabId:21,at:100});
  assert.equal(createDemoAttempt({...profile,testOnly:false},chosen,21,attemptId),null);
  assert.equal(createDemoAttempt(profile,{...chosen,name:"Another"},21,attemptId),null);
  assert.equal(createDemoAttempt(profile,{...chosen,nationality:"Marruecos"},21,attemptId),null);
  assert.equal(createDemoAttempt({...profile,recordId:"bad"},chosen,21,attemptId),null);
});
test("observation is only for same tab, same demo and recent batch",()=>{
  const a=createDemoAttempt(profile,chosen,21,attemptId,100);
  const result={state:"DEMO_SLOTS_FOUND",demo:true};
  assert.deepEqual(buildDemoObservation(a,result,21,200),{id:attemptId,recordId,state:"DEMO_SLOTS_FOUND",at:200,mode:"DEMO"});
  assert.equal(buildDemoObservation(a,result,22,200),null);
  assert.equal(buildDemoObservation(a,{...result,demo:false},21,200),null);
  assert.equal(buildDemoObservation(a,{state:"NO_SLOTS",demo:true},21,200),null);
  assert.equal(buildDemoObservation(a,result,21,900101),null);
  assert.equal(buildDemoObservation(a,result,21,99),null);
  assert.ok(!JSON.stringify(buildDemoObservation(a,result,21,200)).includes(profile.nie));
});
const routes=["available","empty","error","verification","blocked","unknown"];
function resultPage(path,state,origin="http://127.0.0.1:8765"){
  const marker={dataset:{state},getClientRects:()=>[1]};
  const env={location:{origin,pathname:"/demo-result/"+path},document:{getElementById:id=>id==="cita-clara-offline-demo"?{textContent:"DEMO LOCAL SIN ENVÍO"}:marker}};
  return {env,marker};
}
test("every fixed synthetic outcome is recognized and never writable",()=>{
  routes.forEach((route,i)=>{
    const {env}=resultPage(route,DEMO_STATES[i]);
    assert.deepEqual(portalAction({mode:"inspect"},env),{state:DEMO_STATES[i],fields:[],demo:true});
    assert.equal(portalAction({mode:"fill"},env).state,"REVIEW_MANUALLY");
  });
});
test("fake or mismatching availability marker is not a positive observation",()=>{
  assert.equal(portalAction({mode:"inspect"},resultPage("available","DEMO_NO_SLOTS").env).state,"REVIEW_MANUALLY");
  const p=resultPage("available","DEMO_SLOTS_FOUND");p.marker.hidden=true;
  assert.equal(portalAction({mode:"inspect"},p.env).state,"REVIEW_MANUALLY");
  assert.equal(portalAction({mode:"inspect"},resultPage("available","DEMO_SLOTS_FOUND","https://example.com").env).state,"WRONG_PAGE");
});
test("only exact unlocked local panel stages sanitized result",()=>{
  const input={value:"",dataset:{},dispatchEvent:()=>{input.dataset.accepted="yes"}};
  const workspace={hidden:false};
  const env={location:{origin:"http://127.0.0.1:8765",pathname:"/panel/"},document:{getElementById:id=>id==="workspace"?workspace:input},Event:class{}};
  const now=Date.now(),entry={id:attemptId,recordId,state:"DEMO_NO_SLOTS",at:now,mode:"DEMO",secret:"do not transfer"};
  assert.equal(stageDemoObservation(entry,env).state,"STAGED");
  assert.ok(!input.value.includes("secret"));
  workspace.hidden=true;assert.equal(stageDemoObservation(entry,env).state,"PANEL_LOCKED");
  workspace.hidden=false;env.location.origin="https://kabusham.github.io";assert.equal(stageDemoObservation(entry,env).state,"WRONG_PANEL");
  env.location.origin="http://127.0.0.1:8765";assert.equal(stageDemoObservation({...entry,state:"SLOTS_AVAILABLE"},env).state,"INVALID_OBSERVATION");
});
test("local profile carries opaque record id only when valid",()=>{
  const box={hidden:false,dataset:{preparedAt:String(Date.now()),recordId},getClientRects:()=>[1]};
  const env={location:{origin:"http://127.0.0.1:8765",pathname:"/panel/"},document:{getElementById:id=>id==="prepared-profile"?box:{textContent:id==="prepared-nie"?"DEMO-NIE":"Demo"}}};
  assert.equal(readPreparedProfile(env).profile.recordId,recordId);
  env.location={origin:"https://kabusham.github.io",pathname:"/cita-clara-github-trial/"};
  assert.equal(readPreparedProfile(env).profile.recordId,undefined);
});

test("real observations require real local profile, same official host, same tab, consent and freshness",()=>{
  const {createRealAttempt,buildRealObservation}=require("./observations.js");
  const host="icp.administracionelectronica.gob.es",p={...profile,testOnly:false,realLocal:true};
  const attempt=createRealAttempt(p,chosen,21,attemptId,host,100);
  assert.equal(attempt.mode,"REAL");
  assert.equal(createRealAttempt(profile,chosen,21,attemptId,host,100),null);
  assert.equal(createRealAttempt({...p,realLocal:false},chosen,21,attemptId,host,100),null);
  const result={state:"NO_SLOTS",official:true,demo:false,host};
  assert.equal(buildRealObservation(attempt,result,21,true,101).state,"NO_SLOTS");
  for(const [r,tab,yes,now] of [[result,22,true,101],[result,21,false,101],[result,21,true,900101],[{...result,demo:true},21,true,101],[{...result,official:false},21,true,101],[{...result,host:"example.com"},21,true,101],[{...result,state:"MANUAL_OPTIONS"},21,true,101]]){
    assert.equal(buildRealObservation(attempt,r,tab,yes,now),null);
  }
});
test("real staging is local-only, separates modes, checks pending inbox and strips data",()=>{
  const {stageRealObservation}=require("./observations.js");
  const input={value:"",dataset:{},dispatchEvent:()=>{input.dataset.accepted="yes"}};
  const workspace={hidden:false};
  const env={location:{origin:"http://127.0.0.1:8765",pathname:"/real-panel/"},document:{getElementById:id=>id==="workspace"?workspace:input},Event:class{}};
  const entry={id:attemptId,recordId,state:"NO_SLOTS",at:Date.now(),mode:"REAL",secret:"do not transfer"};
  assert.equal(stageRealObservation(entry,env).state,"STAGED");assert.ok(!input.value.includes("secret"));
  assert.equal(stageRealObservation(entry,env).state,"PANEL_BUSY");
  input.value="";env.location.pathname="/panel/";assert.equal(stageRealObservation(entry,env).state,"WRONG_PANEL");
  env.location.pathname="/real-panel/";assert.equal(stageRealObservation({...entry,mode:"DEMO"},env).state,"INVALID_OBSERVATION");
});
test("Cl@ve signal may be linked and staged as a real conditional observation",()=>{
  const {createRealAttempt,buildRealObservation,stageRealObservation}=require("./observations.js");
  const host="icp.administracionelectronica.gob.es",now=Date.now();
  const a=createRealAttempt({...profile,testOnly:false,realLocal:true},chosen,21,attemptId,host,now);
  const input={value:"",dataset:{},dispatchEvent:()=>{input.dataset.accepted="yes"}};
  const env={location:{origin:"http://127.0.0.1:8765",pathname:"/real-panel/"},document:{getElementById:id=>id==="workspace"?{hidden:false}:input},Event:class{}};
  for(const state of ["CLAVE_SLOTS_INDICATED","NO_SLOTS_WITHOUT_CLAVE"]){
    const entry=buildRealObservation(a,{state,official:true,demo:false,host},21,true,now);
    assert.equal(entry.state,state);
    input.value="";assert.equal(stageRealObservation(entry,env).state,"STAGED");
  }
});
