// Real-browser performance profiler. Drives an installed Chrome/Edge over the DevTools protocol (no packages needed),
// with a throwaway profile so no player storage is ever touched. Runs windowless by default but on the real GPU
// (checked and printed at start); --head 1 shows the window. Do not cover or minimise a visible window while measuring.
//
//   node tools/perf.mjs --build work=. --build ref=../ref-checkout --map world --years 3 --scen paused,speed1,speed8,pan8 --out out.json
//
// Every build is a folder containing index.html and data/. Pages are served with two small additions that are never
// written to disk: an eval hook into the game closure and a seeded Math.random, so builds start from the same campaign.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIN_FREE_MB = 300; // the run is aborted after a second below this, so a test can never push the machine into heavy paging

export function args(argv) {
  const a = { builds: [], map: 'europe', years: 2, seed: 1, fog: 1, scen: 'paused,speed1,speed4,speed8,pan,pan8,zoom8', secs: 12, cpuprof: '', out: null, throttle: 1, nation: 'France', head: 0, size: '1536,864' };
  for (let i = 2; i < argv.length; i += 2) { const k = argv[i].replace(/^--/, ''), v = argv[i + 1]; if (k === 'build') { const [n, p] = v.split('='); a.builds.push([n, path.resolve(p)]) } else if (k in a) a[k] = typeof a[k] === 'number' ? +v : v; else throw new Error('unknown option ' + k) }
  if (!a.builds.length) a.builds.push(['work', path.resolve(here, '..')]);
  return a;
}

export function instrument(html) {
  const tail = html.lastIndexOf('})();');
  html = html.slice(0, tail) + '\nwindow.__eoe=s=>eval(s);\n' + html.slice(tail);
  html = html.replace('function frame(){', 'function frame(){const t=performance.now();try{frame__()}finally{const d=performance.now()-t;(window.__F||(window.__F=[])).push(d);(window.__FT||(window.__FT=[])).push([t,d,$("modal").hidden?0:1,turn?1:0])}}\nfunction frame__(){');
  return html.replace('<head>', `<head><script>(()=>{let t=1;window.__seed=n=>{t=n>>>0};Math.random=()=>{t+=0x6D2B79F5;let r=Math.imul(t^t>>>15,1|t);r^=r+Math.imul(r^r>>>7,61|r);return((r^r>>>14)>>>0)/4294967296}})()</script>`);
}

export function serve(builds) {
  const dirs = Object.fromEntries(builds);
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname).split('/').slice(1), root = dirs[u.shift()];
    const f = root && path.join(root, u.join('/') || 'index.html');
    if (!f || !f.startsWith(root)) { res.writeHead(404); return res.end() }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end() } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(f.endsWith('index.html') ? instrument(d.toString('utf8')) : d) });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ srv, port: srv.address().port })));
}

