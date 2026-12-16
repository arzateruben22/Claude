// Node 24 + the local PGlite dependency used by 8D's ultra-accounts.mjs.
// Run from top-speed-ultra with node tests/showcase-api.mjs. When testing the
// branches separately, R8_DB and ULTRA_ACCOUNTS_SQL can point at the 8D checkout.
import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {handleShowcase} from '../server/supabase/functions/_shared/showcase.ts';
import {fresh} from '../src/ultra/rules.ts';
const {PGlite}=await import(resolve(process.env.R8_DB||'tests/out/r8-db','node_modules/@electric-sql/pglite/dist/index.js'));
const db=new PGlite(), oldFetch=globalThis.fetch;
const dir='server/supabase/', sql=f=>readFileSync(f,'utf8');
const a='11111111-1111-1111-1111-111111111111', b='22222222-2222-2222-2222-222222222222';
const env={SUPABASE_URL:'https://test.invalid'};
const q=async(s,p=[])=>(await db.query(s,p)).rows;
const publisher={op:'publish',car:'oc-hyper',wrap:'aurora_wrap',listed:true};
const stock={op:'publish',car:'rossini-gt',wrap:''};
const publicOp=token=>({op:'public',token});
const one=async(s,p)=>(await q(s,p))[0];
const body=async(req,user,status=200)=>{
  const headers={'Content-Type':'application/json'};
  if(user)headers.Authorization='Bearer '+user;
  const res=await handleShowcase(new Request('https://test.invalid/ultra-showcase',
    {method:'POST',headers,body:JSON.stringify(req)}));
  assert.equal(res.status,status,JSON.stringify(req));
  assert.equal(res.headers.get('Cache-Control'),'no-store');
  const data=await res.json();
  const noPrivate=JSON.stringify(data);
  for(const hidden of [a,b,'user_id','username','authToken','private_name','spent','plate','password','gems','credits','hidden','@'])
    assert.ok(!noPrivate.includes(hidden),hidden);
  return data;
};
let rpcError;
before(async()=>{
  await db.exec(sql(dir+'tests/stub-supabase.sql'));
  for(const m of ['0001_oc_ultra_store','0002_founder_serials','0005_ultra_showcase'])
    await db.exec(sql(dir+'migrations/'+m+'.sql'));
  await db.exec(sql(process.env.ULTRA_ACCOUNTS_SQL||dir+'migrations/0003_ultra_accounts.sql'));
  await db.exec(sql(dir+'migrations/0005_ultra_showcase.sql')); // repeatable after 8D
  const wallet={...fresh(Date.now()),revision:1,gems:123456,history:[{label:'spent'}],owned:[
    'coastline_tee','midnight_chrome','archive_steel','aurora_wrap','coastline_tee','coastal_plate_frame','hidden']};
  const save={'tsu.profile':{v:1,username:'private_name',credits:50000,vehicles:[
    'oc-hyper','rossini-scarlatta','vela-e','rossini-brio','rossini-brio','private_name',null,{},42],owned:['starter_wrap']}};
  await q('insert into public.ultra_wallets(user_id,revision,state) values ($1,1,$2)',[a,JSON.stringify(wallet)]);
  await q('insert into public.ultra_saves(user_id,revision,data) values ($1,1,$2)',[a,JSON.stringify(save)]);
  await q('insert into public.ultra_saves(user_id,revision,data) values ($1,1,$2)',[b,JSON.stringify(save)]);
  await q("insert into public.entitlements(user_id,entitlement,sku) values ($1,'car-oc-hyper','founder')",[a]);
  await q('insert into public.ultra_policy(user_id,age_band) values ($1,13),($2,1)',[a,b]);
  globalThis.Deno={env:{get:k=>env[k]}};
  globalThis.fetch=async(url,init)=>{
    const path=new URL(url).pathname;
    if(path==='/auth/v1/user'){
      const id=init.headers.Authorization?.slice(7);
      return [a,b].includes(id)?Response.json({id,email:'private_name@example.invalid'}):Response.json(null,{status:401});
    }
    try {
      assert.equal(path,'/rest/v1/rpc/ultra_showcase');
      assert.equal(init.method,'POST');
      const r=JSON.parse(init.body);
      assert.ok(!('token' in r));
      const x=await one('select public.ultra_showcase($1,$2,$3,$4,$5,$6,$7) as payload',
        [r.p_op,r.p_user,r.p_hash,r.p_car,r.p_wrap,JSON.stringify(r.p_catalog),r.p_listed]);
      return Response.json(x.payload);
    } catch(e){rpcError=e; throw e;}
  };
  await db.exec('set role service_role');
});
after(async()=>{globalThis.fetch=oldFetch;delete globalThis.Deno;await db.close();if(rpcError)throw rpcError;});
const admin=async(fn)=>{await db.exec('reset role');try{return await fn();}finally{await db.exec('set role service_role');}};

