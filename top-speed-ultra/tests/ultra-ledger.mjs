// CPU only. No on-foot build, browser, clock or payment service required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ITEMS, LUNA, HALO, PRODUCTS, PASS, CASE_PRICES, POOL, TIERS, GOALS, SEASON, SEASON_START, SEASON_END,
  fresh, item, calendar, featured, quote, price, topUp, bundlePrice, available, transact,
  allowedCases, ODDS, reconcile, reconcileRefund, clubActive, clubWrap,
} from '../src/ultra/rules.ts';

const day = 86_400_000;
const context = {now:SEASON_START, age:18, country:'US', sandbox:true, garage:true, wardrobe:true, random:()=>0};
const start = changes => ({...fresh(context.now),...changes});
const funded = gems => start({gems,earned:gems});
const ids = TIERS.flatMap(t => POOL[t]);
const goals = Object.keys(GOALS);
const queued = (n=1) => Array.from({length:n},(_,i)=>({id:'fixture/'+i,version:1,cost:0,source:'earned',pool:structuredClone(POOL)}));
const issued = n => queued(n).map(c=>({...c,odds:[...ODDS]})); // queued: issued before 2026-12-23. issued: now.
const action = (s,intent,id='evt.'+s.revision) => ({...intent,id,revision:s.revision});
const act = (s,intent,ctx=context) => transact(s,action(s,intent),ctx);
const event = (s,event,d=0) => act(s,{type:'event',event},{...context,now:SEASON_START+day*d});
const complete = (s,n,d=0) => goals.slice(0,n).reduce((p,g)=>event(p,g,d),s);
const buy = (s,item,ctx=context) => act(s,{type:'buy',item},ctx);
const pin = (s,item) => act(s,{type:'pin',item},{...context,now:s.clock});
const pay = (s,product,ctx=context) => act(s,{type:'payment',product},ctx);
const open = (s,...rolls) => act(s,{type:'open'},{...context,random:()=>rolls.shift()??0});
const daily = s => event(s,'daily');
const pass = 'ultra_pass_california_nights';
function fourWeeks(initial,crew=false) {
  let s=initial;
  for(let d=0;d<28;d++){
    s=event(s,'daily',d);
    assert.equal(s,event(s,'daily',d));
    if(d%7===0){
      s=complete(s,10,d);
      s=event(s,crew?'crew':'solo',d);
      assert.equal(s,event(s,crew?'solo':'crew',d));
    }
  }
  return s;
}

test('Pacific claims respect Monday reset, 23/25-hour days and release boundaries',()=>{
  assert.equal(SEASON_START,Date.parse('2026-12-14T08:00:00Z'));
  assert.equal(SEASON_END,Date.parse('2027-01-11T08:00:00Z'));
  assert.equal(calendar(SEASON_START-1).week,'2026-12-07');
  assert.equal(calendar(SEASON_START).week,SEASON);
  assert.equal(calendar(SEASON_START).end,SEASON_END);
  assert.equal(calendar(SEASON_END-1).index,4);
  assert.equal(calendar(SEASON_END).index,1);
  for (const [stamp,hours] of [['2027-03-14T08:00Z',23],['2026-11-01T07:00Z',25]]) {
    const now=Date.parse(stamp);
    assert.equal(calendar(now).nextDay-now,hours*3600000);
    assert.equal(calendar(now).nextWeek,calendar(now).nextDay);
  }
});

test('four full weeks yield 300 recurring, 8 cases, 8 milestones and free levels, solo equals crew',()=>{
  assert.equal(goals.length,10);
  for(const crew of [false,true]){
    const s=fourWeeks(start(),crew);
    assert.equal(s.gems,300);
    assert.equal(s.cases.length,8);
    assert.equal(s.milestones,8);
    assert.deepEqual(s.owned,PASS.map(l=>l.free.id));
    assert.deepEqual(s.seasons[SEASON],{level:30,premium:false});
    assert.equal(s.claims.length,32);
    assert.deepEqual(s.history.flatMap(e=>e.grants),s.owned);
  }
});

