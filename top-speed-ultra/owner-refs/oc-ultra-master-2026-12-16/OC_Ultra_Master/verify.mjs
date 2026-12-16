// Offline verification of the untouched handoff. No installation or network needed.
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const root = fileURLToPath(new URL('.',import.meta.url));
const read = name => readFileSync(join(root,name));
const json = name => JSON.parse(read(name).toString());
const checks = new Map();
for(const line of read('SHA256SUMS').toString().trim().split(/\r?\n/)){
  const [,sha,path] = /^([a-f0-9]{64})  (.+)$/.exec(line) ?? [];
  assert(path && !path.includes('..') && !path.startsWith('/') && !path.includes('\\') && !path.includes(':') && !checks.has(path), 'Invalid file record');
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),sha,'Changed file '+path);
  checks.set(path,sha);
}
const old = Object.values(json('history/source-index.json')).flatMap(entries => Object.values(entries));
for (const {location,sha256} of old) assert.equal(checks.get(location),sha256,location);
console.log('Verified',checks.size,'files and',old.length,'previous file records.');
const map=json('config/integration-map.json');
assert.equal(map.liveEnabled,false);
function verifyPaths(value){
  if(value && typeof value==='object') return Object.values(value).forEach(verifyPaths);
  if(typeof value==='string' && /\.(md|json|glb|png|svg|glsl|mjs|mp4)$/.test(value)) {
    assert(!value.startsWith('history/') && checks.has(value),'Unresolved '+value);
  }
}
verifyPaths(map);
const manifest=json(map.sources.ui);
assert.equal(manifest.assets.length,48);
for (const asset of manifest.assets) assert.equal(checks.get('art-pack/'+asset.path),asset.sha256,asset.path);
const html=read('Preview.html').toString();
for (const [,path] of html.matchAll(/(?:href|src)="([^"#]+)"/g)) assert(checks.has(path),'Preview link '+path);
const sample=json(map.sources.illustratedPool),expanded=json(map.sources.candidatePool);
const store=json(map.sources.store),pass=json(map.sources.season),wardrobe=json(map.sources.wardrobe);
assert.equal(store.liveSalesEnabled,false);
assert.equal(pass.liveSalesEnabled,false);
assert.equal(wardrobe.liveEnabled,false);
assert(store.products.every(p=>p.enabled===false));
const ids = o=>Object.values(o).flat();
assert.deepEqual(ids(sample).sort(),Object.keys(map.illustratedCaseItems).sort());
for(const pool of [sample,expanded]) assert.deepEqual([...pool.ultra].sort(),[...map.collectionMilestone.requiresAll].sort());
assert.equal(map.hover.previewOnly,true);
assert.equal(map.hover.grantsOwnership,false);
assert.equal(map.hover.changesPhysics,false);
const excluded = new Set([...ids(sample),...ids(expanded),...ids(json(map.sources.redemptionOnly)),
 ...Object.keys(json(map.sources.progression).projectPrices), ...Object.values(pass.rewards).map(r=>r.itemId),
 ...store.products.map(p=>p.id)]);
for(const id of [map.collectionMilestone.id,...map.hover.prototypeOrder.map(h=>h.previewId)]) assert(!excluded.has(id),id);
const bc=map.illustratedCaseItems.aurora_shift_set;
for(const fit of Object.values(bc.fits)){
 const glb=read(fit.accessory);
 assert.equal(glb.toString('ascii',0,4),'glTF');
 assert.equal(glb.readUInt32LE(4),2);
 assert.equal(glb.readUInt32LE(8),glb.length);
 const meta=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 assert(meta.meshes.length>0 && meta.nodes.length===4);
}
const {createCases,freshState,rules}=await import('./system/cases/engine.mjs');
const cases=createCases(sample);
let survival=1,first=[];
for(let u=0;u<rules.ultraEvery;u++){
 const p=cases.preview({...freshState(),ultraMisses:u}).chances[3].basisPoints/10000;
 first[u+1]=survival*p;
 survival*=1-p;
}
assert.equal(survival,0);
let by24=0, mean=0;
first.forEach((a,i)=>first.forEach((b,j)=>{if(i+j<=24)by24+=a*b;mean+=(i+j)*a*b;}));
assert(Math.abs(mean-35.443898)<1e-6 && Math.abs(by24-.09535811)<1e-7);
console.log('Active UI, models, catalogs, milestone odds and disabled sales checked.');
const tests=[...checks.keys()].filter(n=>/^system\/[^/]+\/[^/]+\.test\.mjs$/.test(n)).sort();
const installed=readdirSync(join(root,'system'),{recursive:true}).filter(f=>f.endsWith('.test.mjs')).map(p=>'system/'+p.replaceAll('\\','/')).sort();
assert.deepEqual(installed,tests);
assert(tests.includes('system/hover/hover.test.mjs'));
for(const args of [['--test',...tests],[map.sources.walkthrough]]){
 const child=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
 if(child.error) throw child.error;
 if(child.status!==0) process.exit(child.status??1);
}
console.log('Local package verified. Run game and device tests separately.');
