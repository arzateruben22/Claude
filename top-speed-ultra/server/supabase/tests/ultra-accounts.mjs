// Node 24 + local PGlite, no cloud, browser or on-foot build. From top-speed-ultra:
// npm install --prefix tests/out/r8-db --no-save --ignore-scripts @electric-sql/pglite@0.3.15
// node server/supabase/tests/ultra-accounts.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '../../../tests/out/r8-db/node_modules/@electric-sql/pglite/dist/index.js';
import { handleUltra, grantApple as grantVerified } from '../functions/_shared/ultra.ts';

// Compare the JSON that crosses the function boundary. Optional undefined
// receipt fields disappear in JSONB and in the first response alike.
const grantApple=async(...args)=>Response.json(await grantVerified(...args)).json();
const db=new PGlite();
const a='11111111-1111-1111-1111-111111111111';
const b='22222222-2222-2222-2222-222222222222';
const env={SUPABASE_URL:'https://test.invalid',ULTRA_GARAGE:'1',ULTRA_WARDROBE:'1',ULTRA_CHECKOUT:'sandbox'};
const oldFetch=globalThis.fetch;
const query=async (sql,args=[]) => (await db.query(sql,args)).rows;
const single=async (sql,args=[]) => (await query(sql,args))[0];
const rpc={
  ultra_apply:['p_user','p_expected','p_state','p_source'],
  ultra_save:['p_user','p_expected','p_data'],
  ultra_authorize:['p_user','p_expected','p_request','p_product','p_parent','p_agreed'],
};
const failures=[];
before(async()=>{
  const sql=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  await db.exec(sql('stub-supabase.sql'));
  for(const file of ['0001_oc_ultra_store','0002_founder_serials','0003_ultra_accounts']){
    const migration=sql('../migrations/'+file+'.sql');
    await db.exec(migration);
    await db.exec(migration);
  }
  globalThis.Deno={env:{get:name=>env[name]}};
  globalThis.fetch=async(url,init)=>{
    const {pathname,searchParams}=new URL(url);
    const reply=(result,status=200)=>Response.json(result,{status});
    if(pathname==='/auth/v1/user'){
      const id=init.headers.Authorization?.split(' ')[1];
      return [a,b].includes(id)?reply({id}):reply(null,401);
    }
    const body=init.body?JSON.parse(init.body):null;
    const table=pathname.split('/').pop();
    try{
      if(init.method==='GET'){
        assert.ok(['ultra_wallets','ultra_policy','ultra_saves'].includes(table));
        const fields=searchParams.get('select');
        assert.ok(['state','age_band,country,disabled','revision,data'].includes(fields));
        return reply(await query('select '+fields+' from public.'+table+' where user_id=$1',
          [searchParams.get('user_id').slice(3)]));
      }
      const keys=rpc[table];
      assert.ok(keys);
      const args=keys.map(k=>typeof body[k]==='object'?JSON.stringify(body[k]):body[k]);
      const params=keys.map((_,i)=>'$'+(i+1)).join(',');
      const {result}=await single('select public.'+table+'('+params+') as result',args);
      return reply(result);
    }catch(error){failures.push(error.message);return reply({message:error.message},409);}
  };
  await db.exec('set role service_role');
});
after(async()=>{
  globalThis.fetch=oldFetch;
  delete globalThis.Deno;
  await db.close();
});
const signed=new Map();
async function verify(s,user){
  const tx=signed.get(s);
  if(!tx || user!==tx.user)throw new Error('Verification failed');
  return tx.data;
}
async function request(user,body,status=200){
  const req=new Request(env.SUPABASE_URL+'/functions/v1/ultra-wallet',{method:'POST',
    headers:user?{Authorization:'Bearer '+user}:{},body:JSON.stringify(body)});
  const result=await handleUltra(req,verify);
  const data=await result.json();
  assert.equal(result.status,status,JSON.stringify({body:body.op,data:data.error,recent:failures.at(-1)}));
  return data;
}
const read=async user=>(await request(user,{op:'read'})).ledger;
const submit=(user,action,status,consent={})=>request(user,{op:'submit',action,...consent},status);
const payment=(product,id,revision)=>({type:'payment',product,id,revision});
const auth=(user,action,consent={},status)=>request(user,{op:'authorize',action,...consent},status);
const receipt=(id,product='gem_pack_100',extra={})=>({id,originalId:id,product,purchaseAt:Date.now(),revoked:false,...extra});
const apple=(user,signedTransactionInfo,approval,status)=>request(user,{op:'apple',signedTransactionInfo,approval},status);
async function policy(user,age,country='US'){
  await db.exec('reset role');
  await query("insert into ultra_policy(user_id,age_band,country) values ($1,$2,$3) on conflict(user_id) do update set age_band=$2,country=$3",[user,age,country]);
  await db.exec('set role service_role');
}
async function activity(user,id,event){
  await query('insert into ultra_activity(user_id,event_key,activity) values($1,$2,$3)',[user,id,event]);
}

