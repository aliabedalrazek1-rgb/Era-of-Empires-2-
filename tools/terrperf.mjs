// Cost of the territory layer in real Chrome, on one page and one campaign (so the world is identical for every phase):
//   A  8x speed, no territorial window                      (the layer is off: the baseline for this page)
//   B  8x speed, a sell-land window set aside, map selection on, every province of the country outlined, repeated map clicks
//   C  8x speed after the window is closed                  (must be back to A)
//   then 60 open / select / close cycles: JS heap growth, and retained territory state.
//   node tools/terrperf.mjs [--map world] [--years 2] [--secs 10]
import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); o.secs = process.argv.includes('--secs') ? o.secs : 10;
const { srv, port } = await serve(o.builds);
const br = await chrome({ size: o.size, headless: !o.head });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null };
try {
  const pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/`); await campaign(pg, o);
  await pg.E(`(()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=true;return 1})()`);
  await pg.ev(`(()=>{window.__m={iv:[],gaps:[],t:0,day:-1,td:0};const f=t=>{const m=window.__m;if(m.t)m.iv.push(t-m.t);m.t=t;const d=__eoe('G.day');if(d!==m.day){if(m.td)m.gaps.push(t-m.td);m.td=t;m.day=d}requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
  const phase = async (name, act) => {
    await pg.E(`running=false;syncSpeed()`); await pg.ev(`(()=>{const m=window.__m;m.iv=[];m.gaps=[];m.td=0;m.day=-1})()`);
    const d0 = await pg.E('G.day');
    await pg.E(`(()=>{const b=[...document.querySelectorAll('#gSpeed button')].find(x=>x.textContent.trim().startsWith('8'));b&&b.click()})()`);
    const t0 = Date.now(), h0 = await pg.E('performance.memory?performance.memory.usedJSHeapSize/1048576:0');
    while (Date.now() - t0 < o.secs * 1000) { if (act) await act(); await sleep(250) }
    const m = await pg.ev(`({iv:window.__m.iv,gaps:window.__m.gaps})`), d1 = await pg.E('G.day');
    await pg.E(`running=false;syncSpeed()`);
    const iv = m.iv, gp = m.gaps, secs = (Date.now() - t0) / 1000;
    console.log(`${name.padEnd(34)} fps ${(iv.length / secs).toFixed(1)} | interval p50 ${q(iv, .5)?.toFixed(1)} p95 ${q(iv, .95)?.toFixed(1)} p99 ${q(iv, .99)?.toFixed(1)} max ${Math.max(...iv).toFixed(0)} | days/s ${((d1 - d0) / secs).toFixed(1)} | date gap p50 ${q(gp, .5)?.toFixed(1)} p95 ${q(gp, .95)?.toFixed(1)} max ${Math.max(...gp).toFixed(0)} | heap ${h0.toFixed?.(1)}`);
    return { fps: iv.length / secs, p99: q(iv, .99), dps: (d1 - d0) / secs };
  };
  const has = await pg.E(`typeof TS!=='undefined'`);
  console.log(has ? 'build has the territory layer' : 'build has no territory layer (baseline)');
  await phase('warm-up (not counted)');
  const A = await phase('A: 8x, no window');
  let B = null, C = null;
  if (has) {
    // the player's own capital area: every province of the country is eligible and outlined
    await pg.E(`(()=>{const P=player,p=G.provsOf[P].find(p=>landP(p));landModal(p,'sell');})()`); await sleep(300);
    await pg.ev(`[...document.querySelectorAll('#modalBody button')].find(b=>/^All|Whole country/.test(b.textContent)).click()`);
    await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(400);
    const info = await pg.E(`({ses:TS.ses,elig:TS.elig.length,gain:TS.gain.length,lose:TS.lose.length})`); console.log('  selection active:', JSON.stringify(info));
    let n = 0;
    B = await phase('B: 8x, selection mode on', async () => { const [x, y] = [300 + (n % 7) * 90, 300 + (n % 5) * 70]; n++; await pg.c('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await pg.c('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await pg.c('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }) });
    await pg.E(`undock(docked[0]);closeModal()`); await sleep(300);
    console.log('  after closing:', JSON.stringify(await pg.E(`({on:TS.on,cfg:!!TS.cfg,gain:TS.gain.length,elig:TS.elig.length,docked:docked.length})`)));
    C = await phase('C: 8x, window closed');
    // open/select/close cycles: heap growth
    await pg.E(`running=false;syncSpeed()`); await pg.ev(`window.gc&&gc()`);
    const h = async () => pg.E('performance.memory?performance.memory.usedJSHeapSize/1048576:0');
    const hA = await h();
    for (let i = 0; i < 60; i++) {
      await pg.E(`(()=>{const P=player,p=G.provsOf[P].find(p=>landP(p));landModal(p,'sell');[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click();for(const q of TS.elig.slice(0,5))TS.cfg.sides[0].toggle(q);terrRefresh();undock(docked[0]);closeModal();})()`);
    }
    await sleep(500); const hB = await h();
    console.log(`  60 open/select/close cycles: heap ${hA.toFixed(1)} -> ${hB.toFixed(1)} MB; state after: ${JSON.stringify(await pg.E(`({on:TS.on,cfg:!!TS.cfg,docked:docked.length,q:modalQ.length})`))}`);
  }
  console.log('page errors:', JSON.stringify(pg.errors.slice(0, 3)));
} catch (e) { console.log('ABORTED', e.stack) } finally { await br.close(); srv.close() }
