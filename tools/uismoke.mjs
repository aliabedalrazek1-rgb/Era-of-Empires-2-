// Real-browser smoke test of the loan and investment windows: opens them on a running campaign, drives the buttons and
// reports what the player sees. Any script error is a failure.   node tools/uismoke.mjs [--map europe]
import { args, serve, chrome, page, campaign } from './perf.mjs';
const o = args(process.argv); o.years = 0.3; if (!process.argv.includes('--map')) o.map = 'europe';
const { srv, port } = await serve(o.builds);
const br = await chrome({ size: o.size, headless: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++ };
try {
  const pg = await page(br, `http://127.0.0.1:${port}/${o.builds[0][0]}/`); await campaign(pg, o);
  const txt = () => pg.ev(`document.getElementById('modalBody')?document.getElementById('modalBody').innerText:''`);
  const click = async (label) => pg.ev(`(()=>{const b=[...document.querySelectorAll('#modalBody button')].find(x=>x.textContent.trim().startsWith(${JSON.stringify(label)}));if(!b)return false;b.click();return true})()`);
  // two partners: a rich, full-up investor and a host short of capital, both on good terms with the player
  const ids = await pg.E(`(()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[];G.pending=false;const P=player,me=nations[P];me.gold=9000;me.exp=30;
    const c=nations.filter(n=>n.alive&&n.id!==P&&G.provsOf[n.id].length>5);const h=c[0],r=c[1];
    for(const p of G.provsOf[h.id])if(owner[p]===h.id){G.civ[p]=1;G.mil[p]=0;G.mor[p]=.8;G.ctrl[p]=h.id}
    for(const p of G.provsOf[r.id])if(owner[p]===r.id){G.civ[p]=slotsOf(p);G.mil[p]=0}
    h.gold=-200;h.inc=60;h.exp=60;r.gold=30000;r.exp=30;addRel(P,h.id,40);addRel(P,r.id,40);addRel(h.id,r.id,40);r.allies.add(P);me.allies.add(r.id);h.allies.add(P);me.allies.add(h.id);invMk=null;
    return {P,h:h.id,r:r.id,hn:h.name,rn:r.name}})()`);
  console.log(JSON.stringify(ids));
  // the player invests in the needy host
  await pg.E(`investModal(${ids.h},'invest')`); await sleep(100);
  ok(/Invest in/.test(await txt()), 'invest window opens');
  await pg.ev(`(()=>{const m=document.getElementById('modalBody');const sel=m.querySelectorAll('select');sel[1].value='20';const sh=m.querySelector('input[type=number]');sh.value='35'})()`);
  await click('Propose'); await sleep(100); let t = await txt(); console.log('  ->', t.split('\n').slice(-3).join(' | ').slice(0, 300));
  ok(/agrees|would accept at most|declines/.test(t), 'the host answers');
  const n0 = await pg.E('G.invs.length');
  if (await click('Invest')) { await sleep(100); ok((await pg.E('G.invs.length')) > n0, 'the investment is made, the construction is queued'); }
  else console.log('  (host declined at that share; nothing to accept)');
  await pg.E('closeModal()');
  // the player asks the rich partner for investment
  await pg.E(`G.pending=false;nations[${ids.P}].gold=500;investModal(${ids.r},'seek')`); await sleep(100);
  await click('Ask'); await sleep(100); t = await txt(); console.log('  ->', t.split('\n').slice(-3).join(' | ').slice(0, 300));
  ok(/would pay|declines/.test(t), 'the investor answers a request');
  await pg.E('closeModal()');
  // loans: interest-free wording, no rate field
  await pg.E(`loanModal(${ids.r},'borrow')`); await sleep(100); t = await txt();
  ok(/no interest/i.test(t) && !/% a year/.test(t), 'loan window mentions no interest and has no rate');
  ok(await pg.ev(`document.querySelectorAll('#modalBody input[type=number]').length===1`), 'loan window has only the sum');
  await click('Ask'); await sleep(100); t = await txt(); console.log('  ->', t.split('\n').slice(-2).join(' | ').slice(0, 260)); ok(!/% a year/.test(t), 'the loan answer names no rate');
  await pg.E('closeModal()');
  await pg.E(`loanModal(${ids.r},'lend')`); await sleep(100); await click('Offer'); await sleep(100); t = await txt(); console.log('  ->', t.split('\n').slice(-2).join(' | ').slice(0, 260)); ok(!/% a year/.test(t), 'lending answer names no rate');
  await pg.E('closeModal()');
  // the Diplomacy tab lists the agreement and the nation panel has the buttons
  await pg.E(`G.invs.length||(G.invs.push({id:99,ag:99,inv:${ids.P},host:${ids.h},p:nations[${ids.h}].cap,cost:120,share:.4,yrs:10,st:'run',got:12,since:G.day,end:G.day+3000}));selNation=${ids.h};setTab('nation');renderInfo()`); await sleep(150);
  const nat = await pg.ev(`document.getElementById('info')?document.getElementById('info').innerText:document.body.innerText`);
  ok(/Offer investment…/.test(nat) && /Seek investment…/.test(nat), 'nation panel has the investment buttons');
  await pg.E(`setTab('diplo')`); await sleep(150);
  const dip = await pg.ev(`document.body.innerText`); ok(/foreign investment/i.test(dip)&&/You invest in/.test(dip), 'Diplomacy tab lists the agreement');
  // a few months with the whole economy running, a modal answered by the player's own proposals
  await pg.E(`(()=>{for(let i=0;i<120;i++){dayTick();let k=0;while(!$('modal').hidden&&k++<20){const b=document.querySelector('#modalBody .acts button');if(b)b.click();else break}}})()`);
  ok(true, 'four months run with an agreement in force');
  ok(pg.errors.length === 0, 'no script errors' + (pg.errors.length ? ': ' + pg.errors.slice(0, 3).join(' / ') : ''));
} finally { await br.close(); srv.close() }
process.exit(bad ? 1 : 0);
