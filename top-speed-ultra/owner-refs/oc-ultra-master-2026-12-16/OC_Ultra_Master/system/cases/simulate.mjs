// Test-only reproducible simulation. Production uses node:crypto through createCases(pool).
import { readFileSync } from 'node:fs';
import { createCases, freshState, rules } from './engine.mjs';
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--expanded')) {
  throw new Error('Usage: node simulate.mjs [--expanded]');
}
const source = args.includes('--expanded') ? 'launch-candidate.json' : 'after-hours-pool.json';
const pool = JSON.parse(readFileSync(new URL('../../config/' + source, import.meta.url)));
const seed = 0x0c202612;
const accounts = 100_000;
const draws = 24;
const target = 'aurora_shift_set';
if (!pool.ultra.includes(target)) throw new Error('Missing target cosmetic');
if (rules.tierOrder.some(tier => pool[tier].length % 2)) {
  throw new Error('Half-owned scenario requires an even number of items per tier');
}
const milestones = [8, 12, 16, 23, 24];
const round = n => Number(n.toFixed(6));

// Seeded Mulberry32 with rejection sampling. Never accept a client seed.
function simulationRng(seed) {
  let s = seed;
  return max => {
    const limit = 0x100000000 - (0x100000000 % max);
    let u;
    do {
      s = (s + 0x6d2b79f5) >>> 0;
      let x = s;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      u = (x ^ (x >>> 14)) >>> 0;
    } while (u >= limit);
    return u % max;
  };
}
function exactFirstUltra(engine) {
  let survival = 1;
  let mean = 0;
  const byCase = {};
  for (let n = 1; n <= rules.ultraEvery; n++) {
    mean += survival;
    // Epic protection preserves the applicable Ultra chance for every possible Epic counter.
    const next = engine.preview({ ...freshState(), ultraMisses: n - 1 });
    survival *= 1 - next.chances[3].basisPoints / 10000;
    if (milestones.includes(n)) byCase[n] = round(1 - survival);
  }
  return { meanCases: round(mean), byCase };
}

function scenario(start, offset) {
  const engine = createCases(pool, { drawInt: simulationRng(seed + offset) });
  const modes = {};
  const first = Array(draws+1).fill(0);
  const checkpoints = Object.fromEntries(milestones.map(n => [n, {hits:0, held:0, selectable:0}]));
  let bonuses = 0, sumCredits = 0, exactItem = 0, ultraSum = 0;
  for (let i = 0; i < accounts; i++) {
    let state = { ...freshState(), owned: start };
    let firstUltra = 0;
    for (let n = 1; n <= draws; n++) {
      const { mode, tier, creditsAwarded, next } = engine.open(state);
      state = next;
      const modeCount = modes[mode] ??= { common:0, rare:0, epic:0, ultra:0 };
      modeCount[tier]++;
      if (tier === 'ultra' && firstUltra === 0) firstUltra = n;
      if (creditsAwarded) bonuses++;
      const c = checkpoints[n];
      if (c) {
        if (firstUltra) c.hits++;
        if (state.owned.includes(target)) c.held++;
        if (state.owned.includes(target) || state.credits >= rules.chooseItemCost.ultra) c.selectable++;
      }
    }
    if (firstUltra === 0) throw new Error('Missed Ultra guarantee');
    first[firstUltra]++;
    ultraSum += firstUltra;
    sumCredits += state.credits;
    if (state.owned.includes(target)) exactItem++;
  }
  const byCase = Object.fromEntries(Object.entries(checkpoints).map(([n,c]) => [n, {
    firstUltraByThisCase:round(c.hits/accounts), ownsTarget:round(c.held/accounts),
    ownsOrCanChooseTarget:round(c.selectable/accounts)
  }]));
  for (const [mode, counts] of Object.entries(modes)) {
    const observations = Object.values(counts).reduce((a,b)=>a+b,0);
    modes[mode] = { observations, rates:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,round(v/observations)])) };
  }
  return { startingInventory:start, meanCasesToFirstUltra: round(ultraSum/accounts),
    maximumCasesToFirstUltra: first.findLastIndex(n=>n>0),
    completedTierBonusRate:round(bonuses/(draws*accounts)),
    meanCreditsBanked: round(sumCredits/accounts), ownsTargetAtEnd:round(exactItem/accounts),
    byCase, outcomesByMode:modes };
}

const result = {
  rules:rules.version, poolHash:createCases(pool).snapshot, seed, accountsPerScenario:accounts,
  openingsPerAccount:draws, weeksAtTwoCasesPerWeek:draws/2,
  assumptions:'Independent cohorts with fresh counters and no redemption. Rates are fractions. Target eligibility includes accumulated Style Credits.',
  target, exactFirstUltra:exactFirstUltra(createCases(pool)),
  fresh:scenario([],0),
  halfOwned:scenario(rules.tierOrder.flatMap(tier=>pool[tier].slice(0, pool[tier].length/2)),1),
  fullyOwned:scenario(rules.tierOrder.flatMap(tier=>pool[tier]),2)
};
process.stdout.write(JSON.stringify(result, null, 2)+'\n');
