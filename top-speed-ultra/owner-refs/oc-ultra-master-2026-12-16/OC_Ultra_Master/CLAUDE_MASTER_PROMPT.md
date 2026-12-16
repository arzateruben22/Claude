# OC Ultra | Claude Code master prompt

Implement the full rewards, cosmetics, wardrobe and garage experience in my existing playable OC Ultra project. Work in the actual game, use its established stack and conventions, and verify changes in a private development build. Keep the world, jobs, original avatars, homes, needs, social features, existing garage and saved progress intact.

This is one complete handoff. Treat this document as the active product brief. Resolve package paths relative to this file. Treat all of `history/` as inactive source history. Exclude it from code discovery, builds, product decisions and runtime loads. Never import the entire handoff as a game bundle. Keep the handoff read-only and port the needed pieces into the project's source tree.

**Core experience.** A player finishes a shift, gets credit toward a weekly goal, opens a free case, tries an outfit, customizes a car and meets friends at Vega & Vinnie's. Spending may finish a chosen cosmetic sooner. Every player keeps the same ability to travel, compete, earn, progress and socialize.

## Start here

1. Inspect the repository, the existing implementation and any in-progress changes. Work out what is already implemented before adding new systems. Preserve stronger existing features. Run the package checks from its root with `node verify.mjs` using Node 24, then run the game's baseline checks. The package includes no playable game, live account database, payment credentials or integrated store.
2. Read `config/integration-map.json`, `docs/Wardrobe.md`, `vehicles/README.md` and `vehicles/hover/README.md`. Use `Preview.html` for a local overview. Inspect the primary illustrations directly when making assets. For the rewards screen, use `art-pack/README.md` and `art-pack/manifest.json`. All names, balances, counters and progress examples shown on static boards are design references. Bind the actual UI to live account state.
3. First implement a playable path through goals, a free case, a saved result and an equipped look. Then finish wallet, deterministic store projects, both pass tracks, collection bonuses, the Ultra collection, both hover prototypes, Crew Arrival, sandbox checkout and verification. Continue after the first slice. Keep a concise list of completed, pending and blocked items if the work spans sessions.
4. Treat the reference modules as examples of behavior to test and adapt. Use the game's server for all decisions affecting ownership and balances. Keep Node-only modules, fixtures and debug controls out of client bundles. The in-memory demo handles a subset of events. Finish the durable transaction layer, archive redemption, pass fulfillment, authorization, reconciliation, cross-device synchronization and provider adapters in the game.
5. Keep the build private. Leave production migrations, storefront activation, real purchases, external publishing and deployments off. Continue safe work when a single dependency is missing. Spell out any remaining dependency and the checks it prevents.

## Decisions to preserve

| Player-facing design | Implementation | How it unlocks |
|---|---|---|
| Black Crown | Keep the existing save key `aurora_shift_set`. Both Classic and Muse are fits of this item. | One earned Ultra item or 500 earned Style Credits |
| Aurora | Reserve `aurora_wrap` for the car's moving pearl finish. | One independent earned Ultra item or 500 earned Style Credits |
| OC Vespera | Permanent car appearance `oc_vespera` on a compatible, freely earnable two-seat chassis | Own both items above in either order. Grant once with no additional fee or roll |
| OC Monarch | First hover prototype, a black and gold luxury SUV | Private garage, arrival and test-drive preview only |
| OC Halo | Second hover prototype, a silver coupe with blue lift rings | Private garage, arrival and test-drive preview only |

Keep the two hover candidates available for comparison in the private build. No final choice has been made between them. Do not add them to the case pool or sell them. Preserve Vespera's milestone even if the preferred preview is Monarch. The two Black Crown looks never count as two Ultra items.

### Wardrobe and character identity