test('goal 3, 5, 6 grants exactly once, pass catch-up fills prior slots only within the season',()=>{
  let s=complete(start(),2,21);
  assert.equal(s.milestones,0);
  s=complete(s,3,21);
  assert.equal(s.milestones,1);
  assert.equal(s.cases.length,1);
  assert.equal(s.gems,0);
  s=complete(s,5,21);
  assert.equal(s.gems,25);
  s=complete(s,6,21);
  assert.equal(s.milestones,2);
  for(let i=0;i<5;i++)s=complete(s,10,21);
  assert.equal(s.owned.length,30);
  assert.equal(s.cases.length,2);
  assert.equal(s.gems,25);
  assert.equal(s.milestones,2);
  const end=complete(s,6,28);
  assert.equal(end.gems,50);
  assert.equal(end.cases.length,4);
  assert.equal(end.owned.length,30);
  assert.equal(complete(start(),3,28).owned.length,0);
});

test('pass early, retroactive and late receipt reconciliation agree, expired checkout is denied',()=>{
  const free=fourWeeks(start());
  const early=fourWeeks(pay(start(),pass));
  const late=pay(free,pass,{...context,now:SEASON_END-1});
  const delayed=pay(free,pass,{...context,sandbox:false,verified:true,purchaseAt:SEASON_END-1,now:SEASON_END+day});
  for(const s of [early,late,delayed]){
    assert.equal(s.owned.length,60);
    assert.equal(new Set(s.owned).size,60);
    assert.equal(s.gems,800);
    assert.equal(s.cases.length,8);
    assert.equal(s.milestones,8);
    assert.equal(s.seasons[SEASON].premium,true);
    assert.deepEqual(s.owned.slice().sort(),early.owned.slice().sort());
  }
  assert.throws(()=>pay(late,pass,{...context,now:SEASON_END-1}),/already/);
  assert.throws(()=>pay(free,pass,{...context,now:SEASON_END}),/unavailable/);
  assert.throws(()=>pay(free,pass,{...context,now:SEASON_END,purchaseAt:SEASON_START}),/unavailable/);
  assert.throws(()=>pay(free,pass,{...context,now:SEASON_END,verified:true,purchaseAt:SEASON_END}),/unavailable/);
  assert.deepEqual(PASS.filter(t=>t.gems).map(t=>t.level),[6,12,18,24,30]);
});

test('one-time awards, replayed activities and guest relink preserve original receipts',()=>{
  let s=start();
  const first=action(s,{type:'event',event:'tutorial'});
  s=transact(s,first,context);
  assert.equal(transact(s,first,context),s);
  assert.throws(()=>transact(s,{...first,event:'career'},context),/collision/);
  s=event(event(s,'achievement'),'career');
  assert.equal(s.gems,250);
  s=JSON.parse(JSON.stringify(s));
  for(const id of ['tutorial','achievement','career'])assert.equal(event(s,id),s);
  s=complete(s,3);
  assert.equal(complete(s,3),s);
  assert.equal(s.milestones,1);
  assert.equal(s.history.reduce((a,e)=>a+e.gems,0),250);
});

test('free project loop, switch, early finish and equip / remove use one entitlement',()=>{
  let s=pin(start(),'midnight_chrome');
  s=complete(s,6);
  s=event(complete(s,3,7),'tutorial',7);
  assert.equal(price(s,'midnight_chrome'),200);
  assert.throws(()=>buy(s,'midnight_chrome',{...context,now:s.clock}),/Insufficient/);
  const stale=action(s,{type:'buy',item:'midnight_chrome'},'stale');
  s=complete(s,6,7);
  assert.equal(price(s,'midnight_chrome'),100);
  assert.throws(()=>transact(s,stale,context),/Stale/);
  const paid=buy(s,'midnight_chrome',{...context,now:s.clock});
  assert.equal(paid.gems,50);
  assert.equal(paid.history.at(-1).gems,-100);
  const free=complete(s,6,14);
  assert.equal(free.gems,175);
  assert.equal(free.milestones,1);
  assert.equal(free.pinned,'');
  for(const result of [paid,free]){
    assert.equal(result.owned.filter(i=>i==='midnight_chrome').length,1);
    const ctx={...context,now:result.clock};
    const worn=act(result,{type:'equip',item:'midnight_chrome'},ctx);
    assert.equal(worn.equipped.paint,'midnight_chrome');
    assert.deepEqual(act(worn,{type:'equip',item:'',slot:'paint'},ctx).equipped,{});
    assert.throws(()=>buy(worn,'midnight_chrome',ctx),/Already/);
    assert.throws(()=>act(worn,{type:'equip',item:'midnight_chrome',slot:'outfit'},ctx));
  }
});

