# Freeway clean edges (2026-12-07)

Owner: "Make sure there's do freeway debris or freeways that parts cut off on the side etc either and keep making
everything look as realistically possible". Brief: `owner-refs/briefs/freeway-clean-edges-2026-12-07.md`. Branch
`claude/freeway-clean-edges`, cut from `claude/pursuit-one` at `9903414e`. Not merged. Geometry and placement only:
no material, light, sky or `render/style.ts` change, no new render pass, no road's line or lanes moved.

The survey and its counts are in `AUDIT.md`. This file is what was changed, what it cost, what is left.

## What changed

All in `src/game/world/Roads.ts` (for the merge with `claude/max-graphics-2`: three places in `buildChunk`, two
constants lines at the foot of the file; nothing in `Environment.ts`, `Terrain.ts` or any material).

### 1. Barriers' backs go down to the ground, as retaining walls (`fillDepth`)

- **The fault.** A barrier's back hung 1.4 m under the road's edge everywhere. The ground is a 12 m grid (40 m far
  off): where it falls away from the edge (a lower carriageway or ramp alongside takes the ground between them, or a
  hillside), the back did not reach it. From the lower road the barrier hung in the sky with the sky under it, because
  a road's surface is not drawn from below. 119.9 km of edges, 58.6 km of them on the carriageways.