- Inspect `characters/cast-references/` for the eight original turnarounds. Preserve face prints, molded hair, caps, accessories, skin tones, beveled block limbs and chunky toy proportions at every graphics setting. Fit the clothes to these rigs. Use the cinematic cars and environments as the lighting target. Always resolve discrepancies in favor of the actual character rig.
- Build preview, clothing slots, mix-and-match, equip, removal, defaults and cancellation for all six wardrobe designs in `config/wardrobe.json`. Give all eight avatars access to owned looks without extra rolls. Resolve each requested slot and fit against the owner's trusted inventory and the rig's actual fitted meshes. Show preview-only state locally and revalidate on commit. Restore the last valid outfit on failure.
- Keep Mateo's Black Crown Classic look exactly as in `characters/black-crown.png`, including his OC cap, black quilted leather, ivory shearling, platinum chain and floating onyx crown. Use `system/crown/black-crown.glb`, the controller in that directory and `system/wardrobe/crown-view.mjs`. The four plates meet in 840 ms, glint for 360 ms and stop. See `previews/Black_Crown_Reveal.mp4`.
- On first selection Jas defaults to Black Crown Muse. Use `characters/black-crown-jas.png` for the ruby satin dress, cropped ivory jacket, knee boots, pearl earrings and optional bag. Mount `system/muse/muse-bow.glb` on the ponytail. The small gold crown pin stays fixed to the bow. Use `system/wardrobe/muse-view.mjs` for the ribbon lift and crystal glint. Never add the floating crown to Muse. The equipped top alone selects the effect. Hide the bag if a hand is in use.
- Keep prior saved fits by writing explicit classic selections for legacy Classic outfits, including Jas. Preserve any previously shipped appearance and entitlement when migrating. Test all slot combinations, seats, driving, animations, first person, low detail and crowded labels. Keep preview effects local. Honor skip, mute and reduced motion. Never require a purchase for a personal preview or basic social reveal.

### Garage and Ultra vehicles

- Fit Aurora to painted panels only. Use `art-pack/art/aurora.png` and `system/aurora/`. Keep glass, wheels, lights, license plates, driver and clothing untouched. Keep one shared material sweep across the car with a still fallback.
- Build Vespera with its own black-cherry body, champagne turbine wheels, butterfly doors, split ruby rear lights and ivory cabin. Use the front, rear and cockpit under `vehicles/` and the arrival pose in `previews/Muse_and_Vespera.png`. Keep the included door look independent of the general butterfly-door kit. Use `system/vespera/` for preview eligibility and the parked 900 ms center-out light sweep. Driving signals always take priority.
- Reconcile Vespera on account load, case opening and exact redemption. Commit the style once alongside the qualifying transaction, keyed by account and style. Preserve existing owners and both prerequisite items. Store the style separately from the case inventory. A player can bank it before earning the compatible base vehicle. Use `system/demo/bridge.mjs` and its tests as reference. Handle replay, stale quotes and simultaneous grants.
- Prototype Monarch first with an appropriately sized SUV. Then fit Halo to a coupe. Use the artwork under `vehicles/hover/`, compare both cards in `previews/OC_Ultra_Hover_Cards.png` and port `system/hover/hover.mjs`. A parked reveal lifts only the exterior in 1.4 seconds, peaks at 18 cm and settles at a 16 cm offset. Use a steady offset in a clear private road test. Keep the simulation on the road. The larger air gap in the artwork is illustrative.
- Use the stock appearance immediately in first person, competitive play, Pursuit, blocked clearances, entry, exit and unsafe views. Hide effects before opening doors. Check rounded curbs, ramps, slopes, garages, bridges, camera clearance and label occlusion. Never move the real camera, occupants or collision volume to create the hover illusion. End the preview without writing any inventory or progression. Compare both variants to the base car on the same driving route.
- Build the actual game meshes, rig bindings, levels of detail and material masks in the existing pipeline. Only the crown and bow ship as GLBs. The garment, bag, car and case stills are art targets. Keep unavailable content out of live catalogs and isolate unfinished models behind private preview flags.

### Configurations and ownership boundaries

Use the versioned rules under `system/cases/` and `system/progression/`. Use the existing inventory identifiers. Treat the prices, odds and schedule as proposed test settings. Normalize any naming differences at the integration boundary.

