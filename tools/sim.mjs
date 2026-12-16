// Headless simulation harness for Era of Empires.
// Runs the game's own <script> from index.html inside a Node vm with minimal DOM stubs,
// starts an AI-only (spectator) campaign and records metrics.
//
// Usage: node tools/sim.mjs --map europe --years 50 --seed 1 [--start today|random] [--out file.json]
//        [--html path/to/index.html] [--quiet] [--fog] [--scenario name]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

export function parseArgs(argv) {
  const a = { map: 'europe', years: 30, seed: 1, start: 'today', out: null, html: path.join(root, 'index.html'), quiet: false, scenario: null, difficulty: 'normal' };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''), v = argv[i + 1];
    if (k === 'fog' || k === 'quiet' || k === 'memory') { a[k] = true; continue }
    if (k in a) { a[k] = typeof a[k] === 'number' ? Number(v) : v; i++ }
  }
  return a;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296 };
}

// ---------- DOM stubs ----------
function anyObj(name = 'x') {
  const store = Object.create(null);
  const kids = Object.create(null);
  const fn = function () { return anyObj(name + '()') };
  const p = new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return (hint) => hint === 'number' ? 0 : '';
      if (k === Symbol.iterator) return function* () { };
      if (k === 'then') return undefined; // not a thenable
      if (k in store) return store[k];
      if (k === 'children' || k === 'childNodes') return new Proxy([], { get: (t, i) => (i in t) ? t[i] : (typeof i === 'string' && /^\d+$/.test(i)) ? anyObj('child') : undefined });
      if (k === 'classList') return { add() { }, remove() { }, toggle() { }, contains() { return false } };
      if (k === 'style') return store.style || (store.style = {});
      if (k === 'getBoundingClientRect') return () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
      if (k === 'getContext') return () => fakeCtx(store);
      if (k === 'querySelectorAll') return () => [];
      if (k === 'matches' || k === 'closest' || k === 'contains') return () => null;
      if (k === 'checked' || k === 'hidden' || k === 'disabled') return false;
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (!(k in kids)) kids[k] = anyObj(name + '.' + String(k));
      return kids[k];
    },
    set(t, k, v) { store[k] = v; return true },
    apply() { return anyObj(name + '()') },
    construct() { return anyObj('new ' + name) },
    has() { return true },
  });
  return p;
}
function fakeCtx(owner) {
  const img = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
  const c = anyObj('ctx');
  c.getImageData = (x, y, w, h) => img(w, h);
  c.createImageData = (w, h) => img(w, h);
  c.measureText = (s) => ({ width: String(s).length * 6 });
  c.isPointInPath = () => false;
  return c;
}
class Path2D { addPath() { } moveTo() { } lineTo() { } closePath() { } arc() { } rect() { } quadraticCurveTo() { } bezierCurveTo() { } ellipse() { } }

