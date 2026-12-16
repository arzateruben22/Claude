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
const publisher={op:'publish',car:'rossini-brio',wrap:'aurora_wrap'};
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
    'vela-e','rossini-brio','rossini-brio','private_name',null,{},42],owned:['starter_wrap']}};
  await q('insert into public.ultra_wallets(user_id,revision,state) values ($1,1,$2)',[a,JSON.stringify(wallet)]);
  await q('insert into public.ultra_saves(user_id,revision,data) values ($1,1,$2)',[a,JSON.stringify(save)]);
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
      const x=await one('select public.ultra_showcase($1,$2,$3,$4,$5,$6) as payload',
        [r.p_op,r.p_user,r.p_hash,r.p_car,r.p_wrap,JSON.stringify(r.p_catalog)]);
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
      "select public.ultra_showcase('board',null,null,null,null,'{}')"])
      await assert.rejects(q(s),/permission denied/);
  });
});
test('only token reads are anonymous, age band and switch gate sharing',async()=>{
  for(const op of [stock,{op:'revoke'},{op:'board'}])await body(op,null,401);
  await body(stock,'invalid',401);await body(stock,b,403);await body({op:'board'},b,403);
  await body(publicOp('no token'),null,404);
  await body({...publisher,user:a},a,400);await body({...publisher,score:500},a,400);
  await body({...publisher,car:'private_name'},a,400);
  await body({...publisher,car:'rossini-corsa'},a,409);
  await body({...publisher,wrap:'starter_wrap'},a,409);
  await body({...publisher,wrap:'coastline_tee'},a,400);
  await body({...publisher,car:'x'.repeat(1100)},a,413);
});

test('owner-approved snapshot is allowlisted and featured first, token rotates and only its digest persists',async()=>{
  const first=await body(publisher,a);
  assert.match(first.token,/^[0-9a-f]{48}$/);
  assert.deepEqual(first.card,{cars:['rossini-brio','rossini-gt','vela-e'],wraps:['aurora_wrap','midnight_chrome'],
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
test('board compares verified style counts only, with no model credit or local grades',async()=>{
  await admin(()=>q('update public.ultra_policy set age_band=18 where user_id=$1',[b]));
  const other=await body(stock,b);
  assert.deepEqual(other.card,{cars:['rossini-gt'],wraps:[],outfits:[],badges:[]});
  assert.deepEqual(await body({op:'board'},b),{entries:[
    {car:'rossini-brio',wrap:'aurora_wrap',score:4},{car:'rossini-gt',wrap:'',score:0}]});
  await body({op:'revoke'},b);
  await body(publicOp(other.token),null,404);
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
});
