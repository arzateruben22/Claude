# The Schefller, phase 1 (outside): pictures and how they were made

Branch `claude/schefller-2026-12-21`. Plan: `owner-refs/briefs/schefller-interior-rooftop-2026-12-21.md`, section 12,
phase 1. Brief: `owner-refs/briefs/schefller-exterior-2026-12-21.md`. The full log entry is in
`PROJECT_OC_PROGRESS.md` (December 22, 2026).

## Read this first: which pictures come from the game's renderer

| Files | What drew them | Code |
|---|---|---|
| `walk-*.jpg`, `walk-sheet-*.jpg`, `walk-stats.json` | The walking page in headless Chromium (SwiftShader), the game's own renderer | A quick esbuild bundle of the source at commit `31f2b91ab` (not `vite build`). The sign letters were red tubes then; they are white tubes since `b090e2d16`, and the roof parapet gained its inner faces |
| `drive-geometry-*.jpg` | **Not the game's renderer.** A small painter's-algorithm drawing (`scripts/preview-drive.py`) of the drive's real street-tile triangles, exported in Node (`scripts/export-drive.mjs`) at commit `b090e2d16` | Shows shape, position, size and which faces are lit. Does not show the game's glazing, fog, bloom, sky or neon shader |
| `drive-first-sheet-390x844-retro.jpg` | The drive in headless Chromium (SwiftShader), the game's own renderer, 390x844 Retro: Orangewood both ways, toward the sign, toward the ballpark; day above, night below | A quick esbuild bundle of the source at commit `b090e2d16`. **Shows a fault since fixed:** at night the R and the sign box are peach |
| `drive-orangewoodW-*.jpg`, `drive-stadium-*.jpg`, `drive-sheet-390x844-retro.jpg` | The same renderer, after the fix (sign faces are neon in the drive; the R keeps the stadium's thinner haze) | A quick esbuild bundle of the final source of this phase |
| `drive-orangewood-*.jpg` | The same renderer | A quick esbuild bundle of `f1ffd7950` (before the haze line; the building's tile is not affected by it) |

The machine ran fifteen jobs on four cores with three browser slots; most of this job's browser runs waited two
hours and were stopped without getting a slot. That is why the drive has few screenshots: none on Ultra, none at
1280x720, none from the freeway (the geometry drawings stand in for those).

## Cameras (game coordinates, x east, y up, z south)

Walking page (`scripts/shots-onfoot.mjs`; the player stands 14 m behind the camera):

- `lawn`: the owner's spot on the Diamond Boulevard lawn, looking north-west at the building's corner.
- `corner`: from the street corner, the sign front and the long wing.
- `sign`: from the lawn toward the R sign and the ballpark.
- `lot`: from the car park. `door`: the lobby's glass front and shut doors.

Drive geometry drawings (`scripts/preview-drive.py <tiles.json> <out.png> <camera> <target> <size> <fov> [night]`):

- `approach`: on Orangewood, 90 m east of the building, hood height, looking west.
- `front`: on Orangewood opposite the sign box.
- `sign`: from Orangewood toward the R sign and the ballpark.
- `freeway`: from the freeway's height, 840 m north-east of the R sign.

## Scripts

- `scripts/mkpage.mjs <out.html>`, `scripts/mkgame.mjs <out.html>`: esbuild preview bundles of the walking page and
  the game (seconds, no slot). Not the build of record.
- `scripts/shots-onfoot.mjs <page> <outdir> <tag> [views=] [night=] [combos=]`: walking frames.
- `scripts/shots-drive.mjs <page> <outdir> <tag> [views=] [combos=] [start=]`: drive frames (Orangewood both ways,
  toward the sign, off-ramp views with `start=CA-57_North`). The 390x844 Retro pass ran; the Ultra pass ended with
  the page closed; the off-ramp views have never run.
- `scripts/export-faces.mjs`, `scripts/preview.py`: the shared plan's faces, drawn without a browser.
- `scripts/export-drive.mjs`, `scripts/preview-drive.py`: the drive's street tiles, drawn without a browser.

## Checks that need no browser

- `node tests/schefller-budget.mjs`: the shared plan (shell, sign, ballpark; triangle allowances, stair bay, doors).
- `node tests/schefller-drive.mjs`: the drive's tiles (the building on its block, the R 30 m tall, the ballpark,
  memory of the 25-tile window).
