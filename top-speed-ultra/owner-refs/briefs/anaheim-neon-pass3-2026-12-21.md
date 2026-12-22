# Brief: Anaheim neon pass 3, "street level" (owner, 2026-12-20 and 2026-12-21)

Save as `owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md`. This is design only: nothing was built, run or committed
except this file. Written 2026-12-21, about 7:40 AM PT, on local branch `claude/anaheim-neon3-2026-12-21` (from
`claude/pursuit-one` at e4e4fb813, which carries pass 2 and its repair). Numbers marked "today" come from pass 2's
logs in `control/gfx/anaheim-neon2/` (headless Chromium on SwiftShader). Every cost marked "est." is an estimate that
the builder must measure and log next to it.

**Owner's words.**

- 2026-12-20: "we need those neon buildings more HD and more GOATED ... every part of someone drivig should feel like
  wtf is this that im witnessing live in 4k and be amazed by the driving and perosnal experiece of crusing though
  anahiem"
- 2026-12-20: "make it as close as to the refrnede images, nothing less than i WONT ACCEPT"
- 2026-12-21, on a third pass (modelled shopfronts, street life, daytime look): "Yes closer to my reference"

**Mood reference only:** `owner-refs/images/reference-2026-12-16/reel-62-minute-game-{chase,wide}-cam-2026-12-16.jpg`.
What we take from it is listed below. We copy nothing from it: no dragon, none of its signs or lettering, none of its
layout, no blossom tree standing in for its tree.

## What the reference has that our frames lack (read side by side)

The pass 2 frames compared are `final-lincoln-night-ultra.jpg`, `final-side-night-ultra.jpg`,
`final-plaza-night-ultra.jpg`, `final-plaza-night-retro.jpg` and `final-lincoln-day-ultra.jpg`.

1. **Street walls are busy at eye level.** In the reference, every storefront has things standing off the wall:
   lightboxes on brackets, awnings, stacked vertical signs on three or four floors, pipes, units and window frames
   with depth. Ours are flat boxes. The signs and the analytic lines are painted on them, and the edges are clean
   from kerb to roof.
2. **People and stuff on the sidewalk.** The reference has people standing at the kerb (one with an umbrella), street
   lamps and planters. Ours has empty sidewalks: the only people are the crosswalk walkers at signals.
3. **The road mirrors the street.** In the reference, the shopfronts, signs and lamps run down the wet road as long,
   soft, vertical streaks, sharp where they meet their object. Ours mirrors only the signs and the tower slabs, at
   half resolution: hard-edged blocks in the road with nothing at their feet.
4. **Trees with real silhouettes.** The reference has a full blossom canopy and leafy street trees. Ours are
   twelve-face lumps and a palm crown of six blades.
5. **Haze, depth and a soft, lit sky.** Pass 2 already gets close here.

By day the reference has no frame, so the day target comes from the style guide's "real glass, metal, asphalt, palms"
(HD/ULTRA materials). Day must read as built things, not only as lights switched off.

## Facts this design rests on (read in the code on this branch)

- **One plane.** The district is one tilted plane (`District.stream`: `group.matrix` with `EAST` and `SOUTH`). A planar
  mirror is exact, and anything at "y" metres in district space is y metres off the street.
- **The player car cannot leave the paved width.** `Physics.ts` clamps `d` to `edgeL..edgeR`, and the walls come from
  `net.wallsNear`. So anything that stays more than 0.5 m outside every link's paved width
  (`graph.near(x,z).some(r => r.gap(x,z,true) < 0.5)`, the rule `Furniture.ts` and the pass 2 gate test already
  use) needs no collider. Anything above 5.5 m is clear of the tallest traffic.
- **Tile batches.** Each tile is one indexed mesh: about 26 bytes a vertex (position 12, colour 6, paving 4, lamp 1,
  normal 3) plus 4-byte indices. `b.near()` trim sits behind `farCount`, so far tiles drop it. The busiest window
  today is 5.05 MB against the 12 MB assert (`repair-anaheim-budget.log`).
- **Building faces are known at build time.** `Blocks.building` and `Footprints.footprint` already loop over each
  face with its centre (`cx, cz`), outward normal (`nx, nz`), half-span, height, floors, `main`/`corner`, `retail`,
  `tall`, `industrial` and a seed. A placement rule can hang off those loops and stay deterministic.
- **Trees today** are `palm()` and `shadeTree()` in `Blocks.ts`. They are drawn into the tile batch (about 45 and 40
  triangles), every 19 m along each side (`streetside`), on `verge`s and in `rampGarden`. `tests/anaheim-canopy.mjs`
  exercises them through `Batch`.
- **People today.** `Crosswalks.ts` is one `InstancedMesh` of unit boxes (160 slots, 8 boxes a person, posed on the
  CPU every frame). The blocky cast (`src/onfoot/blocky/`) builds skinned figures: one draw call each, 540 to 924
  triangles at LOD 2 (`control/blocky-cast/README.md`). That is too dear for a crowd, but its proportions
  (`figure.ts layout(L)`) and colours (`spec.ts LOOKS`) are reusable.
- **Cars.** `traffic/Traffic.ts` draws every traffic class as `InstancedMesh`es (body, glass, tail, head, wheels,
  blink, trim) with capacity 320. Local district cars go through the same meshes.