export async function chrome({ size = '', headless = false } = {}) {
  const cand = [process.env.CHROME, process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe', process.env['ProgramFiles(x86)'] + '\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
  if (!cand) throw new Error('No Chrome or Edge found; set CHROME');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'eoe-perf-'));
  const p = spawn(cand, ['--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-component-update', '--disable-background-networking',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion,Translate', ...(headless ? ['--headless=new', '--force-device-scale-factor=1.25'] : []), size ? '--window-size=' + size : '--start-maximized', 'about:blank'], { stdio: 'ignore' });
  const pf = path.join(prof, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await sleep(100); await sleep(200);
  const [port, wsPath] = fs.readFileSync(pf, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port.trim()}${wsPath.trim()}`); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j });
  let id = 0; const wait = new Map(), on = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w[1](new Error(w[2] + ': ' + d.error.message)) : w[0](d.result) } else for (const f of on.get(d.method) || []) f(d.params, d.sessionId) };
  const send = (method, params = {}, sessionId) => new Promise((r, j) => { wait.set(++id, [r, j, method]); ws.send(JSON.stringify({ id, method, params, sessionId })) });
  const listen = (m, f) => { if (!on.has(m)) on.set(m, []); on.get(m).push(f); return () => on.set(m, on.get(m).filter(x => x !== f)) };
  ws.onclose = () => { for (const w of wait.values()) w[1](new Error('browser closed')); wait.clear() };
  const close = async () => { try { await Promise.race([send('Browser.close'), sleep(3000)]) } catch { } await sleep(600); try { p.kill() } catch { } try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch { } };
  return { send, listen, close };
}

export async function page(br, url) {
  const { targetInfos } = await br.send('Target.getTargets'); const t = targetInfos.find(x => x.type === 'page');
  const { sessionId: s } = await br.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  const c = (m, p) => br.send(m, p, s);
  await c('Page.enable'); await c('Runtime.enable'); await c('Performance.enable');
  const errors = []; br.listen('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  await c('Page.navigate', { url }); await c('Page.bringToFront');
  const ev = async (x) => { const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };
  const E = x => ev(`__eoe(${JSON.stringify(x)})`);
  for (let i = 0; i < 300; i++) { await sleep(100); try { if (await ev(`!!window.__eoe&&__eoe('!!M&&nations.length>0')`)) break } catch { } }
  return { c, ev, E, errors };
}

// Starts a campaign exactly like the Start button, with a fixed seed, then runs it forward and leaves it paused.
export async function campaign(pg, o) {
  await pg.ev(`__eoe(${JSON.stringify(`(async()=>{__seed(1);await useMap(${JSON.stringify(o.map)});__seed(${o.seed});applyDefaults__()})()`.replace('applyDefaults__()', `scenarioToday();rebuildOwnership();player=(nations.find(n=>n.alive&&n.name.includes(${JSON.stringify(o.nation)}))||nations.filter(n=>n.alive).sort((a,b)=>nationStats(b.id).prov-nationStats(a.id).prov)[0]).id;$('sFog').checked=${!!o.fog};$('sStartBtn').onclick();$('hintbox').hidden=true;hintI=-1`))})`);
  await sleep(150); await pg.E(`running=false;syncSpeed()`);
  const days = Math.round(o.years * 365);
  for (let d = 0; d < days; d += 60) await pg.E(`(()=>{for(let i=0;i<${Math.min(60, days - d)};i++){if(G.over)break;dayTick();let k=0;while(!$('modal').hidden&&k++<20){const b=document.querySelector('#modalBody .acts button');if(!b)break;b.click()}}})()`);
  await pg.E(`running=false;syncSpeed();dirtyOwn=true;home(true)`); await sleep(800);
  return pg.E(`({day:G.day,nations:nations.filter(n=>n.alive).length,wars:G.wars.length,divs:G.divs.filter(d=>!d.dead).length,fleets:G.fleets.filter(f=>!f.dead).length,orgs:(G.orgs||[]).length,subs:nations.filter(n=>n.alive&&n.overlord>=0).length,player:nations[player].name,over:G.over})`);
}

const HOOKS = `(()=>{if(window.__hk)return;window.__hk=1;window.__S={day:[],mon:[],draw:[],ov:[],own:[],ui:[]};window.__D=[];
 const w=(n,k)=>'{const o='+n+';'+n+'=function(...a){const t=performance.now();try{return o.apply(this,a)}finally{__S.'+k+'.push(performance.now()-t)}}}';
 // builds with resumable turns: 'day' then counts the slices of work done per frame instead of whole days
 __eoe((__eoe("typeof stepTurn")==='function'?w('stepTurn','day'):w('dayTick','day')+w('monthTick','mon'))+w('draw','draw')+w('drawOverlay','ov')+w('rebuildOwnership','own')+w('uiTick','ui'));
 // date cadence: when each day is completed, and whether it began a new month
 if(__eoe("typeof stepTurn")==='function')__eoe("{const o=stepTurn;stepTurn=function(u){const r=o(u);if(r&&G)__D.push([performance.now(),G.day,dOf(G.day-1).getUTCMonth()!==dOf(G.day).getUTCMonth()?1:0]);return r}}");
 window.__LT=[];new PerformanceObserver(l=>{for(const e of l.getEntries())__LT.push(e.duration)}).observe({entryTypes:['longtask']});
 window.__ID=[];for(const t of ['pointermove','pointerdown','wheel'])document.addEventListener(t,e=>{if(e.isTrusted)__ID.push(performance.now()-e.timeStamp)},true);
 window.__R=[];let l=0;requestAnimationFrame(function f(t){requestAnimationFrame(f);if(l)__R.push(t-l);l=t});
 let seen=0; // answers questions after a second, about as fast as a person could; a click completes any turn still being worked out
 setInterval(()=>{if(!window.__auto)return;if(document.getElementById('modal').hidden)seen=0;else if(!seen)seen=performance.now();else if(performance.now()-seen>1000){seen=0;const b=document.querySelector('#modalBody .acts button');if(b)b.click()}if(window.__auto>1)__eoe("if(!running&&!G.over){running=true;syncSpeed()}")},60);
})()`;
const q = (a, p) => { if (!a.length) return null; a = [...a].sort((x, y) => x - y); return +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) };
const stat = a => ({ n: a.length, mean: a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : null, p50: q(a, .5), p95: q(a, .95), p99: q(a, .99), max: q(a, 1) });

// GPU engine use and shared GPU memory from Windows, for the browser's own processes only.
function winProbe() {
  if (process.platform !== 'win32') return { get: () => ({}), stop() { } };
  const ps = spawn('powershell', ['-NoProfile', '-Command', `while($true){$c=(Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage','\\GPU Process Memory(*)\\Shared Usage','\\Memory\\Available MBytes','\\Memory\\Pages Input/sec' -ErrorAction SilentlyContinue).CounterSamples|?{$_.CookedValue -gt 0}|%{$_.InstanceName+'|'+$_.Path.Split('\\')[-1]+'|'+[int]$_.CookedValue};Write-Output ($c -join ';')}`], { stdio: ['ignore', 'pipe', 'ignore'] });
  const rows = []; let buf = ''; ps.stdout.on('data', d => { buf += d; const l = buf.split(/\r?\n/); buf = l.pop(); rows.push(...l.filter(Boolean).map(x => [Date.now(), x])) });
  return {
    get(t0, pids) {
      const r = rows.filter(x => x[0] >= t0 + 900).map(([, l]) => { const o = { gpu: 0, sys: 0, mem: 0 }; for (const s of l.split(';')) { const [i, n, v] = s.split('|'); const pid = +(/pid_(\d+)/.exec(i || '') || [])[1]; if (/utilization/.test(n)) { o.sys += +v; if (pids.has(pid)) o.gpu += +v } else if (/shared/.test(n)) { if (pids.has(pid)) o.mem += +v / 1048576 } else if (/available/.test(n)) o.avail = +v; else if (/pages/.test(n)) o.pages = +v } return o });
      const m = k => { const a = r.map(x => x[k] || 0); return a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null };
      return { gpu3dPct: m('gpu'), gpuSystemPct: m('sys'), gpuSharedMB: m('mem'), winAvailMB: m('avail'), pagesInPerSec: m('pages') };
    }, stop() { try { ps.kill() } catch { } }
  };
}
async function procs(br) { const { processInfo } = await br.send('SystemInfo.getProcessInfo'); return processInfo }
function memOf(pids) { try { const t = execFileSync('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${[...pids].join(',')} -ErrorAction SilentlyContinue|%{"$($_.Id) $([int]($_.WorkingSet64/1MB)) $([int]($_.PrivateMemorySize64/1MB))"}`], { encoding: 'utf8' }); return new Map(t.trim().split(/\r?\n/).map(l => { const [p, w, v] = l.split(' ').map(Number); return [p, { ws: w, priv: v }] })) } catch { return new Map() } }

// Scenario name = mode[speed]: paused, speed1, speed4, speed8, pan (paused), pan8, zoom8 ... optional suffix :mapmode
const SPI = { '0.125': 1, '0.25': 2, '0.5': 3, '1': 4, '2': 5, '4': 6, '8': 7 };
async function scenario(br, pg, probe, name, o) {
  const [core, mode = 'political'] = name.split(':'), m = /^([a-z]+)([\d.]*)$/.exec(core), act = m[1], sp = SPI[m[2]] || 0;
  await pg.E(`document.querySelector('[data-mode="${mode}"]')?document.querySelector('[data-mode="${mode}"]').click():(mode=${JSON.stringify(mode)},dirty=true);home(true)`);
  if (act !== 'paused' && act !== 'speed') await pg.E(`(()=>{const c=nations[player].cap,s=fitS*3.3;cam.s=tgt.s=s;cam.x=tgt.x=VW/2-M.prov.lx[c]*s;cam.y=tgt.y=VH/2-M.prov.ly[c]*s;dirty=true})()`);
  await pg.c('HeapProfiler.collectGarbage'); await sleep(700);
  await pg.ev(`window.__auto=${sp > 0 ? 2 : 1};__eoe('running=${sp > 0};speedI=${sp || 4};syncSpeed()')`); await sleep(sp ? 800 : 200);
  const day0 = await pg.E('G.day'), p0 = await procs(br), t0 = Date.now(), heap = [];
  const gc = { minor: 0, major: 0, ms: 0, max: 0, alloc: 0 }; let last = null;
  const off = br.listen('Tracing.dataCollected', p => { for (const e of p.value) if ((e.name === 'MinorGC' || e.name === 'MajorGC') && e.ph === 'X') { gc[e.name === 'MinorGC' ? 'minor' : 'major']++; const d = (e.dur || 0) / 1000; gc.ms += d; gc.max = Math.max(gc.max, d); const b = e.args.usedHeapSizeBefore, a = e.args.usedHeapSizeAfter; if (last != null && b > last) gc.alloc += b - last; last = a } });
  await br.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['v8', 'devtools.timeline'].slice(0, 2), excludedCategories: ['disabled-by-default-*'] } });
  await pg.ev(`__R.length=__LT.length=__ID.length=__D.length=0;(window.__FT||[]).length=0;(window.__F||[]).length=0;for(const k in __S)__S[k].length=0`);
  if (o.cpuprof) { await pg.c('Profiler.enable'); await pg.c('Profiler.setSamplingInterval', { interval: 200 }); await pg.c('Profiler.start') }
  const W = await pg.ev('innerWidth'), H = await pg.ev('innerHeight'), cx = W * .4, cy = H * .5;
  const end = Date.now() + o.secs * 1000; let i = 0, low = 0; const mouse = (type, x, y, extra) => pg.c('Input.dispatchMouseEvent', { type, x, y, ...extra });
  if (act === 'pan') await mouse('mousePressed', cx, cy, { button: 'left', buttons: 1, clickCount: 1 });
  while (Date.now() < end) {
    low = os.freemem() / 1048576 < MIN_FREE_MB ? low || Date.now() : 0;
    if (low && Date.now() - low > 1000) { await pg.E('running=false').catch(() => { }); throw new Error('stopped: only ' + Math.round(os.freemem() / 1048576) + ' MB of memory free') }
    i++;
    if (act === 'pan') { await mouse('mouseMoved', cx + Math.sin(i / 22) * W * .22, cy + Math.sin(i / 31) * H * .2, { button: 'left', buttons: 1 }); await sleep(12) }
    else if (act === 'zoom') { await mouse('mouseWheel', cx, cy, { deltaX: 0, deltaY: Math.floor(i / 14) % 2 ? 60 : -60 }); await sleep(45) }
    else await sleep(250);
    if (i % 40 === 0) heap.push((await pg.c('Runtime.getHeapUsage')).usedSize / 1048576);
  }
  if (act === 'pan') await mouse('mouseReleased', cx, cy, { button: 'left', buttons: 0, clickCount: 1 });
  const el = (Date.now() - t0) / 1000, day1 = await pg.E('G.day');
  if (o.cpuprof) { const { profile } = await pg.c('Profiler.stop'); fs.writeFileSync(o.cpuprof.replace(/(\.cpuprofile)?$/, '-' + name.replace(/\W/g, '_') + '.cpuprofile'), JSON.stringify(profile)) }
  const R = await pg.ev(`({D:__D.slice(),FT:(window.__FT||[]).slice(),R:__R.slice(),F:(window.__F||[]).slice(),LT:__LT.slice(),ID:__ID.slice(),S:__S,dpr:devicePixelRatio,w:innerWidth,h:innerHeight})`);
  const p1 = await procs(br), pids = new Set(p1.map(p => p.id)); const win = probe.get(t0, pids);
  const done = new Promise(r => { const u = br.listen('Tracing.tracingComplete', () => { u(); r() }) }); await br.send('Tracing.end'); await done; off();
  await pg.ev(`window.__auto=0;__eoe('running=false;syncSpeed()')`);
  const cpu = {}; for (const p of p1) { const b = p0.find(x => x.id === p.id); cpu[p.type] = +((cpu[p.type] || 0) + (p.cpuTime - (b ? b.cpuTime : 0)) / el * 100).toFixed(0) }
  const mem = memOf(pids), bt = {}; for (const p of p1) { const x = mem.get(p.id); if (x) bt[p.type] = (bt[p.type] || 0) + x.priv }
  return { name, secs: +el.toFixed(1), view: `${R.w}x${R.h}@${R.dpr}`, fps: +(R.R.length / el).toFixed(1), interval: stat(R.R), over33: +(100 * R.R.filter(x => x > 34).length / Math.max(1, R.R.length)).toFixed(1), frameJs: stat(R.F), long: { n: R.LT.length, totalMs: Math.round(R.LT.reduce((a, b) => a + b, 0)), max: q(R.LT, 1) }, inputDelay: stat(R.ID),
    daysPerSec: +((day1 - day0) / el).toFixed(1), cadence: cadence(R.D, R.FT), day: stat(R.S.day), month: stat(R.S.mon), draw: stat(R.S.draw), overlay: stat(R.S.ov), rebuild: stat(R.S.own), cpuPct: cpu, privMB: bt, privTotalMB: Object.values(bt).reduce((a, b) => a + b, 0), win,
    heapMB: heap.length ? +(heap.reduce((a, b) => a + b, 0) / heap.length).toFixed(1) : null, gc: { minorPerSec: +(gc.minor / el).toFixed(1), major: gc.major, pctTime: +(gc.ms / el / 10).toFixed(1), maxMs: +gc.max.toFixed(1), allocMBps: +(gc.alloc / 1048576 / el).toFixed(1) } };
}
// gaps between completed days; a stall is a gap of over 150 ms, attributed to the turn that ended it (month or day) and to what the frames in it spent
function cadence(D, FT) {
  if (!D || D.length < 2) return null; const g = []; for (let i = 1; i < D.length; i++) g.push(D[i][0] - D[i - 1][0]);
  // gaps in which a question was on screen are the game waiting for the player, not a stall; they are counted apart
  const st = []; let modal = 0; for (let i = 1; i < D.length; i++) { const gap = D[i][0] - D[i - 1][0]; if (gap <= 150) continue; const fs = FT.filter(f => f[0] >= D[i - 1][0] && f[0] <= D[i][0]); if (fs.some(f => f[2])) { modal++; continue } st.push({ gap: Math.round(gap), month: !!D[i][2], frames: fs.length, simFrames: fs.filter(f => f[3]).length, js: Math.round(fs.reduce((s, f) => s + f[1], 0)), maxFrame: Math.round(Math.max(0, ...fs.map(f => f[1]))), span: Math.round(fs.length ? fs[fs.length - 1][0] - fs[0][0] : 0) }) }
  let burst = 0, run = 0; for (let i = 1; i < D.length; i++) { run = D[i][0] - D[i - 1][0] < 1 ? run + 1 : 0; burst = Math.max(burst, run + 1) }
  const gm = []; for (let i = 1; i < D.length; i++) { const gap = D[i][0] - D[i - 1][0]; const fs = FT.filter(f => f[0] >= D[i - 1][0] && f[0] <= D[i][0]); if (!fs.some(f => f[2])) gm.push(gap) }
  return { gap: stat(gm), modalWaits: modal, stalls: st.length, monthStalls: st.filter(x => x.month).length, maxBurst: burst, sample: st.slice(0, 8) };
}
export const line = r => `${r.name.padEnd(18)} fps ${String(r.fps).padStart(5)} | interval p50 ${r.interval.p50} p95 ${r.interval.p95} p99 ${r.interval.p99} max ${r.interval.max} | js p95 ${r.frameJs.p95} max ${r.frameJs.max} | draws ${r.draw.n}x${r.draw.mean} ov ${r.overlay.n}x${r.overlay.mean} | days/s ${r.daysPerSec} day ${r.day.mean} mon ${r.month.mean}/${r.month.max} | long ${r.long.n} max ${r.long.max} | input p95 ${r.inputDelay.p95} | cpu ${JSON.stringify(r.cpuPct)} gpu3D ${r.win.gpu3dPct}% sys ${r.win.gpuSystemPct}% gmem ${r.win.gpuSharedMB} | priv ${r.privTotalMB} heap ${r.heapMB} avail ${r.win.winAvailMB} pgin ${r.win.pagesInPerSec} | gc ${r.gc.minorPerSec}/s ${r.gc.pctTime}% max ${r.gc.maxMs} alloc ${r.gc.allocMBps}MB/s${r.cadence?` | date gap p50 ${r.cadence.gap.p50} p95 ${r.cadence.gap.p95} max ${r.cadence.gap.max} stalls ${r.cadence.stalls} (month ${r.cadence.monthStalls}) burst ${r.cadence.maxBurst}`:''}`;

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const o = args(process.argv), { srv, port } = await serve(o.builds), out = [], probe = winProbe();
  for (const [name] of o.builds) {
    console.log(`\n### ${name} — ${o.map}, seed ${o.seed}, ${o.years}y, fog ${o.fog}, CPU throttle ${o.throttle}x`);
    const br = await chrome({ size: o.size, headless: !o.head });
    try {
      const gi = (await br.send('SystemInfo.getInfo')).gpu; console.log(`canvas ${gi.featureStatus['2d_canvas']}, raster ${gi.featureStatus.rasterization}, ${gi.auxAttributes?.glRenderer}`);
      const pg = await page(br, `http://127.0.0.1:${port}/${name}/`); const state = await campaign(pg, o); console.log(JSON.stringify(state));
      await pg.ev(HOOKS); if (o.throttle > 1) await pg.c('Emulation.setCPUThrottlingRate', { rate: o.throttle });
      for (const s of o.scen.split(',')) { const r = await scenario(br, pg, probe, s, o); out.push({ build: name, map: o.map, seed: o.seed, years: o.years, fog: o.fog, throttle: o.throttle, state, ...r }); console.log(line(r)) }
      if (pg.errors.length) console.log('PAGE ERRORS', pg.errors.slice(0, 3));
    } catch (e) { console.log('ABORTED', e.message) } finally { await br.close(); await sleep(1500) }
  }
  probe.stop(); srv.close();
  if (o.out) fs.writeFileSync(o.out, JSON.stringify(out, null, 1));
  process.exit(0);
}
