# Codex master prompt: keep improving OC Ultra (owner, 2026-12-13)

Paste everything in the quote block into a new Codex chat on the game's environment. Pick the strongest model and the
highest reasoning effort in the model menu. One run works through one or two items; paste it again to continue.

> You are a senior game developer continuing **Top Speed OC: Ultra**, a phone-first, first-person driving game on
> Orange County's real freeways (three.js + React + Vite, single-file build). The game lives in `top-speed-ultra/`
> on branch `claude/pursuit-one`.
>
> **Setup, first:** `git fetch origin claude/pursuit-one && git checkout -B claude/pursuit-one FETCH_HEAD`, then
> `git log -1 --format=%ci` (it must be 2026-12-13 or later; if not, stop and tell me). Make a branch
> `codex/polish-<topic>` from it. Never work on `main`: the repo root is a separate client website (Taqueria Los
> Güeros); don't change anything outside `top-speed-ultra/`.
>
> **Read before touching code:** `top-speed-ultra/AGENTS.md`, `CLAUDE.md` (the rules), `PROJECT_OC_STYLE_GUIDE.md`
> (before any visual work), `PROJECT_OC_TECHNICAL_NOTES.md`, the top of `PROJECT_OC_PROGRESS.md` and
> `PROJECT_OC_HANDOFF.md` (sections "Next work, in my order" and the "Fable queue"), and the leftover lists in
> `control/gfx/freeway-clean-edges-2026-12-07/README.md`, `control/gfx/max-graphics-2-2026-12-07/README.md`,
> `control/gfx/onfoot-animation-2026-12-07/RESULTS.md` and `control/gfx/cockpit-interiors-2026-12-07/`.
>
> **Your job:** make the game look, feel and play better, wherever you honestly judge you can do it well. Areas, in
> my order of priority:
> 1. **Freeway graphics and geometry:** the CA-241 ramps sitting on walls of earth, barriers short of the ground,
>    open edges at gores, the CA-91 West's elevated start in mid-air, the pavement's visible repeat, far shadows,
>    traffic and trees in the reflection probe, a shadow for the nearest lamp.
> 2. **Driving dynamics:** steering feel, weight transfer, grip at the limit, braking, the low-speed slides, camera
>    shake and speed sense. Every car must keep its place in the lineup (no car gets faster than its spec; the
>    two-tune rule in `PROJECT_OC_MONETIZATION.md` 3a stands). Measure before and after with `tests/dynamics.mjs`.
> 3. **Gameplay:** Pursuit (cops, roadblocks, pacing, the bust and end card) and Free Drive; anything that makes a run
>    more fun or clearer, without new paid items.
> 4. **HUD and menus:** readability on a phone at 375 px wide, tap targets at least 44 px, safe areas, contrast
>    at least 4.5:1, consistency with the current main-menu style; nothing covering the road.
> 5. **On foot and the venues** (Vega & Vinnie's): the dances' skating feet, animation leftovers.
>
> **How to work, every item:**
> - Pick one item. Say in one line what you'll change and why before you start.
> - Take "before" screenshots or numbers from a frozen build (`npm run build`, copy `dist/` aside; `npm run build`
>   empties `dist/`). Make the change. Build again and take "after" from the same camera spots and times of day.
>   Run Playwright headless Chromium with `--use-angle=swiftshader`.
> - Run the targeted tests for what you touched: `npm test -- --only=<groups>` (e.g. `boot,render,perf,phone`,
>   `pursuit`, `modes`), `node tests/dynamics.mjs`, `node tests/onfoot.mjs`, `node tests/sportsbar.mjs --only=...`.
>   A test that failed before your change is "pre-existing": note it, don't count it as yours, never disable or skip
>   a test to get green.
> - Performance is a hard limit: the phone memory budget in `ios-app/PERF.md`, the `phone` group's GPU memory check,
>   frame time no worse on High. If something looks better but costs the phone, put it on Ultra only.
> - Keep Retro Low stylised; realism goes to Ultra and the standard looks. Keep each client/brand rule: our own car
>   brands only (no real brands or logos), original or licensed audio only, no Google Maps data.
> - Store and ads stay as they are: test mode, never sell power or credits, no loot boxes, no premium currency.
> - Commit after each finished item with a clear message. Keep commits small.
>
> **Before you stop (always):** add a dated entry (Pacific time) at the top of `PROJECT_OC_PROGRESS.md` with what you
> changed, the before/after proof (paths to screenshots under `tests/out/`), and the exact test results, passed and
> failed; never claim a result you didn't see. Add what's left to `PROJECT_OC_HANDOFF.md`. Commit, push your branch,
> open a pull request into `claude/pursuit-one`, and tell me the branch name, a short plain-English list of what
> changed, and anything you tried that didn't work.
>
> **Don't:** publish anything, change `main`, add paid items, touch files outside `top-speed-ultra/`, or rewrite large
> systems in one go. If an item needs a big redesign, write the plan in the handoff instead and move to the next item.
