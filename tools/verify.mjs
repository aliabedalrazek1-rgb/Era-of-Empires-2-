// Deterministic scenarios in the same game closure as sim.mjs. No browser storage.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { boot } from './sim.mjs';

const { E, flush } = await boot({
  html: fileURLToPath(new URL('../index.html', import.meta.url)), map: 'europe', seed: 42
});
function scenario(name, body) {
  // every scenario draws from its own fixed random stream, so one scenario cannot change what the next one sees
  E('Math.random=((s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(12345);__reseed(1)'); // rnd() keeps the harness stream it was bound to at load: restart it too, on a seed of its own so the two streams are not the same sequence
  E('G=null;scenarioToday();rebuildOwnership();player=nations.find(n=>n.alive).id;initGame();indexDivs(true)');
  flush();
  const result = E(`(()=>{
    const [A,B,C,D,F]=nations.filter(n=>n.alive&&n.overlord<0&&G.provsOf[n.id].length>5);
    const [a,b,c,d,f]=[A,B,C,D,F].map(n=>n.id);
    ${body}
  })()`);
  assert.equal(result,true,name+' '+result);
  console.log('PASS', name);
}

scenario('market sale and insufficient stock',`
  const g=A.gold,qty=A.stock.iron,price=tradePrice(a,'iron',false);
  return trade(a,'iron',-10)&&!trade(a,'iron',-qty)&&A.stock.iron===qty-10&&
    Math.abs(A.gold-g-price*10)<1e-8&&A.led.market===price*10`);
scenario('separate peace, re-election, fractional reparations exactly once',`
  const w=declareWar(a,b,true,true);w.att.add(c);recomputeEnemies();
  B.gold=49.75;const g=A.gold;
  const r=makePeace(a,b,{gold:50});
  if(r.paid!==49.75||r.owed!==.25||atWar(a,b)||!atWar(c,b)||w.lead[0]!==c)return false;
  B.gold=1;debtMonth();debtMonth();
  return A.gold===g+50&&B.gold===.75&&!G.debts.length`);
scenario('capital relief depends on nearby supplied forces',`
  const cap=B.cap,q=[...M.nb[cap]].find(p=>owner[p]===b);if(q==null)return false;
  declareWar(a,b,true,true);G.divs=[];
  for(const p of G.provsOf[b])G.ctrl[p]=a;
  G.ctrl[q]=b;G.pop[q]=1;G.pop[cap]=10000;markCtrl();
  const unit=mkArmy(b,q,{inf:20});indexDivs(true);
  G.day=5;const pressure=warAssess(b,a).pressure;checkCapitulation();
  if(!atWar(a,b)||unit.path[0]!==cap)return false;
  unit.sup=0;if(warAssess(b,a).pressure<=pressure)return false;
  checkCapitulation();return !atWar(a,b)&&owner[cap]===a`);
scenario('alliance invalidates conquest preparation',`
  A.plan={stage:'prepare',kind:'conquest',t:b,obj:[B.cap],since:0};
  formAlliance(a,b);planStep(A);
  return !A.plan&&!atWar(a,b)&&!!A.postponed[b]`);
scenario('five judgement levels can change policy',`
  for(let i=1;i<=5;i++){A.iq=i;A.pol='bal';A.polAt=null;A.gold=0;aiEcon(A);if(A.pol!=='grow')return false}
  return true`);
scenario('ultimatum cooldown and diminishing returns',`
  B.gold=1000;B.inc=100;const first=ultGold(a,b);
  if(!sendUltimatum(a,b,'gold')||!ultimatumAllowed(a,b)||!ultimatumAllowed(a,c))return false;
  B.gold=1000;B.ultPaid=[G.day];
  return first===600&&ultGold(a,b)===300`);
scenario('protector switch, cooldown and release',`
  becomeSubject(a,b,'tributary','demand');A.loy=10;
  if(!switchAllowed(A)||!acceptProtection(a,c))return false;
  A.loy=10;if(switchAllowed(A)||A.overlord!==c)return false;
  leaveProtection(a);return A.overlord===-1&&!atWar(a,c)`);
scenario('league admission and dissolution',`
  const o=makeOrg('conf',a,[b]);admitMember(o,c);
  if(o.coh!==52||orgOf(c)!==o)return false;
  leaveOrg(a,o);leaveOrg(b,o);return !orgOf(c)`);
scenario('trade interruption, no phantom tolls, restoration',`
  const t=neighbours(a)[0];nations[t].inc=A.inc=100;openRoute(a,t);tradeMonth();
  const r=routeBetween(a,t);if(!r.via||!r.y)return false;
  const ctrl=G.ctrl.slice();for(const p of G.provsOf[a])G.ctrl[p]=t;
  tradeMonth();if(!r.blk||r.y||!r.lastPath)return false;
  G.ctrl.set(ctrl);tradeMonth();return !!r.via&&!r.blk&&r.y>0&&!r.lastPath`);
scenario('player fleet reservations, passenger protection and hop diversion',`
  player=a;const fleet=mkFleet(a,0,{tr:2,dd:1});
  if(liftUsable(fleet,a))return false;
  fleet.lift=true;if(!liftUsable(fleet,a))return false;
  fleet.path=[1];if(liftUsable(fleet,a))return false;
  fleet.path=[];const unit=mkArmy(a,A.cap,{inf:4});unit.sea={fleet:fleet.id};
  if(liftUsable(fleet,a))return false;
  unit.sea={hop:true,dest:A.cap,zone:0,zones:[0]};
  return !toSeaOrder(unit,1)&&unit.sea.dest===A.cap`);
scenario('revolt inherits working technology and local population',`
  sepMonth();const p=G.provsOf[a].find(q=>q!==A.cap);
  A.tech.add(TECH[0].id);recomputeTech(A);G.sep[p]=1;
  const {R}=breakaway(a,[p],'Test Republic','revolt');
  return R.tech.has(TECH[0].id)&&JSON.stringify(R.mods)===JSON.stringify(A.mods)&&
    R.mp===Math.round(G.pop[p]*1000*.006)&&G.sep[p]===0&&owner[p]===R.id`);
scenario('strait toll uses the province and counts it once',`
  for(let p=0;p<M.P;p++)for(const [,z] of M.stNb[p]){
    if(z<0||!M.pz[p].includes(z))continue;
    const next=M.sea.nb[z].find(q=>M.pz[p].includes(q));
    if(next===undefined)continue;
    G.ctrl[p]=c;const zs=[z,next,z];
    const tolls=routeTransit({a,b,via:'sea',zs});
    return laneStraits(zs).has(p)&&tolls.get(c)>=3&&tolls.get(c)%3===0
  }
  return false`);
scenario('blocked zone detour leaves ordinary navigation intact',`
  for(let z=0;z<M.Z;z++)for(const next of M.sea.nb[z]){
    const normal=zonePath(z,next);
    const avoid=zoneTree(z,new Set([next]));
    if(normal?.length===1)return zonePath(z,next,avoid)===null&&zonePath(z,next).length===1
  }
  return false`);
scenario('fleet progress carries distance across a zone boundary',`
  G.fleets=[];
  const from=0,to=M.sea.nb[from][0],dest=M.sea.nb[to].find(z=>z!==from);
  const fleet=mkFleet(a,from,{tr:2});fleet.E.tr=1.5;
  if(fleetRoom(fleet)!==15||fstats(fleet).cap!==15||capacity(a).cap!==15)return false;
  fleet.path=[to,dest];fleet.prog=zDist(from,to)-1;
  const expected=fstats(fleet).spd*SHIP_DAY-1;
  navyTick();return fleet.zone===to&&Math.abs(fleet.prog-expected)<1e-6&&fleet.path[0]===dest`);
scenario('unseen reinforcements stay hidden until intelligence arrives',`
  G.fog=true;
  const target=nations.find(n=>n.alive&&n.id!==a&&!visionOf(a).outer[n.cap]);
  const before=seenArmyPower(a,target.id);
  mkArmy(target.id,target.cap,{inf:100});
  if(before!==seenArmyPower(a,target.id))return false;
  G.spies=new Map([[a*4096+target.id,G.day+90]]);
  return seenArmyPower(a,target.id)===armyPower(target.id)`);
scenario('territorial bids preserve a corridor and reconsider connected claims',`
  const [p,q,r,s]=G.provsOf[b],h=A.cap,nb=M.nb;
  // h is the buyer's border. q is the only link between p and r.
  try{
    M.nb=nb.slice();M.nb[p]=[h,q];M.nb[q]=[h,p,r];M.nb[r]=[q];M.nb[s]=[];
    if(!cutsLand(b,new Set([q]))||cutsLand(b,new Set([p,q])))return false;
    const value=provValue;
    try{
      provValue=()=>4;
      const bid=landBid(a,b,[s,q,p,r],4,2,()=>1);
      G.coreOf[s]=a;
      const remote=landBid(a,b,[s],1,1,()=>1);
      return bid.join()=== [p,q].join()&&remote[0]===s
    }finally{provValue=value}
  }finally{M.nb=nb}`);
scenario('peace package respects the actual cost and available occupations',`
  declareWar(a,b,true,true);
  for(const p of G.provsOf[b])G.ctrl[p]=a;
  markCtrl();indexDivs(true);
  const occ=occupiedBy(a,b);const budget=45;
  const bid=pickProvinces(a,b,budget);
  return new Set(bid).size===bid.length&&bid.every(p=>occ.includes(p))&&
    peaceCost(a,b,{provs:bid})<=budget+.00001&&pickProvinces(a,b,0).length===0`);
scenario('a stalled invasion narrows the active war goal and seeks peace',`
  const [p,q]=G.provsOf[b],w=declareWar(a,b,true,true,null,{type:'conquest',provs:[p,q]});
  A.plan={kind:'conquest',stage:'war',t:b,obj:[p,q],since:0,pow0:armyPower(a),exh0:0};
  G.ctrl[p]=a;A.gold=-10;planStep(A);
  const before=planPressure(a,b);
  G.day=121;planStep(A);
  return A.plan.limited&&w.goal.provs.length===1&&w.goal.provs[0]===p&&planPressure(a,b)>before&&atWar(a,b)`);
scenario('a busy country does not open another conquest plan',`
  declareWar(a,b,true,true);
  return planCands(a).every(p=>p.kind!=='conquest')`);
scenario('hidden fleets do not change projected power until spying',`
  G.fog=true;
  const z=visionOf(a).zout.findIndex(v=>!v);
  if(z<0)return false;
  const before=seenNavy(a,b);
  mkFleet(b,z,{bb:12});navC=null;
  if(seenNavy(a,b)!==before)return false;
  A.gold=1000;sendSpies(a,b);
  return seenNavy(a,b)===navyPow(b)&&navyPow(b)>before`);
scenario('preparation pays for scouting only once and keeps a reserve',`
  G.fog=true;A.gold=500;A.exp=40;A.inc=30;
  A.plan={kind:'conquest',stage:'prepare',t:b,obj:[B.cap],since:0,askAlly:true};
  const cost=spyCost(a,b);planStep(A);planStep(A);
  return spied(a,b)&&A.gold===500-cost&&campaignReserve(A)===80`);
scenario('offensive and defensive refusals have the same costs for either controller',`
  for(const x of [a,c]){
    player=a;formAlliance(x,b);
    let r=rel(x,b);refuseCall(x,b,'attack');
    if(!allied(x,b)||rel(x,b)!==r-5)return false;
    refuseCall(x,b,'defence');
    if(allied(x,b)||rel(x,b)!==r-45)return false;
    giveGuarantee(x,b);r=rel(x,b);refuseCall(x,b,'guarantee');
    if(guarOf(b).includes(x)||rel(x,b)!==r-25)return false
  }
  return true`);
scenario('overlapping alliance and guarantee issue one call and ignore stale answers',`
  player=c;formAlliance(b,c);giveGuarantee(c,b);
  const show=modal,calls=[];
  try{
    modal=(title,body,buttons)=>calls.push(buttons);
    const w=declareWar(a,b);
    if(calls.length!==1||w.def.has(c))return false;
    makePeace(a,b,{});calls[0][1][1]();
    return !w.def.has(c)&&!atWar(a,c)
  }finally{modal=show}`);
scenario('offensive call lets the player join the correct side',`
  player=c;formAlliance(a,c);
  const show=modal;let buttons;
  try{
    modal=(title,body,opts)=>buttons=opts;
    const w=declareWar(a,b);if(!buttons||w.att.has(c))return false;
    buttons[1][1]();return w.att.has(c)&&atWar(c,b)&&!atWar(c,a)
  }finally{modal=show}`);
scenario('outer vision cannot distinguish readiness or equipment within a size band',`
  player=c;G.fog=true;declareWar(a,b,true,true);
  const p=B.cap;
  G.divs=[];const unit=mkArmy(b,p,{inf:6});indexDivs(true);
  const view=visionOf(a);view.outer[p]=1;view.inner[p]=0;
  const before=frontEstimate(a,p);
  unit.ent=1;unit.org=0;unit.str=.2;unit.st.def*=10;
  if(before.units!==5||JSON.stringify(before)!==JSON.stringify(frontEstimate(a,p)))return false;
  view.outer[p]=0;
  if(aiSeenDef(a,p)!==-1||frontEstimate(a,p).power!==0)return false;
  view.outer[p]=1;view.inner[p]=1;
  return aiSeenDef(a,p)===divPower(unit)*(1+G.fort[p]*.2)
`);
scenario('a player rejection has the same 30 day peace delay',`
  player=c;declareWar(a,c,true,true);const r=rel(a,c);
  const show=modal;let buttons;
  try{
    modal=(title,body,opts)=>buttons=opts;
    offerToPlayer(a,'white',{});buttons[0][1]();
    if(G.pending||rel(a,c)!==r-5||A.refusedAt[c]!==G.day)return false;
    G.day+=29;A.ptAt=-100;aiPeaceTalks(A);
    return A.ptAt===-100&&atWar(a,c)
  }finally{modal=show}`);
scenario('coalition membership is optional and binds both controllers',`
  player=c;G.coal=[{target:b,members:new Set([a,c,d]),until:1000}];
  const w=declareWar(a,b);return w.att.has(c)&&w.att.has(d)&&atWar(c,b)&&atWar(d,b)`);
scenario('voluntary vassalage brings the patron into an existing defence at every judgement level',`
  player=f;
  const sub=nations.find(n=>n.name==='Belgium'),patron=nations.find(n=>n.name==='France'),enemy=nations.find(n=>n.name==='Germany');
  const id=sub.id,ov=patron.id,x=enemy.id;
  G.fog=false;G.day=400;G.divs=[];indexDivs(true);
  mkArmy(id,sub.cap,{inf:2});mkArmy(x,enemy.cap,{inf:70});mkArmy(ov,patron.cap,{inf:200});
  G.rel.set(rk(id,ov),90);G.rel.set(rk(id,x),-80);
  const w=declareWar(x,id,true,true);indexDivs(true);
  for(let iq=1;iq<=5;iq++){
    sub.iq=iq;const choice=securityChoice(sub);
    if(choice?.kind!=='vassal'||choice.x!==ov)return false
  }
  if(!considerSecurity(sub)||!w.def.has(ov)||!atWar(ov,x)||!followerIn(id,x))return false;
  return sub.subType==='vassal'&&sub.overlord===ov&&G.tally.sub_request_vassal===1&&!!subAskAllowed(id,ov)`);
scenario('a dominant country keeps sovereignty when a weak neighbour offers little',`
  player=f;G.divs=[];mkArmy(a,A.cap,{inf:500});indexDivs(true);
  for(let iq=1;iq<=5;iq++){
    A.iq=iq;const c=securityChoice(A);if(c&&PACT_TEXT[c.kind])return false
  }
  return A.overlord<0`);
scenario('requests respect truces, cooldowns and voluntary renegotiation',`
  const x=neighbours(a)[0];player=x;
  const w=declareWar(c===x?d:c,a,true,true),enemy=w.lead[0];
  G.truce.set(rk(x,enemy),G.day+365);
  if(!pactBlock(a,x,'vassal')||seekProtection(a,x,'vassal'))return false;
  const show=modal;let buttons;
  try{
    modal=(title,body,b)=>buttons=b;
    if(!seekProtection(a,x,'protectorate'))return false;
    buttons[1][1]();
    if(A.subType!=='protectorate'||w.def.has(x)||seekProtection(a,x,'tributary'))return false;
    G.day+=SUB_GAP;
    if(!seekProtection(a,x,'tributary'))return false;
    buttons[1][1]();
    return A.subType==='tributary'&&A.overlord===x&&!isFollower(a)&&!G.pending
  }finally{modal=show}`);
scenario('protectorates leave organisations and defend without joining offensives',`
  const o=makeOrg('conf',b,[c,d]);
  if(setSubject(c,a,'protectorate')||orgOf(c)||o.members.size!==2)return false;
  const attack=declareWar(a,f,true,true),defence=declareWar(b,c,true,true);
  return !attack.att.has(c)&&defence.def.has(a)&&defence.def.has(c)&&
    subText(c).includes('protectorate')&&subjectRate(C)===.05&&admitMember(o,c)===false`);
scenario('subject ledgers balance for all three tax shares',`
  player=a;
  for(const [id,k] of [[b,'vassal'],[c,'protectorate'],[d,'tributary']])setSubject(id,a,k);
  monthTick();
  // The subject may leave during the same monthly review, after paying.
  for(const [n,k,rate] of [[B,'vassal',.25],[C,'protectorate',.05],[D,'tributary',.08]]){
    const due=n.ledL.tax*rate;
    if(!(due>0)||!(Math.abs(A.ledL[k]-due)<1e-6&&Math.abs(n.ledL[k]+due)<1e-6))return false
  }
  return true`);
scenario('cession of all land cannot also create a subject',`
  declareWar(a,b,true,true);
  const terms={provs:[...G.provsOf[b]],sub:'protectorate'};
  if(peaceVerdict(a,b,terms).why!=='subject')return false;
  makePeace(a,b,terms);return B.overlord<0&&!owner.includes(b)`);
scenario('organisation bands exclude shared edges and update after annexation or withdrawal',`
  const id=name=>nations.find(n=>n.name===name).id;
  const fr=id('France'),es=id('Spain'),se=id('Sweden'),de=id('Germany');
  const o=makeOrg('conf',fr,[es,se]),old=mode;mode='political';rebuildOwnership();
  try{
    const edge=(S,i)=>{const n=G.orgs.indexOf(o);return (MapRaster.orgAt(S,M.A[i])===n)!==(MapRaster.orgAt(S,M.B[i])===n)};
    const first=buildScene();if(sceneDiff(first,buildScene()).length)return false;
    let shared=0,coast=0;
    for(let i=0;i<M.arcs.length;i++){
      const pk=p=>p<0||waste[p]?-1:owner[p],left=pk(M.A[i]),right=pk(M.B[i]);
      if(edge(first,i)!==(o.members.has(left)!==o.members.has(right)))return false;
      if(left===fr&&right===es||left===es&&right===fr)shared++;
      if(edge(first,i)&&(left===se||right===se))coast++
    }
    const p=nations[es].cap;G.ctrl[p]=de;
    if(!shared||!coast||sceneDiff(first,buildScene()).join()!==String(p))return false; // occupation is drawn in this mode, and only in that province
    owner[p]=de;rebuildOwnership();const second=buildScene();
    if(sceneDiff(first,second).join()!==String(p)||MapRaster.orgAt(second,p)>=0)return false;
    leaveOrg(se,o);const third=buildScene(),left=sceneDiff(second,third);
    if(!left.length||left.some(q=>owner[q]!==se)||left.length!==G.provsOf[se].length||third.org[se]>=0)return false;
    dissolveOrg(o);return buildScene().org.every(k=>k<0)
  }finally{mode=old}`);
scenario('leader colours and federal stippling follow leadership and repaint only that organisation',`
  const fed=makeOrg('fed',a,[b,c]),league=makeOrg('conf',d,[f]),old=mode;mode='political';rebuildOwnership();
  try{
    const dotted=S=>{const n=G.orgs.indexOf(fed),o=S.orgs[n],set=new Set();for(let p=0;p<M.P;p++)if(o.fed&&MapRaster.orgAt(S,p)===n&&S.own[p]!==o.lead)set.add(S.own[p]);return [...set].sort((x,y)=>x-y).join()};
    const sorted=(...l)=>l.sort((x,y)=>x-y).join(),S1=buildScene();
    if(dotted(S1)!==sorted(b,c))return false;
    fed.lead=b;league.lead=f;const S2=buildScene(),moved=new Set(sceneDiff(S1,S2).map(p=>owner[p]));
    if(dotted(S2)!==sorted(a,c)||sorted(...moved)!==sorted(a,b,c,d,f))return false;
    if(orgColour(fed)!==B.hex||orgColour(league)!==F.hex)return false;
    B.hex='#994c5e';B.rgb=fromHex(B.hex);rebuildOwnership();
    const S3=buildScene();return orgColour(fed)===B.hex&&S3.orgs[G.orgs.indexOf(fed)].col===B.hex&&
      sorted(...new Set(sceneDiff(S2,S3).map(p=>owner[p])))===sorted(a,b,c)
  }finally{mode=old}`);
scenario('map repaint covers ownership, occupation, subjects, colours, railways and fog, and nothing else',`
  const old=mode;G.divs=[];G.fleets=[];indexDivs(true);mode='political';
  const ids=S=>[...new Set(S.map(p=>owner[p]))].sort((x,y)=>x-y).join(),prov=G.provsOf[b].find(p=>p!==B.cap);
  let S=buildScene();const step=(f,m)=>{if(m)mode=m;f();const n=buildScene(),d=sceneDiff(S,n);S=n;return d};
  try{
    if(step(()=>{}).length)return false;
    if(step(()=>{G.ctrl[prov]=a;markCtrl()}).join()!==String(prov))return false;      // occupation begins
    if(step(()=>{G.ctrl[prov]=owner[prov];markCtrl()}).join()!==String(prov))return false; // and ends
    if(step(()=>{owner[prov]=a;G.ctrl[prov]=a;rebuildOwnership()}).join()!==String(prov))return false;
    const merged=step(()=>{setSubject(c,a,'tributary');rebuildOwnership()});          // subject begins: its stripes appear
    if(!merged.length||!merged.every(p=>owner[p]===c||owner[p]===a||blocOf(owner[p])===a))return false;
    const freed=step(()=>{freeSubject(c);rebuildOwnership()});
    if(!freed.some(p=>owner[p]===c))return false;
    if(ids(step(()=>{D.hex='#123456';D.rgb=fromHex(D.hex);rebuildOwnership()}))!==String(d))return false;
    if(step(()=>{G.rail[D.cap]=(G.rail[D.cap]||0)+1}).join()!==String(D.cap))return false;
    if(step(()=>{},'morale')!==null)return false;                                      // a map mode change repaints all
    return step(()=>{G.mor[prov]=.123}).join()===String(prov)
  }finally{mode=old}`);
