// Run with Node 24. Exercise the actual local and server rules and the in-game book.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {POOL,TIERS,SEASON_START,fresh,transact,quote,item} from '../src/ultra/rules.ts';

const bundle=await build({bundle:true,write:false,format:'esm',platform:'node',stdin:{
  resolveDir:process.cwd(),contents:`
    export * from './src/game/house/index';
    export * from './src/ultra/bridge';
  `}});
const {HouseBook,printsFor,installUltra,refreshUltra}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const ctx={now:SEASON_START,age:18,country:'US',garage:true,wardrobe:true,sandbox:true};
const start=()=>fresh(ctx.now);
const act=(s,a,changes={})=>transact(s,{...a,revision:s.revision,id:'action.'+s.revision},{...ctx,...changes});
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const sets=['studio_steel','studio_blue','studio_violet','studio_gold'];
const costs=[150,300,675,1500];
const ownership=(owned,account='')=>installUltra(()=>({owned,account,equipped:{}}));

test('server and client use the identical catalog, active-mile cards and 72 prints have 80 original SVGs',()=>{
  assert.deepEqual(readFileSync('src/ultra/rules.ts'),readFileSync('server/supabase/functions/_shared/rules.ts'));
  ownership([]);
  const book=new HouseBook(35).view();
  assert.equal(book.cards.length,80);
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

test('105 five-goal weeks cover every set for free and direct purchase changes neither guarantee',()=>{
  let s=start();
  for(let week=0;week<105;week++)
    for(const event of ['miles','clean','exit','photo','darts'])
      s=act(s,{type:'event',event},{now:ctx.now+week*7*86400000});
  assert.equal(s.gems,2625);
  assert.equal(s.purchased,0);
  for(const [i,id] of sets.entries()){
    assert.equal(item(id).gems,costs[i]);
    assert.equal(item(id).tier,TIERS[i]);
    const q=quote(s);
    s=act(s,{type:'buy',item:id},{now:s.clock,age:13});
    assert.equal(q.epicIn,quote(s).epicIn);
    assert.equal(q.ultraIn,quote(s).ultraIn);
    assert.throws(()=>act(s,{type:'buy',item:id},{now:s.clock}));
    assert.throws(()=>act(s,{type:'equip',item:id},{now:s.clock}));
  }
  assert.equal(s.gems,0);
  ownership(s.owned);
  const full=new HouseBook(35).view();
  assert.equal(full.level,9);
  assert.equal(full.cards.filter(c=>c.owned).length,80);
  assert.equal(s.owned.includes('oc_vespera'),false);
});

test('an earned case and a purchased case use identical items, costs and counters, including the last allowed draw and the printed extra',()=>{
  for(const [i,key] of sets.entries()){
    const initial={...start(),gems:150,earned:150};
    const paid=act(initial,{type:'cases',count:1});
    let free=start();
    for(const event of ['miles','exit','photo'])free=act(free,{type:'event',event});
    assert.deepEqual(free.cases[0].pool,paid.cases[0].pool);
    assert.deepEqual(free.cases[0].pool,POOL);
    for(const state of [paid,free]){
      const q=quote(state);
      assert.deepEqual(q.rows.map(r=>r.bp),[6000,3000,900,100]);
      assert.equal(q.rows[i].print,key);
      const out=act(state,{type:'open'},{random:n=>n===10000?[0,6000,9000,9900][i]:n-1});
      const prize=POOL[TIERS[i]].at(-1);
      assert.equal(out.reveal.item,prize);
      assert.equal(out.reveal.print,key);
      assert.deepEqual(out.history.at(-1).grants,[prize,key]);
      assert.deepEqual(out.history.at(-1).draw,out.reveal);
      assert.throws(()=>act(out,{type:'equip',item:key}),/Incompatible slot/);
      assert.equal(out.epicMisses,i<2?1:0);
      assert.equal(out.ultraMisses,i<3?1:0);
      assert.equal(out.gems,0);
      assert.equal(out.owned.includes(key),true);
    }
    const redeemed=act({...start(),styleCredits:item(key).credits},{type:'redeem',item:key});
    assert.equal(redeemed.styleCredits,0);
    assert.deepEqual(redeemed.owned,[key]);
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
  for(const changes of [{age:17},{country:'BE'},{age:0},{country:''}])
    assert.throws(()=>act({...start(),gems:150,earned:150},{type:'cases',count:1},changes),/Paid cases unavailable/);
});

test('a full tier keeps its Style Credits, adds its print once and never changes the item odds',()=>{
  const paid=act({...start(),gems:1350,earned:1350,owned:[...POOL.common]},{type:'cases',count:10});
  assert.equal(quote(paid).tempesta.bp,300);
  const first=act(paid,{type:'open'},{random:()=>0});
  assert.equal(first.reveal.item,'');
  assert.equal(first.styleCredits,10);
  assert.deepEqual(first.history.at(-1).grants,['studio_steel']);
  const next=act(first,{type:'dismiss'});
  assert.equal(quote(next).rows[0].print,undefined);
  const second=act(next,{type:'open'},{random:()=>0});
  assert.equal(second.styleCredits,20);
  assert.deepEqual(second.history.at(-1).grants,[]);
  const bought=act({...start(),gems:300,earned:300},{type:'buy',item:'studio_steel'});
  assert.deepEqual(bought.owned,['studio_steel']);
  const sealed=act(bought,{type:'cases',count:1});
  assert.equal(quote(sealed).rows[0].print,undefined);
  const draw=act(sealed,{type:'open'},{random:()=>0});
  assert.deepEqual(draw.history.at(-1).grants,[POOL.common[0]]);
  assert.equal(draw.reveal.print,undefined);
});

test('96 newly sealed cases keep all original outcomes and credits while each matching print arrives once',()=>{
  // Take minimum rolls, as in the original ledger guarantee run. The owner already has the car.
  let sealed={...start(),owned:['tempesta'],gems:13500,earned:13500};
  for(let i=0;i<10;i++)sealed=act(sealed,{type:'cases',count:10});
  let legacy={...sealed,cases:sealed.cases.map(({prints,...c})=>c)};
  const random=()=>0;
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
    assert.equal(core.tier,n%24===0?'ultra':n%8===0?'epic':'common');
    if(n===24)assert.equal(print,'studio_gold');
    if(n===72||n===96)assert.equal(core.bonus,250);
    sealed=act(sealed,{type:'dismiss'});
    legacy=act(legacy,{type:'dismiss'});
  }
  const grants=sealed.history.flatMap(e=>e.grants);
  assert.deepEqual(grants.filter(i=>sets.includes(i)),['studio_steel','studio_violet','studio_gold']);
  assert.equal(grants.filter(i=>i==='oc_vespera').length,1);
  assert.equal(sealed.epicMisses+sealed.ultraMisses,0);
});
