// No network or persistence. The fake channel rejects every unrecognised operation.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const output = await build({
  stdin:{contents:`
    export * from './src/ultra/showcase';
    export {attachShowcase} from './src/ultra/channel';
    export {recordRun,board} from './src/game/records';
  `,resolveDir:process.cwd()},format:'esm',platform:'node',bundle:true,write:false,
  define:{'import.meta.env':JSON.stringify({VITE_OC_GAME_URL:'https://oc.invalid/play'})},
});
const sc=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'));
assert.deepEqual(sc.groups.map(k=>sc.category(k,1)),['Car','Wrap','Outfit','Badge']);
for(const n of [0,2])assert.deepEqual(sc.groups.map(k=>sc.category(k,n)),['Cars','Wraps','Outfits','Badges']);
const token='42'.repeat(24), calls=[];
const card={cars:['rossini-gt'],wraps:['starter_wrap'],outfits:['aurora_shift_set'],badges:['cn_free_2']};
const row={car:'rossini-gt',wrap:'starter_wrap'};
const link=sc.gameLink+'#showcase='+token;
assert.equal(sc.gameLink,'https://oc.invalid/play');
assert.equal(sc.cardToken('#showcase='+token),token);
for(const bad of ['',token,'#owner','#showcase=','?showcase='+token,'#showcase='+token+'0','#showcase='+token+'&owner'])assert.equal(sc.cardToken(bad),'');
for(const bad of ['http://oc.invalid','https://oc.invalid/play#card','https://oc.invalid/?token=no','https://x:y@oc.invalid','https://','data:text','/local','//oc.invalid','https://oc.invalid/path with spaces'])assert.equal(sc.gameHost(bad),'');
assert.deepEqual(sc.collection(['rossini-gt','rossini-gt','fake'],['starter_wrap','cn_free_2','unknown','aurora_shift_set','prism_garage_lighting']),card);
assert.equal(sc.runLabel({model:row.car,wrap:row.wrap}),'Rossini GT · First Light wrap');
assert.equal(sc.runLabel({car:'Rovente',tune:'Unleashed'}),'Rovente · Wrap unrecorded');
assert.equal(sc.runLabel({model:'vela-e',wrap:''}),'Vela E · No wrap');
await assert.rejects(sc.publish(row.car,row.wrap));
await assert.rejects(sc.loadCard(token));
globalThis.window=new EventTarget();
let connected=false,revoked=false;
sc.attachShowcase({connected:()=>connected,invoke:async req=>{
  calls.push(req);
  if(req.op==='board') return {entries:[{...row,name:'private',score:999}, {...row,car:'unknown'}, {...row,wrap:'coastline_tee'}, {...row,car:'vela-e'}]};
  if(req.op==='revoke'){revoked=true;return {ok:true};}
  if(req.op==='publish')return {card,token};
  if(req.op==='public'&&!revoked)return {card:{...card,cars:['rossini-gt','vela-e'],outfits:['aurora_shift_set','unknown'],balances:100000,name:'private'}};
  throw Error('unavailable');
}});
await assert.rejects(sc.publish(row.car,row.wrap));
await assert.rejects(sc.revoke());
await assert.rejects(sc.styles());
await assert.rejects(sc.loadCard('bad'));
assert.equal(calls.length,0);
assert.deepEqual(await sc.loadCard(token),card);
connected=true;
await assert.rejects(sc.publish('invalid',''));
await assert.rejects(sc.publish('vela-e',''));
assert.deepEqual(sc.collection(['vela-e'],[]).cars,['vela-e']);
await assert.rejects(sc.publish(row.car,'aurora_shift_set'));
assert.deepEqual(await sc.publish(row.car,row.wrap),{url:link,card});
assert.deepEqual(await sc.publish(row.car,row.wrap,true),{url:link,card});
assert.deepEqual(await sc.styles(),[row]);
await sc.revoke(); connected=false;
await assert.rejects(sc.loadCard(token));
assert.deepEqual(calls,[{op:'public',token},{op:'publish',...row,listed:false},{op:'publish',...row,listed:true},{op:'board'},{op:'revoke'},{op:'public',token}]);
const saved=new Map;
globalThis.localStorage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
for(const [score,wrap] of [[2,'starter_wrap'],[7,'cn_free_1'],[4,'']])sc.recordRun({mode:'survival',model:row.car,wrap,score,when:score});
assert.deepEqual(sc.board('survival').map(sc.runLabel),['Rossini GT · Sunset Pier wrap','Rossini GT · No wrap','Rossini GT · First Light wrap']);
console.log('PASS Showcase links, permissions, revocation, field allowlists, separate listing consent, unranked shares and per-run car/paint snapshots');
