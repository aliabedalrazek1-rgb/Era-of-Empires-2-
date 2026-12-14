// Exact behaviour comparison between two builds of the game.
//
//   node tools/trace.mjs --ref ../ref-checkout --work . --maps europe,world --years 4 --seeds 1,2 --fog 1,0 [--iq 1,2,3,4,5] [--probe 30] [--slice 1] [--play France] [--cache dir]
//
// Both builds play the same seeded campaign headless. After every day the complete game state is hashed (every nation and
// everything in G, including the order of Maps and Sets, floats bit for bit) together with the number of random numbers drawn.
// Scores and choices made by the AI are logged with their arguments and results. Any difference at all is a failure, and the
// first differing day is replayed to name the fields and decisions that differ.
// --slice 1 pauses the new build's turns at every possible point, with a screen reading the game in between.
// --probe N additionally asks every nation's estimates and judgements directly every N days and compares the answers.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url), here = path.dirname(self);
const a = { ref: null, work: path.resolve(here, '..'), maps: 'europe', years: '2', seeds: '1', fog: '1', iq: '0', probe: '0', slice: '0', play: '', cache: path.join(os.tmpdir(), 'eoe-trace'), child: '', dump: '-1', start: 'today', difficulty: 'normal', diff: '' };
for (let i = 2; i < process.argv.length; i += 2) { const k = process.argv[i].replace(/^--/, ''); if (!(k in a)) throw new Error('unknown option ' + k); a[k] = process.argv[i + 1] }

if (a.child) await child(); else parent();

