const test=require("node:test");const assert=require("node:assert/strict");const {portalAction}=require("./portal.js");
const fake=(body="",fields=[],hostname="icp.administracionelectronica.gob.es")=>({location:{protocol:"https:",hostname,pathname:"/icpplus/index.html"},document:{body:{innerText:body},querySelectorAll:s=>s.startsWith("iframe")?[]:fields},getComputedStyle:()=>({visibility:"visible"}),Event:class{}});
const select=()=>({tagName:"SELECT",name:"provincia",id:"prov",labels:[{innerText:"Provincia"}],getAttribute:()=>null,getClientRects:()=>[1],options:[{text:"Seleccione",value:""},{text:"Zaragoza",value:"50"}],dispatchEvent:()=>{}});
test("rejects foreign origin",()=>assert.equal(portalAction({mode:"inspect"},fake("",[],"example.com")).state,"WRONG_PAGE"));
test("stops CAPTCHA and rejected traffic",()=>{assert.equal(portalAction({mode:"inspect"},fake("CAPTCHA",[select()])).state,"NEEDS_ACTION");assert.equal(portalAction({mode:"inspect"},fake("Request rejected")).state,"ACCESS_REJECTED")});
test("distinguishes no slots from unknown",()=>{assert.equal(portalAction({mode:"inspect"},fake("No hay citas disponibles")).state,"NO_SLOTS");assert.equal(portalAction({mode:"inspect"},fake("Bienvenido")).state,"REVIEW_MANUALLY")});
test("rejects stale choice; fills explicit choice only",()=>{const s=select();const env=fake("",[s]);assert.equal(portalAction({mode:"inspect"},env).fields[0].options[0].label,"Zaragoza");const c={mode:"fill",index:0,label:"Provincia",kind:"select",optionIndex:1};assert.equal(portalAction({...c,optionLabel:"Madrid"},env).state,"FORM_CHANGED");assert.equal(portalAction({...c,optionLabel:"Zaragoza"},env).state,"FIELD_FILLED");assert.equal(s.selectedIndex,1)});
function textField(label, attrs={}){
  return {tagName:"INPUT",name:"",id:"",labels:label?[{innerText:label}]:[],getAttribute:key=>attrs[key]||null,getClientRects:()=>[1],dispatchEvent:()=>{}};
}
test("recognizes dotted Spanish identity acronyms without capturing values",()=>{
  for(const name of ["N.I.E.","N. I. E. Campo obligatorio","NIE","N.I.F.","D.N.I."]){
    const f=textField(name);f.value="DEMO";
    const result=portalAction({mode:"inspect"},fake("",[f]));
    assert.equal(result.state,"FORM_READY");
    assert.equal(result.fields[0].label,name);
    assert.ok(!JSON.stringify(result).includes("DEMO"));
  }
});
test("recognizes identity input with explicit title or aria label",()=>{
  for(const attrs of [{title:"N.I.E."},{"aria-label":"N.I.E."}]){
    const f=textField("",attrs);
    const result=portalAction({mode:"inspect"},fake("",[f]));
    assert.equal(result.fields[0].label,"N.I.E.");
  }
});
test("official technical error is not no availability and prevents filling",()=>{
  const env=fake("Se ha producido un error en el sistema, por favor inténtelo de nuevo.",[textField("Nombre")]);
  assert.equal(portalAction({mode:"inspect"},env).state,"ERROR_TECNICO");
  assert.equal(portalAction({mode:"fill",index:0,label:"Nombre",kind:"text",value:"DEMO"},env).state,"ERROR_TECNICO");
});
test("verification and unknown personal fields remain excluded",()=>{
  for(const label of ["Código de verificación N.I.E.","Contraseña","Campo desconocido"]){
    assert.equal(portalAction({mode:"inspect"},fake("",[textField(label)])).state,"REVIEW_MANUALLY");
  }
});
test("fills explicitly selected dotted NIE field without submitting",()=>{
  const f=textField("N.I.E. Campo obligatorio");
  const env=fake("",[f]);
  assert.equal(portalAction({mode:"fill",index:0,label:"N.I.E. Campo obligatorio",kind:"text",value:"DEMO"},env).state,"FIELD_FILLED");
  assert.equal(f.value,"DEMO");
});
function applicant(){
  const form={};
  const nie=textField("N.I.E. Campo obligatorio"),name=textField("Nombre y apellidos Campo obligatorio"),nationality={...select(),labels:[{innerText:"País de nacionalidad"}],name:"nacionalidad",id:"nationality",options:[{text:"Seleccionar",value:""},{text:"Palestina",value:"demo"}]};
  for(const field of [nie,name,nationality])field.form=form;
  const env=fake("",[nie,name,nationality]);
  const {batch}=portalAction({mode:"inspect"},env);
  const cmd={mode:"fill_batch",confirmed:true,entries:{nie:{...batch.nie,value:"DEMO-NIE"},name:{...batch.name,value:"Persona de prueba"},nationality:{...batch.nationality,optionIndex:1,optionLabel:"Palestina"}}};
  return {env,cmd,nie,name,nationality};
}
test("batch recognizes and fills all three fields only on explicit request",()=>{
  const {env,cmd,nie,name,nationality}=applicant();
  let events=0;
  [nie,name,nationality].forEach(e=>e.dispatchEvent=()=>events++);
  const result=portalAction(cmd,env);
  assert.equal(result.state,"BATCH_FILLED");
  assert.deepEqual([nie.value,name.value,nationality.selectedIndex],["DEMO-NIE","Persona de prueba",1]);
  assert.equal(events,6);
  assert.ok(!JSON.stringify(result).includes("Persona de prueba"));
});
test("batch rejects missing consent and incomplete values before writing",()=>{
  const {env,cmd,nie,name,nationality}=applicant();
  assert.equal(portalAction({...cmd,confirmed:false},env).state,"INVALID_ACTION");
  cmd.entries.name.value=" ";
  assert.equal(portalAction(cmd,env).state,"INVALID_ACTION");
  assert.deepEqual([nie.value,name.value,nationality.selectedIndex],[undefined,undefined,undefined]);
});
test("stale nationality makes no changes",()=>{
  const {env,cmd,nie,name,nationality}=applicant();
  nationality.options[1].text="Otro país";
  assert.equal(portalAction(cmd,env).state,"FORM_CHANGED");
  assert.deepEqual([nie.value,name.value,nationality.selectedIndex],[undefined,undefined,undefined]);
});
test("duplicate applicant roles and distinct forms disable batch",()=>{
  const {nie,name,nationality}=applicant();
  const extra=textField("NIE");extra.form=nie.form;
  assert.equal(portalAction({mode:"inspect"},fake("",[nie,name,nationality,extra])).batch,null);
  name.form={};
  assert.equal(portalAction({mode:"inspect"},fake("",[nie,name,nationality])).batch,null);
  for(const field of [nie,name,nationality])field.form=null;
  assert.equal(portalAction({mode:"inspect"},fake("",[nie,name,nationality])).batch,null);
});
test("stops batch on verification or explicit portal error",()=>{
  const {env,cmd,nie,name,nationality}=applicant();
  env.document.body.innerText="CAPTCHA";
  assert.equal(portalAction(cmd,env).state,"NEEDS_ACTION");
  env.document.body.innerText="Se ha producido un error en el sistema";
  assert.equal(portalAction(cmd,env).state,"ERROR_TECNICO");
  assert.deepEqual([nie.value,name.value,nationality.selectedIndex],[undefined,undefined,undefined]);
});
test("reports partial review if a page event clears a value",()=>{
  const {env,cmd,nie,name}=applicant();
  nie.dispatchEvent=()=>{name.value=""};
  assert.equal(portalAction(cmd,env).state,"PARTIAL_REVIEW");
});
test("recognizes manual appointment options without inferring availability",()=>{
  const env=fake("Solicitar Cita");
  env.document.title="Opciones de la cita";
  assert.equal(portalAction({mode:"inspect"},env).state,"MANUAL_OPTIONS");
  env.document.body.innerText="No hay citas disponibles";
  assert.equal(portalAction({mode:"inspect"},env).state,"NO_SLOTS");
  env.document.body.innerText="Se ha producido un error en el sistema";
  assert.equal(portalAction({mode:"inspect"},env).state,"ERROR_TECNICO");
});

