# Freeway clean edges: the survey (2026-12-07)

Brief: `owner-refs/briefs/freeway-clean-edges-2026-12-07.md`. The start build is `claude/pursuit-one` at `9903414e`.
Everything here was measured on a frozen copy of that build unless it says otherwise.

## How it was surveyed

Three scans over the whole network (20 carriageways, 1,247 ramp pieces, 9,144 road chunks, 1,129 terrain tiles that a
road touches), with no frames, then frames to look at what they flagged.

| Scan | Script | What it builds | What it flags |
|------|--------|----------------|---------------|
| Ground and scenery | `scripts/scan.mjs` | every terrain tile a road touches, near and far detail | ground over any road's pavement; a plant or building on any pavement; an edge with no barrier and the ground more than 0.6 m under it |
| Barriers' backs | `scripts/backs.mjs` | every road chunk and the near terrain tile under it | a barrier whose back foot is more than 5 cm over the built ground, off a bridge, with no other road's pavement within 1.2 m under it |
| Inventory | `scripts/probe.mjs` | nothing | every road that just stops, every carriageway's start and what feeds it |

Frames (`scripts/shoot.mjs`, a road by its id, chase, seat or a free camera placed from the road): every flagged class,
every carriageway's start and map-edge end, and a walk of the carriageways (`scripts/survey-jobs.py`: a chase frame
every 3 km, a seat frame every 9 km, an oblique at each carriageway that ends in another, a chase frame down every
30th ramp). The walk is coarser than the brief's "every few hundred metres": at this machine's load a frame took 15 to
60 s, so the scans carry the whole-network coverage and the frames are for looking.

## What it found, by class

| # | Class | Count on the start build | Where a driver sees it |
|---|-------|--------------------------|------------------------|
| 1 | **A barrier hanging in the air, the sky under it** (cut-off side) | 3,415 runs, 119.9 km of edges (1,615 runs and 58.6 km on the carriageways); 2,454 runs and 112.0 km with more than 0.3 m of air | From any lower road alongside: the other carriageway, a ramp climbing or dropping away, the road under a hillside one. The worst are 5 to 11 m of sky under the CA-57 South seen from the CA-57 North (`pair-57s-wall-*`) |
| 2 | **A road that just stops in a straight chop** (ends) | 307 dead ends: 8 carriageways at the map's edge (I-5 North and South, I-405 North, CA-91 East and West, CA-55 South, CA-57 North, CA-133 South) and 299 ramps at a street | From 30 m and more (the game turns the car round 30 m before a carriageway's end). A yellow block across the pavement and nothing behind it |
| 3 | **A road that starts from nothing** (ends) | 374 ramps that no road runs into (street on-ramps), and 10 of the 20 carriageways start in a field or wider than the road that feeds them (I-5 North and South, I-405 South, CA-91 East and West, CA-55 North, CA-57 North and South, CA-22 West, CA-133 North) | Behind the car at a spawn or after a turn-round; from the other carriageway, whose end is beside it |
| 4 | **An edge with no barrier and a drop** (cut-off side) | 365 spots, 1,078 m (91 on the carriageways, 242 m); 103 with more than 1 m of drop | Gores and merges, a metre or two long each. Ramp 1067 (60 m, 3 m drop) is the long one |
| 5 | **Ramps on walls of earth** (heights in the map data) | the CA-241's ramps 743, 188, 638 and 140: 40 to 85 m above or below the ground and the carriageway beside them | Driving the CA-241 near its ends |
| 6 | **Another road's parts over a ramp's lanes** (debris) | not counted again: 414 spots at the 2026-11-11 count (`PROJECT_OC_HANDOFF.md` F7), a levelling design job | Ramps at the interchanges |
| 7 | **A pit in the ground at a road's start** | every start in a field (the ground is pulled to 0.35 m under the pavement, then stops with it) | With class 3 |
| - | Ground through the pavement | 0 in 1,129 tiles, both levels of detail, ramps included | |
| - | A plant or building on the pavement | 0 in 1,129 tiles | |
| - | Parts of a road in a carriageway's lanes | 0 (the boot group's lanes check, start build) | |

Not surveyed: night, rain, the far tiles' seams as frames (the scan found no ground over a road on the 40 m grid; a
far tile's edge against a near tile's is not checked for cracks), traffic on the road.

## Ranked, worst first (how often a driver sees it)

1. Class 1, the hanging barriers. Fixed (see the README): 3,676 m left of 119,894 m.
2. Class 2, the dead ends. A wall added behind the block; small from the driver's seat.
3. Class 3, the starts. Closed by a wall across the width no road runs into.
4. Class 5, the CA-241's ramps. Not fixed: the heights are the map's and the road's line may not move.
5. Class 4, the open edges at gores. Not fixed.
6. Class 7, the pit at a start. Not fixed.
7. Class 6. Not touched (F7).
