// Paired benchmark: two builds of the game in one process, advanced day by day in lockstep (A then B, then B then A),
// so both run under the same machine conditions. Reports each build's time per day and per month turn, year by year, and
// whether the two worlds are still identical (a behaviour-preserving optimisation must keep them so).
// usage: node tools/pairbench.mjs <a.html> <b.html> [years] [seed] [map] [fromYear]
//   fromYear: run both silently (untimed) up to this year first, to measure a mature campaign
import { boot } from './sim.mjs';
const [ha, hb, years = '10', seed = '1', map = 'europe', from = '0'] = process.argv.slice(2);
const mk = async html => {
  const { E, flush } = await boot({ html, map, seed: +seed });
  E('scenarioToday();rebuildOwnership();player=0;initGame();'); flush();
  E('{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs()}');
  return { E, flush, day: [], month: [] };
};
const A = await mk(ha), B = await mk(hb);
const HASH = `(()=>{let h=2166136261;const mix=v=>{h=Math.imul(h^(v|0),16777619)>>>0};for(let p=0;p<M.P;p++){mix(owner[p]);mix(G.ctrl[p])}for(const n of nations){mix(n.alive?1:0);mix(Math.round(n.gold*100))}for(const d of G.divs)if(!d.dead){mix(d.nat);mix(d.prov);mix(Math.round(d.str*1e4))}mix(G.wars.length);return h.toString(16)})()`;
const step = (X, timed) => { const m0 = X.E('monthNow()'); const t = performance.now(); X.E('dayTick()'); const ms = performance.now() - t; X.flush(); if (timed) { X.day.push(ms); if (X.E('monthNow()') !== m0) X.month.push(ms) } };
const pre = Math.round(+from * 365.25), days = Math.round(+years * 365.25);
let firstDiff = null;
for (let d = 0; d < pre; d++) { step(A, false); step(B, false); if (firstDiff === null && d % 30 === 29 && A.E(HASH) !== B.E(HASH)) { firstDiff = d; console.log('worlds differ by day', d) } }
const sum = a => a.reduce((s, x) => s + x, 0), med = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] || 0 };
let same = true;
for (let d = 0; d < days; d++) {
  if (d % 2) { step(A, true); step(B, true) } else { step(B, true); step(A, true) }
  if (firstDiff === null && d % 30 === 29 && A.E(HASH) !== B.E(HASH)) { firstDiff = pre + d; console.log('worlds differ by day', pre + d) }
  if (d % 365 === 364) {
    const y = Math.floor(d / 365), ha = A.E(HASH), hb = B.E(HASH); if (ha !== hb) same = false;
    const sl = X => X.day.slice(-365), ms = X => X.month.slice(-12);
    console.log(JSON.stringify({ year: +from + y + 1, aDay: +(sum(sl(A)) / sl(A).length).toFixed(2), bDay: +(sum(sl(B)) / sl(B).length).toFixed(2), aMonth: +(sum(ms(A)) / ms(A).length).toFixed(1), bMonth: +(sum(ms(B)) / ms(B).length).toFixed(1), divs: B.E('G.divs.filter(d=>!d.dead).length'), identical: ha === hb }));
  }
}
same = same && A.E(HASH) === B.E(HASH);
const r = X => ({ msPerDay: +(sum(X.day) / X.day.length).toFixed(3), medianDay: +med(X.day).toFixed(3), msPerMonthTurn: +(sum(X.month) / X.month.length).toFixed(1), worstDay: +Math.max(...X.day).toFixed(1) });
console.log(JSON.stringify({ a: r(A), b: r(B), ratio: +(sum(B.day) / sum(A.day)).toFixed(3), identicalThroughout: same && firstDiff === null, firstDiff }));