- Use `config/after-hours-pool.json` for the eight illustrated test items and walkthrough. The 28-item `config/launch-candidate.json` contains 20 additional design IDs. Activate a pool only once each entry has a usable asset, a compatible free base option and verified equip behavior. Never replace an already earned case's immutable snapshot with a later pool.
- Use `config/archive-candidate.json` for four example redemption-only choices. Wire the current server-side selection catalog with `createCases(pool, {archive})` or its equivalent. Never roll archive IDs. Keep project, pass, collection, archive and preview identifiers disjoint. Honor all historical receipts, even after rotation.
- `config/store.json` and `config/california-nights.json` are disabled samples. Resolve the pass manifest's reward keys into actual cosmetic grants. Treat `displayOnly` gem fields as UI information. The progression ledger posts the corresponding amounts once. Keep checkout in sandbox mode even if production credentials exist.

## 1. Find the real game and protect it

- Read applicable project instructions first. Identify the playable entry point, engine, client, backend, database, identity provider, saves, authoritative events, current economy, purchase code, inventory, UI, tests and supported devices. Check the working tree and preserve unrelated edits.
- Project OC's visual library may include README_START_HERE.md, CLAUDE.md, 00_SHARED_DESIGN_FOUNDATION, design tokens and LOW, HD and ULTRA boards. Use these as visual references when available. Locate the actual running game separately. If only the gallery is present, search the authorized workspace for the playable project. If absent, tell me precisely what project or path you need. Do not turn the gallery into a replacement game.
- Run a baseline build or smoke test. Record existing failures. Map each feature below to existing systems and files. Briefly state the plan and then implement it without waiting for approval of ordinary design decisions. Use the established stack and conventions. Prefer small, reviewable changes.
- Work locally or in a private development environment. Keep real charges, live migrations, external publishing, production flags and deployments off. Never overwrite my work or reset player saves. Keep test tools out of production.
- Implement incremental, playable slices. If a payment provider, art asset or game feature is missing, build and test the supported parts, isolate the missing integration behind a disabled flag and report the precise gap. A visual placeholder cannot be sold or treated as a delivered asset. If the project is offline-only, create a testable local adapter and a path to a trusted backend. Keep real commerce disabled until authoritative persistence exists.

## 2. Enforce the fairness rules in code

| System | Earned through | Allowed uses |
|---|---|---|
| OC Cash | Existing gameplay, jobs and activities | Existing base cars, homes, clothes, food and ordinary expenses |
| Ultra Gems | Verified grants or purchases | Selected cosmetic items, cosmetic project completion, appearance presets and social themes |
| Reputation | Existing gameplay only | Existing status, careers and progression |
| Style Credits | A completed case rarity pool | Choosing cosmetics from the free case collection and its permanent archive |

Keep the existing names and balances if the game has equivalents. Only Cash and Gems belong on the main wallet. Reputation is a progression measure. Style Credits appear in the case collection only. Keep existing house tokens, needs, ownership and job progress intact.

- Prohibit conversion between these systems. Never allow cash-out, wagering, resale, transfers, player trading, paid exclusivity over a public location, or converting purchased items into income. A cosmetic grants no base vehicle, property, job, rank or activity eligibility.
- Never sell acceleration, braking, handling, nitro, collision advantages, smaller hitboxes, race or Pursuit advantages, travel shortcuts, queue priority, job efficiency, higher wages or tips, extra earning time, income-producing property slots, better need recovery, stamina, rank, reputation, leaderboard points or clan influence. No paid odds, paid gameplay XP or gated core communication. Preserve existing voice safety, privacy and moderation controls.
- Use a cosmetic-only allowlist and keep appearance data separate from simulation. Disallow stat or reward modifiers in catalog validation. Hide effects that obstruct sightlines, change silhouettes materially, mask audio cues or reveal hidden players in competitive play. Photo tools cannot become scouting cameras. Presets change appearance only.
- Paid venues give no better earning, quest or case opportunities. They cannot block public spaces or remove other players. Keep normal social gatherings free. No forced cutscenes, paid priority, louder audio or interruptions to other players.
- If paid chat, performance vehicles or similar legacy entitlements exist, preserve the ownership records, make core access fair and document an equitable migration proposal. Do not silently confiscate purchases or issue unapproved compensation.

## 3. Set up versioned economy configuration

All numbers below are starting values for playtesting. Keep them in one validated, versioned server configuration. Derive UI, odds, numerical examples, simulation and test fixtures from the same definitions. No individualized prices or spending-based reward logic.

