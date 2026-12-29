# Project OC (Top Speed OC: Ultra)

A phone-first, first-person driving game on Orange County's real freeways. This folder is the whole game. Start
here, then read:
- `PROJECT_OC_MASTER_PROMPT.md`: the owner's full vision and every feature they've asked for.
- `PROJECT_OC_PROGRESS.md`: what's done and how it was checked.
- `PROJECT_OC_ROADMAP.md`: what's left, in priority order.
- `PROJECT_OC_TECHNICAL_NOTES.md`: how it works.
- `PROJECT_OC_STYLE_GUIDE.md`: the owner's style library (three art directions, tokens, cameras) and what the game
  takes from it. Read it before any visual work.

## Where things are

- **Code.** `src/game/`:
  - `world/` holds the road network, roads and terrain.
  - `vehicle/`, `traffic/`, `env/` and `audio/` are the car, traffic, sky and weather, and sound.
  - `Game.ts` ties them together.
- **UI.** `src/ui/`.
- **Road data.** `src/data/oc-network.json` comes from OpenStreetMap via Overture Maps (ODbL). It's rebuilt by
  `tools/oc-network/`, which has its own README.
- **Build.**
  - `npm install && npm run build` writes `dist/top-speed-ultra.html` (opens from disk) and `dist/artifact.html`.
  - Republish `dist/artifact.html` to https://claude.ai/artifact/3RkEetQBRvcm3dpNeVwMgV to keep the same link.
- **Older versions.** `../top-speed-oc/` holds v1/v2 (a single-file canvas game) and `loop.html` (the Loop Lab arcade
  preview). Leave them as they are.
- **Store.** `src/store/` (catalog, account, entitlements, payments, locker) and `src/ui/Store.tsx`; the server side
  (Supabase migration, the `create-checkout` and `stripe-webhook` functions) is in `server/`, whose README has the
  go-live steps. Live mode is a build setting (`.env.example`); keep the artifact build in test mode. After changing
  `catalog.json` or `cosmetics.json`, run `npm run store:sync` and `npm run store:check`.
- **The repo root** is a separate client website (Taqueria Los Güeros). Don't touch it for game work.

## Rules that always apply

