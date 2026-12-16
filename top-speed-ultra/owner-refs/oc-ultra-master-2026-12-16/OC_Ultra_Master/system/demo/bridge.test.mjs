import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localDemo } from './bridge.mjs';
import { createCases, freshState } from '../cases/engine.mjs';

const source = JSON.parse(readFileSync(new URL('../../config/after-hours-pool.json', import.meta.url)));
const goal = slot => ({ type:'goal', id:'play:' + slot, day:0, week:1,
  season:1, slot, expectedRevision:slot-1 });
function earn(demo, count=6) {
  const ids = [];
  for(let i=1; i<=count; i++) ids.push(...demo.verifiedGoal(goal(i)).issued);
  return ids;
}

test('only distinct goals 3 and 6 issue cases, and replay adds no entitlements', () => {
  const demo = localDemo();
  const ids = earn(demo,10);
  assert.deepEqual(ids,['case:weekly:1:1:3:1','case:weekly:1:1:6:1']);
  const state = demo.inspect();
  for(let i=1; i<=10; i++) assert.deepEqual(demo.verifiedGoal(goal(i)),{replayed:true,issued:[]});
  assert.deepEqual(demo.inspect(),state);
  assert.equal(state.passGrants.size,10);
  assert.equal(state.progression.banked,2);
  assert.equal(state.progression.gems,25);
  assert.throws(()=>demo.verifiedGoal({...goal(3),slot:4}),/collision/);
  assert.throws(()=>demo.verifiedGoal({...goal(3),type:'passVerified'}),/Only verified/);
  const repeated = demo.verifiedGoal({...goal(3),id:'other',expectedRevision:10});
  assert.deepEqual(repeated.issued,[]);
  assert.equal(demo.inspect().cases.size,2);
  assert.equal(demo.inspect().passGrants.size,10);
});

test('missing grant IDs, missing engines and mismatched snapshots leave state unchanged', () => {
  let available;
  const demo = localDemo({lookupSnapshot:()=>available});
  earn(demo,2);
  const before = demo.inspect();
  assert.throws(()=>demo.verifiedGoal(goal(3)),/snapshot/);
  assert.deepEqual(demo.inspect(),before);
  available = createCases(source);
  const [id] = demo.verifiedGoal(goal(3)).issued;
  const quote = demo.preview(id), unopened = demo.inspect();
  assert.throws(()=>demo.preview(''),/Missing case/);
  assert.throws(()=>demo.open('forged',quote),/Missing case/);
  available = undefined;
  assert.throws(()=>demo.preview(id),/snapshot/);
  assert.throws(()=>demo.open(id,quote),/snapshot/);
  available = createCases({...source,rare:['different']});
  assert.throws(()=>demo.open(id,quote),/snapshot/);
  assert.deepEqual(demo.inspect(),unopened);
  available = createCases(source);
  const saved = demo.open(id,quote);
  available = undefined;
  assert.deepEqual(demo.open(id).receipt,saved.receipt);
});

test('stale, cross-case and missing previews cannot consume a case or draw randomness', () => {
  let draws = 0;
  const demo = localDemo({drawInt:()=>{ draws++; return 0; }});
  const [a,b]=earn(demo);
  const old = demo.preview(b);
  assert.throws(()=>demo.open(a,old),/preview/);
  assert.throws(()=>demo.open(a),/preview/);
  assert.throws(()=>demo.open(b,{...old,revision:'invalid'}),/Stale/);
  assert.equal(draws,0);
  demo.open(a,demo.preview(a));
  const count = draws;
  assert.throws(()=>demo.open(b,old),/Stale/);
  assert.equal(draws,count);
  assert.equal(demo.inspect().cases.get(b).receipt,null);
  demo.open(b,demo.preview(b));
  assert.equal(demo.inspect().collection.owned.length,2);
});

test('consumption and reward are saved before a failed reveal and replay never rerolls', () => {
  const scripted=[9999,1];
  const demo = localDemo({drawInt:()=>scripted.shift()});
  const [a]=earn(demo,3);
  const quote=demo.preview(a);
  assert.throws(()=>{
    const result=demo.open(a,quote);
    assert.deepEqual(demo.inspect().cases.get(a).receipt,result.receipt);
    assert.equal(result.replayed,false);
    result.receipt.itemId = 'bad-client-copy';
    throw new Error('interrupted reveal');
  },/interrupted/);
  const saved=demo.inspect();
  const second=demo.open(a,quote);
  assert.equal(second.replayed,true);
  assert.equal(second.receipt.itemId,'aurora_shift_set');
  assert.deepEqual(saved.collection.owned,['aurora_shift_set']);
  assert.deepEqual(demo.inspect(),saved);
  assert.throws(()=>demo.preview(a),/already opened/);
});

test('completed-tier bonus and exact item selection are each posted once', () => {
  const demo = localDemo({collection:{...freshState(),owned:source.epic},drawInt:()=>9000});
  const [a,b]=earn(demo);
  const result=demo.open(a,demo.preview(a));
  assert.equal(result.receipt.creditsAwarded,75);
  assert.deepEqual(demo.open(a).receipt,result.receipt);
  const stale=demo.preview(b);
  assert.throws(()=>demo.redeem('order','aurora_shift_set'),/Insufficient/);
  const order=demo.redeem('order','coastline_tee');
  const state=demo.inspect();
  assert.equal(state.collection.credits,25);
  assert.equal(state.collection.owned.length,3);
  assert.equal(state.collection.ultraMisses,1);
  assert.deepEqual(demo.redeem('order','coastline_tee'),{replayed:true,receipt:order.receipt});
  assert.throws(()=>demo.redeem('order','coastal_plate_frame'),/collision/);
  assert.throws(()=>demo.redeem('fresh','coastline_tee'),/Already owned/);
  assert.throws(()=>demo.open(b,stale),/Stale/);
  assert.deepEqual(demo.inspect(),state);
});
