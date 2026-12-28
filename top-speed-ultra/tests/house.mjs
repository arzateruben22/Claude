// Run with Node 24. Exercise the actual local and server rules and the in-game book.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {POOL,TIERS,SEASON_START,fresh,transact,quote,item} from '../src/ultra/rules.ts';

const bundle=await build({bundle:true,write:false,format:'esm',platform:'node',stdin:{
  resolveDir:process.cwd(),contents:`
    export * from './src/game/house/index';
    export {legacyPrints} from './src/game/house/config';
    export * from './src/ultra/bridge';
  `}});
const {HouseBook,legacyPrints,installUltra,refreshUltra}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const ctx={now:SEASON_START,age:18,country:'US',garage:true,wardrobe:true,sandbox:true};
const start=()=>fresh(ctx.now);
const act=(s,a,changes={})=>transact(s,{...a,revision:s.revision,id:'action.'+s.revision},{...ctx,...changes});
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const sets=['studio_steel','studio_blue','studio_violet','studio_gold'];
const printsFor=id=>[...legacyPrints].filter(([,set])=>set===id).map(([id])=>({id}));
const ownership=(owned,account='')=>installUltra(()=>({owned,account,equipped:{}}));

test('server and client use the identical catalog, all 80 active-mile prints have original SVGs',()=>{
  assert.deepEqual(readFileSync('src/ultra/rules.ts'),readFileSync('server/supabase/functions/_shared/rules.ts'));
  ownership([]);
  const book=new HouseBook(35).view();
  assert.equal(book.cards.length,80);
  assert.equal(book.cards.find(c=>c.id==='tyre-shop.restored-tyres-neon')?.name,'Restored TIRES Neon');
  assert.equal(book.collections.length,8);
  const free=book.cards.filter(c=>c.owned);
  assert.equal(free.length,8);
  assert.deepEqual(free.map(c=>c.miles),[0,5,10,15,20,25,30,35]);
  assert.deepEqual(sets.map(id=>printsFor(id).length),[24,24,16,8]);
  assert.equal(new Set([...free,...sets.flatMap(printsFor)].map(c=>c.id)).size,80);
  for(const c of book.cards) {
    const svg=readFileSync('src/game/house/art/'+c.id.replace('.','/')+'.svg','utf8');
    assert.match(svg,/<svg /);
    assert.doesNotMatch(svg,/<script|<foreignObject|\sonload=|<image\b/i);
  }
});

test('layouts survive revisits and cannot grant ownership or bleed across accounts',()=>{
  store.clear();
  ownership([]);
  const b=new HouseBook(4.999), first='tyre-shop.hubcap-clock';
  let notices=0;
  const off=b.subscribe(()=>notices++);
  assert.equal(b.view().cards.filter(c=>c.owned).length,1);
  assert.equal(b.place('studio',first),true);
  assert.equal(new HouseBook().view().placed.studio,first);
  const rare=printsFor(sets[1])[0].id;
  assert.equal(b.place('garage',rare),false);
  assert.equal(b.place('__proto__',first),false);
  assert.equal(b.place('studio','not-a-print'),false);
  ownership([sets[1]],'member');
  assert.deepEqual(b.view().placed,{});
  assert.equal(b.place('garage',rare),true);
  assert.equal(b.place('terrace',rare),true);
  assert.equal(b.place('garage',null),true);
  assert.deepEqual(b.view().placed,{terrace:rare});
  ownership([],'member');
  assert.deepEqual(b.view().placed,{});
  ownership([]);
  assert.deepEqual(b.view().placed,{studio:first});
  assert.equal(notices,7);
  off();refreshUltra();assert.equal(notices,7);
  for(const val of ['{','null',JSON.stringify({studio:rare,garage:'x',terrace:0})]){
    store.set('tsu.studio.layout.v1.guest',val);
    assert.deepEqual(b.view().placed,{});
  }
  store.clear();
});

test('an unavailable account cannot erase prints on the other walls',()=>{
  store.clear();
  ownership([sets[1]],'member');
  const b=new HouseBook(0), first='tyre-shop.hubcap-clock';
  const [a,c]=printsFor(sets[1]);
  assert(b.place('studio',a.id));
  assert(b.place('garage',c.id));
  assert.equal(b.view().level,27);
  ownership([],'member');
  assert.deepEqual(b.view().placed,{});
  assert(!b.place('studio',c.id));
  assert(b.place('terrace',first));
  assert.equal(b.view().level,2);
  ownership([sets[1]],'member');
  const again=new HouseBook(0).view();
  assert.deepEqual(again.placed,{studio:a.id,garage:c.id,terrace:first});
  assert.equal(again.level,28);
  assert.equal(again.displayed,3);
  ownership([]);
  assert.deepEqual(b.view().placed,{});
  store.clear();
});

