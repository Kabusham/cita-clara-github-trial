// Independent, opt-in scheduler for a reviewed read-only availability source.
// No portal navigation, identity submission, booking, or synthetic production source.
export const INTERVAL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 45_000;
const STOP_STATES = new Set(["ACCESS_REJECTED", "NEEDS_ACTION", "ERROR_TECNICO", "UNKNOWN_RESULT", "SOURCE_UNAVAILABLE"]);
const cleanLabel = s => typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= 240 && !/[\x00-\x1f\x7f]/.test(s);
const validDate = s => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s;
};
const validTime = s => typeof s === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
const madridDate = ms => new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Madrid", year:"numeric", month:"2-digit", day:"2-digit"}).format(new Date(ms));
const madridTime = ms => new Intl.DateTimeFormat("en-GB", {timeZone:"Europe/Madrid", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).format(new Date(ms));
export function normalizeCriteria(c) {
  // No name, NIE, email, phone, free-form client record or data about another person.
  const allowed = ["province","office","procedure","from","to","period"];
  if (!c || typeof c !== "object" || Array.isArray(c) || Object.keys(c).some(k => !allowed.includes(k))) return null;
  if (!["province","office","procedure"].every(k => cleanLabel(c[k]))) return null;
  if (!validDate(c.from) || !validDate(c.to) || c.from > c.to || !["any","morning","afternoon"].includes(c.period)) return null;
  return Object.freeze(Object.fromEntries(allowed.map(k => [k,c[k]])));
}
const sameCriteria = (a,b) => !!normalizeCriteria(b) && Object.keys(a).every(k => a[k] === b[k]);
export function classifyReply(reply, criteria, sourceId, startedAt, now) {
  if (!reply || reply.sourceId !== sourceId || !sameCriteria(criteria,reply.criteria) || reply.withoutDigitalIdentity !== true ||
      !Number.isSafeInteger(reply.observedAt) || reply.observedAt < startedAt || reply.observedAt > now)
    return {state:"UNKNOWN_RESULT",slots:[]};
  if (STOP_STATES.has(reply.state)) return {state:reply.state,slots:[]};
  if (reply.state === "NO_SLOTS" || reply.state === "CLAVE_ONLY") {
    return Array.isArray(reply.slots) && reply.slots.length === 0 ?
      {state:"NO_SLOTS_WITHOUT_CLAVE",slots:[]} : {state:"UNKNOWN_RESULT",slots:[]};
  }
  if (reply.state !== "AVAILABLE" || !Array.isArray(reply.slots) || !reply.slots.length || reply.slots.length > 1000 ||
      !reply.slots.every(s => s && validDate(s.date) && validTime(s.time)))
    return {state:"UNKNOWN_RESULT",slots:[]};
  const today = madridDate(now), time = madridTime(now);
  const seen = new Map();
  for (const {date,time:slotTime} of reply.slots) {
    if (date < today || (date === today && slotTime <= time) || date < criteria.from || date > criteria.to) continue;
    if (criteria.period === "morning" && slotTime >= "12:00" || criteria.period === "afternoon" && slotTime < "12:00") continue;
    seen.set(date+" "+slotTime,{date,time:slotTime});
  }
  const slots = [...seen.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([,slot]) => slot);
  return {state:slots.length ? "POSSIBLE_SLOTS" : "NO_MATCHING_SLOTS",slots};
}

// One active check at a time; a new session cannot start until a stopped adapter
// actually settles. No auto-resume after suspension, errors, or a positive signal.
export class AvailabilityScheduler {
  #source; #clock; #notify; #timer; #controller; #inFlight = false; #generation = 0;
  #state = {status:"STOPPED",lastCheckedAt:null,nextCheckAt:null,slots:[]};
  #criteria; #lastStartedAt = null;
  constructor({source=null, clock={now:Date.now,setTimeout,clearTimeout}, notify=()=>{}} = {}) {
    this.#source = source;
    this.#clock = clock;
    this.#notify = notify;
  }
  get sourceReady() { return !!this.#source && typeof this.#source.check === "function" && typeof this.#source.supports === "function" && cleanLabel(this.#source.id); }
  snapshot() { return {...this.#state,slots:this.#state.slots.map(s=>({...s}))}; }
  start(criteria) {
    const clean = normalizeCriteria(criteria);
    if (!clean) return {accepted:false,reason:"INVALID_CRITERIA"};
    if (this.#inFlight || this.#state.status === "WAITING") return {accepted:false,reason:"ALREADY_RUNNING"};
    // The production factory below supplies only a source reviewed in code.
    if (!this.sourceReady){
      this.#state = {status:"SOURCE_UNAVAILABLE",lastCheckedAt:null,nextCheckAt:null,slots:[]};
      return {accepted:false,reason:"SOURCE_UNAVAILABLE"};
    }
    let supported = false;
    try { supported = this.#source.supports(clean) === true; } catch {}
    if (!supported) {
      this.#state = {status:"SOURCE_UNAVAILABLE",lastCheckedAt:null,nextCheckAt:null,slots:[]};
      return {accepted:false,reason:"SOURCE_UNAVAILABLE"};
    }
    this.#criteria = clean;
    ++this.#generation;
    const now = this.#clock.now(), earliest = this.#lastStartedAt === null ? now : Math.max(now,this.#lastStartedAt+INTERVAL_MS);
    this.#state = {status:"WAITING",lastCheckedAt:null,nextCheckAt:earliest,slots:[]};
    this.#schedule(earliest,this.#generation);
    return {accepted:true};
  }
  #schedule(when,generation) {
    this.#timer=this.#clock.setTimeout(()=>{this.#timer=undefined;void this.#run(generation);},Math.max(0,when-this.#clock.now()));
  }
  stop() {
    ++this.#generation;
    if (this.#timer !== undefined) this.#clock.clearTimeout(this.#timer);
    this.#timer=undefined;
    this.#controller?.abort();
    this.#state={...this.#state,status:"STOPPED",nextCheckAt:null,slots:[]};
    return this.snapshot();
  }
  async #run(generation) {
    if (generation !== this.#generation || this.#inFlight) return;
    const now = this.#clock.now();
    // If a wall clock adjustment fired the timer early, enforce spacing again.
    if (this.#state.nextCheckAt > now) {this.#schedule(this.#state.nextCheckAt,generation);return;}
    this.#inFlight=true;
    this.#lastStartedAt=now;
    this.#state={...this.#state,status:"CHECKING",nextCheckAt:null,slots:[]};
    const controller=new AbortController();
    this.#controller=controller;
    let timedOut=false;
    const timeout=this.#clock.setTimeout(()=>{
      timedOut=true;
      controller.abort();
      if(generation===this.#generation) this.#state={...this.#state,status:"ERROR_TECNICO",nextCheckAt:null,slots:[]};
    },TIMEOUT_MS);
    let result;
    try {
      const reply=await this.#source.check(this.#criteria,{signal:controller.signal});
      result=classifyReply(reply,this.#criteria,this.#source.id,now,this.#clock.now());
    } catch { result={state:"ERROR_TECNICO",slots:[]}; }
    finally {
      this.#clock.clearTimeout(timeout);
      this.#controller=undefined;
      this.#inFlight=false;
    }
    if (generation !== this.#generation || timedOut) return;
    this.#state={status:result.state,lastCheckedAt:this.#clock.now(),nextCheckAt:null,slots:result.slots};
    if (result.state === "NO_SLOTS_WITHOUT_CLAVE" || result.state === "NO_MATCHING_SLOTS") {
      this.#state.status="WAITING";
      this.#state.lastResult=result.state;
      this.#state.nextCheckAt=this.#clock.now()+INTERVAL_MS;
      this.#schedule(this.#state.nextCheckAt,generation);
    } else if (result.state === "POSSIBLE_SLOTS") {
      // Only a possible slot from the reviewed source can trigger this callback.
      // No automatic reservation; notification failure cannot restart the search.
      try { await this.#notify(this.snapshot()); } catch {}
    }
  }
}

// No reviewed, authorized ICP+ machine-readable source has been established.
// Do not substitute demo, manual observations, guessed endpoints or private data.
const REVIEWED_SOURCE = null;
export function createProductionScheduler({notify}={}) {
  return new AvailabilityScheduler({source:REVIEWED_SOURCE,notify});
}