test("positive signal is provisional and requires both visible heading and dated time choice",()=>{
  const env=fake("");
  const heading={innerText:"Citas disponibles",getClientRects:()=>[1]};
  const choice={tagName:"INPUT",labels:[{innerText:"21/12/2026 09:30"}],getClientRects:()=>[1]};
  env.document.querySelectorAll=s=>s==="h1,h2,h3,h4,legend"?[heading]:s==='input[type="radio"],select'?[choice]:[];
  assert.equal(portalAction({mode:"inspect"},env).state,"POSSIBLE_SLOTS");
  assert.equal(portalAction({mode:"observe"},env).state,"POSSIBLE_SLOTS");
  choice.disabled=true;assert.equal(portalAction({mode:"inspect"},env).state,"REVIEW_MANUALLY");choice.disabled=false;
  heading.innerText="Solicitar cita";assert.equal(portalAction({mode:"inspect"},env).state,"REVIEW_MANUALLY");
  heading.innerText="Citas disponibles";choice.labels[0].innerText="09:30";assert.equal(portalAction({mode:"inspect"},env).state,"REVIEW_MANUALLY");
  choice.labels[0].innerText="21/12/2026 09:30";
  for(const [text,state] of [["No hay citas disponibles","NO_SLOTS"],["CAPTCHA","NEEDS_ACTION"],["Access denied","ACCESS_REJECTED"],["Se ha producido un error en el sistema","ERROR_TECNICO"]]){
    env.document.body.innerText=text;assert.equal(portalAction({mode:"inspect"},env).state,state);
  }
  env.document.body.innerText="";heading.hidden=true;assert.equal(portalAction({mode:"inspect"},env).state,"REVIEW_MANUALLY");
});
test("ICP+ no slots without Cl@ve is not global unavailability; positive notice is conditional",()=>{
  const base="En este momento no hay citas disponibles para la reserva sin Cl@ve.";
  const notice="TIENEN A SU DISPOSICIÓN MEDIANTE EL USO DE CL@VE, CITAS DISPONIBLES PARA SU RESERVA.";
  assert.equal(portalAction({mode:"inspect"},fake(base+"\n"+notice)).state,"CLAVE_SLOTS_INDICATED");
  assert.equal(portalAction({mode:"inspect"},fake(base)).state,"NO_SLOTS_WITHOUT_CLAVE");
  assert.equal(portalAction({mode:"inspect"},fake(base+"\nNO "+notice)).state,"NO_SLOTS_WITHOUT_CLAVE");
  assert.equal(portalAction({mode:"inspect"},fake(base+"\nPuede usar Cl@ve")).state,"NO_SLOTS_WITHOUT_CLAVE");
  assert.equal(portalAction({mode:"inspect"},fake("No hay citas disponibles")).state,"NO_SLOTS");
  assert.equal(portalAction({mode:"inspect"},fake(base+"\n"+notice+"\nCAPTCHA")).state,"NEEDS_ACTION");
});

