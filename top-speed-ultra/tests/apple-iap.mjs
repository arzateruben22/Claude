// Node 24. Ephemeral ES256 fixtures stand in for Apple's trust service. No
// Apple keys, receipts, network, iPhone or App Store account are used.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { PRODUCTS } from '../src/ultra/rules.ts';

const require = createRequire(import.meta.url);
const bundle = 'com.topspeedoc.ultra';
const account = randomUUID(), approval = randomUUID();
const { privateKey, publicKey } = generateKeyPairSync('ec', {namedCurve:'prime256v1'});
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function signed(value) {
  const body = encode({alg:'ES256'}) + '.' + encode(value);
  return body + '.' + sign('sha256', Buffer.from(body), {key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
function checked(jws) {
  const [header,body,sig] = jws.split('.');
  if (!verify('sha256', Buffer.from(header+'.'+body), {key:publicKey,dsaEncoding:'ieee-p1363'}, Buffer.from(sig,'base64url')))
    throw new Error('Invalid fixture signature');
  return JSON.parse(Buffer.from(body,'base64url'));
}
class FixtureVerifier {
  constructor(roots, online, env, app) {
    assert.equal(online,true);
    assert.equal(env,'Sandbox');
    assert.equal(app,bundle);
    assert.equal(roots.length,1);
  }
  verifyAndDecodeTransaction(jws) { return checked(jws); }
  verifyAndDecodeNotification(jws) { return checked(jws); }
}
let ca;
globalThis.Deno = {env:{get:k=> k==='APPLE_ROOT_CA_G3_DER_BASE64' ? ca : undefined}};
async function load(entry, env={}) {
  const { outputFiles } = await build({
    entryPoints:[entry], format:'cjs', platform:'node', bundle:true, write:false,
    external:['npm:*'], define:{'import.meta.env':JSON.stringify(env),'__IOS_APP__':'true'},
  });
  const target = {};
  const imports = id => id==='npm:@apple/app-store-server-library@3.1.0' ?
    {SignedDataVerifier:FixtureVerifier,Environment:{SANDBOX:'Sandbox'}} : require(id);
  new Function('require','module',outputFiles[0].text)(imports,target);
  return target.exports;
}

const {verifyApple,verifyAppleNotification} = await load('server/supabase/functions/_shared/apple.ts');
const now = Date.now();
const model = {
  transactionId:'919200001',originalTransactionId:'919200001',
  bundleId:bundle,environment:'Sandbox',appAccountToken:account.toUpperCase(),
  purchaseDate:now-10000,signedDate:now,quantity:1,inAppOwnershipType:'PURCHASED',
  productId:bundle+'.gem_pack_100',price:990,currency:'USD',storefront:'USA',type:'Consumable',
};
const jws = signed(model);
await assert.rejects(verifyApple(jws,account), /trust root unavailable/);
ca = publicKey.export({type:'spki',format:'der'}).toString('base64');
const proof = await verifyApple(jws,account);
assert.deepEqual(proof,{id:model.transactionId,originalId:model.transactionId,product:'gem_pack_100',
  purchaseAt:model.purchaseDate,expiresAt:undefined,revoked:false});
await assert.rejects(verifyApple(jws,randomUUID()));
const altered = jws.replace(encode(model),encode({...model,price:4990}));
await assert.rejects(verifyApple(altered,account), /signature/);
for (const bad of [
  {bundleId:'unknown'}, {environment:'Production'}, {environment:'Xcode'}, {appAccountToken:undefined},
  {transactionId:'0'}, {originalTransactionId:'invalid'}, {productId:bundle+'.credits'},
  {price:99}, {price:undefined}, {currency:'EUR'}, {quantity:2},
  {inAppOwnershipType:'FAMILY_SHARED'}, {type:'Non-Consumable'}, {isUpgraded:true},
  {purchaseDate:now+120000}, {signedDate:0}, {revocationDate:-1}, {revocationReason:1},
]) await assert.rejects(verifyApple(signed({...model,...bad}),account),/Ineligible/);
const club = {...model,type:'Auto-Renewable Subscription',price:4990,transactionId:'919200002',
  productId:bundle+'.club',expiresDate:now+300000};
const renewal = await verifyApple(signed(club),account);
assert.deepEqual(await verifyApple(signed({...club,storefront:'CAN'}),account),renewal);
assert.equal((await verifyApple(signed({...club,currency:'CAD'}),account,true)).review,'price');
assert.equal(renewal.id,club.transactionId);
assert.equal(renewal.originalId,model.transactionId);
assert.equal(renewal.expiresAt,club.expiresDate);
await assert.rejects(verifyApple(signed({...club,expiresDate:undefined}),account));
await assert.rejects(verifyApple(signed({...club,expiresDate:1}),account));
const starter = {...model,type:'Non-Consumable',price:2990,transactionId:'919200003',productId:bundle+'.starter'};
assert.equal((await verifyApple(signed(starter),account)).id,starter.originalTransactionId);
const event = (type,info) => signed({notificationType:type,data:{signedTransactionInfo:info}});
const refund = event('REFUND',signed({...model,revocationDate:now}));
assert.deepEqual(await verifyAppleNotification(refund),{accountId:account,tx:{...proof,revoked:true}});
assert.deepEqual(await verifyAppleNotification(event('DID_RENEW',signed(club))),{accountId:account,tx:renewal});
assert.deepEqual(await verifyAppleNotification(event('ONE_TIME_CHARGE',jws)),{accountId:account,tx:proof});
await assert.rejects(verifyAppleNotification(event('REFUND',jws)));
await assert.rejects(verifyAppleNotification(event('ONE_TIME_CHARGE',altered)));
await assert.rejects(verifyAppleNotification(refund+'A'));
assert.equal(await verifyAppleNotification(event('TEST',null)),null);
console.log('PASS sandbox receipt validation, account binding, renewal, restore, revocation, signed notification fixtures');

// The numbered OC Hypercar (owner, 2026-12-21): the store's own ledger settles it. What Apple charged is recorded, never
// refused, and a sandbox purchase is always marked a test, so it can't take one of the 200.
const car = {...model,type:'Non-Consumable',price:24990,transactionId:'919200010',originalTransactionId:'919200010',
  productId:bundle+'.hypercar_founder'};
const carProof = {id:'919200010',originalId:'919200010',product:'hypercar_founder',purchaseAt:car.purchaseDate,revoked:false,
  car:{cents:2499,currency:'usd',test:true}};
assert.deepEqual(await verifyApple(signed(car),account),carProof);
assert.deepEqual((await verifyApple(signed({...car,price:3800000,currency:'JPY'}),account)).car,{cents:380000,currency:'jpy',test:true});
for (const bad of [{type:'Consumable'}, {environment:'Production'}, {appAccountToken:undefined}, {quantity:2},
  {inAppOwnershipType:'FAMILY_SHARED'}, {productId:bundle+'.hypercar_regular'}, {bundleId:'unknown'}])
  await assert.rejects(verifyApple(signed({...car,...bad}),account),/Ineligible/);
await assert.rejects(verifyApple(signed(car),randomUUID()),/Ineligible/);
assert.deepEqual(await verifyAppleNotification(event('ONE_TIME_CHARGE',signed(car))),{accountId:account,tx:carProof});
assert.equal((await verifyAppleNotification(event('REFUND',signed({...car,revocationDate:now})))).tx.revoked,true);
assert.equal(await verifyAppleNotification(event('ONE_TIME_CHARGE',signed({...car,productId:bundle+'.hypercar_regular'}))),null);
console.log('PASS the numbered car: account-bound, once for good, any price recorded, always a test in the sandbox; the regular car is left to the phone');

const client = await load('src/store/iap.ts',{VITE_OC_PRIVACY_URL:'https://example.test/privacy'});
assert.equal(await client.ultraPrice('club'),null);
assert.equal(await client.restoreUltra(account,async()=>{},false),0);
const ops = [];
let cents = '99', status = 'purchased', restore = [];
const t = {id:model.transactionId,productId:model.productId,signedTransactionInfo:jws};
globalThis.webkit = {messageHandlers:{ocUltraStore:{postMessage:async request=>{
  ops.push(request.op);
  if (request.op === 'price') return {displayPrice:cents==='499'?'$4.99':'$0.99',cents};
  assert.equal(request.account,account);
  if (request.op === 'purchase') {
    assert.equal(request.price,'$0.99');
    assert.equal(request.productId,model.productId);
    return {...t,status};
  }
  if (request.op === 'finish') return true;
  return restore;
}}}};
const verifyReceipt = async body => {
  ops.push('grant');
  assert.equal(body.op,'apple');
  assert.deepEqual(await verifyApple(body.signedTransactionInfo,account),proof);
};
const purchase = async check => {
  assert.equal(await client.ultraPrice(proof.product),'$0.99');
  await client.purchaseUltra(account,proof.product,approval,check,async token=>{
    assert.equal(token,approval);
    ops.push('extend-approval');
  });
};
await assert.rejects(client.purchaseUltra(account,proof.product,approval,verifyReceipt));
await purchase(async body=>{assert.equal(body.approval,approval);await verifyReceipt(body);});
assert.deepEqual(ops.splice(0),['price','purchase','grant','finish']);
await assert.rejects(purchase(async()=>{throw new Error('offline');}),/offline/);
assert.deepEqual(ops.splice(0),['price','purchase']);
status='pending';
await assert.rejects(purchase(verifyReceipt),/Waiting for Apple approval/);
assert.deepEqual(ops.splice(0),['price','purchase','extend-approval']);
restore=[t];
assert.equal(await client.restoreUltra(account,verifyReceipt,false),1);
assert.deepEqual(ops.splice(0),['pending','grant','finish']);
for (status of ['cancelled','invalid']) {
  await assert.rejects(purchase(verifyReceipt));
  assert.deepEqual(ops.splice(0),['price','purchase']);
}
restore = [t,t];
assert.equal(await client.restoreUltra(account,verifyReceipt),1);
assert.deepEqual(ops.splice(0),['restore','grant','finish']);
restore = [{...t,id:'919200005',signedTransactionInfo:altered},t];
await assert.rejects(client.restoreUltra(account,verifyReceipt,false),/still pending/);
assert.deepEqual(ops.splice(0),['pending','grant','grant','finish']);
cents = '499';
assert.equal(await client.ultraPrice(proof.product),null);
assert.equal(await client.ultraPrice('club'),'$4.99'); // Localized string belongs to StoreKit.
assert.match(client.CLUB_TERMS('$4.99'),/\$4.99 per month.*automatically.*24 hours.*cancel/i);
assert.match(client.CLUB_LINKS.manage,/apps\.apple\.com\/account\/subscriptions/);
assert.match(client.CLUB_LINKS.terms,/stdeula/);
assert.equal(await (await load('src/store/iap.ts')).ultraPrice('club'),null);
assert.equal(await (await load('src/store/iap.ts',{VITE_OC_PRIVACY_URL:'http://example.test'})).ultraPrice('club'),null);
console.log('PASS quoted price, no charge on missing quote, cancellation, pending, failure, retry, finish after commit, terms and privacy gate');

const file = path => readFileSync(path,'utf8');
const native = file('ios-app/ios/App/App/OCApple.swift');
const project = file('ios-app/ios/App/App.xcodeproj/project.pbxproj');
assert.equal(project.split('OCApple.swift in Sources').length,3);
assert.equal(project.split('CODE_SIGN_ENTITLEMENTS = App/App.entitlements;').length,3);
assert.match(native,/message\.frameInfo\.isMainFrame/);
assert.match(native,/request.nonce = SHA256.hash/);
assert.match(native,/#if DEBUG[\s\S]+app.environment == \.sandbox[\s\S]+\.purchase\(options: \[\.appAccountToken/);
const docs = file('ios-app/store/products.md');
for (const item of PRODUCTS) {
  assert.ok(native.includes('"'+item.id+'"'),item.id);
  assert.ok(docs.includes(bundle+'.'+item.id),item.id);
}
console.log('PASS Xcode target membership and all '+PRODUCTS.length+' native products match the shared catalog and product guide');
