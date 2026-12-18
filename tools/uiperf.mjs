// Frame cost of opening, setting aside and investigating pending requests, for any number of builds.
//   node tools/uiperf.mjs --build ref=../ref --build work=. --map world --years 2 --cycles 40
// Each cycle: a call to war appears, a country link is followed (the old build "peeks", the new one sets aside), the
// enemy is looked at (tabs and map clicks where the build allows it), the request is brought back and refused.
// Frames are timed in the page (requestAnimationFrame intervals) and the JS heap is sampled before and after.
import { args, serve, chrome, page, campaign } from './perf.mjs';
const ci = process.argv.indexOf('--cycles'), cycles = ci > 0 ? +process.argv[ci + 1] : 40; if (ci > 0) process.argv.splice(ci, 2); const o = args(process.argv);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = (a, p) => { a = [...a].sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) };
const { srv, port } = await serve(o.builds);
for (const [name] of o.builds) {
  const br = await chrome({ size: o.size, headless: !o.head });
  try {
    const pg = await page(br, `http://127.0.0.1:${port}/${name}/`); await campaign(pg, o);
    const ids = await pg.E(`(()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=false;const P=player;
      const c=nations.filter(n=>n.alive&&n.id!==P&&n.overlord<0&&G.provsOf[n.id].length>3);const A=c[0],E=c[1];nations[P].allies.add(A.id);A.allies.add(P);return {A:A.id,E:E.id}})()`);
    await pg.ev(`window.__R=[];let l=0;requestAnimationFrame(function f(t){requestAnimationFrame(f);if(l)__R.push(t-l);l=t})`);
    await pg.c('HeapProfiler.collectGarbage'); await sleep(500);
    const h0 = (await pg.c('Runtime.getHeapUsage')).usedSize / 1048576;
    await pg.ev(`__R.length=0`); const t0 = Date.now();
    for (let i = 0; i < cycles; i++) {
      await pg.E(`(()=>{G.wars=[];for(const n of nations)G.enemies[n.id]=new Set();G.pending=false;declareWar(${ids.A},${ids.E},true)})()`); await sleep(60);
      await pg.E(`goCountry(${ids.E})`); await sleep(120);
      await pg.E(`(()=>{for(const t of ['nation','army','diplo','prov']){if(typeof held==='function'||true){try{setTab(t)}catch(e){}}}})()`); await sleep(60);
      await pg.E(`(()=>{if(typeof undock==='function'&&docked.length)undock(docked[0]);else if(typeof unpeek==='function')unpeek();closeCard()})()`); await sleep(60);
      await pg.E(`(()=>{const b=document.querySelector('#modalBody .acts button');if(b)b.click()})()`); await sleep(30);
    }
    const secs = (Date.now() - t0) / 1000, R = await pg.ev(`__R.slice()`); await sleep(300);
    await pg.c('HeapProfiler.collectGarbage'); const h1 = (await pg.c('Runtime.getHeapUsage')).usedSize / 1048576;
    console.log(`${name.padEnd(6)} ${cycles} cycles in ${secs.toFixed(1)}s | frames ${R.length}: interval p50 ${q(R, .5)} p95 ${q(R, .95)} p99 ${q(R, .99)} max ${q(R, 1)} | over 34ms ${R.filter(x => x > 34).length} | heap ${h0.toFixed(1)} -> ${h1.toFixed(1)} MB | errors ${pg.errors.length}`);
  } catch (e) { console.log(name, 'ABORTED', e.message) } finally { await br.close(); await sleep(1000) }
}
srv.close(); process.exit(0);