test('banked milestones, switching, retirement and legacy restore preserve every discount once',()=>{
  let s=pin(complete(start(),3),'nightfall_tailoring');
  s=pin(s,'silverline_racing');
  s=complete(s,6);
  assert.equal(price(s,'nightfall_tailoring'),500);
  assert.equal(price(s,'silverline_racing'),800);
  const converted=reconcile(s,context,['nightfall_tailoring'],['silverline_racing']);
  assert.equal(converted.milestones,2);
  assert.equal(converted.pinned,'');
  assert.equal(reconcile(converted,context,['nightfall_tailoring'],['silverline_racing']),converted);
  assert.throws(()=>pin(converted,'silverline_racing'));
  assert.throws(()=>buy(converted,'silverline_racing'));
  assert.throws(()=>pin(converted,'aurora_wrap'));
  const banked=pin(converted,'custom_plate');
  assert.equal(banked.milestones,1);
  assert.equal(banked.pinned,'');
  assert.ok(banked.owned.includes('custom_plate'));
  assert.equal(price({...s,projects:{custom_plate:{applied:0,remaining:25}}},'custom_plate'),25);
});

test('discounted bundles price only missing pieces including partial projects and survive a retry',()=>{
  let s=buy(funded(1000),'custom_plate');
  s=pin(complete(s,3),'midnight_chrome');
  assert.equal(bundlePrice(s,'pacific'),340);
  const a=action(s,{type:'bundle',item:'pacific'});
  const paid=transact(s,a,context);
  assert.equal(paid.gems,560);
  assert.equal(transact(paid,a,context),paid);
  assert.equal(bundlePrice(paid,'pacific'),0);
  assert.deepEqual(paid.history.at(-1).grants,['midnight_chrome']);
  assert.throws(()=>transact(paid,{...a,id:'device2'},context),/Stale/);
  assert.throws(()=>act(paid,{type:'bundle',item:'pacific'}),/Invalid price/);
});

test('same funds on two devices, simultaneous ownership, malformed or backdated requests',()=>{
  const s=funded(100);
  const a=action(s,{type:'buy',item:'custom_plate'});
  const paid=transact(s,{...a,amount:0},context);
  assert.equal(paid.gems,0);
  assert.equal(s.gems,100);
  assert.equal(transact(paid,a,context),paid);
  assert.throws(()=>transact(paid,{...a,id:'device2'},context),/Stale/);
  assert.throws(()=>transact(reconcile(s,context,['custom_plate']),a,context),/Stale/);
  assert.throws(()=>transact(s,{...a,id:''},context));
  assert.throws(()=>act(s,{type:'giveGems'}));
  assert.throws(()=>event(s,'__proto__'));
  assert.throws(()=>daily({...s,version:0}));
  assert.throws(()=>event(event(s,'daily',7),'daily'));
  assert.throws(()=>pin(s,'__proto__'));
  assert.throws(()=>act(s,{type:'equip',item:'aurora_wrap'}));
});