export async function boot(opts) {
  const html = fs.readFileSync(opts.html, 'utf8').replaceAll('\r\n', '\n');
  const m = html.match(/<script>\n([\s\S]*)<\/script>\s*<\/body>/);
  if (!m) throw new Error('script block not found');
  let src = m[1];
  // expose an eval hook inside the IIFE and neutralise the boot sequence's map load/RAF loop
  src = src.replace(/const PF=\(\)=>\{\};/, 'let PF=()=>{};');
  // Node looks every global up through a slow sandbox hook, which a browser does not have. Local names make timings comparable.
  const strict = src.indexOf("'use strict';"); if (strict < 0) throw new Error('strict mode marker not found');
  src = src.slice(0, strict + 13) + 'const {Math,Map,Set,Array,Object,Number,String,JSON,Uint8Array,Int8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,performance}=globalThis;' + src.slice(strict + 13);
  const tail = src.lastIndexOf('})();');
  src = src.slice(0, tail) + '\nglobalThis.__eoe=(s)=>eval(s);\n' + src.slice(tail);
  src = src.replace(/requestAnimationFrame\(frame\);\n\}\)\(\);\s*$/, '})();');

  const doc = anyObj('document');
  const els = new Map();
  doc.getElementById = (id) => { if (!els.has(id)) els.set(id, anyObj('#' + id)); return els.get(id) };
  doc.createElement = (t) => anyObj('<' + t + '>');
  doc.querySelector = () => anyObj('q');
  doc.querySelectorAll = () => [];
  doc.addEventListener = () => { };
  doc.fonts = undefined;
  doc.body = anyObj('body');
  doc.activeElement = null;
  const ls = new Map();
  const timers = [];
  const ctx = {
    console, Math: Object.create(Math), Date, JSON, Map, Set, WeakMap, WeakSet, Promise, Symbol, Proxy, Reflect, Error, TypeError, RangeError,
    Array, Number, String, Boolean, RegExp, Function, BigInt, Infinity, NaN, isNaN, isFinite, parseInt, parseFloat,
    Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array, ArrayBuffer, DataView,
    atob, btoa, TextEncoder, TextDecoder, structuredClone, queueMicrotask, Blob, Response, CompressionStream, DecompressionStream,
    performance, document: doc, Path2D, ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4) } }, Image: function () { return anyObj('img') }, Option: function () { return anyObj('option') }, Event: function () { return {} }, ResizeObserver: function () { return { observe() { } } },
    localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
    matchMedia: () => ({ matches: false, addEventListener() { } }),
    requestAnimationFrame: () => 0, cancelAnimationFrame() { },
    setTimeout: (f, ms) => { timers.push(f); return timers.length }, clearTimeout() { }, setInterval: () => 0, clearInterval() { },
    navigator: { userAgent: 'node' }, location: { href: '', search: '' }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1,
    addEventListener() { }, removeEventListener() { },
    fetch: async (url) => {
      const f = path.join(root, String(url));
      const body = fs.readFileSync(f, 'utf8');
      return { ok: true, json: async () => JSON.parse(body), text: async () => body };
    },
    indexedDB: undefined,
  };
  const draw = mulberry32(opts.seed); let draws = 0; ctx.Math.random = () => { draws++; return draw() };
  Object.defineProperty(ctx, '__draws', { get: () => draws });
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  // the encyclopedia lives in manual.js next to the page; load it too so its tables can be checked headless
  const man = path.join(path.dirname(opts.html), 'manual.js');
  if (fs.existsSync(man)) vm.runInContext(fs.readFileSync(man, 'utf8'), ctx, { filename: 'manual.js' });
  const ras = path.join(path.dirname(opts.html), 'mapraster.js');
  if (fs.existsSync(ras)) vm.runInContext(fs.readFileSync(ras, 'utf8'), ctx, { filename: 'mapraster.js' });
  vm.runInContext(src, ctx, { filename: 'index.html.js' });
  const E = ctx.__eoe;
  // let the boot's async world-map load finish, then load the requested map
  await new Promise(r => setImmediate(r));
  await E(`useMap(${JSON.stringify(opts.map)})`);
  const flush = () => { while (timers.length) { try { timers.shift()() } catch (e) { } } };
  return { E, ctx, flush };
}

