// What a nation still had when it capitulated. node tools/capprobe.mjs --map europe --years 10 --seed 1
import { boot, parseArgs } from './sim.mjs';
const o = parseArgs(process.argv);
const { E, flush } = await boot({ html: o.html, map: o.map, seed: o.seed });
E(`scenarioToday();rebuildOwnership();player=0;initGame()`); flush();
E(`{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs();G.planLog=[]}`);
const T = E(`(()=>{const L=[];const f=makePeace;makePeace=function(a,b,t,how){if(how==='capitulation'){const B=nations[b],s=warStats(),mine=G.divs.filter(d=>d.nat===b&&!d.dead&&!d.sea);
  const sup=mine.length?mine.reduce((x,d)=>x+d.sup,0)/mine.length:0,ready=mine.filter(d=>d.sup>=RULES.lowSup&&d.org>=d.st.org*.35).length;
  const foe=[...G.enemies[b]].map(e=>armyPower(e)).reduce((x,y)=>x+y,0);
  L.push({day:G.day,nat:B.name,provs:(G.provsOf[b]||[]).length,heldPct:Math.round(100*s.held[b]/Math.max(1,s.pop[b])),capLost:G.ctrl[B.cap]!==b,divs:mine.length,ready,avgSup:+sup.toFixed(2),power:Math.round(armyPower(b)),foePower:Math.round(foe),gold:Math.round(B.gold),mp:Math.round(B.mp),exh:+(B.exh||0).toFixed(2),enemies:G.enemies[b].size,warDays:Math.max(...[...G.enemies[b]].map(e=>{const w=warOf(b,e);return w?G.day-w.start:0}))})}
  return f(a,b,t,how)};return L})()`);
for (let d = 0, n = Math.round(o.years * 365.25); d < n; d++) { E('dayTick()'); flush() }
for (const r of T) console.log(JSON.stringify(r));
console.log(T.length, 'capitulations');
