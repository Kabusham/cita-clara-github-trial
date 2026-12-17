const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const recordId="dcd7a141-0199-4bf1-9e90-e1d6a4ed6523";
function harness(real=false,initial=null){
  const nodes={};
  function el(){return {value:"",textContent:"",checked:false,hidden:false,dataset:{},children:[],listeners:{},addEventListener(k,f){this.listeners[k]=f},replaceChildren(){this.children=[];this.value=""},append(o){if(!this.children.length)this.value=o.value;this.children.push(o)}}}
  const html=fs.readFileSync(path.join(__dirname,"popup.html"),"utf8");
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))nodes[id]=el();
  const data=initial?.data?JSON.parse(JSON.stringify(initial.data)):{};let active=initial?.active??{id:1,mode:"panel"},staged=null,filled=[],opened=[],focused=[],stageState="STAGED",tones=0,peaks=[],closed=0;
  const host="icp.administracionelectronica.gob.es",profile=real?{nie:"X0000000T",name:"Persona de prueba",nationality:"Marruecos",testOnly:false,realLocal:true,recordId,criteria:{province:"Vizcaya / Bizkaia",city:"Cualquier localidad",office:"Cualquier oficina (1)",procedure:"POLICÍA - TOMA DE HUELLAS",anyOffice:true}}:{nie:"DEMO-NIE",name:"Persona demo",nationality:"Marruecos",testOnly:true,recordId};
  const fields={nie:{index:0,label:"NIE",kind:"text"},name:{index:1,label:"Nombre y apellidos",kind:"text"},nationality:{index:2,label:"País de nacionalidad",kind:"select",options:[{index:1,label:"Marruecos"}]}};
  class AudioContext{
    constructor(){this.currentTime=0;this.destination={}}
    async resume(){}
    async close(){closed++}
    createOscillator(){return {frequency:{},connect(){},start(){tones++},stop(){}}}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(value){peaks.push(value)}},connect(){}}}
  }
  const ctx=vm.createContext({document:{getElementById:id=>nodes[id],createElement:el},crypto,AudioContext,chrome:{
    storage:{session:{get:async k=>({[k]:data[k]}),set:async o=>Object.assign(data,JSON.parse(JSON.stringify(o))),remove:async k=>{for(const key of [].concat(k))delete data[key]}}},
    tabs:{query:async()=>[{id:active.id}],create:async o=>opened.push(JSON.parse(JSON.stringify(o))),update:async(id,o)=>focused.push({id,...o})},
    scripting:{executeScript:async({target,func,args})=>{
      if(func.name==="stageDemoObservation"||func.name==="stageRealObservation"){
        if(target.tabId!==active.id){assert.equal(target.tabId,1);assert.deepEqual(Array.from(target.documentIds),["panel-document"])}
        if(stageState==="PERMISSION_REVOKED")throw Error("Cannot access tab");
        if(stageState==="STAGED")staged=JSON.parse(JSON.stringify(args[0]));
        return [{result:{state:stageState}}];
      }
      assert.equal(target.tabId,active.id);
      if(func.name==="readPreparedProfile")return [{documentId:"panel-document",result:active.mode==="panel"?{state:"PROFILE_READY",profile}:{state:"WRONG_PANEL"}}];
      if(args[0].mode==="fill_batch"){
        assert.equal(args[0].confirmed,true);
        assert.equal(args[0].entries.nie.value,profile.nie);
        return [{result:{state:"BATCH_FILLED",...(real?{official:true,demo:false,host}:{})}}];
      }
      if(args[0].mode==="fill"){filled.push(JSON.parse(JSON.stringify(args[0])));assert.equal(target.documentIds?.[0]??"fixture-document","fixture-document");return [{result:{state:"FIELD_FILLED",official:true,demo:false,host}}]}
      if(real&&active.mode==="office-done")return [{documentId:"fixture-document",result:{state:"FORM_READY",fields:[{index:0,label:"Selecciona Oficina:",kind:"select",selectedIndex:1,options:[{index:1,label:"Cualquier oficina"}]},{index:1,label:"Trámites Policía Nacional",kind:"select",selectedIndex:0,options:[{index:2,label:"POLICIA-TOMA DE HUELLAS"}]}],batch:null,demo:false,official:true,host}}];
      if(real&&active.mode==="criteria-done")return [{documentId:"fixture-document",result:{state:"FORM_READY",fields:[{index:0,label:"Provincia",kind:"select",selectedIndex:2,options:[{index:1,label:"Madrid"},{index:2,label:"Bizkaia"}]}],batch:null,demo:false,official:true,host}}];
      if(real&&active.mode==="criteria")return [{documentId:"fixture-document",result:{state:"FORM_READY",fields:[{index:0,label:"Provincia",kind:"select",options:[{index:1,label:"Madrid"},{index:2,label:"Bizkaia"}]}],batch:null,demo:false,official:true,host}}];
      if(active.mode==="form")return [{documentId:"fixture-document",result:{state:"FORM_READY",fields:Object.values(fields),batch:fields,demo:!real,...(real?{official:true,host}:{})}}];
      if(real&&["available","empty","blocked","options","clave","no-clave"].includes(active.mode)){if(target.documentIds&&target.documentIds[0]!=="real-result-document")throw Error("stale document");return [{documentId:"real-result-document",result:{state:({available:"POSSIBLE_SLOTS",empty:"NO_SLOTS",blocked:"ACCESS_REJECTED",options:"MANUAL_OPTIONS",clave:"CLAVE_SLOTS_INDICATED","no-clave":"NO_SLOTS_WITHOUT_CLAVE"})[active.mode],fields:[],demo:false,official:true,host}}]}
      if(active.mode==="available")return [{result:{state:"DEMO_SLOTS_FOUND",fields:[],demo:true}}];
      if(active.mode==="empty")return [{result:{state:"DEMO_NO_SLOTS",fields:[],demo:true}}];
      throw Error("unexpected fixture");
    }}
  }});
  for(const file of ["profile.js","observations.js","portal.js","watch.js","popup.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),ctx);
  return {nodes,data,click:id=>nodes[id].listeners.click(),tab:(id,mode)=>active={id,mode},staged:()=>staged,filled:()=>filled,opened:()=>opened,focused:()=>focused,setStage:v=>stageState=v,tones:()=>tones,peaks:()=>peaks,closed:()=>closed};
}
test("popup flow prepares, fills, recognizes, sounds and stages one synthetic observation",async()=>{
  const h=harness();await new Promise(r=>setImmediate(r));
  await h.click("import-profile");
  h.tab(7,"form");await h.click("inspect");
  assert.equal(h.nodes["batch-nie"].value,"DEMO-NIE");
  assert.equal(h.nodes["batch-name"].value,"Persona demo");
  h.nodes["batch-consent"].checked=true;
  await h.click("fill-batch");
  assert.equal(h.data.citaClaraDemoAttempt.recordId,recordId);
  assert.equal(h.data.citaClaraDemoAttempt.tabId,7);
  h.tab(7,"available");h.nodes["sound-enabled"].checked=true;
  await h.click("inspect");
  assert.equal(h.tones(),6);
  assert.equal(h.data.citaClaraDemoResult.state,"DEMO_SLOTS_FOUND");
  assert.equal(h.data.citaClaraDemoAttempt,undefined);
  await h.click("inspect");
  assert.equal(h.data.citaClaraDemoResult.state,"DEMO_SLOTS_FOUND");
  h.tab(1,"panel");await h.click("send-result");
  assert.equal(h.staged().recordId,recordId);
  assert.equal(h.staged().mode,"DEMO");
  assert.equal(h.data.citaClaraDemoResult,undefined);
  const {attachObservation}=await import("../site/observations.mjs");
  const saved=attachObservation(h.staged(),[{id:recordId,clientName:"Persona demo"}]);
  assert.equal(saved.state,"SAVED");
  assert.equal(saved.records[0].observations[0].state,"DEMO_SLOTS_FOUND");
});
test("no slots sounds no alert and cannot create linked history without a completed batch",async()=>{
  const h=harness();await new Promise(r=>setImmediate(r));
  h.tab(8,"empty");h.nodes["sound-enabled"].checked=true;
  await h.click("inspect");
  assert.equal(h.tones(),0);
  assert.equal(h.data.citaClaraDemoResult,undefined);
});

test("stronger alert uses bounded gain, six tones, adjustable session volume and stop",async()=>{
  const h=harness();await new Promise(r=>setImmediate(r));
  assert.equal(h.nodes["sound-volume"].value,"80");
  h.click("test-sound");
  assert.equal(h.tones(),6);
  assert.ok(Math.abs(Math.max(...h.peaks())-.60)<1e-8);
  h.nodes["sound-volume"].value="100";h.nodes["sound-volume"].listeners.input();
  assert.equal(h.data.citaClaraVolume,100);
  h.click("test-sound");
  assert.equal(h.tones(),12);
  assert.equal(Math.max(...h.peaks()),.75);
  assert.equal(h.closed(),1);
  h.click("stop-sound");assert.equal(h.closed(),2);
  assert.equal(h.nodes["stop-sound"].hidden,true);
});

test("real flow links only after explicit confirmation and saves in real vault, not demo",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");h.tab(7,"form");await h.click("inspect");
  assert.equal(h.nodes["batch-nie"].value,"X0000000T");
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  assert.equal(h.data.citaClaraDemoAttempt.mode,"REAL");
  h.tab(7,"options");await h.click("inspect");assert.equal(h.data.citaClaraDemoResult,undefined);
  h.tab(8,"available");await h.click("inspect");assert.equal(h.nodes["real-confirmation"].hidden,true);
  h.tab(7,"available");h.nodes["real-sound-enabled"].checked=true;await h.click("inspect");
  assert.equal(h.tones(),6);assert.equal(h.nodes["real-confirmation"].hidden,false);
  await h.click("confirm-real");assert.equal(h.data.citaClaraDemoResult,undefined);
  h.nodes["real-consent"].checked=true;await h.click("confirm-real");
  assert.equal(h.data.citaClaraDemoResult.mode,"REAL");
  assert.equal(h.data.citaClaraDemoResult.state,"POSSIBLE_SLOTS");
  assert.ok(!JSON.stringify(h.data.citaClaraDemoResult).includes("X0000000T"));
  h.tab(1,"panel");await h.click("send-result");
  const {attachObservation}=await import("../site/observations.mjs");
  const records=[{id:recordId,mode:"REAL"}];
  assert.equal(attachObservation(h.staged(),records).state,"INVALID");
  assert.equal(attachObservation(h.staged(),records,Date.now(),"REAL").state,"SAVED");
});
test("real absence, rejected access and manual options do not activate the sound",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  h.nodes["real-sound-enabled"].checked=true;h.nodes["sound-enabled"].checked=true;
  for(const mode of ["empty","blocked","options","clave","no-clave"]){h.tab(7,mode);await h.click("inspect")}
  assert.equal(h.tones(),0);assert.equal(h.data.citaClaraDemoResult,undefined);
});

