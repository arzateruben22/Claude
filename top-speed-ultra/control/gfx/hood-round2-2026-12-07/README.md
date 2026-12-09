# The OC Hypercar's hood from the seat, round 2 (2026-12-07 PT)

Status: done, three rounds (2026-12-07, ~8:30 AM PT). Brief: `owner-refs/briefs/hypercar-hood-round2-2026-12-07.md`
(the owner, ~6:05 AM PT: "Keep rendering the hood"). Branch `claude/hood-round2`, cut from `claude/pursuit-one` at
`5f04cb0e`.

## Round 1: the silhouette (the spine)

Sheet: `round1-silhouette-seat.jpg` (before = the start build `5f04cb0e`, after = round 1, the guide with its horizon
level with the game's).

- The spine (`car-shape.ts` `hyperHood.deck.crown`, `car-body.ts` `deckLift`): 5.5 cm high by the windscreen falling
  to 3 cm at z -1.62 and on with the deck (was 3 cm all along), its foot 14 cm each side of the centre line, at the
  vents' inner edges (was 12 cm). From the seat its near face, the deck's ramp, now stands as a bright ridge between
  the vents.
- Calls and triangles equal before and after in every seat frame.

## Round 2: the vents

Sheet: `round2-vents-seat.jpg` (before = the start build, after = rounds 1 and 2).

- Slim (`car-shape.ts` `bonnetVents.z` -1.34 -> -1.385): from the seat the vents' rear 8 cm lay on the deck's ramp,
  which faces the driver, and made about 60 % of their height on screen. Ending at the ramp's top they are slim slots
  with silver under them: 36 px tall on the 390 x 844 frame, now 25 (the guide's 18). From outside they are 0.495 m
  long, was 0.54.
- Dark (`car.ts` 'slat'): the mesh's walls darker (0x3a3f46 / 0x343940 -> 0x1e2125 / 0x16181b), its sky's light
  halved, and a recess term on the well's light (0.8 on Ultra; 0.45 on the Retro twin, whose style lifts any
  near-black base colour to a floor of its own, `render/style.ts`, so a darker colour alone left it a mid grey). Vent
  middles, luminance (median): Ultra 48-52 -> 30-35, Retro Low 85-88 -> 65; the guide's 25.

## Round 3: the paint

Sheet: `round3-paint-seat.jpg` (before = the start build, after = the final build, rounds 1 to 3).

- A hood term in the paint (`car-mats.ts` paint `o.hood` [z1, kBase, kSpec, coat]; without it the shader is as
  before). It acts only on the bonnet's upward faces ahead of the windscreen (from z -1.3 forward, faded over 25 cm,
  and only where the face looks up): the colour coat's base times kBase, its sky reflections times kSpec, and the
  clear coat's sky at a grazing angle at `coat` of full in place of the flop's. The result is a cooler silver whose
  shape reads from the light (the ridge and the humps bright, the flats between them darker), the guide's look, in
  place of a flat pale panel.
- `car-shape.ts` HYPER `paintFinish.hood` [-1.3, 0.7, 1.4, 0.7], set in `car.ts` on the factory Glacier Silver only.
  The store's paints get none of it (the render check proves it on Blu Notte).
- Retro Low (the toon twin): half of kBase's darkening and a one-step 1.22x sheen on the faces that look straight
  up, so the flat top keeps a toon highlight.
- Chosen by tuning live at the seat, nine variants on Ultra (h0-h8; h6 kept).
- Round 3b, the front edge (`o.hood`'s optional fifth value z0, -1.9): the outside pair showed the first round 3 build
  darkening the whole bonnet on the garage stage (its hood's luminance p50 170 -> 154, away from the owner's garage
  image's 183). From the seat the bonnet's crest, its edge against the road, lies at z -1.70 to -1.83, so nothing ahead
  of it is seen from there: the term now stops at z -1.9 (gone by -2.0). The seat's numbers are unchanged by it (band
  p50 168.3 -> 168.4); the garage's nose is back to the start's (p50 161 over the hood, see below).
- Tried and dropped: the darkening moved from the base colour to the sky's diffuse light only (live-tuned at 0 to 1.0
  on the seat and the garage together). It costs the garage more for the same change at the seat (garage p50 159 for
  a seat band p50 of 173, against 161 for 168), so it was reverted.