// ---------- metrics ----------
const METRIC_FNS = `
(function(){
  const S = globalThis.__simState || (globalThis.__simState = {wars:new Map(), ended:[], born:new Map(), yearly:[], ms:{day:[],month:[]}, endReasons:{} });
  S.coherence = function(){
    let tot=0, inMain=0, nats=0, exclaves=0, borderLen=0;
    const seen = new Uint8Array(M.P);
    for(const n of nations){ if(!n.alive) continue; const own=[]; for(let p=0;p<M.P;p++) if(owner[p]===n.id && landP(p)) own.push(p);
      if(own.length<3) continue; nats++; let best=0, comps=0;
      for(const p of own){ if(seen[p]) continue; comps++; let c=0; const st=[p]; seen[p]=1; while(st.length){const q=st.pop(); c++; for(const r of M.nb[q]) if(!seen[r] && owner[r]===n.id){seen[r]=1; st.push(r)}} if(c>best) best=c }
      tot+=own.length; inMain+=best; exclaves+=comps-1;
      let b=0; for(const p of own) for(const q of M.nb[p]) if(owner[q]>=0 && owner[q]!==n.id) b++;
      borderLen += b/own.length;
    }
    return {mainShare: tot? inMain/tot : 1, exclavesPerNation: nats? exclaves/nats : 0, foreignEdgesPerProv: nats? borderLen/nats : 0};
  };
  S.snapshot = function(){
    const alive = nations.filter(n=>n.alive);
    const sizes = alive.map(n=>({id:n.id, prov:(G.provsOf[n.id]||[]).length})).sort((a,b)=>b.prov-a.prov);
    const subs = {}; for(const n of alive) if(n.overlord>=0) subs[n.subType]=(subs[n.subType]||0)+1;
    const totalP = sizes.reduce((s,x)=>s+x.prov,0)||1;
    const top5share = sizes.slice(0,5).reduce((s,x)=>s+x.prov,0)/totalP;
    const tiny = sizes.filter(x=>x.prov<=3).length;
    const gold = alive.map(n=>n.gold).sort((a,b)=>a-b);
    return { year: 1900 + Math.floor(G.day/365.25), alive: alive.length, top: sizes.slice(0,5).map(x=>x.prov), top5share:+top5share.toFixed(3), tiny,
      wars: G.wars.length, subjects: subs, divs: G.divs.length, liveDivs: G.divs.filter(d=>!d.dead).length, fleets:(G.fleets||[]).length,
      medianGold: gold.length? Math.round(gold[gold.length>>1]):0, coherence: S.coherence(), orgs: (G.orgs||[]).length,
      feds: (G.orgs||[]).filter(o=>o.kind==='fed').length, inOrg: alive.filter(n=>orgOf(n.id)).length, orgSizes: (G.orgs||[]).map(o=>o.members.size).sort((a,b)=>b-a),
      free: alive.filter(n=>n.overlord<0&&!orgOf(n.id)&&!subjectsOf(n.id).length).length, overlords: alive.filter(n=>subjectsOf(n.id).length).length };
  };
  S.trackWars = function(){
    const now = new Set();
    for(const w of G.wars){ now.add(w.id); const n=w.att.size+w.def.size; const x=S.wars.get(w.id); if(!x) S.wars.set(w.id, {start:w.start, size:n, peak:n}); else if(n>x.peak) x.peak=n }
    for(const [id,info] of S.wars){ if(!now.has(id)){ S.ended.push({id, dur:G.day-info.start, size:info.size, peak:info.peak}); S.wars.delete(id) } }
  };
  // what each nation that existed at the start did politically, sampled monthly
  S.status = new Map();
  S.trackStatus = function(){
    for(const n of nations){ if(!n.alive) continue; let s=S.status.get(n.id); if(!s){ if(G.day>2) continue; s={org:0,fed:0,sub:0,lord:0,months:0,p0:(G.provsOf[n.id]||[]).length,inc0:n.inc||0}; S.status.set(n.id,s) }
      s.months++; const o=orgOf(n.id); if(o){s.org++; if(o.kind==='fed')s.fed++} if(n.overlord>=0)s.sub++; if(subjectsOf(n.id).length)s.lord++ }
  };
  S.politics = function(){
    const alive=nations.filter(n=>n.alive), inc=alive.map(n=>n.inc||0).sort((a,b)=>a-b), rank=v=>inc.filter(x=>x<=v).length/Math.max(1,inc.length);
    const cats={independent:[],orgMember:[],subject:[],overlord:[]};
    for(const [id,s] of S.status){ const n=nations[id]; const share=k=>s[k]/Math.max(1,s.months);
      const c=share('sub')>.25?'subject':share('lord')>.25?'overlord':share('org')>.25?'orgMember':share('org')+share('sub')+share('lord')<.1?'independent':null; if(!c) continue;
      cats[c].push({alive:n.alive, prov:(G.provsOf[id]||[]).length, p0:s.p0, inc:n.alive?n.inc||0:0, rank:n.alive?rank(n.inc||0):0}) }
    const out={}; for(const [k,l] of Object.entries(cats)){ const live=l.filter(x=>x.alive); const med=a=>{const t=[...a].sort((x,y)=>x-y);return t.length?t[t.length>>1]:0};
      out[k]={n:l.length, survived:live.length, medGrowth:+med(live.map(x=>x.prov/Math.max(1,x.p0))).toFixed(2), medIncRank:+med(live.map(x=>x.rank)).toFixed(2), inTop10Income:live.filter(x=>x.rank>=1-10/Math.max(1,inc.length)).length} }
    const top=alive.slice().sort((a,b)=>(b.inc||0)-(a.inc||0)).slice(0,10).map(n=>n.name+(n.overlord>=0?'('+n.subType[0]+')':orgOf(n.id)?'(o)':subjectsOf(n.id).length?'(L)':'(i)'));
    return {cats:out, top10Income:top};
  };
  S.trackBirths = function(){
    for(const n of nations){ if(!S.born.has(n.id)) S.born.set(n.id, {day:G.day, init:(G.provsOf[n.id]||[]).length, max:0, dead:null, initial: G.day<2}) }
    for(const n of nations){ const b=S.born.get(n.id); const pv=(G.provsOf[n.id]||[]).length; if(pv>b.max) b.max=pv; if(!n.alive && b.dead===null) b.dead=G.day }
  };
  return S;
})()
`;