test('all reachable counter states: a case from now has one table, an old case its own, and both agree with the first and last roll in every interval',()=>{
  for(let u=0;u<24;u++)for(let e=0;e<=Math.min(u,7);e++){
    const expected=u===23?[0,0,0,10000]
      :e===7?(u>=12?[0,0,9000,1000]:[0,0,9900,100])
      :u>=12?[5100,3000,900,1000]:[6000,3000,900,100];
    for(const old of [true,false]){
    const table=old?expected:[6000,3000,900,100];
    const s=start({epicMisses:e,ultraMisses:u,cases:old?queued():issued()});
    const q=quote(s);
    assert.deepEqual(q.rows.map(r=>r.bp),table);
    assert.equal(q.old,old);
    let lower=0;
    for(const [i,bp] of table.entries()){
      if(!bp)continue;
      for(const point of [lower,lower+bp-1]){
        const won=open(s,point,1);
        assert.equal(won.reveal.tier,TIERS[i]);
        assert.equal(won.epicMisses,!old?e:i<2?e+1:0);
        assert.equal(won.ultraMisses,!old?u:i<3?u+1:0);
        assert.equal(won.reveal.item,POOL[TIERS[i]][1]);
      }
      lower+=bp;
    }
    assert.equal(lower,10000);
    }
  }
});

// The Tempesta's own old promise (case 4) is covered in tests/tempesta-cases.mjs. Here it is already owned
// (a legacy owner), so the Epic and Ultra schedule is measured on its own, exactly as before the Tempesta joined.
test('cases issued before 2026-12-23 keep theirs: 8, 16, 24 (four rounds: three Ultra items, then the bonus) on minimum rolls, repeated collection bonus and Vespera once',()=>{
  let s=start({cases:queued(96),owned:['tempesta']});
  for(let n=1;n<=96;n++){
    s=open(s);
    assert.equal(s.reveal.tier,n%24===0?'ultra':n%8===0?'epic':'common');
    if(n===96)assert.equal(s.reveal.bonus,250);
    s=act(s,{type:'dismiss'});
  }
  assert.equal(s.history.flatMap(e=>e.grants).filter(id=>id==='oc_vespera').length,1);
  assert.equal(s.ultraMisses+s.epicMisses,0);
  assert.deepEqual(s.owned.filter(id=>POOL.ultra.includes(id)),POOL.ultra);
  assert.equal(s.cases.length,0);
  assert.throws(()=>open(s));
});

test('96 cases from now on minimum rolls: Common every time, no Epic and no Ultra ever falls due, and no counter appears',()=>{
  let s=start({cases:issued(96)});
  for(let n=1;n<=96;n++){
    assert.deepEqual(quote(s).rows.map(r=>r.bp),[6000,3000,900,100]);
    s=act(open(s),{type:'dismiss'});
    assert.equal(s.history.at(-2).draw.tier,'common');
  }
  assert.deepEqual(s.owned,POOL.common);
  assert.equal(s.styleCredits,930);
  for(const k of ['epicMisses','ultraMisses','tempestaMisses'])assert.equal(k in s,false);
});

test('exact per-item odds and credits total 100% for every collection subset',()=>{
  for(let mask=0;mask<2**ids.length;mask++){
    const owned=ids.filter((_,i)=>mask&(1<<i));
    const s=start({owned});
    const q=quote(s);
    let total=0;
    for(const row of q.rows){
      assert.deepEqual(row.items,POOL[row.tier].filter(id=>!owned.includes(id)));
      assert.equal(row.bonus>0,row.items.length===0);
      total+=row.items.reduce(n=>n+row.bp/row.items.length,0)+(row.bonus?row.bp:0);
    }
    assert(Math.abs(total-10000)<1e-6);
    assert.equal(q.rows.reduce((n,r)=>n+r.bp,0),10000);
    if(mask===0)assert.equal(q.rows[3].bp/q.rows[3].items.length,100/3);
  }
  const only=start({owned:['aurora_wrap','high_tide_set'],cases:queued()});
  assert.equal(quote(only).rows[3].items.length,1);
  assert.equal(open(only,9900).reveal.item,'aurora_shift_set');
  assert.deepEqual(only.owned,['aurora_wrap','high_tide_set']);
});

