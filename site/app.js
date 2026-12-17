import {labelsFor,validateObservation,attachObservation,filterRecords} from "./observations.mjs";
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
  $('brand-mode').textContent='PANEL REAL LOCAL';
  $('header-pill').textContent='Solo este navegador';
  $('welcome-text').textContent='Espacio real independiente del laboratorio. Guarda los datos cifrados en este navegador; no se publican en GitHub. Usa solo datos propios o autorizados.';
  $('privacy-copy').textContent='Los datos se guardan cifrados en este navegador. No se envían a GitHub ni al servidor local.';
  $('public-test-notice').hidden=true;$('public-status-notice').hidden=true;
  $('inbox-title').textContent='Resultado del portal (observación manual)';
  $('save-request').textContent='Guardar ficha real / حفظ ملف العميل';
}
function procedureFor(raw){let s=String(raw||'').trim();if(!s)return null;if(/^cita previa para tramitar cartas? de invitaci[oó]n\s*:/i.test(s))return 'Cartas de Invitación';if(/^solicitud(?:es)? de asilo y refugio|^solicitud de asilo/i.test(s))return 'POLICÍA-SOLICITUD DE ASILO';if(/expedici[oó]n de tie|toma de huellas/i.test(s))return 'POLICÍA-TOMA DE HUELLAS (EXPEDICIÓN DE TARJETA) INICIAL, RENOVACIÓN, DUPLICADO Y LEY 14/2013';if(/pr[oó]rrogas? de estancia/i.test(s))return 'POLICÍA-PRÓRROGA DE ESTANCIA';if(/https?:\/\/|www\.|\S+@|\d{7,}|^horario|^lunes/i.test(s))return null;return s}
async function derive(pass,salt){const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
const b64=b=>{const bytes=new Uint8Array(b);let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)};const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function saveVault(nextRecords=records){const existing=JSON.parse(localStorage.getItem(storageKey)||'{}');const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},vaultKey,new TextEncoder().encode(JSON.stringify(nextRecords)));localStorage.setItem(storageKey,JSON.stringify({salt:existing.salt||window.ccSalt,iv:b64(iv),data:b64(encrypted)}))}
function openIssue(r){if(!repository){return ''}const clean={province:r.province,city:r.city,office:r.officeId==='*'?'Cualquier oficina':r.office,office_id:r.officeId,procedure:r.procedure,from:r.from,to:r.to,frequency_minutes:10};const body=`Solicitud de prueba Cita Clara. No incluyas datos personales.\n\n<!-- CITA-CLARA-REQUEST -->\n${JSON.stringify(clean,null,2)}\n<!-- FIN CITA-CLARA-REQUEST -->`;const title=`Búsqueda: ${r.city} · ${r.procedure}`;return `https://github.com/${repository}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=busqueda-cita`}
function clearPrepared(){const el=$('prepared-profile');el.hidden=true;delete el.dataset.preparedAt;delete el.dataset.recordId;delete el.dataset.anyOffice;for(const id of ['prepared-nie','prepared-name','prepared-nationality','prepared-province','prepared-city','prepared-office','prepared-procedure'])$(id).textContent='';}
function render(){
  clearPrepared();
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
    return `<div class="history-item"><strong>${esc(name)} · ${esc(r.procedure)}</strong><small>${esc(r.city)}, ${esc(r.province)} · ${esc(r.office)}</small>${details?`<small>Datos privados: ${esc(details)}</small>`:''}<small>${esc(r.from||'Sin fecha inicial')} → ${esc(r.to||'Sin fecha límite')}</small><span class="state">Guardada cifrada en este navegador</span>${observationList}<p>${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Preparar criterios de búsqueda en GitHub ↗</a>`:realLocal?'Comprobación manual; no inicia una búsqueda ni reserva.':'La publicación en GitHub requiere abrir el sitio desde GitHub Pages.'}</p>${eligible?`<button class="secondary small" type="button" data-prepare="${esc(r.id)}">Preparar ficha para extensión</button> `:''}<button class="secondary small" type="button" data-delete="${esc(r.id)}">Eliminar del historial local</button></div>`
  }).join('')
}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function fillProvinces(){directory.provinces.forEach(p=>$('province').add(new Option(p.name,p.name)))}
function fillCities(){const p=directory?.provinces.find(x=>x.name===$('province').value);$('city').innerHTML='<option value="">Selecciona una localidad</option>';[...new Set((p?.offices||[]).map(o=>o.city))].sort((a,b)=>a.localeCompare(b,'es')).forEach(x=>$('city').add(new Option(x,x)));if(p&&p.offices.length){$('city').add(new Option('Cualquier localidad','*'),1);$('city').value='*';}$('city').disabled=!p;$('office').innerHTML='<option value="">Selecciona una oficina</option>';$('office').disabled=true;$('procedure').innerHTML='<option value="">Selecciona un trámite</option>';$('procedure').disabled=true;if(p)fillOffices()}
function fillOffices(){const p=directory.provinces.find(x=>x.name===$('province').value);const offices=(p?.offices||[]).filter(o=>$('city').value==='*'||o.city===$('city').value);$('office').innerHTML='<option value="">Selecciona una oficina</option>';if(offices.length)$('office').add(new Option(`Cualquier oficina (${offices.length})`,'*'));offices.forEach(o=>$('office').add(new Option(o.name,o.id)));$('office').disabled=!offices.length;if(offices.length)$('office').value='*';fillProcedures()}
function selectedOffices(){const p=directory.provinces.find(x=>x.name===$('province').value);const offices=(p?.offices||[]).filter(o=>$('city').value==='*'||o.city===$('city').value);return $('office').value==='*'?offices:offices.filter(o=>o.id===$('office').value)}
function fillProcedures(){const set=new Set(selectedOffices().flatMap(o=>o.procedures.map(procedureFor).filter(Boolean)));$('procedure').innerHTML='<option value="">Selecciona un trámite</option>';[...set].sort((a,b)=>a.localeCompare(b,'es')).forEach(s=>$('procedure').add(new Option(s,s)));$('procedure').disabled=!set.size}
async function setup(){if(vaultBusy)return;const raw=localStorage.getItem(storageKey);const pass=$('passphrase').value;if(pass.length<10){alert('Usa una clave de al menos 10 caracteres.');return}vaultBusy=true;$('unlock').disabled=true;try{if(raw){const v=JSON.parse(raw);window.ccSalt=v.salt;vaultKey=await derive(pass,un64(v.salt));records=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(v.iv)},vaultKey,un64(v.data))))}else{window.ccSalt=b64(crypto.getRandomValues(new Uint8Array(16)));vaultKey=await derive(pass,un64(window.ccSalt));records=[];await saveVault()}$('welcome').hidden=true;$('workspace').hidden=false;render()}catch{alert('No se pudo abrir el espacio. Comprueba la clave. Los datos cifrados no se han modificado.')}finally{vaultBusy=false;$('unlock').disabled=false}}
$('unlock').addEventListener('click',setup);$('passphrase').addEventListener('keydown',e=>{if(e.key==='Enter')setup()});$('lock').addEventListener('click',()=>{if(vaultBusy)return;vaultKey=null;records=[];clearPrepared();clearReceived();$('client-filter').value='';$('record-count').textContent='';$('history').replaceChildren();$('result').replaceChildren();$('result').hidden=true;$('request-form').reset();fillCities();$('workspace').hidden=true;$('welcome').hidden=false;$('passphrase').value=''});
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
  const submit=e.currentTarget.querySelector('button[type="submit"]');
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
  vaultBusy=true;submit.disabled=true;$('lock').disabled=true;
  try{
    const nextRecords=[r,...records];
    await saveVault(nextRecords);
    records=nextRecords;render();result.hidden=false;
    result.textContent=realLocal?'Ficha real guardada y cifrada. Prepara la ficha en el historial y abre ICP+ manualmente. No se ha iniciado ninguna búsqueda.':localLab?'Ficha de prueba guardada y cifrada. Selecciónala en el historial para importarla en la extensión.':'Solicitud guardada y cifrada en este navegador. La búsqueda no se ha iniciado. Para preparar la prueba, abre el enlace del historial y publica solo los criterios de búsqueda en GitHub. Se requiere una integración del trámite verificada.';
    $('request-form').reset();fillCities()
  }catch{
    showError('No se pudo guardar la solicitud en este navegador. Los campos se conservan para que puedas volver a intentarlo.')
  }finally{vaultBusy=false;submit.disabled=false;$('lock').disabled=false}
});
$('clear-profile').addEventListener('click',clearPrepared);
$('history').addEventListener('click',async e=>{
  const prepare=e.target.closest('button[data-prepare]');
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
  const button=e.target.closest('button[data-delete]');
  if(!button||!vaultKey||vaultBusy)return;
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
