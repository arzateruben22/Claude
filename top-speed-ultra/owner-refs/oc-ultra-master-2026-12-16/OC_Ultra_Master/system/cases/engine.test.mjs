import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCases, freshState, rules } from './engine.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const pool = json('../../config/after-hours-pool.json');
const start = changes => ({ ...freshState(), ...changes });
const seeded = (...series) => createCases(pool, { drawInt: () => series.shift() });
const engine = createCases(pool);
const weights = state => engine.preview(state).chances.map(c => c.basisPoints);
const counters = (epicMisses, ultraMisses) => start({ epicMisses, ultraMisses });

test('preview, boundaries and all reachable counter states agree', () => {
  for (let u = 0; u < 24; u++) {
    for (let e = 0; e <= Math.min(u,7); e++) {
      const s = counters(e,u);
      const expected = u === 23 ? [0,0,0,10000]
        : e === 7 ? (u >= 12 ? [0,0,9000,1000] : [0,0,9900,100])
        : u >= 12 ? [5100,3000,900,1000] : [6000,3000,900,100];
      assert.deepEqual(weights(s), expected);
      let end = 0;
      expected.forEach((weight, i) => {
        if (weight === 0) return;
        for (const bound of [end,end+weight-1]) {
          const { tier, next } = seeded(bound,0).open(s);
          assert.equal(tier, rules.tierOrder[i]);
          assert.equal(next.epicMisses, i < 2 ? e+1 : 0);
          assert.equal(next.ultraMisses, i < 3 ? u+1 : 0);
        }
        end += weight;
      });
      assert.equal(end,10000);
    }
  }
});

test('repeated lowest roll gives Epic at 8 and 16, Ultra wins both guarantees at 24', () => {
  const c = createCases(pool, { drawInt: () => 0 });
  let s = freshState();
  for (let n = 1; n <= 48; n++) {
    const result = c.open(s);
    assert.equal(result.tier, n%24 === 0 ? 'ultra' : n%8 === 0 ? 'epic' : 'common');
    s = result.next;
  }
  assert.ok(s.owned.includes('aurora_shift_set'));
  assert.equal(s.ultraMisses,0);
});

test('unconditional probabilities, unowned item priority and completed tier substitution', () => {
  let state = freshState();
  const ultra = () => engine.preview(state).chances[3];
  const chance = item => item.numerator / item.denominator;
  assert.deepEqual(ultra().items.map(chance), [0.005,0.005]);
  const first = seeded(9900,1).open(state);
  assert.equal(first.itemId,'aurora_shift_set');
  assert.equal(first.creditsAwarded,0);
  assert.deepEqual(state,freshState());
  state = first.next;
  assert.deepEqual(ultra().items.map(chance), [0.01,0]);
  const second = seeded(9999).open(state);
  assert.equal(second.itemId,'aurora_wrap');
  state = { ...second.next, epicMisses:7, ultraMisses:23 };
  assert.deepEqual(ultra().items.map(chance), [0,0]);
  assert.deepEqual(ultra().bonus,{credits:250,basisPoints:10000});
  const third = seeded(0).open(state);
  assert.equal(third.itemId,null);
  assert.equal(third.next.credits,250);
  assert.deepEqual(third.next.owned,state.owned);
  assert.equal(third.next.ultraMisses+third.next.epicMisses,0);
});

test('exact odds sum to one for every subset of the example collection', () => {
  const ids = rules.tierOrder.flatMap(t=>pool[t]);
  for (let k=0; k<2**ids.length; k++) {
    const s = start({owned:ids.filter((_,i) => (k & 2**i) !== 0)});
    let total = 0;
    for (const c of engine.preview(s).chances) {
      const p = c.items.reduce((sum,item)=>sum+item.numerator/item.denominator,0);
      const substitution = (c.bonus?.basisPoints ?? 0) / 10000;
      assert.ok(Math.abs(p + substitution - c.basisPoints/10000) < 1e-12);
      total += p + substitution;
    }
    assert.ok(Math.abs(total-1)<1e-12);
  }
});

