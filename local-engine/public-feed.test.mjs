import {test} from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {createPublicFeed} from "./public-feed.mjs";
import {classifyReply,AvailabilityScheduler,INTERVAL_MS} from "./availability-scheduler.mjs";
const criteria={province:"Zaragoza",office:"Cualquier oficina",procedure:"Toma de huellas",from:"2026-12-18",to:"2027-01-18",period:"any"};
const now=Date.parse("2026-12-18T10:00:00+01:00"),endpoint="https://feed.example.invalid/availability";
const good={criteria,withoutDigitalIdentity:true,observedAt:now,state:"AVAILABLE",slots:[{date:"2026-12-21",time:"09:30",token:"PRIVATE_FIXTURE"}]};
const response=(body=good,status=200,contentType="application/json")=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":contentType}});
const source=fetchImpl=>createPublicFeed({sourceId:"test-fixture",endpoint,supports:c=>c.province==="Zaragoza",fetchImpl,now:()=>now});
test("real HTTP request to an isolated loopback fixture via explicit test transport",async t=>{
  let seen;
  const server=http.createServer((req,res)=>{
    seen={url:req.url,method:req.method,headers:req.headers};
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify(good));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const feed=source((url,options)=>{
    // Only the test rewrites its fictional host to the loopback fixture. Production does not.
    assert.equal(url.origin,"https://feed.example.invalid");
    assert.equal(options.redirect,"error");assert.equal(options.credentials,"omit");
    return fetch("http://127.0.0.1:"+server.address().port+url.pathname+url.search,options);
  });
  const reply=await feed.check(criteria);
  assert.equal(seen.method,"GET");assert.equal(seen.headers.cookie,undefined);assert.equal(seen.headers.authorization,undefined);
  assert.deepEqual(Object.fromEntries(new URL(seen.url,"http://127.0.0.1").searchParams),criteria);
  assert.deepEqual(classifyReply(reply,criteria,"test-fixture",now,now),{state:"POSSIBLE_SLOTS",slots:[{date:"2026-12-21",time:"09:30"}]});
  assert.ok(!JSON.stringify(reply).includes("PRIVATE_FIXTURE"));
});
test("reject non-HTTPS, userinfo, preset query or unsupported criteria before traffic",async()=>{
  for(const endpoint of ["http://example.invalid/availability","https://user@example.invalid/x","https://example.invalid/x?token=1","https://example.invalid:444/x","https://example.invalid/"]){
    assert.throws(()=>createPublicFeed({sourceId:"test",endpoint,supports:()=>true}),/INVALID_SOURCE/);
  }
  const feed=source(()=>assert.fail("no request"));
  await assert.rejects(feed.check({...criteria,nie:"SECRET"}),/UNSUPPORTED_CRITERIA/);
  await assert.rejects(feed.check({...criteria,province:"Other"}),/UNSUPPORTED_CRITERIA/);
});
test("access denial or rate limit stops; never retries or follows redirections",async()=>{
  for(const status of [401,403,429]){
    let count=0;const reply=await source(async()=>{count++;return response({},status)}).check(criteria);
    assert.equal(reply.state,"ACCESS_REJECTED");assert.equal(count,1);
  }
  const reply=await source(async(_url,options)=>{assert.equal(options.redirect,"error");throw Error("redirect")}).check(criteria);
  assert.equal(reply.state,"ERROR_TECNICO");
});
test("unknown, HTML verification, excessive body and mismatched criteria cannot imply availability",async()=>{
  for(const result of [
    response({...good,criteria:{...criteria,office:"Otra"}}),
    response({...good,withoutDigitalIdentity:false}),
    response(good,200,"text/html"),
    new Response(" ".repeat(140*1024),{headers:{"content-type":"application/json"}}),
    response({...good,observedAt:"invalid"})
  ]) assert.equal((await source(async()=>result).check(criteria)).state,"UNKNOWN_RESULT");
});
test("expired result and malformed positive signal do not pass scheduler validation",async()=>{
  const stale=await source(async()=>response({...good,observedAt:now-1})).check(criteria);
  assert.equal(classifyReply(stale,criteria,"test-fixture",now,now).state,"UNKNOWN_RESULT");
  const malformed=await source(async()=>response({...good,slots:[{date:"invalid",time:"09:30"}]})).check(criteria);
  assert.equal(classifyReply(malformed,criteria,"test-fixture",now,now).state,"UNKNOWN_RESULT");
});

test("scheduler and transport work together: two real localhost reads, ten-minute virtual spacing, one alert",async t=>{
  let time=now,calls=0,sequence=0;
  const timers=new Map(),alerts=[];
  const clock={now:()=>time,setTimeout:(fn,delay)=>{timers.set(++sequence,{fn,at:time+delay});return sequence},clearTimeout:id=>timers.delete(id)};
  const advance=ms=>{
    time+=ms;
    for(const [id,task] of [...timers])if(task.at<=time){timers.delete(id);task.fn()}
  };
  const wait=async predicate=>{
    for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10))}
    assert.fail("local integration timeout");
  };
  const server=http.createServer((req,res)=>{
    calls++;
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({...good,observedAt:time,state:calls===1?"NO_SLOTS":"AVAILABLE",slots:calls===1?[]:good.slots}));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const feed=createPublicFeed({sourceId:"test-fixture",endpoint,supports:()=>true,now:()=>time,
    fetchImpl:(url,options)=>fetch("http://127.0.0.1:"+server.address().port+url.pathname+url.search,options)});
  const scheduler=new AvailabilityScheduler({source:feed,clock,notify:s=>alerts.push(s)});
  t.after(()=>scheduler.stop());
  assert.equal(scheduler.start(criteria).accepted,true);
  advance(0);await wait(()=>scheduler.snapshot().lastResult==="NO_SLOTS_WITHOUT_CLAVE");
  assert.equal(calls,1);assert.equal(alerts.length,0);
  advance(INTERVAL_MS-1);assert.equal(calls,1);
  advance(1);await wait(()=>alerts.length===1);
  assert.equal(calls,2);assert.equal(scheduler.snapshot().status,"POSSIBLE_SLOTS");
  assert.deepEqual(alerts[0].slots,[{date:"2026-12-21",time:"09:30"}]);
  advance(INTERVAL_MS);assert.equal(calls,2);assert.equal(alerts.length,1);
});
