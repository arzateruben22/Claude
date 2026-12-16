# House slice 1: the economy core · 2026-12-16

Branch `claude/house-core-2026-12-16` (from `0bf848423`, not pushed). Spec: `PROJECT_OC_HOUSE.md` section 16.1.
For the Fable review: every number is in `src/game/house/data.json`, every claim below has a command that reruns it,
and the simulator and the shipped code read the same file.

## What it is

The house's economy as pure TypeScript under `src/game/house/`. It has no UI, sells nothing and is not wired into
`Game.ts`, so players see no change. The built game does not contain it: `dist/top-speed-ultra.html` has no
`tsu.house`, because nothing imports it yet.

| File | What it does |
| --- | --- |
| `data.json` | Every number: the odds, the 80 cards, the levels, rooms, gates, crates, gems, packs, guardrails and `shipped` flags (all false). |
| `regions.json` | The storefront table from section 10.4, plus the EU group. |
| `types.ts` | The save types, `Draw` (a card or Spare Parts, nothing else) and the events. |
| `config.ts` | Typed `data.json` and the live-card rule (a family is live AND its art is ready; nothing is live in slice 1). |
| `rng.ts` | mulberry32 (the simulator's generator, number for number) and FNV-1a. A crate is `rng(hash(seed, uid))`. |
| `cards.ts` | Levels, Style, the pool rules (maxed cards leave it, sealed copies count, roll-down only, Parts) and paying a level in cash. |
| `odds.ts` | `oddsSheet`, `expectedValue`, `yourOdds` (this player's exact odds, notes and pity counters) and the odds version. |
| `crates.ts` | Sealing (pity in earn order), slot / porch / mailbox, the bench, opening, the drive cycle and Mara's Box. |
| `house.ts` | Gates, rooms, crews and builds, lived-in weeks and the Season Road. |
| `counter.ts` | Mara's Counter: daily and weekly offers, cash only, each bought once. |
| `gems.ts` | The gem buckets and ledger (earned spent first), prices, `money()` and `priceText()`. No purchase code. |
| `policy.ts` | Age bands × storefront. Fails closed. The spending guardrails: caps, the 72 h raise, the pause after 3 buys. |
| `save.ts` | `tsu.house` v1 and `tsu.gems` v1, every field checked on load, a migration table, read-only for a newer version. |
| `HouseBook.ts` | The class the game will hold: earning, at home, read-outs. `allowed()` = the policy AND `shipped`. |
| `hooks.ts` | `attachHouse(progress, profile, house)` and the crash-safe Orangewood migration. |
| `index.ts` | The exports. |

Two changes outside the folder:

- **`progress.ts`:** one new event, `{ type: 'chase', secs, heat }`, emitted first in `chase()` (before the Founders'
  Road early return). Nothing else changes.
- **`profile.ts`:**
  - two optional flags, `orangewoodRefund` and `orangewoodGranted`;
  - `sellHome('orangewood')` refuses once either flag is set (otherwise a refunded buyer could also sell Orangewood
    for 4,800).

Neither flag can be set until the house is attached.

The API is the spec's, with two additions:

- `HouseBook`'s constructor takes an optional sixth argument, `opts`:
  - `live`: which cards are in the pools;
  - `seed`;
  - `hideCrates`;
  - `parentYes`.
- `yourOdds(crate)` returns a `YourOdds` object (its `cards` are the spec's `CardOdds[]`, plus Parts, value, notes and
  pity).

`HouseSave` also keeps `rungs` and `heat4`, because `gates(n)` takes no arguments; `hooks.ts` copies them in from
Progress.

## How it was tested

| Command | Result |
| --- | --- |
| `node --experimental-strip-types --no-warnings tests/house.mjs` (`npm run test:house`) | 299 of 299. Also regression group `house`. |
| `node --experimental-strip-types --no-warnings tests/progress.mjs` | 105 of 106. The one FAIL is from before this branch (see below). |
| `npm run build` (tsc on the game config, vite, single file) | Passes. |
| `node tests/house-sim.mjs --check` (inside `tests/house.mjs`) | PASS, the same notes as section 14.4. |
| `npm run build && node --experimental-strip-types --no-warnings tests/house-soak.mjs` | 12.6 cash per active mile; see below. |

The one FAIL in `tests/progress.mjs`, "Game.ts calls setEarnedCars before syncGarage(this.profile) in the
constructor", fails the same way on `0bf848423`.

`tests/house.mjs`, by group:

- **Odds:**
  - `odds.sums`;
  - `odds.mc`: 1,000,000 draws per crate through `seal()`, chi-square by rarity per draw group and by card within each
    rarity, all under the 0.999 critical value;
  - `odds.fairValue`: Gold Key 0.980x, Showroom 1.010x, each one pack;
  - `odds.sheet`: section 6.3's table parsed from the spec and matched cell for cell: 17 rows, the per-card
    percentages, P(Epic+), P(Legendary) and the value;
  - the odds version changes with the live pool.
- **Crates:**
  - `crate.sealed`: a clock jump never changes contents, and neither does the order you open crates in;
  - `crate.seeded`;
  - `crate.noCash`:
    - the type allows only a card or Parts;
    - a 30-day run leaves the wallet untouched;
    - static scans find that every wallet write in the house is a spend, that the one credit is the Orangewood refund
      in `hooks.ts`, and that the house imports nothing from the game but `progress.ts`'s day helpers.
- **The pool and pity:**
  - `pool.maxedLeaves`;
  - `pool.rollDownOnly`:
    - a maxed Common gives Parts, never a Rare;
    - maxed Rares roll down to Commons;
    - with everything maxed, everything is Parts;
    - holding 7 of 8 Legendaries, the Legend Crate brings the 8th in 200 of 200 saves;
  - `pity`: no dry run longer than 10 or 30 crates in 20,000 Road Crates, and crates under 3 draws don't count.
- **The bench and holding:** `bench.chain`, `porch.full` (the HUD line once, the cycle waits, cash unchanged),
  `mailbox.neverLost`, `maraBox.hold3`.
- **Cards, the Counter, the Workbench and gems:** `cards.levels` (Style 1,040; 2,424 copies; 96,560 cash), `counter.onceEach`
  (the same offers for everyone; cash only), `workbench.parts`, `gems.earnedFirst` (one Legendary a day; under-13
  earned only; Korea off), `gems.money`.
- **The house:**
  - `gates.each`: each Landmark gate alone blocks HL10, and the build takes nothing;
  - `livedIn`;
  - `season`.
- **Policy:**
  - `policy.failClosed`:
    - 14 storefronts against section 10.4;
    - unknown age or storefront: nothing paid;
    - the regional switch: with `shipped` forced on, a US adult may buy and a switch to Belgium turns it off at once;
    - gem crates stay off until every card of the pool is live;
  - `policy.guardrails`.
- **Regression:** `progress.unchanged`. A recorded week runs with and without the house attached: cash 5,834.266748 both
  times, the same Road Points and the same progress save byte for byte. Game.ts only calls `chase` for runs the player
  drives.
- **Migration and saves:**
  - `migrate.orangewood`: the refund is paid once even with a crash after any of the 6 writes, a cleared house save
    never pays again, Orangewood is not sold, a non-buyer gets it with the key;
  - `migrate.v73`: the saves the published build writes;
  - `migrate.key`:
    - 10 minutes of Auto-drive give no key;
    - the key comes at 5 active miles;
    - no crates for past miles;
    - the welcome Legend Crate at 100 or more miles;
    - a paid car counts at the earnings cap;
  - `save.roundtrip`, `save.futureReadonly`.
- **Data and the simulator:**
  - `data`: 80 cards; no card shares a store item's name; `data.json`'s copy of `progress.ts` matches `progress.ts`;
  - `rng.same`;
  - `engine.freePath`;
  - `sim.check`.

**The free path through the shipped code** (`tests/house-engine.mjs`, in `engine.freePath`):

- The simulator's "regular, free" player is played through `HouseBook` itself: its crates, bench, pity, gates,
  Counter, Workbench and chosen copies.
- Across 20 seeds, Landmark came in week 41 at the earliest, 43 at the median and 45 at p90.
- The simulator's own model of that player (40 runs) gives 41, 43 and 45.

**The drive soak** (`tests/house-soak.mjs`; output in `house-soak.txt` and `house-soak.json` here; the final `tests/house.mjs` run is `house-test-output.txt`):

- **The run:** the built game, headless with SwiftShader, driven by the suite's autopilot through `fastForward`, with
  the goals marked done.
- **Free Drive:**
  - 9.62 a mile at a 75 mph cruise;
  - 9.27 at 110;
  - 11.39 at 160.
- **Pursuit:** five runs to heat 3 to 5 paid 29.23 a mile, mostly in clean passes.
- **Blend:** weighted by active miles, 12.6 a mile against the 14 the simulator assumed.

Rerun at 12.6, Landmark comes at a median of 44 and a p90 of 46 in the simulator, and 44 and 47 in the shipped code. In
Free Drive alone (9.7), both give 45 and 47. The full table is in `PROJECT_OC_HOUSE.md` section 14.8.

## Decisions made in code (the reviewer should push on these)

- **Before the key, nothing is earned.** Miles before the key (and every mile before the house existed) earn no crate.
  Rungs reached before the key are recorded for the gates, but their gems and Boulevard Crates are not paid
  retroactively. The spec is silent on this, and it is an open question for the owner.
- **A drive crate is delivered as soon as there is room.** When slots and porch are full, the cycle banks one crate's
  worth (15 miles) and fires `benchFull` once. The crate arrives the moment a slot frees up (on open or check-in). The
  simulator waits for the next drive, so it is slightly the more conservative of the two.
- **Lived-in weeks count at once:** at the 6th goal or the weekly challenge. The Chrome Crate for a week lived in by
  goals alone comes at the next rollover.
- **The Season Road:** 28-day seasons from Monday 4 Jan 2027, local days. A new season starts from the Road Points last
  seen.
- **The clock** is the injected wall clock, kept monotonic within a session.
- **A loaded save repairs itself:**
  - a crate holding a card that no longer exists is dropped;
  - the sealed-copy counts are rebuilt from the crates;
  - unknown fields are dropped.
- **Fail-closed reads:**
  - storefront `null` (the web build) gets the 'web' row;
  - a value that is not three letters gets 'unknown';
  - a storefront's own row wins over its group's (Belgium).

## Not done (by design or left for later slices)

- **Not wired into `Game.ts`.** `attachHouse` is ready; slice 2 or 3 makes the call. No HUD line, toast or screen.
- **No purchase code of any kind.** No gem packs, gem crates, paid time, early slot or early crew. Only the price
  functions and the policy answers exist, and `allowed()` is false for every paid feature (`data.json` `shipped`).
- **Season cards are not implemented.** Their names are TODO (section 19).
- **Friendship, drop-ins and plaques beyond First Tenant, Landmark and Masterwork:** only the save fields exist.
- **Doc edits held back:**
  - The edits section 15 asks for in `PROJECT_OC_MONETIZATION.md` (rules 5 and 6) and the reading-list line in
    `CLAUDE.md` are not done. `CLAUDE.md` is outside this task's remit.
  - The `progress.ts` header note is not done either, because "nothing else in progress.ts changes".
- **One name for the reviewer:** the Freeway Signs poster "Orange Crush" shares its name with an existing achievement in
  `profile.ts`. It is not a store item. The `data` group prints it as a note.
- **The soak's weights are an assumption:** 40 % at 75 mph, 35 % at 110, 10 % at 160 and 15 % Pursuit, by active
  miles. Free Drive alone is reported beside the blend as the floor.

## Placeholders (TODO)

- **Season 1's two card names** (`data.json` `season.cards` is empty).
- **The support email** for purchase questions and refunds.
- **The parent's-yes wording** (teen gem packs).
- **The App Store Connect product ids** (`com.topspeedoc.ultra.gems.100` to `.5000`, as proposed) and their
  availability per country.
- **The guardrail defaults** are the spec's section 18 answers until the owner confirms them:
  - adults $50 per 30 days, raisable to $200 after 72 h;
  - teens $10, at most $20, with a parent's yes.
- **Brazil:** free crates on and gem crates off, with counsel to confirm. The rechecks marked "search" in section 11.
- **Card art:** every card's art is `build`, and no card family is live.

## Rerun everything

```sh
cd top-speed-ultra
node --experimental-strip-types --no-warnings tests/house.mjs        # 299 checks, about 2 minutes (--quick skips the sim and engine)
node tests/house-sim.mjs --check                                     # the simulator's own checks, about 50 s
node tests/house-sim.mjs --cash=12.6 --only='regular, free'          # the free path at the measured cash
npm run build && node --experimental-strip-types --no-warnings tests/house-soak.mjs   # the drive soak, about 7 minutes
npm test -- --only=house                                             # the same as a regression group
```
