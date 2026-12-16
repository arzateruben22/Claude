import assert from 'node:assert/strict';
import {build} from 'esbuild';
const result=await build({entryPoints:['src/ultra/cloudSave.ts'],write:false,bundle:true,format:'esm',define:{'import.meta.env':'{}'}});
const {checked,localSnapshot,restoreOnBoot}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
class Storage extends Map {
  getItem(k){return this.get(k)??null}
  setItem(k,v){if(this.fail===k){this.fail='';throw Error('storage full')}this.set(k,v)}
  removeItem(k){this.delete(k)}
}
const local=new Storage(),tab=new Storage();
const old={'tsu.profile':{v:1,vehicles:['stock'],xp:49,credits:12},'tsu.settings':{v:7},'tsu.progress':{v:1,miles:73}};
for(const [k,v] of Object.entries(old))local.setItem(k,JSON.stringify(v));
local.setItem('ocu.store.session','auth');
local.setItem('oc.ultra.sandbox.v1','wallet');
local.setItem('ocu.store.receipts','prior purchase');
assert.deepEqual(localSnapshot(local),old);
for(const v of [1,2,3,4,5,6,7])checked({...old,'tsu.settings':{v}});
for(const v of [0,-1,1.5,1e6,'6',null])assert.throws(()=>checked({...old,'tsu.settings':{v}}));
assert.throws(()=>checked({...old,'oc.ultra.sandbox.v1':{gems:999}}));
assert.throws(()=>checked({...old,'tsu.profile':{v:55}}));
assert.throws(()=>checked({...old,'tsu.settings':{v:7,huge:'🎵'.repeat(60000)}}));
const update=structuredClone(old);update['tsu.profile'].xp=512;
tab.setItem('ocu.save.restore.v1',JSON.stringify(update));
local.fail='tsu.progress';
assert.throws(()=>restoreOnBoot(local,tab),/storage full/);
assert.deepEqual(localSnapshot(local),old);
restoreOnBoot(local,tab);
assert.deepEqual(localSnapshot(local),update);
assert.deepEqual(JSON.parse(local.getItem('ocu.save.before.v1')),old);
assert.equal(local.getItem('ocu.store.session'),'auth');
assert.equal(local.getItem('oc.ultra.sandbox.v1'),'wallet');
assert.equal(local.getItem('ocu.store.receipts'),'prior purchase');
assert.equal(tab.size,0);
console.log('PASS allowlist, limits, interrupted restore, retry, local backup and untouched receipts/wallet/auth');
