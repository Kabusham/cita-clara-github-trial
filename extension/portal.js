function portalAction(command={mode:"inspect"}, env=globalThis){
  const doc=env.document, loc=env.location;
  const hosts=["icp.administracionelectronica.gob.es","citaprevia.administracionelectronica.gob.es"];
  const localDemo=loc.origin==="http://127.0.0.1:8765"&&doc.getElementById?.("cita-clara-offline-demo")?.textContent==="DEMO LOCAL SIN ENVÍO";
  const demoResults={"/demo-result/available":"DEMO_SLOTS_FOUND","/demo-result/empty":"DEMO_NO_SLOTS","/demo-result/error":"DEMO_ERROR","/demo-result/verification":"DEMO_VERIFICATION","/demo-result/blocked":"DEMO_BLOCKED","/demo-result/unknown":"DEMO_UNKNOWN"};
  if(localDemo&&Object.hasOwn(demoResults,loc.pathname)){
    const marker=doc.getElementById?.("cita-clara-demo-result");
    if(command.mode!=="inspect"||!marker||marker.hidden||!marker.getClientRects().length||marker.dataset.state!==demoResults[loc.pathname])return {state:"REVIEW_MANUALLY",fields:[],demo:true};
    return {state:demoResults[loc.pathname],fields:[],demo:true};
  }
  const demo=localDemo&&loc.pathname==="/demo-form";
  if(!demo&&(loc.protocol!=="https:"||!hosts.includes(loc.hostname)||!/^\/icpplus(?:\/|$)/i.test(loc.pathname)))return {state:"WRONG_PAGE",fields:[]};
  const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
  const canonical=s=>normalize(s).replace(/\bn\s*\.?\s*i\s*\.?\s*e\b\.?/g,"nie").replace(/\bn\s*\.?\s*i\s*\.?\s*f\b\.?/g,"nif").replace(/\bd\s*\.?\s*n\s*\.?\s*i\b\.?/g,"dni");
  const body=normalize(doc.body?.innerText);
  const visible=e=>!!(e&&!e.hidden&&e.getClientRects().length&&env.getComputedStyle(e).visibility==="visible");
  const stop=(state)=>({state,fields:[],demo, ...(demo?{}:{official:true,host:loc.hostname})});
  if(/request rejected|access denied|unusual traffic|too many requests|demasiadas peticiones|acceso denegado|solicitud rechazada|\b429\b/.test(body))return stop("ACCESS_REJECTED");
  if(/captcha|verifica que eres humano|comprueba que eres humano|verify you are human/.test(body)||[...doc.querySelectorAll('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],input[name*="captcha" i]')].some(visible))return stop("NEEDS_ACTION");
  if(/se ha producido un error en el sistema|error interno del servidor|servicio temporalmente no disponible/.test(body))return stop("ERROR_TECNICO");
  // Observed ICP+ message (17/12/2026): absence is limited to unauthenticated
  // booking, and a separate notice may mention availability with Cl@ve.
  // Neither message proves that any specific date/time can be booked.
  if(!demo&&/no (?:hay|existen) citas disponibles para (?:la )?reserva sin cl(?:@|a)ve\b/.test(body)){
    const lines=String(doc.body?.innerText||"").split(/[\r\n.!?]+/).map(normalize);
    const claveNotice=lines.some(line=>/\b(?:tiene|tienen) a su disposicion mediante el uso de cl(?:@|a)ve[,;:]?\s+citas disponibles para su reserva\b/.test(line)&&!/\bno\s+(?:tiene|tienen)\b/.test(line));
    return stop(claveNotice?"CLAVE_SLOTS_INDICATED":"NO_SLOTS_WITHOUT_CLAVE");
  }
  if(/no (?:hay|existen) citas disponibles|no hay citas en este momento|no hay citas para el tramite/.test(body))return stop("NO_SLOTS");
  // Positive production detection is provisional: require an exact visible heading AND
  // a visible, enabled appointment choice containing both a date and time.
  // Never infer availability from "Solicitar cita", explanatory prose, or page title alone.
  if(!demo&&["inspect","observe"].includes(command.mode)){
    const headings=[...doc.querySelectorAll("h1,h2,h3,h4,legend")].filter(visible);
    const heading=headings.some(e=>/^(?:citas disponibles|selecciona(?:r)? (?:una )?cita|seleccione (?:una )?cita|seleccion de cita)$/.test(normalize(e.innerText)));
    // A positive signal includes structured, validated date/time evidence.
    // Read only individual appointment controls, never page prose or input values.
    const parseChoice=text=>{
      if(typeof text!=="string"||text.length>500)return null;
      const dates=[...text.matchAll(/\b(?:(\d{1,2})[/-](\d{1,2})[/-](20\d{2})|(20\d{2})-(\d{2})-(\d{2}))\b/g)];
      const times=[...text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)];
      if(dates.length!==1||times.length!==1)return null;
      const [,d,m,y,isoY,isoM,isoD]=dates[0];
      const date=(isoY||y)+"-"+(isoM||m).padStart(2,"0")+"-"+(isoD||d).padStart(2,"0");
      const parsed=new Date(date+"T00:00:00Z");
      if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==date)return null;
      const time=times[0][1].padStart(2,"0")+":"+times[0][2];
      return {date,time};
    };
    if(heading){
      const disabled=e=>e.disabled||e.matches?.(":disabled")===true||e.getAttribute?.("aria-disabled")==="true";
      const choices=[...doc.querySelectorAll('input[type="radio"],select')].filter(e=>visible(e)&&!disabled(e)&&!e.readOnly&&!e.closest?.("[inert],[hidden],[aria-hidden=true]"));
      const slots=new Map();
      for(const e of choices){
        const texts=e.tagName==="SELECT"?[...e.options].filter(o=>!disabled(o)&&!o.hidden&&!o.parentElement?.disabled&&!o.parentElement?.hidden&&o.value).map(o=>o.text||""):
          [[...(e.labels||[])].filter(label=>!label.hidden&&(!label.getClientRects||visible(label))).map(label=>label.innerText||"").join(" ")];
        for(const value of texts){
          const slot=parseChoice(value);
          if(slot)slots.set(slot.date+" "+slot.time,slot);
        }
      }
      if(slots.size&&slots.size<=1000)return {...stop("POSSIBLE_SLOTS"),slots:[...slots.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,slot])=>slot)};
    }
  }
  // Passive reads never return field metadata or values, and never write.
  if(command.mode==="observe")return stop("NO_SIGNAL");
  const candidates=[...doc.querySelectorAll('select,input[type="text"],input[type="tel"],input[type="email"],input:not([type])')].filter(e=>visible(e)&&!e.disabled&&!e.readOnly);
  const fields=candidates.flatMap((e,index)=>{
    const ariaRefs=(e.getAttribute("aria-labelledby")||"").split(/\s+/).filter(Boolean).map(id=>doc.getElementById?.(id)?.innerText||"").join(" ").trim();
    const label=[...(e.labels||[])].map(x=>x.innerText).join(" ").trim()||e.getAttribute("aria-label")||ariaRefs||e.getAttribute("title")||e.getAttribute("placeholder")||"";
    const hint=canonical(label+" "+e.name+" "+e.id);
    if(!label||/captcha|password|contrasena|codigo|pin|verifica|confirmacion|token/.test(hint))return [];
    if(e.tagName==="SELECT"){
      if(!/provincia|oficina|tramite|nacionalidad|pais|tipo.*documento|tipo.*identificacion/.test(hint))return [];
      const options=[...e.options].map((o,i)=>({index:i,label:o.text.trim(),disabled:o.disabled||o.parentElement?.disabled||!o.value})).filter(o=>!o.disabled);
      return options.length?[{index,label,kind:"select",options,selectedIndex:Number.isInteger(e.selectedIndex)?e.selectedIndex:-1}]:[];
    }
    if(!/nombre|apellido|pasaporte|documento|identidad|\bnie\b|\bnif\b|\bdni\b|telefono|correo|email/.test(hint))return [];
    return [{index,label,kind:"text"}];
  });
  // The bulk form is enabled only for the three observed applicant labels, once each.
  const roleOf=f=>{
    const label=canonical(f.label).replace(/^[*\s]+/,"").replace(/\s*campo obligatorio\s*$/,"").trim();
    if(f.kind==="text"&&/^nie\s*:?$/.test(label))return "nie";
    if(f.kind==="text"&&/^nombre y apellidos\s*:?$/.test(label))return "name";
    if(f.kind==="select"&&/^pais de nacionalidad\s*:?$/.test(label))return "nationality";
    return null;
  };
  const roles=["nie","name","nationality"];
  const matches=roles.map(role=>fields.filter(f=>roleOf(f)===role));
  const batch=matches.every(m=>m.length===1&&candidates[m[0].index].form)&&new Set(matches.map(m=>candidates[m[0].index].form)).size===1
    ?Object.fromEntries(roles.map((role,i)=>[role,matches[i][0]])):null;
  if(command.mode==="inspect"){
    const state=fields.length?"FORM_READY":normalize(doc.title)==="opciones de la cita"?"MANUAL_OPTIONS":"REVIEW_MANUALLY";
    return {state,fields,batch,demo,...(demo?{}:{official:true,host:loc.hostname})};
  }
  function prepare(entry,expected){
    const field=fields.find(f=>f.index===entry?.index&&f.label===entry.label&&f.kind===entry.kind);
    if(!field||(expected&&field!==expected))return {error:"FORM_CHANGED"};
    const el=candidates[field.index];
    if(field.kind==="select"){
      const option=field.options.find(o=>o.index===entry.optionIndex&&o.label===entry.optionLabel);
      if(!option)return {error:"FORM_CHANGED"};
      return {el,selectedIndex:option.index};
    }
    const value=entry.value;
    if(typeof value!=="string"||!value.trim()||value.length>200||/[\r\n]/.test(value)||(Number.isInteger(el.maxLength)&&el.maxLength>=0&&value.length>el.maxLength))return {error:"INVALID_ACTION"};
    return {el,value};
  }
  const assign=p=>{if("selectedIndex" in p)p.el.selectedIndex=p.selectedIndex;else p.el.value=p.value;};
  const notify=p=>{p.el.dispatchEvent(new env.Event("input",{bubbles:true}));p.el.dispatchEvent(new env.Event("change",{bubbles:true}));};
  const matchesValue=p=>"selectedIndex" in p?p.el.selectedIndex===p.selectedIndex:p.el.value===p.value;
  const stillEditable=p=>p.el.isConnected!==false&&visible(p.el)&&!p.el.disabled&&!p.el.readOnly;
  if(command.mode==="fill_batch"){
    if(!batch)return stop("FORM_CHANGED");
    if(command.confirmed!==true||!command.entries||typeof command.entries!=="object"||Object.keys(command.entries).length!==3||!roles.every(role=>Object.hasOwn(command.entries,role)))return stop("INVALID_ACTION");
    // All fields and choices must validate before any write.
    const planned=roles.map(role=>prepare(command.entries[role],batch[role]));
    const rejected=planned.find(p=>p.error);
    if(rejected)return stop(rejected.error);
    if(!planned.every(stillEditable))return stop("FORM_CHANGED");
    try{
      for(const p of planned)assign(p);
      if(!planned.every(matchesValue))return stop("PARTIAL_REVIEW");
      for(const p of planned){
        if(!planned.every(stillEditable))return stop("PARTIAL_REVIEW");
        notify(p);
      }
      return stop(planned.every(p=>stillEditable(p)&&matchesValue(p))?"BATCH_FILLED":"PARTIAL_REVIEW");
    }catch{return stop("PARTIAL_REVIEW")}
  }
  if(command.mode!=="fill")return stop("INVALID_ACTION");
  const planned=prepare(command);
  if(planned.error)return stop(planned.error);
  try{
    assign(planned);
    notify(planned);
    return stop(stillEditable(planned)&&matchesValue(planned)?"FIELD_FILLED":"PARTIAL_REVIEW");
  }catch{return stop("PARTIAL_REVIEW")}
}
if(typeof module!=='undefined')module.exports={portalAction};