### Guaranteed gem earnings

| Verified event | Gems | Limit |
|---|---:|---|
| Tutorial completion | 100 | Once per account |
| Finish the daily objective set | 5 | Once per day |
| Finish 5 different weekly goals | 25 | Once per week |
| Finish the crew challenge or its equivalent solo challenge | 15 | One shared weekly claim |
| Designated career milestone | 50 | Once per unique milestone |
| Designated major achievement | 100 | Once per unique achievement |

A fully active four-week stretch pays 28 × 5 + 4 × (25 + 15) = 300 recurring free gems, plus applicable one-time awards. A free player can earn every regular store cosmetic. No recurring gem grants from idle time, repeated logins, changing crews or repeating the tutorial. Avoid streak penalties. Use server time, a named reset timezone and clear local reset times. Align weekly resets and the 28-day season. Respect existing reset rules when compatible.

### Ultra Gem packs

| Gems received | Proposed US price |
|---:|---:|
| 100 | $0.99 |
| 500 | $4.99 |
| 1,100 | $9.99 |
| 2,400 | $19.99 |
| 6,500 | $49.99 |
| 14,000 | $99.99 |

Configure optional 200, 300 and 400 gem top-ups at $1.99, $2.99 and $3.99 in the test catalog. Use actual localized storefront products in checkout. If an exact shortfall cannot be sold, disclose the smallest sufficient available option, the total price and the leftover balance. Show the free route equally prominently. Never auto-buy a pack or auto-spend its proceeds. Validate price comparisons before claiming savings. Keep high-value packs configurable and all live payments disabled in this build.

## 4. Connect the weekly goals, style projects and reward calendar

Use existing gameplay events. Offer ten distinct weekly goals with choices across work, driving, exploring and social activities. Examples include finishing a bartender shift, completing a marketing job, visiting a new district, finishing a clean drive and attending a public car meet. Always allow a comparable solo path. Give free alternatives for anything requiring a particular vehicle, home, crew, microphone or timed event. Prioritize varied accessible actions over farming. A single event may advance separate legitimate tracks but cannot count as multiple distinct weekly goals.

| Weekly goals completed | Automatic reward |
|---:|---|
| 3 | One After Hours Case and one style project milestone |
| 5 | The weekly 25-gem reward already listed |
| 6 | One more After Hours Case and one more style project milestone |

Maximum two cases and two project milestones per account per week. Each threshold triggers once. Purchasing a cosmetic, completing it with gems, paying for a pass or opening a case never completes a goal. Earned cases and project progress do not expire.

### Pick a look and earn it

1. Let players preview compatible store cosmetics on their actual vehicle, character, phone, garage or home. Pin one eligible item. Show the base price, remaining price, milestones left, gem balance, shortfall and current ownership requirements.
2. Each earned style milestone reduces that item's remaining price by 100 gems, capped at zero. It is a discount on that item only. Never add 100 spendable gems. If no item is selected, keep the earned milestone available for later assignment. Keep applied progress attached to its item when switching. Prevent double use and never sell milestones.
3. Apply new milestones only to the selected project. Stop at zero and grant ownership exactly once. If the player pays the remaining gem price, grant exactly the same item. Keep all other progress. Do not delay equipment, travel, home access or job activity while a project is underway.
4. Honor existing discounts at all purchase entry points, including bundles. No duplicate charge. If the item becomes owned through a legacy grant or correction, restore unused equivalent milestone progress exactly once. Keep earned discounts safe across catalog revisions and never raise the locked remaining price. Define a recovery path for retired items.
5. Example acceptance test. Midnight Chrome starts at 500 gems. Three milestones leave 200. A player holding 100 gems can spend the balance plus a confirmed 100-gem top-up, wait for one more milestone and use the held gems, or finish two more milestones for free. From zero milestones, five take until week three at the weekly cap.

### Launch catalog

All prices are gems. Make all listed regular items project-eligible. Keep active case and paid pass item IDs separate. A purchased social package is a reusable theme for a venue or party feature, with the same session limits as the free version. Hosting and joining ordinary gatherings stay free. New presentation features must work end to end where the supporting game systems exist.

