// Cost of simulated days in real Chrome (no frames), per build, from the same kind of campaign the harness starts.
//   node tools/monthcost.mjs --build ref=.. --build work=. --map world --years 8 --days 365
import { args, serve, chrome, page, campaign } from './perf.mjs';
const di = process.argv.indexOf('--days'), days = di > 0 ? +process.argv[di + 1] : 365; if (di > 0) process.argv.splice(di, 2);
const o = args(process.argv); const { srv, port } = await serve(o.builds);
for (const [name] of o.builds) {
  const br = await chrome({ size: o.size, headless: !o.head });
  try {
    const pg = await page(br, `http://127.0.0.1:${port}/${name}/`); const st = await campaign(pg, o);
    await pg.c('Profiler.enable'); await pg.c('Profiler.setSamplingInterval', { interval: 500 }); await pg.c('Profiler.start');
    const r = await pg.E(`(()=>{const D=[],M=[];for(let i=0;i<${days};i++){const m0=dOf(G.day).getUTCMonth(),t=performance.now();dayTick();const d=performance.now()-t;D.push(d);if(dOf(G.day).getUTCMonth()!==m0)M.push(d);(()=>{while(!$("modal").hidden){const b=document.querySelector("#modalBody .acts button");if(!b)break;b.click()}})()}return {D,M,wars:G.wars.length}})()`);
    const { profile } = await pg.c('Profiler.stop'); (await import('node:fs')).writeFileSync((process.env.PROF || '.') + '/mc-' + name + '.cpuprofile', JSON.stringify(profile));
    const q = (a, p) => { a = [...a].sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(0) };
    const sum = r.D.reduce((x, y) => x + y, 0);
    console.log(`${name.padEnd(8)} start ${JSON.stringify({ wars: st.wars, divs: st.divs, nations: st.nations })} end wars ${r.wars} | ms/day mean ${(sum / r.D.length).toFixed(1)} p95 ${q(r.D, .95)} max ${q(r.D, 1)} | month days: n ${r.M.length} median ${q(r.M, .5)} p95 ${q(r.M, .95)} max ${q(r.M, 1)}`);
  } catch (e) { console.log(name, 'ABORTED', e.message) } finally { await br.close() }
}
srv.close(); process.exit(0);