// The fast lookups below replaced plain searches. Each is compared with the plain search while a real campaign runs.
const PLAIN=`
  const plainSubjects=id=>nations.filter(n=>n.alive&&n.overlord===id);
  const plainVision=nat=>{const P=M.P,Z=M.Z||0,inner=new Uint8Array(P),outer=new Uint8Array(P),zin=new Uint8Array(Z),zout=new Uint8Array(Z),zasw=new Uint8Array(Z);
    const fr=c=>c>=0&&(c===nat||friendly(nat,c)),SC={cav:1,mot:1,car:1};
    const ring=(p0,ri,ro)=>{const best=new Map([[p0,0]]),q=[p0];for(let i=0;i<q.length;i++){const u=q[i],du=best.get(u);if(du<=ri)inner[u]=1;outer[u]=1;for(const v of M.nb[u]){const dv=du+edgeKm(u,v);if(dv>ro)continue;const o=best.get(v);if(o==null||dv<o){best.set(v,dv);q.push(v)}}}};
    const zoneRing=(z,hin,hout)=>{let f0=[z];const seen=new Set([z]);zin[z]=1;zout[z]=1;for(let h=1;h<=hout;h++){const nx=[];for(const u of f0)for(const v of M.sea.nb[u])if(!seen.has(v)){seen.add(v);nx.push(v);zout[v]=1;if(h<=hin)zin[v]=1}f0=nx}};
    for(let p=0;p<P;p++){if(!fr(G.ctrl[p]))continue;inner[p]=1;outer[p]=1;for(const q of M.nb[p])outer[q]=1;
      if(Z)for(const z of M.pz[p]){zout[z]=1;if(G.port[p]||G.cbat[p]){zin[z]=1;if(G.cbat[p])for(const v of M.sea.nb[z])zout[v]=1}}
      if(G.fort[p])for(const q of M.nb[p])inner[q]=1;if(G.abase[p])ring(p,150,320)}
    for(const d of G.divs){if(d.dead||!fr(d.nat))continue;if(d.sea){zoneRing(d.sea.zone,0,1);for(const p of M.sea.coast[d.sea.zone]||[])outer[p]=1;continue}const sc=Object.keys(d.comp).some(k=>d.comp[k]>0&&SC[k]);ring(d.prov,sc?140:70,sc?280:160)}
    if(Z)for(const f of G.fleets){if(f.dead||!fr(f.nat))continue;const sc=(f.ships.dd||0)+(f.ships.cr||0)+(f.ships.cv||0)>0;zoneRing(f.zone,sc?1:0,sc?2:1);for(const p of M.sea.coast[f.zone]||[]){inner[p]=1;outer[p]=1}if(f.ships.dd){zasw[f.zone]=1;for(const v of M.sea.nb[f.zone])zasw[v]=1}}
    return [inner,outer,zin,zout,zasw].map(a=>a.join('')).join('|')};
  const plainCuts=(id,gone)=>{const rim=new Set();for(const p of gone)for(const q of M.nb[p])if(owner[q]===id&&!gone.has(q))rim.add(q);if(rim.size<2)return false;const q0=[...rim][0],seen=new Set([q0]),st=[q0];while(st.length)for(const r of M.nb[st.pop()])if(owner[r]===id&&!gone.has(r)&&!seen.has(r)){seen.add(r);st.push(r)}return [...rim].some(x=>!seen.has(x))};
  const agree=()=>{const al=nations.filter(n=>n.alive);
    for(const n of nations){if(subjectsOf(n.id).map(x=>x.id).join()!==plainSubjects(n.id).map(x=>x.id).join())return 'subjects of '+n.name}
    for(const n of al.filter((_,i)=>i%7===G.day%7)){const v=computeVision(n.id,false);if([v.inner,v.outer,v.zin,v.zout,v.zasw].map(a=>a.join('')).join('|')!==plainVision(n.id))return 'vision of '+n.name;
      const land=G.provsOf[n.id],gone=new Set(land.filter((p,i)=>(i*31+G.day)%4===0));if(cutsLand(n.id,gone)!==plainCuts(n.id,gone))return 'corridor of '+n.name;
      const s=new Set();for(const p of land)for(const q of M.nb[p]){const c=G.ctrl[q];if(c>=0&&c!==n.id&&landP(q)&&nations[c].alive)s.add(c)}if([...s].join()!==neighbours(n.id).join())return 'neighbours of '+n.name}
    return ''};`;
scenario('fast lookups follow single changes at once',PLAIN+`
  const ok=f=>{f();G.day++;const e=agree();if(e)console.log(e,String(f));return !e};
  const pb=G.provsOf[b].find(p=>p!==B.cap),pc=G.provsOf[c][0];
  return ok(()=>setSubject(b,a,'vassal'))&&ok(()=>setSubject(c,a,'tributary'))&&ok(()=>freeSubject(b))&&
    ok(()=>{G.ctrl[pb]=a;markCtrl();indexDivs()})&&ok(()=>{owner[pb]=a;rebuildOwnership()})&&
    ok(()=>{const u=mkArmy(d,D.cap,{cav:3});indexDivs();u.prov=G.provsOf[d][1];indexDivs()})&&
    ok(()=>{G.fort[pc]=1;G.abase[pc]=1})&&ok(()=>formAlliance(d,f))&&ok(()=>cutAlliance(d,f,true))&&
    ok(()=>{const n=addNation('Newland',pb);initNation(n);G.enemies[n.id]=new Set();owner[pb]=n.id;G.ctrl[pb]=n.id;markCtrl();rebuildOwnership();indexDivs()})&&
    ok(()=>{for(let p=0;p<M.P;p++)if(owner[p]===c){owner[p]=a;G.ctrl[p]=a}markCtrl();rebuildOwnership();indexDivs()})&&
    ok(()=>{const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs()})`);
scenario('a paused turn is completed before anything else, once, and is dropped when another game is loaded',`
  player=-1;G.day=dayOf('monthEnd');const d0=G.day;let steps=0;
  while(!stepTurn(-1)){steps++;if(G.day!==d0+1||!turn)return false;if(steps===40)break}
  if(steps!==40)return false;
  finishTurn();if(turn||parked||G.day!==d0+1)return false;
  finishTurn();if(G.day!==d0+1)return false;             // nothing pending: nothing happens
  stepTurn(-1);if(!turn||G.day!==d0+2)return false;
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G}))));const day=r.G.day;nations=r.nations;G=r.G;
  if(!stepTurn(-1)||turn||G.day!==day)return false;      // the old game's turn does not touch the new one
  dayTick();return G.day===day+1`.replace("dayOf('monthEnd')","(()=>{let d=G.day;while(new Date(START+(d+1)*864e5).getUTCDate()!==1)d++;return d})()"));
scenario('looking at a half-finished turn does not change what the AI knows',`
  G.fog=true;stepTurn(-1);if(!turn)return false;const before=parked;
  visionOf(a);neighbours(b);warStats();if(!parked||parked!==before||visC===before[0])return false;
  const kept=before[0];if(kept===visC||visC.size<1)return false;
  stepTurn(-1);if(!turn||parked[0]!==kept)return false;finishTurn();return visC===kept&&!parked`);
scenario('the unit layer is redrawn when a visible unit moves a pixel, and only then',`
  const old=screen,os=cam.s,ot=tgt.s;screen='game';player=a;G.fog=false;acc=0;G.divs=[];G.fleets=[];indexDivs(true);
  try{
    const p=A.cap,q=[...M.nb[p]].find(r=>landP(r)&&owner[r]===a),u=mkArmy(a,p,{inf:5});indexDivs();const s=3;cam.s=tgt.s=s;cam.x=tgt.x=400-M.prov.lx[p]*s;cam.y=tgt.y=300-M.prov.ly[p]*s;
    const rest=moveSig();acc=.9;if(moveSig()!==rest)return false;    // nobody is marching
    acc=0;u.path=[q];const start=moveSig();if(moveSig()!==start)return false;acc=.00001;if(moveSig()!==start)return false;
    u.prog=edgeKm(p,q)*.5;return moveSig()!==start
  }finally{screen=old;cam.s=os;tgt.s=ot;acc=0}`);
scenario('separate organisation and subject data survive graph serialisation',`
  setSubject(b,a,'protectorate');makeOrg('fed',a,[c,d]);buildScene();
  const restored=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G}))));
  return restored.nations[b].subType==='protectorate'&&restored.nations[b].overlord===a&&
    restored.G.orgs[0].members.has(c)&&restored.G.orgs[0].lead===a&&!restored.G.orgs[0].paths`);
// War resolution: only a settlement, a collapse or the destruction of a nation ends a war, whatever else changes around it.
scenario('a war and its occupations survive subject, organisation and leadership changes and a save/load',`
  const w=declareWar(a,b,true,true);w.att.add(c);recomputeEnemies();
  const pv=G.provsOf[b].filter(p=>landP(p)&&p!==B.cap).slice(0,3);for(const p of pv)G.ctrl[p]=a;markCtrl();indexDivs(true);
  const snap=()=>{const x=G.wars[0];return [G.wars.length,atWar(a,b),atWar(c,b),pv.every(p=>G.ctrl[p]===a&&owner[p]===b),x.lead.join(),x.att.size,x.def.size,x.sep?x.sep.size:0].join()};
  const s0=snap();
  setSubject(f,d,'tributary');freeSubject(f);setSubject(f,d,'protectorate');freeSubject(f);
  const o=makeOrg('conf',d,[f]);if(o){o.lead=f;leaveOrg(d,o);dissolveOrg(o)}
  const o2=makeOrg('conf',c,[d]);if(o2){o2.lead=d;leaveOrg(c,o2,'test');if(G.orgs.includes(o2))dissolveOrg(o2)}
  setSubject(d,c,'vassal');freeSubject(d);
  checkCapitulation();recomputeEnemies();pruneWar(G.wars[0],'check');
  if(snap()!==s0)return false;
  // a separate peace leaves the rest of the war running, and so does saving and loading
  const w0=G.wars[0];const r0=makePeace(c,b,{});if(!r0||atWar(c,b)||!atWar(a,b)||G.wars[0]!==w0)return false;
  const s1=snap(),tr=truceOn(c,b),lead=w0.lead.join();
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  recomputeEnemies();checkCapitulation();
  const w1=G.wars[0];return G.wars.length===1&&snap()===s1&&truceOn(c,b)===tr&&w1.lead.join()===lead&&w1.sep.has(rk(c,b))&&w1.att instanceof Set&&!atWar(c,b)&&atWar(a,b)&&G.enemies[a].has(b)`);
scenario('annexing a vassal does not reverse an enemy occupation of its land',`
  setSubject(c,a,'vassal');const w=declareWar(a,b,true,true);if(!w.att.has(c)||!atWar(c,b))return false;
  const q=G.provsOf[c].find(p=>p!==C.cap&&landP(p)),q2=G.provsOf[c].find(p=>p!==C.cap&&p!==q&&landP(p));G.ctrl[q]=b;markCtrl();indexDivs(true);
  annex(a,c);
  if(owner[q]!==a||G.ctrl[q]!==b||owner[q2]!==a||G.ctrl[q2]!==a||!atWar(a,b))return false;
  makePeace(a,b,{});return G.ctrl[q]===a`);
scenario('a revolt cannot break away land that an enemy holds in a war',`
  const w=declareWar(b,a,true,true);const ps=G.provsOf[a].filter(p=>landP(p)&&p!==A.cap).slice(0,6);if(ps.length<5)return false;
  const held=ps.slice(0,2),free=ps.slice(2);for(const p of held)G.ctrl[p]=b;markCtrl();indexDivs(true);
  G.sep=G.sep||new Float32Array(M.P);G.auto=G.auto||new Uint8Array(M.P);G.sepCool=G.sepCool||new Int32Array(M.P);const mv={id:900,nat:a,ident:-1,provs:[...ps],stage:'revolt',t:G.day,name:'Test'};G.moves=G.moves||[];G.moves.push(mv);
  revolt(mv);
  return held.every(p=>owner[p]===a&&G.ctrl[p]===b)&&free.every(p=>owner[p]!==a)&&atWar(b,a)&&G.wars.includes(w)`);
scenario('a peace says how long the war lasted and why, and the player is told the war is over',`
  const old=player;player=a;try{
    const w=declareWar(a,b,true,true);G.day+=40;for(const p of G.provsOf[b].slice(0,6))G.ctrl[p]=a;B.exh=.8;markCtrl();indexDivs(true);
    makePeace(a,b,{gold:20});const t=G.log.slice(0,3).map(x=>x.text).join(' | ');
    return !G.wars.includes(w)&&/Peace between/.test(t)&&/The war lasted 40 days/.test(t)&&/gave in because/.test(t)&&/war exhaustion/.test(t)&&/The war you were fighting since/.test(t)&&/after 40 days/.test(t)
  }finally{player=old}`);
scenario('war ends: an independent coalition leader\u2019s peace leaves every other pair fighting, and the war ends only with the last pair',`
  const w=declareWar(a,b,true,true);w.att.add(c);w.def.add(d);recomputeEnemies();
  makePeace(a,b,{});
  if(!G.wars.includes(w)||atWar(a,b)||!atWar(a,d)||!atWar(c,b)||!atWar(c,d)||![a,c].every(x=>w.att.has(x))||![b,d].every(x=>w.def.has(x)))return false;
  makePeace(a,d,{});if(!G.wars.includes(w)||atWar(a,d))return false;
  makePeace(c,b,{});if(!G.wars.includes(w)||!atWar(c,d)||w.att.has(a)||w.def.has(b))return false;
  makePeace(c,d,{});return !G.wars.includes(w)&&!atWar(c,d)`);
scenario('war ends: a vassal is bound by its overlord\u2019s peace, keeps fighting its other enemies, and the player is told why',`
  const old=player;player=c;try{
    const w=declareWar(a,b,true,true);setSubject(c,a,'vassal',true);w.att.add(c);w.def.add(d);recomputeEnemies();
    makePeace(a,b,{});const t=G.log.slice(0,4).map(x=>x.text).join(' | ');
    return G.wars.includes(w)&&!atWar(c,b)&&atWar(c,d)&&/You no longer fight/.test(t)&&/subject you are/.test(t)&&/bound by that peace/.test(t)
  }finally{player=old}`);
scenario('war ends: a player left out of a war that goes on is told so, and a destroyed enemy is named',`
  const old=player;player=c;try{
    const w=declareWar(a,b,true,true);w.att.add(c);w.def.add(d);recomputeEnemies();
    w.sep=new Set([rk(c,b),rk(c,d)]);pruneWar(w,'peace');recomputeEnemies();
    const t=G.log.slice(0,2).map(x=>x.text).join(' | ');
    if(!G.wars.includes(w)||w.att.has(c)||!/You are no longer in the war that began/.test(t)||!/It goes on between/.test(t))return false;
    return true
  }finally{player=old}`);
scenario('war ends: when an enemy is destroyed the player is told which nation fell',`
  const old=player;player=a;try{
    const w=declareWar(a,b,true,true);warNote={kind:'destroyed',x:b};w.def.delete(b);pruneWar(w,'destroyed');warNote=null;
    const t=G.log.slice(0,1).map(x=>x.text).join('');
    return !G.wars.includes(w)&&/is over after/.test(t)&&/was destroyed/.test(t)
  }finally{player=old}`);
scenario('capitulation: a supplied army that is a real match keeps the fight going; the same nation falls once it is unsupplied',`
  RULES.resistOn=true;const cap=B.cap;declareWar(a,b,true,true);G.divs=[];
  for(const p of G.provsOf[b])G.ctrl[p]=a;
  const far=G.provsOf[b].find(p=>p!==cap&&landP(p)&&![...M.nb[cap]].includes(p));if(far==null)return false;
  G.ctrl[far]=b;G.pop[far]=1;G.pop[cap]=10000;markCtrl();
  const unit=mkArmy(b,far,{inf:20});mkArmy(a,cap,{inf:6});indexDivs(true);
  G.day=5;checkCapitulation();
  if(!atWar(a,b)||owner[cap]===a)return false;
  unit.sup=0;checkCapitulation();return !atWar(a,b)&&owner[cap]===a`);
scenario('political map: ownership, every subject kind and both organisation kinds are drawn together',`
  const old=mode;mode='political';
  try{const big=nations.filter(n=>n.alive&&n.overlord<0&&G.provsOf[n.id].length>5),e=big[5],g=big[6].id,h=big[7].id;
    setSubject(b,a,'vassal');setSubject(c,a,'protectorate');setSubject(d,a,'tributary');makeOrg('fed',e.id,[f]);makeOrg('conf',g,[h]);rebuildOwnership();
    const S=buildScene(),look=i=>[S.fill[i],S.trib[i],S.prot[i]].join('/');
    // vassal tinted, protectorate: own colour + protector stripes, tributary: own colour + overlord stripes, independent: plain
    if(S.fill[c]!==C.hex||S.prot[c]!==A.hex||S.trib[c]!==null||S.fill[d]!==D.hex||S.trib[d]!==A.hex||S.prot[d]!==null)return false;
    if(S.prot[a]!==null||S.trib[a]!==null||S.prot[b]!==null||S.fill[b]===B.hex||S.fill[b]!==nations[b].fill)return false;
    if(new Set([b,c,d,f].map(look)).size!==4)return false;
    // both organisation kinds present in the same scene as the subjects
    if(S.orgs.length!==2||!S.orgs.some(o=>o.fed&&o.lead===e.id)||!S.orgs.some(o=>!o.fed&&o.lead===g)||S.org[f]<0||S.org[e.id]<0||S.org[g]<0||S.org[h]<0)return false;
    // leaders carry their ring and the legend names every marking
    if(!orgIndex().get(g)||orgIndex().get(g).lead!==g)return false;
    const html=politicalLegend();if(!/Vassal/.test(html)||!/tributary/.test(html)||!/protectorate/.test(html)||!/Confederation/.test(html)||!/Federation/.test(html)||!/leader/.test(html))return false;
    // other modes keep their own look: no organisation bands, but protectorate and tributary markings stay
    mode='subjects';const T=buildScene();if(T.orgs!==null||T.prot[c]!==A.hex||T.trib[d]!==A.hex)return false;
    mode='physical';const Y=buildScene();if(Y.orgs!==null||Y.prot[c]!==null)return false;
    return !MODES.some(m=>m[0]==='orgs')
  }finally{mode=old;G.orgs=[]}`);
// My Sphere: what each relationship looks like from the player's side.
const SPHERE=`
  const old=mode;mode='sphere';player=a;for(const n of nations)n.allies.clear();rebuildOwnership();
  const neu=SPH.neutral,others=(S,keep)=>nations.every(n=>!n.alive||keep.includes(n.id)||S.fill[n.id]===neu&&S.trib[n.id]===null&&S.prot[n.id]===null);
  const vas=n=>toHex(mix(n.rgb,SPH.cream,.42));
  const scene=()=>{rebuildOwnership();return buildScene()};`;
scenario('my sphere: an independent player is the only country in colour',SPHERE+`
  try{const S=scene();return S.fill[a]===A.hex&&S.me===a&&S.orgs.length===0&&others(S,[a])}finally{mode=old}`);
scenario('my sphere: vassal, protectorate and tributary of the player',SPHERE+`
  try{setSubject(b,a,'vassal');setSubject(c,a,'protectorate');setSubject(d,a,'tributary');const S=scene();
    const look=i=>[S.fill[i],S.trib[i],S.prot[i]].join('/');
    return S.fill[a]===A.hex&&S.fill[b]===vas(A)&&S.fill[c]===neu&&S.prot[c]===A.hex&&S.trib[c]===null&&S.fill[d]===neu&&S.trib[d]===A.hex&&S.prot[d]===null&&S.trib[b]===null&&S.prot[b]===null&&
      new Set([a,b,c,d].map(look)).size===4&&others(S,[a,b,c,d])}finally{mode=old}`);
scenario('my sphere: confederation and federation, as leader and as member, show only the player organisation',SPHERE+`
  try{for(const [kind,lead,rest] of [['conf',a,[b,c]],['conf',b,[a,c]],['fed',a,[b,c]],['fed',b,[a,c]]]){
      G.orgs=[];makeOrg(kind,lead,rest);makeOrg('conf',d,[f]);const S=scene(),L=nations[lead];
      if(S.orgs.length!==1||S.orgs[0].fed!==(kind==='fed')||S.orgs[0].lead!==lead||S.orgs[0].col!==L.hex)return false;
      if(S.org[a]!==0||S.org[b]!==0||S.org[c]!==0||S.org[d]!==-1||S.org[f]!==-1)return false;
      if(S.fill[a]!==A.hex||S.fill[b]!==neu||S.fill[c]!==neu||!others(S,[a]))return false;
      if([...sphereOrgIndex().keys()].sort().join()!==[a,b,c].sort().join())return false}
    return true}finally{mode=old;G.orgs=[]}`);
scenario('my sphere: a vassal, protectorate or tributary player sees its overlord without owning it',SPHERE+`
  try{for(const kind of ['vassal','protectorate','tributary']){freeSubject(a);freeSubject(c);
      setSubject(a,b,kind);setSubject(c,b,'protectorate');const S=scene();
      if(S.fill[a]!==A.hex||S.trib[a]!==null||S.prot[a]!==null||S.fill[b]!==B.hex||S.fill[c]!==neu||S.prot[c]!==B.hex||S.trib[c]!==null||S.fill[d]!==neu||S.me!==a||!others(S,[a,b,c]))return false}
    return true}finally{mode=old}`);
scenario('my sphere: overlapping ties and changes are picked up',SPHERE+`
  try{setSubject(d,a,'tributary');makeOrg('conf',a,[d,b]);formAlliance(a,b);let S=scene();
    if(S.fill[b]!==SPH.ally||S.org[b]!==0||S.trib[d]!==A.hex||S.org[d]!==0||S.fill[d]!==neu)return false;
    const sig=[sphereSig()];const changed=()=>{const k=sphereSig(),n=k!==sig[0];sig[0]=k;return n};
    if(changed())return false;
    G.orgs[0].lead=b;if(!changed())return false;
    A.hex='#3355aa';A.rgb=fromHex(A.hex);if(!changed())return false;
    freeSubject(d);if(!changed())return false;
    cutAlliance(a,b,true);if(!changed())return false;
    setSubject(c,a,'vassal');if(!changed())return false;
    S=scene();if(S.fill[b]!==neu||S.fill[c]!==vas(A))return false;
    sphereLegend();const html=String($('mapKey').innerHTML);
    return /You/.test(html)&&/vassal/.test(html)&&/Confederation/.test(html)&&/Others/.test(html)}finally{mode=old;G.orgs=[]}`);
scenario('my sphere: the same picture after saving and loading',SPHERE+`
  try{setSubject(b,a,'protectorate');makeOrg('fed',c,[a,d]);const S0=scene(),k0=sphereSig();
    const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
    const S1=scene();return sphereSig()===k0&&S1.fill.join()===S0.fill.join()&&S1.trib.join()===S0.trib.join()&&S1.prot.join()===S0.prot.join()&&S1.org.join()===S0.org.join()&&S1.orgs[0].lead===c}finally{mode=old}`);
// Organisations and subjects: decisions weigh need, cost and character; the player meets the same judgements.
const DIPLO=`
  G.divs=[];G.fleets=[];indexDivs(true);for(const n of nations){n.allies.clear();n.mem={};n.ae=0;n.coerce=0}G.orgs=[];
  const pers=(n,o)=>{n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5,...o}};
  const army=(id,k)=>mkArmy(id,nations[id].cap,{inf:k});const fresh=()=>{indexDivs(true);G.day+=1};
  const [t,e,p]=[a,...neighbours(a).filter(x=>nations[x].alive&&nations[x].overlord<0)].slice(0,3);
  if(e==null||p==null)return false;const T=nations[t];`;
scenario('diplomacy: a secure, proud state declines a friendly league; a threatened one with credible partners accepts',DIPLO+`
  pers(T,{ambition:.8,honour:.8,caution:.2});G.rel.set(rk(t,p),70);army(t,10);army(p,14);fresh(); // p would lead
  const calm=orgValue(t,[p],'conf',strongestOf([t,p]));
  player=p;proposeOrg('conf',p,t);const joinedCalm=!!orgOf(t);player=-1;G.orgs=[];
  pers(T,{ambition:.3,honour:.5,caution:.8});army(e,200);army(p,150);G.rel.set(rk(t,e),-40);fresh();
  const scared=orgValue(t,[p],'conf',strongestOf([t,p]));
  return securityNeed(t).who===e&&calm.v<=ORG_GAIN&&!joinedCalm&&scared.v>ORG_GAIN&&scared.security>calm.security&&calm.sovereignty>scared.sovereignty`);