| Item | Gems | Implementation intent |
|---|---:|---|
| Custom plate | 100 | Moderated text and preview |
| Dance animation | 200 | Social emote with cancel control |
| Animated underglow | 300 | Color and intensity settings |
| Phone theme | 300 | Wallpaper, icon style and ringtone |
| Midnight Chrome | 500 | Material finish on a compatible owned car |
| Exhaust sound set | 500 | Local preference, protected gameplay audio |
| Designer outfit collection | 600 | Wearable pieces and saved look |
| Nightfall Tailoring | 600 | Dark plum suit, trousers and dress shoes |
| Silverline Racing | 900 | Satin silver racing outfit, gloves and footwear |
| Butterfly doors | 800 | Parked cosmetic animation, original collision |
| Hypercar body kit | 1,000 | Appearance on a compatible owned chassis |
| Penthouse interior | 1,500 | Decor only, original floor plan and income |
| Nightclub party theme | 2,000 | Private lighting, decor and approved music options |
| Yacht party theme | 2,500 | Social setting with free guest admission |

Also implement reusable cosmetic conveniences where supported. Provide ordinary preset slots for free, optional extra look presets, photo filters, name cards, rotating showroom platforms, display lights, neon signs and custom garage door effects. A cosmetic project can finish instantly for its remaining cost. Do not add artificial delays to existing instant actions or charge twice for the same benefit.

Build one signature social feature called **Crew Arrival**. One owner can invite consenting friends to a short, skippable cinematic arrival at Vega & Vinnie's or an existing public venue. Use their actual parked cars and outfits. Include headlights, door reveals, a group pose and an optional photo. Joining is free. Keep it out of timed play, never teleport participants to bypass travel and never force the scene onto bystanders. Add a reduced-motion version. Use a 700-gem project as the test price.

## 5. After Hours Cases

Give the player the thrill of unboxing an original OC collectible while keeping payment entirely separate. The only source of cases is the two gameplay thresholds above. No sales for cash or gems, keys, buyable rerolls, paid cases bundled with other products, premium pass rolls, better subscriber odds, faster paid earning, advertising gates or cash-equivalent prizes. Never use spending, engagement scores or player identity to change odds.

Design the reveal like opening a brushed metal case under the lights of an OC showroom. Use a subtle sound, short light sweep, then show the item on the player's car or avatar. Offer Skip, Equip or Preview, and View collection. Support reduced motion and muted audio. No fake near misses, reels, hidden rerolls or prompts to buy after a reveal.

### Rarity and duplicate protection

| Rarity | Base chance | Example | Credits if the tier is complete | Credits to choose one item |
|---|---:|---|---:|---:|
| Common | 60% | Coastal plate frame | 10 | 50 |
| Rare | 30% | Pacific Tide underglow | 25 | 100 |
| Epic | 9% | Prism garage lighting | 75 | 225 |
| Ultra | 1% | Black Crown outfit or Aurora wrap | 250 | 500 |

Roll the rarity first and then uniformly choose an unowned cosmetic in that rarity. If a player owns nine of ten Rare items, their next Rare is the missing one. When a rarity is fully owned, immediately deliver its listed Style Credits instead. Never put useless duplicates in inventory, secretly shift rarity or convert duplicates into power, gems or cash. Call it a "Collection bonus" and show the amount, new balance and what the player can choose.

Style Credits form one non-expiring, non-purchasable, non-transferable balance. Let the player choose an exact unowned cosmetic from the eligible case catalog or a permanent archive at the price above. Include desirable archive-only choices for each tier, such as alternate finishes. Preserve existing archive items as new ones rotate in. Four completed Rare rewards give 100 credits, enough for a chosen Rare. Two completed Ultra rewards give 500 for a chosen Ultra. If the entire catalog is owned, bank credits for future releases. Block repeat redemption.

### Guarantee schedule

Store consecutive misses for Epic-or-better and for Ultra separately. Start at zero. Compute the next roll with these ordered rules, using integer basis points summing to 10,000.