test('each new print and first hanging adds a permanent level, no repeats or paid unlocks',()=>{
  ownership([]);
  store.clear();
  const order=new HouseBook(395).view().cards.sort((a,b)=>a.miles-b.miles);
  assert.deepEqual(order.map(c=>c.miles),Array.from({length:80},(_,i)=>i*5));
  for(const [i,c] of order.entries()){
    const b=new HouseBook(i*5);
    assert.equal(b.view().level,2*i+1);
    if(i<79)assert.equal(b.place('garage',order[i+1].id),false);
    assert(b.place('studio',c.id));
    assert.equal(b.view().level,2*i+2);
    assert(b.place('garage',c.id));
    assert(b.place('studio',null));
    assert.equal(b.view().level,2*i+2);
    assert.equal(b.view().displayed,i+1);
  }
  assert.equal(new HouseBook(395).view().level,160);
  assert.equal(new HouseBook(0).view().cards.filter(c=>c.owned).length,1);
  store.clear();
});

test('105 five-goal weeks leave all gems available, no Studio transaction can change the odds',()=>{
  let s=start();
  for(let week=0;week<105;week++)
    for(const event of ['miles','clean','exit','photo','darts'])
      s=act(s,{type:'event',event},{now:ctx.now+week*7*86400000});
  assert.equal(s.gems,2625);
  assert.equal(s.purchased,0);
  for(const id of sets){
    assert.throws(()=>item(id),/Unknown cosmetic/);
    const q=quote(s);
    for(const type of ['buy','equip','redeem'])assert.throws(()=>act(s,{type,item:id},{now:s.clock}));
    assert.deepEqual(quote(s),q);
  }
  assert.equal(s.gems,2625);
  ownership(s.owned);
  const full=new HouseBook(395).view();
  assert.equal(full.level,80);
  assert.equal(full.cards.filter(c=>c.owned).length,80);
  assert.equal(s.owned.includes('oc_vespera'),false);
});

test('an earned case and a purchased case use identical items, costs and odds, with no counters, including the last allowed draw without printed extras',()=>{
  for(const [i,key] of sets.entries()){
    const initial={...start(),gems:150,earned:150};
    const paid=act(initial,{type:'cases',count:1});
    let free=start();
    for(const event of ['miles','exit','photo'])free=act(free,{type:'event',event});
    assert.deepEqual(free.cases[0].pool,paid.cases[0].pool);
    assert.deepEqual(free.cases[0].pool,POOL);
    assert.deepEqual(free.cases[0].odds,paid.cases[0].odds);
    assert.deepEqual(free.cases[0].odds,[6000,3000,900,100]);
    for(const state of [paid,free]){
      const q=quote(state);
      assert.deepEqual(q.rows.map(r=>r.bp),[6000,3000,900,100]);
      assert.equal(q.rows[i].print,undefined);
      assert.equal(state.cases[0].prints,undefined);
      const out=act(state,{type:'open'},{random:n=>n===10000?[0,6000,9000,9900][i]:n-1});
      const prize=POOL[TIERS[i]].at(-1);
      assert.equal(out.reveal.item,prize);
      assert.equal(out.reveal.print,undefined);
      assert.deepEqual(out.history.at(-1).grants,[prize]);
      assert.deepEqual(out.history.at(-1).draw,out.reveal);
      assert.throws(()=>act(out,{type:'equip',item:key}));
      for(const k of ['epicMisses','ultraMisses','tempestaMisses'])assert.equal(k in out,false);
      assert.equal(out.gems,0);
      assert.equal(out.owned.includes(key),false);
    }
    assert.throws(()=>act({...start(),styleCredits:500},{type:'redeem',item:key}));
  }
  const saved=Object.fromEntries(TIERS.map(t=>[t,POOL[t].slice(0,2)]));
  const old={...start(),cases:[{id:'legacy',version:1,source:'earned',pool:saved,cost:0}],ultraMisses:23,epicMisses:7};
  assert.deepEqual(quote(old).rows.map(r=>r.items),Object.values(saved));
  assert.equal(quote(old).rows[3].bp,10000);
  const final=act(old,{type:'open'},{country:'BE',age:13,random:n=>n-1});
  assert.equal(final.reveal.item,'aurora_shift_set');
  assert.equal(final.reveal.print,undefined);
  assert.deepEqual(final.history.at(-1).grants,['aurora_shift_set']);
  assert.equal(final.ultraMisses+final.epicMisses,0);
  for(const age of [13,17,18]){
    const bought=act({...start(),gems:150,earned:150},{type:'cases',count:1},{age});
    assert.equal(bought.cases.length,1);
    assert.equal(bought.gems,0);
  }
  for(const changes of [{age:12},{country:'BE'},{age:0},{country:''}])
    assert.throws(()=>act({...start(),gems:150,earned:150},{type:'cases',count:1},changes),/Paid cases unavailable/);
});