## Measurements against the guide

The seat, Ultra, wheel straight, day; 390 x 844 at DPR 2; the guide scaled to 390 x 844 with its horizon levelled
(it sits 33 px higher than the game's). The band = the bonnet between its edge against the road and the dash top
(`measure.py`); silver = band pixels over luminance 150; dark = under 60.

| | start | final | guide |
|---|---|---|---|
| Outline: band top, mean distance from the guide's, cols 40-389 | 9.6 px | 9.6 px | - |
| Outline: the same, centre cols 120-329 | 4.1 px | 4.3 px | - |
| Outline: largest distance (the left fender, col ~60) | 40.3 px | 40.3 px | - |
| Vents: rows (height) | 365-401 (36 px) | 365-389 (25 px) | 373-391 (18 px) |
| Vents: columns (widths) | 154-230 / 298-410 (76 / 112) | 155-229 / 298-402 (74 / 104) | 92-172 / 240-330 (80 / 90) |
| Vents: middles, luminance median | 48-52 | 30-35 | 25 |
| Band luminance p10 / p50 / p90 | 47 / 171 / 196 | 33 / 168 / 207 | 27 / 158 / 202 |
| Silver p50 / p90 / p97 | 189 / 199 / 207 | 196 / 209 / 213 | 170 / 211 / 230 |
| Dark share of the band | 0.267 | 0.216 | 0.215 |
| Silver colour (median RGB) | 180 191 196 | 185 198 207 | 160 171 189 |

Retro Low, the same frame: band p10/p50/p90 68/174/193 -> 52/173/193; silver p50/p90/p97 190/198/207 ->
179/196/207; dark share 0.056 -> 0.111; vent middles 85-88 -> 65; silver RGB 189 190 189 -> 181 178 181.

Draw calls and triangles per frame are equal before and after in every seat frame (Ultra straight 737 / 3,646,979,
left 933 / 3,734,667; Retro Low straight 314 / 551,589, left 367 / 574,751).

## The outside pairs

Sheet: `outside-chase-garage-before-after.jpg` (before = the start build, after = the final build).

- The chase camera (390 x 844 at DPR 2, I-405 N, 90 mph, day), Retro Low and Ultra: the car the same; calls and
  triangles equal (Ultra 813 / 3,774,317, Retro Low 352 / 584,546, both chase-only runs; a run that renders the seat
  first streams more of the world before its chase frame, 1,203-1,213 / 404 calls, so only like runs are compared).
- The garage stage (1440 x 900 desktop, Ultra, the owner's garage image's view): 36 calls, 150,942 triangles before and
  after. The vents darker and a little shorter (the garage image's are dark slats), the spine a touch fuller, the nose
  as it was. The deck behind the vents and the fender tops, the panels the seat sees, are a shade deeper silver: over
  the hood (luminance over 90) p10/p50/p90 117/170/208 -> 114/161/206, against the garage image's 147/183/205. 5,558
  pixels of the 385,000 differ by more than 12 levels, all on those panels.

## Geometry hashes

`control/gfx/sunday-cars/geo.sh` (meshes, triangles, a hash of every vertex and index), start -> final. Only the OC
Hypercar's exterior changes; its cockpit and every other car, outside and from the seat, are byte-identical.

```
oc-hyper car phone 33 74091 9e542221 -> 4212e371
oc-hyper car high 33 147330 67b4a0d9 -> 276ec0b5
unchanged:
rossini-gt car phone 26 58494 1d6f06c4         rossini-gt cockpit phone 47 30510 db454ee8
rossini-gt car high 26 120976 8d309311         rossini-gt cockpit high 47 45529 6bb200dd
rossini-brio car phone 26 56670 80b10306       rossini-brio cockpit phone 48 31886 421bd6cd
rossini-brio car high 26 116794 e41e1a64       rossini-brio cockpit high 48 45856 2568353f
rossini-corsa car phone 26 59935 c0f543af      rossini-corsa cockpit phone 49 31542 8325c3a2
rossini-corsa car high 26 122791 db08feb3      rossini-corsa cockpit high 49 46320 7bc45340
vela-e car phone 26 54220 d05bbf03             vela-e cockpit phone 39 26522 fbe73fa0
vela-e car high 26 115850 9ab8af4b             vela-e cockpit high 39 40089 5688c72d
rossini-scarlatta car phone 32 70192 252fe087  rossini-scarlatta cockpit phone 48 52000 2a515118
rossini-scarlatta car high 32 158428 f1e95422  rossini-scarlatta cockpit high 48 83106 92d3e51f
oc-hyper cockpit phone 56 54189 bc31dc04       oc-hyper cockpit high 56 73126 28ad4a80
```

## Sunset and night from the seat

Sheet: `spot-sunset-night-seat.jpg` (wheel straight, before | after). Nothing breaks: at sunset the spine and the
slim dark vents read against the glare (Ultra band p50 154 -> 167, Retro Low 116 -> 124, highlights unchanged); at night
the hood stays dark and the spine's crest catches the street lights on Ultra (band p90 83 -> 110). Calls and
triangles equal before and after (the Ultra sunset frame's counter reads the last post pass, 5 / 10, on both). No page
errors.

## Tests

Each on a frozen `npm run build` (`GAME_HTML=<frozen>/top-speed-ultra.html node tests/regression.mjs ...`).

| | start (`5f04cb0e`) | final |
|---|---|---|
| `--only=boot,render,scarlatta` | 61/61 | 60/61, then 5/5: 'recovers from a lost WebGL context' timed out (15 s) while three render jobs shared the 4 cores; rerun alone it passes in 10.5 s (38 s at the start) |
| `--only=phone "--check=hood from the seat\|sleeves\|forearms\|steering wheel centre"` | 6/6 | 6/6 |

The hood check reads the same both times: bonnet 3.6 % of the frame (floor 1.4 %), 81 rows, from 39.4 % down. The
extended render check (below) passes on the final build: hood -1.3,0.7,1.4,0.7 on the factory silver, none on Blu
Notte, the vent wells meshed and recessed.

## The test check that changed

`tests/regression.mjs`, render group: 'cars pass: the hypercar silver takes the flop and the cowl (a store paint does
not), its vents a mesh ...' is now '... takes the flop, the cowl and the hood (a store paint does not), its vents a dark
mesh ...'. It also wants the hood term on the factory Glacier Silver and not on a store paint (Blu Notte), and the vent
wells' recess term (read through the Retro twin's original material when the look has swapped it). No existing check
pinned a number this pass moved; nothing was loosened.

## What is left

- The camera, which this pass leaves alone: the guide is drawn from the car's centre line with its horizon 33 px
  higher; the game's driver sits 0.27 m left of centre. So the spine shows at column ~262 (the guide's 202), the vents
  sit right of the guide's, the right fender's hump is out of frame, and the left fender rises up to 40 px over the
  guide's hump. Matching those needs a seat or camera change, the owner's call.
- The silver from the seat is still lighter and less blue than the guide's (median 196 against 170) and the guide's
  brightest crests (p97 230) are not reached (213). Darker broad faces at the seat mean a deeper deck on the garage
  stage too (the same panels, the same paint): at this setting the garage's hood p50 is 161 (start 170, the garage
  image 183). If the owner prefers the garage untouched, `paintFinish.hood[1]` 0.85 halves that (garage about 166) at
  the cost of a paler seat (band p50 about 175), both estimated from the live tuning.
- The vents: 25 px tall against the guide's 18; the right one wider (104 px against 90), partly the off-centre seat.
- Retro Low's highlights: p97 207 against the guide's 230 (the toon look has no reflections to carry them).
