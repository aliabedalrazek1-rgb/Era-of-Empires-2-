// Time spent in the investment and lending code during a campaign: wraps each function with a timer.
//   node tools/invcost.mjs map years seed
import { fileURLToPath } from 'node:url';
import { boot } from './sim.mjs';
const [map = 'world', years = '10', seed = '1'] = process.argv.slice(2);
const { E, flush } = await boot({ html: process.env.HTML || fileURLToPath(new URL('../index.html', import.meta.url)), map, seed: +seed });
E('scenarioToday();rebuildOwnership();player=0;initGame();'); flush();
E('{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs()}');
E(`globalThis.__T={};for(const nm of ['aiInvest','invMarket','invMonth','invQuote','invSites','invRisk','aiLend','aiLoan','loanReply','invHurdle','invNeed','invSpare']){try{const f=eval(nm);const w=function(...a){const t=performance.now();try{return f.apply(this,a)}finally{const x=__T[nm]||(__T[nm]={n:0,ms:0});x.n++;x.ms+=performance.now()-t}};eval(nm+'=w')}catch(e){}}`);
const t0 = Date.now(), days = Math.round(+years * 365.25);
for (let d = 0; d < days; d++) { E('dayTick()'); flush(); }
const tot = Date.now() - t0;
const r = JSON.parse(E('JSON.stringify(__T)'));
console.log('total ms', tot, 'per day', (tot / days).toFixed(2));
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(12), String(v.n).padStart(8), 'calls', v.ms.toFixed(1).padStart(9), 'ms', (v.ms / days).toFixed(4), 'ms/day');