scenario('diplomacy: the player proposal gets exactly the computer judgement, and admission weighs what a newcomer brings',DIPLO+`
  army(t,20);army(p,20);army(e,60);fresh();let same=true;
  for(const r of [-60,0,40,90]){G.orgs=[];T.orgAsk={};nations[p].orgAsk={};G.rel.set(rk(t,p),r);player=p;
    const want=orgValue(t,[p],'conf',strongestOf([p,t])).v>ORG_GAIN;proposeOrg('conf',p,t);if(!!orgOf(t)!==want)same=false;player=-1}
  G.orgs=[];const o=makeOrg('conf',t,[p]);if(!o)return false;const q=nations.find(n=>n.alive&&n.overlord<0&&!o.members.has(n.id)&&n.id!==e&&!neighbours(t).includes(n.id))?.id;if(q==null)return false;
  army(q,20);fresh();let tot=0;for(const m of o.members)tot+=armyPower(m);const peace=admitValue(t,q,o,tot);
  const big=nations.find(n=>n.alive&&n.id!==q&&!o.members.has(n.id)&&n.id!==e).id;army(big,400);fresh();const w=declareWar(big,q,true,true);if(!w)return false;tot=0;for(const m of o.members)tot+=armyPower(m);
  const war=admitValue(t,q,o,tot);player=-1;const vote=admissionVote(o,q),plain=[...o.members].reduce((s,m)=>s+admitValue(m,q,o,tot),0)/o.members.size>0;
  return same&&war<peace&&vote===plain`);
scenario('diplomacy: a member leaves a body that no longer serves it, but not over one bad month',DIPLO+`
  const q=neighbours(p).find(x=>x!==t&&nations[x].alive&&nations[x].overlord<0&&x!==e)??e;army(t,20);army(p,20);army(q,20);fresh();
  const o=makeOrg('conf',p,[t,q]);if(!o||!o.members.has(t))return false;pers(T,{honour:.1,ambition:.9});
  o.ev={[t]:1.2};G.rel.set(rk(t,p),-100);G.rel.set(rk(t,q),-100);T.mem[p]={g:150,t:0,ev:[]};
  orgMonth();const stayedOnce=o.members.has(t)&&o.ev[t]>-.2;
  let months=0;while(o.members.has(t)&&months<60&&G.orgs.includes(o)){G.day+=30;orgMonth();months++}
  return stayedOnce&&!(G.orgs.includes(o)&&o.members.has(t))&&months>1`);
scenario('diplomacy: long membership makes what was given up weigh less; a member that walks out is remembered as a deserter',DIPLO+`
  const q=neighbours(p).find(x=>x!==t&&nations[x].alive&&nations[x].overlord<0&&x!==e)??e;army(t,20);army(p,20);army(q,20);fresh();
  const fresh0=orgValue(t,[p,q],'conf',p),old=orgValue(t,[p,q],'conf',p,affinity,20);
  const habit=old.sovereignty<fresh0.sovereignty&&old.compat>fresh0.compat&&old.v>fresh0.v;
  const o=makeOrg('conf',p,[t,q]);if(!o||orgYears(o,t)!==0)return false;G.day+=400;const yrs=orgYears(o,t);
  const g0=grievance(p,t);leaveOrg(t,o,'test',true);const rem=grievance(p,t)>g0&&remembers(p,t,'deserted',30)>0&&!(t in o.jd);
  const g1=grievance(q,p);G.orgs=[];const o2=makeOrg('conf',p,[t,q]);leaveOrg(p,o2,'test');const quiet=grievance(q,p)===g1;
  return habit&&yrs>1&&rem&&quiet`);
scenario('diplomacy: a federation needs trust in its leader; fear of domination holds members back',DIPLO+`
  army(t,15);army(p,90);army(e,90);fresh();G.rel.set(rk(t,p),80);T.mem[p]={g:0,t:120,ev:[]};
  const trusted=orgValue(t,[p],'fed',p);G.rel.set(rk(t,p),-30);T.mem[p]={g:120,t:0,ev:[]};nations[p].coerce=6;
  const feared=orgValue(t,[p],'fed',p),league=orgValue(t,[p],'conf',p);
  return trusted.v>feared.v&&feared.fear>trusted.fear&&feared.v<=ORG_GAIN&&trusted.sovereignty>league.sovereignty`);
scenario('diplomacy: a league becomes a federation only by unanimous choice; a refusal changes nothing else',DIPLO+`
  const q=neighbours(p).find(x=>x!==t&&nations[x].alive&&nations[x].overlord<0&&x!==e)??e;army(t,20);army(p,40);army(q,20);fresh();
  const real=orgValue;try{
    let o=makeOrg('conf',p,[t,q]);if(!o)return false;orgValue=(id,others,kind)=>({v:kind==='fed'?1:0});
    if(!proposeDeepen(o)||o.kind!=='fed'||o.members.size!==3||o.lead!==p)return false;
    G.orgs=[];o=makeOrg('conf',p,[t,q]);orgValue=(id,others,kind)=>({v:kind==='fed'?(id===q?-1:1):0});
    const before=[...o.members].join();if(proposeDeepen(o)||o.kind!=='conf'||[...o.members].join()!==before)return false;
    if(tryDeepen(o)!==false||!o.deepenAt)return false;
    orgValue=(id,others,kind)=>({v:kind==='fed'?1:0});player=q;G.pending=false;
    const asked=proposeDeepen(Object.assign(o,{deepenAt:null}));const ok=asked&&G.pending&&o.kind==='conf'&&o.members.has(q);G.pending=false;player=-1;return ok
  }finally{orgValue=real}`);
scenario('diplomacy: a protectorate leaves once its danger has passed and stays while threatened',DIPLO+`
  pers(T,{caution:.6});T.iq=3;army(t,10);army(p,200);fresh();if(setSubject(t,p,'protectorate'))return false;T.loy=60;T.subSince=G.day;
  const turn=()=>{let k=0;while(!diploTurn(T)&&k++<200)G.day+=30;subjectMonth(T)};
  army(e,220);G.rel.set(rk(t,e),-60);fresh();turn();const stayed=T.overlord===p;
  G.divs=G.divs.filter(d=>d.nat!==e);fresh();let k=0;while(T.overlord===p&&k++<12){G.day+=30;turn()}
  return stayed&&T.overlord<0`);
// politics inside federations and negotiated independence
const POL=`
  G.divs=[];G.fleets=[];indexDivs(true);for(const n of nations){n.allies.clear();n.mem={};n.ae=0;n.coerce=0;n.polQ=null;n.fedNo=null}G.orgs=[];G.wars=[];G.vreq=[];recomputeEnemies();player=-1;
  const pers=(n,o)=>{n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5,...o}};
  const army=(id,k)=>mkArmy(id,nations[id].cap,{inf:k});const fresh=()=>{indexDivs(true);G.day+=1};
  const e=nations.find(n=>n.alive&&n.overlord<0&&![a,b,c,d,f].includes(n.id)&&G.provsOf[n.id].length>3).id;
  for(const x of [a,b,c,d,e,f])pers(nations[x],{});
  const o=makeOrg('fed',a,[b,c,d]);if(!o||o.members.size!==4)return 'org';`;
scenario('federation permission: a computer leader allows or refuses a member’s own war; the leader stays out, outsiders still face the federation; reconsideration only after a change',POL+`
  pers(A,{ambition:.6,caution:.3,honour:.3});army(a,60);army(b,120);army(f,4);fresh();memo(a,f,'x',-80);G.rel.set(rk(a,f),-40);
  if(!vGate(b,'war',f))return 'permit';const w=declareWar(b,f);if(!w||w.att.has(a)||w.att.has(c)||!w.att.has(b))return 'limited';
  const w2=declareWar(e,b);if(!w2||!w2.def.has(a)||!w2.def.has(b)||!w2.def.has(c))return 'collective';if(warInvariants().length)return 'inv';
  G.wars=[];recomputeEnemies();G.rel.set(rk(a,e),60);if(vGate(c,'war',e))return 'friend';G.rel.set(rk(a,e),-60);memo(a,e,'x',-80);
  if(vGate(c,'war',e))return 'spam';G.day+=200;if(vGate(c,'war',e))return 'nochange';army(c,300);fresh();
  return vGate(c,'war',e)===true||'changed'`);
scenario('federation permission: the player as leader answers in the Diplomacy tab; refusals are remembered; alliances need leave',POL+`
  player=a;army(b,80);army(f,4);fresh();if(vGate(b,'war',f)!==false||G.vreq.length!==1||!G.vreq[0].fed)return 'ask';
  vResolve(G.vreq[0],true);if(!atWar(b,f)||atWar(a,f))return 'approve';G.wars=[];recomputeEnemies();
  G.day+=400;army(b,200);fresh();vGate(b,'war',e);vResolve(G.vreq[0],false);if(!(B.fedNo[e]>G.day)||vGateCheck(b,'war',e))return 'deny';
  G.rel.set(rk(b,f),80);if(allyAccepts(b,f))return 'ally without leave';player=-1;return true`);
scenario('federal wars bind members; autonomy excuses one; defiance has consequences and no one fights on both sides',POL+`
  for(const x of [b,c,d])pers(nations[x],{honour:.6});army(a,100);army(b,30);army(c,30);army(d,30);fresh();
  let w=declareWar(a,f);if(!w||!w.att.has(b)||!w.att.has(c)||!w.att.has(d))return 'binding';G.wars=[];recomputeEnemies();
  o.excuse={[b]:G.day+365};w=declareWar(a,f);if(!w||w.att.has(b)||!w.att.has(c))return 'excuse';G.wars=[];recomputeEnemies();delete o.excuse[b];
  pers(D,{honour:0});formAlliance(d,e);D.exh=.9;const coh=o.coh;w=declareWar(a,e);
  if(!w||w.att.has(d)||o.coh>=coh||grievance(a,d)<=0)return 'defy';if(!w.att.has(b)||nations[b].allies.has(e))return 'stay';
  return warInvariants().length===0||'inv'`);
scenario('leadership: a rich, trusted smaller member can win; a weak bid lapses unseen; autonomy and succession by standing',POL+`
  army(a,200);army(b,60);army(c,40);army(d,40);fresh();B.inc=A.inc*4;A.ae=14;o.rec={[a]:-4,[b]:3};
  for(const x of [c,d]){memo(x,b,'x',60);G.rel.set(rk(x,b),70);G.rel.set(rk(x,a),-30)}pers(A,{ambition:.1,caution:.9,honour:.5});
  const cb=leadCred(o,b,fedTotals(o)).v,ca=leadCred(o,a,fedTotals(o)).v;if(!(cb>ca))return 'cred';
  startBid(o,b,'lead');if(o.lead!==b)return 'won';
  for(const x of [c,d])G.rel.set(rk(x,b),70);G.rel.set(rk(c,b),0);G.rel.set(rk(a,b),0);G.rel.set(rk(c,d),-50);memo(c,d,'x',-80);memo(b,d,'x',-80);
  const g0=grievance(b,d);startBid(o,d,'lead');if(o.lead!==b||o.bid)return 'lapse';if(grievance(b,d)!==g0)return 'leak';
  bidOutcome(o,{by:c,kind:'free'},[c],'compromise');if(!fedExcused(o,c))return 'autonomy';
  leaveOrg(b,o,null,false);return o.lead===pickFedLeader(o)&&o.members.size===3||'succession'`);
scenario('departures: the player and a computer member get the same answer; in a reunification war each member chooses; leavers defend each other',POL+`
  army(a,300);army(b,20);army(c,20);army(d,20);fresh();pers(A,{ambition:.9,vengeance:.9,honour:0,caution:0});
  const j1=secessionJudge(o,a,[b],'withdrawal');player=b;const j2=secessionJudge(o,a,[b],'withdrawal');player=-1;if(JSON.stringify(j1)!==JSON.stringify(j2))return 'same';
  o.ev={[c]:-2,[d]:.5};const r=fedDeparture(o,b,{});if(r!=='left'&&r!=='negotiated')return 'left '+r;if(o.members.has(b)||o.members.has(c))return 'together';
  if(!o.members.has(d))return 'd stays';
  o.members.add(b);o.members.add(c);for(const x of [b,c])for(const w of G.wars.slice())if(w.att.has(a)&&w.def.has(x))G.wars.splice(G.wars.indexOf(w),1);recomputeEnemies();
  o.members.delete(b);o.members.delete(c);reunifyWar(o,a,[b,c]);const w=G.wars.find(w=>w.goal?.type==='reunify');
  if(!w||!w.goal.internal||!w.def.has(b)||!w.def.has(c))return 'reunify';if(w.att.has(d)&&w.def.has(d))return 'both';
  return warInvariants().length===0||'inv'`);
scenario('independence by agreement: paid and free release, counters, refusals, invalid amounts, re-checks and an exact treasury',POL+`
  G.orgs=[];setSubject(b,a,'vassal');army(a,80);army(b,10);fresh();const tot=()=>nations.reduce((s,n)=>s+n.gold,0),t0=tot();
  B.gold=5000;A.gold=100;for(const g of [-5,NaN,1.5,6000,Infinity])if(executeRelease(a,b,'vassal',g))return 'invalid '+g;if(B.overlord!==a)return 'kept';
  const k=keepValue(a,b,'vassal');if(k.hard)return 'hard';const need=Math.ceil(Math.max(0,k.v/goldUtil(a)));
  const lo=releaseReply(a,b,'vassal',Math.max(0,need-500),'request');if(lo.ok||need>500&&lo.counter==null&&!lo.why)return 'counter';
  const pay=Math.min(4990,Math.ceil(need/10)*10+10),hi=releaseReply(a,b,'vassal',pay,'request');if(!hi.ok)return 'accept '+need;
  const g=A.gold,t1=tot();if(!executeRelease(a,b,'vassal',pay)||B.overlord>=0||Math.abs(A.gold-g-pay)>1e-9||B.gold!==5000-pay||A.led.release!==pay)return 'paid';
  if(Math.abs(tot()-t1)>1e-6)return 'treasury';if(executeRelease(a,b,'vassal',0))return 'recheck';
  setSubject(c,a,'tributary');formAlliance(c,e);declareWar(a,e,true,true);if(!keepValue(a,c,'tributary').hard)return 'enemy';G.wars=[];recomputeEnemies();cutAlliance(c,e,true);
  const L2=makeOrg('conf',d,[f]);if(relKind(d,f))return 'conf fee';const gf=nations[f].gold;player=f;playerLeaveOrg(L2);player=-1;return nations[f].gold===gf||'conf'`);
scenario('independence by agreement: a computer leader offers a paid release even when keeping the member is worth something',POL+`
  army(a,150);army(b,20);fresh();B.gold=20000;B.inc=Math.max(B.inc,60);o.ev={[b]:-1.5};pers(B,{ambition:.9});pers(A,{greed:1,ambition:0});
  const k=keepValue(a,b,'fed');if(!(k.v>0)||k.hard)return 'keep '+k.v;const g=A.gold;aiReleaseOffers(A);
  return !o.members.has(b)&&A.gold>g||'offer'`);
scenario('a federation of sixty members: leadership, defiance, challenges and departures stay linear and fast; saved mid-initiative',`
  G.divs=[];indexDivs(true);for(const n of nations){n.allies.clear();n.mem={}}G.orgs=[];player=-1;
  const ms=nations.filter(n=>n.alive&&n.overlord<0&&n.id!==a).map(n=>n.id).slice(0,59);for(const m of ms)mkArmy(m,nations[m].cap,{inf:3});mkArmy(a,A.cap,{inf:40});indexDivs(true);G.day+=1;
  const o=makeOrg('fed',a,ms);if(!o||o.members.size<40)return 'size '+o?.members.size;const t0=performance.now();
  for(let i=0;i<5;i++){pickFedLeader(o);fedRecord(o);fedAllianceCheck(o)}const x=ms[3];startBid(o,x,'free');
  const t1=performance.now();if(t1-t0>250)return 'slow '+(t1-t0);
  o.bid={by:ms[5],kind:'lead',sup:[ms[5]],opp:[],neu:[],day:G.day,due:G.day+30,pub:false,ask:true};
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  const o2=G.orgs[0];if(!o2.bid||o2.bid.by!==ms[5])return 'save';G.day+=31;fedPolitics(o2,[...o2.members],new Map());return !o2.bid&&warInvariants().length===0||'resolve'`);
scenario('manual links and generated values',`
  manual();const ids=new Set(MSEC.map(s=>s.id));
  return ids.size===MSEC.length&&ids.size>=45&&MSEC.every(s=>
    !/undefined|NaN|Infinity/.test(s.html)&&
    [...s.html.matchAll(/data-see="([^"]+)"/g)].every(m=>ids.has(m[1])))`);


// ---- informal peace talks ----
const TS=`
  for(const n of [A,B,C]){n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5}}
  const setup=(share,cap,exh)=>{const w=declareWar(a,b,true,true);G.day=300;w.start=0;const ps=G.provsOf[b].filter(p=>landP(p));
    for(const p of ps)G.ctrl[p]=b;for(const p of ps.slice(0,Math.ceil(ps.length*share)))G.ctrl[p]=a;G.ctrl[B.cap]=cap?a:b;markCtrl();indexDivs(true);B.exh=exh==null?.2:exh;return w};
  const names=()=>JSON.stringify(G.talks);`;
scenario('a counter-offer is acceptable to the giver, never above the ask, and states no threshold',`${TS}
  setup(.6,1);const ask={provs:occupiedBy(a,b),gold:200};const r=peaceReply(a,b,ask);
  return r.k==='counter'&&peaceVerdict(a,b,r.counter).ok&&peaceCost(a,b,r.counter)<=peaceCost(a,b,normTerms(a,b,ask))&&!/margin|room|[0-9]/.test(JSON.stringify(r.why))`);
scenario('it refuses its capital but offers other land and gold, and prefers gold to a key province',`${TS}
  setup(.6,1);B.gold=3000;B.inc=250;const r=peaceReply(a,b,{provs:[B.cap],gold:0});
  return r.k==='counter'&&r.why.some(x=>/capital/.test(x))&&!r.counter.provs.includes(B.cap)&&(r.counter.gold>0||r.counter.provs.length>0)&&r.counter.gold>0`);
scenario('an enemy confident of recovering its land concedes nothing',`${TS}
  declareWar(b,a,true,true);G.day=300;G.wars[0].start=0;const ps=G.provsOf[a].filter(p=>landP(p));for(const p of ps.slice(0,Math.ceil(ps.length*.5)))G.ctrl[p]=b;mkArmy(b,B.cap,{inf:300});markCtrl();indexDivs(true);
  const r=peaceReply(a,b,{gold:300});return r.k==='refuse'&&r.why.length>0&&!r.counter`);
scenario('accepted terms conclude exactly once with exact treasuries and valid land',`${TS}
  setup(.6,1);B.gold=500;const r0=peaceReply(a,b,{provs:occupiedBy(a,b),gold:200});const T=talkAsk(a,b,{provs:occupiedBy(a,b),gold:200},a);
  const t1=talkAsk(a,b,T.counter,a);if(t1.k!=='accept'||!t1.T.agr)return 'agree';
  const g0=A.gold,b0=B.gold,pv=t1.T.agr.t.provs.slice(),gold=t1.T.agr.t.gold;const cc=concludeAgreement(t1.T);
  const paid=Math.min(gold,b0);
  return cc.ok&&pv.every(p=>owner[p]===a)&&!atWar(a,b)&&Math.abs(A.gold-g0-paid)<1e-6&&Math.abs(b0-B.gold-paid)<1e-6&&!G.talks[rk(a,b)]&&!concludeAgreement(t1.T).ok`);
scenario('material change undoes an agreement with a reason, immaterial change does not, and nothing is penalised',`${TS}
  setup(.6,1);const mk=()=>{const T=talkAsk(a,b,{provs:occupiedBy(a,b)},a);const t1=talkAsk(a,b,T.counter||{provs:occupiedBy(a,b)},a);return t1.T};
  let T=mk();if(!T.agr)return 'agr';G.day+=20;nations[c].gold+=5;if(!agreementCheck(T).ok)return 'immaterial';
  const p=T.agr.t.provs[0];if(p!=null){G.ctrl[p]=b;markCtrl();indexDivs(true);const k=agreementCheck(T);if(k.ok||!k.why)return 'retaken';G.ctrl[p]=a;markCtrl();indexDivs(true)}
  G.day+=100;const k2=agreementCheck(T);const r=rel(a,b);
  return !k2.ok&&/lapsed/.test(k2.why)&&!concludeAgreement(T).ok&&atWar(a,b)&&(!G.peaceNo||!G.peaceNo[b])&&rel(a,b)===r`);
scenario('probing, repetition and no movement break off talks until the war changes, with no formal penalty',`${TS}
  setup(.6,1);const r0=rel(a,b);let brk=false,i=0;for(;i<14;i++){const r=talkAsk(a,b,{provs:occupiedBy(a,b),gold:100+5*i},a);if(r.k==='break'){brk=true;break}}
  if(!brk||i>10||G.peaceNo&&G.peaceNo[b])return 'probe';const T=talkGet(a,b);const blocked=talkAsk(a,b,{gold:50},a).k==='break';
  const q=G.provsOf[b].find(p=>G.ctrl[p]===b&&landP(p));if(q!=null){G.ctrl[q]=a;markCtrl();indexDivs(true);G.ctrl[B.cap]=b}
  const again=talkAsk(a,b,{gold:50},a);return blocked&&again.k!=='break'`);
scenario('constructive bargaining gathers no frustration and may take several counters',`${TS}
  setup(.6,1);let t=normTerms(a,b,askTerms(a,b,stanceOf(a,b).room*1.5)),n=0,acc=false;
  for(;n<8;n++){const r=talkAsk(a,b,t,a);if(r.k==='accept'){acc=true;break}if(!r.counter)return 'refused';t=r.counter}
  const T=talkGet(a,b);return acc&&T.fr<1&&!T.brk`);
scenario('computer nations bargain with the same rules and a talk never pauses a war',`${TS}
  setup(.6,1);B.exh=.8;const tr=G.truce.size,wars=G.wars.length,day=G.day;const t=restrainTerms(a,b,openingTerms(a,b));
  const made=aiTalk(a,b,t,a);const out=made?(!atWar(a,b)&&G.truce.size>tr):(atWar(a,b)&&G.wars.length===wars&&G.truce.size===tr);
  return out&&G.day===day&&warInvariants().length===0&&!(A.refusedAt&&A.refusedAt[b])&&(!G.peaceNo||!G.peaceNo[b])`);
scenario('a computer winner answers a concession from the player and the agreement transfers valid land',`${TS}
  player=b;setup(.6,1);B.exh=.9;const all=occupiedBy(a,b);const ask=normTerms(a,b,restrainTerms(a,b,openingTerms(a,b)));
  const shown=[];const show=modal;let btn;try{modal=(t,h,o)=>btn=o;offerToPlayer(a,'demand',ask)}finally{modal=show}
  if(!btn||btn.length!==3||btn[1][0]!=='Negotiate…')return 'buttons';G.pending=false;
  const r=talkAsk(a,b,{provs:ask.provs.slice(0,1),gold:0},b);if(!['accept','counter','refuse'].includes(r.k))return r.k;
  if(r.k==='counter'&&!(peaceCost(a,b,r.counter)>0))return 'counter';
  if(r.k==='accept'){const o=ask.provs.slice(0,1);const x=concludeAgreement(r.T);return x.ok&&o.every(p=>owner[p]===a)&&!atWar(a,b)}
  return atWar(a,b)`);
scenario('two agreements cannot move the same province twice, and a bad gold amount is never taken',`${TS}
  setup(.3,0);declareWar(c,b,true,true);const p=occupiedBy(a,b)[0];if(p==null)return 'p';G.ctrl[p]=c;markCtrl();indexDivs(true);B.exh=1;B.gold=-500;
  const mk=(x)=>{const r=talkAsk(x,b,{provs:[p]},x);return r.k==='accept'?r.T:(r.counter&&r.counter.provs.includes(p)?talkAsk(x,b,r.counter,x).T:null)};
  const Tc=mk(c);G.ctrl[p]=a;markCtrl();indexDivs(true);const Ta=mk(a);
  const bad=[-5,NaN,1.5,Infinity].map(g=>normTerms(a,b,{gold:g}).gold);
  if(!Ta||!Ta.agr)return 'a';const okA=concludeAgreement(Ta).ok;const okC=Tc&&Tc.agr?concludeAgreement(Tc):{ok:false};
  return okA&&!okC.ok&&owner[p]===a&&bad.join()==='0,0,1,0'`);
