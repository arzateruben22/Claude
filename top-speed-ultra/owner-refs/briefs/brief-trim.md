# TRIM: Retro Low by default, a jump-only Thrust, and a store of three (the owner, 2026-11-16 ~9:20 AM PT)

The owner, with a Settings screenshot: "Make the style retro low as the new default, also just make the thrust option to
only have the ability to jump over and also remove any additional store options other than the chad package, oc
hypercar, and color kit". Asked which item the "color kit" is, the owner chose the planned **Colour Studio** ($4.99,
9 body colours + 9 accent colours), which is not built yet.

Worktree /home/user/Claude/tsu-trim/top-speed-ultra, branch claude/trim, from f715bf6 (the v21 tip: thrust in the
cluster, the frame-time governor, the first-run graphics check, the perf overlay). Opus-class work: settings, UI, store
data. Read the game's CLAUDE.md (store rules), PROJECT_OC_MONETIZATION.md, src/game/settings.ts, the Thrust code (grep
"thrust", "hop", "Cold Thrust" in src/game and src/ui; the thrust lane's PROGRESS entry), src/store/catalog.json,
cosmetics.json, src/ui/Store.tsx.

## 1. Retro Low is the default

- A NEW player (no saved settings) starts on quality 'low' with style 'retro' (the screenshot's "Retro" style with Low
  quality). Today the defaults are `quality: guessQuality()` and `style: 'standard'` (settings.ts ~209/211).
- The first-run graphics check (the smooth lane's benchmark) must NOT replace this default. It may keep measuring and
  may keep its saved result for the governor and for a hint in Settings, but the preset a new player sees is Retro Low
  until they pick something themselves. The player's own choice always wins and is kept.
- EXISTING saved settings: bump the settings version and migrate: a player who never chose a quality themselves
  (`qualityChosen` false) moves to Low + Retro once; a player who chose stays as they are. Say in PROGRESS what a
  player who chose sees.
- Settings shows it plainly (e.g. "Retro · Low" selected); the Ultra/HD/High choices stay available. Adaptive quality's
  behaviour on Low stays honest (the overlay label must read correctly on Low).
- Update tests that assumed the old default (fix the test's setup, e.g. choose the preset explicitly, rather than
  weakening the check), and add a check: a fresh profile boots Retro Low; the graphics check does not change it; a
  saved player choice survives; the migration moves an unchosen profile once.

## 2. Thrust = the jump only

- The THRUST control does ONE thing: a tap hops the car over traffic (the current tall hop from the thrust lane: clears
  two cars at 200 mph). Remove the hold-to-boost / Cold Thrust speed boost and anything that only served it (the boost
  meter or charge copy, the boost sound/FX if separate); the cluster tile and keys read as a jump ("JUMP" / "Thrust
  jump", whichever matches the cluster's style; keep the seamless cluster integration from v20).
- Keep: the hop's cooldown/landing rules, Ground Lock behaviour as it is, the phone and keyboard bindings (same keys,
  tap = hop; holding does nothing more). No speed gained from the control anywhere (check Physics callers: only the
  ability code may change; do NOT edit src/game/vehicle/Physics.ts itself unless the boost lives only there, and then
  only remove the boost path).
- Update the abilities tests: the hop checks stay (height, clearing two cars at 200 mph, landing); replace boost checks
  with a check that holding the control gives no speed beyond the car's normal top speed.

## 3. The store shows three things

- Visible in the store, in this order: the **Chad & Chadaline pack** (it lives on branch claude/cast and is NOT in this
  tree yet: leave a clean slot/ordering rule so that when that branch merges its item shows first; do not add a fake
  item now), the **OC Hypercar Founder Edition** (as it is), and the **Colour Studio** as a "coming soon" card: $4.99,
  "9 body colours and 9 accent colours for every car", NOT purchasable (available false, no buy button, no pre-sale,
  no waitlist payment): the rule "nothing is sold, or pre-sold, before it exists in the game".
- Hide everything else from the store UI: Founder Pack, the Coast and Freeway Nights paint packs, the livery pack, the
  four wheel sets, the three driver styles, Fuel the Build, aero kits, Rossini GT Spider, Lot 57 outfits, OC Ultra Club.
  Prefer a catalog flag (e.g. `listed: false`) over deleting entries, so entitlements/locker code for anything already
  owned keeps working (test-mode purchases on the owner's devices) and nothing free disappears from the game: content
  that is free today stays free and reachable.
- Run `npm run store:sync` and `npm run store:check` (extend the check if it needs to know `listed`). Keep test mode.
- Update the store tests and add one: the store lists exactly the Hypercar and the Colour Studio (coming soon, no buy
  button) in this tree, and the pack slot rule puts a `pack` item first when present.
- Update PROJECT_OC_MONETIZATION.md briefly (what is listed and why).

## PROVE

npx tsc --noEmit (tsconfig.json and tsconfig.game.json); npm run build (exactly one data-build="owner-test" in
dist/artifact.html); npm test -- --only=boot,modes,abilities,store,phone,perf (split runs; one Playwright at a time).
Frames (look at each one you cite): a fresh profile's first drive at 390x844 (DPR 3) showing Retro Low; Settings on a
fresh profile; the cluster's jump tile on the phone and at 1280x720; a hop over two cars mid-air; the store at 390x844
and 1280x720. Log in PROJECT_OC_PROGRESS.md (dated entry at the top).

## OWNER UPDATE (2026-11-17): THE THIRD STORE ITEM IS THE FOUNDERS PACKAGE, NOT "COLOUR STUDIO"
The owner merged the Colour Studio into the Founder Pack: the store lists exactly three items: the Chad & Chadaline pack
(first, via the pack-first slot rule, when claude/cast merges), the Founders package, and the OC Hypercar Founder Edition.
The Colour Studio's 9+9 colours are dropped. In THIS lane: replace the "Colour Studio" coming-soon card with the
"Founders package" as COMING SOON (not purchasable; no buy button; nothing pre-sold): "The Founders Collection: five
finishes with matching brake calipers (Obsidian, Glacier, Afterglow, Evergreen, Solar Flare), the Founder '26 badge, the
Founders run-card frame and your name on the Founders roll." Keep the old Founder Pack's catalog entry hidden (listed
false) so anyone who already owns it keeps its items. Update the store test and PROJECT_OC_MONETIZATION.md.