test('JWT required, unknown eligibility fails closed, no client-authored balances or provider payment',async()=>{
  await request(null,{op:'read'},401);
  await request('unknown',{op:'save',revision:0,data:{}},401);
  const first=await request(a,{op:'read',user_id:b});
  assert.equal(first.policy.age,0);
  assert.equal(first.ledger.gems,0);
  await auth(a,payment('gem_pack_100','pay1',0),{},403);
  await submit(a,{type:'event',event:'tutorial',revision:0,id:'event1',amount:100},400);
  await submit(a,{type:'event',event:'tutorial',revision:0,id:'event1'},409);
  assert.equal(failures.at(-1),'Unverified activity');
  await submit(a,{type:'open',revision:0,id:'apple/42'},400);
  await policy(a,18);
  await submit(a,payment('gem_pack_100','pay1',0),403);
  await apple(a,'fake',undefined,403);
  assert.equal((await read(a)).gems,0);
});

test('cloud backup has separate revision, account isolation and strict size and key checks',async()=>{
  const profile={v:1,xp:7,credits:314,vehicles:['rossini-gt']};
  const data={'tsu.profile':profile,'tsu.progress':{v:1,miles:50},'tsu.settings':{v:7,quality:'high'}};
  const save={op:'save',revision:0,data};
  const result=await request(a,save);
  assert.deepEqual(result,{revision:1,data});
  assert.deepEqual(await request(a,{op:'load'}),result);
  assert.deepEqual(await request(b,{op:'load',user_id:a}),{revision:0,data:{}});
  await request(a,save,409);
  for(const invalid of [{...data,wallet:{}},{...data,'tsu.progress':{v:1,miles:0,gems:10}},
    {...data,'tsu.profile':{...profile,token:'secret'}},{...data,'tsu.settings':[]},
    {...data,'tsu.profile':{...profile,['__proto__']:{}}},{'tsu.profile':{xp:0}}]){
    await request(a,{...save,revision:1,data:invalid},400);
  }
  await request(a,{...save,data:{'tsu.profile':{text:'x'.repeat(200000)}}},413);
  assert.equal((await read(a)).revision,0);
});

test('audited source required and atomically consumed, retry and stale spend safe',async()=>{
  const e={type:'event',id:'tutorial.1',event:'tutorial',revision:0};
  await activity(a,e.id,e.event);
  await submit(b,e,409);
  await submit(a,{...e,event:'achievement'},409);
  assert.equal((await submit(a,e)).ledger.gems,100);
  assert.equal((await submit(a,e)).ledger.gems,100);
  const buy={type:'buy',id:'purchase1',revision:1,item:'custom_plate'};
  await submit(a,buy);
  await submit(a,{...buy,id:'other'},409);
  assert.equal((await read(a)).gems,0);
  assert.deepEqual((await read(a)).owned,['custom_plate']);
  await activity(a,'tutorial.2','tutorial');
  await submit(a,{...e,id:'tutorial.2',revision:2});
  assert.equal((await read(a)).revision,2);
  assert.ok((await single('select applied_at from ultra_activity where event_key=$1',['tutorial.2'])).applied_at);
});

test('US age, Guardian, Club consent and rollout checks apply to approvals and ordinary purchases',async()=>{
  await policy(b,13);
  await auth(b,payment('starter','start',0),{parentApproved:true},409);
  await auth(b,payment('club','club',0),{parentApproved:true},403);
  await auth(b,payment('gem_pack_100','p1',0),{},403);
  await auth(b,payment('gem_pack_100','p1',0),{parentApproved:true});
  await submit(b,{type:'buy',revision:0,item:'custom_plate',id:'b1'},403);
  await policy(b,18,'BE');
  await auth(b,payment('starter','start',0),{},409);
  await policy(b,18);
  env.ULTRA_WARDROBE='0';
  await auth(b,payment('starter','start',0),{},409);
  env.ULTRA_WARDROBE='1';
  env.ULTRA_CHECKOUT='live';
  await auth(b,payment('gem_pack_100','p1',0),{},403);
  env.ULTRA_CHECKOUT='sandbox';
  env.ULTRA_OFF='cases';
  await auth(b,payment('starter','start',0),{},409);
  env.ULTRA_OFF='';
});

test('one authenticated, approved and verified transaction delivers once even after disconnect',async()=>{
  const action=payment('gem_pack_100','order-1',2);
  const denied=receipt('1701');
  signed.set('denied',{user:a,data:denied});
  await apple(a,'denied',undefined,409);
  assert.equal(failures.at(-1),'Missing purchase approval');
  const review=await auth(a,action);
  assert.deepEqual(await auth(a,action),review);
  const tx=receipt('1702');
  signed.set('confirmed',{user:a,data:tx});
  await apple(b,'confirmed',review.approval,403);
  const granted=await apple(a,'confirmed',review.approval);
  assert.equal(granted.ledger.gems,110);
  assert.deepEqual(await apple(a,'confirmed'),granted);
  await assert.rejects(grantApple(b,tx));
  assert.equal(failures.at(-1),'Receipt mismatch');
  await assert.rejects(grantApple(a,receipt('1703')));
  assert.equal(failures.at(-1),'Missing purchase approval');
  assert.equal((await read(b)).gems,0);
  const refunded=await grantApple(a,{...tx,revoked:true});
  assert.equal(refunded.ledger.gems,0);
  assert.equal(refunded.ledger.refunds.at(-1).status,'reversed');
  assert.deepEqual(await grantApple(a,{...tx,revoked:true}),refunded);
  assert.deepEqual(await grantApple(a,tx),refunded);
});

