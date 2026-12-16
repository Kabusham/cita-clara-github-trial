"use strict";
const $=id=>document.getElementById(id);
const messages={ERROR_TECNICO:"El portal muestra un error técnico. Detén la prueba y vuelve más tarde. خطأ تقني في الموقع الحكومي",WRONG_PAGE:"Abre ICP+ en la pestaña activa. افتح الموقع الرسمي",ACCESS_REJECTED:"Acceso rechazado. No reintentar automáticamente. تم رفض الاتصال",NEEDS_ACTION:"Verificación humana: continúa tú en el portal. تحقق يدوي",NO_SLOTS:"La página muestra que no hay citas disponibles. لا توجد مواعيد بحسب الصفحة",FORM_READY:"Campos reconocidos. اختر الحقل",REVIEW_MANUALLY:"Resultado no reconocido; revisa la página manualmente. النتيجة غير معروفة",FIELD_FILLED:"Campo rellenado. Revisa y continúa manualmente. تمت التعبئة",FORM_CHANGED:"El formulario cambió. Inspecciona de nuevo. تغير النموذج",INVALID_ACTION:"Acción no válida. إجراء غير صالح"};
let fields=[], inspectedTab=null,busy=false;
function status(s){$("status").textContent=messages[s]||s}
function clear(){fields=[];inspectedTab=null;$("editor").hidden=true;$("value").value="";$("field").replaceChildren();$("option").replaceChildren()}
async function run(command,expectedTab){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id|| (expectedTab!==undefined&&tab.id!==expectedTab))throw Error("La pestaña cambió. Inspecciona otra vez.");
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:portalAction,args:[command]});
  return {result,tabId:tab.id};
}
function option(parent,value,text){const o=document.createElement("option");o.value=String(value);o.textContent=text;parent.append(o)}
function showField(){const f=fields[Number($("field").value)];$("value").value="";$("option").replaceChildren();$("entry").hidden=f?.kind!=="text";$("options").hidden=f?.kind!=="select";if(f?.kind==="select")f.options.forEach((o,i)=>option($("option"),i,o.label))}
async function action(fn){if(busy)return;busy=true;for(const id of ["open","inspect","fill"])$(id).disabled=true;try{await fn()}catch(e){clear();status("No se pudo acceder a esta página. Abre ICP+ e inspecciona de nuevo.")}finally{busy=false;for(const id of ["open","inspect","fill"])$(id).disabled=false}}
$("open").addEventListener("click",()=>action(async()=>{clear();await chrome.tabs.create({url:"https://icp.administracionelectronica.gob.es/icpplus/index.html"})}));
$("inspect").addEventListener("click",()=>action(async()=>{clear();const {result,tabId}=await run({mode:"inspect"});status(result.state);fields=result.fields||[];if(fields.length){inspectedTab=tabId;fields.forEach((f,i)=>option($("field"),i,f.label));$("editor").hidden=false;showField()}}));
$("field").addEventListener("change",showField);
$("fill").addEventListener("click",()=>action(async()=>{const f=fields[Number($("field").value)];if(!f||inspectedTab===null)return;const cmd={mode:"fill",index:f.index,label:f.label,kind:f.kind};if(f.kind==="select"){const o=f.options[Number($("option").value)];if(!o)return;cmd.optionIndex=o.index;cmd.optionLabel=o.label}else{cmd.value=$("value").value;if(!cmd.value.trim()){status("Escribe un dato antes de rellenar.");return}}const tab=inspectedTab;clear();const {result}=await run(cmd,tab);status(result.state)}));
