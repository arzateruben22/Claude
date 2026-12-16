import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initialState, quote, apply, rules } from './engine.mjs';

function player() {
  let s = initialState();
  const log = [];
  const act = (type, day, data = {}) => {
    const e = { id: 'event:' + s.revision, expectedRevision: s.revision, type, day, ...data };
    const { state, grants, replayed } = apply(s, e);
    if (!replayed) log.push(...grants);
    s = state;
    return grants;
  };
  const goals = (week, count, day = (week - 1) * 7, season = 1) => {
    for (let slot = 1; slot <= count; slot++) act('goal', day, { season, week, slot });
  };
  return { get s() { return s; }, log, act, goals };
}
const matching = (p, kind) => p.log.filter(g => g.kind === kind);
const finishMonth = (p, path = 'solo') => {
  for (let day = 0; day < 28; day++) {
    p.act('daily', day);
    p.act('daily', day);
    if (day % 7 === 0) {
      p.act(path, day);
      p.act(path === 'solo' ? 'crew' : 'solo', day);
      p.goals(1 + day / 7, 10);
    }
  }
};

test('four full weeks, daily deduplication, solo and crew claim parity', () => {
  const a = player(), b = player();
  finishMonth(a); finishMonth(b, 'crew');
  assert.deepEqual(a.log, b.log);
  assert.equal(a.s.gems, 300);
  assert.equal(a.s.banked, 8);
  assert.equal(matching(a, 'case').length, 8);
  assert.equal(matching(a, 'milestone').length, 8);
  assert.deepEqual(matching(a, 'pass').map(g => g.rewardId), Array.from({length:30},(_,i) => 'free:'+(i+1)));
  assert.equal(a.s.seasons[1].level, 30);
});

test('retroactive, delayed and early pass grants have identical totals', () => {
  for (const mode of ['early', 'late', 'delayed']) {
    const p = player();
    const premium = day => p.act('passVerified', day, { season: 1, purchaseDay: Math.min(day, 27) });
    if (mode === 'early') premium(0);
    finishMonth(p);
    if (mode !== 'early') premium(mode === 'late' ? 27 : 28);
    assert.deepEqual(premium(28), []);
    assert.equal(p.s.gems, 800);
    assert.equal(matching(p,'case').length, 8);
    assert.equal(p.s.banked, 8);
    const ids = matching(p,'pass').map(g => g.rewardId);
    assert.equal(new Set(ids).size, 60);
    assert.equal(ids.length, 60);
    assert.throws(() => p.act('passVerified', 28, { season: 1, purchaseDay: 28 }), /invalid purchase/);
    p.goals(1, 1, 28, 2);
    assert.equal(p.s.seasons[2].premium, false);
    assert.equal(p.s.seasons[2].level, 1);
  }
});

test('catch-up covers only the pass, capped at 30, no repeated or future goals', () => {
  const p = player();
  for (const week of [1, 2, 3]) p.goals(week, 10, 21);
  p.goals(1,10,21);
  assert.equal(matching(p,'pass').length, 30);
  assert.equal(p.s.gems, 0);
  assert.equal(p.s.banked, 0);
  assert.equal(matching(p,'case').length, 0);
  p.goals(4, 10);
  assert.equal(p.s.gems,25);
  assert.equal(p.s.banked,2);
  assert.equal(matching(p,'pass').length,30);
  assert.throws(() => p.goals(4, 1, 28, 1), /wrong season/);
  assert.throws(() => p.goals(4, 1, 28, 2), /range/);
  assert.throws(() => p.goals(1, 11, 28, 2), /range/);
});

test('one-time awards, replay and trusted event collision', () => {
  const p = player();
  for (const mode of ['tutorial', 'career', 'achievement']) {
    p.act(mode,0,{ milestoneId:'start' });
    p.act(mode,0,{ milestoneId:'start' });
  }
  assert.equal(p.s.gems,250);
  const recorded = { id:'event:0', type:'tutorial', day:0, milestoneId:'start', expectedRevision:0 };
  const result = apply(p.s, recorded);
  assert.equal(result.state, p.s);
  assert.equal(result.replayed,true);
  assert.equal(result.grants[0].amount,100);
  assert.throws(() => apply(p.s,{...recorded, type:'daily'}), /collision/);
  const empty = initialState();
  const goal = {id:'source',type:'goal',day:0,week:1,season:1,slot:1,expectedRevision:0};
  const {state} = apply(empty,goal);
  assert.equal(empty.revision,0);
  assert.throws(() => apply(state, {...goal,slot:2}), /collision/);
});