async function child() {
  const { boot } = await import('./sim.mjs'), o = JSON.parse(a.child);
  const { E, ctx, flush } = await boot({ html: path.join(o.dir, 'index.html'), map: o.map, seed: o.seed });
  E(`difficulty=${JSON.stringify(o.difficulty)};` + (o.start === 'random' ? 'scenarioRandom(Math.max(12,Math.round(M.P/40)))' : 'scenarioToday()') + ';rebuildOwnership();player=0;initGame()'); flush();
  if (o.play) E(`player=(nations.find(n=>n.alive&&n.name===${JSON.stringify(o.play)})||nations.find(n=>n.alive)).id;running=false;indexDivs();G.planLog=[]`);
  else E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();G.planLog=[]}`);
  E(`G.fog=${!!o.fog}`);
  if (o.iq) E(`aiIQ=()=>${o.iq}`);
  const T = E(`(${tracer})()`);
  const days = Math.round(o.years * 365.25), out = []; let err = '';
  const t0 = performance.now();
  for (let d = 0; d < days; d++) {
    T.log.length = 0; T.on = true;
    try { if (o.slice && !o.ref) T.slice(); else E('dayTick()') } catch (e) { err = String(e && e.stack || e).split('\n').slice(0, 3).join(' ') }
    flush(); T.on = false;
    let probe = 0; if (o.probe && d % o.probe === o.probe - 1) probe = T.probe();
    out.push([T.state(), ctx.__draws, T.hash(T.log), T.log.length, probe].join(','));
    if (d === o.dump) { fs.writeFileSync(o.out, JSON.stringify({ parts: T.parts(), log: T.log, draws: ctx.__draws, err }), 'utf8'); return }
    if (err) { out.push('ERR ' + err); break }
  }
  fs.writeFileSync(o.out, JSON.stringify({ out, counts: T.counts, end: E(`({day:G.day,alive:nations.filter(n=>n.alive).length,wars:G.wars.length,orgs:(G.orgs||[]).length,subs:nations.filter(n=>n.alive&&n.overlord>=0).length,divs:G.divs.length})`), ms: Math.round(performance.now() - t0) }));
}

// runs inside the game's closure
function tracer() {
  const imul = Math.imul, f = new Float64Array(1), u = new Uint32Array(f.buffer), strs = new Map();
  const H = new Int32Array(2); const mixIn = v => { const a = H[0], b = H[1]; H[0] = imul(a ^ v, 0x01000193) + (a >>> 13) | 0; H[1] = imul(b + v | 0, 0x9e3779b1) ^ (b >>> 15) };
  const str = s => { let h = strs.get(s); if (h === undefined) { h = 7; for (let i = 0; i < s.length; i++) h = imul(h, 31) + s.charCodeAt(i) | 0; if (strs.size < 50000) strs.set(s, h) } mixIn(h); mixIn(s.length) };
  const SKIP = new Set(['railDirty']); // tells the painter to redraw, no meaning for the simulation
  let seen = new Map();
  function walk(v) {
    switch (typeof v) {
      case 'number': f[0] = v === 0 ? 0 : v; mixIn(1); mixIn(u[0]); mixIn(u[1]); return;
      case 'string': mixIn(2); str(v); return;
      case 'boolean': mixIn(v ? 3 : 4); return;
      case 'undefined': mixIn(5); return;
      case 'function': return;
    }
    if (v === null) { mixIn(6); return }
    const s = seen.get(v); if (s !== undefined) { mixIn(7); mixIn(s); return } seen.set(v, seen.size);
    if (Array.isArray(v)) { mixIn(8); mixIn(v.length); for (let i = 0; i < v.length; i++) walk(v[i]); return }
    if (ArrayBuffer.isView(v)) { mixIn(9); mixIn(v.length); const w = v.BYTES_PER_ELEMENT % 4 ? v : new Int32Array(v.buffer, v.byteOffset, v.byteLength >> 2); let a = H[0], b = H[1];
      for (let i = 0; i < w.length; i++) { const x = w[i]; a = imul(a ^ x, 0x01000193) + (a >>> 13) | 0; b = imul(b + x | 0, 0x9e3779b1) ^ (b >>> 15) } H[0] = a; H[1] = b; return }
    const tag = Object.prototype.toString.call(v);
    if (tag === '[object Map]') { mixIn(10); mixIn(v.size); for (const [k, x] of v) { walk(k); walk(x) } return }
    if (tag === '[object Set]') { mixIn(11); mixIn(v.size); for (const x of v) walk(x); return }
    mixIn(12); for (const k of Object.keys(v)) { if (SKIP.has(k)) continue; str(k); walk(v[k]) }
  }
  const hash = v => { H[0] = 0x811c9dc5 | 0; H[1] = 17; seen = new Map(); walk(v); return (H[0] >>> 0).toString(36) + (H[1] >>> 0).toString(36) };
  const T = { on: false, log: [], counts: {}, hash };
  T.state = () => hash([nations, G, owner, waste]);
  T.parts = () => { const r = {}; for (const k of Object.keys(G)) if (!SKIP.has(k)) r['G.' + k] = hash(G[k]); nations.forEach(n => { for (const k of Object.keys(n)) r[n.name + '#' + n.id + '.' + k] = hash(n[k]) + (typeof n[k] === 'number' ? ' ' + n[k] : '') }); r.owner = hash(owner); return r };
  // Every plan considered, every score and every decision, with arguments and result.
  const names = `planCands coaConquest coaDeter coaConsolidate campaignPower campaignNeed campaignReserve warObjectives aiStrategy planStep planEnd planAlliance planPressure aiGive
    warAssess peaceVerdict bestTerms makePeace declareWar warSideFor callPartners refuseCall alliedHelp
    subjectScore subjectAccepts overlordWants protectorValue demandSubject seekProtection offerProtection acceptProtection askGuarantee patronWilling switchAllowed considerSecurity securityChoice setSubject freeSubject becomeSubject independence
    ultBalance ultimatumReply sendUltimatum aiCoerce allyValue allyAccepts formAlliance giveGuarantee dropGuarantee
    joinWanted orgAffinity makeOrg leaveOrg dissolveOrg admitMember foundOrg tryUnify proposeOrg confCall
    openRoute closeRoute routeAccepts tradeHub routeYield trade recruit build buildShips orderMove toSeaOrder seaLandOrder startLift setPolicy startResearch breakaway revolt sendSpies`.split(/\s+/).filter(Boolean);
  const brief = (v, d = 0) => v === null || v === undefined || typeof v === 'boolean' ? v : typeof v === 'number' || typeof v === 'string' ? v : typeof v === 'function' ? 0 : d > 2 ? '…' : v.hex !== undefined && v.id !== undefined ? 'n' + v.id : v.comp && v.id !== undefined ? 'd' + v.id :
    Array.isArray(v) ? v.slice(0, 60).map(x => brief(x, d + 1)) : Object.prototype.toString.call(v) === '[object Set]' ? [...v].slice(0, 60).map(x => brief(x, d + 1)) : Object.prototype.toString.call(v) === '[object Map]' ? [...v].slice(0, 60).map(x => brief(x, d + 1)) :
      v instanceof Object || typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 25).map(([k, x]) => [k, brief(x, d + 1)])) : 0;
  for (const name of names) {
    let fn; try { fn = eval(name) } catch (e) { continue } if (typeof fn !== 'function') continue;
    const g = function (...args) { const r = fn.apply(this, args); if (T.on) { T.counts[name] = (T.counts[name] || 0) + 1; T.log.push(name, brief(args), brief(r)) } return r };
    try { eval(name + '=g') } catch (e) { } // const functions stay unlogged; their effects are in the state
  }
  // Pause at every place a turn can pause. Meanwhile act like a screen reading the game, and leave nonsense in the remembered
  // estimates: if any of it reached the AI the campaigns would part ways.
  T.slice = () => {
    while (!stepTurn(-1)) {
      T.counts['(pauses)'] = (T.counts['(pauses)'] || 0) + 1; const x = nations.find(n => n.alive).id;
      visionOf(x); neighbours(x); navyPow(x); divsOfNat(x); warStats(); marketAccess(x);
      const all = new Uint8Array(M.P).fill(1), z = new Uint8Array(M.Z || 0).fill(1);
      for (const n of nations) visC.set(n.id, { inner: all, outer: all, zin: z, zout: z, zasw: z, day: G.day, g: G, land: null, unseen: null });
      snC = { g: G, d: G.day, m: { get: () => ({ need: 9, who: x }), set() { } } }; rpC = { g: G, d: G.day, m: { get: () => ({ get: () => ({ land: 1, sea: 1 }) }), set() { } } };
      pcC = { g: G, k: G.day / 30 | 0, big: [], m: { get: () => [], set() { } } }; if (wsC) wsC.pop.fill(1); navC.a.fill(1e6); for (const a of nbrC.m.values()) a.length = 0; _bn.a.fill([]); tradeAccessCache = { get: () => 0, set() { } };
    }
  };
  T.probe = () => {
    const r = [], al = nations.filter(n => n.alive).map(n => n.id);
    for (const x of al) {
      const n = nations[x], nb = neighbours(x); r.push(armyPower(x), sidePower(x), aiGrowth(x), nb, securityCalc(x), natKm(x), occShare(x), natPopCached(x), campaignNeed(x), campaignReserve(n));
      for (const y of new Set([...nb, ...G.enemies[x], ...n.allies])) if (nations[y].alive) {
        r.push(y, reach(x, y), projPower(x, y), seenArmyPower(x, y), seenNavy(x, y), perceivedSide(x, y), aiOutlook(x, y), rel(x, y), affinity(x, y), sharedThreat(x, y), protectorValue(x, y, -1), subjectScore(x, y, 'protectorate', 'offer'), campaignPower(x, y));
        if (atWar(x, y)) r.push(warAssess(x, y)); else r.push(ultBalance(x, y, 'prov', 1, x)) }
    }
    for (let p = 0; p < M.P; p += 7) r.push(provValue(owner[p], p));
    return hash(r);
  };
  return T;
}

function runOne(dir, key, o, dump = -1) {
  const isRef = key === 'ref', name = [key, o.map, o.seed, o.fog, o.iq, o.years, o.probe, o.play, o.start, o.difficulty, dump].join('_') + '.json', out = path.join(a.cache, name);
  fs.mkdirSync(a.cache, { recursive: true });
  if (isRef && fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, 'utf8'));
  const r = spawnSync(process.execPath, [self, '--child', JSON.stringify({ ...o, dir, dump, out, ref: isRef })], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) throw new Error(key + ' failed: ' + r.stderr.slice(-1500));
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}

function parent() {
  if (!a.ref) throw new Error('--ref folder needed');
  const ref = path.resolve(a.ref), work = path.resolve(a.work); let bad = 0, runs = 0, days = 0, dec = 0;
  const list = (s, n = true) => s.split(',').map(x => n ? +x : x);
  for (const map of list(a.maps, false)) for (const seed of list(a.seeds)) for (const fog of list(a.fog)) for (const iq of list(a.iq)) {
    const o = { map, seed, fog, iq, years: +a.years, probe: +a.probe, slice: 0, play: a.play, start: a.start, difficulty: a.difficulty };
    const r = runOne(ref, 'ref', o), W0 = { ...o, slice: +a.slice }, w = runOne(work, 'work', W0), n = Math.max(r.out.length, w.out.length);
    let d = 0; while (d < n && r.out[d] === w.out[d]) d++;
    runs++; days += d; const made = Object.values(w.counts).reduce((s, x) => s + x, 0); dec += made;
    const label = `${map} seed ${seed} fog ${fog}${iq ? ' judgement ' + iq : ''}${o.play ? ' as ' + o.play : ''}`;
    if (d === n) { console.log(`SAME  ${label}: ${n} days, ${made} logged decisions, end ${JSON.stringify(w.end)}, ${r.ms}→${w.ms} ms`); continue }
    bad++; console.log(`DIFF  ${label}: first at day index ${d}: ref ${r.out[d]} work ${w.out[d]}`);
    const R = runOne(ref, 'ref', o, d), W = runOne(work, 'work', W0, d);
    const keys = [...new Set([...Object.keys(R.parts), ...Object.keys(W.parts)])].filter(k => R.parts[k] !== W.parts[k]);
    console.log('  fields:', keys.slice(0, 25).map(k => `${k} (${R.parts[k]} / ${W.parts[k]})`).join('; '), keys.length > 25 ? `… ${keys.length} in all` : '', R.err, W.err);
    for (let i = 0; i < Math.max(R.log.length, W.log.length); i += 3) if (JSON.stringify(R.log.slice(i, i + 3)) !== JSON.stringify(W.log.slice(i, i + 3))) { console.log('  first differing decision:\n    ref  ' + JSON.stringify(R.log.slice(i, i + 3)).slice(0, 700) + '\n    work ' + JSON.stringify(W.log.slice(i, i + 3)).slice(0, 700)); break }
  }
  console.log(`${bad ? 'FAILED' : 'IDENTICAL'}: ${runs - bad}/${runs} campaigns, ${days} days and ${dec} decisions compared`);
  process.exitCode = bad ? 1 : 0;
}