test('a full tier keeps its Style Credits, issues no prints and never changes the item odds',()=>{
  const paid=act({...start(),gems:1350,earned:1350,owned:[...POOL.common]},{type:'cases',count:10});
  assert.equal(quote(paid).tempesta.bp,900/POOL.epic.length);   // (the Epic 9 % over the Epics on offer: 180 over five since Luna joined, 150 over six once the OC Halo is on)
  const first=act(paid,{type:'open'},{random:()=>0});
  assert.equal(first.reveal.item,'');
  assert.equal(first.styleCredits,10);
  assert.deepEqual(first.history.at(-1).grants,[]);
  const next=act(first,{type:'dismiss'});
  assert.equal(quote(next).rows[0].print,undefined);
  const second=act(next,{type:'open'},{random:()=>0});
  assert.equal(second.styleCredits,20);
  assert.deepEqual(second.history.at(-1).grants,[]);
  const bought={...start(),gems:300,earned:300};
  assert.throws(()=>act(bought,{type:'buy',item:'studio_steel'}));
  assert.deepEqual(bought.owned,[]);
  const sealed=act(bought,{type:'cases',count:1});
  assert.equal(quote(sealed).rows[0].print,undefined);
  const draw=act(sealed,{type:'open'},{random:()=>0});
  assert.deepEqual(draw.history.at(-1).grants,[POOL.common[0]]);
  assert.equal(draw.reveal.print,undefined);
});

test('96 newly sealed cases keep all original outcomes and credits without awarding prints',()=>{
  // Take minimum rolls: Common every time since 2026-12-23, no guarantee. The owner already has the car. The same 96 as cases issued
  // before then keep their old promises (Epic at 8 and 16, Ultra at 24): run beside them.
  let sealed={...start(),owned:['tempesta'],gems:13500,earned:13500};
  for(let i=0;i<10;i++)sealed=act(sealed,{type:'cases',count:10});
  let legacy={...sealed,cases:sealed.cases.map(c=>({...c,prints:true}))};
  let before={...sealed,cases:sealed.cases.map(({odds,...c})=>c)};
  const random=()=>0, t3=new Map([[24,0],[48,0],[72,0],[96,250]]);
  for(let n=1;n<=96;n++){
    for(const t of TIERS){
      const row=(s)=>quote(s).rows[TIERS.indexOf(t)];
      assert.deepEqual(row(sealed).items,row(legacy).items);
      assert.equal(row(sealed).bp,row(legacy).bp);
    }
    sealed=act(sealed,{type:'open'},{random});
    legacy=act(legacy,{type:'open'},{random});
    const {print,...core}=sealed.reveal;
    assert.deepEqual(core,legacy.reveal);
    assert.equal(sealed.styleCredits,legacy.styleCredits);
    assert.equal(core.tier,'common');
    assert.equal(core.bonus,n<=POOL.common.length?0:10);
    assert.equal(print,undefined);
    before=act(before,{type:'open'},{random});
    assert.equal(before.reveal.tier,n%24===0?'ultra':n%8===0?'epic':'common');
    // (three Ultra items since High Tide, 2026-12-22: the guarantees at 24, 48 and 72 each give a new one, and the next pays credits)
    if(t3.has(n))assert.equal(before.reveal.bonus,t3.get(n));
    before=act(before,{type:'dismiss'});
    sealed=act(sealed,{type:'dismiss'});
    legacy=act(legacy,{type:'dismiss'});
  }
  const grants=before.history.flatMap(e=>e.grants);
  assert.deepEqual(grants.filter(i=>sets.includes(i)),[]);
  assert.equal(grants.filter(i=>i==='oc_vespera').length,1);
  assert.equal(before.epicMisses+before.ultraMisses,0);
  assert.deepEqual(sealed.history.flatMap(e=>e.grants),POOL.common);
  assert.equal('epicMisses' in sealed,false);
});
