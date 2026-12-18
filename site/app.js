import {criteriaForRecord,createMonitorClient} from "./monitor.mjs";
import {labelsFor,validateObservation,attachObservation,filterRecords} from "./observations.mjs";
import {eligibleFollowup,configureFollowup,followupStatus,buildFollowupQueue,dueReminderKeys} from "./followups.mjs";
const OFFICIAL = 'https://mptmd.sede.gob.es/pagina?id=Extranjeria-cita-previa-extranjeria';
const pathParts = location.pathname.split('/').filter(Boolean);
const repo = pathParts[0] || '';
const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
const repository = owner && repo ? `${owner}/${repo}` : '';
const realLocal=location.origin==='http://127.0.0.1:8765'&&['/real-panel/','/real-panel/index.html'].includes(location.pathname);
const storageKey = realLocal?'cita-clara-real-vault-v1':'cita-clara-vault-v1';
const observationMode=realLocal?'REAL':'DEMO';
const observationLabels=labelsFor(observationMode);
let directory;
let vaultKey;
let records=[],vaultBusy=false;
const $=id=>document.getElementById(id);
const localLab=location.origin==='http://127.0.0.1:8765'&&['/panel/','/panel/index.html'].includes(location.pathname);
if(localLab){$('local-test-notice').hidden=false;$('demo-record').hidden=false;$('public-test-notice').hidden=true;$('public-status-notice').hidden=true;}
if(realLocal){
  document.title='Cita Clara · Panel real local';
  $('real-notice').hidden=false;
  $('follow-up').hidden=false;
  $('automatic-monitor').hidden=false;
  $('brand-mode').textContent='PANEL REAL LOCAL · AVISOS';
  $('header-pill').textContent='Solo este navegador';
  $('welcome-text').textContent='Espacio real independiente del laboratorio. Guarda los datos cifrados en este navegador; no se publican en GitHub. Usa solo datos propios o autorizados.';
  $('privacy-copy').textContent='Los datos se guardan cifrados en este navegador. No se envían a GitHub ni al servidor local.';
  $('public-test-notice').hidden=true;$('public-status-notice').hidden=true;
  $('inbox-title').textContent='Resultado del portal (observación manual)';
  $('save-request').textContent='Guardar ficha real / حفظ ملف العميل';
  $('save-request').className='secondary';
  $('save-and-monitor').hidden=false;
}
function procedureFor(raw){let s=String(raw||'').trim();if(!s)return null;if(/^cita previa para tramitar cartas? de invitaci[oó]n\s*:/i.test(s))return 'Cartas de Invitación';if(/^solicitud(?:es)? de asilo y refugio|^solicitud de asilo/i.test(s))return 'POLICÍA-SOLICITUD DE ASILO';if(/expedici[oó]n de tie|toma de huellas/i.test(s))return 'POLICÍA-TOMA DE HUELLAS (EXPEDICIÓN DE TARJETA) INICIAL, RENOVACIÓN, DUPLICADO Y LEY 14/2013';if(/pr[oó]rrogas? de estancia/i.test(s))return 'POLICÍA-PRÓRROGA DE ESTANCIA';if(/https?:\/\/|www\.|\S+@|\d{7,}|^horario|^lunes/i.test(s))return null;return s}
async function derive(pass,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
const b64=b=>{const bytes=new Uint8Array(b);let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)};const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function saveVault(nextRecords=records){const existing=JSON.parse(localStorage.getItem(storageKey)||'{}');const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},vaultKey,new TextEncoder().encode(JSON.stringify(nextRecords)));localStorage.setItem(storageKey,JSON.stringify({salt:existing.salt||window.ccSalt,iv:b64(iv),data:b64(encrypted)}))}
function openIssue(r){if(!repository){return ''}const clean={province:r.province,city:r.city,office:r.officeId==='*'?'Cualquier oficina':r.office,office_id:r.officeId,procedure:r.procedure,from:r.from,to:r.to,frequency_minutes:10};const body=`Solicitud de prueba Cita Clara. No incluyas datos personales.\n\n<!-- CITA-CLARA-REQUEST -->\n${JSON.stringify(clean,null,2)}\n<!-- FIN CITA-CLARA-REQUEST -->`;const title=`Búsqueda: ${r.city} · ${r.procedure}`;return `https://github.com/${repository}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=busqueda-cita`}
function clearPrepared(){const el=$('prepared-profile');el.hidden=true;delete el.dataset.preparedAt;delete el.dataset.recordId;delete el.dataset.anyOffice;for(const id of ['prepared-nie','prepared-name','prepared-nationality','prepared-province','prepared-city','prepared-office','prepared-procedure'])$(id).textContent='';}
// A local timer only refreshes this list; it never opens or requests ICP+.
let reminderTimer=null,reminderAudio=null,reminderSeen=new Set(),followupSignature="";
const followDate=at=>Number.isSafeInteger(at)?new Date(at).toLocaleString('es-ES',{timeZone:'Europe/Madrid',dateStyle:'short',timeStyle:'short'}):'—';
const stateNames={DUE:'Revisión pendiente / حان الفحص',WAITING:'En espera / قيد الانتظار',REVIEW:'Requiere revisión manual / مراجعة يدوية',PAUSED:'Pausado / متوقف'};
function reminderTone(){
  const ctx=reminderAudio;if(!ctx||ctx.state!=='running')return;
  try{
    [440,560].forEach((freq,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+i*.25;
      osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.12,t+.03);gain.gain.exponentialRampToValueAtTime(.001,t+.19);osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.20);
    });
  }catch{$('follow-feedback').textContent='No se pudo reproducir el aviso de revisión.'}
}
function setReminderSoundLabel(on){
  $('follow-sound').setAttribute('aria-pressed',String(on));
  $('follow-sound').textContent=on?'Desactivar sonido de revisión / إيقاف صوت التذكير':'Activar sonido de revisión / تفعيل صوت التذكير';
}
$('follow-sound').addEventListener('click',async()=>{
  if(!realLocal||!vaultKey)return;
  if(reminderAudio){const old=reminderAudio;reminderAudio=null;setReminderSoundLabel(false);old.close().catch(()=>{});return}
  let ctx;
  try{
    ctx=new AudioContext();await ctx.resume();
    if(!vaultKey){ctx.close().catch(()=>{});return}
    if(ctx.state!=='running')throw Error('Audio no disponible');
    reminderAudio=ctx;setReminderSoundLabel(true);reminderSeen.clear();
    $('follow-feedback').textContent='Aviso de revisión activado. No indica disponibilidad de una cita.';
    renderFollowups();
  }catch{if(ctx)ctx.close().catch(()=>{});$('follow-feedback').textContent='No se pudo activar el sonido. Revisa los permisos de audio del navegador.'}
});
function renderFollowups(){
  if(!realLocal||!vaultKey)return;
  const queue=buildFollowupQueue(records);
  const keys=dueReminderKeys(queue);
  const signature=JSON.stringify(queue.map(item=>[item.record.id,item.state,item.dueAt,item.minutes,item.last?.at,item.last?.state,item.record.clientName,item.record.province,item.record.procedure]));
  if(signature!==followupSignature){
    followupSignature=signature;
    $('follow-due').textContent=String(queue.filter(i=>i.state==='DUE').length);
    $('follow-waiting').textContent=String(queue.filter(i=>i.state==='WAITING').length);
    $('follow-review').textContent=String(queue.filter(i=>i.state==='REVIEW').length);
    $('follow-list').innerHTML=queue.length?queue.map(({record:r,state,minutes,last,dueAt})=>`<article class="follow-item" data-state="${state}"><div><strong>${esc(r.clientName||r.client)} · ${esc(r.province)}</strong><small>${esc(r.procedure)} · ${esc(r.city)} · ${esc(r.office)}</small><small class="follow-status">${stateNames[state]} · ${minutes} min</small><small>Último resultado: ${last?esc(observationLabels[last.state])+' · '+esc(followDate(last.at)):'Sin comprobar'}</small><small>${dueAt!==null?'Próxima revisión: '+esc(followDate(dueAt)):'Sin revisión programada'}</small></div><div class="follow-actions">${state==='DUE'||state==='WAITING'?`<button type="button" class="primary small" data-prepare="${esc(r.id)}">Preparar ficha / تجهيز البطاقة</button>`:''}${state==='PAUSED'||state==='REVIEW'?`<button type="button" class="secondary small" data-follow="start" data-id="${esc(r.id)}">Reactivar / تفعيل</button>`:''}${state!=='PAUSED'?`<button type="button" class="secondary small" data-follow="pause" data-id="${esc(r.id)}">Pausar / إيقاف</button>`:''}</div></article>`).join(''):'<p class="muted">Activa el seguimiento de un cliente desde su expediente. فعّل المتابعة من ملف العميل.</p>';
  }
  if(reminderAudio?.state==='running'){
    if(keys.some(key=>!reminderSeen.has(key)))reminderTone();
    reminderSeen=new Set(keys);
  }
}
function startReminders(){if(!realLocal)return;stopReminders(false);followupSignature="";renderFollowups();reminderTimer=setInterval(renderFollowups,15000)}
function stopReminders(reset=true){
  if(reminderTimer!==null){clearInterval(reminderTimer);reminderTimer=null}
  if(reset){if(reminderAudio){reminderAudio.close().catch(()=>{});reminderAudio=null}setReminderSoundLabel(false);reminderSeen.clear();followupSignature="";$('follow-list').replaceChildren();$('follow-feedback').textContent='';for(const id of ['follow-due','follow-waiting','follow-review'])$(id).textContent='0'}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderFollowups()});