1. At 23 consecutive non-Ultra results the next roll is 100% Ultra.
2. Otherwise, base chances are 60 / 30 / 9 / 1 in table order. After 12 consecutive non-Ultra results use 51 / 30 / 9 / 10 until Ultra.
3. If the Epic-or-better counter is at least 7, preserve the applicable Ultra probability and assign every other outcome to Epic. This gives 0 / 0 / 99 / 1 or 0 / 0 / 90 / 10. The guaranteed Ultra always takes precedence.
4. Reset both counters on Ultra. Epic resets only the Epic-or-better counter and increments the Ultra miss count. Common and Rare increment both. Completed-tier credits count as that rolled rarity. Purchasing, crafting, switching devices, season changes and pool rotation never reset the counters.
5. Show the actual next-case percentages, the new-item possibilities, per-item probabilities, any credit substitutions and both guarantee counters before opening. Explain that a guaranteed tier can award credits once complete. A 1% label alone is inaccurate once protection applies. The guarantee is an Epic-or-better result at least every eight cases and an Ultra result at least every 24 cases.
6. Use a versioned case pool with stable item IDs, an immutable snapshot on earning and counters advanced in server opening order. Check ownership at opening. Require a nonempty valid pool in each rarity and compatible free base options. An unconfigured, broken or missing pool is an error, never a completed collection. Preserve the unopened case until fixed. Maintain snapshots and owed rewards across releases.
7. Resolve the draw with unbiased server randomness. Commit the result, ownership or credit change, counters and case consumption in one transaction before playing the animation. Resume the same reveal after disconnect. Prevent parallel opens from sharing stale odds. If a preview becomes stale, refresh before consuming the case. Keep an auditable history without exposing random seeds.

### Item odds and collection timing

Always show the next case's exact odds. With both Ultras unowned, each starts at 0.5%, rising to 5% after 12 misses and 50% at the ceiling. If only one is missing it receives the entire Ultra probability of 1%, 10% or 100% as applicable. With both owned, an Ultra pays 250 credits. Neither Vespera nor the hover prototypes are a third drop.

Keep the first Ultra promise separate from the two-item milestone. For a fresh account, an unchanged two-item Ultra pool and zero redemptions, both items arrive after an average of about 35.44 cases. About 9.54% have both by case 24. The second arrives no later than case 48 under these assumptions. Never advertise a guaranteed specific outfit or car at case 24. Recompute if the pool changes. Use the saved reports in `system/cases/` to compare item saturation and earned credits in the two pools.

## 6. Ultra Pass

Implement a one-time $9.99 US purchase for a specific 28-day season, with 30 levels and no automatic renewal. Use California Nights first. Configure Coastal Luxury, After Hours, Midnight Racing and Billionaire's Club as future themes, without claiming assets are ready.

- Award one level for each distinct completed weekly goal, up to ten per week and 30 total. Release ten goals weekly, keep previous sets available for pass-only catch-up through season end and never mint past weekly cases, discounts or gems from catch-up. One event cannot complete multiple weeks of goals. Keep progress identical on both tracks. No paid level skips or premium XP multipliers.
- Provide a full preview of every level. Free track rewards include standard apparel, garage details, emotes, phone art and a season keepsake. If existing cash rewards are present, grant the same amounts to everyone only once. Avoid introducing new cash inflation. The premium track adds known designs, arrival effects, interior styles and badges. Grant exactly 100 bonus gems at levels 6, 12, 18, 24 and 30 for a maximum of 500 at completion. No randomized prizes.
- Use and validate the supplied 30-row season manifest, with a useful free reward at every level and a specific premium addition at every level. Do not pad it with duplicate IDs or unavailable content. Use working original variants where appropriate. Keep the pass disabled for live sale if content is incomplete.
- Late buyers immediately receive all earned premium rewards once. Show the end date, completed rewards, remaining requirements and attainable rewards before purchase. Auto-grant earned rewards, including during rollover or delayed valid payment. Never erase owned items, unspent gems, unopened cases, project milestones, credits or guarantee progress when the season ends. Resolve season IDs and eligibility using server time. Block expired purchases and document late payment handling.

## 7. Interface and game feel