test("real card survives repeated inspection, mistaken import in ICP+, then is consumed on successful fill",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");
  h.tab(7,"form");await h.click("inspect");
  assert.equal(h.nodes["batch-nie"].value,"X0000000T");
  assert.equal(h.data.citaClaraPendingProfile.profile.recordId,recordId);
  await h.click("import-profile");
  assert.match(h.nodes["profile-status"].textContent,/La ficha anterior sigue disponible/);
  assert.equal(h.nodes["batch-nie"].value,"X0000000T");
  assert.equal(h.data.citaClaraPendingProfile.profile.recordId,recordId);
  await h.click("inspect");
  assert.equal(h.nodes["batch-nie"].value,"X0000000T");
  assert.equal(h.nodes["batch-name"].value,"Persona de prueba");
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  assert.equal(h.data.citaClaraPendingProfile,undefined);
  assert.equal(h.data.citaClaraDemoAttempt.mode,"REAL");
  await h.click("inspect");
  assert.equal(h.data.citaClaraDemoAttempt.mode,"REAL");
  assert.match(h.nodes["profile-status"].textContent,/Ficha ya rellenada/);
});
test("expired imported profile cannot be filled or linked even if popup stayed open",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");h.tab(7,"form");await h.click("inspect");
  h.data.citaClaraPendingProfile.at=Date.now()-600001;
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  assert.equal(h.data.citaClaraDemoAttempt,undefined);
  assert.equal(h.data.citaClaraPendingProfile,undefined);
  assert.match(h.nodes["profile-status"].textContent,/caducó/);
});