test('RLS denies both public roles direct inventory, card, and publish access',async()=>{
  for(const role of ['anon','authenticated'])await admin(async()=>{
    await db.exec('set role '+role);
    for(const s of ['select * from public.ultra_showcases','delete from public.ultra_showcases',
      'select * from public.ultra_showcase_limits','select public.ultra_showcase_cars(null)',
      "select public.ultra_showcase('board',null,null,null,null,'{}')"])
      await assert.rejects(q(s),/permission denied/);
  });
});
test('only token reads are anonymous, age band and switch gate sharing',async()=>{
  for(const op of [stock,{op:'revoke'},{op:'board'}])await body(op,null,401);
  await body(stock,'invalid',401);await body(stock,b,403);await body({op:'board'},b,403);
  await body(publicOp('no token'),null,404);
  await body({...publisher,user:a},a,400);await body({...publisher,score:500},a,400);
  await body({...publisher,listed:'true'},a,400);
  await body({...publisher,car:'private_name'},a,400);
  await body({...publisher,car:'rossini-corsa'},a,409);
  await body({...publisher,wrap:'starter_wrap'},a,409);
  await body({...publisher,wrap:'coastline_tee'},a,400);
  await body({...publisher,car:'x'.repeat(1100)},a,413);
});

test('owner-approved snapshot is allowlisted and featured first, token rotates and only its digest persists',async()=>{
  const first=await body(publisher,a);
  assert.match(first.token,/^[0-9a-f]{48}$/);
  assert.deepEqual(first.card,{cars:['oc-hyper','rossini-gt'],wraps:['aurora_wrap','midnight_chrome'],
    outfits:['coastline_tee'],badges:['archive_steel']});
  const stored=await one('select * from public.ultra_showcases where user_id=$1',[a]);
  assert.equal(stored.token_hash,createHash('sha256').update(first.token).digest('hex'));
  assert.ok(!JSON.stringify(stored).includes(first.token));
  assert.deepEqual(await body(publicOp(first.token)),{card:first.card});
  const next=await body(publisher,a);
  assert.notEqual(next.token,first.token);
  await body(publicOp(first.token),null,404);
  await body({op:'revoke'},b);
  assert.deepEqual(await body(publicOp(next.token)),{card:next.card});
});
test('a forged upload grants no cars, server grants work without a save and revocation withdraws the whole snapshot',async()=>{
  await admin(()=>q('update public.ultra_policy set age_band=18 where user_id=$1',[b]));
  for(const car of ['oc-hyper','rossini-scarlatta','rossini-brio','vela-e'])await body({...stock,car,listed:true},b,409);
  const forged=await body(stock,b);
  assert.deepEqual(forged.card,{cars:['rossini-gt'],wraps:[],outfits:[],badges:[]});
  await admin(()=>q('delete from public.ultra_saves where user_id=$1',[b]));
  await admin(()=>q("insert into public.entitlements(user_id,entitlement,sku) values ($1,'cast-pack-duo-scarlatta','duo')",[b]));
  const feature={...stock,car:'rossini-scarlatta',listed:true};
  const verified=await body(feature,b);
  assert.deepEqual(verified.card.cars,['rossini-scarlatta','rossini-gt']);
  assert.deepEqual(await body(publicOp(verified.token)),{card:verified.card});
  assert.deepEqual((await body({op:'board'},a)).entries[0],{car:feature.car,wrap:''});
  await admin(()=>q('update public.entitlements set revoked_at=now() where user_id=$1',[b]));
  await body(publicOp(verified.token),null,404);
  assert.deepEqual((await body({op:'board'},a)).entries,[{car:publisher.car,wrap:publisher.wrap}]);
  await body(feature,b,409);
  await body({op:'revoke'},b);
});