scenario('talks and agreements survive saving and loading, and old saves without them load',`${TS}
  setup(.6,1);const T=talkAsk(a,b,{provs:occupiedBy(a,b)},a);const t1=talkAsk(a,b,T.counter||{provs:occupiedBy(a,b)},a);if(!t1.T.agr)return 'agr';
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  const T2=talkGet(a,b);if(!T2||!T2.agr||!agreementCheck(T2).ok)return 'load';
  delete G.talks;const T3=talkAsk(a,b,{gold:20},a);return T3.k!=='none'&&!!talkGet(a,b)`);
scenario('gold bargaining: character sets the share taken as gold, and refused land is replaced by gold',`${TS}
  setup(.6,1);B.gold=3000;B.inc=250;A.pers={...A.pers,greed:.9,ambition:.1};const greedy=goldMix(a,b);A.pers={...A.pers,greed:.1,ambition:.9};const proud=goldMix(a,b);
  const bud=stanceOf(a,b).room*.8,g1=askTerms(a,b,bud,null,greedy).gold||0,g0=askTerms(a,b,bud,null,0).gold||0;
  const skip=new Set([B.cap]);const sub=askTerms(a,b,bud,skip,.5);
  return greedy>proud+.3&&g1>g0&&!(sub.provs||[]).includes(B.cap)&&(sub.gold||0)>0&&peaceCost(a,b,normTerms(a,b,sub))<=bud+1e-6`);
scenario('gold bargaining: a payer who cannot pay the demand is asked for less gold and more land, never above its means',`${TS}
  setup(.6,1);B.gold=40;B.inc=10;A.pers={...A.pers,greed:.9,ambition:.5};const r=peaceReply(a,b,{provs:[],gold:5000});
  if(r.k!=='counter'||!r.red.includes(-2))return 'flag';
  let t={provs:[],gold:5000},ok=true;const mixes=[];
  const q=normTerms(a,b,askTerms(a,b,stanceOf(a,b).room*.9,new Set([-2]),0));
  return (q.gold||0)<=goldCap(b)&&r.counter.gold<=goldCap(b)&&peaceVerdict(a,b,r.counter).ok`);
scenario('gold bargaining with the player: a computer gainer builds on the offer with gold or land and keeps the exact treasuries',`${TS}
  player=b;setup(.6,1);B.gold=2000;B.inc=200;B.exh=.9;A.pers={...A.pers,greed:.8,ambition:.3};const pv=occupiedBy(a,b);
  const offer={provs:pv.slice(0,1),gold:0};const r=gainerReply(a,b,offer);
  if(r.k==='accept')return true;if(r.k!=='counter')return r.k;
  const cn=r.counter;if(peaceCost(a,b,cn)<=peaceCost(a,b,normTerms(a,b,offer)))return 'weak';if(cn.gold>goldCap(b))return 'cap';
  const t1=talkAsk(a,b,cn,b);if(t1.k!=='accept')return 'agree';const g0=A.gold,b0=B.gold,pay=Math.min(cn.gold,b0);const x=concludeAgreement(t1.T);
  return x.ok&&Math.abs(A.gold-g0-pay)<1e-6&&Math.abs(b0-B.gold-pay)<1e-6`);
scenario('capitulation and white peace still end wars, and clear their talks',`${TS}
  setup(.6,1);talkAsk(a,b,{gold:20},a);const pv=occupiedBy(a,b);makePeace(a,b,{provs:pv},'capitulation');
  const w2=declareWar(a,c,true,true);talkAsk(a,c,{},a);makePeace(a,c,{});
  return !atWar(a,b)&&!atWar(a,c)&&Object.keys(G.talks||{}).length===0&&pv.every(p=>owner[p]===a)`);

// ---- two-sided treaties ----
const TS2=`${TS}
  const back=(n)=>{const ap=G.provsOf[a].filter(p=>landP(p)&&owner[p]===a&&p!==A.cap).slice(0,n);for(const p of ap)G.ctrl[p]=b;markCtrl();indexDivs(true);return ap};`;
scenario('two-sided treaty: land both ways and gold settled as one payment, with exact treasuries',`${TS2}
  setup(.6,1);const ap=back(2),pv=occupiedBy(a,b).slice(0,2);A.gold=1000;B.gold=1000;const g0=A.gold,b0=B.gold;
  const r=makePeace(a,b,{provs:pv,gold:300,rprovs:ap.slice(0,1),rgold:120});
  return r&&r.taken===pv.length&&r.takenR===1&&pv.every(p=>owner[p]===a)&&owner[ap[0]]===b&&Math.abs(A.gold-g0-180)<1e-6&&Math.abs(b0-B.gold-180)<1e-6&&!atWar(a,b)&&!(G.debts||[]).length`);
scenario('two-sided treaty: a payer short of gold owes only the net amount as reparations, and a net payment can run to the gainer',`${TS2}
  setup(.6,1);A.gold=50;A.inc=100;B.gold=1000;makePeace(a,b,{rgold:400,gold:100});const db=(G.debts||[]).find(x=>x.from===a&&x.to===b);
  return Math.abs(A.gold)<1e-6&&Math.abs(B.gold-1050)<1e-6&&db&&Math.abs(db.left-250)<1e-6&&G.debts.length===1`);
scenario('two-sided treaty: contradictory, impossible or unaffordable terms are refused whole and change nothing',`${TS2}
  setup(.6,1);const ap=back(1),pv=occupiedBy(a,b);const snap=()=>JSON.stringify([owner.slice(0,M.P),A.gold,B.gold,nations[a].overlord,nations[b].overlord,G.wars.length]);const s0=snap();
  const bad=[{provs:pv,sub:'vassal',rsub:'vassal'},{rprovs:[pv[0]]},{rgold:goldCap(a)+500},{rprovs:G.provsOf[a].filter(p=>owner[p]===a)}];
  for(const t of bad){const n=normTerms(a,b,t);if(!t.rprovs||t.rprovs[0]!==pv[0]){if(!validTerms(a,b,n))return 'valid '+JSON.stringify(t).slice(0,60);if(peaceReply(a,b,t).k==='accept')return 'accepted'}if(makePeace(a,b,t)!==null)return 'made'}
  return snap()===s0&&atWar(a,b)&&!validTerms(a,b,normTerms(a,b,{rprovs:ap,rgold:10}))`);
scenario('two-sided treaty: what the giver receives lowers its cost and what the gainer gives lowers its gain; land it holds is valued above gold',`${TS2}
  setup(.6,1);const ap=back(2),pv=occupiedBy(a,b);A.gold=3000;A.inc=300;const base=normTerms(a,b,{provs:pv});
  const c0=peaceCost(a,b,base),cG=peaceCost(a,b,normTerms(a,b,{provs:pv,rgold:300})),cL=peaceCost(a,b,normTerms(a,b,{provs:pv,rprovs:ap}));
  const g0=gainOf(a,b,base),g1=gainOf(a,b,normTerms(a,b,{provs:pv,rgold:300}));
  return cG<c0&&cL<c0&&g1<g0&&peaceVerdict(a,b,normTerms(a,b,{provs:pv,rgold:300})).margin>peaceVerdict(a,b,base).margin`);
scenario('two-sided treaty: gold can buy land the giver would not simply give, and a refused demand is not forced',`${TS2}
  setup(.6,1);A.gold=4000;A.inc=400;B.exh=.3;const pv=occupiedBy(a,b);const S=stanceOf(a,b);const red=pv.filter(p=>S.red.has(p)&&p!==B.cap);
  if(!red.length)return true;const r0=peaceReply(a,b,{provs:red}),big=Math.min(goldCap(a),4000),r1=peaceReply(a,b,{provs:red,rgold:big});
  return r0.k!=='accept'&&(r1.k!=='accept'||r1.why.length===0)&&(r1.k==='accept'?peaceVerdict(a,b,normTerms(a,b,{provs:red,rgold:big})).ok:true)`);
scenario('two-sided treaty: a giver short of room sometimes asks for compensation or keeps held land, never forces it, and its counter is acceptable to it',`${TS2}
  A.gold=3000;A.inc=300;B.gold=300;let mixed=0,plain=0,bad=0;
  setup(.6,1);back(2);const all=occupiedBy(a,b);for(const [gr,am,ex] of [[.9,.9,.3],[.5,.5,.3],[.1,.9,.6]]){B.pers={...B.pers,greed:gr,ambition:am};B.exh=ex;
  for(let k=1;k<=all.length;k++)for(let dd=300;dd<1000;dd+=32){G.day=dd;const r=peaceReply(a,b,{provs:all.slice(0,k)});if(r.k!=='counter')continue;
    if(hasRev(r.counter)){mixed++;if(!peaceVerdict(a,b,r.counter).ok||validTerms(a,b,r.counter))bad++}else plain++}}
  return bad===0&&mixed>0&&plain>mixed||JSON.stringify({mixed,plain,bad})`);
scenario('two-sided treaty: a computer gainer trims what the player asks it to give, and never gives more than it accepts',`${TS2}
  player=b;setup(.6,1);B.gold=2000;B.inc=200;back(1);A.gold=800;A.inc=100;const pv=occupiedBy(a,b);
  const t={provs:pv.slice(0,1),rgold:400,rprovs:occupiedBy(b,a)};const r=gainerReply(a,b,t);
  if(r.k==='accept')return gainerOK(a,b,normTerms(a,b,t));if(r.k==='refuse')return true;
  return gainOf(a,b,r.counter)>gainOf(a,b,normTerms(a,b,t))&&gainerOK(a,b,r.counter)&&(r.counter.rgold||0)<=400&&r.counter.rprovs.length<=1`);
scenario('two-sided treaty: it concludes through talks, survives save and load, and old structures still read',`${TS2}
  setup(.6,1);A.gold=2000;B.gold=2000;const ap=back(1),pv=occupiedBy(a,b).slice(0,1);
  const t0=normTerms(a,b,{provs:pv,rgold:60,rprovs:ap});const T=talkGet(a,b,true);T.agr={g:a,l:b,t:t0,by:a,d:G.day,u:G.day+90,s:{ca:capCtl(a),cb:capCtl(b)}};
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  const T2=talkGet(a,b);if(!T2||!T2.agr||!agreementCheck(T2).ok)return 'load';
  T2.agr.t={provs:pv,sub:null,gold:0};T2.hist=[{by:a,k:'p',t:{provs:pv,sub:null,gold:0},c:3,why:[],d:G.day}]; // the structure from before two-sided treaties
  if(!agreementCheck(T2).ok||!describeTerms(a,b,T2.agr.t)||!sameTerms(normTerms(a,b,T2.agr.t),normTerms(a,b,{provs:pv})))return 'old';
  const x=talkAsk(a,b,{provs:pv},a);return x.k!=='none'&&concludeAgreement(T2).ok&&owner[pv[0]]===a`);
scenario('two-sided treaty: capitulation and a one-sided settlement still work with the new terms',`${TS2}
  setup(.6,1);const pv=occupiedBy(a,b);const r=makePeace(a,b,{provs:pv,gold:50});return r&&r.takenR===0&&pv.every(p=>owner[p]===a)&&!atWar(a,b)`);

// War & Sphere map mode
const WS=`const others=nations.filter(n=>n.alive&&n.overlord<0&&G.provsOf[n.id].length>3&&![a,b,c,d,f].includes(n.id)).map(n=>n.id);const [g,h,k]=others;
  player=a;mode='war';const roles=()=>{const r=sphereInfo();return Object.fromEntries([...r.war].map(([x,v])=>[x,v]))};`;
scenario('War & Sphere: enemies red, co-belligerents green, a non-participating ally and organisation member keep their My Sphere look',`${WS}
  formAlliance(a,c);formAlliance(a,g);foundOrg('conf',a,[h]);setSubject(k,a,'protectorate');
  const w=declareWar(b,a,true,true);w.def.add(c);w.def.add(k);recomputeEnemies();
  const r=roles(),S=buildScene();
  return r[b]==='foe'&&r[c]==='friend'&&r[k]==='friend'&&r[g]===undefined&&r[h]===undefined&&
    S.fill[b]===WAR.foe&&S.fill[c]===WAR.friend&&S.fill[g]===SPH.ally&&S.fill[h]===SPH.neutral&&S.fill[a]===A.hex&&S.me===a&&
    S.prot[k]!==null&&S.org[h]>=0&&S.org[a]>=0||JSON.stringify(r)`);
scenario('War & Sphere: separate peace removes green, simultaneous wars show amber, ended wars and dead nations update the map',`${WS}
  const w=declareWar(b,a,true,true);w.def.add(c);w.def.add(d);w.sep.add(rk(d,b));recomputeEnemies();
  const w2=declareWar(c,a,true,true);recomputeEnemies();
  let r=roles();if(r[c]!=='both'||r[d]!==undefined||r[b]!=='foe')return 'a'+JSON.stringify(r);
  const k0=sphereSig();makePeace(c,a,{});r=roles();if(r[c]!=='friend'||sphereSig()===k0)return 'b'+JSON.stringify(r);
  const k1=sphereSig();makePeace(b,a,{});r=roles();if(Object.keys(r).length||sphereSig()===k1)return 'c'+JSON.stringify(r);
  // a war the player has left entirely: its old partners are no longer green
  const w3=declareWar(f,a,true,true);w3.def.add(c);recomputeEnemies();if(roles()[c]!=='friend')return 'd';
  w3.sep.add(rk(a,f));recomputeEnemies();if(roles()[c]!==undefined)return 'e';
  const w4=declareWar(g,a,true,true);recomputeEnemies();const k2=sphereSig();nations[g].alive=false;return roles()[g]===undefined&&sphereSig()!==k2`);
scenario('War & Sphere: subject stripes stay visible on red and green, My Sphere is unchanged by wars',`${WS}
  A.hex='#4a9d4c';A.rgb=fromHex(A.hex);const sr=setSubject(k,a,'tributary');const w=declareWar(b,a,true,true);w.def.add(k);recomputeEnemies();
  const S=buildScene();mode='sphere';const T=buildScene();
  return S.fill[k]===WAR.friend&&!!S.trib[k]&&S.trib[k]!==A.hex&&T.trib[k]===A.hex&&T.fill[b]===SPH.neutral&&T.fill[k]!==WAR.friend||JSON.stringify([sr,S.fill[k],S.trib[k],T.trib[k],T.fill[b],A.hex])`);
scenario('fast fleet visibility check matches the full fleet statistics',`
  let bad=0,n=0;for(const fl of G.fleets){n++;if(onlySubs(fl)!==(fstats(fl).sub===fstats(fl).n))bad++}
  const t={nat:a,ships:{ss:2,dd:0},E:{ss:2,dd:0}},u={nat:a,ships:{ss:1,tr:1},E:{ss:1,tr:1}},e={nat:a,ships:{},E:{}};
  for(const x of [t,u,e])if(onlySubs(x)!==(fstats(x).sub===fstats(x).n))bad++;return n>0&&bad===0||bad`);

// ---- surrender is an offer, not a unilateral peace ----
scenario('surrender after losing one province does not end the war by itself; an ambitious winner names its own terms or fights on',`${TS}
  A.pers={...A.pers,ambition:.9,greed:.7,vengeance:.7};player=b;setup(.15,0);B.gold=2000;B.inc=200;const off=occupiedBy(a,b);
  const T0=Object.keys(G.talks||{}).length;const r=talkAsk(a,b,{prov:true},b);
  if(!atWar(a,b)&&r.k!=='accept')return 'ended';
  if(r.k==='accept')return 'accepted:'+off.length;
  if(r.k==='counter'){const more=r.counter.provs.length>off.length||r.counter.gold>0||!!r.counter.sub;if(!more)return 'nomore';
    const q=talkAsk(a,b,r.counter,b);if(q.k!=='accept')return 'cn'+q.k;const x=concludeAgreement(q.T);return x.ok&&!atWar(a,b)&&r.counter.provs.some(p=>!off.includes(p))||x.ok&&!atWar(a,b)&&(r.counter.gold>0||!!r.counter.sub)}
  return atWar(a,b)`);
scenario('surrender to a winner that is already satisfied is accepted, and a crushing collapse still ends in capitulation',`${TS}
  player=b;setup(.7,1,.9);const r=talkAsk(a,b,{prov:true},b);if(r.k!=='accept')return 'k:'+r.k;const x=concludeAgreement(r.T);if(!x.ok||atWar(a,b))return 'c';
  const w=declareWar(a,c,true,true);makePeace(a,c,{provs:occupiedBy(a,c)},'capitulation');return !atWar(a,c)`);
scenario('surrender offers are probed like any other: repeating them runs out the winner\'s patience',`${TS}
  A.pers={...A.pers,ambition:.9,greed:.7};player=b;setup(.1,0);let k;for(let i=0;i<6;i++){k=talkAsk(a,b,{prov:true},b).k;if(k==='accept')return true}
  return atWar(a,b)&&k!=='accept'`);

// ---- buying and selling land in peacetime ----
const LS=`
  for(const n of [A,B,C]){n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5}}
  player=nations.find(n=>n.alive&&![a,b,c].includes(n.id)).id;
  const sale=(x)=>G.provsOf[x].find(p=>landP(p)&&owner[p]===x&&G.ctrl[p]===x&&p!==nations[x].cap&&!giveBlock(x,p)&&!cutsLand(x,new Set([p])));`;
scenario('land sale: gold and land move together once, with exact treasuries; war and unaffordable deals change nothing',`${LS}
  const p=sale(a);A.gold=100;B.gold=1000;const g0=A.gold,b0=B.gold,tot=A.gold+B.gold;
  if(landDeal(a,b,[p],5000)===null||owner[p]!==a||B.gold!==b0)return 'refused';
  const e=landDeal(a,b,[p],300);if(e||owner[p]!==b||G.ctrl[p]!==b||A.gold!==g0+300||B.gold!==b0-300||A.gold+B.gold!==tot)return 'deal '+e;
  if(!(A.led.land===300&&B.led.land===-300))return 'ledger';
  declareWar(a,c,true,true);const q=G.provsOf[a].find(x=>owner[x]===a&&x!==A.cap);return landDeal(a,b,[q],100)!==null&&owner[q]===a`);
scenario('land prices differ by nation: need lowers what a seller takes, a wealthy seller keeps strategic land, and buyers value the same province differently',`${LS}
  const p=sale(a);A.gold=5000;A.inc=100;const rich=sellRead(a,b,[p]).reserve;A.gold=-1500;const poor=sellRead(a,b,[p]).reserve;
  if(!(poor<rich))return 'need';
  G.fort[p]=3;G.port[p]=1;for(const q of M.nb[p])if(owner[q]===a)G.fort[q]=0;A.gold=5000;const ports=G.provsOf[a].filter(x=>G.port[x]).length;
  const keep=ports<=2?sellRead(a,b,[p]).no||sellRead(a,b,[p]).reserve>rich:true;A.gold=-3000;const sold=sellRead(a,b,[p]).no===undefined;
  const vb=buyRead(b,a,[p]).max,vc=buyRead(c,a,[p]).max;
  return !!keep&&sold&&vb>0&&vc>0&&Math.abs(vb-vc)>1`);
scenario('land replies: sellers counter above their reserve, buyers below their cap, and neither is forced; probing runs out',`${LS}
  const p=sale(a);A.gold=300;B.gold=4000;B.inc=300;const S=sellRead(a,b,[p]);if(S.no)return 'no';
  const lo=landReply(a,b,[p],10,b);if(lo.k!=='counter'||lo.price<S.reserve||landReply(a,b,[p],lo.price,b).k!=='accept')return 'seller';
  const hi=landReply(a,b,[p],4000,a);const bd=buyRead(b,a,[p]);const cap=Math.min(bd.max,bd.afford);
  if(hi.k==='counter'&&hi.price>cap+1e-6)return 'buyer';
  const x=landReply(a,b,[p],10,b);let last;for(let i=0;i<6;i++)last=landOffer(a,b,[p],10,b);
  return last.k==='refuse'&&/heard enough/.test(last.why[0])&&owner[p]===a`);
scenario('a computer nation under financial pressure sells to a richer neighbour; a comfortable one does not',`${LS}
  const nb=[...neighbours(a)].find(x=>x!==player&&nations[x].alive&&!atWar(a,x)&&x!==a);if(nb==null)return 'nb';const N=nations[nb];N.pers={...N.pers,ambition:.2,greed:.2};
  A.pers={...A.pers,ambition:.1,greed:.1};A.oe=0;N.gold=9000;N.inc=400;N.oe=0;A.gold=6000;A.inc=40;
  const n0=G.provsOf[a].length;aiLand(A);if(G.provsOf[a].length!==n0||G.tally&&G.tally.landDeal)return 'quiet';
  A.gold=-2500;G.landAt=new Map();aiLand(A);
  return (G.tally&&G.tally.landDeal>=1)&&G.provsOf[a].length<n0||'nodeal:'+n0+':'+JSON.stringify(sellRead(a,nb,[G.provsOf[a].find(p=>!giveBlock(a,p))]))`);
scenario('land offers survive saving and loading',`${LS}
  const p=sale(a);for(let i=0;i<3;i++)landOffer(a,b,[p],10,b);if(!G.landNo||!G.landNo.size)return 'n';
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  return G.landNo instanceof Map&&G.landNo.size>0&&landBlocked(b,a)===null`);

// ---- unrestricted voluntary transfers ----
scenario('selling the capital moves the government to the most populous remaining core province; treasuries exact',`${LS}
  A.gold=0;B.gold=5000;const cap=A.cap,tot=A.gold+B.gold,rest=G.provsOf[a].filter(p=>owner[p]===a&&p!==cap&&G.coreOf[p]===a);
  const best=rest.slice().sort((x,y)=>G.pop[y]-G.pop[x])[0];
  const e=landDeal(a,b,[cap],700);if(e)return 'e:'+e;
  return owner[cap]===b&&A.cap===best&&A.alive&&A.gold===700&&A.gold+B.gold===tot||'cap:'+A.cap+'/'+best`);
scenario('disconnected provinces and more than six in one deal; any number may be gifted',`${LS}
  const own=G.provsOf[a].filter(p=>owner[p]===a&&p!==A.cap);const x=own[0];const y=own.find(p=>p!==x&&![...M.nb[x]].includes(p));
  if(y==null)return 'nopair';if(dealWhy(a,b,[x,y]))return 'why:'+dealWhy(a,b,[x,y]);
  B.gold=1e5;const seven=own.slice(0,Math.min(own.length,8));if(seven.length<7)return 'small';if(dealWhy(a,b,seven))return 'seven';
  const g=A.gold;if(landDeal(a,b,[x,y],400))return 'deal';if(owner[x]!==b||owner[y]!==b||A.gold!==g+400)return 'moved';
  const more=G.provsOf[a].filter(p=>owner[p]===a&&p!==A.cap).slice(0,3);G.giftAt=new Map();return giftProvinces(a,more,c)===null&&more.every(p=>owner[p]===c)`);
scenario('selling or giving the whole country ends the state at once; a comfortable government will not sell itself, a desperate friend may',`${LS}
  // a whole country of a few provinces
  const Z=nations.find(n=>n.alive&&n.overlord<0&&ownedProvs(n.id).length>=2&&ownedProvs(n.id).length<=4&&neighbours(n.id).length&&!G.enemies[n.id].size);if(!Z)return 'nod';
  const z=Z.id,all=ownedProvs(z),buyer=neighbours(z).find(x=>!atWar(x,z)&&nations[x].alive);
  Z.iq=3;Z.pers={ambition:.5,caution:.5,honour:.4,greed:.5,navalism:.5,vengeance:.5};Z.gold=500;Z.inc=40;Z.avgMor=.7;
  if(!sellRead(z,buyer,all).no)return 'comfortable sells';
  Z.gold=-4000;Z.inc=5;Z.avgMor=.15;addRel(z,buyer,60-rel(z,buyer));for(const x of G.divs)if(x.nat===z)x.dead=true;
  if(sellRead(z,buyer,all).no)return 'desperate refuses: '+sellRead(z,buyer,all).no+' '+despair(z);
  nations[buyer].gold=1e5;const tot=Z.gold+nations[buyer].gold;if(landDeal(z,buyer,all,900))return 'deal';
  if(Z.alive||!Z.gone||all.some(p=>owner[p]!==buyer))return 'not ended';
  // gold is kept on the record of the fallen government: the world's total is unchanged
  return Z.gold+nations[buyer].gold===tot`);
