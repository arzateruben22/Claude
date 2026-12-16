import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appearance,equip} from './equip.mjs';
import {wardrobeCrown} from './crown-view.mjs';
import {createMuseReveal, MUSE_MS} from './muse-view.mjs';

const {outfits,cast}=JSON.parse(readFileSync(new URL('../../config/wardrobe.json',import.meta.url)));
const id='aurora_shift_set';
const item=outfits.find(o=>o.id===id);
const base=item.panels, muse=item.alternateFits.muse.panels;
const input={avatar:'jas',slots:{top:id,bottom:id,shoes:id},owned:[id],
  fitted:[...Object.values(base),...Object.values(muse)]};
const view={scene:'wardrobe',camera:'preview',cue:'reveal',enabled:true,
  reducedMotion:false,competitive:false,labelsClear:true,propsClear:true,handsFree:true,
  heightAvailable:1,radiusAvailable:1,elapsedMs:600};
const quiet={showBag:false,lift:0,glint:0};
const look=equip(input);

test('Jas defaults to Muse, Mateo to Classic. Both fits mix on every rig under one entitlement',()=>{
  assert.equal(new Set(input.fitted).size,6);
  for (const avatar of cast) {
    const init=equip({...input,avatar});
    for(const [k,v] of Object.entries(init.pieces))
      assert.equal(v.meshKey,(avatar==='jas'?muse:base)[k]);
    for(const top of ['classic','muse']) for(const bottom of ['classic','muse'])
      for(const shoes of ['classic','muse']){
        const fits={top,bottom,shoes};
        const r=equip({...input,avatar,fits});
        for(const [slot,p] of Object.entries(r.pieces)){
          assert.equal(p.sourceId,id);
          assert.equal(p.meshKey,(fits[slot]==='muse'?muse:base)[slot]);
          assert.equal(p.effect,slot==='top'?(top==='muse'?'muse_pin':'black_crown'):null);
        }
        assert.equal(wardrobeCrown(r,view).visible,top==='classic');
        assert.equal(createMuseReveal(r)(view).glint,top==='muse'?1:0);
      }
  }
});
test('Invalid and unowned fits cannot escape a private preview',()=>{
  for(const fits of [null,[],{gloves:'muse'},{top:'constructor'},{top:'muse_pin'},{bottom:null}])
    assert.throws(()=>equip({...input,fits}),/fit|Invalid input/);
  assert.throws(()=>equip({...input,fitted:Object.values(base)}),/fitted/);
  assert.throws(()=>equip({...input,owned:[],preview:true}),/entitlement/);
  const p=appearance({...input,owned:[],preview:true});
  assert.equal(createMuseReveal(p)(view).lift,1);
  assert.deepEqual(createMuseReveal(p)({...view,scene:'social',camera:'third-person',
    cue:'arrival',consented:true,localWearer:true}),quiet);
  assert.throws(()=>equip({...input,slots:{top:outfits[0].id},owned:[outfits[0].id],
    fits:{top:'muse'},fitted:[outfits[0].panels.top]}),/fit/);
});
test('One normalized ribbon lift and one pin glint settle after 1200 ms with no replay',()=>{
  const sample=createMuseReveal(look);
  assert.equal(MUSE_MS,1200);
  let prior={lift:0,glint:0};
  for(let t=0;t<=MUSE_MS;t+=10){
    const v=sample({...view,elapsedMs:t});
    for (const k of ['lift','glint']) {
      assert.ok(v[k]>=0 && v[k]<=1);
      assert.ok(t<=600?v[k]>=prior[k]:v[k]<=prior[k]);
      if(t===600) assert.equal(v[k],1);
    }
    if(t<=420 || t>=780) assert.equal(v.glint,0);
    prior=v;
  }
  assert.deepEqual(sample(view),{...quiet,showBag:true});
});
test('Unsafe scenes and reduced motion suppress Muse props. Arrival motion is personal and skippable',()=>{
  for(const bad of [{scene:'race'},{scene:'pursuit'},{reducedMotion:true},{competitive:true},
    {propsClear:false},{enabled:false},{labelsClear:false},{camera:'first-person'},
    {reducedMotion:undefined},{propsClear:undefined}]) {
    const sample=createMuseReveal(look);
    assert.deepEqual(sample({...view,...bad}),quiet);
    assert.equal(sample(view).lift,0);
  }
  const social={...view,scene:'social',camera:'third-person',cue:'arrival',localWearer:true,consented:true};
  assert.equal(createMuseReveal(look)(social).glint,1);
  assert.equal(createMuseReveal(look)({...social,handsFree:false}).showBag,false);
  for (const bad of [{skip:true},{elapsedMs:-1},{elapsedMs:NaN},{consented:false},{localWearer:false}])
    assert.deepEqual(createMuseReveal(look)({...social,...bad}),{...quiet,showBag:true});
});
