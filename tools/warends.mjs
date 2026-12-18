// Audit of how wars end and how nations leave them, in an AI-only campaign.
//   node tools/warends.mjs --map europe --years 12 --seed 1
// Every removal of a nation from a war's side is recorded with the chain of functions that caused it. The invariant
// "a nation is removed only if it is dead or has no live opponent it still fights" is checked at the moment of removal
// (federal defiance is the one intended exception). Every war that ends is tallied by its recorded reason.
// Exit code 1 when a removal breaks the invariant.
import { boot, parseArgs } from './sim.mjs';
const o = parseArgs(process.argv);
const { E, flush } = await boot({ html: o.html, map: o.map, seed: o.seed });
E(`scenarioToday();rebuildOwnership();player=0;initGame()`); flush();
E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();G.planLog=[]}`);
const T = E(`(()=>{
  const S=[],R=[];const names=['pruneWar','endHostilities','makePeace','checkCapitulation','fallen','defy','mercEnd','freeSubject','setSubject','annex','leaveOrg','aiPeaceTalks','aiPeace','unifyOrg','becomeSubject','secessionResponse','declareIndependence','sideJoin'];
  for(const n of names){let f;try{f=eval(n)}catch(_){continue}if(typeof f!=='function')continue;
    eval(n+'=function(...a){S.push("'+n+'");try{return f.apply(this,a)}finally{S.pop()}}')}
  const del=Set.prototype.delete;
  Set.prototype.delete=function(x){const r=del.call(this,x);
    if(r&&typeof x==='number'&&G&&G.wars){for(const w of G.wars){const side=w.att===this?'att':w.def===this?'def':null;if(!side)continue;
      const opp=side==='att'?w.def:w.att,n=nations[x],alive=!!(n&&n.alive);
      const fightsOn=alive&&[...opp].some(y=>nations[y].alive&&fighting(w,x,y));
      R.push({day:G.day,war:w.id,nat:n.name,indep:n.overlord<0,alive,fightsOn,chain:S.slice(-4).join('>'),vs:[...opp].map(y=>nations[y].name).join('+')});break}}
    return r};
  return {R}
})()`);
const ids = () => new Set(E('G.wars.map(w=>w.id)'));
let prev = ids();
const days = Math.round(o.years * 365.25);
const ends = {}; let started = 0;
for (let d = 0; d < days; d++) {
  E('dayTick()'); flush();
  const now = ids();
  for (const id of now) if (!prev.has(id)) started++;
  for (const id of prev) if (!now.has(id)) {
    const e = E(`(G.warLog||[]).find(x=>x.id===${id})`);
    const k = e ? e.why : '?'; ends[k] = (ends[k] || 0) + 1;
  }
  prev = now;
}
const by = {}, bad = [];
for (const r of T.R) {
  const k = (r.alive ? (r.fightsOn ? 'LEFT-WHILE-FIGHTING' : 'no-opponent-left') : 'dead') + ' via ' + (r.chain || '(none)');
  by[k] = (by[k] || 0) + 1;
  if (r.alive && r.fightsOn && !/defy/.test(r.chain)) bad.push(r);
}
console.log(`${o.map} ${o.years}y seed ${o.seed}: ${started} wars began, ended by`, JSON.stringify(ends));
for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(5), k);
if (bad.length) { console.log('INVARIANT BROKEN:'); for (const r of bad.slice(0, 20)) console.log(' ', JSON.stringify(r)); process.exit(1) }
console.log('no nation left a war while it still had a live opponent it fought');
