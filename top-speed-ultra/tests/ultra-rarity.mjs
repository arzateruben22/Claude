// Node only. Compare the independent preview ranks to the wallet catalog.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {ITEMS} from '../src/ultra/rules.ts';
const {outputFiles}=await build({entryPoints:['src/ultra/Rarity.tsx','src/ultra/returnRoute.ts'],bundle:true,write:false,format:'esm',jsx:'automatic',loader:{'.webp':'dataurl'},define:{'process.env.NODE_ENV':'"production"'},outdir:'unused'});
const load=part=>import('data:text/javascript;base64,'+Buffer.from(outputFiles.find(f=>f.path.endsWith('/'+part+'.js')).contents).toString('base64'));
const {Rarity,rankOf}=await load('Rarity');
const {takeRewardRoute,returnToRewards,rememberReward}=await load('returnRoute');
const labels=new Set(),images=new Set();
for(const i of ITEMS){
  assert.equal(rankOf(i.id),i.tier,i.id);
  const mark=Rarity({id:i.id});
  if(!i.tier){assert.equal(mark,null);continue;}
  const [img,title]=mark.props.children;
  assert.equal(title.props.children.toLowerCase(),i.tier);
  assert.equal(mark.props['data-rank'],i.tier);
  assert.equal(Rarity({id:i.id,compact:true}).props.children[0].props.alt,title.props.children);
  labels.add(title.props.children);images.add(img.props.src);
}
assert.equal(labels.size,4);assert.equal(images.size,4);
const route={tab:'Cases',item:'aurora_shift_set',scroll:62,from:496};
assert.equal(returnToRewards(),false);
rememberReward(route);assert.ok(returnToRewards());assert.deepEqual(takeRewardRoute(),route);
assert.equal(takeRewardRoute(),null);assert.equal(returnToRewards(),false);
console.log('PASS catalog, four distinct insignia and labels, compact accessible names, one-shot preview return');