test('full tiers grant Style Credits once, exact archive prices and no reset on redemption',()=>{
  for(const [i,tier] of TIERS.entries()){
    const reward=open(start({owned:ids,cases:queued()}),[0,6000,9000,9900][i]).reveal;
    assert.equal(reward.bonus,[10,25,75,250][i]);
    assert.equal(reward.item,'');
    const archive=ITEMS.find(x=>x.kind==='archive' && x.tier===tier);
    assert.equal(archive.credits,[50,100,225,500][i]);
    const s=start({styleCredits:archive.credits,epicMisses:6,ultraMisses:14});
    for(const id of [archive.id,POOL[tier][0]]){
      const redeem={type:'redeem',item:id};
      const claimed=act(s,redeem);
      assert.equal(claimed.styleCredits,0);
      assert.equal(claimed.epicMisses,6);
      assert.equal(claimed.ultraMisses,14);
      assert.deepEqual(claimed.owned,[id]);
      assert.throws(()=>act({...claimed,styleCredits:999},redeem),/Already/);
      assert.throws(()=>act({...s,styleCredits:archive.credits-1},redeem),/Insufficient/);
    }
  }
  assert.throws(()=>act(start({styleCredits:999}),{type:'redeem',item:'oc_vespera'}));
});

test('pool snapshots are independent, malformed pools, invalid rolls and unsafe states fail closed',()=>{
  const s=complete(start(),6);
  assert.notEqual(s.cases[0].pool.common,s.cases[1].pool.common);
  assert.throws(()=>POOL.ultra.pop());
  for(const pool of [null,{}, {...POOL,common:[]}, {...POOL,ultra:['x']}, {...POOL,rare:POOL.common},
    {...POOL,epic:[POOL.epic[0],POOL.epic[0]]}]){
    assert.throws(()=>open({...s,cases:[{...s.cases[0],pool}]}));
  }
  for(const bad of [{epicMisses:8},{ultraMisses:24},{epicMisses:1,ultraMisses:0},{owned:['a','a']},
    {styleCredits:1.5},{styleCredits:-1},{gems:1},{owned:POOL.common,styleCredits:Number.MAX_SAFE_INTEGER}]){
    assert.throws(()=>open({...s,...bad}));
  }
  for(const r of [-1,.5,10000,NaN])assert.throws(()=>open(s,r));
  assert.throws(()=>open(s,0,POOL.common.length));
  const before=JSON.stringify(s);
  const q=quote(s);
  q.rows[0].items.length=0;
  assert.equal(open(s).reveal.item,POOL.common[0]);
  assert.equal(JSON.stringify(s),before);
});

test('parallel opens and disconnect mid-reveal do not roll or charge twice',()=>{
  let draws=0;
  const ctx={...context,random:()=>{draws++;return 0;}};
  const s=complete(start(),6);
  const a=action(s,{type:'open'});
  const won=transact(s,a,ctx);
  assert.equal(draws,2);
  const saved=JSON.parse(JSON.stringify(won));
  assert.equal(transact(saved,a,ctx),saved);
  assert.deepEqual(saved.reveal,saved.history.at(-1).draw);
  assert.equal(saved.cases.length,1);
  assert.throws(()=>transact(saved,{...a,id:'parallel'},ctx),/Stale/);
  assert.throws(()=>act(saved,{type:'open'},ctx),/previous reveal/);
  assert.equal(draws,2);
  const dismissed=act(saved,{type:'dismiss'},ctx);
  assert.equal(open(dismissed).cases.length,0);
  assert.deepEqual(saved.reveal,won.reveal);
});

test('earned and paid FIFO cases together, purchase never changes the odds, and no counter starts',()=>{
  let s=complete(funded(2000),3);
  const bought={type:'cases',count:10};
  const plain=open(s,9000);
  const spender=act(s,bought);
  assert.equal(spender.gems,650);
  assert.equal(spender.cases.length,11);
  assert.equal(spender.cases[0].source,'earned');
  assert.ok(spender.cases.slice(1).every(c=>c.source==='gems' && c.cost===135));
  assert.deepEqual(quote(spender).rows,quote(s).rows);
  assert.deepEqual(open(spender,9000).reveal,plain.reveal);
  s=act(open(spender),{type:'dismiss'});
  const after=quote(s).rows;
  assert.deepEqual(after.map(r=>r.bp),[6000,3000,900,100]);
  assert.equal('epicMisses' in s,false);
  s=act(s,{type:'cases',count:1});
  assert.equal(s.gems,500);
  assert.equal(s.cases.at(-1).cost,150);
  assert.deepEqual(quote(s).rows,after);
  assert.equal('epicMisses' in open(s),false);
  assert.throws(()=>act(s,{type:'cases',count:2}));
  assert.deepEqual(CASE_PRICES,{1:150,10:1350});
});

