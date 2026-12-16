# Local goal-to-reward walkthrough

From the extracted handoff root, run the following with Node 20 or newer. No dependencies or account credentials are required.

```sh
node system/demo/run.mjs
node --test system/demo/*.test.mjs
```

The walkthrough uses one in-memory account, the eight-item pool and scripted draws. It starts with both Epic items owned and 23 prior Ultra misses to exercise the guarantee. These are test conditions. New players start with an empty collection and zero misses.

1. Six verified weekly goals earn two distinct cases at goals three and six, 25 weekly gems and two banked project milestones. Replaying goal three grants nothing additional.
2. The first case awards Black Crown. Its result and consumption are saved together before the reveal. A retry returns the saved receipt.
3. The second preview went stale when the first case changed the collection. Refresh it before opening. The scripted Epic draw gives 75 Style Credits because that tier is complete.
4. Choosing the Coastline tee costs 50 credits and leaves 25. Retrying the same request cannot charge again.

The bridge separates the progression projection, case collection and pending pass entitlements. Progression and collection have independent revisions. A project or pass fulfillment system must resolve its own IDs and reconcile all entitlements in a shared inventory. A missing or mismatched snapshot prevents an opening and leaves its case intact.

## OC Vespera collection milestone

The demo reconciles Black Crown (`aurora_shift_set`) and the Aurora wrap (`aurora_wrap`) on load, after a valid case opening and after a successful redemption. Owning both adds `oc_vespera` once to `styleOwned`. The milestone preserves the two original items. The style has its own inventory, outside the case pool, and grants no donor car.

Inspect `styleReceipts.get('oc_vespera')` for the grant created during this run. A qualifying opening or redemption links that same grant as `receipt.styleGrant`. A retry returns the original receipt with `replayed: true`. Announce a new grant only after the first commit. Supply trusted `styleOwned` on subsequent loads to avoid issuing it again. In production, persist its receipt and enforce uniqueness per account and style in the original transaction.

The walkthrough above earns only Black Crown. The separate milestone tests exercise both acquisition orders, returning accounts, replay, failed requests and unchanged case behavior.

**Boundary for Claude Code.** This is a single-process example. Every run starts over. Use verified server events, authenticated account binding, durable versioned pool and rule snapshots, a transaction with account and case locks, unique issuance and redemption keys, and persistent immutable receipts in the actual game. Only the server selects outcomes. Never ship the fixture, override draws, accept player-supplied events or expose the inspection method in production. No billing, networking or visuals are included here.
