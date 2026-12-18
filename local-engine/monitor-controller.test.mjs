import test from "node:test";
import assert from "node:assert/strict";
import {AvailabilityScheduler,createProductionScheduler} from "./availability-scheduler.mjs";
import {createMonitorController} from "./monitor-controller.mjs";
const criteria={province:"Bizkaia",office:"Cualquier oficina",procedure:"Toma de huellas",from:"2026-12-18",to:"2027-01-18",period:"any"};
const jobId="12345678-1234-4234-8234-123456789abc",other="12345678-1234-4234-8234-123456789abd";
test("no real source, no job, no scheduled check",()=>{
 const c=createMonitorController(createProductionScheduler());
 assert.equal(c.snapshot().sourceReady,false);
 assert.equal(c.start({jobId,criteria}).http,503);
 assert.equal(c.snapshot().jobId,null);assert.equal(c.snapshot().nextCheckAt,null);
 assert.equal(c.start({jobId,criteria,client:"private"}).http,400);
 assert.equal(c.start({jobId,criteria:{...criteria,nie:"private"}}).http,400);
});
test("one job, opaque id, cancellation",()=>{
 const s=new AvailabilityScheduler({source:{id:"fixture",supports:()=>true,check:()=>assert.fail("should be stopped") },clock:{now:Date.now,setTimeout,clearTimeout}});
 const c=createMonitorController(s);
 assert.equal(c.start({jobId,criteria}).http,200);
 assert.equal(c.snapshot().jobId,jobId);assert.equal(c.snapshot().status,"WAITING");
 assert.equal(c.start({jobId:other,criteria}).http,409);
 assert.equal(c.stop({jobId:other}).http,409);
 assert.equal(c.stop({jobId}).http,200);assert.equal(c.snapshot().status,"STOPPED");assert.equal(c.snapshot().jobId,null);
});
