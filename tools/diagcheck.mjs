import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); const { srv, port } = await serve(o.builds);
const br = await chrome({ size: o.size, headless: true });
try { const pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/?diag`); await campaign(pg, o);
  await pg.E('running=true;speedI=7;syncSpeed()'); await new Promise(r => setTimeout(r, 25000));
  console.log(await pg.E('document.querySelector("pre")?document.querySelector("pre").textContent:"no stall logged"'), 'errors', pg.errors.length);
} finally { await br.close(); srv.close() } process.exit(0);
