# Brief: the graphics passes (owner, 2026-12-01)

**The owner's words, in order:** "And also rendering freeway graphics now too and overall graphics for the game";
"okay just keep rednedering grahpic for everything"; "and keep rendering the npcs as well too"; "keep rednerign every
car as well too"; for the model, "Run on opus now too"; and (~3:00 PM PT) "Keep rendering freeway graphics
and Vega vinnies and the npcs". See `owner-refs/DECISIONS.md`.

## The passes

1. **The freeway and the game overall** (branch `claude/freeway-gfx`): started by the session's own background pass;
   its notes are in `control/gfx/freeway-pass1/README.md` on that branch. Not merged until its before-and-after pairs
   have been reviewed in the main chat.
2. **Vega & Vinnie's and the people** (this brief's first job): the bar itself inside and out (the room, the bar
   counter, the TVs, the patio, the lot and the front with its sign, by day and at night), and the people in it: the
   guests and staff at Vega & Vinnie's and Lot 57, and the playable cast on foot (`src/onfoot/`, the people builder,
   `cast.ts`). The bar's plan is `PROJECT_OC_SPORTS_BAR.md`; the owner's 13 photos of the real place are under
   `owner-refs/images/` (the bar's look takes from them; the real business is not copied, its name is our own). Known from the phone tour (`PROJECT_OC_PROGRESS.md`,
   "the phone tour and what looks wrong"): your own character's ragged hem and hands, the guests' thin legs, the
   people builder's artefacts at Low, Low's chairs as boxes (by design).
3. **Every car** (second job): the five garage cars and the Chad package's car (the Rovente; `rossini-scarlatta` in
   the code) from the chase, hood and seat cameras and on the garage's stage. Known: the candy crimson reads pink from
   the chase camera by day on the standard Low look; on foot at the venues that car draws as a Rossini GT.

## Method (each pass)

- **Audit first.** Frames on a phone (390 x 844, a new player's defaults, which is Retro Low) by day and on a packed
  Saturday night, then HD. Write a ranked list of what looks wrong before changing anything.
- **Fix from the top of the list**, one thing at a time, with a before-and-after pair for each and what it costs
  (triangles and draw calls from `renderer.info`, the frame's CPU time where the game reports it).
- **Limits.** The bar's Low frame stays within 150 draw calls and 250k triangles: `node tests/sportsbar-s4.mjs
  --only=budgets --presets=low,hd --page=<bar build>` must stay 16 of 16 (the bar page builds with `npx vite build
  --config src/onfoot/vite.sportsbar.config.ts`). The driving game's `--only=boot,render,perf` must not lose a check.
  The Rovente's hands check in the `scarlatta` group must stay passing (no skin inside the rim).
- **Rules.** `top-speed-ultra/CLAUDE.md`: our own brands and characters only, honest claims, never invent a result,
  times in Pacific. Do not rename cars (a separate job, `briefs/car-names-2026-12-01.md`; the names are now Rossini GT, Folata, Tempesta,
  Vela E, OC Hypercar, Rovente). Do not publish anything.
- **Where.** Branch `claude/gfx-bar-people` for the bar and the people, `claude/gfx-cars` for the cars, each cut from
  `claude/pursuit-one`. Notes and the pairs worth showing the owner under `control/gfx/bar-people-pass1/` and
  `control/gfx/cars-pass1/`. A log entry at the end of
  `PROJECT_OC_PROGRESS.md` for each pass.
- **Report.** What changed (file, what, why), the pair's file names, the costs measured, the test counts verbatim,
  what was tried and dropped, what is left on the list.
