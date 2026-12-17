export const demoStateLabels=Object.freeze({
  DEMO_SLOTS_FOUND:"Citas FICTICIAS disponibles",
  DEMO_NO_SLOTS:"Sin citas ficticias",
  DEMO_ERROR:"Error técnico simulado",
  DEMO_VERIFICATION:"Verificación humana simulada",
  DEMO_BLOCKED:"Acceso rechazado simulado",
  DEMO_UNKNOWN:"Resultado desconocido simulado"
});
export const realStateLabels=Object.freeze({
  POSSIBLE_SLOTS:"Posibles citas disponibles — por verificar",
  CLAVE_SLOTS_INDICATED:"Sin citas sin Cl@ve; el portal indica disponibilidad con Cl@ve (fecha no verificada)",
  NO_SLOTS_WITHOUT_CLAVE:"Sin citas sin Cl@ve; con Cl@ve no comprobado",
  NO_SLOTS:"Sin citas según la página (alcance no especificado)",
  ERROR_TECNICO:"Error técnico del portal",
  NEEDS_ACTION:"Verificación humana necesaria",
  ACCESS_REJECTED:"Acceso rechazado",
  REVIEW_MANUALLY:"Resultado no reconocido — revisión manual"
});
export function labelsFor(mode){return mode==="DEMO"?demoStateLabels:mode==="REAL"?realStateLabels:null}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validateObservation(raw,records,now=Date.now(),expectedMode="DEMO"){
  const labels=labelsFor(expectedMode);
  if(!labels||!raw||typeof raw!=="object"||raw.mode!==expectedMode||!uuid.test(raw.id||"")||!uuid.test(raw.recordId||"")||!Object.hasOwn(labels,raw.state)||!Number.isSafeInteger(raw.at)||raw.at>now||now-raw.at>900000)return {state:"INVALID"};
  const r=records.find(r=>r.id===raw.recordId);
  if(!r||(expectedMode==="REAL"&&r.mode!=="REAL")||(expectedMode==="DEMO"&&r.mode==="REAL"))return {state:"MISSING_RECORD"};
  if(records.some(r=>Array.isArray(r.observations)&&r.observations.some(o=>o.id===raw.id)))return {state:"DUPLICATE"};
  return {state:"READY",record:r,observation:{id:raw.id,state:raw.state,at:raw.at,mode:expectedMode}};
}
export function attachObservation(raw,records,now=Date.now(),expectedMode="DEMO"){
  const checked=validateObservation(raw,records,now,expectedMode);
  if(checked.state!=="READY")return checked;
  return {state:"SAVED",records:records.map(r=>r.id===checked.record.id?{...r,observations:[checked.observation,...(Array.isArray(r.observations)?r.observations:[])].slice(0,100)}:r)};
}
export function filterRecords(records,query){
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const q=norm(query);return q?records.filter(r=>[r.clientName,r.client,r.documentNumber,r.province,r.procedure].some(v=>norm(v).includes(q))):records;
}
