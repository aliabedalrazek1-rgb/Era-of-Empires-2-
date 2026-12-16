// Prints a compact before/after table from harness result files: node tools/compare.mjs base1.json new1.json [base2 new2 ...]
import fs from 'node:fs';
const f = process.argv.slice(2);
const J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const yr = (r, y) => { const s = r.yearly?.[Math.min(r.yearly.length, y) - 1]; if (!s || s.free == null) return undefined; const sub = Object.values(s.subjects || {}).reduce((a, b) => a + b, 0); return `${s.free}/${s.inOrg}/${sub} of ${s.alive}` };
const cat = r => { const c = r.politics?.cats; if (!c) return {}; const o = {}; for (const [k, v] of Object.entries(c)) o[`${k}: n/survived/growth/income rank/top10`] = `${v.n}/${v.survived}/${v.medGrowth}/${v.medIncRank}/${v.inTop10Income}`; return o };
const pick = r => {
  const t = r.tally ? JSON.parse(r.tally) : {};
  const fin = r.final || {}, w = r.wars || {};
  const ends = w.endReasons ? JSON.parse(w.endReasons) : {};
  return {
    'ms/day': r.perf && r.perf.msPerDay, 'ms/month': r.perf && r.perf.msPerMonth, 'heap MB': r.perf && r.perf.heapMB,
    'wars ended': w.ended, 'median war days': w.medianDays, 'p90 war days': w.p90Days, 'wars >900d': w.over900,
    'end: peace': ends.peace, 'end: capitulation': ends.capitulation, 'end: timeout/white': ends.timeout ?? ends.white ?? ends.tired,
    'nations alive': fin.alive, 'top-5 provinces': JSON.stringify(fin.top5 || fin.top),
    'new states': r.births && r.births.count, 'new states survived': r.births && r.births.survived, 'grew to 20+': r.births && r.births.grewTo20,
    'border main-share': fin.coherence && fin.coherence.mainShare && fin.coherence.mainShare.toFixed(3), 'exclaves/nation': fin.coherence && fin.coherence.exclavesPerNation && fin.coherence.exclavesPerNation.toFixed(2),
    'treasury drift': r.treasuryDrift, 'error': r.error ? String(r.error.msg).slice(0, 60) : '',
    'conquest plans': t.plan_conquest, 'aborted preparations': t.planEnd_aborted, 'plans dropped (all kinds)': t.planDrop,
    'campaigns scouted': t.planScout, 'campaigns narrowed': t.planLimit,
    'mean annual main-share': r.yearly?.length ? (r.yearly.reduce((v,y)=>v+y.coherence.mainShare,0)/r.yearly.length).toFixed(3) : undefined,
    'planned wars': t.planWar, 'ultimatums': Object.keys(t).filter(k => k.startsWith('ult_')).reduce((s, k) => s + t[k], 0),
    'war peak size median/p90/max': w.peakMax != null ? `${w.peakMedian}/${w.peakP90}/${w.peakMax}` : undefined, 'wars reaching 10+ nations': w.peak10plus,
    'leagues/federations founded': t.org_conf != null || t.org_fed != null ? `${t.org_conf || 0}/${t.org_fed || 0}` : undefined, 'conf→fed conversions': t.orgDeepen, 'joins/leaves/dissolved': `${t.orgJoin || 0}/${t.orgLeave || 0}/${t.orgEnd || 0}`, 'voluntary departures': t.orgQuit,
    'year 3: unaffiliated/in org/subjects': yr(r, 3), 'year 10': yr(r, 10), 'final': yr(r, 1e9), 'final org sizes': JSON.stringify(fin.orgSizes),
    ...cat(r),
    'civil wars': t.civilWar, 'revolts': t.revolt, 'organisations': (t.org_conf || 0) + (t.org_fed || 0), 'trade reroutes/cuts': t.tradeReroute != null ? t.tradeReroute + '/' + (t.tradeCut || 0) : undefined,
  };
};
const cols = f.map(p => ({ p, v: pick(J(p)) }));
const keys = Object.keys(cols[0].v);
console.log('| metric | ' + cols.map(c => c.p.split(/[\\/]/).slice(-2).join('/')).join(' | ') + ' |');
console.log('|---|' + cols.map(() => '---').join('|') + '|');
for (const k of keys) { const row = cols.map(c => c.v[k] ?? '—'); if (row.every(x => x === '—')) continue; console.log(`| ${k} | ${row.join(' | ')} |`) }
