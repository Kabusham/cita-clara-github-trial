import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {rankHistoricalProvinces,fetchProvinceDiagnostics,INDEX_URL} from "./province-diagnostics.mjs";
const directory=JSON.parse(await readFile(new URL("../site/oficinas-extranjeria.json",import.meta.url),"utf8")).provinces;
// Madrid measurement publicly reported 18/12/2026; remaining entries are test fixtures.
const index={success:true,data:{updated:"2026-12-18",alerts:{madrid:{count:1120,tramites:{huellas:{count:823,last:"2026-12-18 07:20:28"},nie:{count:105,last:"2026-12-16 07:57:50"}}},bizkaia:{tramites:{huellas:{count:20,last:"2026-12-17 10:00:00"}}},zaragoza:{tramites:{huellas:{count:1,last:"2026-12-01 09:00:00"}}},alicante:{tramites:{nie:{count:5,last:"2026-12-18 09:00:00"}}}}}};
test("checks all 52 directory provinces, prioritizes procedure-specific detection, never marks a slot",()=>{
 const r=rankHistoricalProvinces(index,directory);
 assert.equal(r.provinceCount,52);assert.equal(r.rows[0].province,"Madrid");assert.equal(r.rows[0].reportedDetections,823);assert.equal(r.rows[0].lastReportedDetection,"2026-12-18 07:20:28");
 assert.equal(r.rows[1].province,"Vizcaya / Bizkaia");
 assert.equal(r.rows.find(x=>x.province==="Alicante").classification,"NO_INDEX_DATA");
 assert.equal(r.rows.find(x=>x.province==="Alicante").reportedDetections,null);
 assert.ok(r.rows.every(x=>x.availabilityVerified===false&&!Object.hasOwn(x,"slots")));
});
test("rejects malformed, future-to-index timestamps and does not infer a procedure",()=>{
 const invalid={success:true,data:{updated:"2026-12-18",alerts:{madrid:{tramites:{huellas:{count:1,last:"2026-12-19 08:00:00"}}}}}};
 assert.equal(rankHistoricalProvinces(invalid,directory).rows.find(x=>x.province==="Madrid").classification,"NO_INDEX_DATA");
 assert.throws(()=>rankHistoricalProvinces(index,directory,"random"),/UNRECOGNIZED_INDEX/);
});
test("one read only, no identity and no retry on rejection",async()=>{
 let calls=0;
 const r=await fetchProvinceDiagnostics({provinces:directory,fetchImpl:async(url,options)=>{
   calls++;assert.equal(url,INDEX_URL);assert.equal(options.method,"GET");assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");
   return new Response(JSON.stringify(index),{headers:{"content-type":"application/json"}});
 }});
 assert.equal(r.provinceCount,52);assert.equal(calls,1);
 await assert.rejects(fetchProvinceDiagnostics({provinces:directory,fetchImpl:async()=>{calls++;return new Response("",{status:429})}}),/INDEX_ACCESS_REJECTED/);
 assert.equal(calls,2);
});
