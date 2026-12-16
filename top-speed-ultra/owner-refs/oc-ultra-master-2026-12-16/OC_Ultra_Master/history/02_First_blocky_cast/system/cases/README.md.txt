# After Hours case reference

This dependency-free server module computes rewards, per-item odds and Style Credit redemptions for an eligible account. The game server still owns case issuance, inventory validation, authorization, locking, idempotency and persistence. Use a current Node.js release. Tested with Node 24.

Run from this folder.

```sh
node --test engine.test.mjs
node simulate.mjs > simulation.json
node simulate.mjs --expanded > simulation-expanded.json
```

The simulation commands rebuild the saved eight-item sample and 28-item candidate using a test-only seed. The default engine uses uniform server draws from Node's built-in crypto module. Never expose a seed, random source, next state or trusted catalog selection to client control.

## Apply to a server snapshot

```js
import { readFileSync } from 'node:fs';
import { createCases, freshState } from './engine.mjs';

const pool = JSON.parse(readFileSync(new URL('../../config/after-hours-pool.json', import.meta.url)));
const cases = createCases(pool);
const state = freshState(); // First-time example only. Load the account on every later request.
const quote = cases.preview(state);
const opening = cases.open(state, quote.revision); // One uncommitted example result.
```

- State contains integer `epicMisses`, `ultraMisses`, `credits` and an array of unique owned cosmetic IDs. Preserve these counters across devices, seasons and inventory changes. Keep any unrelated account fields outside this projection.
- The preview includes rarity basis points, both counters, guarantee distances, credit substitutions and the exact unconditional probability for each item as `numerator / denominator`. Multiply the ratio by 100 for percent. Owned items have zero probability. A full tier pays the credit bonus shown in its preview. A missing or empty tier throws before any draw.
- `open` returns the tier, exactly one of an item or positive credit amount, and a new state in `next`. The bonus counts as a result of that rarity. Never both apply the delta and write the total.
- `createCases(currentPool, { archive })` also enables redemption of archive-only IDs grouped by tier. Pass only additional IDs, disjoint from the pool. Call `redeem(state, itemId)` on this current catalog. The result contains `tier`, `cost`, `itemId` and `next`. It rejects unavailable or already owned items and insufficient balances. It consumes no case and preserves both counters. Never include store, premium-pass or paid IDs in either catalog.

### At the transaction boundary

1. Issue one free case at each of the third and sixth distinct verified weekly goals. Persist its unique grant key and immutable rules and pool snapshot. Retain the matching rule implementation across releases. The snapshot SHA-256 here identifies the table and pool. It cannot reconstruct them. Leave the case unopened if the recorded snapshot is unavailable.
2. Show the account's current preview for that case. Before any draw, authenticate the account and lock the entitlement and account in stable order. If that opening has committed, return its saved result immediately. Enforce unique consumption per case and unique redemption request IDs. Reject requests bound to the wrong actor or operation.
3. Check the server's account and case versions, eligibility and the confirmed preview. A stale quote requires a fresh preview. The revision digest detects changes to odds and ownership. It cannot authorize the caller or prevent the same request from running twice.
4. Run the calculation once and commit the consumption, counters, account-owned inventory or credit entry, and immutable receipt together. A replay or interrupted reveal must return that receipt. Serialize redemptions under the same account lock. Test concurrent web and phone requests, rollback and retry on the actual datastore before release.

## Sample and expanded candidate

Each run uses three independent cohorts of 100,000 accounts opening 24 earned cases without spending credits. At two cases per week that covers 12 weeks. Each half-owned cohort starts with the first half of each tier, including Aurora wrap. The expanded candidate is a proposed list of item IDs. Verify the actual playable assets and access paths before enabling any pool.

| Collection at start | Mean cases to first Ultra | Openings paying credits | Mean credits banked |
|---|---:|---:|---:|
| Sample, empty | 17.72 | 70.47% | 330.58 |
| Sample, 4 of 8 items | 17.70 | 83.33% | 464.15 |
| Sample, full | 17.74 | 100% | 823.72 |
| Expanded, empty | 17.70 | 3.98% | 28.65 |
| Expanded, 14 of 28 items | 17.72 | 42.05% | 256.30 |
| Expanded, full | 17.74 | 100% | 823.72 |

The exact expected wait is 17.72 cases in both pools. A new player has a 0.5% first-case chance at Aurora Shift and 0.5% at the Aurora wrap. The first Ultra result is guaranteed by case 24. About 55% of fresh players received Aurora Shift by then in each simulation. With the same two Ultra items and no pool rotation, a second Ultra gives the other item if still unowned. A player can also save 500 credits to select a specific Ultra.

**Balance finding.** With 14 Common, eight Rare, four Epic and two Ultra items, fresh players get a new item in about 96% of their first 24 openings on average. They bank far fewer credits than in the smaller pool. Treat credit redemption as a long-term collection feature. Include desirable archive choices, especially for veteran players. Repeat the simulation against the actual release pool and review acquisition time before locking credit prices. These benchmarks measure neither playtime nor spending.
