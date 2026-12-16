# Reference verification

These tests exercise the local copy only. No live store account, payment, playable build, database or mobile device is connected. Outfit compatibility tests use symbolic piece IDs with supplied mock fits. All artwork is a visual reference.

## Logic

Run `node verify.mjs` from the extracted package root. The verifier checks the original package hashes, active item references, key asset paths, disabled commerce, pool separation, hover restrictions and the two-Ultra benchmark before running the tests and local walkthrough. It makes no network requests. Keep the reference copy intact and make implementation changes in the actual project.

Node.js 24 passed all 56 reference tests, including the three hover tests. The two fits share one case item. Vespera is a separate milestone. The hover concepts have no grant or case entry.

- one 1.2 second sweep, no loop on a held cue
- only explicit safe contexts allow the finish
- still mode prevents all sweeps including on the first frame
- mode switches and stale clocks cancel an existing sweep without replay
- only garage previews, social arrivals and equip cues trigger sweeps
- cooldown survives dismissal, cues cannot restart a sweep in progress
- preview, boundaries and all reachable counter states agree
- repeated lowest roll gives Epic at 8 and 16, Ultra wins both guarantees at 24
- unconditional probabilities, unowned item priority and completed tier substitution
- exact odds sum to one for every subset of the example collection
- credits from full tiers grant once, preserve counters on redemption, no repeated purchase
- invalid pools, random outputs, impossible or unsafe account states fail closed
- pool is copied, stale previews do not roll, and past openings stay independent of input mutations
- purchase fields have no impact on a fixed draw or preview
- saved balance sample matches the checked-in pool and first-Ultra benchmarks
- expanded candidate uses exactly half of every tier and preserves Ultra guarantees
- Four distinct quarters approach the same origin without vertical motion
- One glint after assembly, then a stable 1.2 second endpoint
- No cue, bad timing, skipped reveal or reduced motion keeps a fixed crown
- Unsafe contexts and missing required fields remove only the floating effect
- only distinct goals 3 and 6 issue cases, and replay adds no entitlements
- missing grant IDs, missing engines and mismatched snapshots leave state unchanged
- stale, cross-case and missing previews cannot consume a case or draw randomness
- consumption and reward are saved before a failed reveal and replay never rerolls
- completed-tier bonus and exact item selection are each posted once
- Loading both Ultras reconciles the style once and respects an existing permanent unlock
- A second Ultra and Vespera commit with one case roll and replay as one receipt
- A Style Credit selection grants Vespera once without an extra fee, roll or counter reset
- A missing second Ultra, stale preview or failed redemption gives no style or receipt
- One bounded lift and pitch correction, then a stationary shell
- A clear road, reduced motion and a skipped reveal use fixed poses
- Door use, first person, competition and missing approvals fall back immediately
- disabled season and store previews reconcile to every earned entitlement and have disjoint IDs
- four full weeks, daily deduplication, solo and crew claim parity
- retroactive, delayed and early pass grants have identical totals
- catch-up covers only the pass, capped at 30, no repeated or future goals
- one-time awards, replay and trusted event collision
- five milestones finish Midnight Chrome in week three without wallet debits
- banked discounts stay attached when switching, legacy and retirement restore them once
- discounted buy consumes only the remaining price and stale or duplicate spends fail
- invalid inputs fail closed
- every case collectible stays outside the gem store and paid shortcuts
- a guest moving to an account keeps claim history and identical rewards
- Both free Ultras yield one permanent style proposal, independent of acquisition order
- Private preview is isolated. Equip requires style and the exact earned two-seat donor
- Ruby reveal makes one outward pass, then returns permanently to normal
- Only private previews and consenting arrivals can display the effect
- All eight cast slots accept every design with a single ownership grant in the fixture
- Case, archive, pass and project items stay disjoint and visuals resolve
- No preview, car wrap or borrowed appearance grants clothing. Reject bogus slots and missing fits
- Specific Ultra odds, duplicate protection and exact credit redemption including archive
- Only the fitted Black Crown jacket activates the accessory. Previews stay private
- Jas defaults to Muse, Mateo to Classic. Both fits mix on every rig under one entitlement
- Invalid and unowned fits cannot escape a private preview
- One normalized ribbon lift and one pin glint settle after 1200 ms with no replay
- Unsafe scenes and reduced motion suppress Muse props. Arrival motion is personal and skippable

## Local walkthrough

The demo intentionally starts with two Epic items and 23 missed Ultras, then scripts the next result. This exercises the ceiling. It is not a model of the first two cases for a new player.

```
Scripted local account with both Epic items and 23 consecutive Ultra misses.
Goal 3 issued case:weekly:1:1:3:1
Retry issued cases 0
Goal 6 issued case:weekly:1:1:6:1
Weekly gems 25 | Banked milestones 2
Saved first reward aurora_shift_set
Retry returns the same item aurora_shift_set
Refreshed stale preview after first case changed the collection.
Completed Epic tier bonus 75 Style Credits
Chose coastline_tee for 50 Style Credits
Style Credits remaining 25

```

## Accessory check

Blender 4.3.2 imported the crown as four plates with 562 triangles each. The 2,248-triangle accessory uses a shared mesh. The local preview animates those plates from the controller output. The separately supplied character illustrations remain the clothing references.

Blender also loaded the Muse bow and its fixed pin. The bow asset has 4,304 triangles across four nodes. The two movable tails have separate local pivots. The studio check covers the accessory in isolation.

## Aurora vehicle shader test

OpenGL ES 3.2 Mesa 25.0.7-2+deb13u1 llvmpipe (LLVM 19.1.7, 256 bits)
Shader compiled and linked. Mask, palette, angle, glint and fallback checks passed.

## Interpreting the economy

In a seeded simulation with 100,000 new accounts, 24 cases each and no redemptions, expanding from eight items to 28 reduced the fraction of openings paying Style Credits from 70.47% to 3.98%. About 55.05% of those new players received the Black Crown outfit by case 24 under the proposed larger collection. Every player received at least one Ultra-tier result. This is a model of assumed play, not observed spending or retention.

A player who starts with 14 of the proposed 28 items instead sees about 42.05% of openings pay credits. Provide a useful, permanent redemption archive before launch. Re-run both simulations with the fitted, verified launch assets and review the long-term pool before issuing any live cases. The 500-credit selection is a long-term fallback. The fresh 28-item cohort banked only 28.65 credits on average in 24 cases.


## Collection timing

Starting empty with the same two Ultra items in every earned case and no credit selection, the first Ultra resets both counters. The next Ultra awards the other item. The exact distribution for the second Ultra is the convolution of two first-Ultra waiting times. This gives a mean of 35.4439 cases and a probability of 9.53581% by case 24. Both arrive by case 48 under these assumptions. This benchmark concerns the style unlock only. Driving it still requires the compatible base vehicle. Credit redemptions, changes to the pool or existing ownership change the timeline.
