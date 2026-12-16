const test=require("node:test");
const assert=require("node:assert/strict");
const {readPreparedProfile,isFreshProfile,canUseProfile,findNationality}=require("./profile.js");
const {portalAction}=require("./portal.js");
function panel(origin="http://127.0.0.1:8765",pathname="/panel/"){
  const els={"prepared-profile":{hidden:false,dataset:{preparedAt:String(Date.now())},getClientRects:()=>[1]},"prepared-nie":{textContent:"DEMO-NIE"},"prepared-name":{textContent:"Persona Demo"},"prepared-nationality":{textContent:"Marruecos"}};
  return {location:{origin,pathname},document:{getElementById:id=>els[id]},els};
}
test("explicit prepared profile transfers only 3 fields and demo marker",()=>{
  assert.deepEqual(readPreparedProfile(panel()),{state:"PROFILE_READY",profile:{nie:"DEMO-NIE",name:"Persona Demo",nationality:"Marruecos",testOnly:true}});
  assert.equal(readPreparedProfile(panel("https://kabusham.github.io","/cita-clara-github-trial/")).profile.testOnly,false);
});
test("rejects foreign origin, different path, hidden or stale panel",()=>{
  assert.equal(readPreparedProfile(panel("https://example.com")).state,"WRONG_PANEL");
  assert.equal(readPreparedProfile(panel("http://127.0.0.1:8765","/")).state,"WRONG_PANEL");
  const e=panel();e.els["prepared-profile"].hidden=true;
  assert.equal(readPreparedProfile(e).state,"NO_PROFILE");
  e.els["prepared-profile"].hidden=false;e.els["prepared-profile"].dataset.preparedAt=String(Date.now()-120001);
  assert.equal(readPreparedProfile(e).state,"NO_PROFILE");
});
test("does not guess nationality or use stale profiles",()=>{
  assert.equal(findNationality([{label:"MARRUECOS"},{label:"España"}]," marruecos "),0);
  assert.equal(findNationality([{label:"ESPAÑA"}],"Espana"),0);
  assert.equal(findNationality([{label:"Marruecos"}],"Otro"),-1);
  assert.equal(findNationality([{label:"Marruecos"},{label:"MARRUECOS"}],"Marruecos"),-1);
  assert.equal(isFreshProfile({at:0,profile:{}},300001),false);
  assert.equal(isFreshProfile({at:100,profile:{}},99),false);
  assert.equal(isFreshProfile({at:100,profile:{}},101),true);
});
test("local demonstration must have exact origin, path and marker",()=>{
  const loc={origin:"http://127.0.0.1:8765",pathname:"/demo-form",protocol:"http:",hostname:"127.0.0.1"};
  const doc={body:{innerText:""},getElementById:()=>({textContent:"DEMO LOCAL SIN ENVÍO"}),querySelectorAll:()=>[]};
  const env={location:loc,document:doc};
  assert.equal(portalAction({mode:"inspect"},env).demo,true);
  loc.pathname="/other";assert.equal(portalAction({mode:"inspect"},env).state,"WRONG_PAGE");
  loc.pathname="/demo-form";doc.getElementById=()=>null;assert.equal(portalAction({mode:"inspect"},env).state,"WRONG_PAGE");
});

test("demo and production profiles cannot cross environments",()=>{
  assert.equal(canUseProfile({testOnly:true},true),true);
  assert.equal(canUseProfile({testOnly:true},false),false);
  assert.equal(canUseProfile({testOnly:false},true),false);
  assert.equal(canUseProfile({testOnly:false},false),true);
  assert.equal(canUseProfile({},false),false);
});

test("real local profile requires a record id, plausible NIE and nationality; never treated as demo",()=>{
  const e=panel("http://127.0.0.1:8765","/real-panel/");
  e.els["prepared-profile"].dataset.recordId="dcd7a141-0199-4bf1-9e90-e1d6a4ed6523";
  assert.equal(readPreparedProfile(e).state,"INVALID_PROFILE");
  e.els["prepared-nie"].textContent="X0000000T";
  const result=readPreparedProfile(e);
  assert.equal(result.state,"PROFILE_READY");
  assert.equal(result.profile.testOnly,false);assert.equal(result.profile.realLocal,true);
  assert.equal(canUseProfile(result.profile,true),false);
});
