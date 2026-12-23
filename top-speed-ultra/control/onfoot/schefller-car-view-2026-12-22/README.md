# The Schefller, the stadium and the R from the car · 2026-12-22

Brief: `owner-refs/briefs/schefller-from-the-car-2026-12-22.md` (owner: "No you fix them"). Branch
`claude/schefller-car-view-2026-12-22`, from the locked v97 build (7ee0b51a). Not merged, no live link updated.

Every sheet is a 390 x 844 phone frame, v97 on the left of each pair, the new build on the right. Retro Low unless the
name says Ultra. Ultra graphics is sold separately.

## The four fixes

1. **The sign from the car.** [heading west](01-sign-heading-west.jpg) · [heading east](01-sign-heading-east.jpg) ·
   [from the seat, heading west](01-sign-from-the-seat-heading-west.jpg)
   - In front of the name the drive now plants no shade tree, banner, pylon or totem, and no palm on the line from
     either lane to the name. Tall palms stand on the approach at each side, their crowns above the roof. The lamp
     masts stay (`plan.ts` `SIGN_VIEW`, `SIGN_CLEAR`; `Blocks.ts`).
   - Measured at 35 mph (`tests/schefller-sign-read.mjs`, logs [after](01-sign-read-after.log), [v97](01-sign-read-before-v97.log)):
     seconds in a row with the name clear, as the player sees it.

     | | v97 | new |
     |---|---|---|
     | west, inner lane, chase | 0.6 | 6.7 |
     | west, kerb lane, chase | 0.6 | 6.1 |
     | east, inner lane, chase | 0.6 | 3.8 |
     | east, kerb lane, chase | 0.6 | 3.8 |
     | east, inner lane, seat | 0.6 | 3.8 |
     | east, kerb lane, seat | 0.6 | 3.8 |
     | west, inner lane, seat | 0 | **2.9** (3.8 clear of planting) |
     | west, kerb lane, seat | 0 | **1.6** (2.6 clear of planting) |

   - **Not met: from the seat heading west.** The HUD's score box (top right) lies over the name while it is large, and
     the windscreen's edge takes the rest. That is the HUD's place, not a tree; moving or fading the box while a
     landmark is behind it is the owner's call.
   - **A limit of a flat sign.** The name lies flat along the street, 17 to 27 m from the lanes, and an upright phone
     sees about 50 degrees across. From far the letters are tall but one or two pixels wide; by the time they are wide
     the near end has left the screen. The test's stricter measure (all twelve letters on screen, each 4 px wide or
     more) is 0 s on v97 and 0 s now. In play the name reads in the last two seconds, as the sheets show. A sign that
     stands out from the wall and faces the traffic (a blade sign at the corner) would read for longer; it is a change
     to the building's front, so it is offered, not built.
2. **The night.** [Orangewood heading east](02-orangewood-heading-east.jpg) · [heading west](02-orangewood-heading-west.jpg) ·
   [the corner](02-orangewood-corner.jpg) · [Ultra](06-ultra-orangewood-heading-east.jpg) · [on foot](05-on-foot-targets-night.jpg)
   - Balcony recesses glow in their own colours, more rooms are lit (46% of panes, 52% of balcony doors, in four lamp
     colours), shop and lobby glass is lit from inside, a line of light runs under each balcony slab and along the
     parapets, the orange piers are washed in their own orange.
   - All baked: four new plan kinds (`warm`, `line`, `flood`, `shop`) and one shader code (`SOFT`, `StreetMesh.ts`).
     No new real-time light, no shadow pass, no image file.
3. **The Dupont side.** [side a](03-dupont-side-a.jpg) · [side b](03-dupont-side-b.jpg) · [Ultra](06-ultra-dupont-side.jpg)
   - South Dupont Drive runs along the west face. It has two balcony stacks in colour (yellow, teal) over orange
     blocks with a raised parapet, seven slim orange piers with white blades, and wide windows in projecting frames
     (half as many, twice as wide).
   - The long east wing is as the owner's target 2 shows it (the review caught colour stacks added there; removed).
