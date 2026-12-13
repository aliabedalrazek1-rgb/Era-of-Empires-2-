// Ad-hoc probe: run a campaign and evaluate an expression at the end. node tools/probe.mjs map years seed "expr"
import { fileURLToPath } from 'node:url';
import { boot } from './sim.mjs';
const [map, years, seed, expr] = process.argv.slice(2);
const { E, flush } = await boot({ html: process.env.HTML || fileURLToPath(new URL('../index.html', import.meta.url)), map, seed: +seed });
E('scenarioToday();rebuildOwnership();player=0;initGame();'); flush();
E('{const o=addNation("Observer",-1);initNation(o);o.alive=false;G.enemies[o.id]=new Set();player=o.id;running=false;indexDivs()}');
const days = Math.round(+years * 365.25);
for (let d = 0; d < days; d++) { E('dayTick()'); flush(); }
const r = E(expr);
console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
