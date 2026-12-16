import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply, initialState, rules } from './engine.mjs';

const load = file => JSON.parse(readFileSync(new URL('../../config/' + file + '.json', import.meta.url), 'utf8'));

test('disabled season and store previews reconcile to every earned entitlement and have disjoint IDs', () => {
  const manifest = load('california-nights'), store = load('store');
  const blocked = new Set([
    ...Object.keys(rules.projectPrices),
    ...Object.values(load('after-hours-pool')).flat(),
    ...Object.values(load('launch-candidate')).flat()
  ]);
  assert.equal(manifest.season, 1);
  assert.equal(manifest.durationDays, 28);
  assert.equal(manifest.enabled, false);
  assert.equal(manifest.liveSalesEnabled, false);
  assert.equal(manifest.levels.length, 30);
  assert.equal(Object.keys(manifest.rewards).length, 60);
  const items = new Set(), names = new Set(), bonuses = [];
  const categories = new Set(['clothing','accessory','social','ui','furniture','vehicle']);
  for (const [index, row] of manifest.levels.entries()) {
    const level = index + 1;
    assert.deepEqual(row, {level,free:'free:'+level,premium:'premium:'+level});
    for (const key of [row.free,row.premium]) {
      const reward = manifest.rewards[key];
      assert.equal(reward.status,'concept_only');
      assert.equal(reward.verifiedAsset,false);
      assert.ok(categories.has(reward.category));
      assert.match(reward.itemId,/^cn_[a-z0-9_]+$/);
      assert.doesNotMatch(reward.name,/aurora|holograph|case|cash/i);
      assert.ok(!blocked.has(reward.itemId));
      assert.ok(!blocked.has(reward.itemId.slice(3)));
      items.add(reward.itemId);
      names.add(reward.name);
      if (reward.displayOnly) {
        assert.equal(key,row.premium);
        assert.deepEqual(reward.displayOnly,{gems:100});
        bonuses.push(level);
      }
      assert.deepEqual(Object.keys(reward).filter(f => !['itemId','name','category','status','verifiedAsset','displayOnly'].includes(f)), []);
    }
  }
  assert.equal(items.size,60);
  assert.equal(names.size,60);
  assert.deepEqual(bonuses,[6,12,18,24,30]);
  let account=initialState();
  const grants=[];
  function emit(event) {
    const output=apply(account,{id:'step:'+account.revision,expectedRevision:account.revision,...event});
    account=output.state;
    grants.push(...output.grants);
  }
  for(let week=1;week<=3;week++) for(let slot=1;slot<=10;slot++)
    emit({type:'goal',season:1,day:21,week,slot});
  emit({type:'passVerified',season:1,purchaseDay:21,day:21});
  assert.equal(account.gems,500);
  assert.equal(account.banked,0);
  assert.equal(grants.filter(g=>g.kind==='case').length,0);
  const unlocked = grants.filter(g=>g.kind==='pass').map(g=>g.rewardId);
  assert.equal(unlocked.length,60);
  assert.deepEqual(unlocked.sort(),Object.keys(manifest.rewards).sort());
  assert.equal(store.enabled,false);
  assert.equal(store.testOnly,true);
  assert.equal(store.liveSalesEnabled,false);
  assert.equal(store.currency,'USD');
  assert.equal(store.products.length,10);
  assert.equal(new Set(store.products.map(p=>p.id)).size,10);
  assert.ok(store.products.every(p=>p.enabled===false));
  const pairs = kind => store.products.filter(p=>p.kind===kind).map(p=>[p.gems,p.priceCents]);
  assert.deepEqual(pairs('gem_pack'),[[100,99],[500,499],[1100,999],[2400,1999],[6500,4999],[14000,9999]]);
  assert.deepEqual(pairs('top_up'),[[200,199],[300,299],[400,399]]);
  const product=store.products.find(p=>p.kind==='season_pass');
  assert.equal(product.season,manifest.season);
  assert.equal(product.autoRenew,false);
  assert.equal(product.priceCents,999);
});
