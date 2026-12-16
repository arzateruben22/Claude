// After Hours case mathematics. Only a trusted server may use the result to grant items.
import { createHash, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BP = 10_000;
function check(ok, message) {
  if (!ok) throw new RangeError(message);
}
function validInt(n, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(n) && n >= 0 && n <= max;
}
function freeze(obj) {
  for (const next of Object.values(obj)) if (next && typeof next === 'object') freeze(next);
  return Object.freeze(obj);
}
function validateRules(rules) {
  const { tierOrder, basisPoints, completedTierCredits, chooseItemCost,
          epicOrBetterEvery, ultraEvery, boostAfterUltraMisses } = rules;
  check(typeof rules.version === 'string' && rules.version.trim(), 'Missing rule version');
  check(Array.isArray(tierOrder) && tierOrder.join('/') === 'common/rare/epic/ultra'
    && tierOrder.length === 4, 'Unexpected tiers');
  for (const table of [basisPoints.base, basisPoints.boosted]) {
    check(Array.isArray(table) && table.length === 4 &&
      table.every(n => validInt(n, BP)) && table.reduce((a, b) => a + b, 0) === BP,
      'Probabilities must sum to 10000 basis points');
  }
  check(basisPoints.boosted[3] >= basisPoints.base[3], 'Boost must preserve or raise Ultra odds');
  check([epicOrBetterEvery, ultraEvery, boostAfterUltraMisses].every(n => validInt(n) && n > 0)
    && boostAfterUltraMisses < ultraEvery - 1 && epicOrBetterEvery <= ultraEvery,
    'Invalid guarantee schedule');
  for (const tier of tierOrder) {
    check(validInt(completedTierCredits[tier]) && completedTierCredits[tier] > 0 &&
      validInt(chooseItemCost[tier]) && chooseItemCost[tier] > completedTierCredits[tier],
      'Invalid Style Credit pricing');
  }
  return freeze(rules);
}

export const rules = validateRules(JSON.parse(readFileSync(new URL('./rules.json', import.meta.url), 'utf8')));
const tiers = rules.tierOrder;
const validId = id => typeof id === 'string' && id.length > 0 && id.trim() === id;
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function freshState() {
  return { epicMisses: 0, ultraMisses: 0, owned: [], credits: 0 };
}

// Counters are consecutive misses BEFORE the next opening. An Ultra resets both.
function validCounters({ epicMisses: e, ultraMisses: u }) {
  check(validInt(e, rules.epicOrBetterEvery - 1) && validInt(u, rules.ultraEvery - 1)
    && e <= u, 'Invalid case counters');
}
function validateState(state) {
  validCounters(state);
  check(validInt(state.credits), 'Invalid Style Credit balance');
  const owned = state.owned;
  check(Array.isArray(owned), 'Ownership array required');
  const unique = new Set();
  for (const id of owned) {
    check(validId(id) && !unique.has(id), 'Invalid or duplicated ownership');
    unique.add(id);
  }
  return unique;
}

function oddsAt(e, u) {
  if (u === rules.ultraEvery - 1) return { mode: 'ultra_guarantee', weights: [0, 0, 0, BP] };
  const boosted = u >= rules.boostAfterUltraMisses;
  const table = boosted ? rules.basisPoints.boosted : rules.basisPoints.base;
  if (e === rules.epicOrBetterEvery - 1) {
    return { mode: boosted ? 'epic_guarantee_boosted' : 'epic_guarantee',
      weights: [0, 0, BP - table[3], table[3]] };
  }
  return { mode: boosted ? 'boosted' : 'base', weights: table };
}

// Pool and archive must already be restricted by the server to valid free cosmetics.
// Archive is optional. It contains only additional redemption choices, never random drops.
export function createCases(pool, { archive = {}, drawInt = randomInt } = {}) {
  check(typeof drawInt === 'function', 'Invalid random source');
  const catalog = new Map();
  const active = {};
  function register(id, tier) {
    check(validId(id) && !catalog.has(id), 'Invalid or repeated item ID');
    catalog.set(id, tier);
  }
  for (const tier of tiers) {
    check(Array.isArray(pool?.[tier]) && pool[tier].length > 0, 'Missing or empty tier: ' + tier);
    active[tier] = [...pool[tier]];
    for (const id of active[tier]) register(id, tier);
    const archived = Object.hasOwn(archive, tier) ? archive[tier] : [];
    check(Array.isArray(archived), 'Invalid archive: ' + tier);
    for (const id of archived) register(id, tier);
  }
  check(Object.keys(archive).every(tier => tiers.includes(tier)), 'Unknown archive tier');
  const snapshot = digest([rules, active]);
  function draw(max) {
    const value = drawInt(max);
    check(validInt(value, max - 1), 'Random source outside [0, max)');
    return value;
  }

  function preview(state) {
    const owned = validateState(state);
    const { mode, weights } = oddsAt(state.epicMisses, state.ultraMisses);
    const chances = tiers.map((tier, index) => {
      const ids = active[tier];
      const count = ids.reduce((n, id) => n + Number(!owned.has(id)), 0);
      const tierBP = weights[index];
      // Exact unconditional item probability is numerator / denominator, even for 1/3 splits.
      const items = ids.map(id => ({
        id, owned: owned.has(id),
        numerator: owned.has(id) ? 0 : tierBP, denominator: BP * Math.max(1, count)
      }));
      const bonus = count === 0 ? { credits: rules.completedTierCredits[tier], basisPoints: tierBP } : null;
      return { tier, basisPoints: tierBP, items, bonus };
    });
    const revision = digest([snapshot, state.epicMisses, state.ultraMisses, [...owned].sort()]);
    return { snapshot, revision, mode, chances, epicMisses: state.epicMisses, ultraMisses: state.ultraMisses,
      epicOrBetterWithin: rules.epicOrBetterEvery - state.epicMisses,
      ultraWithin: rules.ultraEvery - state.ultraMisses };
  }

  // The transaction wrapper must bind the preview to its account, case ID and state revision.
  function open(state, expectedRevision) {
    const owned = validateState(state);
    if (expectedRevision !== undefined) {
      check(expectedRevision === preview(state).revision, 'Stale preview');
    }
    const { mode, weights } = oddsAt(state.epicMisses, state.ultraMisses);
    let ticket = draw(BP);
    let index = 0;
    while (ticket >= weights[index]) ticket -= weights[index++];
    const tier = tiers[index];
    const choices = active[tier].filter(id => !owned.has(id));
    const itemId = choices.length ? choices[choices.length === 1 ? 0 : draw(choices.length)] : null;
    const creditsAwarded = itemId === null ? rules.completedTierCredits[tier] : 0;
    const credits = state.credits + creditsAwarded;
    check(validInt(credits), 'Style Credit balance overflow');
    const next = {
      epicMisses: index >= 2 ? 0 : state.epicMisses + 1,
      ultraMisses: tier === 'ultra' ? 0 : state.ultraMisses + 1,
      owned: itemId === null ? [...state.owned] : [...state.owned, itemId],
      credits
    };
    return { snapshot, mode, tier, itemId, creditsAwarded, next };
  }

  function redeem(state, itemId) {
    const owned = validateState(state);
    check(catalog.has(itemId), 'Unavailable item');
    check(!owned.has(itemId), 'Already owned');
    const tier = catalog.get(itemId);
    const cost = rules.chooseItemCost[tier];
    check(state.credits >= cost, 'Insufficient Style Credits');
    return { itemId, tier, cost, next: { epicMisses: state.epicMisses, ultraMisses: state.ultraMisses,
      credits: state.credits - cost, owned: [...state.owned, itemId] } };
  }

  return Object.freeze({ snapshot, preview, open, redeem });
}