test('credits from full tiers grant once, preserve counters on redemption, no repeated purchase', () => {
  const owned = rules.tierOrder.flatMap(t => pool[t]);
  const archive = Object.fromEntries(rules.tierOrder.map(t => [t,[t+'_archive']]));
  for (const [i,t] of rules.tierOrder.entries()) {
    const opened = seeded([0,6000,9000,9900][i]).open(start({ owned }));
    assert.equal(opened.creditsAwarded,[10,25,75,250][i]);
    assert.equal(opened.itemId,null);
    const catalog = createCases(pool,{archive});
    const pick = archive[t][0];
    const cost = [50,100,225,500][i];
    const s = {...counters(6,14), owned, credits:cost};
    const {next} = catalog.redeem(s,pick);
    assert.equal(next.credits,0);
    assert.equal(next.owned.length,owned.length+1);
    assert.deepEqual([next.epicMisses,next.ultraMisses],[6,14]);
    assert.throws(()=>catalog.redeem({...next,credits:cost},pick),/Already owned/);
    assert.throws(()=>catalog.redeem({...s,credits:cost-1},pick),/Insufficient/);
    assert.throws(()=>catalog.redeem(s,'unlisted'),/Unavailable/);
  }
});

test('invalid pools, random outputs, impossible or unsafe account states fail closed', () => {
  for (const bad of [null,{}, {...pool,common:[]},{...pool,ultra:['']},{...pool,epic:pool.rare}])
    assert.throws(()=>createCases(bad));
  for (const invalid of [counters(0,24),counters(8,9),counters(1,0),
    start({owned:['x','x']}),start({credits:-1}),start({credits:2.3})])
    assert.throws(()=>engine.open(invalid));
  for (const n of [-1,10000,0.2,NaN]) assert.throws(()=>seeded(n).open(freshState()));
  assert.throws(()=>seeded(0).open(start({credits:Number.MAX_SAFE_INTEGER,owned:pool.common})),/overflow/);
});

test('pool is copied, stale previews do not roll, and past openings stay independent of input mutations', () => {
  const source = structuredClone(pool);
  const c = createCases(source,{drawInt:()=>0});
  source.common.length=0;
  const state=freshState(), quote=c.preview(state);
  assert.equal(quote.snapshot,engine.snapshot);
  const win=c.open(state,quote.revision);
  assert.equal(win.itemId,pool.common[0]);
  assert.throws(()=>c.open(win.next,quote.revision),/Stale/);
  assert.throws(()=>c.open(start({owned:[pool.rare[0]]}),quote.revision),/Stale/);
  assert.throws(()=>c.open(counters(0,1),quote.revision),/Stale/);
  const nextPool=createCases({...pool,rare:['new_rare']});
  assert.throws(()=>nextPool.open(state,quote.revision),/Stale/);
});

test('purchase fields have no impact on a fixed draw or preview', () => {
  const free=freshState();
  const spender={...free, pass:true, purchasedGems:50000, luck:999, price:0};
  assert.deepEqual(engine.preview(free),engine.preview(spender));
  assert.deepEqual(seeded(9000,1).open(free),seeded(9000,1).open(spender));
});

test('saved balance sample matches the checked-in pool and first-Ultra benchmarks', () => {
  const report=json('./simulation.json');
  assert.equal(report.poolHash,engine.snapshot);
  const odds=report.exactFirstUltra;
  assert.ok(Math.abs(odds.meanCases-17.721949)<0.00001);
  for (const key of ['fresh','halfOwned','fullyOwned']) {
    const result=report[key];
    assert.equal(result.maximumCasesToFirstUltra,24);
    for (const [n,p] of Object.entries(odds.byCase))
      assert.ok(Math.abs(result.byCase[n].firstUltraByThisCase-p)<0.008);
  }
  assert.equal(report.fullyOwned.completedTierBonusRate,1);
});

test('expanded candidate uses exactly half of every tier and preserves Ultra guarantees', () => {
  const expanded = json('../../config/launch-candidate.json');
  const report = json('./simulation-expanded.json');
  const sample = json('./simulation.json');
  assert.equal(report.poolHash,createCases(expanded).snapshot);
  assert.deepEqual(report.exactFirstUltra,sample.exactFirstUltra);
  assert.deepEqual(rules.tierOrder.map(tier => expanded[tier].length),[14,8,4,2]);
  for (const tier of rules.tierOrder) {
    const count = expanded[tier].filter(id => report.halfOwned.startingInventory.includes(id)).length;
    assert.equal(count, expanded[tier].length/2);
  }
  for (const key of ['fresh','halfOwned','fullyOwned']) {
    const result = report[key];
    assert.equal(result.maximumCasesToFirstUltra,24);
    for (const [n,p] of Object.entries(report.exactFirstUltra.byCase))
      assert.ok(Math.abs(result.byCase[n].firstUltraByThisCase-p)<0.008);
  }
  assert.ok(report.fresh.completedTierBonusRate < sample.fresh.completedTierBonusRate);
  assert.equal(report.fullyOwned.completedTierBonusRate,1);
});