scenario('giving away the last province ends the state; a player doing so gets the end-of-nation choice',`${LS}
  const Z=nations.find(n=>n.alive&&n.overlord<0&&ownedProvs(n.id).length===1&&!G.enemies[n.id].size&&neighbours(n.id).length)||nations.find(n=>n.alive&&n.overlord<0&&ownedProvs(n.id).length<=3&&!G.enemies[n.id].size&&neighbours(n.id).length);
  if(!Z)return 'nod';const z=Z.id,to=neighbours(z).find(x=>!atWar(x,z));player=z;G.over=false;G.giftAt=new Map();
  const e=giftProvinces(z,ownedProvs(z),to);if(e)return 'e:'+e;const r=!Z.alive&&Z.gone&&G.over;player=nations.find(n=>n.alive).id;G.over=false;return r||'r'`);

// ---- loans, restructuring, recovery ----
const LN=`for(const n of [A,B,C]){n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5}}G.debts=[];
  player=nations.find(n=>n.alive&&![a,b,c].includes(n.id)).id;for(const n of [A,B])n.exp=10;`;
scenario('a government lends interest-free what it can spare to a partner it values; the sum repaid is exactly the sum lent and the books balance',`${LN}
  A.allies.add(b);B.allies.add(a);addRel(a,b,50);A.gold=5000;B.gold=100;B.inc=200;B.avgMor=.7;const safe=loanReply(a,b,600,5);if(safe.k!=='offer')return 'safe:'+safe.why;
  if(safe.total!==600||safe.rate!==undefined||safe.per!==10)return 'interest '+JSON.stringify(safe);
  A.allies.delete(b);B.allies.delete(a);addRel(a,b,-rel(a,b));const stranger=loanReply(a,b,600,5);if(stranger.k!=='refuse')return 'a stranger lends for nothing';A.allies.add(b);B.allies.add(a);addRel(a,b,50);
  B.gold=-3000;B.inc=60;B.avgMor=.3;const risky=loanReply(a,b,600,5);if(risky.k==='offer'&&risky.val>=safe.val)return 'risk';
  if(loanReply(a,b,9000,5).k!=='refuse')return 'spare';
  B.gold=100;B.inc=200;B.avgMor=.7;const tot=A.gold+B.gold,g=A.gold;if(makeLoan(a,b,safe))return 'make';if(A.gold!==g-600||A.gold+B.gold!==tot)return 'paid';
  B.gold=1e5;let paid=0;for(let i=0;i<200&&G.debts.length;i++){const x=A.gold;debtMonth();paid+=A.gold-x}
  return !G.debts.length&&Math.abs(paid-600)<1e-6&&A.led.loan>0||'repay '+paid+'/'+safe.total`);
scenario('an overdrawn treasury pays its instalments from the monthly surplus; one that cannot pay defaults after six misses',`${LN}
  addDebt(b,a,600);const dt=G.debts[0];B.gold=-200;B.inc=80;B.exp=10;B.ledL={};const x=A.gold;debtMonth();if(!(A.gold-x===dt.per||A.gold-x===Math.min(dt.per,70)))return 'surplus '+(A.gold-x);
  B.inc=0;B.exp=10;for(let i=0;i<7;i++)debtMonth();return !G.debts.length&&remembers(a,b,'default',100)>0`);
scenario('restructuring: a creditor stretches a debt it would otherwise lose, refuses one that can be paid, and adds nothing for the wait',`${LN}
  addDebt(b,a,1200);const dt=G.debts[0];B.gold=-500;B.inc=20;B.exp=40;
  const o=restructReply(dt,'halve');if(o.k!=='offer')return 'refused:'+o.why;if(!(o.per<dt.per&&o.left===dt.left))return 'terms';
  const left=dt.left;if(restructure(dt,o))return 'apply';if(dt.per!==o.per||dt.left!==o.left||dt.rs!==G.day)return 'set';
  if(restructReply(dt,'defer').k!=='refuse')return 'too soon';
  addRel(a,b,-rel(a,b));G.debts=[];addDebt(b,a,1200);const et=G.debts[0];B.gold=5000;B.inc=400;B.exp=50;return restructReply(et,'halve').k==='refuse'`);
scenario('recovery rules: debt weighs by its size, a government without barracks builds them, and none squeezes a disloyal people',`${LN}
  A.inc=100;A.gold=-150;if(debtStrain(A)!==0)return 'small debt';A.gold=-2000;if(debtStrain(A)!==1)return 'big debt';
  A.gold=500;A.avgMor=.12;A.tax=1;if(aiTax(A)===2)return 'squeeze';A.avgMor=.75;
  for(const p of G.provsOf[a])G.bar[p]=0;G.builds=G.builds.filter(x=>x.nat!==a);A.gold=400;aiMonth(A);
  return G.builds.some(x=>x.nat===a&&x.kind==='barracks')||'nobarracks'`);

// ---- small-state prosperity: trade capacity, route yield, specialisation ----
const CM=`const fresh=()=>{G.comC=null};const mine=id=>ownedProvs(id).filter(p=>G.ctrl[p]===id&&landP(p));`;
scenario('trade capacity: ports, railway junctions and factories add route slots for any state, coastal or landlocked; size adds one slot per twelve provinces',`${CM}
  const S=nations.find(n=>n.alive&&n.overlord<0&&mine(n.id).length>=4&&mine(n.id).length<12&&mine(n.id).some(p=>M.pz[p]&&M.pz[p].length));const s=S.id;
  const pa=mine(s);for(const p of pa){G.port[p]=0;G.rail[p]=0;G.civ[p]=0;G.type[p]=0}if(G.tflow)G.tflow.fill(0);fresh();
  const bare=routeCap(s),slots0=commerce(s).slots;
  const coast=pa.filter(p=>M.pz[p]&&M.pz[p].length).slice(0,3);for(const p of coast)G.port[p]=1;fresh();const withPorts=routeCap(s);
  for(const p of coast)G.port[p]=0;
  // a landlocked hub: a railway province with at least three railway neighbours, and factories
  let hub=-1;for(const p of pa){const nb=[...M.nb[p]].filter(q=>landP(q));if(nb.length>=3){hub=p;G.rail[p]=1;for(const q of nb)G.rail[q]=1;break}}
  G.civ[pa[0]]+=4;fresh();const inland=commerce(s);
  return bare===1&&slots0===0&&withPorts===bare+coast.length&&inland.slots>=2&&inland.mult>1&&routeCap(s)>bare||JSON.stringify({bare,withPorts,coast:coast.length,inland,hub})`);
scenario('route yield: a small trader with a large partner earns far more than its own size, bounded by what the partner produces; trade does not feed on itself',`${CM}
  for(const p of mine(a)){G.port[p]=0;G.rail[p]=0;G.civ[p]=0;G.type[p]=0}if(G.tflow)G.tflow.fill(0);fresh();A.ledL={tax:8,civ:0,trade:500};B.ledL={tax:500,civ:100};C.ledL={tax:500,civ:100};
  const small=routeYield(a,b),big=routeYield(c,b);
  // the earner's own trade income is not part of its base
  A.ledL.trade=0;const same=routeYield(a,b);
  // more commercial capability earns more, never past the partner's share
  for(const p of mine(a).slice(0,3))G.port[p]=1;fresh();const rich=routeYield(a,b);
  return small/8>big/600&&Math.abs(same-small)<1e-9&&rich>small&&rich<=600*.2+8*.25+1e-9||JSON.stringify({small,big,rich})`);
scenario('specialisation: a commercial district needs a port, junction or passing trade; it costs gold, takes a year, changes the province, and conquest loses it for a partial refund',`${CM}
  const pa=mine(a);for(const p of pa){G.rail[p]=0;G.port[p]=0}if(G.tflow)G.tflow.fill(0);G.builds=[];A.gold=1000;
  const p=pa.find(q=>M.pz[q]&&M.pz[q].length)??pa[0];G.type[p]=0;
  if(!specWhy(p,'trade'))return 'needs nothing';if(build(a,p,'trade'))return 'built bare';
  G.port[p]=1;const g0=A.gold;if(!build(a,p,'trade'))return buildErr(a,p,'trade');if(Math.abs(g0-A.gold-BCOST.trade)>1e-6)return 'cost';
  if(build(a,p,'ind')||build(a,p,'farm'))return 'two at once';
  const bd=G.builds.find(x=>x.p===p&&x.kind==='trade');if(bd.days<300)return 'too fast';bd.days=1;dayTick();
  if(G.type[p]!==1)return 'type '+G.type[p];
  // industrial: needs a railway and a city or factories
  const q=pa.find(x=>x!==p&&G.type[x]!==2);G.civ[q]=0;G.mil[q]=0;G.rail[q]=0;if(!specWhy(q,'ind'))return 'ind needs nothing';
  G.rail[q]=1;G.civ[q]=2;A.gold=1000;if(!build(a,q,'ind'))return buildErr(a,q,'ind');
  const g1=A.gold;owner[q]=b;G.ctrl[q]=b;rebuildOwnership();dayTick();
  return !G.builds.some(x=>x.p===q)&&A.gold>g1&&A.gold<g1+BCOST.ind&&G.type[q]!==2||JSON.stringify({g1,g:A.gold,t:G.type[q]})`);

scenario('trade routes: an open route is kept month to month and re-planned only when it breaks or after a year',`
  const y=neighbours(a).find(x=>nations[x].alive&&!atWar(a,x)&&landMass()[tradeHub(a)]===landMass()[tradeHub(x)]);if(y==null)return 'no neighbour';
  G.routes=[];G.wars=[];recomputeEnemies();openRoute(a,y);const r=G.routes[0];if(!r)return 'not opened';tradeMonth();if(!r.via)return 'no path';const t0=r.planAt,pv=r.pv;
  G.day+=30;tradeMonth();if(r.planAt!==t0||r.pv!==pv)return 'replanned while open';G.day+=400;tradeMonth();return r.planAt>t0&&!!r.via||'not replanned after a year'`);
// ---- stateless nations: exile, restoration, and no reset through extinction ----
const EX=`const take=(x,y,how)=>{const l=ownedProvs(x);if(how){giveMove(x,y,l,how)}else{for(const p of l){owner[p]=y;G.ctrl[p]=y}markCtrl();indexDivs(true);fixNations();fallen()}return l};
  const small=nations.find(n=>n.alive&&n.overlord<0&&ownedProvs(n.id).length>=2&&ownedProvs(n.id).length<=5&&![a,b].includes(n.id)&&ownedProvs(n.id).some(p=>[...M.nb[p]].some(q=>owner[q]===a||owner[q]===b)));
  G.wars=[];recomputeEnemies();G.sep=G.sep||new Float32Array(M.P);G.sepCool=G.sepCool||new Int32Array(M.P);G.auto=G.auto||new Uint8Array(M.P);G.moves=G.moves||[];`;
scenario('exile: a conquered nation goes into exile with its treasury and its debts suspended, not erased; without a following it simply ends',`${EX}
  C.gold=-200;addDebt(c,a,300);addDebt(b,c,90);take(c,a);
  if(!exiled(c)||C.alive)return 'no exile';const e=C.exile;if(!e.home.length||e.sup<EXILE.min)return 'home';
  const d1=G.debts.find(x=>x.from===c&&x.to===a),d2=G.debts.find(x=>x.from===b&&x.to===c);debtMonth();debtMonth();
  if(!d1||!d2||d1.left!==300||d2.left!==90||!G.debts.includes(d1)||C.gold!==-200)return 'debts '+JSON.stringify([d1,d2,C.gold]);
  D.falls=4;addDebt(d,a,100);take(d,a,'gifted');
  return !exiled(d)&&!D.alive&&!G.debts.some(x=>x.from===d)&&isAI(c)||JSON.stringify(D.exile||null)`);
scenario('exile: sell everything, buy land back, sell again: the same nation returns with its debts, aggression and weariness, gets nothing free, and support falls with each fall',`${EX}
  const X=small,x=X.id;X.ae=30;X.exh=.5;X.gold=50;addDebt(x,b,400);const g0=a===player?b:a;const pv=ownedProvs(x);
  take(x,g0,'sold');if(!exiled(x))return 'no exile after sale '+JSON.stringify({falls:X.falls});const s1=X.exile.sup0;if(X.exile.how!=='sold')return 'how';
  X.gold=5000;const p=pv[0],gb=X.gold,G0=nations[g0].gold;if(landDeal(g0,x,[p],600))return 'deal '+landDeal(g0,x,[p],600);
  if(!X.alive||X.gone||owner[p]!==x||X.cap!==p||exiled(x))return 'not restored';
  if(Math.abs(X.gold-(gb-600))>1e-6||Math.abs(nations[g0].gold-G0-600)>1e-6)return 'gold '+[X.gold,gb];
  if(X.ae!==30||X.exh<.4||!G.debts.some(q=>q.from===x&&q.to===b&&q.left===400)||X.restored!==1)return 'penalties '+JSON.stringify([X.ae,X.exh,X.restored]);
  debtMonth();if(!G.debts.some(q=>q.from===x&&q.left<400))return 'debt not resumed';
  take(x,g0,'sold');if(X.alive||X.falls!==2)return 'falls';const s2=X.exile?X.exile.sup0:0;
  return s2<s1&&G.debts.some(q=>q.from===x&&q.to===b)===!!X.exile||JSON.stringify({s1,s2})`);
scenario('exile: an uprising needs a movement at home whose demands were refused; a premature call is far riskier than a ready one, a failure costs support and cools the region, and success restores the same nation at war with the holder',`${EX}
  take(c,a);if(!exiled(c))return 'no exile';const e=C.exile;if(!uprisingWhy(c))return 'no movement needed';
  const reg=e.home.filter(p=>owner[p]===a&&G.ctrl[p]===a&&p!==A.cap).slice(0,4);for(const dv of G.divs)if(reg.includes(dv.prov)&&dv.nat===a)dv.dead=true;indexDivs(true);
  const mv={id:900,nat:a,ident:-1,provs:reg,stage:'unrest',t:G.day,name:'Test'};G.moves=[mv];for(const p of reg)G.sep[p]=.45;
  if(!uprisingWhy(c))return 'a movement that has made no demands was called on';mv.stage='demand';
  if(uprisingWhy(c))return uprisingWhy(c);const early=uprisingRisk(c);for(const p of reg)G.sep[p]=1;const ready=uprisingRisk(c);
  if(!(early>.7&&ready<.2))return JSON.stringify({early,ready});
  for(const p of reg)G.sep[p]=.45;const s0=e.sup;let tries=0;while(exiled(c)&&G.moves.includes(mv)&&tries++<5){e.upAt=-1e9;callUprising(c)}
  if(exiled(c)){if(!(e.sup<s0)||!reg.every(p=>G.sepCool[p]>G.day))return 'failure cost';}
  else return 'premature uprising succeeded '+tries;
  const mv2={id:901,nat:a,ident:-1,provs:reg,stage:'demand',t:G.day,name:'Test'};G.moves=[mv2];for(const p of reg){G.sep[p]=1;G.sepCool[p]=0}e.upAt=-1e9;callUprising(c);
  return C.alive&&!exiled(c)&&reg.every(p=>owner[p]===c)&&atWar(c,a)&&C.restored===1&&C.name===nations[c].name||JSON.stringify({alive:C.alive,sup:e.sup})`);
scenario('exile: a revolt in the homeland restores the exiled nation; without a strong enough claim it founds a new one',`${EX}
  C.gold=0;take(c,a);const e=C.exile;e.sup=.5;exileMonth();const reg=e.home.filter(p=>owner[p]===a&&G.ctrl[p]===a&&p!==A.cap).slice(0,3);
  if(exileFor(reg,a)!==c)return 'claim';e.sup=.15;exileMonth();if(exileFor(reg,a)!==-1)return 'weak claim';e.sup=.5;exileMonth();
  const n0=nations.length;revolt({id:902,nat:a,ident:-1,provs:reg,stage:'demand',t:G.day,name:'Test'});
  return C.alive&&nations.length===n0&&reg.every(p=>owner[p]===c)||JSON.stringify({alive:C.alive,n:nations.length-n0})`);
scenario('exile: support fades as the homeland settles until the movement dissolves and its debts go; an exile survives save and load',`${EX}
  C.gold=0;addDebt(c,b,200);take(c,a);if(!exiled(c))return 'no exile';
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  const X=nations[c];if(!exiled(c)||!X.exile.home.length||!G.exiles.includes(c))return 'load';
  for(const p of X.exile.home){if(owner[p]<0)continue;G.coreOf[p]=owner[p];G.mor[p]=.9;G.sep[p]=0}
  let k=0;while(exiled(c)&&k++<200)exileQuarter(X);
  return !exiled(c)&&!X.alive&&!G.exiles.includes(c)&&!G.debts.some(d=>d.from===c)&&X.exile.end>0||JSON.stringify({k,sup:X.exile.sup})`);
scenario('exile: the player may lead the movement in exile as a human government, and governs again when it is restored',`${EX}
  player=c;take(c,a);if(!exiled(c)||!G.over)return 'over';G.exileP=c;player=-1;
  if(isAI(c))return 'isAI';exileMonth();for(let i=0;i<6;i++)exileMonth();if(G.exileP!==c)return 'ai acted';
  const p=C.exile.home.find(q=>owner[q]===a&&G.ctrl[q]===a&&q!==A.cap);C.gold=3000;const w=landDeal(a,c,[p],500);
  return !w&&player===c&&G.exileP===-1&&!G.over&&C.alive||JSON.stringify({w,player})`);

// ---- small-state prosperity, second pass: acceptance by earnings, ports of call, goods handled for others, fed armies, credit ----
scenario('route acceptance is judged by what the acceptor earns, not by its size; a last free slot is kept for a partner worth it',`${CM}
  G.routes=[];A.iq=B.iq=4;A.ledL={tax:8,civ:0};B.ledL={tax:600,civ:100};A.inc=10;B.inc=700;addRel(a,b,40);
  const smallTakesBig=routeAccepts(b,a).ok,bigTakesSmall=routeAccepts(a,b).ok;
  // fill all but one of the large partner's slots with routes that bring it far more
  const others=nations.filter(n=>n.alive&&n.id!==a&&n.id!==b).map(n=>n.id);const cap=routeCap(b);for(let i=0;i<cap-1;i++)G.routes.push({a:b,b:others[i],since:0,y:1000,y2:0});
  const lastSlot=routeAccepts(a,b);G.routes=[];
  return smallTakesBig&&bigTakesSmall&&!lastSlot.ok&&lastSlot.why==='it sees too little to gain'||JSON.stringify({smallTakesBig,bigTakesSmall,lastSlot})`);
scenario('ports of call: a commercial harbour on a sea lane takes part of its goods, unless its ruler has closed its borders to a partner; goods handled for others never include a nation own routes',`${CM}
  const coastOf=id=>mine(id).filter(p=>M.pz[p]&&M.pz[p].length);
  const [P,Q,T]=nations.filter(n=>n.alive&&n.overlord<0&&coastOf(n.id).length&&!G.enemies[n.id].size);const u=P.id,v=Q.id,t=T.id;P.ledL={tax:100,civ:0};Q.ledL={tax:300,civ:20};
  const x=coastOf(u)[0],y=coastOf(v)[0],h=coastOf(t)[0];
  for(const p of [x,y,h])G.port[p]=1;G.type[h]=1;for(const p of mine(u))G.type[p]=0;portL=null;
  const lane=()=>({a:u,b:v,since:0,via:'sea',pv:[x,y],zs:[M.pz[x][0],M.pz[h][0],M.pz[y][0]],cost:1000,planAt:G.day});
  G.routes=[lane()];G.noTransit=null;tradeMonth();const got=G.tflow[h],hand=G.hand[t]||0,own=G.hand[u]||0;
  G.routes=[lane()];G.noTransit={[t]:new Set([u])};tradeMonth();const closed=G.tflow[h];G.noTransit=null;G.routes=[];
  return got>0&&hand>0&&own===0&&closed===0||JSON.stringify({got,hand,own,closed})`);
scenario('soldiers eat: at peace a hungry government stands troops down and recruits no more than the harvest feeds',`
  G.enemies[a]=new Set();recomputeEnemies&&recomputeEnemies();if(G.enemies[a].size)return 'war';
  const units=()=>G.divs.filter(d=>!d.dead&&d.nat===a).reduce((s,d)=>s+d.st.n,0);if(!units())mkArmy(a,A.cap,{inf:6});indexDivs(true);
  A.plan=null;A.gold=3000;A.food=0;A.fbal=-1;const u0=units();for(const _ of aiSteps(A));const u1=units();
  A.food=0;A.fbal=.01;A.gold=3000;A.inc=Math.max(A.inc,400);const q0=A.queue.length;for(const _ of aiSteps(A));const q1=A.queue.length;
  return u1<u0&&q1===q0||JSON.stringify({u0,u1,q0,q1})`);
scenario('credit: a borrower far stronger than its lender, and not its ally, is read as a greater risk (war between them cancels the debt)',`
  for(const d of G.divs)if(!d.dead&&d.nat===a)d.dead=true;_bn=null;mkArmy(b,B.cap,{inf:20,art:6});indexDivs(true);
  A.allies.delete(b);B.allies.delete(a);const stranger=creditRisk(a,b);A.allies.add(b);B.allies.add(a);const ally=creditRisk(a,b);A.allies.delete(b);B.allies.delete(a);
  return stranger>ally+.1||JSON.stringify({stranger,ally})`);
scenario('a government with idle wealth offers credit to a partner in need, on terms its own reading of the risk allows',`
  G.debts=[];A.gold=20000;A.exp=50;A.lendAt=null;A.pers=Object.assign({},persona(a),{greed:1});G.enemies[a]=new Set();
  A.allies.add(b);B.allies.add(a);addRel(a,b,60);B.gold=-300;B.inc=Math.max(80,B.inc);B.exp=B.inc;G.enemies[b]=new Set();
  aiLend(A);const ln=(G.debts||[]).find(x=>x.to===a&&x.from===b);
  return !!ln&&ln.kind==='loan'&&A.gold<20000||JSON.stringify({debts:G.debts,gold:A.gold})`);
scenario('civil war: a broad disaffected region rises against a state at war though the country as a whole is not in despair; at peace and solvent it does not',`
  let big=null,np=0;for(const n of nations){if(!n.alive||n.cap<0)continue;const k=(G.provsOf[n.id]||[]).filter(p=>owner[p]===n.id&&G.ctrl[p]===n.id).length;if(k>np){np=k;big=n}}
  if(!big||np<16)return 'no large state';G.sep=G.sep||new Float32Array(M.P);G.sepCool=G.sepCool||new Int32Array(M.P);G.auto=G.auto||new Uint8Array(M.P);const id=big.id,provs=(G.provsOf[id]||[]).filter(p=>owner[p]===id);G.ctrl[big.cap]=id;
  const dist=capDist(),order=provs.slice().sort((x,y)=>(dist[y]||0)-(dist[x]||0));let w=0;for(const p of provs)w+=G.pop[p];
  let dw=0;for(const p of provs)G.mor[p]=.9;for(const p of order){if(dw>=w*.45)break;G.mor[p]=.1;dw+=G.pop[p]}
  big.exh=0;big.gold=Math.max(500,big.inc*3);G.debts=[];big.cwAt=null;G.enemies[id]=new Set();const n0=nations.length;
  for(let i=0;i<300;i++)civilWarCheck(big);const calm=nations.length===n0&&big.cwAt==null;
  const foe=nations.find(x=>x.alive&&x.id!==id);G.enemies[id]=new Set([foe.id]);let tries=0;while(big.cwAt==null&&tries<300){tries++;civilWarCheck(big)}
  const rose=big.cwAt!=null&&nations.length>n0,R=nations[nations.length-1],took=rose?(G.provsOf[R.id]||[]).filter(p=>owner[p]===R.id).length:0;
  return calm&&rose&&took>=4&&took<=Math.floor(np*.45)&&tries>1||JSON.stringify({calm,rose,took,np,tries})`);
