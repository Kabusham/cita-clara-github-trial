import test from "node:test";
import assert from "node:assert/strict";
import {validateObservation,attachObservation,filterRecords} from "./observations.mjs";
const id1="dcd7a141-0199-4bf1-9e90-e1d6a4ed6523",id2="55e8918a-c49d-4c0a-a637-67f07f04e68e",attempt="8dc4b391-6562-4a7d-9f31-cf9fe9568df3";
const records=[{id:id1,clientName:"Álvaro Demo",client:"Demo-01"},{id:id2,clientName:"Persona Dos",province:"Zaragoza"}];
const raw={id:attempt,recordId:id2,state:"DEMO_SLOTS_FOUND",at:100,mode:"DEMO"};
test("filters local clients by name, reference and province",()=>{
  assert.deepEqual(filterRecords(records,"alvaro"),[records[0]]);
  assert.deepEqual(filterRecords(records,"DEMO-01"),[records[0]]);
  assert.deepEqual(filterRecords(records,"zaragoza"),[records[1]]);
  assert.deepEqual(filterRecords(records,""),records);
  assert.deepEqual(filterRecords(records,"no-match"),[]);
});
test("new observation attaches only to the exact selected client and strips extra data",()=>{
  const r=attachObservation({...raw,secret:"do not store"},records,101);
  assert.equal(r.state,"SAVED");
  assert.equal(r.records[0],records[0]);
  assert.deepEqual(r.records[1].observations,[{id:attempt,state:"DEMO_SLOTS_FOUND",at:100,mode:"DEMO"}]);
  assert.equal(records[1].observations,undefined);
  assert.equal(attachObservation(raw,r.records,101).state,"DUPLICATE");
});
test("rejects expired, future, unknown, real and orphan results",()=>{
  assert.equal(validateObservation(raw,records,900101).state,"INVALID");
  assert.equal(validateObservation(raw,records,99).state,"INVALID");
  assert.equal(validateObservation({...raw,state:"SLOTS_FOUND"},records,101).state,"INVALID");
  assert.equal(validateObservation({...raw,mode:"REAL"},records,101).state,"INVALID");
  assert.equal(validateObservation(raw,[records[0]],101).state,"MISSING_RECORD");
});

test("real results only attach to real records in real mode, never as a demo or confirmed booking",()=>{
  const result={...raw,mode:"REAL",state:"NO_SLOTS"},realRecords=[{id:id2,mode:"REAL"}];
  assert.equal(attachObservation(result,realRecords,101,"REAL").state,"SAVED");
  assert.equal(attachObservation(result,records,101,"REAL").state,"MISSING_RECORD");
  assert.equal(attachObservation(result,realRecords,101).state,"INVALID");
  assert.equal(attachObservation({...result,state:"RESERVATION_CONFIRMED"},realRecords,101,"REAL").state,"INVALID");
  assert.equal(attachObservation(raw,realRecords,101).state,"MISSING_RECORD");
});
test("Cl@ve observations retain their conditional meaning in real history without crossing into demo",()=>{
  const realRecords=[{id:id2,mode:"REAL"}];
  for(const state of ["CLAVE_SLOTS_INDICATED","NO_SLOTS_WITHOUT_CLAVE"]){
    const result={...raw,mode:"REAL",state};
    const saved=attachObservation(result,realRecords,101,"REAL");
    assert.equal(saved.state,"SAVED");
    assert.equal(saved.records[0].observations[0].state,state);
    assert.equal(attachObservation({...result,mode:"DEMO"},records,101).state,"INVALID");
  }
});
