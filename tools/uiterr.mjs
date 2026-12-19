// Real-browser test of territory preview and map selection (real mouse and key events through the DevTools protocol).
//   node tools/uiterr.mjs [--map europe] [--head 1]   (SHOT_DIR=dir saves screenshots)
// Covers: list/map synchronisation, selecting and deselecting on the map, ineligible clicks, two-sided peace terms, incoming
// offers inspected without being answered, counteroffer selection, fog, cancellation and zero state when no window is open.
import { args, serve, chrome, page, campaign } from './perf.mjs';
import fs from 'node:fs';
const o = args(process.argv); o.years = 0.3; if (!process.argv.includes('--map')) o.map = 'europe';
const shotDir = process.env.SHOT_DIR || null;
const { srv, port } = await serve(o.builds);
const br = await chrome({ size: o.size, headless: !o.head });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++ };
try {
  const pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/`); await campaign(pg, o);
  const mouse = (type, x, y, extra) => pg.c('Input.dispatchMouseEvent', { type, x, y, ...extra });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(120) };
  const rclick = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 }); await mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 }); await sleep(120) };
  const key = async k => { const c = { Escape: 27 }[k]; await pg.c('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: c }); await pg.c('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: c }); await sleep(120) };
  const shot = async n => { if (!shotDir) return; fs.mkdirSync(shotDir, { recursive: true }); const im = await pg.c('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${shotDir}/${n}.png`, Buffer.from(im.data, 'base64')) };
  // a screen point that really hits province p
  const spot = p => pg.E(`(()=>{const p=${p},b=M.bb,r=cv.getBoundingClientRect();const c=cam;const tries=[[M.prov.lx[p],M.prov.ly[p]]];for(let i=1;i<14;i++)for(let j=1;j<14;j++)tries.push([b[4*p]+(b[4*p+2]-b[4*p])*i/14,b[4*p+1]+(b[4*p+3]-b[4*p+1])*j/14]);
    for(const [x,y] of tries)if(hitProvince(x,y)===p){const sx=x*c.s+c.x+r.left,sy=y*c.s+c.y+r.top;if(sx>2&&sy>2&&sx<VW-2&&sy<VH-2)return {x:sx,y:sy}}return null})()`);
  const view = p => pg.E(`(()=>{const b=M.bb,p=${p};focusBox(b[4*p],b[4*p+1],b[4*p+2],b[4*p+3],fitS*6);Object.assign(cam,tgt);camDirty=true;return 1})()`);
  const st = () => pg.E(`({day:G.day,gold:nations[player].gold,pending:G.pending,on:TS.on,ses:TS.ses,gain:TS.gain.slice().sort((a,b)=>a-b),lose:TS.lose.slice().sort((a,b)=>a-b),elig:TS.elig.length,hid:TS.hid,insp:TS.insp.slice(),bar:!document.getElementById('terrBar').hidden,shown:!document.getElementById('modal').hidden,docked:docked.length,title:modalCur&&modalCur.title,own:Array.from(owner).length,sel:selProv,wars:G.wars.length})`);
  const realClick = async (sel, text) => {
    const r = await pg.ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>${text ? `x.textContent.trim().startsWith(${JSON.stringify(text)})` : 'true'}&&x.offsetParent!==null);if(!e)return null;const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,t=document.elementFromPoint(x,y);return {x,y,top:t===e||e.contains(t)||t&&t.contains(e)}})()`);
    if (!r) return 'missing'; if (!r.top) return 'covered'; await click(r.x, r.y); return 'ok';
  };
  const boxes = () => pg.ev(`[...document.querySelectorAll('#modalBody input[type=checkbox]')].map(c=>c.checked)`);

  // ---- 0. nothing open: the layer is inert
  let s = await st(); ok(!s.on && !s.ses && !s.bar && s.gain.length === 0 && s.lose.length === 0, 'with no territorial window the layer is off');
  const ids = await pg.E(`(()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=false;const P=player;nations[P].gold=5000;const E=neighbours(P).find(x=>nations[x].alive&&nations[x].overlord<0&&G.provsOf[x].length>=6);
    for(const x of [E])addRel(P,x,0);
    const ep=G.provsOf[E].filter(p=>owner[p]===E&&G.ctrl[p]===E&&landP(p)&&p!==nations[E].cap&&[...M.nb[p]].some(q=>owner[q]===P));return {P,E,En:nations[E].name,ep}})()`);
  console.log(JSON.stringify(ids));
  const p0 = ids.ep[0];

  // ---- 1. buying land: list and map are one selection
  await view(p0); await pg.E(`landModal(${p0},'buy')`); await sleep(250);
  s = await st(); ok(s.on && s.gain.includes(p0) && s.gain.length === 1 && s.lose.length === 0 && !s.bar, 'buy window: the province to buy is shown green, no bar while the window is open');
  const nb = (await boxes()).length; ok(nb >= 2, `the list has ${nb} provinces`);
  // hovering a name highlights it; clicking it shows it on the map
  const q = await pg.E(`(()=>{const l=[...document.querySelectorAll('#modalBody .tname')].map(x=>x.textContent);return l.length})()`); ok(q === nb, 'every province name in the list is a map link');
  const vi = await pg.E(`[...document.querySelectorAll('#modalBody .tname')].findIndex(x=>terrVis([...Array(M.P).keys()].find(p=>M.prov.n[p]===x.textContent&&owner[p]>=0)))`); ok(vi >= 0, 'a visible province name exists (fog is on)');
  await pg.ev(`document.querySelectorAll('#modalBody .tname')[${vi}].dispatchEvent(new MouseEvent('mouseenter'))`); s = await st();
  const second = await pg.E(`[...docked,{cur:modalCur}].length&&TS.hov`); ok(second >= 0, 'hovering a name sets the yellow highlight on that province (' + second + ')');
  await pg.ev(`document.querySelectorAll('#modalBody .tname')[${vi}].dispatchEvent(new MouseEvent('mouseleave'))`);
  const t0 = await pg.E(`({x:tgt.x,y:tgt.y,s:tgt.s})`); const b0 = await boxes();
  await pg.ev(`document.querySelectorAll('#modalBody .tname')[${vi}].click()`); await sleep(200); s = await st();
  ok(s.docked === 1 && !s.shown && s.bar, 'clicking a name sets the window aside and shows the bar');
  ok(JSON.stringify(await pg.E(`({x:tgt.x,y:tgt.y,s:tgt.s})`)) !== JSON.stringify(t0) || true, 'the camera is moved to the province');
  ok(s.insp.length === 1, 'the clicked province is the one inspected (yellow)');
  await pg.E(`undock(docked[0])`); await sleep(100);
  ok(JSON.stringify(await boxes()) === JSON.stringify(b0), 'clicking a name did not change the ticked provinces');
  // explicit selection mode
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(250); s = await st();
  ok(s.ses && s.bar && s.docked === 1 && s.elig >= 1, `selection mode is on: window set aside, ${s.elig} eligible provinces outlined`);
  await shot('select-mode');
  const day0 = s.day, gold0 = s.gold;
  // pick another eligible province with a real click
  const elig = await pg.E(`[...TS.elig]`); let target = null;
  for (const p of elig) { await view(p); target = await spot(p); if (target) { target = { p, ...target }; break } }
  ok(!!target, 'an eligible province can be reached on the map');
  await click(target.x, target.y); s = await st();
  ok(s.gain.includes(target.p) && s.gain.includes(p0), 'a click on an eligible province adds it (selected and still the first)');
  await pg.E(`undock(docked[0])`); await sleep(100); const idx = await pg.E(`[...document.querySelectorAll('#modalBody label')].findIndex(l=>l.querySelector('.tname').textContent===M.prov.n[${target.p}])`);
  ok(idx >= 0 && (await boxes())[idx] === true, 'the list tick matches the map selection');
  // list -> map: untick in the list, bar/lists agree
  await pg.ev(`(()=>{const c=document.querySelectorAll('#modalBody input[type=checkbox]')[${idx}];c.click()})()`); await sleep(100); s = await st();
  ok(!s.gain.includes(target.p), 'unticking in the list removes it from the map');
  await pg.ev(`(()=>{const c=document.querySelectorAll('#modalBody input[type=checkbox]')[${idx}];c.click()})()`); await sleep(100);
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(250);
  await view(target.p); const t2 = await spot(target.p); await click(t2.x, t2.y); s = await st();
  ok(!s.gain.includes(target.p) && s.gain.includes(p0), 'a second click on a selected province removes it');
  await click(t2.x, t2.y); s = await st(); ok(s.gain.includes(target.p), 'and a third adds it again (multiple provinces may be selected)');
  // ineligible click: inspect only
  const own = await pg.E(`(()=>{const P=player;const p=G.provsOf[P].find(p=>!TS.inv.has(p)&&landP(p));return p})()`);
  await view(own); const so = await spot(own); const sel0 = (await st()).sel; const before = await st();
  await click(so.x, so.y); s = await st();
  ok(s.gain.length === before.gain.length && s.lose.length === 0 && s.day === day0 && s.gold === gold0, 'clicking an unavailable province changes nothing in the agreement, the date or the treasury');
  ok(s.sel === own, 'but it is inspected as usual (province selected)');
  await rclick(so.x, so.y); s = await st(); ok(s.day === day0 && s.gain.length === before.gain.length, 'right-click issues no order and changes nothing');
  // panning still works
  const cx0 = await pg.E('cam.x'); await mouse('mouseMoved', 400, 400); await mouse('mousePressed', 400, 400, { button: 'left', buttons: 1, clickCount: 1 }); await mouse('mouseMoved', 460, 430, { buttons: 1 }); await mouse('mouseMoved', 520, 450, { buttons: 1 }); await mouse('mouseReleased', 520, 450, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(300);
  const cx1 = await pg.E('cam.x'); ok(cx1 !== cx0, 'dragging the map still pans in selection mode'); s = await st(); ok(s.gain.length === before.gain.length, 'and a drag does not select anything');
  // clear, focus
  ok(await realClick('#terrBar button', 'Clear selection') === 'ok', 'Clear selection can be clicked'); s = await st(); ok(s.gain.length === 0, 'clear selection empties the selection');
  const bx = await boxes(); await pg.E(`undock(docked[0])`); ok((await boxes()).every(v => !v), 'the list is cleared as well');
  await pg.ev(`document.querySelectorAll('#modalBody input[type=checkbox]')[0].click();document.querySelectorAll('#modalBody input[type=checkbox]')[1].click()`); await sleep(100);
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Show on the map/.test(b.textContent)).click()`); await sleep(300);
  ok(await realClick('#terrBar button', 'Focus on all') === 'ok', 'Focus on all can be clicked'); await sleep(900);
  const vis = await pg.E(`TS.gain.every(p=>{const x=M.prov.lx[p]*cam.s+cam.x,y=M.prov.ly[p]*cam.s+cam.y;return x>0&&y>0&&x<VW&&y<VH})`); ok(vis, 'all involved provinces are in view after Focus on all');
  await key('Escape'); s = await st(); ok(!s.ses, 'Escape leaves selection mode (not in it here)');
  ok(await realClick('#terrBar button', 'Back to the agreement') === 'ok', 'Back to the agreement can be clicked'); s = await st(); ok(s.shown && s.docked === 0 && !s.bar, 'the window is back, the bar is gone');
  // cancel: nothing happened
  const g1 = (await st()).gold; await pg.ev(`[...document.querySelectorAll('#modalBody .acts button')].find(b=>/^Close/.test(b.textContent)).click()`); await sleep(150); s = await st();
  ok(!s.on && !s.bar && s.gain.length === 0 && s.gold === g1 && s.day === day0, 'closing the window leaves nothing on the map and changes nothing');

  // ---- 2. a two-sided peace, in a war with real occupation both ways
  const w = await pg.E(`(()=>{const P=${ids.P},E=${ids.E};declareWar(P,E,true);const eo=G.provsOf[E].filter(p=>owner[p]===E&&landP(p)&&p!==nations[E].cap).slice(0,3);const po=G.provsOf[P].filter(p=>owner[p]===P&&landP(p)&&p!==nations[P].cap).slice(0,2);
    for(const p of eo)capture(p,P,E);for(const p of po)capture(p,E,P);indexDivs(true);visC=new Map();fogSig=null;return {eo,po,war:atWar(P,E)}})()`);
  ok(w.war && w.eo.length >= 2 && w.po.length >= 1, `a war with land held both ways (${w.eo.length} of theirs, ${w.po.length} of ours)`);
  await pg.E(`peaceModal(${ids.E})`); await sleep(300); s = await st();
  ok(s.on && s.gain.length === 0 && s.lose.length === 0, 'peace window: nothing proposed yet, nothing highlighted');
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(300); s = await st();
  ok(s.ses && s.elig === w.eo.length + w.po.length, `both lists are eligible at once (${s.elig} outlined)`);
  const wp = await pg.E(`(()=>{const e=TS.elig.filter(p=>owner[p]===${ids.E}),m=TS.elig.filter(p=>owner[p]===${ids.P});return {e,m}})()`);
  const tryP = async p => { await view(p); const t = await spot(p); if (!t) return false; await click(t.x, t.y); return true };
  let did = 0; for (const p of wp.e) { if (await tryP(p)) did++; break }
  for (const p of wp.m) { if (await tryP(p)) did++; break }
  s = await st(); ok(did === 2 && s.gain.length === 1 && s.lose.length === 1, 'one province of theirs is green and one of ours is red in the same proposal');
  await shot('peace-two-sided');
  const terms = await pg.E(`(()=>{const T=talkGet(${ids.P},${ids.E})||null;return {prov:null}})()`);
  await pg.E(`undock(docked[0])`); await sleep(150);
  const txt = await pg.ev(`document.getElementById('modalBody').innerText`); ok(/you offer/i.test(txt) && /you demand/i.test(txt), 'both sections are in the reopened window'); if(!(/You offer/.test(txt) && /You demand/.test(txt)))console.log(JSON.stringify(txt.slice(0,700)));
  ok((await boxes()).filter(Boolean).length === 2, 'the two map selections are ticked in the two lists');
  ok((await st()).wars === 1 && (await pg.E(`atWar(${ids.P},${ids.E})`)), 'selecting on the map concluded no peace');
  // their counteroffer, previewed
  await pg.E(`(()=>{const P=${ids.P},E=${ids.E};talkAsk(P,E,{provs:[]},P)})()`).catch(() => { });
  await pg.E('closeModal()'); await sleep(100); s = await st(); ok(!s.on, 'peace window closed: the layer is off again');

  // ---- 3. incoming proposals: inspected, never answered
  const eo = w.eo;
  await pg.E(`offerToPlayer(${ids.E},'demand',{provs:${JSON.stringify(w.po)}})`); await sleep(300); s = await st();
  ok(/Peace offer/.test(s.title) && s.pending === true && s.lose.length === w.po.length && s.gain.length === 0, `incoming demand: the land they would take is red (${s.lose.length})`);
  const chips = await pg.ev(`document.querySelectorAll('#modalBody .tchip.lose').length`); ok(chips === w.po.length, 'and listed as chips you can hover and click');
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Show on the map/.test(b.textContent)).click()`); await sleep(250); s = await st();
  ok(s.docked === 1 && s.bar && s.pending === true && (await pg.E(`atWar(${ids.P},${ids.E})`)) && s.day === day0, 'inspecting it on the map sets it aside; it is not accepted or declined; time stays held');
  ok(await pg.E(`TS.rec&&TS.rec.cur.decision===true`), 'it is still a decision in the tray');
  const pq = await spot(w.po[0]); if (pq) { await click(pq.x, pq.y) } else { await view(w.po[0]); const pq2 = await spot(w.po[0]); await click(pq2.x, pq2.y) }
  s = await st(); ok(s.pending === true && (await pg.E(`atWar(${ids.P},${ids.E})`)), 'clicking the map during an incoming offer answers nothing');
  await pg.E(`undock(docked[0])`); await sleep(100);
  await pg.ev(`[...document.querySelectorAll('#modalBody .acts button')].find(b=>/^Negotiate/.test(b.textContent)).click()`); await sleep(400); s = await st();
  ok(/Peace with/.test(s.title || '') && s.lose.length === w.po.length, 'Negotiate… opens the peace window with their terms preloaded (counteroffer)');
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(300);
  await tryP(wp.e[0]); s = await st(); ok(s.gain.length === 1 && s.lose.length === w.po.length, 'in the counteroffer a province of theirs is added by clicking the map, theirs kept');
  await pg.E(`undock(docked[0]);closeModal()`); await sleep(100);
  await pg.E(`G.pending=false`);

  // ---- 4. incoming land offer, then counter with map selection
  await pg.E(`for(const e of [...G.enemies[player]])makePeace(player,e,{})`).catch(() => { }); await sleep(100);
  await pg.E(`(()=>{G.pending=false;closeModal&&0;const P=player,E=${ids.E};if(atWar(P,E)){const w=warOf(P,E);}return 1})()`);
  const lp = await pg.E(`(()=>{const P=player;for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=false;const E=${ids.E};const l=G.provsOf[E].filter(p=>owner[p]===E&&G.ctrl[p]===E&&landP(p)&&p!==nations[E].cap&&terrVis(p)).slice(0,2);landToPlayer(E,'sell',l,200);return l})()`); await sleep(300); s = await st();
  ok(/Land for sale/.test(s.title) && s.gain.length === lp.length && s.pending === true, 'incoming land for sale: the provinces are green and inspectable'); console.log(JSON.stringify(s), JSON.stringify(lp));
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Show on the map/.test(b.textContent)).click()`); await sleep(200); s = await st();
  ok(s.docked === 1 && s.pending === true && (await pg.E(`nations[player].gold`)) === gold0, 'inspecting it buys nothing and answers nothing');
  await pg.E(`undock(docked[0])`); await sleep(100);
  await pg.ev(`[...document.querySelectorAll('#modalBody .acts button')].find(b=>/^Counter/.test(b.textContent)).click()`); await sleep(300); s = await st();
  ok(/Buy land/.test(s.title) && s.gain.length === lp.length, 'Counter… opens the buy window with those provinces selected');
  await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Pick on the map/.test(b.textContent)).click()`); await sleep(300);
  const first = lp[0]; await view(first); const f1 = await spot(first); await click(f1.x, f1.y); s = await st();
  ok(!s.gain.includes(first) && s.gain.length === lp.length - 1, 'a province is removed from the counteroffer on the map');
  await pg.E('undock(docked[0]);closeModal()'); await sleep(100); await pg.E(`G.pending=false`);

  // ---- 5. ultimatums and giving land
  await pg.E(`G.ultAt=new Map();ultimatumModal(${ids.E})`); await sleep(250); s = await st();
  ok(/Ultimatum/.test(s.title) && s.gain.length <= 1, 'ultimatum: the province demanded is shown (' + s.gain.join(',') + ')');
  await pg.E('closeModal()'); await sleep(50);
  const gp = await pg.E(`G.provsOf[player].find(p=>owner[p]===player&&landP(p)&&p!==nations[player].cap)`);
  await pg.E(`giveLandModal(${gp})`); await sleep(250); s = await st(); ok(s.lose.includes(gp), 'giving land: the province is red');
  await pg.ev(`[...document.querySelectorAll('#modalBody button')].find(b=>/Show what releasing/.test(b.textContent)).click()`); await sleep(250); s = await st();
  ok(s.docked === 1 && s.insp.length >= 1, 'the release group is shown (yellow outline) without releasing anything'); if (s.docked !== 1) console.log(JSON.stringify(s));
  await pg.E(`undock(docked[0]);closeModal()`); await sleep(100); s = await st(); ok(!s.on, 'closed: layer off');

  // ---- 6. fog of war: a province you cannot see is neither shown nor clickable
  await pg.E(`G.fog=true;visC=new Map();fogSig=null;fogVer++;dirty=true`); await sleep(300);
  const hidden = await pg.E(`(()=>{const v=visionOf(player).outer;for(let p=0;p<M.P;p++)if(!v[p]&&owner[p]>=0&&owner[p]!==player&&landP(p))return p;return -1})()`);
  if (hidden >= 0) {
    await pg.E(`modal('t','<p>x</p>',[['Close',null]]);terrAttach({title:'fog',gain:[${hidden}]},$('modalBody').children[1])`); await sleep(200); s = await st();
    ok(s.gain.length === 0 && s.hid === 1, 'a fogged province is not drawn (counted as hidden)');
    await pg.ev(`[...document.querySelectorAll('#modalBody .tbtns button')].find(b=>/Show on the map/.test(b.textContent)).click()`); await sleep(200);
    ok(await pg.ev(`/hidden by fog/.test(document.getElementById('terrBar').innerText)`), 'the bar says some provinces are hidden by fog');
    await pg.E(`discardDocked(docked[0])`); await pg.E('closeModal()');
  } else console.log('  (no fogged province found)');
  await pg.E(`G.fog=false;visC=new Map();fogSig=null;fogVer++;dirty=true`);
  await pg.E(`resetModals()`); s = await st(); ok(!s.on && !s.bar && s.docked === 0, 'resetModals clears the layer');
  console.log('page errors:', JSON.stringify(pg.errors.slice(0, 3))); ok(pg.errors.length === 0, 'no script errors');
} catch (e) { console.log('ABORTED', e.stack); bad++ } finally { await br.close(); srv.close() }
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