test('real-money products, pack bonus once and top-up leave spend under player control',()=>{
  assert.deepEqual(PRODUCTS.filter(p=>p.kind==='pack').map(p=>p.gems),[100,200,300,400,500,1100,2400,6500,14000]);
  const s=funded(100);
  const short=topUp(s,205);
  assert.equal(short.product.id,'gem_pack_100');
  assert.equal(short.bonus,10);
  assert.equal(short.leftover,5);
  assert.equal(topUp(s,100),null);
  const next=pay(s,short.product.id);
  assert.equal(next.gems,210);
  assert.equal(next.purchased,100);
  assert.equal(next.earned,110);
  assert.deepEqual(next.owned,[]);
  const final=pay(next,short.product.id);
  assert.equal(final.gems,310);
  assert.equal(final.history.at(-1).cents,99);
  assert.equal(topUp(final,811).product.id,'gem_pack_1100');
  assert.throws(()=>pay(final,'gem_pack_1'));
  assert.throws(()=>pay(final,'gem_pack_100',{...context,sandbox:false}),/Unverified/);
  const verified=pay(s,'gem_pack_100',{...context,verified:true,sandbox:false});
  assert.deepEqual(verified,next);
});

test('eligibility and rollout gates cover Starter and paid cases without blocking free play',()=>{
  for(const gate of [{age:12},{age:1},{age:0},{country:'BE'},{country:'BR'},{country:''},{garage:false},{wardrobe:false},{off:['cases']}]){
    const ctx={...context,...gate};
    assert.equal(allowedCases(ctx),false);
    assert.throws(()=>act(funded(150),{type:'cases',count:1},ctx));
    assert.throws(()=>pay(start(),'starter',ctx));
  }
  // paid cases are 13+ (owner, 2026-12-21; was 18+)
  for(const age of [13,17,18]){
    const ctx={...context,age};
    assert.equal(allowedCases(ctx),true);
    assert.equal(act(funded(150),{type:'cases',count:1},ctx).gems,0);
    assert.equal(pay(start(),'starter',ctx).gems,500);
  }
  const guest={...context,country:'BE',age:12};
  const earned=complete(start(),3);
  assert.ok(act(earned,{type:'open'},guest).reveal);
  assert.throws(()=>act(earned,{type:'open'},{...context,garage:false}));
  assert.throws(()=>pay(start(),'gem_pack_100',guest));
  assert.throws(()=>pay(start(),'gem_pack_100',{...context,country:'BE'}));
  assert.throws(()=>buy(funded(1500),'aurora_wrap',{...context,age:12}));
  assert.equal(buy(funded(1500),'aurora_wrap',{...context,age:13,country:'BE'}).gems,0);
  const starter=pay(start(),'starter');
  assert.equal(starter.gems,500);
  assert.equal(starter.firstPack,false);
  assert.equal(starter.cases.length,1);
  assert.equal(starter.history[0].cents,299);
  assert.deepEqual(starter.owned,['starter_wrap']);
  assert.throws(()=>pay(starter,'starter'));
});

