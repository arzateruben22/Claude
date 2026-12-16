import test from 'node:test';
import assert from 'node:assert/strict';
import {STYLE, SWEEP_MS, vesperaGrant, vesperaLook, createVesperaReveal} from './vespera.mjs';

const pair = Object.freeze(['aurora_wrap','aurora_shift_set']);
const donor = Object.freeze({id:'free_base',seats:2,gameplayEarnable:true});
const request = {intent:'equip',scene:'garage',parked:true,modelId:donor.id,
  earnedModelIds:[donor.id],styleOwned:[STYLE]};
const equipped = vesperaLook(donor,request);
const preview = vesperaLook(donor,{intent:'preview',scene:'private-garage',parked:true,modelId:donor.id});
const social = {scene:'social',parked:true,competitive:false,consented:true,
  enabled:true,reducedMotion:false,lampsClear:true,elapsedMs:150};

test('Both free Ultras yield one permanent style proposal, independent of acquisition order',()=>{
  assert.equal(STYLE,'oc_vespera');
  for(const ids of [null,[],[pair[0]],[pair[1]],['aurora_wrap','aurora_wrap'],['gems']])
    assert.equal(vesperaGrant(ids,[]),null);
  assert.equal(vesperaGrant(pair,undefined),null);
  assert.equal(vesperaGrant([...pair].reverse(),[]),STYLE);
  const saved = [vesperaGrant(pair,[])];
  assert.deepEqual(saved,[STYLE]);
  assert.equal(vesperaGrant(pair,saved),null);
});

test('Private preview is isolated. Equip requires style and the exact earned two-seat donor',()=>{
  assert.deepEqual(preview,{style:STYLE,previewOnly:true});
  assert.deepEqual(equipped,{style:STYLE,previewOnly:false});
  for(const bad of [{seats:4},{gameplayEarnable:false},{id:'other'}])
    assert.equal(vesperaLook({...donor,...bad},request),null);
  for(const patch of [{styleOwned:[]},{earnedModelIds:[]},{modelId:'other'},
      {intent:'preview'},{intent:'buy'},{parked:false},{scene:'race'},{scene:'social'}])
    assert.equal(vesperaLook(donor,{...request,...patch}),null);
  assert.equal(vesperaLook(donor,{...request,styleOwned:[],gems:999999}),null);
});

test('Ruby reveal makes one outward pass, then returns permanently to normal',()=>{
  const frame = createVesperaReveal(equipped,'social');
  assert.equal(SWEEP_MS,900);
  assert.deepEqual(frame({...social,elapsedMs:0}),{centerToEdge:0,intensity:0});
  assert.deepEqual(frame({...social,elapsedMs:450}),{centerToEdge:0.5,intensity:1});
  assert.ok(frame({...social,elapsedMs:899}).centerToEdge > 0.99);
  assert.equal(frame({...social,elapsedMs:900}),null);
  assert.equal(frame(social),null);
});

test('Only private previews and consenting arrivals can display the effect',()=>{
  const garage = {...social,scene:'private-garage',consented:false};
  assert.ok(createVesperaReveal(preview,garage.scene)(garage));
  for (const look of [null,preview,{style:'other',previewOnly:false}])
    assert.equal(createVesperaReveal(look,'social')(social),null);
  for(const patch of [{competitive:true},{consented:false},{parked:false},{lampsClear:false},
      {reducedMotion:true},{enabled:false},{skip:true},{scene:'race'},{elapsedMs:1},{elapsedMs:NaN},
      ...Object.keys(social).map(key=>({[key]:undefined}))]){
    const frame=createVesperaReveal(equipped,'social');
    assert.ok(frame(social));
    assert.equal(frame({...social,...patch}),null);
    assert.equal(frame({...social,elapsedMs:350}),null);
  }
});