test('five milestones finish Midnight Chrome in week three without wallet debits', () => {
  const p = player(), itemId = 'midnight_chrome';
  p.act('pin',0,{itemId});
  p.goals(1,6);
  p.goals(2,3);
  assert.equal(quote(p.s,itemId).remaining,200);
  p.goals(2,6);
  assert.equal(quote(p.s,itemId).milestonesLeft,1);
  p.goals(3,6);
  assert.deepEqual(p.s.owned,[itemId]);
  assert.equal(p.s.banked,1);
  assert.equal(p.s.pinned,null);
  assert.equal(p.s.gems,75);
  assert.equal(matching(p,'cosmetic').length,1);
  assert.throws(() => quote(p.s,itemId), /owned/);
});

test('banked discounts stay attached when switching, legacy and retirement restore them once', () => {
  const p = player();
  const a = {itemId:'nightfall_tailoring'}, b = {itemId:'silverline_racing'};
  p.goals(1,6);
  p.act('pin',0,a); p.act('assign',0);
  p.act('pin',0,b); p.act('assign',0);
  assert.equal(quote(p.s,a.itemId).remaining,500);
  assert.equal(quote(p.s,b.itemId).remaining,800);
  assert.throws(() => p.act('assign',0),/milestone/);
  p.act('legacy',0,a); p.act('legacy',0,a);
  p.act('retire',0,b); p.act('retire',0,b);
  assert.equal(p.s.banked,2);
  assert.deepEqual(p.s.owned,[a.itemId]);
  assert.throws(() => quote(p.s,b.itemId),/retired/);
  assert.throws(() => p.act('pin',0,{itemId:'aurora_shift_set'}), /not a project/);
  assert.throws(() => p.act('buy',0,{itemId:'aurora_wrap'}), /not a project/);
  assert.equal(Object.keys(rules.projectPrices).length,15);
});

test('discounted buy consumes only the remaining price and stale or duplicate spends fail', () => {
  const p = player(), itemId = 'midnight_chrome';
  p.act('pin',0,{itemId});
  p.act('tutorial',0);
  p.goals(1,6);
  const stale = quote(p.s,itemId);
  assert.throws(() => p.act('buy',0,stale), /insufficient/);
  p.goals(2,6);
  assert.throws(() => p.act('buy',7,stale), /stale/);
  const fresh = quote(p.s,itemId);
  assert.throws(() => p.act('buy',7,{...fresh,remaining:1}), /refresh/);
  const paid = p.act('buy',7,fresh);
  assert.equal(paid[0].amount,-100);
  assert.equal(p.s.gems,50);
  assert.deepEqual(p.s.owned,[itemId]);
  assert.equal(p.s.banked,0);
  assert.throws(() => p.act('buy',7,fresh), /stale/);
  const b = player();
  b.act('tutorial',0);
  const snapshot = b.s;
  const a = quote(snapshot,'custom_plate');
  const same = {id:'device1',day:0,type:'buy',...a};
  const {state} = apply(snapshot,same);
  assert.equal(state.gems,0);
  assert.equal(apply(state,same).replayed,true);
  assert.throws(() => apply(state,{...same,id:'device2'}), /stale/);
  assert.equal(snapshot.gems,100);
});

test('invalid inputs fail closed', () => {
  const p = player();
  p.act('daily', 9);
  assert.throws(() => p.act('daily', 8), /backdated/);
  assert.throws(() => p.act('giveGems',9), /unsupported/);
  assert.throws(() => p.act('pin',9,{itemId:'__proto__'}), /not a project/);
  assert.throws(() => p.act('career',9,{milestoneId:''}), /invalid/);
  assert.throws(() => quote({...p.s,version:0}, 'custom_plate'), /migrate/);
  assert.equal(p.s.gems,5);
});

test('every case collectible stays outside the gem store and paid shortcuts', () => {
  const pool = JSON.parse(readFileSync(new URL('../../config/after-hours-pool.json',import.meta.url),'utf8'));
  for (const itemId of Object.values(pool).flat()) {
    assert.equal(Object.hasOwn(rules.projectPrices,itemId),false);
    assert.throws(() => quote(initialState(),itemId), /not a project/);
  }
});

test('a guest moving to an account keeps claim history and identical rewards', () => {
  const guest = player();
  guest.act('tutorial',0);
  guest.goals(1,3);
  const linked = JSON.parse(JSON.stringify(guest.s));
  const duplicate = apply(linked,{id:'repeat-check',type:'tutorial',day:0,expectedRevision:linked.revision});
  assert.deepEqual(duplicate.grants,[]);
  const second = apply(duplicate.state,{id:'goal-again',type:'goal',season:1,week:1,slot:3,day:0,expectedRevision:duplicate.state.revision});
  assert.deepEqual(second.grants,[]);
  assert.equal(second.state.banked,1);
  assert.equal(second.state.gems,100);
});
