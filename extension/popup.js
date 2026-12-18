"use strict";
const $=id=>document.getElementById(id);
const OFFICIAL_URL="https://icp.administracionelectronica.gob.es/icpplus/index.html";
const messages={
  DEMO_SLOTS_FOUND:"Citas FICTICIAS disponibles. توجد مواعيد وهمية — لا يوجد حجز حقيقي",
  DEMO_NO_SLOTS:"No hay citas ficticias. لا توجد مواعيد وهمية",
  DEMO_ERROR:"Error técnico simulado. خطأ تقني تجريبي",
  DEMO_VERIFICATION:"Verificación humana simulada. تحقق تجريبي",
  DEMO_BLOCKED:"Acceso rechazado simulado. رفض اتصال تجريبي",
  DEMO_UNKNOWN:"Resultado desconocido simulado. نتيجة تجريبية غير معروفة",
  ERROR_TECNICO:"El portal muestra un error técnico. Detén la prueba y vuelve más tarde. خطأ تقني في الموقع الحكومي",
  WRONG_PAGE:"Abre ICP+ en la pestaña activa. افتح الموقع الرسمي",
  ACCESS_REJECTED:"Acceso rechazado. No reintentar automáticamente. تم رفض الاتصال",
  NEEDS_ACTION:"Verificación humana: continúa tú en el portal. تحقق يدوي",
  POSSIBLE_SLOTS:"Posibles citas disponibles: comprueba las opciones en el portal. قد توجد مواعيد، تحقق منها بنفسك",
  CLAVE_SLOTS_INDICATED:"Sin citas para reserva sin Cl@ve. El portal indica citas con Cl@ve; no se ha verificado una fecha. لا مواعيد بدون Cl@ve، والموقع يشير إلى مواعيد معها دون تأكيد تاريخ.",
  NO_SLOTS_WITHOUT_CLAVE:"Sin citas para reserva sin Cl@ve. Disponibilidad con Cl@ve no comprobada. لا توجد مواعيد بدون Cl@ve، ولم تُفحص المواعيد معها.",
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
let fields=[],batch=null,inspectedTab=null,inspectedDocument=null,busy=false,loadedProfile=null,inspectedHost=null,realCandidate=null,criteriaSuggestions=[],criteriaProfile=null;
function status(s){$("status").textContent=messages[s]||s;$("status").dataset.demo=String(DEMO_STATES.includes(s));$("status").dataset.clave=String(["CLAVE_SLOTS_INDICATED","NO_SLOTS_WITHOUT_CLAVE"].includes(s));}
function clear(){
  fields=[];batch=null;inspectedTab=null;inspectedDocument=null;loadedProfile=null;inspectedHost=null;realCandidate=null;$("real-confirmation").hidden=true;$("real-consent").checked=false;
  criteriaSuggestions=[];criteriaProfile=null;$("criteria").hidden=true;$("criteria-matches").hidden=true;$("suggested-field").replaceChildren();$("criteria-summary").textContent="";$("criteria-status").textContent="";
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
const PROFILE_KEY="citaClaraPendingProfile",ATTEMPT_KEY="citaClaraDemoAttempt",RESULT_KEY="citaClaraDemoResult",SOUND_KEY="citaClaraSound",VOLUME_KEY="citaClaraVolume",REAL_SOUND_KEY="citaClaraRealSound";
const readSession=async key=>(await chrome.storage.session.get(key))[key];
const writeSession=(key,value)=>chrome.storage.session.set({[key]:value});
const observationStatus=s=>$("observation-status").textContent=s;
const autoReadStatus=s=>$("auto-read-status").textContent=s;
$("auto-read-enabled").addEventListener("change",()=>action(async()=>{
  const enabled=$("auto-read-enabled").checked;
  await writeSession(WATCH_PREF,enabled);
  if(!enabled)await chrome.storage.session.remove(WATCH_KEY);
  autoReadStatus(enabled?"Lista para la próxima ficha real. جاهز للبطاقة التالية.":"Lectura automática desactivada.");
}));
readSession(WATCH_PREF).then(enabled=>{
  $("auto-read-enabled").checked=enabled===true;
  if(enabled===true)autoReadStatus("Lista para la próxima ficha real. جاهز للبطاقة التالية.");
}).catch(()=>{});

async function pendingResult(){
  const entry=await readSession(RESULT_KEY);
  if(entry&&!isRecent(entry.at)){await chrome.storage.session.remove(RESULT_KEY);return null}
  return entry||null;
}
function showPendingResult(entry){
  $("result-actions").hidden=!entry;
  observationStatus(entry?"Resultado temporal: "+messages[entry.state]+". Abre el panel "+(entry.mode==="REAL"?"real":"de prueba")+" para enviarlo.":"Sin resultado temporal.");
}
async function refreshResult(){showPendingResult(await pendingResult())}
// Sound alerts only after explicit inspection; real availability is provisional.
function prepareAudio(){
  if(!$("sound-enabled").checked&&!$("real-sound-enabled").checked)return null;
  try{const ctx=new AudioContext();ctx.resume().catch(()=>{});return ctx}catch{return null}
}
let alertContext=null;
function volumePercent(value){
  if(value==null||value==="")return 80;
  const n=Number(value);
  return Number.isFinite(n)?Math.max(10,Math.min(100,n)):80;
}
function showVolume(value){
  const n=volumePercent(value);$("sound-volume").value=String(n);$("volume-value").textContent=n+"%";
}
function stopAlert(){
  const ctx=alertContext;alertContext=null;$("stop-sound").hidden=true;
  if(ctx)ctx.close().catch(()=>{});
}
function playAlert(ctx){
  if(!ctx){observationStatus("No se pudo iniciar el sonido. Comprueba el audio.");return}
  stopAlert();alertContext=ctx;$("stop-sound").hidden=false;
  try{
    const t=ctx.currentTime,peak=volumePercent($("sound-volume").value)*.0075;
    const pattern=[660,880,1047,660,880,1047],offsets=[0,.36,.72,1.42,1.78,2.14];
    pattern.forEach((frequency,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain(),start=t+offsets[i];
      osc.type="sine";osc.frequency.value=frequency;
      gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(peak,start+.035);gain.gain.exponentialRampToValueAtTime(.001,start+.30);
      osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.31);
      if(i===pattern.length-1)osc.onended=()=>{if(alertContext===ctx)stopAlert()};
    });
  }catch{stopAlert();observationStatus("No se pudo reproducir el sonido.")}
}
$("sound-enabled").addEventListener("change",()=>{if(!$("sound-enabled").checked)stopAlert();writeSession(SOUND_KEY,$("sound-enabled").checked).catch(()=>{})});
$("real-sound-enabled").addEventListener("change",()=>{if(!$("real-sound-enabled").checked)stopAlert();writeSession(REAL_SOUND_KEY,$("real-sound-enabled").checked).catch(()=>{})});
readSession(REAL_SOUND_KEY).then(v=>$("real-sound-enabled").checked=v===true).catch(()=>{});
readSession(SOUND_KEY).then(v=>$("sound-enabled").checked=v===true).catch(()=>{});
showVolume(80);
readSession(VOLUME_KEY).then(v=>showVolume(v)).catch(()=>{});
$("sound-volume").addEventListener("input",()=>{showVolume($("sound-volume").value);writeSession(VOLUME_KEY,volumePercent($("sound-volume").value)).catch(()=>{})});
$("test-sound").addEventListener("click",()=>{try{const ctx=new AudioContext();ctx.resume().catch(()=>{});playAlert(ctx)}catch{observationStatus("El navegador no permite reproducir sonido.")}});
$("stop-sound").addEventListener("click",stopAlert);
// Use only the exact originating panel document, or the user's explicitly active panel.
function panelTarget(entry){
  const t=entry?.panelTarget;
  return Number.isInteger(t?.tabId)&&t.tabId>=0&&typeof t.documentId==="string"&&t.documentId.length>0?{tabId:t.tabId,documentIds:[t.documentId]}:null;
}
async function stageToPanel(entry,target,returnToPanel=false){
  const payload={id:entry.id,recordId:entry.recordId,state:entry.state,at:entry.at,mode:entry.mode};
  try{
    const [execution]=await chrome.scripting.executeScript({target,func:entry.mode==="REAL"?stageRealObservation:stageDemoObservation,args:[payload]});
    const result=execution.result?.state;
    if(result==="STAGED"||result==="ALREADY_SAVED"){
      await chrome.storage.session.remove(RESULT_KEY);showPendingResult(null);
      observationStatus(result==="STAGED"?"Resultado enviado al panel. Pulsa Guardar resultado recibido. احفظ النتيجة في اللوحة.":"El resultado ya estaba guardado.");
      if(returnToPanel)try{await chrome.tabs.update(target.tabId,{active:true})}catch{observationStatus("Resultado enviado. Abre la pestaña del panel para guardarlo.")}
      return true;
    }
    observationStatus(result==="PANEL_BUSY"?"Guarda o descarta primero el resultado ya recibido en el panel.":"No se pudo enviar. Abre el panel "+(entry.mode==="REAL"?"real":"de prueba")+" desbloqueado con el mismo expediente.");
  }catch{observationStatus("El resultado sigue pendiente. Abre el panel desbloqueado y pulsa Enviar resultado al panel. النتيجة محفوظة مؤقتًا.");}
  return false;
}
$("send-result").addEventListener("click",()=>action(async()=>{
  const entry=await pendingResult();if(!entry){showPendingResult(null);return}
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id)return;
  await stageToPanel(entry,{tabId:tab.id});
}));
$("discard-result").addEventListener("click",()=>action(async()=>{await chrome.storage.session.remove(RESULT_KEY);showPendingResult(null)}));
refreshResult().catch(()=>observationStatus("No se pudo leer el resultado temporal."));
async function captureDemoResult(result,tabId){
  if(!DEMO_STATES.includes(result.state)||result.demo!==true)return;
  const pending=await pendingResult();
  if(pending){showPendingResult(pending);return}
  const entry=buildDemoObservation(await readSession(ATTEMPT_KEY),result,tabId);
  if(!entry){observationStatus("Resultado reconocido sin ficha vinculada. Rellena desde una ficha de prueba para registrar un intento.");return}
  await writeSession(RESULT_KEY,entry);
  await chrome.storage.session.remove(ATTEMPT_KEY);
  showPendingResult(entry);
}