test("inspection reports selected option index without reading text-input values",()=>{
  const s=select();s.selectedIndex=1;
  const field=textField("N.I.E.");field.value="SECRET_FIXTURE";
  const result=portalAction({mode:"inspect"},fake("",[s,field]));
  assert.equal(result.fields[0].selectedIndex,1);
  assert.ok(!JSON.stringify(result).includes("SECRET_FIXTURE"));
});

test("passive observation detects conditions without outputting field data or writing any values",()=>{
  const {env,nie,name,nationality}=applicant();
  nie.value="PRIVATE_FIXTURE";
  let writes=0;for(const f of [nie,name,nationality])f.dispatchEvent=()=>writes++;
  const r=portalAction({mode:"observe"},env);
  assert.equal(r.state,"NO_SIGNAL");assert.deepEqual(r.fields,[]);
  assert.ok(!JSON.stringify(r).includes("PRIVATE_FIXTURE"));
  assert.equal(writes,0);assert.equal(nie.value,"PRIVATE_FIXTURE");
  env.document.body.innerText="No hay citas disponibles para la reserva sin Cl@ve.";
  assert.equal(portalAction({mode:"observe"},env).state,"NO_SLOTS_WITHOUT_CLAVE");
  env.document.body.innerText="CAPTCHA";
  assert.equal(portalAction({mode:"observe"},env).state,"NEEDS_ACTION");
});