4. **The stadium and the R from the CA-57.** [interchange](04-ca57-interchange.jpg) · [north](04-ca57-north.jpg) · [bridge](04-ca57-bridge.jpg)
   - The sound wall within sight of the bowl is a low barrier (`Roads.ts` `bowlView`), the far bowl carries its lit
     concourse row, and its freeway side carries a lit board with our own R (`plan.ts` `freewayMark`).
   - **The R on the plaza cannot be seen from the CA-57 as an R.** It faces the lawn (south); the freeway passes about
     600 m to its east and sees it edge-on. Its place, size and look are untouched, so the bowl's own board is what a
     driver sees. The bowl is about 550 m from the lanes: it is a landmark now, but a small one (about 170 px wide).

## On foot (the owner's three targets)

[day](05-on-foot-targets-day.jpg) · [night](05-on-foot-targets-night.jpg). By day the near, far and lawn views match
v97; the view across Dupont is the same. The R on the lawn is identical day and night.

## Checks (final build, aa4f9831 + the clearance test's update)

- `npm run build`: exit 0. Artifact 16,074,285 bytes (v97 16,070,150; limit 16.78 MB). No new image files.
- `npx tsc --noEmit -p .`: exit 0.
- `schefller-budget`: all passed. Shell 3,678 on Low (max 4,000), 11,538 on HD (max 25,000); sign and ballpark 1,556 (max 1,600) and 3,682 (max 4,000).
- `schefller-drive`: all passed. `schefller-road-light`: passed (near widest 7 px, far 6 px, 0 bad rows). `anaheim-art`: passed.
- `schefller-clearance`: passed, after the test was updated for the far bowl's lit row. It failed first (3,586 !== 3,682
  corners) because the test replays the plan and did not know the new row. The far bowl is 1,742 triangles (1,658 at v97); the test now holds it under 1,800.
- `anaheim-budget`: PASS, peak 190.8 MB (limit 350). `anaheim-overlap-budget`: PASS, peak 226.7 MB.
- `transitions`: PASS. `regression --only=boot,venues`: 48/48.
- `phone-budget`, new against v97: menu GPU 91.5 / 91.5 MB, Pursuit GPU 93.5 / 93.5 MB (peak 102.5 both), heap 176.2 / 176.2 MB,
  draw calls 379 / 395 at the menu and 367 / 378 in Pursuit. No worse.
- `schefller-sign-read`: **exit 1**: six runs pass, two do not (the table above).

## Review

One fresh-eyes review (6/10), one repair round. Fixed: the east wing back to target 2, walk-page rooms dark glass at
noon, the piers' wash, wider light lines, the sign test (planting and HUD told apart, only stations reached counted,
the log that backs the numbers committed). Left as they are: night windows are flat panes of light; the bowl's R is
paler at night than by day; the tall palms on the approach are tall.

Pictures: `scripts/shots.mjs` (drive), `tests/schefller-views.mjs` (walk), `tests/schefller-sign-read.mjs keep=4` (the sign frames).

## The corner sign (added ~5:30 PM PT, owner's yes)

A tall blade at the Orangewood corner, SCHEFLLER down both faces. Sheets `07-corner-sign-heading-west-*` and
`-east-*` (200, 100, 50 m, before and after; day, sunset, night), `07-corner-sign-ultra-sold-separately.jpg`,
`07-corner-sign-close-crops.jpg`, the measurement `07-corner-sign-read.log`. The numbers, the checks and what does
not pass (the strict 3 s reading bar: one run of eight) are in `PROJECT_OC_PROGRESS.md`.

## The corner sign, second pass (~9:30 PM PT)

Taller (to 26.6 m), solid cream letters lit from inside, a clear kerb on the approach. Sheets `08-corner-sign-2-heading-west-*`
and `-east-*` (before and after; day, sunset, night), `08-corner-sign-2-ultra-sold-separately.jpg`,
`08-corner-sign-2-close-crops.jpg`, `08-ca57-before-after.jpg`, the measurement `08-corner-sign-2-read.log`. Numbers
and what does not pass: `PROJECT_OC_PROGRESS.md`.
