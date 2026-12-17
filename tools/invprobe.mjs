// Foreign-investment probe: run an AI-only campaign and summarise every agreement made and ended.
//   node tools/invprobe.mjs map years seed
import { fileURLToPath } from 'node:url';
import { boot } from './sim.mjs';
const [map = 'europe', years = '10', seed = '1'] = process.argv.slice(2);
const { E, flush } = await boot({ html: process.env.HTML || fileURLToPath(new URL('../index.html', import.meta.url)), map, seed: +seed });
E('scenarioToday();rebuildOwnership();player=0;initGame();'); flush();
E('{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs()}');
E(`globalThis.__H={made:[],ended:[]};
 {const mk=invMake,en=invEnd;
  invMake=function(I,h,o){const r=mk(I,h,o);if(!r)__H.made.push({I,h,day:G.day,n:o.sites.length,cost:o.cost,share:o.share,yrs:o.yrs,risk:invRisk(I,h)});return r};
  invEnd=function(s,how){__H.ended.push({how,I:s.inv,h:s.host,got:s.got,cost:s.cost,share:s.share,yrs:s.yrs,st:s.st,age:G.day-s.since,left:s.end?s.end-G.day:null});return en(s,how)}}`);
const days = Math.round(+years * 365.25);
for (let d = 0; d < days; d++) { E('dayTick()'); flush(); }
const out = E(`(()=>{const H=__H,live=G.invs||[];const by={};for(const e of H.ended){const b=by[e.how]||(by[e.how]={n:0,got:0,cost:0,age:0});b.n++;b.got+=e.got;b.cost+=e.cost;b.age+=e.age/365}
 for(const k in by){by[k].got=Math.round(by[k].got);by[k].age=+(by[k].age/by[k].n).toFixed(1)}
 const pairs=new Set(H.made.map(m=>m.I+'>'+m.h)),inv=new Set(H.made.map(m=>m.I)),host=new Set(H.made.map(m=>m.h));
 const shares=H.made.map(m=>m.share),yrs={};for(const m of H.made)yrs[m.yrs]=(yrs[m.yrs]||0)+1;
 const byInv={};for(const m of H.made)byInv[nations[m.I].name+' ('+G.provsOf[m.I].length+')']=(byInv[nations[m.I].name+' ('+G.provsOf[m.I].length+')']||0)+m.cost;
 const top=Object.entries(byInv).sort((a,b)=>b[1]-a[1]).slice(0,8);
 const run=live.filter(s=>s.st==='run');const sy=H.ended.reduce((a,e)=>a+e.age/365,0)+live.reduce((a,s)=>a+(G.day-s.since)/365,0),bad=H.ended.filter(e=>['lost','seized','gone','destroyed'].includes(e.how));const hz={stakeYears:Math.round(sy),lossEvents:bad.length,perYear:+(bad.length/sy).toFixed(3),hostSide:bad.filter(e=>e.how!=='gone').length,invSide:bad.filter(e=>e.how==='gone').length};
 return {hz,meanRisk:+(H.made.reduce((a,m)=>a+m.risk*m.n,0)/Math.max(1,H.made.reduce((a,m)=>a+m.n,0))).toFixed(3),deals:H.made.length,pairs:pairs.size,investors:inv.size,hosts:host.size,avgShare:+(shares.reduce((a,b)=>a+b,0)/Math.max(1,shares.length)).toFixed(2),yrs,
   spent:H.made.reduce((a,m)=>a+m.cost,0),ended:by,live:live.length,liveRun:run.length,liveGot:Math.round(live.reduce((a,s)=>a+s.got,0)),liveCost:live.reduce((a,s)=>a+s.cost,0),topInvestors:top,
   drift:typeof treasuryDrift==='function'?treasuryDrift():undefined}})()`);
console.log(JSON.stringify(out, null, 1));