test("real criteria remain in session while user explicitly applies one exact province option",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");h.tab(7,"criteria");await h.click("inspect");
  assert.equal(h.nodes.criteria.hidden,false);
  assert.match(h.nodes["criteria-summary"].textContent,/Bizkaia/);
  assert.equal(h.nodes["criteria-matches"].hidden,false);
  assert.match(h.nodes["suggested-field"].children[0].textContent,/Provincia → Bizkaia/);
  assert.equal(h.filled().length,0);
  await h.click("apply-criterion");
  assert.deepEqual(h.filled(),[{mode:"fill",index:0,label:"Provincia",kind:"select",optionIndex:2,optionLabel:"Bizkaia"}]);
  assert.equal(h.data.citaClaraPendingProfile.profile.recordId,recordId);
  h.tab(7,"form");await h.click("inspect");
  assert.equal(h.nodes["batch-nie"].value,"X0000000T");
  assert.equal(h.nodes["criteria-matches"].hidden,true);
});
test("expired saved criteria cannot change a select",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");h.tab(7,"criteria");await h.click("inspect");
  h.data.citaClaraPendingProfile.at=Date.now()-600001;
  await h.click("apply-criterion");
  assert.equal(h.filled().length,0);
  assert.equal(h.data.citaClaraPendingProfile,undefined);
});

