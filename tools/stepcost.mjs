// Longest uninterruptible steps of the turn (time between two yields), per build, from a campaign state.
import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); const { srv, port } = await serve(o.builds);
for (const [name] of o.builds) {
  const br = await chrome({ size: o.size, headless: !o.head });
  try {
    const pg = await page(br, `http://127.0.0.1:${port}/${name}/`); await campaign(pg, o);
    const r = await pg.E(`(()=>{const S=[];let tot=0,n=0;for(let d=0;d<200;d++){const it=daySteps();let done=false,k=0;while(!done){const t=performance.now();done=it.next().done;const e=performance.now()-t;tot+=e;n++;if(e>25)S.push([+e.toFixed(0),G.day,k]);k++}
      (()=>{while(!$('modal').hidden){const b=document.querySelector('#modalBody .acts button');if(!b)break;b.click()}})()}
      S.sort((a,b)=>b[0]-a[0]);return {top:S.slice(0,12),over25:S.length,sumOver25:S.reduce((a,b)=>a+b[0],0),tot:+tot.toFixed(0)}})()`);
    console.log(name, JSON.stringify(r));
  } catch (e) { console.log(name, 'ABORTED', e.message) } finally { await br.close() }
}
srv.close(); process.exit(0);