- **The store: test mode until the owner says live** (owner, 2026-10-16; this replaces "no real money").
  - Payments are built but in test mode. Nothing is charged until the owner connects Stripe and Supabase and turns
    live mode on.
  - In test mode the card form is a demo: the 4242 4242 4242 4242 test card, and nothing leaves the browser. Live
    payments go through Stripe's hosted Checkout page, never through our own card fields.
  - Sell cosmetics, expansions and support only. The catalog is `src/store/catalog.json`, what each item unlocks is
    `src/store/cosmetics.json`, and the reasons are in `PROJECT_OC_MONETIZATION.md`.
  - Never sell power: no faster-than-earnable cars, and no grip, handling, score, XP or credit boosts.
    - Two exceptions, both the owner's, both under the two-tune rule (`PROJECT_OC_MONETIZATION.md` rule 3a): the
      OC Hypercar Founder Edition (2026-10-16) and the Rovente (the Rossini Scarlatta until 2026-12-01) in the
      Chad Pack (the Chad & Chadaline Pack until 2026-12-07; 2026-12-01, "yes get the OC hypercar speed"). Each is faster than any earnable car in
      Free Drive only (no clock, no rivals; Unleashed runs rank on their own board) and runs a race tune at or under
      the Tempesta in every scored mode. Nothing else sold changes how a car drives.
    - A third exception, the owner's, dated 2026-12-20 (the Sunday list; the owner's words 2026-12-17 ~7:41 PM PT, "Yea let's
      go the middle route then like you suggested", `owner-refs/DECISIONS.md`), bounded to this one car: the
      Tempesta, the fastest earnable car, drops from After Hours Cases at Epic (tier 3 of 4), and any gems, bought or
      earned, open those cases. No number of cases is sure to
      bring it: every case has the same odds, 60 / 30 / 9 / 1 %, and no guarantee (owner, 2026-12-23: "No don't make a guaranteed deal or
      anything like that. Keep it like crash royale."; until then case 4 brought it). Players who can't buy cases draw on the same odds from
      earned ones (two a week). No driving goal gives it (owner, the same day: "make it only unlcokable by gems still"). Credits no
      longer buy it; owners keep theirs. It is never sold directly. Nothing else about power changes: no other car or
      boost comes from a case (one more exception, owner, 2026-12-23: the OC Halo, from cases and directly;
      it sells no speed), and the two-tune rule still measures the paid cars against the Tempesta.
  - Never sell credits. Credits are earned by driving only.
  - Gems and cases (owner, 2026-12-16; replaces "no random paid rewards (no loot boxes), no premium currency"; ~1:12 PM
    PT, "the whole point of a game is to be profitable"): Ultra Gems are the one premium currency, for cosmetics and
    cases anywhere (`owner-refs/briefs/oc-ultra-rewards-2026-12-16.md`). Gems buy cosmetics, cosmetic project
    completion, themes, After Hours Cases (the house's crates are the same cases) and one place key, The Schefller's
    Rooftop Key (300 gems; owner, 2026-12-21, "Yes to all"; also a Rare case item, 12,000 in-game cash, 100 Style
    Credits, or free with the apartment; on offer only once the roof exists); never power, never credits
    (cash), never better odds on a case. Bought and earned cases share one odds table that never moves: no guarantee, no counter, no
    odds that rise (owner, 2026-12-23), and no line anywhere may promise, count toward or hint at one. Before every case purchase and
    open: the exact odds of each tier and item (adding up to 100 %), the real-money cost, and plainly that no number of cases is sure
    to bring an item (App Store 3.1.1). A case issued before that keeps the rules it came with. Every case item is also buyable directly, except the Tempesta, the
    one case item never sold directly for money, gems or credits (the owner's stated exception, 2026-12-20; its odds
    and the real-money cost are shown before every case purchase and open). Prizes are never gems or
    anything cashable, tradeable or giftable. Paid cases 13+, the same as every other purchase, with a parent's or guardian's yes under 18 (owner, 2026-12-21, "13+ for paid cases"; replaces the 18+ of 2026-12-16; under-13s earn cases free), US only and off in Belgium. The
    Ultra Pass is a one-time cosmetic season pass. A one-time starter pack and the OC Ultra Club ($4.99 a month,
    auto-renewing; owner ~1:20 PM PT) are allowed. Gems through Apple in-app purchase in the iPhone app, and real
    gems only once the server ledger and cloud save are live (Apple doesn't restore consumables); other purchases
    13+; test mode until the owner says live.
  - Ads (owner, 2026-12-09; replaces "no ads at launch"): iPhone app only. Free Drive: in-world freeway billboards,
    no interruptions. Pursuit: an optional rewarded ad to continue the chase once after a bust or a SWAT wall (the wall:
    owner, 2026-12-27, "yes"; that run leaves the leaderboard). A "Remove ads" purchase. One full-screen (interstitial) ad after every 5th finished run (owner,
    2026-12-23, "Yes"; replaces "no pop-up ads"): only on the results screen, after it has been up a moment; the first
    after a player's 5th run; never in a drive or in Free Drive, never in a run with a continue ad, never for anyone
    who owns Remove Ads or has bought anything. No other pop-up ads. Test ads only until an ad network is connected
    and the owner says live. Apple's tracking prompt; non-personal ads for anyone who declines. Ads never give
    credits, XP, score or anything that changes how a car drives.
  - Car colours (owner, 2026-12-29): each car's own, plus two earned with cash from driving; every other colour comes with the Founders Package.
  - Everything else the game has today stays free, with one exception, the owner's (2026-12-21, "Let's also charge ultra as an add on. Like
    only for that graphic mode"): the Ultra graphics mode is a one-time add-on ($9.99; free with the Founder Edition). Looks only, never power; Retro Low and all play stay
    free; pictures that show Ultra say it is sold separately (`owner-refs/briefs/ultra-graphics-addon-2026-12-21.md`).
  - Purchases are 13+, paid cases included (owner, 2026-12-21); under 18 a parent or guardian must say yes. The Chad Pack keeps its own 18+.
  - Nothing is sold, or pre-sold, before it exists in the game.
- **Our own brands.** Rossini, Folata, Tempesta, Rovente, Vela and the "R" badge are ours. No real car brands,
  logos, Hot Wheels or Rolex. Every car its own name (owner, 2026-12-01, `owner-refs/briefs/car-names-2026-12-01.md`):
  Rossini GT, Folata, Tempesta, Vela E, OC Hypercar, Rovente. The ids stay (`rossini-brio`, `rossini-corsa`,
  `rossini-scarlatta`); display names live in `src/game/cars.ts`.
- **One drive, no loading screens** (owner, 2026-12-16). Everything is reachable in one continuous drive or walk:
  freeways, streets, venues, the house, every mode. No loading screen, fade, blackout or pause screen on the way. A
  loading screen only when the player chooses to land somewhere directly (the Vega & Vinnie's direct link, a "start
  at" menu choice). Every new feature proves it with the transition tests (`tests/transitions.mjs`,
  `tests/anaheim-park.mjs`).
- **Honest claims.**
  - No live weather is fed in; it's simulated.
  - No live occupancy for the future Golden Road area.
  - Multiplayer is roadmap only. Don't claim it exists.
- **Radio.** Original or licensed audio only. Never scrape streams.
- **Map data.** Never copy Google Maps data.
- **Other projects.** Don't modify Trade Crawler or other projects in this repo.
- **Verify before you claim.**
  - Run the regression suite before and after a change: `npm run build && npm test` (about 10 minutes here; `--only=`
    for some groups). Add a check for anything new you build. The technical notes explain the suite.
  - Test in Playwright (headless Chromium with `--use-angle=swiftshader`), using the `window.__game` hooks
    (`fastForward`, `navigateTo`, `stats`).
  - Log results in `PROJECT_OC_PROGRESS.md`. Never invent results.
- **Commits** go on branch `claude/always-on`.

## Lean usage (owner, 2026-11-23; overrides heavier habits below)

The owner's weekly plan was running out in a day. These rules hold for every session; 1–3 matter most.

1. **One chat per piece of work.** Start fresh rather than continuing a days-long chat; pick up from the progress
   log, handoff and briefs, not from chat history.
2. **One or two features in flight at a time**, never six.
3. **One reviewer and at most one repair round** per feature, on the cheaper model for routine work. Save the top
   models for the genuinely hard parts (physics, 3D characters, rendering architecture).
4. **No recurring check-ins** (no 25-minute timers). Background jobs already report when they finish.
5. **Targeted tests** (`--only=` the groups a change touches); the full suite only before a release.
6. **Batch the owner's requests** at the start of a task; queue mid-build additions for the next task instead of
   restarting a running build.
7. **Times in Pacific.** Give the owner every ETA and time in Pacific time (PT), not UTC (owner, 2026-11-24).

## Owner material lives in the repo, never only in a chat (owner, 2026-12-01)

A new chat knows only what is committed. Losing the owner's photos once cost a whole re-explain; never again.

- **Everything the owner sends** (photos, screenshots, design images, reference boards, decisions, prices, names)
  is saved to `top-speed-ultra/owner-refs/` in the same turn it arrives: images under `images/<topic>-<date>/`,
  decisions and wording in `owner-refs/DECISIONS.md`. Commit and push it before starting the work it is for.
- **Briefs** for any feature go in `owner-refs/briefs/`, never only in the scratchpad (it is wiped with the
  container).
- **Every feature in flight or paused** has an entry in `PROJECT_OC_HANDOFF.md`: what the owner asked for, where
  the refs and brief are, the branch, what is done, what is left. Update it whenever a feature starts, pauses or
  ships.
- **Before telling the owner to start a new chat**, check that a fresh checkout of the branch has all of this.

## Model policy (owner, 2026-10-16)

- **Daytime (Pacific):** sessions and their agents run on Opus 5.5 for routine implementation, renders, suite runs
  and integration.
- **Overnight:** Fable 5.1, on what it is best at: the hardest reasoning (vehicle physics, rendering architecture,
  the people builder's geometry), design decisions, and adversarial review of the day's agent output. Keep its
  session capacity for that; don't spend it on screenshots and suite runs.
- Workflow scripts take a `model` per agent; daytime passes set `'opus'`, overnight passes leave the default.

## Triage rule for new ideas (owner, 2026-10-16)

When the owner brings a new idea or feature, the session triages it before building, on any model:

- **Opus-class (build now, in this session):** UI screens and HUD, menus, content (stations, paints, cars'
  trim, signs, props), textures and materials tuning, docs, tests, integration, renders and screenshots, small
  physics or audio tuning with an existing model, anything reversible in an afternoon.
- **Fable-class (hand to a Fable 5.1 session):** a new simulation or vehicle-dynamics model, rendering
  architecture (new passes, LOD or streaming budgets, the single-file build), geometry and skinning systems
  (rigs, expressions, hair, the people builder's fields), data pipelines where correctness is hard to check
  (map import, provenance), security, privacy or business-rule design, and anything where a wrong design is
  expensive to undo. Also the adversarial review of a day's agent output.
- **Mixed:** build the routine part now on Opus agents and dispatch the hard core to a `fable` agent from this
  session (agents take a `model`); only recommend switching the whole session when the owner's own back-and-forth
  with the model is the hard part (a design conversation, a decision).

When an idea is Fable-class, the session must (1) say so in one line, (2) give the owner a ready-to-paste prompt
block headed "Fable prompt" that names the files, the rules that apply, the proof required (which renders, which
suite groups) and where to log it, and (3) append the same block under "Fable queue" in `PROJECT_OC_HANDOFF.md`
so the next overnight session finds it even if the owner doesn't switch right away. The reverse holds for a
Fable session handed routine work: queue it under "Opus queue".
