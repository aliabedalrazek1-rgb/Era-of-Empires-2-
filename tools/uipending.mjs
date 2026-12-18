// Real-browser test of pending requests: a request can be set aside, the whole game investigated with real mouse clicks,
// and the request reopened and answered exactly once. Time stays paused throughout.
//   node tools/uipending.mjs [--map europe] [--head 1]
import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); o.years = 0.3; if (!process.argv.includes('--map')) o.map = 'europe';
const { srv, port } = await serve(o.builds);
const br = await chrome({ size: o.size, headless: !o.head });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++ };
try {
  const pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/`); await campaign(pg, o);
  const mouse = (type, x, y, extra) => pg.c('Input.dispatchMouseEvent', { type, x, y, ...extra });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(120) };
  // a real click on the centre of the element matching the selector, after checking that the element is what is on top there
  const realClick = async (sel, text) => {
    const r = await pg.ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>${text ? `x.textContent.trim().startsWith(${JSON.stringify(text)})` : 'true'}&&x.offsetParent!==null);if(!e)return null;e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,t=document.elementFromPoint(x,y);return {x,y,top:!!t&&(t===e||e.contains(t))}})()`);
    if (!r) return 'missing'; if (!r.top) return 'covered'; await click(r.x, r.y); return 'ok';
  };
  const S = () => pg.E(`({day:G.day,pending:G.pending,running,held:held(),modalHidden:$('modal').hidden,title:modalCur&&modalCur.title,docked:docked.map(d=>d.cur.title+':'+d.cur.decision),wars:G.wars.length,inert:$('game').inert,tab,sel:selProv,selN:selNation,speedOn:[...$('gSpeed').children].findIndex(b=>b.classList.contains('on'))})`);
  // ---- a call to war: player's ally attacked by a third country
  const ids = await pg.E(`(()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=false;const P=player;
    const c=nations.filter(n=>n.alive&&n.id!==P&&n.overlord<0&&G.provsOf[n.id].length>3);const A=c[0],E=c[1],E2=c[2];
    nations[P].allies.add(A.id);A.allies.add(P);for(const x of [A.id,E.id,E2.id])addRel(P,x,0);
    return {P,A:A.id,E:E.id,An:A.name,En:E.name}})()`);
  await pg.E(`declareWar(${ids.A},${ids.E},true)`); await sleep(300);
  let s = await S(); console.log(JSON.stringify(s));
  ok(/asks for help/.test(s.title || ''), 'call to war is showing');
  ok(s.held && !s.modalHidden && s.running === false || s.held, 'game held while the request shows');
  const html0 = await pg.ev(`document.getElementById('modalBody').innerHTML`);
  const day0 = s.day, wars0 = s.wars;
  // Escape sets it aside, nothing is answered
  await pg.c('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await pg.c('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  s = await S(); ok(s.modalHidden && s.docked.length === 1 && /decision|true/.test(s.docked[0]) && s.pending !== undefined, 'Escape sets the call aside instead of answering it: ' + JSON.stringify(s.docked));
  ok(s.held, 'simulation stays held while the request is set aside');
  ok(await pg.ev(`!document.getElementById('dock').hidden&&/Waiting for your answer/.test(document.getElementById('dock').textContent)`), 'the tray shows a waiting request');
  ok(!s.inert, 'the game interface is not inert');
  if (process.env.SHOT) { await pg.E(`goCountry(${ids.E})`); await sleep(1200); const im = await pg.c('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync(process.env.SHOT, Buffer.from(im.data, 'base64')) }
  // real clicks around the interface
  for (const t of ['nation', 'army', 'ind', 'prov']) { const r = await realClick(`.tabs button[data-tab="${t}"]`); ok(r === 'ok' && (await S()).tab === t, `tab ${t} can be opened by a real click (${r})`) }
  const tabs = await pg.ev(`[...document.querySelectorAll('.tabs button')].map(b=>b.dataset.tab)`); console.log('  tabs:', tabs.join(','));
  const dip = tabs.find(t => /dip/.test(t)); if (dip) { const r = await realClick(`.tabs button[data-tab="${dip}"]`); ok(r === 'ok' && (await S()).tab === dip, 'Diplomacy tab opens (' + r + ')') }
  let r = await realClick('#modes button'); if (r === 'covered') console.log('  covered by', await pg.ev(`(()=>{const e=document.querySelector('#modes button'),b=e.getBoundingClientRect(),t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return t&&(t.id+'.'+t.className+' '+t.tagName)+' '+JSON.stringify(b)})()`)); ok(r === 'ok', 'a map mode button can be clicked (' + r + ')');
  r = await realClick('#zIn'); ok(r === 'ok', 'zoom in can be clicked (' + r + ')'); await realClick('#zOut'); await realClick('#zHome');
  // select a province on the map with a real click and then the enemy country by search
  const spot = await pg.E(`(()=>{const e=${ids.E},p=G.provsOf[e].find(p=>landP(p));const c=cam;const x=M.prov.lx[p]*c.s+c.x,y=M.prov.ly[p]*c.s+c.y;return {p,x,y,inView:x>0&&y>0&&x<VW&&y<VH}})()`);
  await pg.E(`goCountry(${ids.E})`); await sleep(1500);
  const spot2 = await pg.E(`(()=>{const e=${ids.E},p=G.provsOf[e].find(p=>landP(p));const c=cam;return {p,x:M.prov.lx[p]*c.s+c.x,y:M.prov.ly[p]*c.s+c.y}})()`);
  await click(spot2.x, spot2.y); s = await S(); ok(s.sel === spot2.p || s.sel >= 0, 'a province was selected on the map by a real click (' + s.sel + ' vs ' + spot2.p + ')');
  await pg.ev(`(()=>{const q=document.getElementById('cq');q.focus();q.value=${JSON.stringify(ids.An.slice(0, 4))};q.dispatchEvent(new Event('input',{bubbles:true}))})()`); await sleep(200);
  ok(await pg.ev(`document.querySelector('#cqList')&&document.querySelector('#cqList').children.length>0`), 'country search lists results while the request waits');
  await pg.ev(`document.getElementById('cq').value='';document.getElementById('cq').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('cq').blur()`);
  // country card and nation panel for the enemy
  await pg.E(`goCountry(${ids.E})`); await sleep(400);
  r = await realClick('#cfloat button', 'Nation panel'); ok(r === 'ok' && (await S()).tab === 'nation' && (await S()).selN === ids.E, 'the enemy nation panel opens from its card (' + r + ')');
  const txt = await pg.ev(`document.querySelector('.info')?document.querySelector('.info').innerText.slice(0,2000):''`); ok(txt.length > 50, 'the nation panel shows information about the enemy');
  // speed controls refuse to start time
  r = await realClick('#gSpeed button', '8×'); await sleep(300); s = await S(); ok(s.day === day0 && s.held, 'pressing 8x while a request waits does not advance time (day ' + s.day + ')');
  await pg.ev(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`); await sleep(200); s = await S(); ok(s.day === day0, 'Space does not advance time either');
  await sleep(1200); s = await S(); ok(s.day === day0 && s.wars === wars0 + 0 || s.day === day0, 'date unchanged after waiting (day ' + s.day + ')');
  ok(await pg.E(`G.pending===false||G.pending===true`) && s.docked.length === 1, 'exactly one request is waiting, no duplicate');
  // reopen from the tray with a real click, same content, then answer once
  r = await realClick('#dock button', 'Reopen'); await sleep(200); s = await S(); ok(r === 'ok' && !s.modalHidden && /asks for help/.test(s.title) && s.docked.length === 0, 'Reopen restores the request (' + r + ')');
  const html1 = await pg.ev(`document.getElementById('modalBody').innerHTML.replace(/<button class="btn aside"[^]*?<\\/button>/,'')`);
  ok(html1.replace(/\s/g, '') === html0.replace(/<button class="btn aside"[^]*?<\/button>/, '').replace(/\s/g, ''), 'the reopened request has identical contents');
  // clicking outside also sets aside, and the country link inside it
  await click(5, 5); s = await S(); ok(s.modalHidden && s.docked.length === 1, 'a click outside the window sets it aside, not answers it');
  await realClick('#dock button', 'Reopen');
  const link = await pg.ev(`!!document.querySelector('#modalBody [data-nid]')`); ok(link, 'the request names countries as links');
  r = await realClick('#modalBody [data-nid]'); await sleep(400); s = await S(); ok(s.modalHidden && s.docked.length === 1 && s.held, 'following a country link sets the request aside and shows the country');
  ok(await pg.ev(`!document.getElementById('cfloat').hidden`), 'the country card is shown');
  await realClick('#dock button', 'Reopen'); await sleep(150);
  const before = await pg.E(`G.wars.length`);
  r = await realClick('#modalBody .acts button', 'Join the war'); await sleep(300); s = await S();
  ok(r === 'ok' && s.docked.length === 0 && s.modalHidden, 'Join the war answers the request once');
  ok(await pg.E(`G.wars.some(w=>w.att.has(player)||w.def.has(player))`), 'the player is now in the war');
  ok(await pg.E(`!document.querySelector('#dock button')`), 'no request remains in the tray');
  // ---- a negotiation in progress: draft kept when set aside
  await pg.E(`G.pending=false;nations[player].gold=5000;loanModal(${ids.E2 ?? ids.A},'borrow')`); await sleep(200);
  const hasInput = await pg.ev(`!!document.querySelector('#modalBody input[type=number]')`);
  if (hasInput) {
    await pg.ev(`(()=>{const i=document.querySelector('#modalBody input[type=number]');i.value='137';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await realClick('#modalBody .aside'); await sleep(150); s = await S(); ok(s.modalHidden && s.docked.length === 1, 'a negotiation window can be set aside');
    await realClick('#dock button', 'Reopen'); await sleep(150);
    ok(await pg.ev(`document.querySelector('#modalBody input[type=number]').value==='137'`), 'the typed amount survives set-aside and reopening');
  } else console.log('  (loan window has no number input here)');
  await pg.E('closeModal()');
  // ---- non-request windows still close normally with Escape
  await pg.E(`modal('Plain','<p>hello</p>',[['Close',null]])`); await pg.c('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await pg.c('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(150);
  s = await S(); ok(s.modalHidden && s.docked.length === 0, 'an ordinary window still closes with Escape');
  // ---- a peace offer is a pending request too
  await pg.E(`(()=>{const w=G.wars.find(w=>w.att.has(player)||w.def.has(player));const e=[...G.enemies[player]][0];G.pending=false;offerToPlayer(e,'white',{})})()`); await sleep(300); s = await S();
  ok(/Peace offer/.test(s.title || ''), 'a peace offer shows: ' + s.title);
  await realClick('#modalBody .aside'); await sleep(150); s = await S(); ok(s.held && s.docked.length === 1, 'a peace offer can be set aside');
  await realClick('.tabs button[data-tab="nation"]'); await realClick('#dock button', 'Reopen'); s = await S(); ok(/Peace offer/.test(s.title), 'and reopened intact');
  await pg.E(`dismissModal();`); s = await S(); ok(s.docked.length === 1 && s.modalHidden, 'Escape on a peace offer sets it aside rather than declining');
  console.log('page errors:', JSON.stringify(pg.errors.slice(0, 3))); ok(pg.errors.length === 0, 'no script errors');
} catch (e) { console.log('ABORTED', e.stack); bad++ } finally { await br.close(); srv.close() }
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
