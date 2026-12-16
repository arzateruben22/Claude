# Progression reference

Use Node 20 or newer. Run `node --test *.test.mjs` in this directory. No dependencies are needed. This reducer demonstrates deterministic reward decisions on verified server inputs. It does not authenticate players, authorize purchases, calculate match outcomes or provide persistent storage.

## Try a weekly goal

```js
import { initialState, apply, quote } from './engine.mjs';

let account = initialState();
for (let slot = 1; slot <= 3; slot++) {
  const event = { id: 'activity-' + slot, type: 'goal', day: 0,
    season: 1, week: 1, slot, expectedRevision: account.revision };
  const result = apply(account, event);
  account = result.state;
  console.log(result.grants);
}
console.log(account.banked, quote(account, 'nightfall_tailoring'));
```

The third distinct goal earns a case, a banked milestone and the third free pass reward. Pin a project, then use the **assign** event once per saved milestone. New weekly milestones apply automatically to the pinned project. Switching projects retains each applied discount.

## Verified events

Every event carries a stable source ID in `id`, a `type`, a trusted integer `day` and the player's `expectedRevision`. Resolve the day as the number of UTC dates since a configured season-one start at midnight. Day zero starts week one of season one. Use a permanent epoch. Adapt the adapter to the live calendar if different. Process events in chronological order. Retry a prior event with its original payload and ID. The same event ID with a changed payload is rejected.

| Type | Additional fields and meaning |
|---|---|
| tutorial, daily | Account tutorial or daily set completion |
| career, achievement | Server-allowlisted milestoneId |
| crew, solo | Equivalent activities share one weekly reward |
| goal | Current season, target week from 1 through 4, and canonical goal slot from 1 through 10. Use the same slot for equivalent alternatives. Previous weeks only advance the current season's pass. |
| passVerified | Provider-verified season number and original purchaseDay. Validate service, account, season window, product and payment outside this module before calling. |
| pin, unpin, assign | Pin with itemId, clear selection or apply one banked milestone to the selected item |
| buy | Use itemId, remaining, version and expectedRevision from quote. Require explicit confirmation. This debits existing gems only. |
| legacy, retire | Server-only itemId correction. A pending project's applied milestones return to the bank once. Process retirement before removing the product from the rules. |

## Integration contract

1. Load authoritative account state and receipts in a transaction. Reject unknown game milestones, unavailable items and missing prerequisites. Gate source activity by authoritative server evidence. One goal completion may target only one canonical slot. Reject direct client grants. Bind a guest's stable account to verified identity without resetting claim keys or granting a second tutorial.
2. Call `apply(state, event)`. A replay returns the original grants with `replayed` true. Return the prior receipt without posting those grants again. Treat `gems`, `milestone`, `discount`, `restored` and `cosmetic` entries as audit records of changes already reflected in this state. The demo aggregate gem balance must reconcile to separate earned and purchased ledger lots in the live game.
3. For a new `case` grant, enqueue its count of unopened cases with immutable pool snapshots. On a `pass` grant, resolve its season and `rewardId` against the named manifest. The levels use `free:1` through `free:30` and `premium:1` through `premium:30`. Post only the named cosmetic entitlement from the manifest. The reducer already credits the five 100-gem bonuses. Fail closed on an unknown reward. Persist earned entitlements even if fulfillment must retry.
4. Write revision, claim keys, updated ownership, case records, pass grants and ledger entries atomically. Enforce unique account and event keys, and one entitlement per account, season and reward ID. Require a row lock or compare-and-swap. Never process a stale debit against an updated quote. The in-memory history exists for testing. In production use indexed, durable claim and receipt tables.
5. Version and migrate persisted state before changing prices or season schedules. Preserve earned discounts using the lower locked or new base, settle a zero price once, return excess unused milestones and migrate retired items before removal. Reconcile existing ownership from all catalogs in the same transaction. Commerce, refunds, catalog migration, platform identity and storage adapters must be implemented separately against the real game.

Case and project IDs are disjoint. Aurora Shift cannot be purchased or targeted with a store project. Recheck this invariant when rotating content. Never allow a paid event to count toward weekly goals.
