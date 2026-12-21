# Orangewood Studio

Revised December 21, 2026 PT from the December 16 house design and core at `4c7033d7`. The owner's one-economy decision and `CLAUDE.md` govern the studio. The earlier design remains in that branch for the original comparison and simulation assumptions. Its standalone economy, simulated drop rates and sales projections are obsolete.

## One address

This is the Orangewood Studio in Lifestyle, over a tyre shop near Diamond Boulevard. Follow Go to → Orangewood Studio, stop by the shop on South Dupont Drive, Park and Get out. The studio shares the taproom's walking world. The walk, the stairs, the visit and the return to the driver's door have no extra venue landing. Visiting does not grant a Lifestyle property or debit driving credits. The first visit and decorating are free. The old five-mile entry gate now awards the next print instead.

The garage display shows the player's car. The garage, upstairs studio and terrace have one frame each. The player can put the same print in more than one frame, replace it, or clear it. Only explicit input opens the collection. The game never opens a case or an offer at the doorstep.

## The card book

Keep the eight original collections, ten illustrations in each. Each card is a framed print, including pictures of clothing, gestures and equipment. It grants artwork only. A print depicting a jacket does not unlock a wearable item. The book starts at level 1. Each complete collection adds one level. Completing all eight gives level 9. Levels affect neither driving nor case outcomes.

* The first Common print in each collection comes from lifetime active miles. Hubcap Clock is available immediately. The others unlock at 5, 10, 15, 20, 25, 30 and 35 miles. Older profiles get the progress they already earned. The book uses the existing active-mile total, which excludes Auto-drive.
* The remaining 72 prints are grouped by the original card tiers, with Legendary displayed as Ultra. Each set grants its entire contents. The detail screen lists the actual prints before spending. The four sets are regular cosmetic entries in Rewards → Cases.

| Print set | Tier | Prints | Ultra Gems | Style Credits |
| --- | --- | ---: | ---: | ---: |
| Studio Steel | Common | 24 | 150 | 50 |
| Studio Blue | Rare | 24 | 300 | 100 |
| Studio Violet | Epic | 16 | 675 | 225 |
| Studio Gold | Ultra | 8 | 1,500 | 500 |

## One economy

`src/ultra/rules.ts` and its identical server copy are the authority. The studio reads ownership through the active Ultra account. It has no wallet, offer rotation, case inventory, random generator, duplicate counter, independent odds or paid shortcut. Cases are After Hours Cases. Each print set has a direct Ultra Gem price and can also be redeemed for Style Credits. The Tempesta remains the sole prize that cannot be bought directly. No power, trade, resale, credits for driving, premium odds or exchange for money. The store stays in test mode.

Cases sealed after the studio update include the matching print set with the first result of each tier unless the player already owns the set. A completed tier still awards Style Credits and can grant its missing print set in the same receipt. The four sets add no random draws and take no slots in the nine-prize pool. Cases already held retain their original contents.

The Tempesta keeps the published 3% starting chance, its separate guarantee by case four and its priority rules when guarantees coincide. The shared ledger draws a tier, then uniformly selects an unowned item in that tier. A full tier yields the ordinary Style Credits for that tier. Common, Rare, Epic and Ultra start at 60%, 30%, 9% and 1%. The eighth case without Epic or better guarantees Epic or better. After 12 Ultra misses the Ultra chance reaches 10%. The 24th case without Ultra guarantees Ultra. An Ultra resets both counters. No studio action can change a counter.

Before each case purchase or open, Rewards shows the eligible items and included prints, exact odds, all three counters, stock, price, dollar comparison and maximum remaining cost. All cases draw from the same history. The existing restrictions apply, including US-only paid cases for adults 18+ and no paid cases in Belgium. No standalone crate pack, house receipt or second purchase route exists. A direct cosmetic purchase follows the existing 13+ rules. Everything remains attainable through play. Completing the existing five-goal gem milestone for 105 weeks yields 2,625 gems, enough to choose all four sets even with zero lucky draws. Cases and redemptions can shorten this path.

## Storage and checks

Only room selections use device storage, separately per active account or guest. A saved ID is a preference. Every display and placement checks current entitlement or active miles again. An account switch, refund or invalid ID cannot make a locked print usable. Legacy saves and receipts stay intact. There is no shared house, live visitor feed or multiplayer claim.

Run `node tests/house.mjs`, `node tests/ultra-ledger.mjs` and the rendered journey against a game build. See `PROJECT_OC_PROGRESS.md` for actual evidence and outstanding issues.