// ---- viewing another nation's sphere ----
scenario('sphere viewer: another nation’s allies, subjects, overlord and organisation, then back to My Sphere; nothing in the game changes',SPHERE+`
  try{formAlliance(b,c);setSubject(d,b,'vassal');setSubject(f,b,'tributary');makeOrg('fed',a,[b]);G.fog=true;
    const snap=()=>JSON.stringify([nations.map(n=>[n.id,n.overlord,n.subType,[...n.allies],n.gold]),[...G.rel],G.orgs.map(o=>[o.lead,[...o.members]]),G.wars.length]);
    const before=snap(),seen=G.fog;spheres=[{id:b,k:0}];const S=scene();
    if(S.me!==b||S.fill[b]!==B.hex||S.fill[c]!==SPH.ally||S.fill[d]!==vas(B)||S.trib[f]!==B.hex||S.fill[a]!==neu||S.org[a]!==0||S.org[b]!==0||S.org[c]!==-1)return 'view '+JSON.stringify([S.me,S.fill[b],S.fill[c],S.fill[d],S.org[a],S.org[b]]);
    if(sphereOrgIndex().size!==2||before!==snap()||G.fog!==seen||player!==a)return 'changed';
    const k=sphereSig();formAlliance(b,A.id===b?c:[...nations].find(n=>n.alive&&![a,b,c,d,f].includes(n.id)&&n.overlord<0).id);if(sphereSig()===k)return 'sig';
    spheres=[{id:d,k:0}];const T=scene();if(T.me!==d||T.fill[b]!==B.hex||T.fill[f]===undefined||sphereInfo().role.get(b)!=='overlord'||sphereInfo().role.get(f)!=='fellow')return 'subject view';
    spheres=[];const U=scene();if(U.me!==a||U.fill[a]!==A.hex||U.fill[c]!==neu||U.org[b]!==0)return 'return';
    spheres=[{id:b,k:0}];mode='war';if(sphereWho()!==a)return 'war mode stays the player';
    mode='sphere';nations[b].alive=false;const ok=sphereWho()===a;nations[b].alive=true;return ok||'dead'}finally{mode=old;G.orgs=[];spheres=[]}`);

scenario('several spheres: distinct colours, subject shades, grey allies named by who they are allied with, organisations kept; add, remove and return; one sphere looks as before',SPHERE+`
  try{formAlliance(a,c);formAlliance(b,c);setSubject(d,b,'vassal');setSubject(f,b,'tributary');makeOrg('fed',a,[b]);
    const snap=()=>JSON.stringify([nations.map(n=>[n.overlord,n.subType,[...n.allies]]),[...G.rel],G.wars.length]);
    const own=JSON.stringify(scene().nat);for(const n of nations.filter(n=>n.alive&&n.id!==a).slice(0,20))addSphere(n.id);
    if(spheres.length!==21||new Set(spheres.map(s=>sphColour(s.k))).size!==21||!spheres.every(s=>/^#[0-9a-f]{6}$/i.test(sphColour(s.k))))return 'cap '+spheres.length;spheres=[];addSphere(b);const S=scene(),ca=SPHC[0],cb=SPHC[1];
    if(spheres.length!==2||S.me!==-1||S.heads.join()!==a+','+b||S.fill[a]!==ca||S.fill[b]!==cb||ca===cb)return 'heads '+JSON.stringify([S.heads,S.fill[a],S.fill[b]]);
    if(S.over[c]||S.fill[c]!==SPH.ally||S.fill[d]===neu||S.fill[d]===cb||S.trib[f]!==cb||S.orgs.length!==1||S.org[a]!==0||S.org[b]!==0||sphereOrgIndex().size!==2)return 'ties '+JSON.stringify([S.over[c],S.fill[c],S.fill[d],S.trib[f]]);
    const tag=id=>(sphereTags().get(id)||[]).map(x=>x.id).join();if(tag(c)!==a+','+b||tag(a)!==''||tag(d)!=='')return 'tags '+tag(c);
    formAlliance(a,b);const V=scene();if(V.fill[a]!==ca||V.fill[b]!==cb||V.over[a]||V.over[b]||tag(a)!==b+''||tag(b)!==a+'')return 'shown allies '+JSON.stringify([tag(a),tag(b),V.over[a]]);cutAlliance(a,b);
    const k=sphereSig();cutAlliance(b,c);if(sphereSig()===k||tag(c)!==a+'')return 'change';formAlliance(b,c);
    const mid=snap();removeSphere(a);const T=scene();if(spheres.length!==1||T.me!==b||T.heads||T.fill[b]!==B.hex||T.fill[c]!==SPH.ally||T.over.some(x=>x))return 'one';
    addSphere(a);removeSphere(b);if(spheres.length||JSON.stringify(scene().nat)!==own)return 'own '+spheres.length;
    return snap()===mid||'changed'}finally{mode=old;G.orgs=[];spheres=[]}`);

scenario('unions map: each federation and confederation is filled in one colour, subjects of members paler or striped, others muted; nothing changes',SPHERE+`
  try{mode='unions';makeOrg('fed',a,[b]);makeOrg('conf',c,[d]);setSubject(f,b,'vassal');unionPick=null;const first=scene();if(first.orgs.length!==1||first.fill[a]!==orgColour(orgOf(a))||first.fill[c]!==neu)return 'default';unionPick=G.orgs.map(o=>o.id);const snap=()=>JSON.stringify([nations.map(n=>[n.overlord,[...n.allies]]),[...G.rel],G.orgs.map(o=>[o.lead,[...o.members]])]),before=snap();
    const S=scene(),ca=orgColour(orgOf(a)),cc=orgColour(orgOf(c));
    if(S.fill[a]!==ca||S.fill[b]!==ca||S.fill[c]!==cc||S.fill[d]!==cc||S.fill[f]===neu||S.fill[f]===ca||S.orgs.length!==2||S.org[a]!==S.org[b]||S.org[a]===S.org[c])return JSON.stringify([S.fill[a],S.fill[b],S.fill[c],S.fill[d],S.fill[f]]);
    if(!nations.every(n=>!n.alive||[a,b,c,d,f].includes(n.id)||S.fill[n.id]===neu))return 'others';
    const k=unionSig();unionLegend();if(snap()!==before)return 'changed';leaveOrg(d,orgOf(d),'test',true);return unionSig()!==k}finally{mode=old;G.orgs=[];unionPick=null}`);

scenario('unions map: any number of unions picked, each with its members subjects and allies but not their overlords; a subject in another shown union keeps its colour under stripes',SPHERE+`
  try{mode='unions';unionPick=[];makeOrg('fed',a,[b]);makeOrg('conf',c,[d]);setSubject(c,a,'tributary');setSubject(f,b,'protectorate');const o1=orgOf(a),o2=orgOf(c),c1=orgColour(o1),c2=orgColour(o2);
    let S=scene();if(S.orgs.length)return 'none picked';
    unionPick=[o1.id];S=scene();if(S.orgs.length!==1||S.fill[a]!==c1||S.fill[c]===c2||S.trib[c]!==c1||S.fill[d]===c2||S.prot[f]!==c1||unionTags())return 'one '+JSON.stringify([S.fill[c],S.fill[d],S.prot[f]]);
    unionPick=[o1.id,o2.id];S=scene();if(S.orgs.length!==2||S.fill[c]!==c2||String(S.over[c])!==c1||S.fill[a]!==c1)return 'two '+JSON.stringify([S.fill[c],S.over[c],S.over[a]]);
    const x=nations.find(n=>n.alive&&![a,b,c,d,f].includes(n.id)).id;nations[a].allies.add(x);nations[d].allies.add(x);nations[x].allies.add(a);nations[x].allies.add(d);
    S=scene();const tag=(unionTags().get(x)||[]).map(e=>e.id).join();if(S.fill[x]!==SPH.ally||tag!==o1.id+','+o2.id)return 'ally '+S.fill[x]+' '+tag;
    if(S.over[a])return 'overlord striped';const y=nations.find(n=>n.alive&&![a,b,c,d,f,x].includes(n.id)).id;setSubject(b,y,'tributary');if(scene().fill[y]!==neu)return 'overlord shown';
    unionPick=[999999];return scene().orgs.length===0}finally{mode=old;G.orgs=[];unionPick=null}`);

// ---- allies of both sides ----
// a attacks b; c is allied with both
const TORN=`
  for(const n of nations){n.allies.clear();n.mem={};n.ae=0;n.guar=null;n.aS={};n.gold=500;n.exh=0;n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5}}guarV++;
  G.orgs=[];G.wars=[];G.coal=[];G.mercs=[];recomputeEnemies();player=-1;G.day=4000;for(const x of [a,b,c,d,f])for(const y of [a,b,c,d,f])if(x!==y)G.rel.set(rk(x,y),20);
  const ally=(x,y,days=1800)=>{nations[x].allies.add(y);nations[y].allies.add(x);nations[x].aS[y]=nations[y].aS[x]=G.day-days};
  ally(a,c);ally(b,c);G.rel.set(rk(a,c),45);G.rel.set(rk(b,c),45);
  const side=w=>w.def.has(c)?'defend':w.att.has(c)?'attack':'neutral';
  const apart=()=>nations.every(n=>[...n.allies].every(y=>!atWar(n.id,y)))&&warInvariants().length===0;`;
scenario('mutual ally: an unprovoked attack is ordinarily answered by defending; the alliance with the attacker ends',TORN+`
  const w=declareWar(a,b);return side(w)==='defend'&&C.allies.has(b)&&!C.allies.has(a)&&!A.allies.has(c)&&apart()||side(w)`);
scenario('mutual ally: exhaustion and other commitments give neutrality; a sound alliance survives it, refusal costs more than refusing an attack, and no second call follows',TORN+`
  C.exh=.7;C.gold=-10;const rb=rel(b,c),ra=rel(a,c);G.rel.set(rk(b,c),70);const w=declareWar(a,b);
  return side(w)==='neutral'&&C.allies.has(a)&&C.allies.has(b)&&rel(b,c)<=50&&rel(b,c)>=45&&rel(a,c)===ra-5&&grievance(b,c)>grievance(a,c)&&remembers(b,c,'abandoned',10)===1&&apart()||JSON.stringify([side(w),[...C.allies],rel(b,c),rel(a,c)])`);
scenario('mutual ally: neutrality ends a tie that was already weak',TORN+`
  C.exh=.7;C.gold=-10;G.rel.set(rk(b,c),15);const w=declareWar(a,b);
  return side(w)==='neutral'&&!C.allies.has(b)&&C.allies.has(a)||JSON.stringify([side(w),[...C.allies]])`);
scenario('mutual ally: a partner that repeatedly betrayed it may be opposed, with the attacker’s alliance kept and the other ended',TORN+`
  memo(c,b,'betrayed',-50);memo(c,b,'abandoned',-40);G.rel.set(rk(b,c),-5);C.pers.honour=.3;const w=declareWar(a,b);
  return side(w)==='attack'&&C.allies.has(a)&&!C.allies.has(b)&&rel(b,c)<=-60&&grievance(b,c)>0&&apart()||JSON.stringify([side(w),rel(b,c),[...C.allies]])`);
scenario('mutual ally: an expanding partner and a just cause can outweigh a weak sense of honour, but not a strong one',TORN+`
  const q=[...neighbours(c)].includes(b);B.ae=14;G.cb=new Map([[a*4096+b,G.day+90]]);C.pers.honour=.05;C.pers.ambition=.8;G.rel.set(rk(b,c),0);memo(c,b,'coerced',-30);
  const low=conflictScores({att:new Set([a]),def:new Set([b])},c,a,[b],true);C.pers.honour=.95;const high=conflictScores({att:new Set([a]),def:new Set([b])},c,a,[b],true);
  return low.attack>low.neutral&&low.attack>low.defend&&high.attack<Math.max(high.neutral,high.defend)||JSON.stringify([low,high])`);
scenario('mutual ally: different characters reach different decisions in the same circumstances',TORN+`
  C.exh=.35;const w={att:new Set([a]),def:new Set([b])},pick=()=>aiConflictChoice(w,c,a,[b],false,{defend:true,attack:true});
  C.pers.honour=.95;C.pers.caution=.1;const bold=pick();C.pers.honour=.05;C.pers.caution=.95;const wary=pick();
  return bold==='defend'&&wary==='neutral'||bold+'/'+wary`);
scenario('mutual ally: the player is offered every legal course, and breaking a tie while the question waits changes no consequence',TORN+`
  player=c;const w=declareWar(a,b);const ties=tiesOf(c,[b]),can=conflictOptions(w,c,a,b,b,[b]);
  if(w.att.has(c)||w.def.has(c)||!can.defend||!can.attack||!C.allies.has(a)||!C.allies.has(b))return 'asked';
  cutAlliance(c,b);const r=rel(b,c);settleConflict(w,c,a,ties,false,can,'attack');recomputeEnemies();
  return w.att.has(c)&&!w.def.has(c)&&rel(b,c)===Math.max(-100,r-60)&&apart()||JSON.stringify([rel(b,c),r])`);
scenario('mutual ally: truces, subjects, a shared league and paid service limit the choices',TORN+`
  const w={att:new Set([a]),def:new Set([b])},can=()=>conflictOptions(w,c,a,b,b,[b]),j=x=>JSON.stringify(x);
  G.truce.set(rk(a,c),G.day+TRUCE_D);if(can().defend||!can().attack)return 'truce a '+j(can());G.truce.clear();
  G.truce.set(rk(b,c),G.day+TRUCE_D);if(!can().defend||can().attack)return 'truce b';G.truce.clear();
  makeOrg('conf',b,[c]);if(can().attack||!can().defend)return 'league';G.orgs=[];
  setSubject(c,d,'vassal');if(can().attack)return 'vassal';setSubject(c,-1,null);C.overlord=-1;
  G.mercs=[{prov:c,cli:b,foe:f,until:G.day+100}];const k=can();G.mercs=[];return !k.attack&&k.defend||'service '+j(k)`);
scenario('alliances: no route into a war leaves enemies allied; ordinary calls behave as before',TORN+`
  ally(d,b);ally(f,a);C.allies.clear();B.allies.delete(c);A.allies.delete(c);
  const w=declareWar(a,b);if(w.def.has(f)||w.att.has(d)||!apart())return 'ordinary';
  ally(c,d);w.att.add(c);if(w.def.has(d))ally(c,d);recomputeEnemies();return apart()&&(!w.def.has(d)||!C.allies.has(d))||'sweep'`);
scenario('saves: an alliance between nations at war in an older save is removed on load, and other alliances stay',TORN+`
  C.allies.clear();A.allies.clear();B.allies.clear();const w=declareWar(a,b,true,true);ally(a,b);ally(c,d);for(const f of MIGRATE)f(G.ver||1);
  return !A.allies.has(b)&&!B.allies.has(a)&&C.allies.has(d)`);

// the two-year campaign runs last: it changes shared state that later scenarios would inherit
scenario('fast lookups equal plain searches through two years of wars, subjects and collapses',PLAIN+`
  G.fog=true;player=-1;nations.forEach(n=>n.gold+=500);
  for(let i=0;i<730;i++){dayTick();
    // a collapse is part of what is checked; whether one happens by itself depends on the campaign, so one is caused here
    if(i===400&&!nations.some(n=>!n.alive)){const v=nations.filter(n=>n.alive&&neighbours(n.id).length).sort((x,y)=>G.provsOf[x.id].length-G.provsOf[y.id].length)[0];annex(neighbours(v.id)[0],v.id)}
    if(i%11===0){const e=agree();if(e){console.log(e,G.day);return false}}}
  const dead=nations.some(n=>!n.alive),subs=nations.some(n=>n.alive&&n.overlord>=0);if(!dead||!subs)console.log('coverage: dead',dead,'subjects',subs);
  return dead&&subs`);
// ---- debt-motivated war and mercenary contracts ----
scenario('debt war motive: a crushed debtor weighs its creditor, a comfortable one does not, and an honourable one resists',`
  A.pers=Object.assign({},persona(a),{greed:.6,ambition:.6,honour:.1,caution:.3});B.pers=persona(b);
  A.inc=100;A.gold=500;G.debts=[{from:a,to:b,left:1500,per:60,miss:0,since:0,kind:'loan',rate:.1}];
  const heavy=debtMotive(a,b);
  A.inc=1000;const light=debtMotive(a,b);A.inc=100;
  A.pers.honour=.95;const honest=debtMotive(a,b);A.pers.honour=.1;
  G.debts=[];const none=debtMotive(a,b);
  return heavy>0&&light===0&&none===0&&honest<heavy*.5||'h'+heavy+' l'+light+' n'+none+' o'+honest`);
scenario('debt war motive: a debt raises the score of a winnable war only, and the war cancels the debt',`
  A.pers=Object.assign({},persona(a),{greed:.6,ambition:.6,honour:.1,caution:.3});
  A.inc=100;A.gold=500;G.debts=[{from:a,to:b,left:1500,per:60,miss:0,since:0,kind:'loan',rate:.1}];
  const withD=coaConquest(a,b);G.debts=[];const without=coaConquest(a,b);
  if(withD&&without&&withD.score<=without.score)return 'score';
  G.debts=[{from:a,to:b,left:1500,per:60,miss:0,since:0,kind:'loan',rate:.1}];declareWar(a,b,true);debtMonth();
  return !G.debts.length`);
// ---- paid military service: contracts between governments ----
const MS=`for(const n of [A,B,C,D,F]){n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5};n.allies=new Set();n.guar=new Set();n.gold=3000;n.exp=20;n.inc=100;n.exh=0;n.mp=1e5}
  G.debts=[];G.mercs=[];player=nations.find(n=>n.alive&&![a,b,c,d,f].includes(n.id)).id;
  for(const [x,y] of [[a,c],[a,d],[b,c],[b,d]])G.truce.delete(rk(x,y));
  const W=declareWar(c,d,true,true);const gold=()=>[A,B,C,D,F].reduce((s,n)=>s+n.gold,0);`;
scenario('paid service: refused wherever the help is already owed or contradicts a commitment',`${MS}
  const no=(p,c2,foe)=>!!mercWhy(p,c2,foe);
  if(mercWhy(a,c,d)&&/reach/.test(mercQuote(a,c,d,12).why||''))return 'reach (map)';
  if(no(a,c,d)&&!mercQuote(a,c,d,12).ok&&mercWhy(a,c,d))return 'baseline '+mercWhy(a,c,d);
  A.allies.add(c);C.allies.add(a);const ally=no(a,c,d);A.allies.delete(c);C.allies.delete(a);
  A.guar.add(c);const gu=no(a,c,d);A.guar.delete(c);
  A.allies.add(d);D.allies.add(a);const foeAlly=no(a,c,d);A.allies.delete(d);D.allies.delete(a);
  const wrong=no(a,c,a)||no(a,a,d)||no(a,b,d); // client not at war with the foe
  G.truce.set(rk(a,d),G.day+100);const tr=no(a,c,d);G.truce.delete(rk(a,d));
  makeOrg('conf',a,[c]);const org=no(a,c,d);
  return (ally&&gu&&foeAlly&&wrong&&tr&&org)||JSON.stringify({ally,gu,foeAlly,wrong,tr,org})`);
scenario('paid service: signed terms move the money once, put the provider in the client war under its own command, and the books balance',`${MS}
  const g0=gold(),a0=A.gold,c0=C.gold,t={up:300,per:50,months:12};
  const e=mercSign(a,c,d,t);if(e)return 'sign '+e;
  if(A.gold!==a0+300||C.gold!==c0-300||gold()!==g0)return 'upfront';
  if(!(W.att.has(a)&&W.att.has(c))||!atWar(a,d)||atWar(a,c))return 'war side';
  if(mercSign(a,c,d,t)==null)return 'twice';
  for(let i=0;i<3;i++){G.day+=30;mercMonth()}
  if(A.gold!==a0+300+150||C.gold!==c0-300-150||gold()!==g0)return 'monthly '+A.gold+' '+C.gold;
  if(!(A.led.mercpay>0)||!(C.led.mercpay<0))return 'ledger';
  return G.mercs.length===1&&A.mp===1e5||'state'`);
scenario('paid service: the contract ends at its term, or when the client makes peace; the provider owes nothing and keeps what it was paid',`${MS}
  mercSign(a,c,d,{up:100,per:20,months:6});const a0=A.gold;for(let i=0;i<6;i++){G.day+=30;mercMonth()}
  if(G.mercs.length||A.gold-a0>20*6+1||trustOf(c,a)<=0&&remembers(c,a,'hired',9999)<1)return 'term '+G.mercs.length+' '+(A.gold-a0);
  return !G.debts.length&&(G.tally.mercDone||0)>=1||'term end'`);
scenario('paid service: when the client makes peace the contract ends, with nothing owed either way',`${MS}
  mercSign(a,c,d,{up:0,per:20,months:12});endHostilities(W,[c],[d],'peace');G.day+=30;mercMonth();
  return !G.mercs.length&&!G.debts.length&&(G.tally.mercDone||0)>=1||'peace'`);
scenario('paid service: a provider that leaves the war early refunds the unserved upfront with a penalty, as a debt, and gives the client a cause for war',`${MS}
  mercSign(a,c,d,{up:600,per:0,months:12});G.day+=90;endHostilities(W,[a],[d],'peace');mercMonth();
  const k=G.debts.find(x=>x.from===a&&x.to===c);if(G.mercs.length||!k)return 'no debt';
  const left=1-90/360,want=600*left+.25*600*left;
  return Math.abs(k.left-Math.round(want))<=1&&remembers(c,a,'breach',100)>0&&G.cb.get(c*4096+a)>G.day&&mercWhy(a,c,d)!=null||'breach '+k.left+' '+want`);
scenario('paid service: a client that stops paying breaches after three missed months, owes the arrears with a penalty, and cannot be hired by the same provider for two years',`${MS}
  mercSign(a,c,d,{up:0,per:40,months:12});C.gold=0;C.inc=0;C.exp=0;for(let i=0;i<3;i++){G.day+=30;mercMonth()}
  const k=G.debts.find(x=>x.from===c&&x.to===a);if(G.mercs.length||!k)return 'no breach '+G.mercs.length;
  return k.left>=120&&remembers(a,c,'breach',100)>0&&(G.mercCool[a*4096+c]||0)>G.day||'debt '+k.left`);
scenario('paid service: the computer prices a contract by odds and affordability, counters a low offer, refuses one that cannot be carried, and will not charge for a friend already bound to help',`${MS}
  const R0=reach;reach=()=>.9;try{
  A.pers.greed=.5;const q=mercQuote(a,c,d,12);if(!q.ok)return 'quote '+q.why;
  const cheap=mercReply(a,c,d,{up:0,per:1,months:12},'prov');
  const rich=mercReply(a,c,d,{up:Math.ceil(q.min*.5),per:Math.ceil(q.min*.6/12)+1,months:12},'prov');
  if(cheap.k==='accept')return 'cheap accepted';
  if(rich.k!=='accept'&&rich.k!=='counter'&&!q.doubt)return 'rich '+rich.k;
  C.gold=0;C.inc=0;const poor=mercReply(a,c,d,{up:5000,per:500,months:12},'prov');
  C.gold=3000;C.inc=100;
  A.exh=.6;const worn=mercReply(a,c,d,{up:Math.ceil(q.min),per:0,months:12},'prov');A.exh=0;
  if(worn.k!=='refuse')return 'worn';
  B.allies.add(c);C.allies.add(b);B.exh=0;const idle=idleAlly(c,d);B.allies.delete(c);C.allies.delete(b);
  return poor.k==='refuse'||poor.k==='counter'&&poor.terms.up<=C.gold*.6||'poor '+JSON.stringify(poor)
  }finally{reach=R0}`);
scenario('paid service: a weak computer client at war hires a stronger neighbour on its own initiative; nobody acts without a war, and the player is never charged unasked',`${MS}
  const R0=reach;reach=()=>.9;try{
  G.mercs=[];D.exh=0;for(const d2 of G.divs)if(d2.nat===c&&!d2.dead)killDiv(d2,'test');
  C.mercNo=null;const all=()=>nations.reduce((s,n)=>s+n.gold,0),before=all();aiMercHire(C);
  const signed=G.mercs.length;if(signed&&(!G.mercs[0].prov||G.mercs[0].cli!==c))return 'wrong';
  // no war, no contract
  endHostilities(W,[c],[d],'peace');G.mercs=[];C.mercNo=null;aiMercHire(C);aiMercOffer(A);
  return G.mercs.length===0&&Math.abs(all()-before)<1e-6&&signed===1||'signed '+signed+' drift '+(all()-before)
  }finally{reach=R0}`);
