function portalAction(command={mode:"inspect"}, env=globalThis){
  const doc=env.document, loc=env.location;
  const hosts=["icp.administracionelectronica.gob.es","citaprevia.administracionelectronica.gob.es"];
  if(loc.protocol!=="https:"||!hosts.includes(loc.hostname)||!/^\/icpplus(?:\/|$)/i.test(loc.pathname))return {state:"WRONG_PAGE",fields:[]};
  const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
  const body=normalize(doc.body?.innerText);
  const visible=e=>!!(e&&!e.hidden&&e.getClientRects().length&&env.getComputedStyle(e).visibility==="visible");
  const stop=(state)=>({state,fields:[]});
  if(/request rejected|access denied|unusual traffic|too many requests|demasiadas peticiones|acceso denegado|solicitud rechazada|\b429\b/.test(body))return stop("ACCESS_REJECTED");
  if(/captcha|verifica que eres humano|comprueba que eres humano|verify you are human/.test(body)||[...doc.querySelectorAll('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],input[name*="captcha" i]')].some(visible))return stop("NEEDS_ACTION");
  if(/se ha producido un error en el sistema|error interno del servidor|servicio temporalmente no disponible/.test(body))return stop("ERROR_TECNICO");
  if(/no (?:hay|existen) citas disponibles|no hay citas en este momento|no hay citas para el tramite/.test(body))return stop("NO_SLOTS");
  const candidates=[...doc.querySelectorAll('select,input[type="text"],input[type="tel"],input[type="email"],input:not([type])')].filter(e=>visible(e)&&!e.disabled&&!e.readOnly);
  const fields=candidates.flatMap((e,index)=>{
    const ariaRefs=(e.getAttribute("aria-labelledby")||"").split(/\s+/).filter(Boolean).map(id=>doc.getElementById?.(id)?.innerText||"").join(" ").trim();
    const label=[...(e.labels||[])].map(x=>x.innerText).join(" ").trim()||e.getAttribute("aria-label")||ariaRefs||e.getAttribute("title")||e.getAttribute("placeholder")||"";
    const canonical=s=>normalize(s).replace(/\bn\s*\.?\s*i\s*\.?\s*e\b\.?/g,"nie").replace(/\bn\s*\.?\s*i\s*\.?\s*f\b\.?/g,"nif").replace(/\bd\s*\.?\s*n\s*\.?\s*i\b\.?/g,"dni");
    const hint=canonical(label+" "+e.name+" "+e.id);
    if(!label||/captcha|password|contrasena|codigo|pin|verifica|confirmacion|token/.test(hint))return [];
    if(e.tagName==="SELECT"){
      if(!/provincia|oficina|tramite|nacionalidad|pais|tipo.*documento|tipo.*identificacion/.test(hint))return [];
      const options=[...e.options].map((o,i)=>({index:i,label:o.text.trim(),disabled:o.disabled||o.parentElement?.disabled||!o.value})).filter(o=>!o.disabled);
      return options.length?[{index,label,kind:"select",options}]:[];
    }
    if(!/nombre|apellido|pasaporte|documento|identidad|\bnie\b|\bnif\b|\bdni\b|telefono|correo|email/.test(hint))return [];
    return [{index,label,kind:"text"}];
  });
  if(command.mode==="inspect")return {state:fields.length?"FORM_READY":"REVIEW_MANUALLY",fields};
  if(command.mode!=="fill")return stop("INVALID_ACTION");
  const field=fields.find(f=>f.index===command.index&&f.label===command.label&&f.kind===command.kind);
  if(!field)return stop("FORM_CHANGED");
  const el=candidates[field.index];
  if(field.kind==="select"){
    const option=field.options.find(o=>o.index===command.optionIndex&&o.label===command.optionLabel);
    if(!option)return stop("FORM_CHANGED");
    el.selectedIndex=option.index;
  }else{
    if(typeof command.value!=="string"||!command.value.trim()||command.value.length>200||/[\r\n]/.test(command.value))return stop("INVALID_ACTION");
    el.value=command.value;
  }
  el.dispatchEvent(new env.Event("input",{bubbles:true}));
  el.dispatchEvent(new env.Event("change",{bubbles:true}));
  return {state:"FIELD_FILLED",fields:[]};
}
if(typeof module!=='undefined')module.exports={portalAction};
