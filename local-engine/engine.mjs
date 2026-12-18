export function diagnose(scenario, criteria, today){
  const validDate=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===s};
  if(!validDate(today)||!validDate(criteria.from)||!validDate(criteria.to)||criteria.from>criteria.to||!["earliest","latest"].includes(criteria.preference)||!["any","morning","afternoon"].includes(criteria.period))return {state:"INVALID_CRITERIA",slots:[]};
  const known={empty:"NO_SLOTS",captcha:"NEEDS_ACTION",blocked:"ACCESS_REJECTED",timeout:"ERROR_TECNICO",unknown:"UNKNOWN_RESULT"};
  if(Object.hasOwn(known,scenario))return {state:known[scenario],slots:[]};
  if(scenario!=="available")return {state:"UNKNOWN_RESULT",slots:[]};
  const days=[1,3,7].map(n=>{const d=new Date(today+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)});
  let slots=days.flatMap(date=>["09:30","15:30"].map(time=>({date,time}))).filter(s=>s.date>=today&&s.date>=criteria.from&&s.date<=criteria.to&&(criteria.period==="any"||(criteria.period==="morning"?s.time<"12:00":s.time>="12:00")));
  if(criteria.preference==="latest")slots.reverse();
  return {state:slots.length?"DEMO_SLOTS_FOUND":"NO_MATCHING_SLOTS",slots};
}
export function transition(record, action, today){
  if(!record||!action)return {error:"INVALID_ACTION"};
  if(action.type==="archive")return {...record,archived:true,slots:[],state:"ARCHIVED"};
  if(action.type==="restore"&&record.archived)return {...record,archived:false,state:"READY",slots:[]};
  if(record.archived)return {error:"ARCHIVED"};
  if(action.type==="stop")return {...record,state:"STOPPED",slots:[]};
  if(action.type==="test")return {...record,...diagnose(action.scenario,action.criteria,today)};
  return {error:"INVALID_ACTION"};
}
