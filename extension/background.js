"use strict";
importScripts("watch.js","portal.js");
const NOTIFICATION_ICON="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAp0lEQVR4nO3YwQ2AMAwDwG7BfOzC3vDlgYjtlpRUrvJs5FOERKBt+/GratMFBhlkkEFq5xmdPFBI6WFxIIqisQiQrKFMKAjJG2KCQEKAbIpBPfMXehUQqNEqACVraNDXmgCUPx4OlKAxaGVQjqbyhAyqCMoxlXqXTRlStX3oEYSbhN6CO/V7wD0JuTMMhOT1azhQjwmPKP5tzz5VQi30f8gggwwqCroAHOxp7KrNXQwAAAAASUVORK5CYII=";
const ATTEMPT="citaClaraDemoAttempt", EXPIRY_ALARM="citaClaraPassiveExpiry";
const noticeId=w=>"cita-clara-"+w.attemptId;
const get=async key=>(await chrome.storage.session.get(key))[key];
let chain=Promise.resolve();
function enqueue(fn){chain=chain.then(fn,fn).catch(()=>{});return chain}
async function clearBadge(tabId){
  try{await chrome.action.setBadgeText({tabId,text:""});await chrome.action.setTitle({tabId,title:"Cita Clara"})}catch{}
}
async function clearWatch(w){
  const current=await get(WATCH_KEY);
  if(current?.attemptId===w.attemptId)await chrome.storage.session.remove(WATCH_KEY);
  await clearBadge(w.tabId);
  try{await chrome.notifications.clear(noticeId(w))}catch{}
}
async function updateTab(tabId,change,tab){
  const w=await get(WATCH_KEY);
  if(!w||w.tabId!==tabId)return;
  if(!liveWatch(w,await get(ATTEMPT))||!watchURL(tab.url,w.host)){await clearWatch(w);return}
  if(change.status==="loading"){
    if(w.state)await clearWatch(w);
    return;
  }
  if(change.status!=="complete"||w.state)return;
  let execution;
  try {
    [execution]=await chrome.scripting.executeScript({target:{tabId},func:portalAction,args:[{mode:"observe"}]});
  }catch{await clearWatch(w);return}
  const current=await get(WATCH_KEY),attempt=await get(ATTEMPT);
  if(current?.attemptId!==w.attemptId||current.state)return;
  if(!liveWatch(w,attempt)){await clearWatch(w);return}
  const result=classifyWatch(current,attempt,execution?.result,execution?.documentId);
  if(!result)return;
  // A navigation may have started during inspection. Never alert on a loading or foreign tab.
  let latest;
  try{latest=await chrome.tabs.get(tabId)}catch{await clearWatch(w);return}
  if(latest.status!=="complete"||!watchURL(latest.url,w.host)||latest.url!==tab.url)return;
  if((await get(WATCH_KEY))?.attemptId!==w.attemptId||!liveWatch(w,await get(ATTEMPT)))return;
  await chrome.storage.session.set({[WATCH_KEY]:result});
  const label=WATCH_RESULTS[result.state];
  try{
    await chrome.action.setBadgeBackgroundColor({tabId,color:label.color});
    await chrome.action.setBadgeText({tabId,text:label.badge});
    await chrome.action.setTitle({tabId,title:label.title});
  }catch{}
  if(result.state==="POSSIBLE_SLOTS"){
    try{await chrome.notifications.create(noticeId(result),{type:"basic",iconUrl:NOTIFICATION_ICON,title:"Cita Clara · Posible cita / موعد محتمل",message:"Fecha y hora observadas: "+result.slots[0].date+" "+result.slots[0].time+". Revisa la pestaña oficial. No es una reserva confirmada.",silent:false})}catch{}
  }
}
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{if(["loading","complete"].includes(change.status))return enqueue(()=>updateTab(tabId,change,tab))});
chrome.tabs.onRemoved.addListener(tabId=>enqueue(async()=>{const w=await get(WATCH_KEY);if(w?.tabId===tabId)await clearWatch(w)}));
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=="session"||(!changes[WATCH_KEY]&&!changes[ATTEMPT]))return;
  return enqueue(async()=>{
    const w=await get(WATCH_KEY);
    const old=changes[WATCH_KEY]?.oldValue;
    if(old&&old.attemptId!==w?.attemptId){
      if(!w||w.tabId!==old.tabId||!w.state)await clearBadge(old.tabId);
      try{await chrome.notifications.clear(noticeId(old))}catch{}
      if(!w)await chrome.alarms.clear(EXPIRY_ALARM);
    }
    if(!w)return;
    if(!liveWatch(w,await get(ATTEMPT))){await clearWatch(w);return}
    if(changes[WATCH_KEY]&&!changes[WATCH_KEY].newValue?.state)await chrome.alarms.create(EXPIRY_ALARM,{when:w.at+WATCH_TTL});
  });
});
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name===EXPIRY_ALARM)return enqueue(async()=>{const w=await get(WATCH_KEY);if(w&&!liveWatch(w,await get(ATTEMPT)))await clearWatch(w)})});
