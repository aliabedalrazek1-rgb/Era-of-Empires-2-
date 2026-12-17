// Collapse probe: rebuild "20 provinces -> 2 provinces, debt, 1 infantry, reparations, low morale" and log
// every morale and income term monthly for N years under several policies.
// usage: node tools/collapse.mjs <index.html> <policy> [years] [seed] [map]
import { boot } from './sim.mjs';
const [html, policy = 'ai', years = '10', seed = '1', map = 'europe', target = ''] = process.argv.slice(2);
const { E, flush } = await boot({ html, map, seed: +seed });
E(`scenarioToday();rebuildOwnership();player=0;initGame();`); flush();
E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();}`);
for (let i = 0; i < 40; i++) E('dayTick()'); flush();
const setup = E(`(()=>{
  const want=${JSON.stringify(target)};
  const cands=nations.filter(n=>n.alive&&n.overlord<0&&G.provsOf[n.id].length>=16&&G.provsOf[n.id].length<=26&&(!want||n.name===want));
  const n=cands[0];const id=n.id;
  // the neighbour sharing the longest border takes everything but the capital and one core neighbour
  const nb=new Map();for(const p of G.provsOf[id])for(const q of M.nb[p]){const c=owner[q];if(c>=0&&c!==id)nb.set(c,(nb.get(c)||0)+1)}
  const taker=[...nb].sort((a,b)=>b[1]-a[1])[0][0];
  const keep=[n.cap,[...M.nb[n.cap]].find(q=>owner[q]===id)];
  const lose=G.provsOf[id].filter(p=>!keep.includes(p));
  for(const w of [...G.wars])if(w.att.has(id)||w.def.has(id)){w.att.delete(id);w.def.delete(id);pruneWar(w,'destroyed')}recomputeEnemies();
  for(const p of lose){owner[p]=taker;G.ctrl[p]=taker;G.since[p]=G.day}markCtrl();dirtyOwn=true;fixNations();indexDivs(true);rebuildOwnership&&0;
  let one=false;for(const d of G.divs){if(d.dead||d.nat!==id)continue;if(!one&&!d.sea){one=true;d.comp={inf:1};d.E={inf:1};recalc(d);d.prov=n.cap;d.path=[];continue}d.dead=true}
  for(const f of G.fleets||[])if(f.nat===id)f.dead=true;
  n.gold=-600;n.exh=.75;n.vac=1825;n.mp=Math.min(n.mp,3000);for(const p of keep)G.mor[p]=.08;
  addDebt(id,taker,1200);for(const k in n.eq)n.eq[k]*=.1;
  // the nation that lost is put at peace with a fresh truce, as after a ruinous peace
  G.truce.set(rk(id,taker),G.day+1825);memo(id,taker,'war',-40);indexDivs(true);
  return {id,name:n.name,taker:nations[taker].name,provs:G.provsOf[id].length,lost:lose.length}})()`);
console.error(JSON.stringify(setup));
const id = setup.id;
if (policy === 'player') E(`player=${id}`); // nobody acts for it: no recruiting, no tax changes, no deals
const months = +years * 12, rows = [];
for (let m = 0; m < months; m++) {
  for (let d = 0; d < 30; d++) {
    if (policy === 'player') E('if(G.pending){G.pending=false}');
    E('dayTick()');
  }
  flush();
  if (policy === 'lowtax') E(`nations[${id}].tax=0`);
  if (policy === 'disband' && m === 0) E(`for(const d of G.divs)if(!d.dead&&d.nat===${id})killDiv(d,'was disbanded')`);
  const r = E(`(()=>{const n=nations[${id}];if(!n.alive)return {dead:true};const R=RULES,dist=capDist();const ps=G.provsOf[${id}].filter(p=>owner[p]===${id});
    const t={};const add=(k,v)=>t[k]=(t[k]||0)+v/ps.length;
    for(const p of ps){const core=G.coreOf[p]===n.id;add('base',R.morBase+(core?R.morCore:R.morNonCore));add('dist',-Math.min(R.morDistMax,(dist[p]||0)*R.morDist));add('oe',-Math.min(R.morOEMax,n.oe*R.morOE));
      add('exh',-n.exh*R.morExh);add('starve',-(n.food<=0&&n.fbal<0?R.morStarve:0));add('debt',-(n.gold<-Math.max(30,n.inc*4)?R.morDebt:0));add('tax',R.taxMor[n.tax]);add('vac',-(n.vac>0?R.morVac:0));add('garr',garrisoned(p,n.id)?R.morGarrison:0);add('occ',G.ctrl[p]!==n.id?-R.morOcc:0);add('sep',G.sep?G.sep[p]:0);add('mor',G.mor[p])}
    const L=n.ledL||{};const r1=x=>Math.round(x*10)/10;const led={};for(const k in L)led[k]=r1(L[k]);
    const debt=(G.debts||[]).filter(d=>d.from===n.id).reduce((s,d)=>s+d.left,0);
    return {y:+(G.day/365).toFixed(2),provs:ps.length,gold:Math.round(n.gold),inc:r1(n.inc),exp:r1(n.exp),tax:n.tax,mor:r1(n.avgMor*100),exh:r1(n.exh*100),food:Math.round(n.food),fbal:r1(n.fbal),mp:Math.round(n.mp),units:G.divs.filter(d=>!d.dead&&d.nat===n.id).reduce((s,d)=>s+d.st.n,0),debt:Math.round(debt),vac:n.vac,terms:Object.fromEntries(Object.entries(t).map(([k,v])=>[k,+v.toFixed(3)])),led}})()`);
  rows.push(r);
  if (r.dead) break;
}
const pick = rows.filter((r, i) => i % 6 === 0 || i === rows.length - 1);
for (const r of pick) console.log(JSON.stringify(r));