export async function run(opts) {
  if (opts.memory && !global.gc) throw new Error('Use node --expose-gc tools/sim.mjs --memory');
  const { E, flush } = await boot(opts);
  E(`difficulty=${JSON.stringify(opts.difficulty)};`);
  if (opts.start === 'random') E(`scenarioRandom(Math.max(12,Math.round(M.P/40)))`); else E(`scenarioToday()`);
  E(`rebuildOwnership(); player=0; initGame();`);
  flush();
  E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();G.planLog=[]}`);
  if(opts.fog) E('G.fog=true');
  E('G.dipLog=[]');
  const S = E(METRIC_FNS);
  // Capture accepted requests without consuming any random numbers or saving a game log.
  E(`(()=>{
    const records=globalThis.__simState.pacts=[];
    if(typeof acceptProtection!=='function')return;
    const accept=acceptProtection;
    acceptProtection=function(sub,ov,kind='protectorate'){
      const n=nations[sub],record={day:G.day,sub:n.name,patron:nations[ov].name,kind,
        previous:n.subType,ownLand:G.provsOf[sub].length,patronLand:G.provsOf[ov].length,
        ownPower:Math.round(armyPower(sub)),patronPower:Math.round(armyPower(ov)),
        enemies:[...G.enemies[sub]].map(x=>nations[x].name)};
      const ok=accept(sub,ov,kind);
      if(ok&&records.length<300)records.push(record);
      return ok
    }
  })()`);
  const timeDay = [], timeMonth = [];
  // wrap monthTick to time it
  E(`if(typeof monthSteps==='function'){const orig=monthSteps;monthSteps=function*(){const t=performance.now();yield* orig();globalThis.__simState.ms.month.push(performance.now()-t)}}else{const orig=monthTick; monthTick=function(){const t=performance.now(); orig(); globalThis.__simState.ms.month.push(performance.now()-t)}}`);
  const days = Math.round(opts.years * 365.25);
  const t0 = performance.now();
  let err = null;
  S.trackBirths();
  const goldSum = () => E('nations.reduce((s,n)=>s+(isFinite(n.gold)?n.gold:0),0)'), flow = () => E('G.goldFlow||0');
  const g0 = goldSum(), f0 = flow(); let maxDrift = 0;
  for (let d = 0; d < days; d++) {
    const t = performance.now();
    try { E('dayTick()') } catch (e) { err = { day: d, msg: String(e && e.stack || e) }; break }
    timeDay.push(performance.now() - t);
    S.trackWars();
    if (d % 30 === 0 || d === days - 1) { S.trackBirths(); S.trackStatus(); const drift = Math.abs(goldSum() - g0 - (flow() - f0)); if (drift > maxDrift) maxDrift = drift }
    if (d % 365 === 364) {
      const snap = S.snapshot(); S.yearly.push(snap);
      if (opts.memory) {
        global.gc();
        const { heapUsed, arrayBuffers } = process.memoryUsage();
        snap.retainedMB = +(heapUsed / 1e6).toFixed(1);
        snap.buffersMB = +(arrayBuffers / 1e6).toFixed(1);
      }
      if (!opts.quiet) console.log(JSON.stringify({ y: snap.year, alive: snap.alive, top: snap.top, wars: snap.wars, subs: snap.subjects, divs: snap.divs, live: snap.liveDivs, coh: +snap.coherence.mainShare.toFixed(3), msDay: +(avg(timeDay.slice(-365))).toFixed(2) }));
    }
    flush();
  }
  const total = performance.now() - t0;
  S.trackBirths();
  const durs = S.ended.map(x => x.dur).sort((a, b) => a - b);
  const births = [...S.born.values()].filter(b => !b.initial);
  const res = {
    opts: { map: opts.map, years: opts.years, seed: opts.seed, start: opts.start, difficulty: opts.difficulty, fog: E('!!G.fog') },
    error: err,
    treasuryDrift: +maxDrift.toFixed(3),
    perf: { totalMs: Math.round(total), msPerDay: +avg(timeDay).toFixed(3), p95Day: pct(timeDay, .95), maxDay: +Math.max(...timeDay).toFixed(1), msPerMonth: +avg(S.ms.month).toFixed(2), p95Month: pct(S.ms.month, .95), heapMB: Math.round(process.memoryUsage().heapUsed / 1e6) },
    wars: { peakMedian: pct(S.ended.map(x=>x.peak),.5), peakP90: pct(S.ended.map(x=>x.peak),.9), peakMax: Math.max(0,...S.ended.map(x=>x.peak)), peak10plus: S.ended.filter(x=>x.peak>=10).length, ended: durs.length, active: S.wars.size, medianDays: durs[durs.length >> 1] || 0, p90Days: durs[Math.floor(durs.length * .9)] || 0, over900: durs.filter(x => x > 900).length, endReasons: E('JSON.stringify(G.warEndStats||{})') },
    births: { count: births.length, avgInit: +avg(births.map(b => b.init)).toFixed(1), maxInit: Math.max(0, ...births.map(b => b.init)), survived: births.filter(b => b.dead === null).length, grewTo20: births.filter(b => b.max >= 20).length },
    navy: E('JSON.stringify({landings:G.landN||0,stat:G.navStat||{},transports:G.fleets.filter(f=>!f.dead).reduce((s,f)=>s+(f.ships.tr||0),0)})'),
    pacts: S.pacts,
    politics: S.politics(),
    dipLog: E('JSON.stringify(G.dipLog||[])'),
    tally: E('JSON.stringify(G.tally||{})'),
    plans: E('JSON.stringify((G.planLog||[]).slice(0,400).map(x=>[x[0],nations[x[1]].name,x[2],x[3]]))'),
    final: S.yearly[S.yearly.length - 1] || null,
    yearly: S.yearly,
  };
  if (opts.extra) Object.assign(res, opts.extra(E));
  return res;
}
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const pct = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return +s[Math.floor(s.length * q)].toFixed(2) };

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const opts = parseArgs(process.argv);
  const res = await run(opts);
  const { yearly, ...summary } = res;
  console.log(JSON.stringify(summary, null, 1));
  if (res.error) process.exitCode = 1;
  if (opts.out) fs.writeFileSync(opts.out, JSON.stringify(res, null, 1));
}