test("positive result returns only normalized date/time evidence, not personal data or values",()=>{
  const env=fake("");
  const heading={innerText:"Citas disponibles",getClientRects:()=>[1]};
  const mk=(text,extra={})=>({tagName:"INPUT",labels:[{innerText:text}],getClientRects:()=>[1],...extra});
  const options={tagName:"SELECT",getClientRects:()=>[1],options:[
    {text:"21/12/2026 a las 9:30",value:"PRIVATE_TOKEN"},
    {text:"2026-12-22 15:10",value:"PRIVATE_TOKEN"},
    {text:"23/12/2026 10:00",value:"PRIVATE_TOKEN",disabled:true},
    {text:"24/12/2026 10:00",value:"PRIVATE_TOKEN",parentElement:{disabled:true}},
    {text:"25/12/2026 10:00",value:"",disabled:false},
  ]};
  const choices=[mk("Persona Ficticia: 21/12/2026 9:30"),mk("30/02/2027 10:00"),mk("21/12/2026 10:00 o 11:00"),mk("21/12/2026 10:00",{disabled:true}),mk("26/12/2026 10:00",{matches:()=>true}),options];
  env.document.querySelectorAll=s=>s==="h1,h2,h3,h4,legend"?[heading]:s==='input[type="radio"],select'?choices:[];
  const result=portalAction({mode:"observe"},env);
  assert.equal(result.state,"POSSIBLE_SLOTS");
  assert.deepEqual(result.slots,[{date:"2026-12-21",time:"09:30"},{date:"2026-12-22",time:"15:10"}]);
  assert.ok(!JSON.stringify(result).includes("PRIVATE_TOKEN"));
  assert.ok(!JSON.stringify(result).includes("Persona Ficticia"));
});

test("ambiguous or invalid dates, hidden choices and disabled fieldsets never prove availability",()=>{
  const env=fake("");
  const heading={innerText:"Citas disponibles",getClientRects:()=>[1]};
  const choice={tagName:"INPUT",labels:[{innerText:"31/02/2027 10:00"}],getClientRects:()=>[1]};
  env.document.querySelectorAll=s=>s==="h1,h2,h3,h4,legend"?[heading]:s==='input[type="radio"],select'?[choice]:[];
  for(const text of ["31/02/2027 10:00","21/12/2026 10:00 o 11:00","21/12/2026 o 22/12/2026 10:00","21/12/2026 25:00"]){
    choice.labels[0].innerText=text;
    assert.equal(portalAction({mode:"observe"},env).state,"NO_SIGNAL");
  }
  choice.labels[0].innerText="21/12/2026 10:00";
  choice.closest=()=>({});assert.equal(portalAction({mode:"observe"},env).state,"NO_SIGNAL");
  delete choice.closest;choice.matches=()=>true;assert.equal(portalAction({mode:"observe"},env).state,"NO_SIGNAL");
  delete choice.matches;choice.labels[0].hidden=true;assert.equal(portalAction({mode:"observe"},env).state,"NO_SIGNAL");
});
