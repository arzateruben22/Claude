# Ultra reward tuning · sandbox v1

Reproduce with Node 24 using `node tests/ultra-ledger.mjs` and `node tests/ultra-sim.mjs`. The second command runs 100,000 synthetic accounts per inventory state over 12 weeks at two cases per week. It uses the production probability and counter functions, separate seeded streams for rarity and item selection, a fixed eight-item pool and no purchases or redemptions in the roll cohorts. The expanded comparison repeats the exercise with the reference candidate's tier sizes. These are model results. No player behavior was measured.

## After Hours: a case from 2026-12-23 on (fixed odds, no guarantee)

The same 100,000 accounts, 24 cases each, sorted by how unlucky the player had been before each case. Every row is the same odds.

| Before this case | Cases | Common | Rare | Epic | Ultra |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fewer than 12 cases without an Ultra | 1,069,918 | 59.9237 | 30.0084 | 9.0634 | 1.0046 |
| 12 or more | 479,614 | 59.9259 | 30.0794 | 9.0143 | 0.9804 |
| 7 or more without an Epic | 265,695 | 60.0305 | 30.0043 | 8.9761 | 0.9891 |
| Both | 505,339 | 60.0363 | 29.9635 | 9.0003 | 0.9999 |
| 23 or more without an Ultra | 79,434 | 59.8686 | 29.9658 | 9.1384 | 1.0273 |

An Ultra takes 100 cases on average. After 24 cases, 78.618% of accounts had none (exact: 78.568%). From an empty inventory: everything owned
at 24 in 0.017%, 61.3797% of cases pay Style Credits, 201.5953 of them on average, Black Crown in reach by 24 in 7.945%.

## After Hours: a case issued before 2026-12-23 (its old rules; history)

These observed percentages cover 2.4 million rolls per cohort. All three starting inventories produced identical rarity histories.

| Next roll | Rolls | Common | Rare | Epic | Ultra |
| --- | ---: | ---: | ---: | ---: | ---: |
| Base | 1,631,483 | 59.9384 | 30.0164 | 9.0466 | 0.9987 |
| After 12 Ultra misses | 598,547 | 51.0182 | 29.9991 | 9.0010 | 9.9817 |
| Epic due | 89,632 | 0 | 0 | 99.0227 | 0.9773 |
| Epic due with boost | 52,456 | 0 | 0 | 89.9154 | 10.0846 |
| Ultra due | 27,882 | 0 | 0 | 0 | 100 |

First Ultra averaged 17.7134 rolls against an exact 17.72195. At cases 8, 16, 23 and 24, observed cumulative rates were 7.741%, 41.921%, 72.118% and 100%. Case 24 was the latest first Ultra. Both Ultras together average 35.4439 cases mathematically. Only 9.5358% reach both by 24 without other unlocks. In an unchanged pool with both initially missing, both must arrive by case 48.

| Starting inventory | Own all at 24 | Rolls paying Style Credits | Mean Style Credits | Black Crown reachable by 24 | Median case | Can afford a 500-credit archive pick |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 8.796% | 70.4796% | 330.7443 | 55.727% | 24 | 2.352% |
| First item of each tier owned | 99.966% | 83.3347% | 463.9090 | 100% | 18 | 29.88% |
| Complete | 100% | 100% | 823.9005 | 100% | Already owned | 100% |

Black Crown becomes reachable on a direct roll or on accumulating 500 Style Credits. The archive column measures the independent option to spend all saved credits on a chosen Ultra. Half inventory already owns Aurora. A full collector's median archive case was 17. The other two cohorts needed more than 24 for a majority to afford it.

The eight-item pool saturates quickly. In a hypothetical 14/8/4/2 pool the new-account substitution rate fell to 3.9839%, with just 28.6425 credits earned. Half-owned accounts received substitutions on 42.0437% of rolls and averaged 256.4434 credits. Add a few working common and rare designs at a time, repeat this check and protect the archive path. Preserve previous unopened pools. Changing odds by customer or selling boosts would invalidate this model.

## Play and purchase comparison

Assume three minutes per distinct goal, including overlapping daily objectives and solo mileage. These are scheduling assumptions. The casual route does three goals and one daily each week. Active routes complete ten goals plus daily objectives and one solo or equivalent crew claim weekly. Crew is a rules parity check for a future mode. The comparison covers 12 weeks with only California Nights on sale in the first four.

| Path | Modeled play | Cases | Chrome week | Full pass week | Gems issued | Gems spent | Wallet | Milestones left | Test price |
| --- | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Casual | 108 min | 12 | 5 | Incomplete | 60 | 0 | 60 | 7 | $0 |
| Active, solo or crew | 360 min | 24 | 3 | 3 | 900 | 0 | 900 | 19 | $0 |
| Pass only | 360 min | 24 | 3 | 3 | 1,400 | 0 | 1,400 | 19 | $9.99 |
| Large pack | 360 min | 34 | Immediate | 3 | 16,300 | 3,350 | 12,950 | 24 | $99.99 |

A player who pins the plate first can equip it after three goals, about nine modeled minutes in week one. Pinning Midnight Chrome instead uses five milestones, saving 500 gems by the third active week. A fully active four weeks earns 300 recurring gems, eight milestones and eight cases. The one-time first mile, career and achievement grants add 100, 50 and 100 separately. The pass adds exactly 500 gems at completion. The large pack example includes the single 10% bonus and buys Chrome, Black Crown and ten cases. It leaves substantial unused currency. Offer smaller top-ups and show balances first.

## Delivery and recovery

All dates use America/Los_Angeles. California Nights opens December 14, 2026 at local midnight and closes January 11, 2027 at local midnight. A delayed verified receipt must carry a purchase time in that interval. It receives completed premium levels once. The sandbox cannot backdate a purchase. Future themes stay unsold. Each listed track uses original playable paint and badge variants with distinct IDs. Planned vehicle or property features stay unavailable until implemented.

The ledger consumes earned gems first and records both source deltas. It never reads or overwrites legacy driving credits, saves or two-tune entitlements. Trusted corrections return attached discounts once. Refunds arriving first block delivery. An unspent reversal removes only its own grants. Potentially spent rewards, opened starter cases or overlapping Club periods require manual review. Keep all payments in test mode.

For any future change to the two existing performance exceptions, preserve the current entitlement and both tunes for every owner, including restored purchases. Offer a voluntary equivalent cosmetic exchange with informed consent and leave existing access untouched if declined. No such migration runs here.
