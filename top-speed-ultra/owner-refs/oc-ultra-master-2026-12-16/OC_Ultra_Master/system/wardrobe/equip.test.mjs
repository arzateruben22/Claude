import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createCases, freshState, rules } from '../cases/engine.mjs';
import { rules as progression } from '../progression/engine.mjs';
import { appearance, equip } from './equip.mjs';
const file = path => new URL('../../'+path,import.meta.url);
const load = key => JSON.parse(readFileSync(file('config/'+key+'.json')));
const {outfits,cast,liveEnabled}=load('wardrobe');
const sample=load('after-hours-pool'), pool=load('launch-candidate'), archive=load('archive-candidate');
const caseKeys=Object.values(pool).flat();
const player = item => ({
  avatar: 'mateo', slots: Object.fromEntries(Object.keys(item.panels).map(k=>[k,item.id])),
  owned: [item.id], fitted: [...Object.values(item.panels),
    ...Object.values(item.alternateFits ?? {}).flatMap(f=>Object.values(f.panels))]
});
test('All eight cast slots accept every design with a single ownership grant in the fixture',()=>{
  assert.equal(liveEnabled,false);
  assert.equal(cast.length,8); assert.equal(outfits.length,6);
  assert.deepEqual(new Set(outfits.flatMap(o=>o.shownOn)),new Set(cast));
  for(const avatar of cast) {
    assert.ok(existsSync(file('characters/cast-references/'+avatar+'.png')));
    for(const item of outfits){
      const r=equip({...player(item),avatar});
      assert.equal(r.avatar,avatar);
      assert.equal(r.previewOnly,false);
      assert.deepEqual(Object.keys(r.pieces),Object.keys(item.panels));
      for (const [slot,piece] of Object.entries(r.pieces)) {
        assert.deepEqual(Object.keys(piece),['meshKey','sourceId','effect']);
        assert.equal(piece.effect,item.id==='aurora_shift_set' && slot==='top'?
          (avatar==='jas'?'muse_pin':'black_crown'):null);
      }
    }
  }
});
test('Case, archive, pass and project items stay disjoint and visuals resolve',()=>{
  const projects=Object.keys(progression.projectPrices);
  const pass=Object.values(load('california-nights').rewards).map(r=>r.itemId);
  const all=[...caseKeys,...Object.values(archive).flat(),...pass,...projects];
  assert.equal(new Set(all).size,all.length);
  assert.equal(caseKeys.length,28);
  for(const item of outfits){
    for(const ext of [item.art+'.png','cards/'+item.art+'.png','cards/'+item.art+'.svg'])
      assert.ok(existsSync(file('characters/'+ext)));
    if(item.mode==='case') {
      assert.ok(sample[item.tier].includes(item.id)); assert.ok(pool[item.tier].includes(item.id));
      assert.ok(!projects.includes(item.id));
    } else { assert.ok(projects.includes(item.id)); assert.equal(item.effect,undefined); }
  }
  assert.equal(progression.projectPrices.nightfall_tailoring,600);
  assert.equal(progression.projectPrices.silverline_racing,900);
});
test('No preview, car wrap or borrowed appearance grants clothing. Reject bogus slots and missing fits',()=>{
  const i=outfits.find(item=>item.id==='aurora_shift_set');
  const a={...player(i),preview:true,owned:['aurora_wrap']};
  assert.equal(appearance(a).previewOnly,true);
  assert.throws(()=>equip(a),/entitlement/);
  assert.throws(()=>equip({...player(i),fitted:[]}),/fitted/);
  assert.throws(()=>equip({...player(i),slots:{speed:i.id}}),/slot/);
  assert.throws(()=>equip({...player(i),slots:{gloves:i.id}}),/slot/);
  const mixed=equip({...player(i),owned:[i.id,outfits[0].id],fitted:[...Object.values(i.panels),outfits[0].panels.top],
    slots:{top:outfits[0].id,shoes:i.id}});
  assert.equal(mixed.pieces.top.effect,null); assert.equal(mixed.pieces.shoes.effect,null);
});
test('Specific Ultra odds, duplicate protection and exact credit redemption including archive',()=>{
  const engine=createCases(pool,{archive});
  const s=freshState();
  const itemChance=state=>{const v=engine.preview(state).chances[3].items.find(it=>it.id==='aurora_shift_set');return v.numerator/v.denominator};
  assert.equal(itemChance(s),0.005);
  assert.equal(itemChance({...s,ultraMisses:12}),0.05);
  assert.equal(itemChance({...s,ultraMisses:23}),0.5);
  assert.equal(itemChance({...s,ultraMisses:23,owned:['aurora_wrap']}),1);
  const after=engine.redeem({...s,credits:rules.chooseItemCost.ultra},'aurora_shift_set').next;
  assert.equal(after.credits,0);assert.equal(itemChance(after),0);
  assert.equal(engine.redeem({...s,credits:50},archive.common[0]).next.credits,0);
  assert.throws(()=>engine.redeem({...s,credits:100000},'nightfall_tailoring'));
});

import {wardrobeCrown} from './crown-view.mjs';
test('Only the fitted Black Crown jacket activates the accessory. Previews stay private',()=>{
  const i=outfits.find(item=>item.id==='aurora_shift_set');
  assert.equal(i.name, 'Black Crown');
  assert.equal(i.effect, 'black_crown');
  assert.deepEqual(sample.ultra,['aurora_wrap',i.id]);
  assert.deepEqual(pool.ultra,sample.ultra);
  assert.ok(!i.matchingVehicleFinish);
  for(const art of Object.values(i.portraits)) for(const path of [art+'.png','cards/'+art+'.png','cards/'+art+'.svg'])
    assert.ok(existsSync(file('characters/'+path)));
  const view={scene:'social',camera:'third-person',competitive:false,labelsClear:true,
    enabled:true,heightAvailable:0.4,radiusAvailable:0.7,cue:'arrival',reducedMotion:false,elapsedMs:100};
  for(const avatar of cast){
    const input={...player(i),avatar,fits:{top:'classic'}};
    const jacket=equip({...input,slots:{top:i.id}});
    assert.equal(wardrobeCrown(jacket,view).plates.length,4);
    assert.equal(wardrobeCrown(jacket,{...view,competitive:true}).visible,false);
    const shoes=equip({...input,fits:{shoes:'classic'},slots:{shoes:i.id}});
    assert.equal(wardrobeCrown(shoes,{...view,equipped:true}).visible,false);
    const preview=appearance({...input,owned:[],preview:true});
    assert.equal(wardrobeCrown(preview,view).visible,false);
    assert.equal(wardrobeCrown(preview,{...view,scene:'wardrobe',camera:'preview'}).visible,true);
  }
});