test("import-and-open is explicit, opens only after a real local card, and keeps its exact source document",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-open");
  assert.deepEqual(h.opened(),[{url:"https://icp.administracionelectronica.gob.es/icpplus/index.html"}]);
  assert.deepEqual(h.data.citaClaraPendingProfile.panelTarget,{tabId:1,documentId:"panel-document"});
  h.tab(7,"form");await h.click("import-open");
  assert.equal(h.opened().length,1);
  assert.equal(h.data.citaClaraPendingProfile.profile.recordId,recordId);
  const demo=harness();await new Promise(r=>setImmediate(r));
  await demo.click("import-open");assert.equal(demo.opened().length,0);
  assert.equal(demo.data.citaClaraPendingProfile,undefined);
});

test("already selected office is omitted; procedure becomes first remaining exact match",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-profile");h.tab(7,"office-done");await h.click("inspect");
  assert.equal(h.nodes["suggested-field"].children.length,1);
  assert.match(h.nodes["suggested-field"].children[0].textContent,/Trámites Policía Nacional → POLICIA-TOMA DE HUELLAS/);
  assert.equal(h.filled().length,0);
  h.tab(7,"criteria-done");await h.click("inspect");
  assert.equal(h.nodes["criteria-matches"].hidden,true);
  assert.match(h.nodes["criteria-status"].textContent,/ya están seleccionadas/);
});

