// Node 24 + local PGlite, no cloud, browser or on-foot build. From top-speed-ultra:
// npm install --prefix tests/out/r8-db --no-save --ignore-scripts @electric-sql/pglite@0.3.15
// node server/supabase/tests/ultra-accounts.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '../../../tests/out/r8-db/node_modules/@electric-sql/pglite/dist/index.js';
import { notify } from '../functions/_shared/notify.ts';
import { SETTINGS_V } from '../functions/_shared/settings-version.ts';
import { handleUltra, grantApple as grantVerified, Refused } from '../functions/_shared/ultra.ts';

// Compare the JSON that crosses the function boundary. Optional undefined
// receipt fields disappear in JSONB and in the first response alike.
const grantApple=async(...args)=>Response.json(await grantVerified(...args)).json();
const db=new PGlite();
const a='11111111-1111-1111-1111-111111111111';
const b='22222222-2222-2222-2222-222222222222';
const c='33333333-3333-3333-3333-333333333333';
const env={SUPABASE_SERVICE_ROLE_KEY:'mock',SUPABASE_URL:'https://test.invalid',ULTRA_GARAGE:'1',ULTRA_WARDROBE:'1',ULTRA_CHECKOUT:'sandbox'};
const oldFetch=globalThis.fetch;
const query=async (sql,args=[]) => (await db.query(sql,args)).rows;
const single=async (sql,args=[]) => (await query(sql,args))[0];
const rpc={
  ultra_apply:['p_user','p_expected','p_state','p_source'],
  ultra_save:['p_user','p_expected','p_data'],
  ultra_pending:['p_user','p_approval'],
  ultra_authorize:['p_user','p_expected','p_request','p_product','p_parent','p_agreed'],
};
const failures=[];
before(async()=>{
  const sql=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  await db.exec(sql('stub-supabase.sql'));
  for(const file of ['0001_oc_ultra_store','0002_founder_serials','0003_ultra_accounts','0006_tempesta_legacy']){
    const migration=sql('../migrations/'+file+'.sql');
    await db.exec(migration);
    await db.exec(migration);
  }
  await query('insert into auth.users(id) values($1)',[c]);
  globalThis.Deno={env:{get:name=>env[name]}};
  globalThis.fetch=async(url,init)=>{
    const {pathname,searchParams}=new URL(url);
    const reply=(result,status=200)=>Response.json(result,{status});
    if(pathname==='/auth/v1/user'){
      const id=init.headers.Authorization?.split(' ')[1];
      return [a,b,c].includes(id)?reply({id}):reply(null,401);
    }
    if(pathname==='/auth/v1/admin/users/'+c){
      if(init.method==='GET')return reply({id:c,identities:[]});
      assert.equal(init.method,'DELETE');
      await db.exec('reset role');
      await query('delete from auth.users where id=$1',[c]);
      await db.exec('set role service_role');
      return reply({});
    }
    const body=init.body?JSON.parse(init.body):null;
    const table=pathname.split('/').pop();
    try{
      if(init.method==='GET'){
        assert.ok(['ultra_wallets','ultra_policy','ultra_saves','ultra_tempesta_legacy'].includes(table));
        const fields=searchParams.get('select');
        assert.ok(['state','age_band,country,disabled','revision,data','user_id'].includes(fields));
        return reply(await query('select '+fields+' from public.'+table+' where user_id=$1',
          [searchParams.get('user_id').slice(3)]));
      }
      const keys=rpc[table];
      assert.ok(keys);
      const args=keys.map(k=>typeof body[k]==='object'?JSON.stringify(body[k]):body[k]);
      const params=keys.map((_,i)=>'$'+(i+1)).join(',');
      const {result}=await single('select public.'+table+'('+params+') as result',args);
      return reply(result);
    }catch(error){failures.push(error.message);return reply({code:error.code,message:error.message},409);}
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
  await request(a,{...save,revision:1,data:{...data,'tsu.settings':{v:1}}});
  await request(a,{...save,revision:2,data:{...data,'tsu.settings':{v:SETTINGS_V}}});
  for(const v of [-1,0,1.5,'7',SETTINGS_V+1])
    await request(a,{...save,revision:3,data:{...data,'tsu.settings':{v}}},400);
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
  const action=payment('gem_pack_100','order-1',3);
  const denied=receipt('1701');
  signed.set('denied',{user:a,data:denied});
  const deniedResult=await apple(a,'denied');
  assert.equal(deniedResult.ledger.held[0].reason,'approval');
  assert.equal(deniedResult.ledger.gems,0);
  assert.deepEqual(await apple(a,'denied'),deniedResult);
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
  const reused=await grantApple(a,receipt('1703'));
  assert.equal(reused.ledger.gems,110);
  assert.equal(reused.ledger.held.at(-1).reason,'approval');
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
  const missing=await grantApple(a,receipt('3099','club',{originalId:'3000',expiresAt}));
  assert.equal(missing.ledger.held.at(-1).reason,'subscription');
  assert.equal(missing.ledger.clubUntil,0);
  await auth(a,payment('club','member',initial.revision+1),{agreed:true});
  const start=await grantApple(a,receipt('3000','club',{expiresAt}));
  assert.equal(start.ledger.gems,0);
  // A refund does not invalidate a later real renewal. Neither an emergency
  // freeze nor a changed policy can silently lose a verified paid period.
  await grantApple(a,receipt('3000','club',{expiresAt,revoked:true}));
  await policy(a,13,'BE');
  await db.exec("reset role;update ultra_policy set disabled='{checkout}' where user_id='"+a+"';set role service_role");
  env.ULTRA_OFF='checkout';
  env.ULTRA_CHECKOUT='';
  await auth(a,payment('club','blocked',(await read(a)).revision),{agreed:true,parentApproved:true},403);
  const renew=await grantApple(a,receipt('3100','club',{originalId:'3000',expiresAt:expiresAt+60000}));
  assert.equal(renew.ledger.clubUntil,expiresAt+60000);
  assert.equal(renew.ledger.gems,0);
  assert.ok(renew.ledger.owned.some(x=>x.startsWith('club_')));
  env.ULTRA_OFF='';
  env.ULTRA_CHECKOUT='sandbox';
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
  await assert.rejects(query("select ultra_pending($1,$2)",[a,b]),/permission denied/);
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

test('Ask to Buy extends one approval once and settles after a checkout freeze',async()=>{
  await policy(c,13);
  const initial=await auth(c,payment('gem_pack_500','ask',0),{parentApproved:true});
  const pending={op:'pending',approval:initial.approval};
  await request(a,pending,409);
  const extended=await request(c,pending);
  assert.equal(extended.expires-initial.expires,7*86400000-900000);
  assert.deepEqual(await request(c,pending),extended);
  // Advance the simulated provider purchase one hour after review without
  // requiring any client-supplied timestamps in the real pending endpoint.
  await db.exec('reset role');
  await query("update ultra_approvals set issued_at=issued_at-interval '1 hour',expires_at=expires_at-interval '1 hour' where approval=$1",[initial.approval]);
  const approved=await single('select * from ultra_approvals where approval=$1',[initial.approval]);
  assert.equal(approved.parent_approved,true);
  assert.equal(approved.policy.age_band,13);
  await db.exec('set role service_role');
  await policy(c,13,'BE');
  env.ULTRA_OFF='checkout';
  await auth(c,payment('gem_pack_500','later',0),{parentApproved:true},403);
  const tx=receipt('4100','gem_pack_500');
  signed.set('deferred',{user:c,data:tx});
  const result=await apple(c,'deferred');
  assert.equal(result.ledger.gems,550);
  assert.deepEqual(await grantApple(c,tx),result);
  await request(c,pending,409);
  env.ULTRA_OFF='';
});

test('a paid but unrecognized amount is held exactly once with no grant and can be refunded',async()=>{
  const tx=receipt('4200','gem_pack_100',{review:'price'});
  const first=await grantApple(c,tx);
  assert.equal(first.ledger.gems,550);
  assert.equal(first.ledger.held[0].reason,'price');
  assert.equal(first.ledger.held[0].status,'review');
  assert.deepEqual(await grantApple(c,tx),first);
  const reversed=await grantApple(c,{...tx,revoked:true});
  assert.equal(reversed.ledger.held.length,0);
  assert.equal(reversed.ledger.gems,550);
  assert.deepEqual(await grantApple(c,tx),reversed);
});

test('verified notification classification, deleted account cascade and outage handling',async()=>{
  const send=verify=>notify(new Request(env.SUPABASE_URL,{method:'POST',body:JSON.stringify({signedPayload:'test'})}),verify);
  assert.equal((await send(async()=>null)).status,200);
  assert.equal((await send(async()=>{throw new Error('verifier down');})).status,503);
  // apple.ts claims() refuses an ineligible transaction with Refused 422: acknowledged, never retried for days.
  assert.equal((await send(async()=>{throw new Refused(422,'Ineligible App Store transaction');})).status,200);
  const tx=receipt('4100','gem_pack_500');
  assert.equal((await send(async()=>({accountId:c,tx}))).status,204);
  assert.equal((await send(async()=>({accountId:a,tx}))).status,200);
  const get=globalThis.fetch;
  globalThis.fetch=async()=>Response.json({code:'XX000'},{status:503});
  try{assert.equal((await send(async()=>({accountId:c,tx}))).status,503);}
  finally{globalThis.fetch=get;}
  await request(null,{op:'delete',confirm:'DELETE'},401);
  await request(c,{op:'delete'},503);
  assert.equal((await read(c)).gems,550);
  assert.deepEqual(await request(c,{op:'delete',confirm:'DELETE',user_id:a}),{deleted:true});
  assert.equal((await send(async()=>({accountId:c,tx}))).status,200);
  await db.exec('reset role');
  for(const t of ['ultra_wallets','ultra_saves','ultra_policy','ultra_journal','ultra_apple_receipts','ultra_approvals'])
    assert.deepEqual(await query('select user_id from '+t+' where user_id=$1',[c]),[]);
  assert.equal((await single('select id from auth.users where id=$1',[a])).id,a);
});
