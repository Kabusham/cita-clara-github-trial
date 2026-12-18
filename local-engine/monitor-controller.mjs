import {normalizeCriteria} from "./availability-scheduler.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const activeStates=new Set(["WAITING","CHECKING"]);
export function createMonitorController(scheduler){
  let jobId=null;
  const snapshot=()=>({sourceReady:scheduler.sourceReady===true,jobId,...scheduler.snapshot()});
  return {
    snapshot,
    start(input){
      if(!input||typeof input!=="object"||Object.keys(input).some(k=>!["jobId","criteria"].includes(k))||!uuid.test(input.jobId||"")||!normalizeCriteria(input.criteria))
        return {http:400,body:{error:"INVALID_CRITERIA"}};
      if(activeStates.has(scheduler.snapshot().status))return {http:409,body:{error:"ALREADY_RUNNING",monitor:snapshot()}};
      const response=scheduler.start(input.criteria);
      if(!response.accepted){
        if(response.reason==="SOURCE_UNAVAILABLE")jobId=null;
        return {http:response.reason==="ALREADY_RUNNING"?409:response.reason==="SOURCE_UNAVAILABLE"?503:400,
        body:{error:response.reason,monitor:snapshot()}};}
      jobId=input.jobId;
      return {http:200,body:{monitor:snapshot()}};
    },
    stop(input){
      if(!input||Object.keys(input).some(k=>k!=="jobId")||!uuid.test(input.jobId||"")||input.jobId!==jobId)
        return {http:409,body:{error:"JOB_CHANGED",monitor:snapshot()}};
      scheduler.stop();jobId=null;
      return {http:200,body:{monitor:snapshot()}};
    },
  };
}
