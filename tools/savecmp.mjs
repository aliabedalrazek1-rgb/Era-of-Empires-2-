// Same save, several builds, real Chrome: how evenly does the date advance at 8x?
//   node tools/savecmp.mjs --build ref=.. --build variant=.. --build work=. --map world --years 8 --secs 40 [--origin ref]
// One browser profile: the campaign is made and saved by the first build, then every build loads that save and runs 8x.
import { args, serve, chrome, page, campaign } from './perf.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const si = process.argv.indexOf('--secs'), secs = si > 0 ? +process.argv[si + 1] : 40; if (si > 0) process.argv.splice(si, 2);
const pi = process.argv.indexOf('--speed'), SPD = pi > 0 ? +process.argv[pi + 1] : 7; if (pi > 0) process.argv.splice(pi, 2);
const o = args(process.argv); const { srv, port } = await serve(o.builds);
const q = (a, p) => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) };
const br = await chrome({ size: o.size, headless: !o.head });
try {
  let pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/`); await campaign(pg, o);
  await pg.ev(`__eoe("saveGame(1,true)")`); await sleep(1500); console.log('saved at day', await pg.E('G.day'));
  for (const [name] of o.builds) {
    pg = await page(br, `http://127.0.0.1:${port}/${name}/`);
    await pg.ev(`__eoe("loadGame(1)")`); for (let i = 0; i < 100; i++) { await sleep(200); if (await pg.E('!!G&&screen==="game"').catch(() => false)) break }
    await sleep(1500);
    await pg.ev(`(()=>{window.__T=[];window.__R=[];let l=0,d=__eoe('G.day');requestAnimationFrame(function f(t){requestAnimationFrame(f);if(l)__R.push(t-l);l=t;const g=__eoe('G.day');if(g!==d){__T.push([performance.now(),g]);d=g}});
      let seen=0;setInterval(()=>{const m=document.getElementById('modal');if(m.hidden)seen=0;else if(!seen)seen=performance.now();else if(performance.now()-seen>60){seen=0;const b=document.querySelector('#modalBody .acts button');if(b)b.click();__eoe("running=true;speedI=${SPD};syncSpeed()")}else if(!__eoe('running')&&m.hidden&&!__eoe('G.pending')){__eoe("running=true;speedI=${SPD};syncSpeed()")}},50)})()`);
    console.log('  after load', JSON.stringify(await pg.E('({day:G&&G.day,screen,running,mh:$("modal").hidden,title:modalCur&&modalCur.title,pend:G&&G.pending})')));
    await pg.E(`running=true;speedI=${SPD};syncSpeed()`); await sleep(1500);
    await pg.ev(`__T.length=0;__R.length=0`); const d0 = await pg.E('G.day'), t0 = Date.now(); await sleep(secs * 1000);
    const R = await pg.ev(`({T:__T.slice(),R:__R.slice()})`), d1 = await pg.E('G.day'); console.log('  days', d0, d1, JSON.stringify(await pg.E('({running,speedI,over:G.over,turn:!!turn})'))); await pg.E('running=false;syncSpeed()');
    const gaps = []; for (let i = 1; i < R.T.length; i++) gaps.push(R.T[i][0] - R.T[i - 1][0]);
    const st = gaps.filter(g => g > 150);
    console.log(`${name.padEnd(8)} days/s ${((d1 - d0) / ((Date.now() - t0) / 1000)).toFixed(1)} | date gap p50 ${q(gaps, .5)} p95 ${q(gaps, .95)} p99 ${q(gaps, .99)} max ${q(gaps, 1)} | stalls>150ms ${st.length} (total ${st.reduce((a, b) => a + b, 0).toFixed(0)} ms) | frames p99 ${q(R.R, .99)} max ${q(R.R, 1)} | errors ${pg.errors.length}`);
  }
} catch (e) { console.log('ABORTED', e.stack) } finally { await br.close(); srv.close() }
process.exit(0);
