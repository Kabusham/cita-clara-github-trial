import test from "node:test";
import assert from "node:assert/strict";
import {criteriaForRecord,createMonitorClient} from "./monitor.mjs";
const record={mode:"REAL",consentAt:"2026-12-18",id:"client-id",clientName:"private",documentNumber:"private",phone:"private",email:"private",province:"Bizkaia",officeId:"*",office:"Cualquier oficina (1)",city:"Cualquier localidad",procedure:"Toma de huellas"};
const now=Date.parse("2026-12-18T23:30:00Z");
test("only authorized real records and criteria; Madrid date",()=>{
 const c=criteriaForRecord(record,now);
 assert.deepEqual(c,{province:"Bizkaia",office:"Cualquier oficina",procedure:"Toma de huellas",from:"2026-12-19",to:"9999-12-31",period:"any"});
 assert.equal(criteriaForRecord({...record,mode:"DEMO"}),null);
 assert.equal(criteriaForRecord({...record,consentAt:null}),null);
 assert.equal(criteriaForRecord({...record,city:"Bilbao"}),null);
 assert.equal(criteriaForRecord({...record,from:"2026-02-30"}),null);
 assert.equal(criteriaForRecord({...record,to:"2020-01-01"},now),null);
});
test("start uses only job UUID and criteria; fail loudly if no source",async()=>{
 const calls=[];const client=createMonitorClient(async(url,opts)=>{calls.push({url,opts});return url.endsWith("/session")?{ok:true,json:async()=>({token:"secret",monitor:{sourceReady:false}})}:{ok:false,json:async()=>({error:"SOURCE_UNAVAILABLE",monitor:{sourceReady:false}})}});
 const criteria=criteriaForRecord(record,now),jobId="12345678-1234-4234-8234-123456789abc";
 const r=await client.start(jobId,criteria);
 assert.equal(r.ok,false);assert.equal(r.error,"SOURCE_UNAVAILABLE");assert.equal(calls[1].opts.headers["X-Cita-Token"],"secret");
 assert.deepEqual(JSON.parse(calls[1].opts.body),{jobId,criteria});assert.doesNotMatch(calls[1].opts.body,/private|client-id/);
});