test('only separately listed snapshots appear, newest first regardless of spending, with no score or identity',async()=>{
  const other=await body(stock,b);
  const first={car:publisher.car,wrap:publisher.wrap};
  const second={car:stock.car,wrap:stock.wrap};
  assert.deepEqual(await body({op:'board'},b),{entries:[first]});
  const listed=await body({...stock,listed:true},b);
  await body(publicOp(other.token),null,404);
  assert.deepEqual(await body({op:'board'},b),{entries:[second,first]});
  await body(publisher,a);
  assert.deepEqual(await body({op:'board'},b),{entries:[first,second]});
  const unlisted=await body({...stock,listed:false},b);
  await body(publicOp(listed.token),null,404);
  assert.deepEqual(await body({op:'board'},b),{entries:[first]});
  await body({op:'revoke'},b);
  await body(publicOp(unlisted.token),null,404);
});

test('budgets persist by operation, reset after one minute, and never prevent link revocation',async()=>{
  await admin(()=>q('delete from public.ultra_showcase_limits where user_id=$1',[b]));
  let link;
  for(let i=0;i<12;i++)link=await body(stock,b);
  await body(stock,b,429);
  for(let i=0;i<20;i++)await body({op:'board'},b);
  await body({op:'board'},b,429);
  await body({op:'board'},a);
  await body(publicOp(link.token));
  await admin(()=>q("update public.ultra_showcase_limits set requests=119 where user_id=$1 and op='public'",[b]));
  await body(publicOp(link.token));
  await body(publicOp(link.token),null,429);
  await body({op:'revoke'},b);
  await body(publicOp(link.token),null,404);
  await admin(()=>q("update public.ultra_showcase_limits set opened_at=now()-interval '61 seconds' where user_id=$1",[b]));
  const renewed=await body(stock,b);
  await body({op:'board'},b);
  await body(publicOp(renewed.token));
  assert.deepEqual((await q('select requests from public.ultra_showcase_limits where user_id=$1',[b])).map(r=>r.requests),[1,1,1]);
  await body({op:'revoke'},b);
});

test('per-account and global shutdowns block reads and new shares, never withdrawal',async()=>{
  const {token}=await body(publisher,a);
  await admin(()=>q("update public.ultra_policy set disabled='{social}' where user_id=$1",[a]));
  await body(publicOp(token),null,404);await body(publisher,a,403);
  assert.deepEqual(await body({op:'board'},b),{entries:[]});
  assert.deepEqual(await body({op:'revoke'},a),{ok:true});
  await admin(()=>q("update public.ultra_policy set disabled='{}' where user_id=$1",[a]));
  const again=await body(publisher,a);
  env.ULTRA_OFF='cases, social';
  await body(publicOp(again.token),null,404);await body(publisher,a,403);await body({op:'board'},b,403);
  await body({op:'revoke'},a);
  env.ULTRA_OFF='';
  await body(publicOp(again.token),null,404);
});

test('new items stay private, lost ownership, refunds and account deletion remove cards and entries',async()=>{
  const {token,card}=await body(publisher,a);
  await admin(()=>q("update public.ultra_wallets set state=jsonb_set(state,'{owned}',(state->'owned')||jsonb_build_array('starter_wrap')) where user_id=$1",[a]));
  assert.deepEqual(await body(publicOp(token)),{card});
  await admin(()=>q("update public.ultra_wallets set state=jsonb_set(state,'{owned}',(state->'owned')-'coastline_tee') where user_id=$1",[a]));
  await body(publicOp(token),null,404);
  const again=await body(publisher,a);
  await admin(()=>q("update public.ultra_wallets set state=jsonb_set(state,'{refunds}','[{}]'::jsonb) where user_id=$1",[a]));
  await body(publicOp(again.token),null,404);
  assert.deepEqual(await body({op:'board'},a),{entries:[]});
  const final=await body(publisher,a);
  await admin(()=>q('delete from auth.users where id=$1',[a]));
  await body(publicOp(final.token),null,404);
  assert.deepEqual(await q('select * from public.ultra_showcases'),[]);
  assert.deepEqual(await q('select * from public.ultra_showcase_limits where user_id=$1',[a]),[]);
});
