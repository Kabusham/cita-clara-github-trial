"use strict";
const $=id=>document.getElementById(id);
const messages={
  ERROR_TECNICO:"El portal muestra un error técnico. Detén la prueba y vuelve más tarde. خطأ تقني في الموقع الحكومي",
  WRONG_PAGE:"Abre ICP+ en la pestaña activa. افتح الموقع الرسمي",
  ACCESS_REJECTED:"Acceso rechazado. No reintentar automáticamente. تم رفض الاتصال",
  NEEDS_ACTION:"Verificación humana: continúa tú en el portal. تحقق يدوي",
  NO_SLOTS:"La página muestra que no hay citas disponibles. لا توجد مواعيد بحسب الصفحة",
  FORM_READY:"Campos reconocidos. اختر الحقل",
  MANUAL_OPTIONS:"Opciones de la cita: continúa manualmente. اختر الإجراء بنفسك",
  REVIEW_MANUALLY:"Resultado no reconocido; revisa la página manualmente. النتيجة غير معروفة",
  FIELD_FILLED:"Campo rellenado. Revisa y continúa manualmente. تمت التعبئة",
  BATCH_FILLED:"Tres campos rellenados. Comprueba los datos antes de continuar. تمت تعبئة الحقول الثلاثة، راجعها",
  PARTIAL_REVIEW:"La página cambió o no aceptó todos los valores. Revisa los campos manualmente. راجع الحقول",
  FORM_CHANGED:"El formulario cambió. Inspecciona de nuevo. تغير النموذج",
  INVALID_ACTION:"Datos incompletos o no válidos. Verifica los datos. تحقق من البيانات"
};
let fields=[],batch=null,inspectedTab=null,inspectedDocument=null,busy=false;
function status(s){$("status").textContent=messages[s]||s}
function clear(){
  fields=[];batch=null;inspectedTab=null;inspectedDocument=null;
  $("editor").hidden=true;$("batch").hidden=true;$("value").value="";
  $("field").replaceChildren();$("option").replaceChildren();
  $("batch-nie").value="";$("batch-name").value="";$("batch-nationality").replaceChildren();$("batch-consent").checked=false;
}
async function run(command,expectedTab,expectedDocument){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id||(expectedTab!==undefined&&tab.id!==expectedTab))throw Error("La pestaña cambió. Inspecciona otra vez.");
  const target={tabId:tab.id};
  if(expectedDocument)target.documentIds=[expectedDocument];
  const [execution]=await chrome.scripting.executeScript({target,func:portalAction,args:[command]});
  return {result:execution.result,tabId:tab.id,documentId:execution.documentId};
}
const PROFILE_KEY="citaClaraPendingProfile";
const profileStatus=s=>$("profile-status").textContent=s;
async function pendingProfile(){
  const entry=(await chrome.storage.session.get(PROFILE_KEY))[PROFILE_KEY];
  if(entry&&!isFreshProfile(entry)){await chrome.storage.session.remove(PROFILE_KEY);return null}
  return entry||null;
}
$("import-profile").addEventListener("click",()=>action(async()=>{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id)return;
  await chrome.storage.session.remove(PROFILE_KEY);
  clear();
  const [execution]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readPreparedProfile});
  const result=execution.result;
  if(result.state!=="PROFILE_READY"){profileStatus("Abre el panel y prepara una ficha NIE primero. افتح بطاقة العميل أولاً");return}
  clear();
  await chrome.storage.session.set({[PROFILE_KEY]:{at:Date.now(),profile:result.profile}});
  profileStatus("Ficha importada. Cambia a la pestaña del formulario y pulsa Inspeccionar página. Caduca en 5 minutos.");
}));
$("discard-profile").addEventListener("click",()=>action(async()=>{
  await chrome.storage.session.remove(PROFILE_KEY);clear();profileStatus("Ficha eliminada.");
}));
pendingProfile().then(entry=>{if(entry)profileStatus("Ficha temporal lista. Inspecciona el formulario.")}).catch(()=>profileStatus("No se pudo leer la ficha temporal."));
function option(parent,value,text){const o=document.createElement("option");o.value=String(value);o.textContent=text;parent.append(o)}
function showField(){
  const f=fields[Number($("field").value)];
  $("value").value="";$("option").replaceChildren();
  $("entry").hidden=f?.kind!=="text";$("options").hidden=f?.kind!=="select";
  if(f?.kind==="select")f.options.forEach((o,i)=>option($("option"),i,o.label));
}
function commandFor(f){return {index:f.index,label:f.label,kind:f.kind}}
async function action(fn){
  if(busy)return;
  busy=true;
  const ids=["open","inspect","fill","fill-batch","import-profile","discard-profile"];
  ids.forEach(id=>$(id).disabled=true);
  try{await fn()}
  catch{clear();status("No se pudo acceder a esta página. Inspecciona de nuevo el portal oficial.")}
  finally{busy=false;ids.forEach(id=>$(id).disabled=false)}
}
$("open").addEventListener("click",()=>action(async()=>{clear();await chrome.tabs.create({url:"https://icp.administracionelectronica.gob.es/icpplus/index.html"})}));
$("inspect").addEventListener("click",()=>action(async()=>{
  clear();
  const {result,tabId,documentId}=await run({mode:"inspect"});
  status(result.state);fields=result.fields||[];batch=result.batch||null;
  if(fields.length){
    inspectedTab=tabId;inspectedDocument=documentId||null;
    fields.forEach((f,i)=>option($("field"),i,f.label));$("editor").hidden=false;showField();
  }
  if(batch){
    option($("batch-nationality"),"","Selecciona nacionalidad");
    batch.nationality.options.forEach((o,i)=>option($("batch-nationality"),i,o.label));
    $("batch").hidden=false;
    const entry=await pendingProfile();
    if(entry){
      const p=entry.profile;
      await chrome.storage.session.remove(PROFILE_KEY);
      if(!canUseProfile(p,result.demo)){profileStatus("La ficha no corresponde a este entorno. Usa las fichas del panel local solo en el formulario de prueba.");return}
      $("batch-nie").value=p.nie;$("batch-name").value=p.name;
      const i=findNationality(batch.nationality.options,p.nationality);
      if(i>=0)$("batch-nationality").value=String(i);
      profileStatus(i>=0?"Ficha cargada. Revisa los tres datos y confirma.":"Ficha cargada. Selecciona la nacionalidad manualmente.");
    }
  }
}));
$("field").addEventListener("change",showField);
$("fill").addEventListener("click",()=>action(async()=>{
  const f=fields[Number($("field").value)];if(!f||inspectedTab===null)return;
  const cmd={mode:"fill",...commandFor(f)};
  if(f.kind==="select"){const o=f.options[Number($("option").value)];if(!o)return;cmd.optionIndex=o.index;cmd.optionLabel=o.label}
  else{cmd.value=$("value").value.trim();if(!cmd.value){status("Escribe un dato antes de rellenar.");return}}
  const tab=inspectedTab,documentId=inspectedDocument;
  clear();const {result}=await run(cmd,tab,documentId);status(result.state);
}));
$("fill-batch").addEventListener("click",()=>action(async()=>{
  if(!batch||inspectedTab===null)return;
  const nie=$("batch-nie").value.trim(),name=$("batch-name").value.trim(),country=$("batch-nationality").value;
  const opt=country!==""?batch.nationality.options[Number(country)]:null;
  if(!nie||!name||!opt||!$("batch-consent").checked){status("Completa los tres campos y confirma la revisión de los datos. أكمل الحقول الثلاثة");return}
  const cmd={mode:"fill_batch",confirmed:true,entries:{
    nie:{...commandFor(batch.nie),value:nie},
    name:{...commandFor(batch.name),value:name},
    nationality:{...commandFor(batch.nationality),optionIndex:opt.index,optionLabel:opt.label}
  }};
  const tab=inspectedTab,documentId=inspectedDocument;
  clear();const {result}=await run(cmd,tab,documentId);status(result.state);
}));
