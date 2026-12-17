// Small-state probe: how rich can a one-province nation become through ordinary play, and how rich does the computer make it?
// The named nation is played either by the computer ('ai') or by a scripted player ('skilled') that only uses the actions a
// human has: building (paying the normal cost and time), research, opening trade routes the partner accepts, lending interest-free (where the tie is worth it) and, in the AI case,
// investing abroad. Nothing is granted. Reports income, its sources and the income rank every two years.
// usage: node tools/smallstate.mjs <index.html> <nation> <ai|skilled> [years] [seed] [map]
import { boot } from './sim.mjs';
const [html, name, policy = 'ai', years = '20', seed = '1', map = 'europe'] = process.argv.slice(2);
const { E, flush } = await boot({ html, map, seed: +seed });
E(`scenarioToday();rebuildOwnership();player=0;initGame();`); flush();
E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();}`);
const id = E(`nations.find(n=>n.alive&&n.name===${JSON.stringify(name)})?.id??-1`);
if (id < 0) throw new Error('no such nation: ' + name);
if (policy === 'skilled') E(`player=${id}`);
// the scripted player's month: invest where the payback is shortest, fill route slots, lend spare gold
const PLAY = `(()=>{const id=${id},n=nations[id];if(!n.alive)return;
  if(G.pending)G.pending=false;
  // research: trade and factory output first, then whatever is due
  const slots=2+tmods(id).slot;if(n.research.length<slots){const av=TECH.filter(t=>!n.tech.has(t.id)&&!n.research.some(r=>r.id===t.id)&&(!t.req||t.req.every(r=>n.tech.has(r)))&&t.y<=yearNow()+2&&!(t.grp&&TECH.some(x=>x.grp===t.grp&&(n.tech.has(x.id)||n.research.some(r=>r.id===x.id)))));
    const w=t=>(t.fx&&(t.fx.trade||0)*40+(t.fx.civ||0)*30+(t.fx.ind||0)*10)||0;av.sort((a,b)=>w(b)-w(a)||a.y-b.y);for(const t of av){if(n.research.length>=slots)break;startResearch(id,t.id)}}
  // routes: the partner that brings most, among those that accept
  for(let k=0;k<3&&routesOf(id).length<routeCap(id);k++){let best=-1,bv=0;for(const y of nations){if(!y.alive||y.id===id||routeWhy(id,y.id)||!routeAccepts(id,y.id).ok)continue;const v=routeYield(id,y.id);if(v>bv){bv=v;best=y.id}}if(best<0)break;openRoute(id,best)}
  // the army: an unaffordable garrison that could not stop a neighbour anyway is disbanded, freeing the money (a deliberate risk)
  if(${policy==='skilled'?1:0}){const mine=G.divs.filter(d=>!d.dead&&d.nat===id),up=mine.reduce((s,d)=>s+d.st.upkeep,0);if(up>(n.inc||0)*.5&&!G.enemies[id].size)for(const d of mine)killDiv(d,'was disbanded')}
  // building: keep a reserve of a few months' spending, then the order a sensible investor would take
  const reserve=Math.max(40,(n.exp||0)*4);const ps=G.provsOf[id].filter(p=>owner[p]===id&&G.ctrl[p]===id);
  const opts=[];for(const p of ps){if(M.pz[p]&&M.pz[p].length&&!G.port[p])opts.push([p,'port']);if(G.type[p]!==1&&!specWhy(p,'trade'))opts.push([p,'trade']);
    if(!G.rail[p])opts.push([p,'rail']);if(G.civ[p]+G.mil[p]<slotsOf(p))opts.push([p,'civ']);if(G.rsrc[p]>=0&&G.mine[p]<3)opts.push([p,'mine'])}
  for(const [p,k] of opts){if(buildErr(id,p,k))continue;if(n.gold-buildCost(p,k,id)<reserve)break;build(id,p,k)}
  // lending: spare gold to a government that will borrow it
  const spare=n.gold-Math.max(150,(n.exp||0)*6)-reserve;if(spare>60&&G.day%90<31){let best=null;for(const b of nations){if(!b.alive||b.id===id)continue;for(const yrs of [5,2]){const o=loanReply(id,b.id,Math.min(spare,Math.max(20,b.inc*6)),yrs);if(o.k!=='offer'||!borrowReply(b.id,id,o))continue;const gain=o.val;if(!best||gain>best.gain)best={b:b.id,o,gain}}}
    if(best)makeLoan(id,best.b,best.o)}
})()`;
const ROW = `(()=>{const n=nations[${id}];if(!n.alive)return {dead:true,y:+(G.day/365).toFixed(1)};const L=n.ledL||{};const r1=x=>Math.round((x||0)*10)/10;
  const ranked=nations.filter(x=>x.alive).sort((a,b)=>b.inc-a.inc);const rank=ranked.indexOf(n)+1;
  // loan repayments (principal too) count in the game's income figure; the second rank leaves them out
  const own=x=>(x.inc||0)-Math.max(0,(x.ledL||{}).loan||0);const r2=nations.filter(x=>x.alive).sort((a,b)=>own(b)-own(a));const rankX=r2.indexOf(n)+1;
  const credit=(G.debts||[]).filter(d=>d.to===n.id).reduce((s,d)=>s+d.left,0);
  return {y:+(G.day/365).toFixed(1),provs:G.provsOf[n.id].length,inc:r1(n.inc),rank,incX:r1(own(n)),rankX,loanIn:r1(Math.max(0,L.loan||0)),of:ranked.length,top20:r1(ranked[19]?.inc),gold:Math.round(n.gold),
    tax:r1(L.tax),civ:r1(L.civ),trade:r1(L.trade),toll:r1(L.toll),credit:r1(L.credit),owed:Math.round(credit),routes:routesOf(n.id).length,cap:routeCap(n.id),
    fac:G.provsOf[n.id].reduce((s,p)=>s+G.civ[p],0),slots:G.provsOf[n.id].reduce((s,p)=>s+slotsOf(p),0),pop:r1(G.provsOf[n.id].reduce((s,p)=>s+G.pop[p],0)),
    divs:G.divs.filter(d=>!d.dead&&d.nat===n.id).length,war:G.enemies[n.id].size}})()`;
const out = [];
for (let m = 0; m < +years * 12; m++) {
  for (let d = 0; d < 30; d++) { if (policy === 'skilled') E('if(G.pending)G.pending=false'); E('dayTick()') }
  flush();
  if (policy === 'skilled') E(PLAY);
  if (m % 24 === 23 || m === +years * 12 - 1) { const r = E(ROW); out.push(r); console.log(JSON.stringify(r)); if (r.dead) break }
}
