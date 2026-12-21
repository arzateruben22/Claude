// Integration check for 8A + 8B. While branches are separate, pass the 8A
// src/ultra directory as the first argument. No server or browser needed.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const wallet = resolve(process.argv[2] || 'src/ultra');
const {outputFiles:[js]} = await build({
  bundle:true,write:false,platform:'node',format:'cjs',define:{'import.meta.env':'{}'},
  alias:{'src-wallet':wallet},
  plugins:[{name:'shared-bridge',setup(b) {
    b.onResolve({filter:/^\.\.?\/bridge$/},()=>({path:resolve('src/ultra/bridge.ts')}));
  }}],
  stdin:{resolveDir:process.cwd(),contents:`
    export {startWallet,wallet,context,reloadWallet} from 'src-wallet/wallet';
    export {setAuthority} from 'src-wallet/authority';
    export {fresh,transact} from 'src-wallet/rules';
    export {CROWN,equip,saved,change,defaults} from './src/ultra/wardrobe/outfits';
  `},
});
const store=new Map(), mod={};
globalThis.window = new EventTarget();
globalThis.localStorage = {getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
new Function('module',js.text)(mod);
const {startWallet,wallet:current,context,setAuthority,reloadWallet,fresh,transact,CROWN,equip,saved,change,defaults} = mod.exports;
const id='jas-cruz';
const classic=change(defaults(),CROWN,'classic');
const muse=change(defaults(),CROWN,'muse');
const seed = () => ({...fresh(Date.now()),owned:[CROWN]});
store.set('oc.ultra.sandbox.v1',JSON.stringify(seed()));
startWallet();
assert(context().sandbox);
assert(await equip(id,classic));
assert.equal(current().equipped.outfit,CROWN);
const a=seed(), b=seed();
async function switchTo(account,data) {
  setAuthority(account ? {account,policy:()=>({}),read:async()=>data,submit:async action=>{
    const next=transact(data,action,context()); Object.assign(data,next); return next;
  }}:null);
  await reloadWallet();
}
await switchTo('owner-a',a);
assert.deepEqual(saved(id),defaults());
assert(await equip(id,muse));
assert.equal(current().equipped.outfit,CROWN);
assert.deepEqual(saved(id),muse);
await switchTo('owner-b',b);
assert.deepEqual(saved(id),defaults());
assert(await equip(id,classic));
assert.equal(current().equipped.outfit,CROWN);
await switchTo('owner-a',a);
assert.deepEqual(saved(id),muse);
assert(await equip(id,defaults()));
assert.equal(current().equipped.outfit,undefined);
await switchTo('owner-b',b);
assert.deepEqual(saved(id),classic);
await switchTo(null);
assert.deepEqual(saved(id),classic);
assert.equal(current().equipped.outfit,CROWN);
console.log('PASS 8A wallet + Wardrobe, independent guest and two authenticated fixture ledgers, equip and remove');