- **The fix, at the cause.** The barrier builder now takes each back down as far as the ground can be under it: the
  lowest the terrain may put any corner of the triangle there (the map's ground less its noise, or the height of any
  road within reach that pulls the ground to it), 40 m at most. It is a bound, not the ground itself, because `Roads`
  does not know which tile at which detail is under it; the ground hides what is not needed. It reads as a concrete
  retaining wall. Not on a bridge (the road more than 4.5 m over the map's ground: a deck and columns, as before), not
  where the back was already cut short or thinned over another road, and not where another road's pavement is under it
  within that depth. Looked at every 4th row (8 m).
- **Cost.** No triangles and no draw calls: the same strip, its last vertex lower. One `near()` search every 8 m of
  barrier while a chunk builds: the render group's chunk-build check read median 1.7 ms, p95 7.5 ms, 3.4 s for 1,307
  chunks on the start build and 2.1 ms, 10.4 ms, 4.4 s on the final one (one run each, on a loaded machine; the check's
  limit is three times the base's 2.0, 6.5 and 3.4 s). Chunks build one a frame while streaming, as before.
- **Measured** (`scripts/backs.mjs`, every chunk, the built terrain under each): 3,415 runs and 119,894 m hanging on the
  start build, 473 runs and 3,676 m on the final build (carriageways: 1,615 runs and 58,614 m, then 203 and 1,718 m).

### 2. Dead ends closed by a wall

- 307 roads just stop (8 carriageways at the map's edge, 299 ramps at a street). Each had a yellow crash block across
  the pavement and nothing behind it. Each now has a concrete wall across behind the block, 1.3 m high, its foot
  1.4 m in the ground (`userData.closure = 'end'`).
- From the driver's seat it is small: the game turns the car round 30 m before a carriageway's end and the wall stands
  only 0.2 m over the block. It shows from the side and from the other carriageway.

### 3. Starts closed by a wall

- A ramp no road runs into (374 street on-ramps) has the same wall across its start, between its barriers, unless
  another road is there.
- A carriageway has it across each part of its start that no road runs into, a lane or more wide. Ten have one: the
  I-5 North and South, I-405 South, CA-91 East and West, CA-55 North, CA-57 North and South, CA-22 West and CA-133
  North, which started as bare pavement in a field or wider than the one-lane ramp feeding them
  (`pairs-starts-retro.jpg`).
- No collision was added: the walls are drawn only (a car cannot reach an end, and nothing drives backwards past a
  start in play).
- **Cost.** One draw call and 12 triangles for each closed end or start in view; 26,198,380 to 26,206,720 triangles
  over all 9,144 chunks.
- A wall's foot goes 1.4 m into the ground, except where another road's pavement is under it within 9 m (`closeFoot`):
  ramp 895 starts 5.7 m over the I-5 North, and its wall's foot hung 4.3 m over those lanes until the boot group's
  lanes check caught it.

## Regression checks added (`tests/regression.mjs`, the `interchanges` group)

- "no barrier hangs over the ground: its back reaches down to it": every 12th chunk built with the terrain under it,
  at most 150 hanging feet (36 of 94,743 on the final build; thousands before).
- "every dead end is closed by a wall across it, and roads that start from nothing by one across their start".

## Frames

A phone's sizes, device pixel ratio 2, headless Chromium with SwiftShader, no traffic. Each frame's draw calls and
triangles are the game's own per-frame count and are printed under it.

- `pair-57s-wall-from-57n-{upright,sideways}.jpg`, `pair-57s-wall-from-57n-back-*.jpg`: the CA-57 South's edge seen from
  the CA-57 North's lanes, 9 m below it. Before left.
- `pair-5n-end-*.jpg`, `pair-ramp23-end-*.jpg`: a carriageway's end at the map's edge and a ramp's end, from 45 m.
- `pairs-starts-retro.jpg`: eight carriageways' starts, each before then after, from a camera 45 m behind the start.
- `audit-*.jpg`: the survey's contact sheets (all before).
- `backs-start.json`, `backs-final.json`, `scan-start.json`: the scans' counts and their worst runs.

Retro Low pairs are from the build at `60780681`, Ultra pairs and the starts from the build at `7528fafc`'s source
(the carriageways' start walls added). The final source (`10c3e747`) differs from that only in the foot of a wall
over another road, which is in none of these views.

## What is left, ranked

1. **The CA-241's ramps on walls of earth** (ramps 743, 188, 638, 140): the map's heights put them 40 to 85 m off the
   ground and the carriageway beside them. The retaining wall stops at 40 m. A levelling job, not a builder one.
2. **3,676 m of barrier still short of the ground** (473 runs; on the carriageways 203 runs, the longest 120 m): at crossings,
   where a road is under the back within a look's 8 m and the wall is held off it, and on a ramp that loops under itself.
3. **Open edges at gores and merges**: 365 spots, 1,078 m, 103 with more than a metre of drop; ramp 1067 for 60 m.
4. **The pit at a start**: the ground is 0.35 m under the pavement and stops with it, so a start in a field sits in a
   shallow hollow and the new wall's foot shows on the outside.
5. **An elevated start** (the CA-91 West's, on columns): the wall closes the deck's end but the deck still begins in
   mid-air.
6. **Other roads' parts over ramps' lanes** (`PROJECT_OC_HANDOFF.md` F7, 414 spots at the last count): not touched.
7. **Not surveyed**: night and rain, far-tile seams as frames, the ramps beyond one in thirty as frames.

## What may look worse

- **Tall blank concrete.** Where there were 5 to 11 m of sky under a barrier there is now 5 to 11 m of plain wall. Its
  texture is the barrier's, stretched down the face, so it is one tone with faint streaks, no courses or panels. A wall
  texture is a materials job (`claude/max-graphics-2`).
- **A wall's end is a straight vertical edge** where a barrier run stops at a bridge or a gap (seen by the CA-57
  North's end, top left of the frame in `audit-ends-and-starts-before.jpg`'s after counterpart).
- **Draw calls** up by 1 to 4 in a frame that has a closed end or start in view.

## Tests

Frozen builds, `--only=boot,interchanges,survival,render,perf`:

- Start (`9903414e`): 86 of 88. Failed: "blocky arms: the watch band and bangle stand clear of the sleeve or skin under
  them (the Closer, Chadaline)" and "recovers from a lost WebGL context" (a 15 s timeout).
- Final (`10c3e747`'s source): 88 of 90, the two new checks among the passes. Failed: the same two.
- Rerun on each build, `--only=render` with those two checks: the lost WebGL context passes on both; the blocky arms
  check fails on both with the same numbers (the Closer's left band, 216 against 132), so it is not this pass's.
- A build in between failed the boot group's "no road structure inside the travel lanes of the 20 carriageways" (ramp
  895's start wall 4.3 m over the I-5 North); fixed by `closeFoot` and passing on the final build.
