// Time to open and close a window, per build. node tools/modalcost.mjs --build ref=.. --build work=. --map world --years 1
import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); const { srv, port } = await serve(o.builds);
for (const [name] of o.builds) {
  const br = await chrome({ size: o.size, headless: !o.head });
  try {
    const pg = await page(br, `http://127.0.0.1:${port}/${name}/`); await campaign(pg, o);
    const r = await pg.ev(`(()=>{const out=[];for(let i=0;i<30;i++){const t=performance.now();__eoe("modal('Test','<p>hello</p>',[['Decline',null],['Accept',null]])");const a=performance.now()-t;const t2=performance.now();document.querySelector('#game .info').getBoundingClientRect();const b=performance.now()-t2;__eoe("closeModal()");out.push([a,b])}return out})()`);
    const a = r.map(x => x[0]).sort((x, y) => x - y), b = r.map(x => x[1]).sort((x, y) => x - y);
    console.log(name, 'open ms median', a[15].toFixed(1), 'max', a[29].toFixed(1), '| layout after ms median', b[15].toFixed(1), 'max', b[29].toFixed(1));
  } catch (e) { console.log(name, 'ABORTED', e.message) } finally { await br.close() }
}
srv.close(); process.exit(0);
