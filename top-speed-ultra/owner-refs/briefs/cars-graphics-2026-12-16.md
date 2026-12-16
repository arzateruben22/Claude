# Brief: the cars' graphics, Retro and Ultra, paid models first (owner, 2026-12-16 ~11:35 PM PT, 12-15 night)

**Owner's words:** "On ur end keep making the graphics better for the cars on both retro and ultra specifically the
paid models but also the other ones as well too." (DECISIONS.md, same night.)

## Scope

- **Paid first:** the OC Hypercar (`oc-hyper`, Founder Edition) and the Rovente (`rossini-scarlatta`, Chad Pack).
  Then the Rossini GT (`rossini-gt`), Folata (`rossini-brio`), Tempesta (`rossini-corsa`), Vela E (`vela-e`).
- **Both looks:** Retro Low (a new player's default) and Ultra; HD spot-checked.
- **Cameras:** chase, hood, seat (wheel straight / left), and the garage stage; day and night.
- Looks only. No change to how any car drives (CLAUDE.md: never sell power), the store's items, prices or paints as
  sold, the car names, the freeway/world (`src/game/world/`, `src/game/env/`), the people or the venues.

## Method (owner-refs/briefs/graphics-passes-2026-12-01.md)

Audit first (ranked list of what looks wrong, per car, per look), then fix from the top, one thing at a time, each
with a before/after pair from the same camera and its cost (draw calls and triangles from the game's stats). Tools:
`control/gfx/cars-night-2026-12-07/scripts/shoot.mjs` (seat and chase, every car, day/night),
`control/gfx/sunday-hyper/frames.mjs` (seat, hood, chase, garage). Limits: `--only=boot,render,perf` lose no check;
the `scarlatta` group (the Rovente's hands clear of the cabin) stays passing; the phone checks
`'--check=garage|Founder Edition card|steering wheel|forearms|hood from the seat'` stay passing; the iPhone memory
ceiling (350 MB in the phone group) holds; no new draw calls on Retro Low without a reason in the notes.

## Where

Workflow run 2026-12-16: audit on the main checkout (frames to `control/gfx/cars-2026-12-16/audit/`), fixes on
`claude/cars-paid-2026-12-16` and `claude/cars-garage-2026-12-16` (each from `claude/pursuit-one`), notes and pairs in
`control/gfx/cars-2026-12-16/`. Merged into `claude/pursuit-one` and published only after review and QC.