scenario('paid service: a contract survives a save and an old save without contracts loads',`${MS}
  mercSign(a,c,d,{up:100,per:25,months:12});
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  if(G.mercs.length!==1||G.mercs[0].per!==25)return 'lost';
  G.day+=30;mercMonth();if(G.mercs[0].miss!==0)return 'pay after load';
  delete G.mercs;mercMonth();if(mercsOf(a).length)return 'old save';
  return !mercSign(b,c,d,{up:0,per:5,months:6})&&G.mercs.length===1||'resign'`);

// ---- no interest: loans repay the principal only; older loans are converted ----
scenario('interest is gone: every term and risk class repays exactly the sum lent, and nothing is added for a restructure or a default',`${LN}
  A.allies.add(b);B.allies.add(a);addRel(a,b,50);A.gold=1e5;B.gold=100;B.inc=300;B.avgMor=.7;
  for(const y of LOAN_YEARS){const r=loanReply(a,b,1000,y);if(r.k!=='offer'||r.total!==1000||r.per!==Math.ceil(1000/(y*12))||'rate' in r)return 'offer '+y+JSON.stringify(r)}
  const r=loanReply(a,b,1000,10);G.debts=[];if(makeLoan(a,b,r))return 'make';const ln0=G.debts[0];if(ln0.left!==1000||ln0.rate!==undefined)return 'debt '+JSON.stringify(ln0);
  B.gold=1e6;let paid=0;for(let i=0;i<130&&G.debts.length;i++){const x=A.gold;debtMonth();paid+=A.gold-x}
  if(G.debts.length||Math.abs(paid-1000)>1e-6)return 'repaid '+paid;
  // a stretched debt keeps its principal; a defaulted loan is not inflated by any penalty
  G.debts=[];addDebt(b,a,1200);G.debts[0].kind='loan';const dt=G.debts[0];B.gold=-500;B.inc=20;B.exp=40;const o=restructReply(dt,'halve');if(o.k!=='offer'||o.left!==dt.left)return 'restructure surcharge';
  restructure(dt,o);if(dt.left!==1200)return 'left';B.gold=-1e5;B.inc=0;for(let i=0;i<8;i++)debtMonth();
  return !G.debts.length&&remembers(a,b,'default',100)>0||'default'`);
scenario('an old save with interest-bearing loans is converted: repayments so far count against the principal, none of the interest stays payable',`${LN}
  const mk=(amt,yrs,rate,months)=>{const total=Math.round(amt*(1+rate*yrs)),per=Math.ceil(total/(yrs*12));return {from:b,to:a,left:Math.max(0,total-per*months),per,miss:0,since:G.day-Math.round(months*30.44),kind:'loan',rate}};
  G.day=4000;const fresh=mk(1000,2,.1,0),mid=mk(1000,5,.08,20),late=mk(600,10,.06,100),rep={from:b,to:a,left:700,per:30,miss:0,since:0},fixed=Object.assign({},rep,{kind:'loan',rate:0,left:300,per:10});
  G.debts=[fresh,mid,late,rep,fixed];delete G.invs;
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;G.ver=3;migrateSave();indexDivs();
  const [f2,m2]=G.debts;if(!Array.isArray(G.invs)||G.ver!==SAVE_VER)return 'save fields';
  if(Math.abs(f2.left-1000)>6||f2.rate!==0)return 'fresh '+f2.left;      // nothing repaid: only the principal remains
  if(Math.abs(m2.left-520)>12||m2.left>mid.left)return 'mid '+m2.left;    // 480 repaid of 1000
  if(G.debts.some(d=>d.left>0&&d.kind==='loan'&&d.amt===600))return 'late debt should be cleared'; // 800 repaid of a 600 principal
  const rp=G.debts.find(d=>d.per===30),fx=G.debts.find(d=>d.per===10);
  if(!rp||rp.left!==700||!fx||fx.left!==300)return 'untouched';
  for(const d of G.debts)if(d.kind==='loan'&&d.rate)return 'rate remains';
  const before=JSON.stringify(G.debts);migrateLoans();return before===JSON.stringify(G.debts)||'not idempotent'`);
scenario('lending needs a reason: allies and partners in need are lent to, strangers and poor risks are not, and an idle treasury still lends',`${LN}
  const quiet=()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[]};quiet();
  A.gold=20000;A.exp=50;A.lendAt=null;B.gold=-300;B.inc=Math.max(80,B.inc);B.exp=B.inc;B.avgMor=.7;A.allies.delete(b);B.allies.delete(a);addRel(a,b,-rel(a,b));
  const stranger=loanReply(a,b,500,5);if(stranger.k!=='refuse')return 'stranger';
  A.allies.add(b);B.allies.add(a);addRel(a,b,60);const friend=loanReply(a,b,500,5);if(friend.k!=='offer'||!(friend.val>0))return 'friend '+JSON.stringify(friend);
  // trade partners and a neighbour in trouble count for something; a defaulter's history counts against
  A.allies.delete(b);B.allies.delete(a);addRel(a,b,-rel(a,b)+10);G.routes=[{a,b,open:true}];const partner=lendTies(a,b);G.routes=[];if(!(partner>lendTies(a,b)))return 'routes';
  memo(a,b,'default',-20);memo(a,b,'default',-20);const burned=creditRisk(a,b);G.enemies[b]=new Set();A.allies.add(b);B.allies.add(a);addRel(a,b,60);
  if(loanReply(a,b,500,5).k!=='refuse')return 'a defaulter is lent to again '+burned;A.mem={};
  A.pers=Object.assign({},persona(a),{greed:1});G.debts=[];aiLend(A);const ln=(G.debts||[]).find(x=>x.to===a&&x.from===b);
  return !!ln&&ln.left===ln.amt||JSON.stringify({debts:G.debts,burned})`);
// ---- foreign investment ----
const INV=`const quiet=()=>{for(const n of nations)G.enemies[n.id]=new Set();G.wars=[]};quiet();
  for(const n of [A,B,C,D,F]){n.iq=3;n.pers={ambition:.5,caution:.5,honour:.5,greed:.5,navalism:.5,vengeance:.5};n.allies=new Set();n.guar=new Set();n.exp=20;n.inc=100;n.exh=0;n.plan=null;n.avgMor=.7;n.gold=500}
  G.debts=[];G.invs=[];G.builds=[];G.mercs=[];G.routes=[];player=-1;
  for(const x of [a,b,c])for(const p of G.provsOf[x]){if(owner[p]===x){G.civ[p]=0;G.mil[p]=0;G.mor[p]=.8;G.ctrl[p]=x}}
  {const ps=G.provsOf[b].filter(p=>owner[p]===b).sort((x,y)=>slotsOf(y)-slotsOf(x));for(let i=0;i<Math.min(6,ps.length);i++)G.civ[ps[i]]=1} // the host has some industry of its own
  addRel(a,b,40);addRel(a,c,20);
  const fin=()=>{for(const x of G.builds)x.days=0;dayTick()};
  const mk=(I,h,sh,yrs)=>{const q=invQuote(I,h,1);if(q.why.length)throw new Error('mk '+q.why);const e=invMake(I,h,{cost:q.cost,share:sh||.5,yrs:yrs||10,sites:q.sites});if(e)throw new Error(e);fin();const s=G.invs.filter(x=>x.inv===I&&x.host===h).pop();if(!s||s.st!=='run')throw new Error('not built');return s};`;
const INVT=body=>`const _ai=aiInvest;aiInvest=()=>{};try{${INV}\n${body}}finally{aiInvest=_ai}`;
scenario('investment: the investor pays through the host’s own construction queue and the claim starts when the factory is finished',INVT(`
  B.gold=50;A.gold=8000;for(const p of G.provsOf[a])if(owner[p]===a)G.civ[p]=slotsOf(p); // no room at home: capital goes abroad
  const q=invQuote(a,b,2);if(q.why.length)return 'quote '+q.why;const dl=invDeal(a,b,q,.3);if(!dl)return 'no deal '+JSON.stringify(q.rows);
  if(dl.share<INV_LO||dl.share>INV_HI)return 'share';const ga=A.gold,gb=B.gold;A.led={};B.led={};
  if(invMake(a,b,dl))return 'make';if(Math.abs(A.gold-(ga-dl.cost))>1e-9||B.gold!==gb||A.led.invest!==-dl.cost)return 'accounting';
  const sites=G.builds.filter(x=>x.inv!=null);if(sites.length!==dl.sites.length||!sites.every(x=>x.nat===b&&x.kind==='civ'&&x.days===BDAYS.civ))return 'builds';
  if(!G.invs.every(s=>s.st==='build'&&s.end===0&&s.host===b&&s.inv===a))return 'state';
  const ps=[...new Set(dl.sites)],civ0=ps.map(p=>G.civ[p]);fin();if(!G.invs.every(s=>s.st==='run'&&s.end>G.day+s.yrs*365-5))return 'not running';
  const civ1=ps.map(p=>G.civ[p]);if(civ1.reduce((x,y)=>x+y,0)-civ0.reduce((x,y)=>x+y,0)!==dl.sites.length)return 'factories';
  return owner[dl.sites[0]]===b&&A.led.invest===-dl.cost`));
scenario('investment: the investor’s share comes out of the factory’s own earnings and no gold is created; the treasury ledger balances',INVT(`
  A.gold=1e4;B.gold=1e3;const s=mk(a,b,.6,10),t=mk(a,b,.3,10);const p=s.p,e1=invEarn(b,s.p),e2=invEarn(b,t.p);
  B.civGold=1e6;A.led={};B.led={};const ga=A.gold,gb=B.gold;invMonth();
  const want=.6*e1+.3*e2,got=A.gold-ga;if(Math.abs(got-want)>1e-9)return 'share '+got+' vs '+want;
  if(Math.abs((B.gold-gb)+got)>1e-9)return 'host side';if(Math.abs(A.led.invret-got)>1e-9||Math.abs(B.led.invret+got)>1e-9)return 'ledger';
  if(Math.abs(s.got-.6*e1)>1e-9)return 'record';
  // the host's credit for its factories bounds what can be paid out of it
  B.civGold=0.5;const g1=A.gold;invMonth();if(A.gold-g1>0.5+1e-9)return 'beyond proceeds';B.civGold=0;const g2=A.gold;invMonth();if(A.gold!==g2)return 'paid from nothing';
  // a month of the whole economy: the investor's gain is exactly the host's loss, so the two together are unchanged by the settlement
  const tot=[a,b].reduce((x,i)=>x+nations[i].gold,0);B.civGold=1e6;invMonth();const tot2=[a,b].reduce((x,i)=>x+nations[i].gold,0);return Math.abs(tot-tot2)<1e-9`));
scenario('investment: occupation pays nothing, a changed owner or destruction loses the claim, war ends it, and a rival conqueror ends up the owner',INVT(`
  A.gold=1e5;B.civGold=1e6;let s=mk(a,b,.5,10);const ga=A.gold;G.ctrl[s.p]=c;invMonth();if(A.gold!==ga||!G.invs.includes(s))return 'occupied';
  G.ctrl[s.p]=b;invMonth();if(!(A.gold>ga))return 'resumes';
  owner[s.p]=c;G.ctrl[s.p]=c;invMonth();if(G.invs.includes(s)||(G.tally.invEnd_lost||0)<1)return 'changed owner';owner[s.p]=b;G.ctrl[s.p]=b;
  s=mk(a,b,.5,10);owner[s.p]=a;G.ctrl[s.p]=a;invMonth();if(G.invs.includes(s)||(G.tally.invEnd_won||0)<1)return 'investor takes it';owner[s.p]=b;G.ctrl[s.p]=b;
  s=mk(a,b,.5,10);G.civ[s.p]=0;invMonth();if(G.invs.includes(s)||(G.tally.invEnd_destroyed||0)<1)return 'destroyed';
  s=mk(a,b,.5,10);const base=G.civ[s.p];G.civ[s.p]=base+1;G.civ[s.p]--;invMonth();if(!G.invs.includes(s))return 'an intact factory lost'; // the host's own other factories do not cost the claim
  s=mk(a,b,.5,10);declareWar(a,b,true,true);invMonth();if(G.invs.includes(s)||(G.tally.invEnd_seized||0)<1||remembers(a,b,'seized',100)<1)return 'war';
  G.wars=[];quiet();s=mk(a,b,.5,10);B.alive=false;invMonth();B.alive=true;if(G.invs.includes(s))return 'host gone';
  s=mk(a,b,.5,10);const g=G.civ[s.p];s.end=G.day-1;const gb=B.gold;invMonth();return !G.invs.includes(s)&&G.civ[s.p]===g&&(G.tally.invEnd_done||0)>=1&&B.gold===gb`));
scenario('investment can be profitable, unprofitable or lost altogether, depending on terms and what happens to the factory',INVT(`
  A.gold=1e6;B.civGold=1e9;const run=(sh,yrs)=>{const s=mk(a,b,sh,yrs);for(let i=0;i<yrs*12;i++){G.day+=30;invMonth();if(!G.invs.includes(s))break}return s};
  const good=run(.8,20),bad=run(.2,5);if(!(good.got>good.cost*1.5))return 'good '+good.got+'/'+good.cost;if(!(bad.got<bad.cost*.7))return 'bad '+bad.got+'/'+bad.cost;
  const lost=mk(a,b,.8,20);for(let i=0;i<6;i++){G.day+=30;invMonth()}owner[lost.p]=c;invMonth();return !G.invs.includes(lost)&&lost.got<lost.cost`));
scenario('investment exploits: no self-investment, none with an enemy, shares and costs are bounded, a foreign stake cannot swamp a host, and a swap of stakes creates nothing',INVT(`
  if(!invQuote(a,a,1).why.length)return 'self';G.enemies[a]=new Set([b]);G.enemies[b]=new Set([a]);if(!invQuote(a,b,1).why.length)return 'enemy';quiet();
  A.gold=1e5;B.gold=50;const q=invQuote(a,b,1);const r0=invHostReply(a,b,1,20,.9);if(r0.k!=='refuse')return 'share too high';if(invHostReply(a,b,1,7,.4).k!=='refuse')return 'bad term';
  A.gold=5;if(!invMake(a,b,{cost:q.cost,share:.5,yrs:10,sites:q.sites}))return 'poor investor';A.gold=1e5;
  const hostMax=invHostReply(a,b,1,20,.8);if(hostMax.k==='accept'&&hostMax.r.max<.8-1e-9)return 'accepted beyond limit';
  // a host with few factories refuses to hand over more than its share of industry
  let n=0;for(let i=0;i<8&&!invGate(a,b);i++){const qq=invQuote(a,b,1);if(qq.why.length)break;invMake(a,b,{cost:qq.cost,share:.5,yrs:10,sites:qq.sites});n++}if(!invGate(a,b)||n>5)return 'swamp '+n;
  // stakes both ways between two friends: the only money that moves is construction and real earnings
  G.invs=[];G.builds=[];A.gold=1e4;B.gold=1e4;A.led={};B.led={};const tot=A.gold+B.gold;const s1=mk(a,b,.5,10),s2=mk(b,a,.5,10);const spent=s1.cost+s2.cost;B.civGold=1e6;A.civGold=1e6;
  const e=invEarn(b,s1.p)*.5+invEarn(a,s2.p)*.5;invMonth();return Math.abs((A.gold+B.gold)-(tot-spent))<1e-6&&Math.abs(A.led.invret+B.led.invret)<1e-9&&e>0`));
scenario('computer governments invest from genuine opportunity: a rich investor with no room at home finds a needy host; a flush host, a poor investor, a war or a hostile pair finds none',`
  ${INV}
  const full=n=>{for(const p of G.provsOf[n.id])if(owner[p]===n.id)G.civ[p]=slotsOf(p)};full(A);
  A.gold=20000;B.gold=-100;A.allies.add(b);B.allies.add(a);addRel(a,b,50);invMk=null;
  const none=()=>!G.invs.some(s=>s.inv===a);
  B.gold=1e5;invMk=null;aiInvest(A);if(!none())return 'flush host';B.gold=-100;A.gold=100;invMk=null;aiInvest(A);if(!none())return 'poor investor';A.gold=20000;
  G.enemies[a]=new Set([c]);G.enemies[c]=new Set([a]);A.gold=500;invMk=null;aiInvest(A);if(!none())return 'at war';quiet();A.gold=20000;
  addRel(a,b,-rel(a,b)-30);invMk=null;aiInvest(A);if(!none())return 'hostile';addRel(a,b,50+30);
  A.plan={stage:'prepare',kind:'conquest',t:b,obj:[B.cap],since:0};invMk=null;aiInvest(A);if(!none())return 'plotting';A.plan=null;
  invMk=null;aiInvest(A);const s=G.invs.find(x=>x.inv===a&&x.host===b);if(!s)return 'no deal';if(s.share<INV_LO||s.share>INV_HI||A.gold>=20000)return 'terms';
  // the same investor with plenty of unused factory space at home asks far more of a foreign stake
  for(const p of G.provsOf[a])if(owner[p]===a)G.civ[p]=0;const kFull=1.1+0,kFree=invHurdle(a,b,invFree(a));full(A);const kFull2=invHurdle(a,b,invFree(a));if(!(kFree>kFull2+.3))return 'domestic alternative '+kFree+'/'+kFull2;
  A.pers.caution=1;const cautious=invHurdle(a,b,0);A.pers.caution=0;const bold=invHurdle(a,b,0);if(!(cautious>bold))return 'caution';
  const calm=invRisk(a,b);G.enemies[b]=new Set([d]);G.enemies[d]=new Set([b]);const warRisk=invRisk(a,b);quiet();return warRisk>calm||JSON.stringify({calm,warRisk})`);
scenario('investment proposals to the player come from real opportunities and are not repeated',`
  ${INV}
  for(const p of G.provsOf[a])if(owner[p]===a)G.civ[p]=slotsOf(p);A.gold=20000;B.gold=-100;A.allies.add(b);B.allies.add(a);addRel(a,b,50);invMk=null;player=b;G.pending=false;
  invMk=null;aiInvest(A);if(!G.pending||A.invAsk?.[b]!==G.day)return 'no proposal';G.pending=false;modalQ=[];invMk=null;aiInvest(A);if(G.pending)return 'repeated';
  G.day+=600;invMk=null;invMk=null;aiInvest(A);return G.pending===true`);
scenario('investments and their construction survive saving and loading, and the stake still pays afterwards',INVT(`
  A.gold=1e5;const q=invQuote(a,b,2);invMake(a,b,{cost:q.cost,share:.4,yrs:10,sites:q.sites});const n0=G.invs.length;
  const r=unpackGraph(JSON.parse(JSON.stringify(packGraph({nations,G,owner,waste}))));nations=r.nations;G=r.G;owner=r.owner;waste=r.waste;migrateSave();indexDivs();
  if(G.invs.length!==n0||!G.invs.every(s=>s.st==='build')||!G.builds.every(x=>x.inv!=null&&G.invs.some(s=>s.id===x.inv)))return 'restored';
  const A2=nations[a],B2=nations[b];for(const x of G.builds)x.days=0;dayTick();if(!G.invs.every(s=>s.st==='run'))return 'not built after load';
  B2.civGold=1e6;const g=A2.gold;invMonth();return A2.gold>g&&G.invs.every(s=>s.got>0)`));
scenario('the foreign investors event gives a factory whose earnings are shared, not a slice of income',`
  const ev=EVENTS.find(e=>e.t==='Foreign investors');G.invs=[];const p=bigCity(A);G.civ[p]=0;G.mil[p]=0;const inc0=evm(A,'inc');
  ev.o[0][1](A);const s=G.invs[0];return !!s&&s.inv===-1&&s.host===a&&s.p===p&&G.civ[p]===1&&evm(A,'inc')===inc0&&s.share===.5&&s.end>G.day`);

// ---- capitulation leaves the terms to the victor ----
// b loses its capital and almost all of its people to a, and keeps the rest of its land unoccupied
const CP=`const cap=B.cap;const w=declareWar(a,b,true,true);G.divs=[];
  const rest=G.provsOf[b].filter(p=>p!==cap&&landP(p));if(rest.length<2)return 'map';
  for(const p of rest)G.pop[p]=300;G.pop[cap]=20000;
  for(const n of [A,B,C,D,F]){n.overlord=-1;n.pers={ambition:.5,caution:.5,honour:.5,greed:.3,navalism:.5,vengeance:.3};n.ae=0}
  const fall=()=>{G.ctrl[cap]=a;markCtrl();indexDivs(true);G.day=Math.ceil((G.day+1)/5)*5;checkCapitulation()};`;
scenario('capitulation does not end the war or move land: the player victor keeps fighting and decides',`${CP}
  player=a;const other=declareWar(c,d,true,true);fall();
  if(!B.capit||!atWar(a,b)||!G.wars.includes(w)||owner[cap]!==b||!rest.every(p=>owner[p]===b))return 'ended';
  // its army lays down its arms: the victor walks in, no battle, and it cannot attack the victor
  const q=rest.find(p=>[...M.nb[p]].some(r=>landP(r)&&owner[r]===b));if(q==null)return 'nb';const r=[...M.nb[q]].find(r=>landP(r)&&owner[r]===b);
  G.ctrl[r]=a;markCtrl();const mine=mkArmy(a,r,{inf:5}),theirs=mkArmy(b,q,{inf:30});indexDivs(true);theirs.path=[r];mine.path=[q];
  for(let i=0;i<200&&mine.prov!==q;i++){moveDivs();indexDivs(true);battleTick()}
  if(mine.prov!==q||G.ctrl[q]!==a||theirs.prov!==q||theirs.path.length||G.battles.some(x=>!x.over&&x.prov===q))return 'fight';
  return G.wars.includes(other)&&atWar(c,d)&&!!recruitErr(b,'inf',5)`);
scenario('a capitulated nation cannot refuse: complete annexation, including land not yet occupied, through the peace rules',`${CP}
  player=a;const other=declareWar(c,d,true,true);fall();const all=claimable(a,b);
  if(all.length!==rest.length+1)return 'pool '+all.length;
  if(!peaceAccepts(a,b,{provs:all})||!aiAccepts(a,b,{provs:all}))return 'refused';
  const x=talkAsk(a,b,{provs:all},a);if(x.k!=='accept'||!concludeAgreement(x.T).ok)return 'talk';
  return all.every(p=>owner[p]===a)&&!B.alive&&!B.capit&&!G.wars.includes(w)&&G.wars.includes(other)&&atWar(c,d)`);
scenario('terms for a capitulated nation stay mechanically valid: subject, gold within its means, no land held by a third party',`${CP}
  player=a;fall();B.gold=100;B.inc=50;const third=rest[0];G.ctrl[third]=c;declareWar(c,b,true,true);markCtrl();indexDivs(true);
  if(claimable(a,b).includes(third)||peaceAccepts(a,b,{provs:[third]}))return 'third';
  if(peaceAccepts(a,b,{gold:goldCap(b)+10})||!peaceAccepts(a,b,{gold:goldCap(b)}))return 'gold';
  if(!subjectFits(a,b,'tributary'))return 'reach';const g=A.gold,pay=goldCap(b);
  const r=makePeace(a,b,{sub:'tributary',gold:pay});
  return r.paid+r.owed===pay&&B.overlord===a&&owner[cap]===b&&!atWar(a,b)&&atWar(c,b)&&!B.capit`);
