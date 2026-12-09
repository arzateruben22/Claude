# Brief: App Store preparation, part A (2026-12-07 ~4:15 PM PT)

The owner: "make a checklist on everything you can do our end right now in the meantime and work on that". The
checklist is `PROJECT_OC_APP_STORE.md`; this pass does its part A (A1 to A17). Branch `claude/app-store-prep`, cut
from `claude/pursuit-one`. No Mac and no Apple account here: everything must be checkable on Linux.

## Order (do them in this order; commit and push each)

1. **A2, the app build.** `npm run build:ios`: like `build:public` (not the owner test build, owner mode off) plus a
   build flag (`VITE_IOS_APP=true`, read in one place, e.g. `src/store/config.ts` or a small `src/platform.ts`).
   With it on: the TEST switches and any owner-only controls are hidden; no PWA install prompts or service worker;
   outside links open the system browser, not the app's own view. The web builds must not change at all: prove it
   (`dist/artifact.html` for the default build is byte-identical before and after, or explain every byte).
2. **A5, A6, A7: the store in the app build.**
   - One payment interface (buy, restore, list prices) in `src/store/payments.ts`: Stripe and the 4242 test form
     behind it on the web exactly as today; in the app build an `AppleIap` provider that is a stub with a clear
     contract (product ids in, entitlements out) for the Mac step to fill with StoreKit through a Capacitor plugin.
     In the app build nothing can open Stripe or show our own card fields.
   - "Restore Purchases" in the store, wired to the interface (in the app build it calls the stub and says so
     honestly in test mode).
   - Coming-soon items do not appear in the app build: the Chad Pack's store card, its section in the character
     picker and the Rovente's locked entry in the garage. One switch (`SHOW_COMING_SOON`), so the owner's later
     decision is one line.
   - The rules in `CLAUDE.md` hold: test mode, never sell power or credits, 13+ (the pack 18+), nothing pre-sold.
3. **A3, safe areas.** Emulate iPhone sizes with insets (Playwright can't draw a notch: add a test hook that sets
   `--sat/--sar/--sab/--sal` or wraps `env()` so a check can force 59/34 px upright and 59 px sides sideways) and
   prove no control or HUD text sits inside them: the menu, the HUD in a run, Pursuit, the garage, the store, the
   character picker, the map, pause. Fix what does. Add a `phone` check.
4. **A1, A4, A17: the shell.** `ios-app/` with Capacitor (`@capacitor/core`, `@capacitor/ios`, `@capacitor/cli` as
   dev dependencies of that folder, not of the game), `capacitor.config.ts` (app id `com.topspeedoc.ultra` as a
   placeholder marked TODO for the owner, app name "Top Speed OC: Ultra", the web dir pointing at a copy of the app
   build), a script that builds the game and copies it in. Try `npx cap add ios` on Linux; if it generates the Xcode
   project without CocoaPods, commit it; if it cannot, commit the config and document the one command for the Mac.
   The icon: a 1024 px master with no transparency and no rounded corners, made from the game's own logo assets
   (`src/ui/assets/`), plus a launch screen colour and mark. `ios-app/README.md`: exact steps on the Mac from clone
   to TestFlight, and the known unknowns.
5. **A9, credits and licences** in Settings: the map (OpenStreetMap contributors via Overture Maps, ODbL), elevation
   (as the menu's credit line already says), the two Pursuit tracks (made by the owner with ElevenLabs), fonts, and
   the open-source libraries from `package.json` with their licences. Keep it one scrolling panel.
6. **A16, the phone budget.** Measure in the test browser what the app build loads at start and in a Pursuit run
   (JS heap, decoded audio, GPU textures as far as `renderer.info` gives them, the file's size) and write
   `ios-app/PERF.md` with the numbers and a ranked list of cuts. Measure only; don't change the game's graphics.
7. **Paperwork** (`ios-app/store/` and `ios-app/pages/`), written from the code, not from guesses:
   - A8 `products.md`: every sku in `src/store/catalog.json` with a proposed product id, type, name, description,
     price; which are in version 1.
   - A10 `privacy.html` and `support.html`: plain, static, self-contained pages. State only what is true: read
     `src/store/account.ts`, `payments.ts`, the chat code and any `fetch` in `src/` to see what leaves the device.
     Mark contact details TODO for the owner.
   - A11 `privacy-label.md`, A12 `age-rating.md` (answer each of Apple's questions with the reason; the police
     chase, the bar venue, the 18+ pack), A13 `listing.md` (name up to 30 characters, subtitle up to 30, description,
     keywords up to 100 characters, review notes), A15 `name-check.md` (search the web for apps and trademarks named
     "Top Speed" in games; give sources; say plainly what could not be checked).
   - Honest claims only: no multiplayer, no live weather, test-mode store.
8. **A14, screenshots** from the app build at 1320 x 2868 and 1290 x 2796 (upright) and the same sideways, plus
   1242 x 2688: the menu, a daytime run from the seat, a night run, Pursuit, the garage, a venue on foot. No test
   or owner marks in frame.

## Rules

- Another two agents are working in graphics files (`claude/max-graphics-2`, `claude/freeway-clean-edges`). Stay
  out of `src/game/world`, `src/game/env`, `src/game/render`, `src/preview`. Keep edits in `src/ui`, `src/store`,
  build scripts, tests and `ios-app/`.
- The web game must behave exactly as before in the default and public builds.
- Tests on the start and final default builds: `--only=boot,phone,store,launch`; add checks for the app build's
  differences (run them against a frozen app build via `GAME_HTML`).
- Update each item's status in `PROJECT_OC_APP_STORE.md` as it lands. Log results in `PROJECT_OC_PROGRESS.md`;
  never invent a result. Commit and push every step. Don't merge, publish or edit `PROJECT_OC_HANDOFF.md`.