async function readyToReturn(){
  const h=harness(true);await new Promise(r=>setImmediate(r));
  await h.click("import-open");h.tab(7,"form");await h.click("inspect");
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  assert.deepEqual(h.data.citaClaraDemoAttempt.panelTarget,{tabId:1,documentId:"panel-document"});
  h.tab(7,"clave");await h.click("inspect");return h;
}
test("combined confirm and return stages only sanitized observation in exact source panel, then switches tab",async()=>{
  const h=await readyToReturn();
  await h.click("confirm-return");
  assert.equal(h.staged(),null);assert.equal(h.focused().length,0);
  h.nodes["real-consent"].checked=true;await h.click("confirm-return");
  assert.equal(h.staged().recordId,recordId);
  assert.equal(h.staged().state,"CLAVE_SLOTS_INDICATED");
  assert.deepEqual(Object.keys(h.staged()).sort(),["at","id","mode","recordId","state"]);
  assert.deepEqual(h.focused(),[{id:1,active:true}]);
  assert.equal(h.data.citaClaraDemoResult,undefined);
});
test("combined return preserves pending result when panel is locked, busy or access is revoked",async()=>{
  for(const unavailable of ["PANEL_LOCKED","PANEL_BUSY","PERMISSION_REVOKED"]){
    const h=await readyToReturn();h.setStage(unavailable);
    h.nodes["real-consent"].checked=true;await h.click("confirm-return");
    assert.equal(h.staged(),null);assert.equal(h.focused().length,0);
    assert.equal(h.data.citaClaraDemoResult.state,"CLAVE_SLOTS_INDICATED");
    h.setStage("STAGED");h.tab(1,"panel");await h.click("send-result");
    assert.equal(h.staged().recordId,recordId);
    assert.equal(h.data.citaClaraDemoResult,undefined);
  }
});

test("auto reader is expressly enabled and armed only after verified real profile fill",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  assert.equal(h.nodes["auto-read-enabled"].checked,false);
  h.nodes["auto-read-enabled"].checked=true;
  await h.nodes["auto-read-enabled"].listeners.change();
  await h.click("import-open");h.tab(7,"form");await h.click("inspect");
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  assert.equal(h.data.citaClaraPassiveWatch.attemptId,h.data.citaClaraDemoAttempt.attemptId);
  assert.equal(h.data.citaClaraPassiveWatch.sourceDocument,"fixture-document");
  assert.ok(!JSON.stringify(h.data.citaClaraPassiveWatch).includes("X0000000T"));
  h.nodes["auto-read-enabled"].checked=false;await h.nodes["auto-read-enabled"].listeners.change();
  assert.equal(h.data.citaClaraPassiveWatch,undefined);
  const demo=harness();await new Promise(r=>setImmediate(r));
  demo.nodes["auto-read-enabled"].checked=true;await demo.nodes["auto-read-enabled"].listeners.change();
  await demo.click("import-profile");demo.tab(7,"form");await demo.click("inspect");
  demo.nodes["batch-consent"].checked=true;await demo.click("fill-batch");
  assert.equal(demo.data.citaClaraPassiveWatch,undefined);
});

test("reopening popup displays detected result automatically but does not link until confirmed",async()=>{
  const h=harness(true);await new Promise(r=>setImmediate(r));
  h.nodes["auto-read-enabled"].checked=true;await h.nodes["auto-read-enabled"].listeners.change();
  await h.click("import-open");h.tab(7,"form");await h.click("inspect");
  h.nodes["batch-consent"].checked=true;await h.click("fill-batch");
  const w=h.data.citaClaraPassiveWatch;
  Object.assign(w,{state:"CLAVE_SLOTS_INDICATED",observedAt:Date.now(),resultDocument:"real-result-document"});
  const reopened=harness(true,{data:h.data,active:{id:7,mode:"clave"}});
  await new Promise(r=>setImmediate(r));
  assert.match(reopened.nodes.status.textContent,/Sin citas para reserva sin Cl@ve/);
  assert.equal(reopened.nodes["real-confirmation"].hidden,false);
  assert.equal(reopened.nodes["real-consent"].checked,false);
  assert.equal(reopened.staged(),null);assert.equal(reopened.tones(),0);
  assert.equal(reopened.data.citaClaraDemoResult,undefined);
  reopened.nodes["real-consent"].checked=true;await reopened.click("confirm-return");
  assert.equal(reopened.staged().state,"CLAVE_SLOTS_INDICATED");
  const stale=harness(true,{data:{...h.data,citaClaraPassiveWatch:{...w,resultDocument:"stale"}},active:{id:7,mode:"clave"}});
  await new Promise(r=>setImmediate(r));
  assert.equal(stale.nodes["real-confirmation"].hidden,true);
  assert.equal(stale.staged(),null);
});