function followControls(r){
  if(!realLocal||!eligibleFollowup(r))return '';
  const status=followupStatus(r);
  const id=esc(r.id);
  if(!status||status.state==='PAUSED')return `<button type="button" class="secondary small" data-follow="start" data-id="${id}">Activar seguimiento / تفعيل المتابعة</button>`;
  return `<button type="button" class="secondary small" data-follow="pause" data-id="${id}">Pausar seguimiento / إيقاف المتابعة</button>`+(status.state==='REVIEW'?` <button type="button" class="secondary small" data-follow="start" data-id="${id}">Reactivar / تفعيل</button>`:'');
}
async function changeFollowup(button){
  if(!realLocal||!vaultKey||vaultBusy)return;
  const r=records.find(r=>r.id===button.dataset.id);
  if(!r)return;
  const enabled=button.dataset.follow==='start';
  const minutes=enabled?Number($('follow-minutes').value):r.followUp?.minutes;
  const updated=configureFollowup(r,enabled,minutes);
  if(!updated)return;
  vaultBusy=true;$('lock').disabled=true;button.disabled=true;
  try{
    const next=records.map(record=>record.id===r.id?updated:record);
    await saveVault(next);records=next;render();$('follow-feedback').textContent=enabled?'Seguimiento activado: recordatorio cada '+minutes+' minutos después de la última revisión. No consulta el portal.':'Seguimiento pausado.';
  }catch{$('follow-feedback').textContent='No se pudo guardar el seguimiento. Los datos no se han modificado.'}
  finally{vaultBusy=false;$('lock').disabled=false;button.disabled=false}
}
// Local controller bridge. A manual reminder is not an availability notification.
const monitorClient=createMonitorClient();
let monitorSnapshot=null, monitorPoll=null, monitorGeneration=0, monitorPending=false, monitorAudio=null, monitorNotified=new Set();
const monitorActive=()=>["WAITING","CHECKING"].includes(monitorSnapshot?.status);
const monitorCanStart=()=>monitorSnapshot?.sourceReady===true&&!monitorActive()&&!monitorPending;
const monitorLabels={STOPPED:"Detenido / متوقف",WAITING:"En espera de la próxima consulta / انتظار الفحص التالي",CHECKING:"Consultando avisos públicos / جارٍ فحص التنبيهات",POSSIBLE_SLOTS:"Posibles citas: comprueba en el portal / مواعيد محتملة، تحقق منها",SOURCE_UNAVAILABLE:"Fuente no conectada / المصدر غير متصل",UNSUPPORTED_CRITERIA:"Trámite sin categoría reconocida en CitaEx / المعاملة غير مغطاة بهذا المصدر",ERROR_TECNICO:"Error técnico: búsqueda detenida / خطأ تقني، توقف البحث",ACCESS_REJECTED:"Acceso rechazado / تم رفض الوصول",NEEDS_ACTION:"Revisión manual necesaria / يلزم التحقق اليدوي",UNKNOWN_RESULT:"Respuesta no reconocida / نتيجة غير معروفة"};
function monitorControl(r){
  if(!realLocal)return "";
  if(!criteriaForRecord(r))return '<small>Para buscar en toda la provincia selecciona «Cualquier localidad» y «Cualquier oficina», o selecciona una oficina concreta. / اختر كل المحافظة أو مكتباً محدداً.</small>';
  return `<button class="primary small" type="button" data-monitor-start="${esc(r.id)}" ${monitorCanStart()?"":"disabled"}>Activar búsqueda / تشغيل البحث</button> `;
}
const reportCategories={huellas:"Huellas TIE / البصمات",tie:"Recogida o categoría TIE / فئة استلام البطاقة",nie:"Categoría NIE / فئة NIE",asilo:"Categoría asilo / فئة اللجوء",regreso:"Autorización de regreso / تصريح العودة",invitacion:"Carta de invitación / دعوة"};
function playMonitorTone(){
  if(monitorAudio?.state!=="running")return false;
  try{[660,880,1040].forEach((freq,i)=>{const osc=monitorAudio.createOscillator(),gain=monitorAudio.createGain(),t=monitorAudio.currentTime+i*.35;osc.frequency.value=freq;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.15,t+.04);gain.gain.exponentialRampToValueAtTime(.001,t+.28);osc.connect(gain);gain.connect(monitorAudio.destination);osc.start(t);osc.stop(t+.3)});return true}catch{return false}
}
$('monitor-test-sound').addEventListener('click',async()=>{
  if(!realLocal||!vaultKey)return;
  try{if(!monitorAudio)monitorAudio=new AudioContext();await monitorAudio.resume();$('monitor-feedback').textContent=playMonitorTone()?"Prueba de sonido (no es un aviso de cita) / تجربة صوت التنبيه فقط.":"No se pudo reproducir el sonido."}catch{$('monitor-feedback').textContent="No se pudo reproducir el sonido."}
});
function refreshMonitorView(){
  if(!realLocal||!vaultKey)return;
  const m=monitorSnapshot;
  const states={BASELINE_PENDING:"Preparando referencia inicial / جارٍ إعداد مرجع أولي",BASELINE_SAVED:"Referencia guardada; buscando nuevos avisos / بدأت متابعة التنبيهات الجديدة",NO_NEW_REPORT:"Sin avisos nuevos; continúa la búsqueda / لا رصد جديد، البحث مستمر",NEW_REPORT:"Nuevo aviso de CitaEx: verifica en ICP+ / رصد جديد، تحقّق من الموقع الرسمي"};
  $('monitor-state').textContent=!m?"Motor local sin conexión / المحرك المحلي غير متصل":!m.sourceReady?"Fuente no conectada / المصدر غير متصل":m.status==="WAITING"?(states[m.lastResult]||monitorLabels[m.status]):monitorLabels[m.status]||"Estado desconocido / حالة غير معروفة";
  const record=records.find(r=>r.monitorJob&&r.monitorJob===m?.jobId);
  $('monitor-client').textContent=record?record.clientName+" · "+record.province+" · "+record.procedure:m?.jobId?"Búsqueda sin expediente asociado en esta sesión / بحث دون ملف مرتبط":"";
  $('monitor-last').textContent=followDate(m?.lastCheckedAt);
  $('monitor-next').textContent=followDate(m?.nextCheckAt);
  $('monitor-stop').disabled=!m?.jobId||monitorPending;
  $('monitor-coverage').textContent=m?.coverage==="NO_INDEX_DATA"?"No hay datos publicados para esta categoría en la provincia. No significa que no haya citas. / لا توجد بيانات منشورة لهذه المعاملة في المحافظة.":m?.coverage==="NO_OFFICE_DATA"?"No hay datos identificables para esta oficina. No se amplía la búsqueda a otras oficinas. / لا تتوفر بيانات مؤكدة لهذا المكتب ولن نوسّع البحث.":m?.sourceUpdated?"Índice actualizado: "+m.sourceUpdated+" · No confirma disponibilidad actual.":"";
  const d=m?.detection;
  $('monitor-report').hidden=!d;
  $('monitor-detection-time').textContent=d?d.stamp+" (hora publicada; zona no verificada)":"";
  $('monitor-slots').replaceChildren(...(d?[d.province+" · "+(reportCategories[d.category]||"Categoría del proveedor"), ...(d.offices?.length?d.offices:["Oficina no indicada / المكتب غير مذكور"])]:[]).map(line=>{const li=document.createElement("li");li.textContent=line;return li}));
  document.querySelectorAll("button[data-monitor-start]").forEach(b=>b.disabled=!monitorCanStart());
  const key=d&&m.jobId?m.jobId+"|"+d.id:null;
  if(key&&!monitorNotified.has(key)){
    monitorNotified.add(key);
    $('monitor-feedback').textContent="Se ha publicado un nuevo aviso de posible apertura. No es una cita confirmada. / رُصد فتح محتمل جديد، وليس موعداً مؤكداً.";
    // The local engine also attempts a fixed system beep independently of this page.
    if(Date.now()-d.receivedAt<30000)playMonitorTone();
  }
}
async function pollMonitor(generation=monitorGeneration){
  if(!vaultKey||!realLocal||monitorPending||generation!==monitorGeneration)return;
  monitorPending=true;
  try{const response=await monitorClient.status();if(generation===monitorGeneration&&vaultKey)monitorSnapshot=response.ok?response.monitor:null}
  catch{if(generation===monitorGeneration)monitorSnapshot=null}
  finally{if(generation===monitorGeneration){monitorPending=false;refreshMonitorView()}}
}
function startMonitorPanel(){
  if(!realLocal)return;
  stopMonitorPanel();
  const generation=monitorGeneration;
  void pollMonitor(generation);
  monitorPoll=setInterval(()=>pollMonitor(generation),2000);
}
function stopMonitorPanel(){
  ++monitorGeneration;clearInterval(monitorPoll);monitorPoll=null;monitorSnapshot=null;monitorPending=false;monitorNotified.clear();
  if(monitorAudio){monitorAudio.close().catch(()=>{});monitorAudio=null}
  $('monitor-client').textContent="";$('monitor-slots').replaceChildren();$('monitor-feedback').textContent="";$('monitor-report').hidden=true;$('monitor-coverage').textContent="";
}
async function runMonitor(record){
  const criteria=criteriaForRecord(record);
  if(!realLocal||!vaultKey||vaultBusy||!criteria||!monitorCanStart())return;
  // Must run in the click gesture; system sound is independent of browser audio.
  try{if(!monitorAudio)monitorAudio=new AudioContext();void monitorAudio.resume().catch(()=>{})}catch{}
  const jobId=crypto.randomUUID();
  monitorPending=true;vaultBusy=true;$('lock').disabled=true;refreshMonitorView();
  try{
    // Save opaque association before the network request. No client data reaches the engine.
    const next=records.map(r=>r.id===record.id?{...r,monitorJob:jobId}:r);
    await saveVault(next);records=next;
    const response=await monitorClient.start(jobId,criteria);
    if(response.monitor)monitorSnapshot=response.monitor;
    $('monitor-feedback').textContent=response.ok?"Búsqueda iniciada / بدأ البحث":"No se inició: "+(monitorLabels[response.error]||response.error||"motor no disponible");
  }catch{$('monitor-feedback').textContent="No se pudo confirmar el inicio. Comprueba el estado antes de repetir. / تعذر تأكيد التشغيل."}
  finally{monitorPending=false;vaultBusy=false;$('lock').disabled=false;render();refreshMonitorView()}
}
async function stopActiveMonitor(){
  if(!realLocal||!vaultKey||vaultBusy||monitorPending||!monitorSnapshot?.jobId)return false;
  monitorPending=true;vaultBusy=true;$('lock').disabled=true;refreshMonitorView();
  try{const response=await monitorClient.stop(monitorSnapshot.jobId);if(response.monitor)monitorSnapshot=response.monitor;
    $('monitor-feedback').textContent=response.ok?"Búsqueda detenida / توقف البحث":"No se pudo confirmar la detención.";
    return response.ok;
  }catch{$('monitor-feedback').textContent="No se pudo confirmar la detención.";return false}
  finally{monitorPending=false;vaultBusy=false;$('lock').disabled=false;refreshMonitorView()}
}
$('monitor-stop').addEventListener('click',()=>stopActiveMonitor());
function render(){
  clearPrepared();renderFollowups();refreshMonitorView();
  const root=$('history');
  const visibleRecords=filterRecords(records,$('client-filter').value);
  $('record-count').textContent=visibleRecords.length+' de '+records.length+' expedientes';
  if(!visibleRecords.length){root.innerHTML='<p class="muted">'+(records.length?'No hay coincidencias.':'No hay solicitudes guardadas.')+'</p>';return}
  root.innerHTML=visibleRecords.map(r=>{
    const name=r.clientName||r.client||'Sin referencia';
    const maskedDocument=r.documentNumber?'••••'+r.documentNumber.slice(-4):'';
    const documentLabel={passport:'Pasaporte',identity:'Documento de identidad'}[r.documentType]||r.documentType;
    const details=[documentLabel,maskedDocument,r.phone,r.email].filter(Boolean).join(' · ');
    const url=realLocal?'':openIssue(r);
    const eligible=r.documentType==='NIE'&&r.clientName&&r.documentNumber&&r.consentAt;
    const observations=(Array.isArray(r.observations)?r.observations:[]).filter(o=>o.mode===observationMode&&Object.hasOwn(observationLabels,o.state));
    const observationList=observations.length?`<details class="observation-list"><summary>${observations.length} resultado(s) ${realLocal?"del portal":"de prueba"} · ${esc(observationLabels[observations[0].state])}</summary><ul>${observations.map(o=>`<li><strong>${esc(observationLabels[o.state])}</strong> <small>${esc(new Date(o.at).toLocaleString('es-ES'))}</small></li>`).join('')}</ul></details>`:'<small>Sin resultados de comprobación guardados.</small>';
    return `<div class="history-item"><strong>${esc(name)} · ${esc(r.procedure)}</strong><small>${esc(r.city)}, ${esc(r.province)} · ${esc(r.office)}</small>${details?`<small>Datos privados: ${esc(details)}</small>`:''}<small>${esc(r.from||'Sin fecha inicial')} → ${esc(r.to||'Sin fecha límite')}</small><span class="state">Guardada cifrada en este navegador</span>${observationList}<p>${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Preparar criterios de búsqueda en GitHub ↗</a>`:realLocal?'Sin reserva automática.':'La publicación en GitHub requiere abrir el sitio desde GitHub Pages.'}</p>${eligible?`<button class="secondary small" type="button" data-prepare="${esc(r.id)}">Preparar ficha para extensión</button> `:''}<button class="secondary small" type="button" data-delete="${esc(r.id)}">Eliminar del historial local</button><div class="follow-controls">${monitorControl(r)}${followControls(r)}</div></div>`
  }).join('')
}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fillProvinces(){directory.provinces.forEach(p=>$('province').add(new Option(p.name,p.name)))}
function fillCities(){const p=directory?.provinces.find(x=>x.name===$('province').value);$('city').innerHTML='<option value="">Selecciona una localidad</option>';[...new Set((p?.offices||[]).map(o=>o.city))].sort((a,b)=>a.localeCompare(b,'es')).forEach(x=>$('city').add(new Option(x,x)));if(p&&p.offices.length){$('city').add(new Option('Cualquier localidad','*'),1);$('city').value='*';}$('city').disabled=!p;$('office').innerHTML='<option value="">Selecciona una oficina</option>';$('office').disabled=true;$('procedure').innerHTML='<option value="">Selecciona un trámite</option>';$('procedure').disabled=true;if(p)fillOffices()}
function fillOffices(){const p=directory.provinces.find(x=>x.name===$('province').value);const offices=(p?.offices||[]).filter(o=>$('city').value==='*'||o.city===$('city').value);$('office').innerHTML='<option value="">Selecciona una oficina</option>';if(offices.length)$('office').add(new Option(`Cualquier oficina (${offices.length})`,'*'));offices.forEach(o=>$('office').add(new Option(o.name,o.id)));$('office').disabled=!offices.length;if(offices.length)$('office').value='*';fillProcedures()}
function selectedOffices(){const p=directory.provinces.find(x=>x.name===$('province').value);const offices=(p?.offices||[]).filter(o=>$('city').value==='*'||o.city===$('city').value);return $('office').value==='*'?offices:offices.filter(o=>o.id===$('office').value)}
function fillProcedures(){const set=new Set(selectedOffices().flatMap(o=>o.procedures.map(procedureFor).filter(Boolean)));$('procedure').innerHTML='<option value="">Selecciona un trámite</option>';[...set].sort((a,b)=>a.localeCompare(b,'es')).forEach(s=>$('procedure').add(new Option(s,s)));$('procedure').disabled=!set.size}
async function setup(){if(vaultBusy)return;const raw=localStorage.getItem(storageKey);const pass=$('passphrase').value;if(pass.length<10){alert('Usa una clave de al menos 10 caracteres.');return}vaultBusy=true;$('unlock').disabled=true;try{if(raw){const v=JSON.parse(raw);window.ccSalt=v.salt;vaultKey=await derive(pass,un64(v.salt));records=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(v.iv)},vaultKey,un64(v.data))))}else{window.ccSalt=b64(crypto.getRandomValues(new Uint8Array(16)));vaultKey=await derive(pass,un64(window.ccSalt));records=[];await saveVault()}$('welcome').hidden=true;$('workspace').hidden=false;render();startReminders();startMonitorPanel()}catch{alert('No se pudo abrir el espacio. Comprueba la clave. Los datos cifrados no se han modificado.')}finally{vaultBusy=false;$('unlock').disabled=false}}
$('unlock').addEventListener('click',setup);$('passphrase').addEventListener('keydown',e=>{if(e.key==='Enter')setup()});$('lock').addEventListener('click',()=>{if(vaultBusy)return;stopReminders();stopMonitorPanel();vaultKey=null;records=[];clearPrepared();clearReceived();$('client-filter').value='';$('record-count').textContent='';$('history').replaceChildren();$('result').replaceChildren();$('result').hidden=true;$('request-form').reset();fillCities();$('workspace').hidden=true;$('welcome').hidden=false;$('passphrase').value=''});
$('demo-record').addEventListener('click',()=>{
  if(!localLab||!vaultKey||!directory)return;
  const n=records.filter(r=>String(r.client||'').startsWith('DEMO-LOCAL')).length+1;
  $('client-name').value='Persona de prueba '+n;
  $('document-type').value='NIE';
  $('document-number').value='DEMO-NIE-'+n;
  $('client-nationality').value='Marruecos';
  $('client-phone').value='000000000';
  $('client-email').value='';
  $('client').value='DEMO-LOCAL-'+n;
  $('client-consent').checked=false;
  $('province').value=directory.provinces.find(p=>p.name==='Zaragoza')?.name||directory.provinces[0]?.name||'';
  fillCities();
  if($('procedure').options.length>1)$('procedure').selectedIndex=1;
});
$('province').addEventListener('change',fillCities);$('city').addEventListener('change',fillOffices);$('office').addEventListener('change',fillProcedures);
$('request-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const result=$('result');
  const submit=e.submitter||$('save-request');
  const startNow=realLocal&&submit.id==='save-and-monitor';
  let saved=false;
  const showError=message=>{result.hidden=false;result.textContent=message};
  if(!vaultKey||vaultBusy){showError('Abre el espacio local o espera a que termine el guardado.');return}
  const from=$('from').value,to=$('to').value;
  if(from&&to&&from>to){showError('La fecha final debe ser igual o posterior a la fecha inicial.');return}
  const office=$('office').value;
  const p=directory?.provinces.find(x=>x.name===$('province').value);
  const offices=(p?.offices||[]).filter(o=>$('city').value==='*'||o.city===$('city').value);
  const selected=office==='*'?offices:offices.filter(o=>o.id===office);
  if(!selected.length||!$('procedure').value){showError('Selecciona una provincia, localidad, oficina y trámite disponibles.');return}
  const clientName=$('client-name')?.value.trim()||'';
  const documentType=$('document-type')?.value||'';
  const documentNumber=$('document-number')?.value.trim()||'';
  const nationality=$('client-nationality')?.value.trim()||'';
  const phone=$('client-phone')?.value.trim()||'';
  const email=$('client-email')?.value.trim()||'';
  const consent=$('client-consent');
  if(consent&&(!consent.checked||!clientName||!documentType||!documentNumber||!phone)){
    showError('Completa los datos obligatorios y confirma la autorización del cliente.');return
  }
  if(realLocal&&documentType==='NIE'&&(!/^[XYZ]\d{7}[A-Z]$/i.test(documentNumber)||!nationality)){showError('Para una ficha NIE real, introduce un NIE con formato válido y el país de nacionalidad. No uses ejemplos ficticios.');return}
  const r={id:crypto.randomUUID(),...(realLocal?{mode:'REAL'}:{}),client:$('client').value.trim(),clientName,documentType,documentNumber,nationality,phone,email,consentAt:consent?new Date().toISOString():null,province:$('province').value,city:$('city').value==='*'?'Cualquier localidad':$('city').value,office:office==='*'?`Cualquier oficina (${offices.length})`:selected[0].name,officeId:office,procedure:$('procedure').value,from,to,created:new Date().toISOString(),issue:''};
  if(startNow){try{if(!monitorAudio)monitorAudio=new AudioContext();void monitorAudio.resume().catch(()=>{})}catch{}}
  vaultBusy=true;submit.disabled=true;$('lock').disabled=true;
  try{
    const nextRecords=[r,...records];
    await saveVault(nextRecords);
    records=nextRecords;saved=true;render();result.hidden=false;
    result.textContent=realLocal?'Ficha real guardada y cifrada. Pulsa «Activar búsqueda» en el expediente para recibir nuevos avisos. / تم الحفظ، اضغط تشغيل البحث في ملف العميل.':localLab?'Ficha de prueba guardada y cifrada. Selecciónala en el historial para importarla en la extensión.':'Solicitud guardada y cifrada en este navegador. La búsqueda no se ha iniciado. Para preparar la prueba, abre el enlace del historial y publica solo los criterios de búsqueda en GitHub. Se requiere una integración del trámite verificada.';
    $('request-form').reset();fillCities()
  }catch{
    showError('No se pudo guardar la solicitud en este navegador. Los campos se conservan para que puedas volver a intentarlo.')
  }finally{vaultBusy=false;submit.disabled=false;$('lock').disabled=false}
  if(saved&&startNow){
    if(monitorCanStart()&&criteriaForRecord(r)){await runMonitor(r);$('automatic-monitor').scrollIntoView({behavior:'smooth',block:'start'});}
    else{result.textContent='Ficha guardada. No se inició la búsqueda: comprueba los criterios y si ya hay una búsqueda activa. / تم الحفظ؛ لم يبدأ البحث، تحقق من الخيارات أو البحث النشط.'}
  }
});
$('clear-profile').addEventListener('click',clearPrepared);
function prepareRecord(prepare){
  if(prepare&&vaultKey&&!vaultBusy){
    clearPrepared();
    const r=records.find(r=>r.id===prepare.dataset.prepare);
    if(!r||r.documentType!=='NIE'||!r.clientName||!r.documentNumber||!r.consentAt)return;
    $('prepared-nie').textContent=r.documentNumber;
    $('prepared-name').textContent=r.clientName;
    $('prepared-nationality').textContent=r.nationality||'';
    $('prepared-province').textContent=r.province||'';
    $('prepared-city').textContent=r.city||'';
    $('prepared-office').textContent=r.office||'';
    $('prepared-procedure').textContent=r.procedure||'';
    $('prepared-profile').dataset.anyOffice=String(r.officeId==='*');
    $('prepared-profile').dataset.preparedAt=String(Date.now());
    $('prepared-profile').dataset.recordId=r.id;
    $('prepared-profile').hidden=false;
    $('prepared-profile').scrollIntoView({block:'nearest'});
    return;
  }
}
$('follow-list').addEventListener('click',async e=>{
  const follow=e.target.closest('button[data-follow]');if(follow){await changeFollowup(follow);return}
  prepareRecord(e.target.closest('button[data-prepare]'));
});
$('history').addEventListener('click',async e=>{
  const start=e.target.closest('button[data-monitor-start]');
  if(start){const record=records.find(r=>r.id===start.dataset.monitorStart);if(record)await runMonitor(record);return}
  const follow=e.target.closest('button[data-follow]');if(follow){await changeFollowup(follow);return}
  const prepare=e.target.closest('button[data-prepare]');if(prepare){prepareRecord(prepare);return}
  const button=e.target.closest('button[data-delete]');
  if(!button||!vaultKey||vaultBusy)return;
  const deleting=records.find(r=>r.id===button.dataset.delete);
  if(realLocal&&deleting?.monitorJob){
    if(monitorPending||!monitorSnapshot){alert("Comprueba la conexión del motor antes de eliminar el expediente.");return}
    if(monitorSnapshot.jobId===deleting.monitorJob&&!(await stopActiveMonitor()))return;
  }
  const nextRecords=records.filter(r=>r.id!==button.dataset.delete);
  vaultBusy=true;button.disabled=true;$('lock').disabled=true;
  try{await saveVault(nextRecords);records=nextRecords;render()}
  catch{$('result').hidden=false;$('result').textContent='No se pudo eliminar la solicitud. Vuelve a intentarlo.';button.disabled=false}
  finally{vaultBusy=false;$('lock').disabled=false}
});
$('client-filter').addEventListener('input',()=>{if(vaultKey&&!vaultBusy)render()});
function clearReceived(){
  $('incoming-result').value='';delete $('incoming-result').dataset.accepted;
  $('result-inbox').hidden=true;$('received-preview').textContent='';
  $('save-received').hidden=true;$('cancel-received').hidden=true;
}
function readIncoming(){try{return JSON.parse($('incoming-result').value)}catch{return null}}
$('incoming-result').addEventListener('input',()=>{
  delete $('incoming-result').dataset.accepted;
  if((!localLab&&!realLocal)||!vaultKey||vaultBusy)return;
  const checked=validateObservation(readIncoming(),records,Date.now(),observationMode);
  $('result-inbox').hidden=false;$('save-received').hidden=true;$('cancel-received').hidden=false;
  if(checked.state==='DUPLICATE'){
    $('incoming-result').dataset.accepted='duplicate';
    $('received-preview').textContent='Este resultado ya está guardado.';
    return;
  }
  if(checked.state!=='READY'){$('received-preview').textContent='Resultado no válido o ficha no encontrada. No se ha guardado.';return}
  $('received-preview').textContent=(checked.record.clientName||checked.record.client||'Cliente')+' · '+observationLabels[checked.observation.state]+' · '+new Date(checked.observation.at).toLocaleString('es-ES');
  $('save-received').hidden=false;$('incoming-result').dataset.accepted='yes';
});
$('cancel-received').addEventListener('click',()=>{if(!vaultBusy)clearReceived()});
$('save-received').addEventListener('click',async()=>{
  if((!localLab&&!realLocal)||!vaultKey||vaultBusy)return;
  const checked=attachObservation(readIncoming(),records,Date.now(),observationMode);
  if(checked.state!=='SAVED'){$('received-preview').textContent='No se ha guardado: ficha eliminada, duplicada o resultado caducado.';$('save-received').hidden=true;return}
  vaultBusy=true;$('lock').disabled=true;$('save-received').disabled=true;
  try{
    await saveVault(checked.records);records=checked.records;clearReceived();render();
    $('result-inbox').hidden=false;$('received-preview').textContent=realLocal?'Observación del portal guardada y cifrada en el expediente. No confirma una reserva ni disponibilidad actual.':'Resultado de prueba guardado y cifrado en el expediente del cliente. No hay reserva real.';
  }catch{$('received-preview').textContent='No se pudo guardar. Inténtalo otra vez.'}
  finally{vaultBusy=false;$('lock').disabled=false;$('save-received').disabled=false}
});
try{directory=await(await fetch('./oficinas-extranjeria.json')).json();$('directory-date').textContent=directory.retrieved_at;fillProvinces()}catch{$('directory-date').textContent='no disponible';}