- **The mirror** (`Mirror.ts`) draws `MIRROR_LAYER` only: signs, towers, bridges and the city's light mesh. Its
  target is half-float with mips, at half the buffer size (desktop at most 1024 wide, phone at most 512: 295x639 at
  393x852 x3). The road reads it with seven jittered taps.
- **Three is 0.160.1.** `BatchedMesh` exists, but it cannot instance one geometry many times (that came later), so
  this design uses `InstancedMesh` with families of parametric pieces.
- **Phone memory today (model, 393x852, DPR 3):** Retro Low 119.5 MB (peak 130); Ultra in Anaheim 243.3; Ultra in the
  freeway overlap 307.4 peak. That overlap case binds: 42.6 MB under the 350 assert.
- **Frame cost today (1080p night, pass 2 after repair):**
  - Ultra: 316 to 322 calls, 700k to 732k triangles.
  - Retro: 173 to 177 calls, 261k to 284k triangles.
  - Phone Ultra: 303 to 314 calls, about 706k triangles.
  - Phone Retro: 161 to 172 calls, 244k to 268k triangles.

## The budget for this pass

| | Retro Low (desktop and phone) | Ultra, phone cap | Ultra, desktop |
| --- | --- | --- | --- |
| Draw calls over pass 2 final | at most +8 | at most +20 | at most +40 |
| Triangles over pass 2 final | at most +15 % | at most +20 % | at most +45 % (the mirror's tiles) |
| GPU memory (model) over pass 2 final | at most +3 MB, no new render target | at most +10 MB in Anaheim; **overlap peak at most 325 MB** (assert stays 350) | at most +30 MB |
| Tile window geometry | under 12 MB (target at most 5.5 MB) | same | same |
| `stream()` whole window, median | at most 1.25x pass 2 (43.4 ms, so 54 ms on the same machine) | same | same |

Retro's lower budget is the reason for its plans below. Retro gets the same pieces at shorter range with fewer
families, and never a render target.

## Shared machinery (used by sections 1, 2 and 5)

- **`src/game/anaheim/Kit.ts` (new): instance families.** Each family is one `InstancedMesh` with a preallocated
  instance buffer, `DynamicDrawUsage` and `frustumCulled = false`. A family is created once in the `District`
  constructor at its capacity, never resized, and its program is compiled in the warm-up.
- **Records come from the tile build.** `tile()` (`StreetMesh.ts`) gets a `b.kit` list of compact records. Each is
  eight floats, 32 bytes: x, y, z, yaw, three sizes, and one packed word (kind 6 bits, variant 4, palette 6, seed 16).
  The records are kept on `mesh.userData.kit` per family. This is JS memory, not GPU, and it streams, is built and
  is dropped with the tile, under the same `stream()` budget.
- **Visible-tile compaction.** `District.clipTiles` already decides which tile meshes are in the frustum. When that
  set (or the tile window) changes, `Kit.compact(visible)` copies only the visible tiles' records into each family's
  buffer with `TypedArray.set` (no allocation). It sets `count` and uploads one range (`updateRange`).
  - Upload size: at most about 0.25 MB a change (est.). Changes come on a tile hop or while cornering, a few a
    second at most.
  - The triangles counted (`renderer.info`) and drawn are then only the visible tiles' pieces.
  - Ring LOD rides on the same pass. A family or a kind can be limited to the inner 3x3 tiles (near ring) or allowed
    in the whole 5x5 (far ring).
- **One material pattern.** Each family uses `MeshLambertMaterial` (Ultra: `MeshStandardMaterial` only if the builder
  proves the cost) with `onBeforeCompile`, as `streetMaterial` does. That way Retro's `Stylizer`, its palette pass and
  its ink-from-depth treat them as they treat the tiles.
  - The kind's detail is drawn by the shader from the box's own local coordinates, with `fwidth` anti-aliasing, so
    there is no texture: louvres, fan grilles, corrugation, moulding lines, stripes, rivets, fabric folds.
  - Each family takes the district's clipping planes (`clipFrom`, as `Neon.follow`) for the approach preview's cut.
  - Each family takes `cityHaze` and the night, wet, dusk and motion uniforms from `cityLook()`.
- **Reduced motion and the governor.** Every animated term reads `look.motion`. With reduced motion, people stand
  still in a held pose, trees do not sway, steam and craft hold still, and flicker is off. The governor's first step
  (`extras`) drops the far ring of every family and the moving extras, as pass 2's extras do.
- **Venues.** No record is made inside `inVenue(...)` (Lot 57 and Diamond compound), the `CLAUDINA` (Vega & Vinnie's)
  tile's own lot, the ballpark bowl or its lots (`BallparkLots.ts`), or on any `isVenueRoad` street. A test checks
  every record against these.

## 1. Street-level kit (priority 1: the most change in a driver's-eye frame per MB and per call)

**Technique: three instanced families of parametric pieces, hung on the real building faces by a deterministic rule.**
Files: `Kit.ts` (new), `KitRules.ts` (new, the placement rule), hooks in `Blocks.building`, `Footprints.footprint`
and `Blocks.streetside`, `StreetMesh.ts` (`Batch.kit`), `District.ts` (families, compaction), `Neon.ts` (signs move
out onto housings).

### Families

| Family | Geometry | Kinds drawn by it (all one draw call) |
| --- | --- | --- |
| K1 `blocks` | a unit box, 12 triangles, 24 vertices, local coordinates passed to the shader; the edges are darkened analytically for a soft bevel | ledges, cornices (two or three stacked steps), sills, window and door surrounds (pilasters, heads, deep sills, recessed-door reveals with a dark back), lightbox housings, blade-sign housings and brackets, AC units, meter and switch boxes, roller doors and their housing, pipes and conduit (square section: it is a blocky world), roof condensers, water tanks, antenna masts, the sign scaffolds behind roof signs, lot fences, bollards |
| K2 `awnings` | a sloped fabric sheet with a scalloped or straight valance and two side cheeks: 20 triangles; slope, projection, drop and scallop count are per-instance parameters | shop awnings (striped, plain, scalloped), flat metal canopies, hotel marquees |
| K3 `cables` | a ribbon of eight segments, 16 triangles, sagged as a catenary in the vertex shader from span and sag | overhead power and phone cables across narrow streets, strings of bulbs (emissive dots spaced along the cable in the shader), hanging fabric banners (a hanging panel kind: four more triangles) |

**Emission.** Kinds that glow do it through a per-kind emissive term on the same draw: a lightbox face, the back
panel of a lit shop window recess, the lit edge of a marquee, bulbs on cables. Lettering stays in the sign mesh
(`Neon.ts`): a blade or box sign's quads are pushed out by the housing's depth onto its two faces, so the letters
sit on a modelled box on brackets that stands off the wall.

### The placement rule (`KitRules.ts`, called from each face loop)

Inputs: face centre, normal, half-span, height, floors, step, kind of building (shop, hotel, office, deck, flats,
house, industrial), `main`/`corner`, `retail`, `tall` and seed. Everything below is "by hash of seed and face".

- **Ground floor of a shop face (`main && retail`):**
  - a surround on every glazed bay: pilasters 0.30 m proud at each bay end, a head, and a 0.25 m sill with a 0.5 m
    stall riser;
  - the entry (`entry` in `Blocks.building`) becomes a recessed door: two reveal blocks 0.6 m deep, a soffit, and a
    dark back with a lit transom;
  - an awning (K2) over the glazing on two shops in three, projecting `min(1.6, setback - 0.5)` m, never lower than
    2.6 m. Otherwise a flat metal canopy.
- **Closed shops.** One shop in five at night has its roller door half or fully down: a housing block, and a
  corrugated door block standing 0.08 m proud.
- **Industrial faces** get one or two roller doors (they replace today's `b.near` door panels) and a strip-light
  block over each.
- **Signs.**
  - Every blade sign gets a housing 0.35 m deep and two bracket arms.
  - One shop in three adds a lightbox, 1.2 x 0.8 x 0.25 m, on a bracket at 3.4 to 4.2 m.
  - On tall faces, the stacked blade signs (pass 2) get a modelled spine, one housing per two floors.
- **Upper floors (any face within 25 m of a link):**
  - a ledge block at each floor line on `tall || main` faces, and a two- or three-step cornice at the roofline;
  - AC units under one bay in four on flats, hotels and offices under 8 floors, each with a drip pipe;
  - a downpipe at each end of the street face;
  - a conduit run at 3.0 m from the meter box to the corner on one face in two.
- **Roofs** (only the half of the roof nearest the street): one to three condensers, a water tank on one roof in six,
  an antenna or dish, and a lattice scaffold behind every roof sign (pass 2's roof signs are flat panels on stilts
  today).
- **Narrow streets.** These are links whose paved width is at most 12 m, with frontages on both sides within 28 m, off
  the four corridors.
  - A K3 cable every 14 to 20 m between the facing walls, at 6.5 to 9.5 m.
  - One cable in three carries bulbs, and one in five carries a fabric banner. A banner's text uses our own invented
    names and the pass 2 brand list, and passes the deny-list.
  - Corridors get no cables (they are too wide). They get banners on masts, as today.
- **Lots.** A lot that faces a street gets a low fence or wall line (K1) along its frontage and a lot lamp every
  25 m (a K1 mast and a head with emission). This answers pass 2's "one side of the side street is an empty dark lot".

**Clearances (checked by test).**

- Nothing below 5.5 m comes within 0.5 m of any link's paved width.
- Awnings and canopies stay over the sidewalk.
- Cables and banners cross the road only above 5.5 m.
- No piece intersects a tower podium's or a neighbour's footprint by more than 0.1 m.

### Cost

The tile window holds at most 25 tiles. "Visible" means after compaction.

| | Ultra (desktop and phone) | Retro |
| --- | --- | --- |
| Range | K1 near kinds (pipes, AC, meters, roof plant, fences) on the 3x3; K1 frames, ledges, cornices, housings and K2 on the 5x5; K3 on the 3x3 | everything on the 3x3 only; no pipes, conduit or roof plant |
| Capacity | K1 8,192, K2 1,024, K3 512 records | K1 3,072, K2 512, K3 256 |
| Visible instances (est.) | K1 2,500, K2 250, K3 80 | K1 1,100, K2 120, K3 40 |
| Triangles (est.) | 30k + 5k + 1.5k, about +37k | 13k + 2.4k + 0.7k, about +16k |
| Draw calls | +3 main, +3 in GTAO's normal pass, +2 in the shadow pass (K1, K2 cast shadows) | +3 |
| GPU memory | about 0.4 MB of instance buffers, geometry under 10 KB | about 0.13 MB |
| JS per tile build (est.) | +1 to 2 ms (pure arithmetic, no allocation in loops: reuse arrays as pass 2's wall-tag fix did) | same |

**Retro plan.** The same pieces at shorter range. Ink outlines from depth give every housing, awning and ledge a hard
edge for free, so this is where Retro gains most. The shader's detail is posterized to two steps.

**Streaming.** The records are built in `tile()` and dropped with the tile. Compaction runs on window and visibility
changes, never per frame otherwise. No GL allocation after the constructor: the families are preallocated.

**Proof.**

- `tests/anaheim-neon3.mjs` (node):
  - the records re-derive identically;
  - counts per tile are under the caps;
  - the clearance rules above hold;
  - no record is inside a venue;
  - every banner text passes the deny-list and the hate-number list.
- The six spots below, BEFORE against AFTER, plus a 4K crop of a shopfront at 6 m (Ultra) and the same at 1280x720
  on Retro.
- `tests/anaheim-street.mjs` (browser, new) checks the "street-level edge density" in the band from 0 to 6 m above the
  road on the side-street and Lincoln frames: Sobel energy in the wall region at least 1.6x BEFORE, by day and at
  night.

## 2. Street life (priority 2)

### 2a. Sidewalk people: K4 `crowd` (the biggest single "alive" cue)

**Technique: one instanced, vertex-animated blocky figure, made from the cast's own proportions.** File: `Crowd.ts`
(new), lanes from `KitRules.ts`.

- **Geometry.** A figure of 14 boxes (12 triangles each), each vertex tagged with its bone: head, hair or cap,
  torso, hips, two upper arms, two forearms with hands, two thighs, two shins with feet, and an umbrella canopy
  collapsed to nothing unless used. Add a two-triangle contact shadow. That is 170 triangles.
  - Proportions come from `blocky/figure.ts layout()` for each of the eight `LOOKS`, packed into a uniform table (8
    looks x 8 numbers).
  - Colours start from the looks' own palettes. A per-instance hash shifts the top's hue, the trousers and the
    shoes, so a street is never eight clones. No faces (see "still short").
  - Retro: the same figure without hands, cap or umbrella, 140 triangles.
- **Animation.** The vertex shader turns each bone about its pivot with analytic cycles: walk (stride from speed),
  idle (weight shift, a look around), talk (pairs face each other, gesturing arm, nodding head), phone (one forearm
  up), wait (at the kerb near crossings), and umbrella (in rain, half the people put the arm up and the canopy on).
- **Walking needs no JS per frame.** A walker's instance holds a sidewalk segment (start, direction, length), a
  speed and a phase. The shader places it at a ping-pong along the segment, with a two-second idle at each end that
  hides the turn. Standing kinds hold a place and a heading.
- **Lanes.** For each side of each link, `KitRules` makes walk segments 2.4 to 3.2 m outside the paved edge (between
  the palm and lamp line at `w + 1.8` and the pylon line at `w + 3.7`). Each segment is cut around:
  - palm beds, lamps, furniture points (`furniture.json`), driveway mouths (`drivewayAt`) and pylons;
  - the last 6 m before a junction. The crosswalk walkers (`Crosswalks.ts`) keep the crossings.
  - Each segment also keeps `gap >= 0.6` m from every paved width, so no collider is needed.
- **Density** (night is busier: Anaheim at night is the point):
  - corridors near the plaza, Lincoln's canyon and the ballpark: one person per 7 m of walk at night, one per 14 m by
    day;
  - other streets: one per 30 m;
  - rain halves the count, and half of those carry umbrellas.
  - Pairs and triples of talkers stand outside lit shops and under lightboxes.
- **Night light.** Each person takes the colour of the nearest sign within 12 m, baked into the record at placement.
  The shader adds it as a rim term with the night uniform, so people glow in the colour of the street they stand in.
- **Cost:**
  - capacity: Ultra 384, Retro 128 records (3x3 ring only);
  - visible (est.): 150 on Ultra (25k triangles), 60 on Retro (8.4k);
  - calls: +1 main (+1 GTAO, +1 shadow on Ultra);
  - memory: 384 x 48 bytes, about 18 KB.
- **Proof.**
  - Node: every segment clear of paved width and furniture, none in a venue.
  - Browser: two frames 0.5 s apart at the plaza. The people's pixels change with motion on, and are identical with
    reduced motion.
  - `anaheim-park` and `transitions` must still pass: people are scenery and never block the walk into a venue (the
    venue tiles get none).

### 2b. Moving light on the wet road (free)

- **Car lamp streaks.** The `LocalTraffic` cars within 120 m write head and tail streaks into a reserved dynamic
  range of the existing streak mesh (`Neon.ts`): 64 quads, re-uploaded each frame (64 x 4 vertices, about 4 KB).
  These are the moving reflections the reference's road is full of. Ultra, phone and Retro. +0 calls.
- **The player car** gets the same pair of streaks under its own lamps (Retro especially; on Ultra the tail pool
  from pass 2 stays).
- **Sign flicker.** In `Neon.ts`, one sign in 25 gets a dying tube (stutter, then out for a second), one letter in 40
  is dead, and lightboxes buzz faintly. Shader only. Off with reduced motion and on the governor's first step.

### 2c. Steam, sky traffic (free or nearly)

- **Steam.** `CityFx` builds vents for the whole district at construction, not just Lincoln and Katella. They go on
  manholes along every corridor and at most two per narrow street: at most 400 vents of three quads (2.4k
  triangles). The shader drops any vent farther than 160 m. +0 calls (`CityFx`'s one mesh).
- **Flying traffic.** In `CityFx`, three sky lanes of 40 small lit craft (two quads and a blinker each) move along
  fixed splines through the tower canyons at 80 to 160 m, animated in the shader. They are in the mirror for free
  (the mesh is on `MIRROR_LAYER`). About 480 triangles, +0 calls. Retro: one lane of 20.

### 2d. Parked cars (last in this group: least change per cost)

- **Where.** In surface lots and forecourts (`forecourts.json` aisles), on driveway aprons, and in the new lot
  frontages. Never on a link's paved width (the player car cannot reach them, so no collider and no change to
  routes) and never in a venue's lot. Kerbside parking is out of this pass: it would need colliders and changes to
  the routes.
- **Near ring (Ultra, at most 12 cars within 50 m).** A render-only list drawn by the existing `Traffic` class
  meshes. +0 calls, the real models, dark and unlit. The builder measures triangles per class; the cap holds the
  total under +25k.
- **Far ring and Retro.** K5 `parked`: a 60-triangle blocky shell per class (body, tapered cabin, four wheel blocks,
  a glass band, two tail-lamp faces dimly lit on one car in ten). 1 call. Up to 160 m on Ultra and 100 m on Retro.
- **Cost:** Ultra +1 call, at most +30k triangles; Retro +1 call, about +3k.

## 3. The mirror (priority 3)

**Technique: a sharper target, contact-hardening blur and more of the street in it on Ultra; an honest
emissive-columns road on Retro.** Files: `Mirror.ts`, `StreetMesh.ts` (`urbanMirror`), `District.ts`, `Game.ts`.

- **Resolution.**
  - Desktop Ultra: the full drawing buffer, capped at 1920 wide. At 4K that is still half: say so in the crops.
  - Phone Ultra: 0.75x, so 442x958 at 393x852 x3. That is about +3.4 MB over today's 295x639 (est. 6.2 MB with
    depth and mips).
  - Desktop memory is about +22 MB at 1080p (inside +30). The phone overlap stays about 311 MB (est.), against the
    325 target.
- **Contact-hardening blur.** The mirror target's alpha stores each reflected fragment's distance above the plane
  (half-float, free). The road's lookup then works as follows.
  - Blur radius = roughness x (height above the plane) / (view distance). A reflection is sharp where it meets its
    object (the base of a shopfront or a lamp) and smears with height, as a wet street does.
  - The seven jittered taps are replaced by four taps stretched along the screen's vertical (the direction wet
    reflections stretch), at the mip that radius asks for, then one bicubic tap (four bilinear) for the sharp level.
    That removes the blocks without more resolution on the phone.
  - Puddles stay mirror-sharp. Rain ripples keep perturbing the lookup.
- **More street in it.**
  - Desktop Ultra: the inner 3x3 tile meshes join `MIRROR_LAYER` through their `farCount` range (no trim). They are
    drawn with a mirror-pass define in `streetMaterial`: emissive codes, lit glazing, lamp faces and dimmed albedo
    only. Vertices below 0.2 m are folded away, so the ground does not mirror itself.
  - Desktop Ultra also mirrors K1's emissive kinds and K3's bulbs.
  - Est. +9 calls and +150k triangles, desktop only, inside the +45 % cap. It is dropped first by the governor.
  - Phone Ultra: no tile meshes. K1 and K3 join the mirror with an emissive-only define: every lit shop window back,
    lightbox, marquee and string of bulbs. +2 calls, est. +6k triangles.
- **The near road.** The contact term and the sharper target start the reflections at the kerb, not 15 m out (pass
  2's "the near road is a plain dark gradient").
- **Governor.** The mirror gets its own first rung, as pass 2's design asked: tiles out of the mirror first, then the
  mirror off.
- **Retro (no render target, ever).** The analytic skyline reflection and the dithered sign columns stay. Add:
  - K1's emissive kinds and the car lamps put their colours into the existing streak and pool quads (nearest first,
    cap 1024 kept);
  - a stepped, vertically stretched column under each lit shop window. That reflection is honest because it is light
    only.
- **Proof.**
  - The mirror crop on Lincoln at 4K: Laplacian variance at least 1.5x BEFORE.
  - The road-against-flipped-scene correlation (pass 2's `anaheim-spectacle` term) on Ultra at least 0.45 (today's
    floor is 0.35).
  - `anaheim-visibility` must still pass.
  - Phone overlap peak at most 325 MB.
  - Retro: no render target exists (the test reads the model's list).

## 4. Day and sunset (priority 4)

**Technique: the kit carries the day, with real shadows on Ultra, and the walls, glass and road get day materials.
Mostly zero calls.** Files: `Kit.ts`, `KitRules.ts`, `Cyber.ts`, `StreetMesh.ts`, `Skyline.ts`.

- **The kit by day.**
  - Awnings in saturated fabrics (stripes from the palette: coral, saffron, teal, ivory), never brand colours.
  - Painted ledges and cornices a step lighter than the wall, with a dark underside baked into the shader.
  - Pale galvanised pipes, units and boxes.
  - Lightbox faces by day are printed panels (dark lettering on a light face, from the same distance field). Neon is
    off-white tube with a coloured backing.
- **Shadows (Ultra).** K1 and K2 cast into the sun's shadow map, so awnings, ledges and housings throw real shadows
  down the walls and onto the sidewalk. The builder confirms the shadow camera covers the street faces around the
  car. Retro by day: ink edges and the posterized two-step shading do the same work.
- **Wall day palette** (`Cyber.ts`). The cyber skin's silver and obsidian stay the night identity. By day each
  building's base colour moves toward a day partner: sun-faded stucco, painted brick, terracotta, sage, ceramic
  white, with the silver kept for trims. The analytic seams, stains and rivets are drawn at day strength (stronger
  than at night).
- **Glass by day.** Tagged glazing reflects the sky gradient with a Fresnel term, with a per-pane tilt (a "real glass"
  wobble). The interior rooms (pass 2, within 95 m) show through at steep angles.
- **Road by day** (`StreetMesh.ts`).
  - The near asphalt today shows a blocky, nearest-sampled grain (`final-lincoln-day-ultra.jpg`, bottom third). It
    becomes filtered micro detail, faded with `fwidth`: aggregate, tar seams, oil stains in lanes, and manhole and
    utility covers at the steam points.
  - The road-end patches (pass 2 repair) match the strip's tone.
- **Sunset.**
  - The kit's west faces take the rim in the sun's colour (one shared uniform).
  - Windows flash orange by hash.
  - Neon at 60 %, lightboxes at 40 %, bulbs on.
  - Long real shadows on Ultra.
- **Cost:** +0 calls, except the +2 shadow-pass calls already counted in section 1. No memory.
- **Proof:**
  - the day and sunset spots below;
  - local contrast in the 0 to 6 m wall band at least 1.6x BEFORE by day;
  - day-frame chroma at least 1.3x BEFORE;
  - no clipped-white pixels over 1.5 % at sunset.

## 5. Trees (priority 5)

**Technique: two instanced tree kits with real silhouettes, two LODs, sway in the shader, out of the tile batch.**
Files: `Trees.ts` (new); `Blocks.ts` (`palm`, `shadeTree` and `verge` record positions into `b.trees` instead of
drawing; the hedge beds stay in the batch); `District.ts`.

- **Palm kit.** One geometry serves the Mexican fan palm (tall, 12 to 22 m, in the corridors' rhythm) and the queen
  palm (8 to 12 m, the resort) by per-instance parameters.
  - Trunk: six sides, six rings, with the S-curve and lean bent in the vertex shader (72 triangles). Leaf-scar rings
    are analytic.
  - A skirt of dead fronds (12 triangles).
  - 16 fronds, each a strip of six segments (12 triangles). Fan palm: short strips folded into pleated fans by the
    shader. Queen palm: long arching strips with a comb of leaflets cut by `discard`, using alpha-to-coverage where
    Ultra has MSAA.
  - Near LOD: 276 triangles. Far LOD (beyond the 3x3 ring): four-sided trunk and six fronds, 60 triangles.
  - Retro: the far LOD everywhere, plus a solid zigzag edge (no `discard`).
- **Broadleaf kit** (street trees; the jacarandas from pass 2 by palette).
  - Trunk with three limbs (36 triangles).
  - Seven displaced lobes, 20 triangles each, with noise in the vertex shader.
  - On Ultra, 16 leaf-cluster cards with procedural leaf cut-outs (`discard`, alpha-to-coverage).
  - Near LOD: about 210 triangles. Far LOD: three lobes and the trunk, 72. Retro: the far LOD.
  - The jacaranda's glow and the uplights become shader terms on the instance colour (pass 2's look kept).
- **Sway.** Bend by height squared x a slow noise of time and position. Off with reduced motion.
- **Draw calls:** Ultra 4 (palm near and far, broadleaf near and far), plus 2 in the shadow pass and 4 in GTAO's
  normal pass. Retro 2.
- **Triangles (est.):**
  - Ultra: about 120 near and 250 far visible trees, so 31k + 16k = 47k. The roughly 13k the batch drew for them
    today is removed, so the net is about +34k.
  - Retro: about 250 visible at about 70 triangles, so 17k against about 11k removed: net about +6k.
  - The tile window's bytes go down: the trees leave the batch.
- **Memory:** capacity 2,048 records x 32 bytes, near and far, about 0.13 MB.
- **Proof.**
  - `anaheim-canopy.mjs` is taught the new path: the same positions are emitted as before (a re-derived list equal
    to START's palm and tree calls).
  - A day crop of a palm at 10 m and at 60 m, BEFORE against AFTER.
  - The motion test with reduced motion (identical frames).

## Everything together (estimates the builder must replace with measurements)

| | Retro | Ultra, phone | Ultra, desktop 1080p |
| --- | --- | --- | --- |
| Draw calls added | kit 3, crowd 1, parked 1, trees 2: **+7** (limit 8) | kit 3+3 AO, crowd 1+1, parked 1, trees 4+4 AO, mirror +2, shadows +5 (if the phone cap renders shadows): **about +20 to +24**. If over, trees' near LOD loses its AO pass first (`noAO`) | phone's plus mirror tiles +9: **about +33** |
| Triangles added | 16k + 8k + 3k + 6k + 1k = about **+34k, +12 to 13 %** | 37k + 25k + 30k + 34k + 3k + 6k = about **+135k, +19 %** | plus the mirror's tiles, 150k: about **+285k, +40 %** |
| GPU memory added | about +0.3 MB of buffers | mirror +3.4, buffers +1: about **+4.5 MB**, overlap peak about 312 | mirror +22, buffers +1: about +23 MB |

If Retro or phone Ultra goes over a limit when measured, cut in this order:

1. parked shells' range;
2. broadleaf near LOD's cards;
3. crowd density off the corridors;
4. K1's roof plant;
5. K3 off on Retro.

Never cut the shopfront frames, awnings, signs' housings or the people on the corridors. They are what moves the
frame most.

## Streaming without a hitch, and no new waits

- Every record (kit, lanes, parked, trees) is made inside `tile()` from data already in hand. No new data file is
  needed (the rule is code), except a cached lanes table if the builder measures `tile()` over budget. In that case
  `tools/anaheim-kit/` bakes `src/data/anaheim/kit-lanes.json` (est. under 60 KB).
- Families and their programs are created in the `District` constructor and compiled in the warm-up. The builder
  finds the path pass 2 used for the mirror and the skyline (`Game.ts` warm-up, around line 962) and proves the
  program count before and after entry is unchanged.
- The instance buffers are preallocated. Compaction copies into them, and no GL buffer is created at entry or on a
  tile hop. The memory model's peak is unchanged by streaming.
- No loading screen, fade or pause. `tests/transitions.mjs` and `tests/anaheim-park.mjs` must pass (its script-time
  limit included; its raw display gap failure on the software renderer is known and not this work).
- `stream()` whole-window median at most 1.25x pass 2 on the same machine, measured as pass 2 measured it.

## The six fixed camera spots (BEFORE and AFTER)

Shot with pass 2's `control/gfx/anaheim-neon2/scripts/shoot.mjs` (copied to `control/gfx/anaheim-neon3/scripts/`).

- **Sizes:** 1280x720 at DPR 1, and the phone at 393x852, DPR 3.
- **Looks:** Ultra and Retro (Low).
- **Total:** 6 spots x 2 sizes x 2 looks = 24 frames BEFORE and 24 AFTER, with stats (calls, triangles, GPU model,
  mirror size, instance counts per family).
- **BEFORE** is shot on this branch's start (e4e4fb813) before any code changes.

| # | Name | Spot (district x, z, heading) | Time and weather | Camera | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | plaza-night-wet | `plaza` (-7910, -9560, 0) | night, rain | chase | the reference's mood: wet mirror, signs, people with umbrellas, steam |
| 2 | lincoln-night | `lincoln` (-7716, -12917, 1.85, back 10) | night, clear (wet streets) | chase | the tower canyon from the kerb: shopfront kit, stacked housings, crowd |
| 3 | side-night | `side` (-7418, -12851, 0.27) | night, clear | chase | narrow street: cables, bulbs, banners, the lot that was dark. The builder confirms its link is at most 12 m wide. If not, they move to the nearest that is and record it in `spots.json` |
| 4 | cruise-cockpit | `harbor` (-7891, -9390, π), live | night, clear, light traffic | cockpit (driver's eye), live | what a driver sees at speed: car streaks, people, signs passing |
| 5 | lincoln-day | `lincoln` | day, clear | chase | the plain-box day problem, palms |
| 6 | plaza-sunset | `plaza` | dusk (`sunset`) | chase | rim light, long shadows, neon at 60 % |

Contact sheets: `compare/pass3-desktop.jpg` and `compare/pass3-phone.jpg`. Each puts BEFORE over AFTER, Ultra and
Retro side by side.

Also shoot:

- 4K crops (shopfront at 6 m, mirror on Lincoln, a palm at 10 m);
- a five-frame motion burst at spot 1, with and without reduced motion;
- one freeway frame outside Anaheim, pixel-identical to BEFORE;
- one frame each at Vega & Vinnie's, Diamond Boulevard / Lot 57 and the ballpark, unchanged except for the street
  around them.

## Tests

- **New `tests/anaheim-neon3.mjs` (node):** see sections 1, 2 and 5. It checks determinism, caps, clearances, venues,
  the deny-list, lanes clear of paved width and furniture, parked cars outside every paved width and venue lot, and
  tree positions equal to START's.
- **New `tests/anaheim-street.mjs` (browser, the six spots, Ultra and Retro):**
  - the call, triangle and memory limits from the budget table;
  - instance counts per family greater than zero where expected;
  - no shader or page error;
  - wall-band edge density at least 1.6x BEFORE (night and day);
  - day chroma at least 1.3x BEFORE;
  - mirror sharpness at least 1.5x and correlation at least 0.45 on Ultra;
  - Retro has no render target;
  - reduced motion: identical frames;
  - the freeway frame identical.
- **Must pass, unchanged in strength:** `phone-budget`, `anaheim-budget` (day and `--night`),
  `anaheim-overlap-budget`, `transitions`, `anaheim-park` (both venues; script-time limit), `anaheim-visibility`,
  `anaheim-neon`, `anaheim-neon2`, `anaheim-art`, `anaheim-depth`, `anaheim-evening`, `anaheim-lamplight`,
  `anaheim-canopy` (taught the new path, not weakened), `anaheim-resort`, `anaheim-footprints`, `anaheim-probe`,
  `anaheim-spectacle`, `regression --only=render` and `--only=phone`.
- **Known failures, not this work:** regression render "blocky arms ... no metal mesh"; `progress.mjs` 105/106;
  `anaheim-park`'s raw display gap on the software renderer.

## Build order (each slice ends with its budget tests and the six spots on Ultra and Retro)

| Slice | Content | Class (house triage) |
| --- | --- | --- |
| 0 | BEFORE frames and stats at the six spots, both sizes and looks; copy the shoot scripts | Opus |
| 1 | `Kit.ts`, compaction, K1 and K2, the shopfront and sign rules; Retro plan; clearances test | Opus build, compaction core Fable |
| 2 | Crowd (vertex-animated figure, lanes); car streaks; flicker; steam everywhere; sky craft | crowd animation Fable (geometry and rigs), rest Opus |
| 3 | Mirror: resolution, contact hardening, vertical taps, tiles and kit in it, own governor rung, Retro columns | Fable (rendering architecture) |
| 4 | Day and sunset: kit day materials, shadows, wall day palette, glass, road micro detail | Opus |
| 5 | Trees out of the batch, palm and broadleaf kits; K3 cables; lot frontage; parked cars | Opus, LOD core Fable |
| 6 | AFTER frames, sheets, 4K crops, the full test list, README, `PROJECT_OC_PROGRESS.md`, `PROJECT_OC_HANDOFF.md`; one review and one repair round | mixed |

Show the owner slice 1's frames (spots 2, 3 and 5) before going on. The kit is the bet of this pass.

**Do not:**

- add real lights, per-piece draw calls, per-building materials or new textures over 1 MB;
- put anything the car can reach on the ground;
- touch the venues' buildings or grounds, car materials, freeway materials or the bloom threshold;
- lengthen the district fog;
- use a real brand, logo or team, the word Roblox, or Lumevina;
- copy anything from the reel;
- drop the map attribution.

## What will still fall short of the reference after this pass (plainly)

- **It is a box kit, not modelled architecture.** Awnings, housings, ledges and frames add depth at the street, but
  nothing is sculpted: no rounded mouldings, tiled roofs with real profiles, or balconies with railings. The
  reference's buildings are denser and more intricate at every height above the third floor.
- **No real light.** Neon still lights nothing but itself: no light falls onto the car, the people or the walls
  except the baked tints, pools and the rim term. The reference's coloured spill on every surface is faked, not lit.
- **The phone and Retro mirrors are not true mirrors of the street.** Phone Ultra reflects the lit things only (no
  wall or tree shapes). Retro reflects analytic columns. Only desktop Ultra mirrors the shopfronts, and at 4K that
  mirror is still half resolution.
- **People are faceless blocky figures** on fixed paths with canned cycles. They do not react to the car, cross
  mid-block or enter shops. Up close (under 5 m) they read as toys, which matches the cast's art direction but not a
  photoreal crowd.
- **Trees are still low-poly.** The leaf cut-outs help on Ultra only. Retro's palms are solid zigzag fans.
- **Parked cars are off the kerbs** (lots and forecourts only), so curbside streets stay clear where the reference
  has cars.
- **No volumetric fog or god rays, no depth of field, no film-grade grade.** The reference's soft, photographic depth
  comes partly from post effects we do not add.
- **By day there is no reference frame.** The day target is our style guide's, and the day look will read as a clean
  stylized city, not photoreal.
- **No real phone and no real GPU were used.** Every cost is from the memory model and SwiftShader. The owner's
  iPhone on Ultra remains the final gate; the crash breaker in `render/budget.ts` stays.

## Files read for this design

- `/home/user/Claude/.claude/worktrees/neon3/top-speed-ultra/owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md`
- `/home/user/Claude/.claude/worktrees/neon3/top-speed-ultra/control/gfx/anaheim-neon2/README.md`, `logs/repair-anaheim-budget.log`, `logs/repair-overlap-budget.log`, `scripts/shoot.mjs`, `scripts/spots.json`
- Frames: `final/final-{lincoln-night,side-night,plaza-night,lincoln-day}-ultra.jpg`, `final/final-plaza-night-retro.jpg`
- Both reference images under `owner-refs/images/reference-2026-12-16/`
- `PROJECT_OC_STYLE_GUIDE.md` (art directions and rules)
- `src/game/anaheim/{District,Mirror,Crosswalks,Shopfronts,Furniture,StreetMesh,Blocks,Footprints}.ts` (the parts
  cited), `Forecourts.ts` (head), `LocalTraffic.ts` (head)
- `src/game/traffic/{Traffic,carModels}.ts` (instanced classes), `src/game/vehicle/Physics.ts` (edge clamp, walls)
- `src/onfoot/blocky/{index,person,figure}.ts` (heads), `control/blocky-cast/README.md` (figure costs)
- `tests/anaheim-budget.mjs`, `tests/anaheim-overlap-budget.mjs`, `tests/anaheim-canopy.mjs` (asserts and heads)
- Data counts: `src/data/anaheim/drive.json` (8,091 buildings; the busiest 3x3 tile block holds 303, 5x5 646),
  `footprints.json` (566), `furniture.json` (402 points)

Not read in full, so the builder confirms before relying on this brief there:

- `CityFx.ts`, `Neon.ts` (streak mesh layout and the reserved-range idea), `Skyline.ts`;
- the Retro `Stylizer`'s handling of hooked materials on `InstancedMesh`;
- whether the phone Ultra cap renders shadows;
- the GTAO normal pass's exclusion list;
- the sidewalk band's exact offsets in `Blocks.streetside`/`verge` (read in part: palms at `w + 1.8`, pylons at
  `w + 3.7`).