test('Club requires a signed-in user, daily claim resets Pacific, no ad benefit after expiration',()=>{
  assert.throws(()=>pay(start(),'club'));
  const ctx={...context,signedIn:true};
  let s=pay(start(),'club',ctx);
  assert.equal(s.history.at(-1).cents,499);
  assert.equal(s.gems,40);
  assert.equal(clubWrap(ctx.now),'club_12');
  assert.deepEqual(s.owned,['club_12']);
  assert.equal(act(s,{type:'signIn'},ctx),s);
  assert.throws(()=>pay(s,'club',ctx));
  assert.throws(()=>act(s,{type:'signIn'}));
  s=act(s,{type:'cancelClub'},ctx);
  assert.equal(s.clubRenew,false);
  assert.equal(clubActive(s,s.clubUntil-1),true);
  assert.equal(clubActive(s,s.clubUntil),false);
  s=act(s,{type:'signIn'},{...ctx,now:ctx.now+day});
  assert.equal(s.gems,80);
  assert.throws(()=>act(s,{type:'signIn'},{...ctx,now:s.clubUntil}));
  assert.deepEqual(s.owned,['club_12']);
  assert.deepEqual(pay(s,'club',{...ctx,now:s.clubUntil}).owned,['club_12','club_01']);
  assert.throws(()=>pay(s,'club',{...ctx,sandbox:false,verified:true,now:s.clubUntil}));
});

test('catalog stays disjoint, working cosmetics only, both Ultras direct unlock exactly one Vespera',()=>{
  assert.equal(ITEMS.filter(x=>x.kind==='project').length,15);
  assert.equal(ITEMS.filter(x=>x.kind==='case').length,14+LUNA.on+HALO.on);   // (the fourteenth is the Rooftop Key, 2026-12-22: its roof exists; then Luna and the OC Halo, each while its switch is on)
  assert.equal(new Set(ITEMS.map(x=>x.id)).size,ITEMS.length);
  assert.notDeepEqual(featured(context.now),featured(context.now+7*day));
  for(const def of ITEMS){
    // Every case item is also buyable directly, except the Tempesta (the owner's one stated exception, 2026-12-17).
    if(def.kind==='case' && def.id==='tempesta'){
      assert.equal(def.gems,0);assert.equal(def.credits,0);assert.equal(def.caseOnly,true);
      assert.throws(()=>buy(funded(99999),def.id),/only from After Hours Cases/);
      assert.equal(POOL.epic.includes(def.id),true);
    }else if(def.kind==='case'){
      assert.equal(buy(funded(def.gems),def.id).gems,0);
      assert.throws(()=>pin(start(),def.id));
      assert.equal(POOL[def.tier].includes(def.id),true);
    }
    if(!available(def.id,context) || !def.gems)assert.throws(()=>buy(funded(9999),def.id));
  }
  assert.throws(()=>item('oc_monarch'));
  // (the OC Halo is known by its id since 2026-12-27, as Luna is, so a ledger that names it loads; offered and sold only while its switch is on)
  assert.equal(ITEMS.some(x=>x.id==='oc_halo'),HALO.on);if(!HALO.on)assert.throws(()=>buy(funded(9999),'oc_halo'),/unavailable/);
  const s=buy(buy(funded(3000),'aurora_wrap'),'aurora_shift_set');
  assert.deepEqual(s.owned,['aurora_wrap','aurora_shift_set','oc_vespera']);
  assert.equal(reconcile(s,context,s.owned),s);
  assert.deepEqual(quote(s).rows[3].items,['high_tide_set']);
  assert.equal(quote({...s,owned:[...s.owned,'high_tide_set']}).rows[3].bonus,250);
  assert.throws(()=>buy(funded(1500),'aurora_wrap',{...context,garage:false}));
});

test('provider revocations block later delivery, spent balances require review and unrelated earnings survive',()=>{
  const ctx={...context,sandbox:false,verified:true};
  const id='order1';
  const s=event(start(),'career');
  const a=action(s,{type:'payment',product:'gem_pack_100'},id);
  const before=reconcileRefund(s,ctx,id);
  assert.equal(before.refunds[0].status,'pending');
  assert.throws(()=>transact(before,{...a,revision:before.revision},ctx),/Revoked/);
  const paid=transact(s,a,ctx);
  assert.equal(transact(paid,a,ctx),paid);
  assert.throws(()=>reconcileRefund(paid,context,id));
  const refunded=reconcileRefund(daily(paid),ctx,id);
  assert.equal(refunded.gems,55);
  assert.equal(refunded.purchased,0);
  assert.equal(refunded.history.at(-1).cents,-99);
  assert.equal(reconcileRefund(refunded,ctx,id),refunded);
  assert.equal(transact(refunded,a,ctx),refunded);
  const spent=buy(paid,'custom_plate');
  const review=reconcileRefund(spent,ctx,id);
  assert.equal(review.refunds[0].status,'review');
  assert.equal(review.gems,spent.gems);
  assert.deepEqual(review.owned,spent.owned);
  assert.equal(reconcileRefund(open(pay(start(),'starter')),ctx,'evt.0').refunds[0].status,'review');
});

