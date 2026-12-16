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
