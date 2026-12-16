import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localDemo } from './bridge.mjs';
import { createCases, freshState } from '../cases/engine.mjs';
import { STYLE } from '../vespera/vespera.mjs';

const pool = JSON.parse(readFileSync(new URL('../../config/after-hours-pool.json', import.meta.url)));
const [wrap, outfit] = pool.ultra;
const collection = (...owned) => ({...freshState(), owned, credits:525});
function earn(demo) {
  const ids = [];
  for (let slot = 1; slot <= 6; slot++) {
    const event = { type:'goal', id:'play:' + slot, day:0, week:1, season:1,
      slot, expectedRevision:slot-1 };
    ids.push(...demo.verifiedGoal(event).issued);
  }
  return ids;
}
function checkGrant(state, source) {
  const grant = { id:'collection:' + STYLE, styleId:STYLE, source };
  assert.deepEqual(state.styleOwned, [STYLE]);
  assert.deepEqual(state.styleReceipts, new Map([[STYLE, grant]]));
  assert.equal(state.collection.owned.includes(STYLE), false);
  return grant;
}

test('Loading both Ultras reconciles the style once and respects an existing permanent unlock', () => {
  const start = collection(wrap,outfit);
  const saved = localDemo({collection:start}).inspect();
  checkGrant(saved,'load');
  assert.deepEqual(saved.collection,start);
  assert.equal(saved.inventoryRevision,0);
  for(const input of [start,collection(wrap),freshState()]) {
    const loaded=localDemo({collection:input,styleOwned:saved.styleOwned}).inspect();
    assert.deepEqual(loaded.styleOwned,[STYLE]);
    assert.equal(loaded.styleReceipts.size,0);
  }
  for(const styleOwned of [null, [STYLE,STYLE], [''], [null]])
    assert.throws(()=>localDemo({styleOwned}),/style inventory/);
  assert.throws(()=>localDemo({collection:collection(STYLE)}),/style inventory/);
});

test('A second Ultra and Vespera commit with one case roll and replay as one receipt', () => {
  const start=collection(wrap);
  let draws=0;
  const account=localDemo({collection:start,drawInt:()=>{ draws++; return 9999; }});
  const [id,nextId]=earn(account);
  const baseline=createCases(pool,{drawInt:()=>9999});
  const before=account.inspect();
  assert.deepEqual(before.styleOwned,[]);
  const quote=account.preview(id);
  assert.deepEqual(quote,{caseId:id,inventoryRevision:0,...baseline.preview(start)});
  const result=account.open(id,quote);
  const saved=account.inspect();
  assert.equal(draws,1);
  assert.equal(saved.inventoryRevision,1);
  assert.equal(result.receipt.itemId,outfit);
  assert.deepEqual(result.receipt.styleGrant,checkGrant(saved,'case'));
  assert.deepEqual(saved.collection,baseline.open(start).next);
  assert.deepEqual(saved.progression,before.progression);
  result.receipt.styleGrant.styleId='tampered';
  assert.deepEqual(account.open(id),{replayed:true,receipt:saved.cases.get(id).receipt});
  assert.equal(draws,1);
  assert.deepEqual(account.inspect(),saved);
  const bonus=account.open(nextId,account.preview(nextId));
  assert.equal(bonus.receipt.styleGrant,undefined);
  assert.equal(bonus.receipt.creditsAwarded,250);
  checkGrant(account.inspect(),'case');
});

test('A Style Credit selection grants Vespera once without an extra fee, roll or counter reset', () => {
  const start={...collection(outfit),epicMisses:3,ultraMisses:13};
  const account=localDemo({collection:start,drawInt:()=>assert.fail('Unexpected roll')});
  const [caseId]=earn(account);
  const stale=account.preview(caseId);
  const result=account.redeem('pick',wrap);
  const saved=account.inspect();
  assert.deepEqual(result.receipt.styleGrant,checkGrant(saved,'redemption'));
  assert.deepEqual(saved.collection,createCases(pool).redeem(start,wrap).next);
  assert.equal(saved.collection.credits,25);
  assert.equal(saved.inventoryRevision,1);
  assert.deepEqual(account.redeem('pick',wrap),{replayed:true,receipt:result.receipt});
  assert.throws(()=>account.open(caseId,stale),/Stale/);
  assert.throws(()=>account.redeem('pick',outfit),/collision/);
  assert.deepEqual(account.inspect(),saved);
});

test('A missing second Ultra, stale preview or failed redemption gives no style or receipt', () => {
  const account=localDemo({collection:{...collection(wrap),credits:499}});
  const [id]=earn(account);
  const before=account.inspect();
  assert.equal(before.styleReceipts.size,0);
  assert.deepEqual(before.styleOwned,[]);
  assert.throws(()=>account.redeem('style',STYLE),/Unavailable/);
  assert.throws(()=>account.redeem('pick',outfit),/Insufficient/);
  assert.throws(()=>account.open(id,{...account.preview(id),revision:'stale'}),/Stale/);
  assert.deepEqual(account.inspect(),before);
});