test('refund removes only associated premium content, daily Club bonus and unopened starter grant',()=>{
  const ctx={...context,verified:true,sandbox:false};
  const starter=pay(start(),'starter');
  const reversed=reconcileRefund(act(starter,{type:'equip',item:'starter_wrap'}),ctx,'evt.0');
  assert.deepEqual(reversed.owned,[]);
  assert.deepEqual(reversed.equipped,{});
  assert.equal(reversed.cases.length+reversed.gems,0);
  const premium=fourWeeks(pay(start(),pass));
  const free=fourWeeks(start());
  const passRefund=reconcileRefund(premium,{...ctx,now:SEASON_END},'evt.0');
  assert.equal(passRefund.gems,free.gems);
  assert.deepEqual(passRefund.owned,free.owned);
  assert.deepEqual(passRefund.seasons,free.seasons);
  const club=pay(funded(50),'club',{...context,signedIn:true});
  const next={...context,now:context.now+day,signedIn:true};
  const signed=act(club,{type:'signIn'},next);
  const clubRefund=reconcileRefund(signed,{...ctx,now:next.now},'evt.0');
  assert.equal(clubRefund.gems,50);
  assert.equal(clubActive(clubRefund,next.now),false);
  assert.deepEqual(clubRefund.owned,[]);
});

test('verified Club renewal in the background grants no sign-in until the member returns',()=>{
  const ctx={...context,signedIn:true,sandbox:false,verified:true,expiresAt:context.now+31*day};
  const paid=pay(start(),'club',ctx);
  assert.equal(paid.gems,0);
  const claimed=act(paid,{type:'signIn'},ctx);
  assert.equal(claimed.gems,40);
  assert.equal(act(claimed,{type:'signIn'},ctx),claimed);
});

test('a garage alone cannot put Crew Arrival on sale',()=>{
  assert.equal(available('crew_arrival',context),false);
  assert.equal(available('crew_arrival',{...context,crew:true}),true);
  assert.equal(available('crew_arrival',{...context,crew:true,off:['social']}),false);
  assert.throws(()=>buy(funded(1000),'crew_arrival',context));
});

test('previous cases keep the original eligible subset after a pool expands',()=>{
  const s=start({cases:queued()});
  s.cases[0].pool.common=['coastal_plate_frame'];
  assert.deepEqual(quote(s).rows[0].items,['coastal_plate_frame']);
  assert.ok(open(s,0,0).owned.includes('coastal_plate_frame'));
  s.cases[0].pool.common=['aurora_wrap'];
  assert.throws(()=>quote(s),/Invalid case pool/);
});

// Defense in depth (review 2026-12-16): where the panel hides checkout (the public web preview, the iPhone app without
// the sandbox cloud wallet), the no-charge test wallet refuses real-money products too. Earned gems still spend, and a
// server-verified Apple settlement is never refused by the client flag.
test('Closed-checkout builds refuse paid products in the test wallet, never gem spends or verified settlements',()=>{
  const closed={...context,preview:true};
  assert.throws(()=>pay(start(),'gem_pack_100',closed),/Checkout is closed/);
  assert.throws(()=>pay(start(),'starter',closed),/Checkout is closed/);
  assert.equal(pay(start(),'gem_pack_100',{...closed,sandbox:false,verified:true}).gems>0,true);
  assert.ok(buy(funded(1000),'custom_plate',closed).owned.includes('custom_plate'));
});