test('refund before purchase, provider delivery without client, and review after spending',async()=>{
  const tx=receipt('2000');
  const reversed=await grantApple(b,{...tx,revoked:true});
  assert.equal(reversed.ledger.refunds[0].status,'pending');
  assert.deepEqual(await grantApple(b,tx),reversed);
  await auth(b,payment('gem_pack_500','offline',1));
  const paid=receipt('2001','gem_pack_500');
  const granted=await grantApple(b,paid);
  assert.equal(granted.ledger.gems,550);
  const rolled=await submit(b,{type:'cases',id:'case1',count:1,revision:2});
  assert.equal(rolled.ledger.cases.length,1);
  const before=rolled.ledger;
  const reviewed=await grantApple(b,{...paid,revoked:true});
  assert.equal(reviewed.ledger.refunds.at(-1).status,'review');
  assert.equal(reviewed.ledger.gems,before.gems);
  const open={type:'open',id:'open1',revision:4};
  const r=await submit(b,open);
  assert.deepEqual(await submit(b,open),r);
  await submit(b,{...open,id:'open2'},409);
  assert.equal(r.ledger.cases.length,0);
  assert.ok(r.ledger.reveal.item);
});

test('subscription renewal follows a verified original period, background notifications pay no daily gems',async()=>{
  const initial=await read(a);
  const now=Date.now(),expiresAt=now+60000;
  await assert.rejects(grantApple(a,receipt('3100','club',{originalId:'3000',expiresAt})));
  await auth(a,payment('club','member',initial.revision),{agreed:true});
  const start=await grantApple(a,receipt('3000','club',{expiresAt}));
  assert.equal(start.ledger.gems,0);
  const renew=await grantApple(a,receipt('3100','club',{originalId:'3000',expiresAt:expiresAt+60000}));
  assert.equal(renew.ledger.clubUntil,expiresAt+60000);
  assert.equal(renew.ledger.gems,0);
  const signIn={type:'signIn',revision:renew.ledger.revision,id:'visit'};
  assert.equal((await submit(a,signIn)).ledger.gems,40);
  assert.equal((await submit(a,signIn)).ledger.gems,40);
});

test('two conflicting orders with the same revision cannot charge twice',async()=>{
  const state=await read(b);
  const purchase={type:'cases',revision:state.revision,count:1};
  const issue=id=>handleUltra(new Request(env.SUPABASE_URL,{method:'POST',headers:{Authorization:'Bearer '+b},
    body:JSON.stringify({op:'submit',action:{...purchase,id}})}),verify);
  const both=await Promise.all([issue('left'),issue('right')]);
  assert.deepEqual(both.map(response=>response.status).sort(),[200,409]);
  const result=await read(b);
  assert.equal(result.gems,state.gems-150);
  assert.equal(result.cases.length,state.cases.length+1);
  assert.equal(result.revision,state.revision+1);
});

test('RLS, service-only writes and original store separation across two users',async()=>{
  await db.exec("reset role;set role authenticated;select set_config('request.jwt.claims','"+JSON.stringify({sub:a})+"',false)");
  for(const table of ['ultra_saves','ultra_wallets']){
    assert.deepEqual(await query('select user_id from '+table),[{user_id:a}]);
    await assert.rejects(query('delete from '+table),/permission denied/);
  }
  for(const table of ['ultra_journal','ultra_approvals','ultra_apple_receipts','ultra_policy','ultra_activity']){
    await assert.rejects(query('select * from '+table),/permission denied/);
  }
  await assert.rejects(query("select ultra_save($1,1,'{}')",[a]),/permission denied/);
  await assert.rejects(query("select ultra_apply($1,1,'{}','{}')",[a]),/permission denied/);
  await assert.rejects(query("select ultra_authorize($1,1,'x','club',true,true)",[a]),/permission denied/);
  await db.exec('reset role;set role anon');
  await assert.rejects(query('select * from ultra_wallets'),/permission denied/);
  await db.exec('reset role');
  assert.deepEqual(await query('select * from purchases'),[]);
  assert.deepEqual(await query('select * from entitlements'),[]);
  const ledger=await single('select revision from ultra_wallets where user_id=$1',[a]);
  const journal=await single('select count(*)::int as n from ultra_journal where user_id=$1',[a]);
  assert.equal(journal.n,ledger.revision);
});