Extend the existing in-game phone, Garage, closet, property editor and HUD. Use one tidy Rewards entry with Tonight, Projects, Cases and Pass. Integrate Store and Wallet into existing purchase surfaces. Keep driving controls, needs, camera switch, pause and map unobstructed. No extra wall of currencies, timers or popups on spawn.

- Tonight shows the next achievable reward and a short list of choices. Projects compares the owned look to the preview with a single toggle. Cases shows collection progress, odds and the archive. The Pass shows free and premium rewards aligned by level. The store supports preview, compatibility, ownership, clear confirmation and a transaction history.
- Use OC Ultra's established silver and ice-blue luxury aesthetic, clear typography, calm motion and generous touch targets. Preserve LOW and HD styling where those modes exist. Maintain one economy across graphics modes. Support touch, keyboard and existing controllers, safe areas, muted sound, reduced motion, screen readers and readable non-color rarity names.
- Handle loading, poor connection, out-of-date pricing, pending payment, insufficient balance, ineligible base item, owned item, cancellation, retry, refund and success. Keep shopping prompts out of active gameplay. Never manufacture urgency, interrupt on a loss or push a purchase to preserve a streak.
- Include a working preview flow for earning a reward, opening a case, equipping the item, redeeming credits, pinning Midnight Chrome, completing it for free or at a discount, buying a test pass and joining Crew Arrival.

### Production UI assets

Use closed and open cases under `art-pack/cases/`, the gem and earned-credit icons in `art-pack/currency/`, and the card, frame, badge and meter sources from the matching folders. Preserve the named rarity plus one to four slashes. Use the neutral card back until a result has committed. Keep the illustration separate from dynamic text. Namespace inline SVG IDs per instance. Drive bar widths, progress, accessible labels and next-case odds from the same authoritative state. The assembled design boards in `art-pack/previews/` show composition and typography. Build individual interactive controls. Load optimized images on demand and keep source boards, tests, prompts and history out of the game download.

## 8. Persistence, payments and safeguards

- Reuse the existing account system. Maintain one server-authoritative wallet and inventory across supported web and iOS clients. Use verified account linking. Never merge accounts by display name. Preserve guest progress safely and establish recovery before accepting money.
- Track immutable ledger entries and separate earned and purchased gem sources internally. Display one spendable balance. Use integers, stable IDs, provenance, versioned prices and unique grant keys. Gems never expire. Keep an entitlement record for every owned item, including its original source. Provide a transaction history and reconciliation process.
- Persist account state, trusted activity events, daily and weekly claims, milestone allocation, projects, item ownership, cases, results, counters, credit entries, season progress, pass ownership and payment/refund events. Validate input, ownership, prerequisites, caps and sufficient funds server-side. Derive amounts from trusted configuration. Reject arbitrary client-provided amounts, outcomes, timestamps and progress.
- Use idempotency keys, uniqueness constraints, account locking or equivalent serialization and atomic transactions. A retry must return the first committed result. Revalidate price, balance and inventory versions before debit. On a stale quote, show the updated price for confirmation. If a grant wins a race against a purchase, prevent double charging and reconcile any overpayment.
- On iOS use the project's supported StoreKit integration. Offer equivalent products in-app for cross-platform use. On the web use the existing supported payment provider if present. Verify signed transactions or payment notifications on the server, including the app, account binding, environment, product, provider transaction ID and amount/currency when applicable. Never credit a redirect or client success flag alone. Reconcile pending, cancelled, replayed, out-of-order, refunded and revoked transactions. Reverse only attributable grants through auditable entries. Preserve unrelated earnings and route unresolved spent balances to review.
- For missing provider credentials, supply isolated test fixtures and sandbox adapters with a fail-closed production mode. Keep secrets server-side. Respect existing age, parental, spending and approval settings. Recheck current platform rules and regional restrictions before enabling sales. Check the platform’s current first-party purchase guidance before any separate release review.
- Add backward-compatible migrations, a dry run, reconciliation checks, a data-preserving rollback plan and independent feature switches for rewards, cases, projects, pass, checkout and social effects. A checkout outage must not prevent ordinary play. Turning off a feature must not erase ownership or owed rewards.

## 9. Balance and verification