scenario('each victor settles for itself: one peace leaves the other victor at war and able to dictate, but not to claim unheld land again',`${CP}
  player=a;w.att.add(c);recomputeEnemies();const q=rest[0];G.ctrl[q]=c;G.pop[q]=2;fall();
  // c is a computer victor that does not lead: it settles at once, takes no more than it holds and imposes no subject tie
  if(atWar(c,b))return 'ai did not settle';
  if(rest.some(p=>p!==q&&owner[p]!==b)||owner[cap]!==b||B.overlord>=0)return 'took too much';
  if(!atWar(a,b)||!yielded(b,a)||!w.att.has(a)||!G.wars.includes(w))return 'player removed';
  return canDictate(a,b)&&peaceAccepts(a,b,{provs:[cap]})&&claimable(a,b).includes(rest[1])`);
scenario('a computer victor settles by its own character: a cautious one takes what it holds, an ambitious one more',`${CP}
  player=d;const snap=()=>{A.ae=0;return capitTerms(a,b)};B.capit={d:G.day,cap,to:[a],claimed:0};G.ctrl[cap]=a;markCtrl();indexDivs(true);
  A.pers={...A.pers,ambition:.2,greed:.2};const low=snap();A.pers={...A.pers,ambition:1,greed:.2,caution:.2};const high=snap();B.capit=null;
  if(!low.provs||!low.provs.includes(cap)||(high.provs||[]).length<low.provs.length)return JSON.stringify([low,high]);
  if(!((high.provs||[]).length>low.provs.length||high.sub||high.gold>0))return 'same '+JSON.stringify([low,high]);
  fall();return !atWar(a,b)&&!B.capit&&owner[cap]===a`);
scenario('the player own capitulation: computer victors impose their terms and the player leaves that war only',`${CP}
  player=b;const other=declareWar(c,b,true,true);const o2=declareWar(d,f,true,true);fall();
  const t=G.log.map(x=>x.text).join(' | ');
  // every enemy it surrendered to sets its terms; the war between two other nations goes on
  return !atWar(a,b)&&!atWar(c,b)&&owner[cap]===a&&!B.capit&&!G.wars.includes(other)&&G.wars.includes(o2)&&atWar(d,f)&&/capitulates/.test(t)&&/Peace between/.test(t)`);
scenario('an ally of the player settling with a capitulated enemy does not take the player out of the war',`${CP}
  player=c;w.att.add(c);recomputeEnemies();fall();
  return !atWar(a,b)&&atWar(c,b)&&w.att.has(c)&&G.wars.includes(w)&&canDictate(c,b)`);
scenario('a capitulated vassal can be given terms by its victor, and an overlord peace still binds the player',`${CP}
  player=a;setSubject(b,d,'protectorate',true);w.def.add(d);w.lead[1]=d;recomputeEnemies();fall();
  if(!B.capit||!canDictate(a,b))return 'no';
  B.capit=null;player=c;w.att.add(c);recomputeEnemies();setSubject(c,a,'vassal',true);makePeace(a,d,{});return !atWar(c,d)&&!atWar(a,b)`);
scenario('liberating the lost capital ends the capitulation; it also survives a save and load',`${CP}
  player=a;w.def.add(d);recomputeEnemies();fall();if(!B.capit)return 'no';
  const S=unpackGraph(JSON.parse(JSON.stringify(packGraph({n:nations[b]}))));if(JSON.stringify(S.n.capit)!==JSON.stringify(B.capit))return 'save';
  capture(cap,d,a);return !B.capit&&!atWar(G.ctrl[cap],b)&&atWar(a,b)&&!stoodDown(b)`);

// ---- subjugating an overlord: each of its subjects is settled on its own ----
// W (a winner bordering many nations) and V, an overlord with a vassal S1, a protectorate S2 and a tributary S3, all neighbours of W
const HS=`G.divs=[];G.wars=[];G.truce.clear();for(const n of nations)G.enemies[n.id]=new Set();
  const big=nations.filter(n=>n.alive&&n.overlord<0&&G.provsOf[n.id].length>=3);
  const W=big.map(n=>[neighbours(n.id).filter(x=>big.includes(nations[x])).length,n]).sort((x,y)=>y[0]-x[0]||x[1].id-y[1].id)[0][1];
  const near=neighbours(W.id).filter(x=>big.includes(nations[x]));if(near.length<4)return 'map';
  const [V,S1,S2,S3]=near.map(x=>nations[x]),[W_,v,s1,s2,s3]=[W,V,S1,S2,S3].map(n=>n.id),wid=W.id;
  const mild={ambition:.5,caution:.5,honour:.5,greed:.3,navalism:.5,vengeance:.3};
  for(const n of [W,V,S1,S2,S3]){n.pers={...mild};n.ae=0;n.allies=new Set();n.mem={};n.inc=50;n.eff=0}
  player=big.find(n=>![wid,v,s1,s2,s3].includes(n.id)).id;
  const tie=()=>{G.wars=[];G.truce.clear();for(const n of [W,V,S1,S2,S3]){freeSubject(n.id);n.capit=null}recomputeEnemies();
    setSubject(s1,v,'vassal');setSubject(s2,v,'protectorate');setSubject(s3,v,'tributary')};
  const war=()=>declareWar(wid,v,true,true,'force');
  const yieldTo=(...ids)=>{for(const x of ids)nations[x].capit={d:G.day,cap:nations[x].cap,to:[wid],claimed:0}};
  const flat=()=>nations.every(n=>!n.alive||n.overlord<0||nations[n.overlord].overlord<0);
  const keen=x=>{addRel(x,wid,200);nations[x].loy=0;nations[x].pers={...mild,ambition:0,honour:0};if(!G.divs.some(d=>d.nat===wid)){mkArmy(wid,W.cap,{inf:80});indexDivs(true)}};
  const sour=x=>{addRel(x,wid,-200);memo(x,wid,'attacked',-200);nations[x].loy=100;nations[x].pers={...mild,ambition:1,honour:1}};
  tie();`;
scenario('mixed settlement: every combination of vassal, protectorate, tributary and release can be dictated over an overlord',`${HS}
  player=wid;let seen=0;const opts=['','vassal','protectorate','tributary'];
  for(const k1 of opts)for(const k2 of opts)for(const k3 of opts){tie();war();yieldTo(v,s1,s2);nations[s3].capit=null;
    // the tributary stayed out of the war: it is taken into it so that it too has capitulated and has no say
    G.wars[0].def.add(s3);recomputeEnemies();yieldTo(s3);
    const subs={};if(k1)subs[s1]=k1;if(k2)subs[s2]=k2;if(k3)subs[s3]=k3;const t={sub:'vassal',subs};
    if(capitBad(wid,v,t))return 'bad '+capitBad(wid,v,t);
    if(!makePeace(wid,v,t))return 'no peace';
    if(V.overlord!==wid||V.subType!=='vassal'||subjectsOf(v).length||!flat())return 'loser '+[k1,k2,k3];
    for(const [x,k] of [[S1,k1],[S2,k2],[S3,k3]])if(k?(x.overlord!==wid||x.subType!==k):x.overlord!==-1)return 'subject '+[k1,k2,k3]+' '+x.overlord+x.subType;
    // those bound to the loser, and any that passes over, stop fighting; a released tributary that fought on its own account does not
    if([v,s1,s2].some(x=>atWar(wid,x))||atWar(wid,s3)!==!k3)return 'war '+[k1,k2,k3];seen++}
  return seen===64`);
scenario('nothing is inherited unless chosen: an unnamed subject goes free and a bound one is covered by the peace',`${HS}
  war();if(!atWar(wid,s1)||!atWar(wid,s2)||atWar(wid,s3))return 'war';yieldTo(v);player=wid;
  for(const k of SUB_KINDS)if(capitBad(wid,v,{sub:k}))return k+': '+capitBad(wid,v,{sub:k});
  makePeace(wid,v,{sub:'protectorate'});
  return V.overlord===wid&&[S1,S2,S3].every(x=>x.overlord===-1)&&![s1,s2].some(x=>atWar(wid,x))&&flat()&&/becomes independent/.test(G.log.map(x=>x.text).join())`);
scenario('consent: an undefeated subject that refuses becomes independent, a willing one passes over, a capitulated one has no say',`${HS}
  war();yieldTo(v);sour(s3);keen(s1);
  if(handoverView(wid,v,s3,'vassal').ok)return 'sour agreed';
  if(!handoverView(wid,v,s1,'tributary').ok)return 'keen refused';
  const t={sub:'vassal',subs:{[s3]:'vassal',[s1]:'tributary'}};if(capitBad(wid,v,t))return 'refusal must not block the peace';
  makePeace(wid,v,t);
  if(S3.overlord!==-1||S1.overlord!==wid||S1.subType!=='tributary')return 'fate '+[S3.overlord,S1.overlord,S1.subType];
  tie();war();sour(s2);yieldTo(v,s2);const p=handoverView(wid,v,s2,'vassal');if(!p.ok||!p.forced)return 'not forced';
  makePeace(wid,v,{sub:'vassal',subs:{[s2]:'vassal'}});return S2.overlord===wid&&S2.subType==='vassal'`);
scenario('one level of overlords only, and every restriction is named',`${HS}
  war();yieldTo(v);const X=big.find(n=>![wid,v,s1,s2,s3,player].includes(n.id));
  const far=nations.find(n=>n.alive&&n.overlord<0&&![wid,v,player,X.id].includes(n.id)&&reach(wid,n.id)<SUB_REACH.tributary);if(!far)return 'no far nation';
  freeSubject(s3);setSubject(far.id,v,'tributary');
  if(!/too far from/.test(handoverBlock(wid,v,far.id,'tributary'))||!/too far/.test(capitBad(wid,v,{sub:'vassal',subs:{[far.id]:'tributary'}})))return 'far';
  freeSubject(far.id);setSubject(wid,X.id,'tributary');
  const why=tieBlock(wid,v,'vassal');if(!why.includes('is itself a tributary of '+X.name))return why;
  if(capitBad(wid,v,{sub:'vassal'})!==why||peaceVerdict(wid,v,{sub:'vassal'}).ok)return 'capit';
  makePeace(wid,v,{sub:'vassal',subs:{[s1]:'vassal'}});
  if(V.overlord!==-1||S1.overlord!==v||!flat())return 'nested';
  freeSubject(wid);setSubject(v,X.id,'vassal');return tieBlock(wid,v,'vassal').includes('already has an overlord, '+X.name)`);
scenario('negotiated peace: a subject concession raises the price only when it would be taken, and counter-offers stay within budget',`${HS}
  war();keen(s1);sour(s3);const pop=G.pop.slice();
  const base=peaceCost(wid,v,{sub:'vassal'}),more=peaceCost(wid,v,{sub:'vassal',subs:{[s1]:'tributary'}}),none=peaceCost(wid,v,{sub:'vassal',subs:{[s3]:'vassal'}});
  if(!(more>base+5)||Math.abs(none-base)>1e-9)return [base,more,none].join();
  if(Math.abs(peaceCost(wid,v,{subs:{[s1]:'vassal'}}))>1e-9)return 'subjects priced without the tie';
  if(normTerms(wid,v,{sub:'vassal',subs:{[wid]:'vassal'}}).subs||normTerms(wid,v,{subs:{[s1]:'vassal'}}).subs)return 'norm';
  const prop={provs:[],sub:'vassal',gold:0,subs:{[s1]:'tributary'}},S={...stanceOf(wid,v),redSub:false};
  const low=composeBase(wid,v,base+1,prop,S),high=composeBase(wid,v,more+1,prop,S);
  if(low.sub!=='vassal'||low.subs||!high.subs||high.subs[s1]!=='tributary'||peaceCost(wid,v,low)>base+1||peaceCost(wid,v,high)>more+1)return JSON.stringify([low,high]);
  if(!/passes to/.test(describeTerms(wid,v,high)))return 'words';
  // an agreement in principle carries the choice through to the treaty, including a save and load on the way
  player=v;const t=normTerms(wid,v,prop),T=talkGet(wid,v,true);T.agr={g:wid,l:v,t,by:wid,d:G.day,u:G.day+90,s:{ca:capCtl(wid),cb:capCtl(v)}};
  G.talks=unpackGraph(JSON.parse(JSON.stringify(packGraph({t:G.talks})))).t;
  const r=concludeAgreement(talkGet(wid,v));if(!r.ok)return r.why;
  return V.overlord===wid&&S1.overlord===wid&&S1.subType==='tributary'&&S2.overlord===-1&&S3.overlord===-1`);
scenario('offering to become a subject settles your own subjects too',`${HS}
  freeSubject(s1);freeSubject(s2);freeSubject(s3);
  // what passes has to be within the new overlord's own reach: take a neighbour of the winner that the other side can reach too
  const X=big.find(n=>![wid,v,player].includes(n.id)&&neighbours(wid).includes(n.id)&&reach(v,n.id)>=SUB_REACH.vassal);if(!X)return 'no reachable';const x=X.id,kind='protectorate';
  freeSubject(x);setSubject(x,wid,'vassal');war();if(!atWar(x,v))return 'follow';
  X.capit={d:G.day,cap:X.cap,to:[v],claimed:0};
  const t={rsub:'vassal',rsubs:{[x]:kind}};if(validTerms(wid,v,normTerms(wid,v,t)))return validTerms(wid,v,normTerms(wid,v,t));
  if(!makePeace(wid,v,t))return 'no peace';
  return W.overlord===v&&X.overlord===v&&X.subType===kind&&flat()&&!atWar(v,x)||JSON.stringify([kind,X.overlord,X.subType])`);
scenario('diplomacy no longer refuses an overlord; its subjects pass or go free and none stays beneath it',`${HS}
  keen(s3);if(/no subjects/.test(pactBlock(v,wid,'protectorate')||'')||pactBlock(v,wid,'protectorate'))return pactBlock(v,wid,'protectorate');
  if(!acceptProtection(v,wid,'protectorate',{[s3]:'tributary'}))return 'refused';
  if(V.overlord!==wid||S3.overlord!==wid||S3.subType!=='tributary'||S1.overlord!==-1||S2.overlord!==-1||!flat())return 'request';
  tie();if(!acceptSubjectDemand(wid,v,'vassal'))return 'demand';return V.overlord===wid&&!subjectsOf(v).length&&flat()`);
scenario('the player is never passed on without being asked',`${HS}
  const show=modal;let acts;try{modal=(title,body,b)=>acts=b;
    for(const yes of [false,true]){tie();player=s1;G.pending=false;acts=null;keen(s1);
      if(!becomeSubject(v,wid,'vassal','demand',{[s1]:'vassal'}))return 'no';
      if(nations[s1].overlord!==-1||!acts||!G.pending)return 'asked '+nations[s1].overlord;
      acts[yes?1:0][1]();if(G.pending||nations[s1].overlord!==(yes?wid:-1))return 'answer '+yes+' '+nations[s1].overlord}
  }finally{modal=show}
  return flat()`);
scenario('computer victors choose subject by subject from their character and what they can govern, with no quota',`${HS}
  war();G.wars[0].def.add(s3);recomputeEnemies();yieldTo(v,s1,s2,s3);for(const x of [S1,S2,S3])x.inc=15;
  const n=o=>o?Object.keys(o).length:0,set=(p,eff)=>{W.pers={...mild,...p};W.eff=eff};
  set({ambition:0,honour:1,caution:1,greed:0},0);const meek=handoverPick(wid,v,'vassal');
  set({ambition:1,honour:0,caution:0,greed:1},0);const bold=handoverPick(wid,v,'vassal');
  set({ambition:.8,honour:.3,caution:.8,greed:.5},RULES.capEff*3);const stretched=handoverPick(wid,v,'vassal');
  if(n(meek)!==0||n(bold)<2)return JSON.stringify([meek,bold]);
  const lords=o=>Object.values(o||{}).filter(k=>k==='vassal').length;if(lords(stretched)>=Math.max(1,lords(bold)))return 'stretched '+JSON.stringify([bold,stretched]);
  set({ambition:1,honour:0,caution:0,greed:.2},0);const t=capitTerms(wid,v);if(t.sub!=='vassal'||!t.subs||capitBad(wid,v,t))return JSON.stringify(t);
  aiSettle(wid,v);return V.overlord===wid&&flat()&&Object.entries(t.subs).every(([x,k])=>nations[x].overlord===wid&&nations[x].subType===k)&&[s1,s2,s3].filter(x=>!t.subs[x]).every(x=>nations[x].overlord===-1)`);

scenario('a subject cannot create a subject of its own by releasing land, but can still free it',`
  G.wars=[];for(const n of nations)G.enemies[n.id]=new Set();G.relAt=null;setSubject(a,b,'tributary');
  const p=G.provsOf[a].find(q=>q!==A.cap&&landP(q)&&!releaseWhy(a,q));if(p==null)return 'map';const n=nations.length;
  const no=releaseProvince(a,p,'vassal',true);if(!no||!no.includes('is itself a tributary of '+B.name)||nations.length!==n)return String(no);
  return !releaseProvince(a,p,'free',true)&&nations.length===n+1&&nations[n].overlord===-1`);
/* ---- foreign subject transfer through peace ---- */
// a victor x, an overlord y beside it and y's vassal s beside x; x is the player so no computer victor settles on its own
const XFER=`
  const free=nations.filter(n=>n.alive&&n.overlord<0&&!subjectsOf(n.id).length&&(G.provsOf[n.id]||[]).length>3).map(n=>n.id);
  let x=-1,y=-1,s=-1;
  for(const i of free){const near=neighbours(i).filter(j=>free.includes(j)&&reach(i,j)>=.6);if(near.length>=2){x=i;y=near[0];s=near[1];break}}
  if(x<0)return 'no trio';
  player=x;const X=nations[x],Y=nations[y],S=nations[s];
  if(setSubject(s,y,'vassal'))return 'setup';
  const strong=()=>{for(let k=0;k<6;k++)mkArmy(x,X.cap,{inf:20});indexDivs(true)};
  const occupy=n=>{for(const p of G.provsOf[n])if(landP(p))G.ctrl[p]=x;markCtrl();G.ctrlV=(G.ctrlV||0)+1;indexDivs(true)};
`;
scenario('beating a subject’s army does not hand it over, and an unbeaten overlord will not give it up',XFER+`
  declareWar(x,y,true,true);const q=G.provsOf[s].find(p=>p!==S.cap);if(q!=null){G.ctrl[q]=x;markCtrl()}
  const t={xfer:{[s]:'vassal'}};
  return !atWar(x,y)?'war':peaceCost(x,y,t)>0&&!peaceAccepts(x,y,t)&&S.overlord===y&&
    subBlock(x,s,{sub:'vassal'}).includes('already has an overlord')`);
scenario('a capitulated overlord loses a vassal to the victor, with consequences',XFER+`
  strong();declareWar(x,y,true,true);occupy(y);occupy(s);
  memo(y,x,'agreement',40);const t0=trustOf(y,x),ae=X.ae,r0=rel(x,y);
  Y.capit={d:G.day,cap:Y.cap,to:[x],claimed:0};S.capit={d:G.day,cap:S.cap,to:[x],claimed:0};
  if(capitBad(x,y,{xfer:{[s]:'protectorate'}}))return capitBad(x,y,{xfer:{[s]:'protectorate'}});
  if(!makePeace(x,y,{xfer:{[s]:'protectorate'}}))return 'no peace';
  return S.overlord===x&&S.subType==='protectorate'&&Y.alive&&Y.overlord<0&&!subjectsOf(y).length&&S.prevLord===y&&
    !atWar(x,y)&&!atWar(x,s)&&grievance(y,x)>20&&trustOf(y,x)<t0&&rel(x,y)<r0&&X.ae>ae&&S.loy>=15&&S.loy<=50`);
scenario('only the leading victor decides what becomes of the subjects',XFER+`
  const z=free.find(i=>i!==x&&i!==y&&i!==s);declareWar(x,y,true,true);const w=warOf(x,y);w.att.add(z);recomputeEnemies();
  for(const p of G.provsOf[y])if(landP(p))G.ctrl[p]=z;markCtrl();indexDivs(true);
  Y.capit={d:G.day,cap:Y.cap,to:[x,z],claimed:0};
  const why=capitBad(x,y,{xfer:{[s]:'vassal'}});return why.includes('most of the country')&&S.overlord===y||JSON.stringify([why,occupiedBy(z,y).length,capitLead(x,y),atWar(z,y),followerIn(x,y),z])`);
scenario('an unwilling subject blocks the treaty and nothing changes',XFER+`
  declareWar(x,y,true,true);S.loy=100;addRel(s,y,100);addRel(s,x,-100);memo(s,x,'coerced',-200);
  for(let k=0;k<8;k++)mkArmy(s,S.cap,{inf:20});G.divs=G.divs.filter(d=>d.nat!==x);indexDivs(true);
  const wars=G.wars.length,own=owner.slice().join();
  return xferBlock(x,y,s,'vassal').includes('would not accept')&&makePeace(x,y,{xfer:{[s]:'vassal'}})===null&&
    S.overlord===y&&atWar(x,y)&&G.wars.length===wars&&owner.join()===own`);
scenario('a subject whose overlord stayed out can be taken in its own peace, not while the overlord resists',XFER+`
  setSubject(s,y,'tributary');strong();declareWar(x,s,true,true,null,null);const w=warOf(x,s);
  w.def.delete(y);recomputeEnemies();if(atWar(x,y))return 'overlord joined';occupy(s);S.capit={d:G.day,cap:S.cap,to:[x],claimed:0};
  const before=grievance(y,x);
  if(subBlock(x,s,{sub:'vassal'}))return subBlock(x,s,{sub:'vassal'});
  w.def.add(y);recomputeEnemies();if(!subBlock(x,s,{sub:'vassal'}))return 'resisting overlord ignored';
  w.def.delete(y);recomputeEnemies();
  return !!makePeace(x,s,{sub:'vassal'})&&S.overlord===x&&S.subType==='vassal'&&grievance(y,x)>before&&S.prevLord===y`);
scenario('the player’s subject position is never passed on without being asked',XFER+`
  strong();player=s;declareWar(x,y,true,true);occupy(y);Y.capit={d:G.day,cap:Y.cap,to:[x],claimed:0};G.pending=false;
  if(capitBad(x,y,{xfer:{[s]:'protectorate'}}))return capitBad(x,y,{xfer:{[s]:'protectorate'}});
  makePeace(x,y,{xfer:{[s]:'protectorate'}});
  return S.overlord===-1&&G.pending===true`);
scenario('computer victors weigh a transfer by character and recover former subjects more readily',XFER+`
  strong();declareWar(x,y,true,true);occupy(y);occupy(s);Y.capit={d:G.day,cap:Y.cap,to:[x],claimed:0};S.capit={d:G.day,cap:S.cap,to:[x],claimed:0};
  player=y;const pa=persona(x);Object.assign(pa,{ambition:.62,caution:.1,honour:0,greed:.5});
  const eager=transferPick(x,y),fresh=seizureRisk(x,y,s);S.prevLord=x;const again=seizureRisk(x,y,s);delete S.prevLord;
  Object.assign(pa,{ambition:0,caution:1,honour:1});const shy=transferPick(x,y);
  return eager.length===1&&eager[0].s===s&&!shy.length&&again<fresh`);
scenario('transfer terms survive normalising, comparison and talks, and never nest subjects',XFER+`
  declareWar(x,y,true,true);
  const t1=normTerms(x,y,{xfer:{[s]:'vassal'}}),t2=normTerms(x,y,{});
  if(!t1.xfer||sameTerms(t1,t2)||termsEmpty(t1))return 'terms';
  if(normTerms(x,y,{sub:'vassal',xfer:{[s]:'vassal'}}).xfer)return 'both';
  const z=free.find(i=>i!==x&&i!==y&&i!==s);setSubject(x,z,'tributary');
  return xferBlock(x,y,s,'vassal').includes('cannot hold subjects')&&S.overlord===y`);

const maps=E('MAPS.map(m=>m[0])');
assert.equal(maps.length,16);
for (const map of maps) {
  E('G=null;player=-1');
  await E(`useMap(${JSON.stringify(map)})`);
  E('scenarioToday();rebuildOwnership();player=nations.find(n=>n.alive).id;initGame()');
  flush();
  E('G.fog=true;for(let i=0;i<32;i++)dayTick()');
  assert.equal(E('M.key'),map);
  assert.ok(E('G.day===32&&nations.filter(n=>n.alive).every(n=>Number.isFinite(n.gold))'),map);
  console.log('PASS fog and first month',map);
}