// The user must verify the actual applicant and selected procedure before linking a real observation.
async function confirmReal(returnToPanel){
  if(!realCandidate||!$("real-consent").checked)return;
  if(await pendingResult()){observationStatus("Envía o descarta el resultado anterior.");return}
  const candidate=realCandidate;
  const {result,tabId}=await run({mode:"inspect"},candidate.tabId,candidate.documentId);
  if(result.state!==candidate.state){clear();status(result.state);observationStatus("La página cambió. Inspecciona otra vez.");return}
  const attempt=await readSession(ATTEMPT_KEY);
  const observation=buildRealObservation(attempt,result,tabId,true);
  if(!observation){clear();observationStatus("Intento caducado o no vinculado. No se guardó ningún resultado.");return}
  const entry={...observation,...(panelTarget(attempt)?{panelTarget:attempt.panelTarget}:{})};
  await writeSession(RESULT_KEY,entry);
  await chrome.storage.session.remove(ATTEMPT_KEY);
  clear();showPendingResult(entry);
  if(returnToPanel){
    const target=panelTarget(entry);
    if(target)await stageToPanel(entry,target,true);
    else observationStatus("Resultado vinculado. Vuelve al panel real desbloqueado y pulsa Enviar resultado al panel.");
  }
}
$("confirm-real").addEventListener("click",()=>action(()=>confirmReal(false)));
$("confirm-return").addEventListener("click",()=>action(()=>confirmReal(true)));
const profileStatus=s=>$("profile-status").textContent=s;
async function pendingProfile(){
  const entry=(await chrome.storage.session.get(PROFILE_KEY))[PROFILE_KEY];
  if(entry&&!isFreshProfile(entry)){await chrome.storage.session.remove(PROFILE_KEY);return null}
  return entry||null;
}
async function importProfile(openOfficial=false){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id)return;
  if(await pendingResult()){profileStatus("Envía o descarta el resultado anterior antes de importar otra ficha.");return}
  const [execution]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readPreparedProfile});
  const result=execution.result;
  if(result.state!=="PROFILE_READY"){
    const retained=await pendingProfile();
    const why=result.state==="WRONG_PANEL"?"Importa desde el panel de clientes, no desde ICP+. استورد من لوحة العملاء وليس موقع الحكومة.":result.state==="INVALID_PROFILE"?"La ficha no cumple los requisitos (NIE, nombre, nacionalidad). Revisa la ficha en el panel.":"Prepara la ficha en el panel y vuelve a pulsar Importar antes de 2 minutos.";
    profileStatus(why+(retained?" La ficha anterior sigue disponible. البطاقة السابقة ما زالت محفوظة.":""));
    return;
  }
  if(openOfficial&&result.profile.realLocal!==true){profileStatus("Este botón es solo para fichas reales del panel local. Para practicar usa Importar ficha del panel.");return}
  clear();
  await chrome.storage.session.remove(ATTEMPT_KEY);
  const entry={at:Date.now(),profile:result.profile};
  if(result.profile.realLocal===true&&typeof execution.documentId==="string"&&execution.documentId)entry.panelTarget={tabId:tab.id,documentId:execution.documentId};
  await chrome.storage.session.set({[PROFILE_KEY]:entry});
  profileStatus("Ficha importada. Cambia a la pestaña del formulario y pulsa Inspeccionar página. Caduca en "+(result.profile.realLocal===true?"10":"5")+" minutos.");
  if(openOfficial)await chrome.tabs.create({url:OFFICIAL_URL});
}
$("import-profile").addEventListener("click",()=>action(()=>importProfile(false)));
$("import-open").addEventListener("click",()=>action(()=>importProfile(true)));
$("discard-profile").addEventListener("click",()=>action(async()=>{
  await chrome.storage.session.remove([PROFILE_KEY,ATTEMPT_KEY]);clear();profileStatus("Ficha eliminada.");
}));
pendingProfile().then(async entry=>{
  if(entry)profileStatus("Ficha temporal lista. Pulsa Inspeccionar página en el formulario. البطاقة جاهزة للفحص.");
  else if(isRecent((await readSession(ATTEMPT_KEY))?.at))profileStatus("Ficha vinculada a un intento reciente; continúa en la misma pestaña.");
}).catch(()=>profileStatus("No se pudo leer la ficha temporal."));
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
  const ids=["auto-read-enabled","open","inspect","fill","fill-batch","import-profile","import-open","discard-profile","send-result","discard-result","test-sound","confirm-real","confirm-return","apply-criterion"];
  ids.forEach(id=>$(id).disabled=true);
  try{await fn()}
  catch{clear();status("No se pudo completar la acción. Revisa la pestaña activa e inténtalo de nuevo manualmente.")}
  finally{busy=false;ids.forEach(id=>$(id).disabled=false)}
}
$("open").addEventListener("click",()=>action(async()=>{clear();await chrome.tabs.create({url:OFFICIAL_URL})}));
function inspectPage(watch=null){
  if(busy)return;
  const audio=watch?null:prepareAudio();
  return action(async()=>{
  let alerted=false;
  try{
  clear();
  const {result,tabId,documentId}=await run({mode:"inspect"},watch?.tabId,watch?.resultDocument);
  if(watch&&result.state!==watch.state){autoReadStatus("La página cambió. Inspecciona manualmente. تغيرت الصفحة.");return}
  if(watch)autoReadStatus("Resultado leído automáticamente. Revisa antes de vincular. تمت قراءة النتيجة تلقائيًا.");
  status(result.state);fields=result.fields||[];batch=result.batch||null;
  if(DEMO_STATES.includes(result.state)&&result.demo===true){
    await captureDemoResult(result,tabId);
    if(result.state==="DEMO_SLOTS_FOUND"&&audio&&$("sound-enabled").checked){playAlert(audio);alerted=true}
    return;
  }
  if(result.official===true&&REAL_STATES.includes(result.state)){
    if(result.state==="POSSIBLE_SLOTS"&&audio&&$("real-sound-enabled").checked){playAlert(audio);alerted=true}
    const pending=await pendingResult();
    const a=await readSession(ATTEMPT_KEY);
    if(pending)showPendingResult(pending);
    else if(documentId&&buildRealObservation(a,result,tabId,true)){
      realCandidate={tabId,documentId,state:result.state};
      $("real-confirmation").hidden=false;
      observationStatus("Revisa el resultado y confirma que corresponde al expediente y trámite elegidos.");
    }else observationStatus("Resultado real sin intento vinculado. Puedes leerlo, pero no se asociará a un cliente.");
    return;
  }
  if(batch){inspectedHost=result.host||null;}
  if(fields.length){
    inspectedTab=tabId;inspectedDocument=documentId||null;
    fields.forEach((f,i)=>option($("field"),i,f.label));$("editor").hidden=false;showField();
  }
  const pending=await pendingProfile();
  if(result.official===true&&pending?.profile?.realLocal===true&&pending.profile.criteria&&fields.length){
    const c=pending.profile.criteria;
    criteriaProfile=pending.profile;
    $("criteria").hidden=false;
    $("criteria-summary").textContent=[c.province,c.city,c.office,c.procedure].join(" · ");
    const matches=findCriterionSuggestions(fields,c);
    criteriaSuggestions=matches.filter(m=>m.field.selectedIndex!==m.option.index);
    if(criteriaSuggestions.length){
      criteriaSuggestions.forEach((m,i)=>option($("suggested-field"),i,m.field.label+" → "+m.option.label));
      $("criteria-matches").hidden=false;
      $("criteria-status").textContent="Comprueba la opción antes de aplicarla. Continúa manualmente en el portal.";
    }else if(matches.length)$("criteria-status").textContent="Las opciones coincidentes de esta pantalla ya están seleccionadas. Comprueba el trámite y continúa manualmente. الخيارات المطابقة محددة بالفعل.";
    else if(!batch)$("criteria-status").textContent="No hay coincidencia exacta y única; elige manualmente según la ficha. اختر يدويًا.";
  }
  if(batch){
    option($("batch-nationality"),"","Selecciona nacionalidad");
    batch.nationality.options.forEach((o,i)=>option($("batch-nationality"),i,o.label));
    $("batch").hidden=false;
    const entry=pending;
    if(entry){
      const p=entry.profile;
      if(!canUseProfile(p,result.demo)){profileStatus("La ficha no corresponde a este entorno. Usa las fichas de prueba solo en el formulario de prueba y las reales solo en ICP+.");return}
      loadedProfile=p;$("batch-nie").value=p.nie;$("batch-name").value=p.name;
      const i=findNationality(batch.nationality.options,p.nationality);
      if(i>=0)$("batch-nationality").value=String(i);
      profileStatus(i>=0?"Ficha cargada. Revisa los tres datos y confirma.":"Ficha cargada. Selecciona la nacionalidad manualmente.");
    }else{
      const a=await readSession(ATTEMPT_KEY);
      profileStatus(a&&a.tabId===tabId&&isRecent(a.at)?"Ficha ya rellenada en esta pestaña. Revisa el formulario y continúa manualmente.":"Sin ficha importada. Vuelve al panel y prepara la ficha. لا توجد بطاقة مستوردة.");
    }
  }
  }finally{if(audio&&!alerted)audio.close().catch(()=>{})}
  });
}
$("inspect").addEventListener("click",()=>inspectPage());
$("apply-criterion").addEventListener("click",()=>action(async()=>{
  const suggestion=criteriaSuggestions[Number($("suggested-field").value)];
  if(!suggestion||inspectedTab===null||!inspectedDocument||!criteriaProfile)return;
  const fresh=await pendingProfile();
  if(!fresh||JSON.stringify(fresh.profile)!==JSON.stringify(criteriaProfile)){
    clear();profileStatus("La ficha caducó o cambió. Vuelve a importarla.");return;
  }
  const {field,option:choice}=suggestion,tab=inspectedTab,documentId=inspectedDocument;
  const cmd={mode:"fill",...commandFor(field),optionIndex:choice.index,optionLabel:choice.label};
  await chrome.storage.session.remove(ATTEMPT_KEY);
  clear();
  const {result}=await run(cmd,tab,documentId);status(result.state);
  profileStatus("Ficha temporal conservada. Comprueba el campo y continúa manualmente; vuelve a inspeccionar si hay otra opción.");
}));
$("field").addEventListener("change",showField);
$("fill").addEventListener("click",()=>action(async()=>{
  const f=fields[Number($("field").value)];if(!f||inspectedTab===null)return;
  const cmd={mode:"fill",...commandFor(f)};
  if(f.kind==="select"){const o=f.options[Number($("option").value)];if(!o)return;cmd.optionIndex=o.index;cmd.optionLabel=o.label}
  else{cmd.value=$("value").value.trim();if(!cmd.value){status("Escribe un dato antes de rellenar.");return}}
  const tab=inspectedTab,documentId=inspectedDocument;
  await chrome.storage.session.remove(ATTEMPT_KEY);
  clear();const {result}=await run(cmd,tab,documentId);status(result.state);
}));
$("fill-batch").addEventListener("click",()=>action(async()=>{
  if(!batch||inspectedTab===null)return;
  const nie=$("batch-nie").value.trim(),name=$("batch-name").value.trim(),country=$("batch-nationality").value;
  const opt=country!==""?batch.nationality.options[Number(country)]:null;
  if(!nie||!name||!opt||!$("batch-consent").checked){status("Completa los tres campos y confirma la revisión de los datos. أكمل الحقول الثلاثة");return}
  let sourcePanel=null;
  if(loadedProfile){
    const fresh=await pendingProfile();
    if(!fresh||JSON.stringify(fresh.profile)!==JSON.stringify(loadedProfile)){
      clear();profileStatus("La ficha caducó o cambió. Vuelve a importarla desde el panel.");return;
    }
    if(panelTarget(fresh))sourcePanel=fresh.panelTarget;
  }
  const cmd={mode:"fill_batch",confirmed:true,entries:{
    nie:{...commandFor(batch.nie),value:nie},
    name:{...commandFor(batch.name),value:name},
    nationality:{...commandFor(batch.nationality),optionIndex:opt.index,optionLabel:opt.label}
  }};
  const tab=inspectedTab,documentId=inspectedDocument;
  const wasDemo=loadedProfile?.testOnly===true;
  const chosen={nie,name,nationality:opt.label},id=crypto.randomUUID();
  const attempt=wasDemo?createDemoAttempt(loadedProfile,chosen,tab,id):createRealAttempt(loadedProfile,chosen,tab,id,inspectedHost);
  await chrome.storage.session.remove(ATTEMPT_KEY);
  clear();const {result}=await run(cmd,tab,documentId);status(result.state);
  if(result.state==="BATCH_FILLED")await chrome.storage.session.remove(PROFILE_KEY);
  if(result.state==="BATCH_FILLED"&&attempt&&(wasDemo||result.official===true&&result.demo===false&&result.host===attempt.host)){
    await writeSession(ATTEMPT_KEY,{...attempt,...(!wasDemo&&sourcePanel?{panelTarget:sourcePanel}:{})});
    if(!wasDemo&&$("auto-read-enabled").checked){
      const watch=makeWatch(attempt,documentId);
      if(watch){
        await writeSession(WATCH_KEY,watch);
        autoReadStatus("Lectura lista: continúa en esta pestaña. البطاقة جاهزة للقراءة التلقائية.");
      }
    }

    observationStatus(wasDemo?"Ficha de práctica vinculada. Elige un resultado simulado en el formulario.":"Ficha real vinculada durante 15 minutos. Verifica los datos en ICP+ y continúa manualmente.");
    profileStatus("Ficha utilizada y eliminada de la memoria temporal. البطاقة استُخدمت.");
  }else if(result.state==="BATCH_FILLED"){
    profileStatus("Campos rellenados sin vincular un expediente.");
    observationStatus("Datos modificados o ficha no vinculada: no se asociará el resultado a un cliente.");
  }else if(await pendingProfile()){
    profileStatus("La ficha sigue disponible. Inspecciona de nuevo y verifica los campos. البطاقة ما زالت محفوظة.");
  }
}));

// Resume the passive result only in the same tab, attempt and exact document.
// No alert replay, no automatic linking or navigation.
(async()=>{
  const w=await readSession(WATCH_KEY);
  if(!w)return;
  if(!liveWatch(w,await readSession(ATTEMPT_KEY))){
    await chrome.storage.session.remove(WATCH_KEY);return;
  }
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(tab?.id!==w.tabId)return;
  if(w.state&&w.resultDocument)await inspectPage(w);
  else autoReadStatus("Lectura lista: continúa en esta pestaña. البطاقة جاهزة للقراءة التلقائية.");
})().catch(()=>autoReadStatus("No se pudo leer el resultado automático. Inspecciona manualmente."));