Adapt the supplied reproducible economy simulator against the real configuration. Use seeded randomness only in tests. Run at least 100,000 simulated accounts over 12 weeks for the case model. Report observed base and protected odds separately, time to first Ultra, completed-pool frequency, credits earned and time to an exact selected item. Test new, half-complete and fully collected accounts. Compare casual, active, solo, crew, pass-only and high-spend paths. Separate calendar time from actual play time and state the assumptions.

Use these regression checks for a fresh account under the proposed settings.

- With no misses, weights are 6000 / 3000 / 900 / 100. At 7 Epic-or-better misses and 12 Ultra misses, weights are 0 / 0 / 9000 / 1000. At 23 Ultra misses the result is always Ultra.
- The probability of at least one Ultra by case 8 is about 7.73%, by case 16 about 41.84%, by case 23 about 72.18% and by case 24 exactly 100%. The expected first Ultra takes about 17.72 cases. A player earning both cases weekly has an Ultra-tier result by week 12 at the latest. Never promise a specific cosmetic from a random roll.
- Over four full weeks, a player completing all recurring objectives gets 300 free gems, eight cases and eight 100-gem project milestones. Applied discounts are not wallet currency. A completed premium track adds 500 gems and zero additional cases or project milestones. Tutorial and one-time rewards must be reported separately.
- Measure time to first meaningful free customization, typical goal duration, paid and free completion times, inventory saturation, duplicate protection, project savings, gem issuance and spending. Identify bottlenecks or unsustainable reward volume. Recommend tuning with evidence and maintain the fairness rules. No personalized odds or deliberate frustration.

Write and run automated unit, integration and end-to-end tests where supported. Include all of the following.

1. Identical baseline and fully paid accounts receive identical physics, collision, race times, Pursuit outcomes, job payouts, active earning time, needs decay, housing income, communication eligibility and reputation under identical inputs. Exercise at least one real race or drive and one real job. Test effects disabled in competitive play.
2. Cover fresh and returning accounts, duplicate activity events, reconnects, device clock changes, simultaneous crew and solo claims, weekly rollover, season rollover, late pass purchase, inactive weeks and account relinking.
3. Cover switched projects, partial discounts, retirement, exact free completion, lost connection after debit, insufficient gems, a price change, two devices spending the last gems and a simultaneous ownership grant. Exactly one debit and entitlement may succeed.
4. Cover every odds boundary, both guarantees together, nine of ten owned, exhausted tier, empty configuration, archive redemption, owned redemption rejection, stale preview, a disconnect mid-reveal and parallel case opens. Prove paid activity cannot alter cases, counters, eligibility or drop weights.
5. Cover verified and rejected test payments, replayed notifications, cross-account receipts, delayed success, payment cancellation, sandbox versus production, refund before grant, refund after spend, reconciliation and repeat execution of migrations.
6. Award Vespera once for both qualifying orders and after reconciling an existing collection. Verify that Classic and Muse can be mixed under one ownership key. Verify no case, project or credit selection can grant Monarch or Halo. A private hover preview must leave server state and vehicle simulation unchanged.
7. Run the existing build, type checks, lint and regression suite where available. Verify narrow mobile and desktop layouts, controller focus, safe areas and reduced motion. Inspect actual game captures, resolve clipping and check frame time on supported hardware. Clearly mark unrun tests or unavailable devices.

## 10. Finish and hand back the work

Implement the complete supported system in the existing project. Start with one playable loop from a verified goal to an equipped cosmetic. Then finish the remaining catalog, cases, pass, social effects, purchase plumbing, test coverage and polish. Continue through the full scope without stopping at the first prototype. Keep the implementation checklist current across sessions.

Deliver the changed game code, central configuration, migrations, tests, simulator, example seed data for development, economy tuning guide and rollback instructions. Provide a short walkthrough I can follow on my own device. Include exact run commands and paths, screenshots or a short capture if possible, test results, balance findings, and a clear separation between working features, test-only features, unavailable assets and external setup still needed. Give me a release checklist. Do not deploy, publish, enable real payments or claim live verification.

The final quality check is whether a free player can have a great night, earn something desirable, keep up with friends and win a fair race, while a paying player gets a clearly priced appearance or social experience they genuinely want.
