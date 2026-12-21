# Brief: Anaheim neon pass 2, "live in 4k" (owner, 2026-12-20)

Save as `owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md`. Nothing was built, run or committed in this step: this is design only. The numbers marked "today" are from v80's logs in `control/gfx/anaheim-cyberpunk/`. Every cost marked "est." is an estimate the builder must measure.

**Owner's words (2026-12-20):** "we need those neon buildings more HD and more GOATED, wtf was that bullshit you gave us, every part of someone drivig should feel like wtf is this that im witnessing live in 4k and be amazed by the driving and perosnal experiece of crusing though anahiem"

Mood reference only: `owner-refs/images/reference-2026-12-16/reel-62-minute-game-{chase,wide}-cam-2026-12-16.jpg`. We take the qualities (dense, tall, hazy, mirrored road, something alive overhead). We copy nothing: no dragon, none of its signs, none of its layout.

## Why v80 failed (from its own final frames)

- The sky is black with no skyline. The district fog ends at 320 m (`Game.ts` draw(), `fog.far` capped to 320), so nothing exists beyond a few low boxes.
- Walls are flat vertex colour. `streetMaterial` is a Lambert with no texture at all.
- There are about four small signs per view, on a 1024 atlas with 256 x 64 cells that blur close up.
- The road shows a few vertical smears, not the city.
- Nothing moves and nothing is overhead. By day it is plain boxes.

## Facts the design rests on (read in the code)

- **One plane.** The whole district sits on one tilted plane (`District.stream`, `group.matrix` with EAST and SOUTH). A planar mirror is therefore exact for every street.
- **Paving codes are used up.** Codes 1-7 fill the range below 0.95 in `street.x`; code 8 would collide with the road branch. New surface kinds need a new attribute.
- **Tile geometry has room.** The busiest tile window is 4.95 MB against the 12 MB assert in `tests/anaheim-budget.mjs`.
- **Phone GPU memory (model, 393 x 852, DPR 3), against the 350 MB assert:**

| | Today |
| --- | ---: |
| Retro Low, Anaheim | 121 MB total, 130 peak |
| Ultra (phone cap), Anaheim | 244 MB |
| Ultra (phone cap), freeway overlap | 308 MB |

  The overlap case is the binding one: about 40 MB of headroom.
- **Frame cost today (1280 x 720 desktop):** Ultra about 311 calls and 656k triangles; Retro Low about 169 calls and 240k triangles.
- **Post chains.** Ultra: MSAA target, GTAO, bloom (0.3 strength, 0.45 radius, 0.85 threshold), output pass with grade (`render/ultraPost.ts`). Retro: one pass with palette and ink from depth (`render/style.ts` RetroPass), no bloom.
- **Car reflections.** Ultra has a local reflection probe (`render/probe.ts`) that already draws the district. Retro has none.
- **Sign rebuild.** `NeonSigns.update` rebuilds every sign buffer whenever the tile set changes; streaks are capped at 1024.

## 1. Skyline and depth

**Technique: two layers, both haze-aware and outside the scene fog.** New file `src/game/anaheim/Skyline.ts`.

- **Megatowers (near and mid, real geometry).** About 150 towers, 60 to 220 m tall, in one `InstancedMesh`.
  - One "tower kit" geometry of about 220 triangles: three stacked segments, a crown, two fins. Per-instance parameters (plan, height, setbacks, taper, palette, seed) deform it in the vertex shader.
  - The facade is drawn in the fragment shader: a window grid with a per-window lit hash, floor bands, vertical light strips, crown glow, red beacons. It is anti-aliased with `fwidth` and fades to its average at distance, so it never shimmers.
  - **Placement rule:** every tower stands on the roof of an existing real building. It is inset inside that footprint and starts at the roofline. The real building is the podium and already has the collider, so driving, collisions and routes do not change. Nothing new touches the ground.
  - Positions come from a committed data file, `src/data/anaheim/towers.json` (about 4 KB). A node tool, `tools/anaheim-towers/`, generates it from the extract: the largest non-venue footprint of at least 400 m2 per cell, with a density map that is high on Lincoln, Harbor, Katella and State College.
  - No tower on Vega & Vinnie's, the cantina, the Lot 57 and Diamond compound or the ballpark bowl.
  - **Sky bridges:** a second instanced mesh of at most 24 boxes between tower pairs, at least 30 m above any road.
  - **Streaming:** none. The towers are resident from the District constructor (one small instance buffer; build under 2 ms est.).
  - **LOD:** Retro uses a 60-triangle kit and only towers within 900 m (its far plane is 1,035 m). Ultra uses all of them.
  - Mark the mesh `userData.noAO` and add it to the GTAO exclusion list in `Game.ts`. It is not frustum-culled, so it would otherwise be drawn again in the AO normal pass.
- **Far megacity ring.** One camera-following cylinder strip, drawn as a sky layer just inside `Environment.mountains`.
  - It is fully procedural in the fragment shader: three depth layers of silhouettes, coarse window sparkle, beacons, distant sky-traffic dots.
  - Each layer's angular coordinate is offset by camera position divided by its virtual distance (1.5, 2.5 and 4 km), so the layers slide against each other as you drive.
  - One draw call, about 200 triangles, no texture.
- Both layers fade with the `local` factor that already closes the fog in `Game.draw`. Freeway frames outside Anaheim stay pixel-identical.
- Both layers take the approach preview's clipping planes, using the `Neon.follow` pattern.
- **Cost:** Ultra +3 calls and +36k triangles (est.). Retro +3 calls and +6k triangles. Buffers under 0.1 MB. No texture.

Why not billboard impostors or a painted skybox: the owner asked for 4k sharpness, and a procedural facade is resolution-independent and costs no memory.

## 2. HD facades and signs

**Walls: two scales.** Files: `StreetMesh.ts`, `Blocks.ts`, `Footprints.ts`, `Cyber.ts`, `Shopfronts.ts`, `Resort.ts`, `textures.ts`.

- **New vertex attribute `facade`** (Int16 x 2) on wall vertices: metres along the face x 16, and a building seed with a 4-bit kind. This replaces the exhausted paving codes for everything new. Est. +10 % tile bytes, to about 5.5 MB against the 12 MB limit.
- **Analytic lines in the shader:** panel seams, mullions, floor ledges, conduit runs. They are `fwidth`-antialiased, so they stay razor sharp at any resolution.
- **One "facade kit" strip atlas** for grain the lines cannot give: vents, louvres, AC units, shutters, cable trays, rivets, stains.
  - Eight rows, each one 3.6 m floor, tileable along U. The row is picked per floor by hash, so every floor of every building differs.
  - RGBA: detail luminance, emissive mask, gloss, edge height.
  - Sizes: 2048 on desktop Ultra (22 MB), 1024 on phone Ultra (5.6 MB), 512 posterized on Retro (1.4 MB).
  - Painted once on a canvas at boot.
- **Real geometry in the tile batches, near faces only:** awnings, AC boxes, ledges, pipe runs, roof plant. Cap at +10 % tile triangles. They sit behind the existing `farCount` draw range, so far tiles drop them.
- **Window interiors.** Ultra: interior mapping (one analytic room box per bay, no ray march) on district glazing only, within 60 m. It reads a 1024 x 512 rooms atlas of eight invented rooms (2.8 MB), with per-room light colour and about a third dark. Retro: no parallax, flat lit rooms in three hues by hash.
- Venues keep the old glazing, exactly as v80 guaranteed.

**Signs: a signed distance field atlas.** File: `Neon.ts`.

- The cell layout and indices stay, so the tests' addressing survives. The texture becomes single-channel distance.
  - Ultra: 2048, R8 with mips, 5.6 MB (the same as today's RGBA 1024).
  - Retro: 1024, R8, 1.4 MB (4.2 MB less than today).
- The shader builds the tube from distance: white core, coloured body, halo, dark panel, frame. Colours come from vertex attributes. Letters stay sharp at any zoom, and the halo width follows the night uniform.
- The distance transform is our own small exact routine, about 40 lines, no library.
- The material stays a hooked Lambert, so Retro's stylizer and `retroKeepMap` keep working.
- **New formats:**
  - stacked vertical signs 12 to 40 m tall on towers and tall walls;
  - video walls: procedural shader content (scrolling tickers from the same field, equaliser bars, sweep gradients, a car-silhouette wipe) carrying our brands only;
  - shelter and vending panels.
- **Density target:** on the four corridors at least 14 lit signs per 100 m of frontage (both sides), elsewhere at least 6. Cap 1,400 sign quads in the window.
- **New invented names.** Each must pass the deny-list and the hate-number check: CAFÉ AZAHAR, CLUB GOLONDRINA, SUSHI MAREA, TEATRO AZAHAR, SPA NUBE, DULCERÍA COMETA, TALLER TURBINA, ÓPTICA PRISMA, HELADOS BRISA, BARBERÍA FILO, GALERÍA PRISMA, TORRE NARANJA.
- **Brands on signs:** OC ULTRA, ROSSINI GT, ROSSINI MOTORS, TEMPESTA, FOLATA, OC PURSUIT. Still no Vela E (open in `DECISIONS.md`).

## 3. The wet road as a mirror

**Ultra: a planar reflection.** New file `src/game/anaheim/Mirror.ts`; road branch in `StreetMesh.ts`.

- One extra render of the scene mirrored about the district plane, into a half-resolution half-float target with mipmaps.
- An override unlit material is used: emissive plus dimmed albedo, no shadows, no lights.
- The road shader samples it projectively.
  - **Puddles:** a mask from a 256 tileable noise texture (0.1 MB). Puddles are mirror-sharp. Damp asphalt reads a higher mip (free blur) and is dimmer.
  - **Ripples in rain:** ring normals from the noise texture's second channel perturb the lookup.
  - Fresnel-weighted. The v80 dry tags for venue grounds still apply.
- **Two depths:**
  - Desktop Ultra, "full mirror": tiles within 220 m, signs, towers, ring, holograms, lamps, traffic lamps. Est. +30 calls, +150k triangles.
  - Phone Ultra, "emissive mirror": everything except the tile meshes. Est. +12 calls, +40k triangles, 2.4 MB. The v80 streak mesh stays on for tile-batch neon.
- It is a new first rung on the governor ladder (`render/governor.ts`, id `mirror`): dropped before anything else, falling back to the cheap path.
- Off while the approach preview is cutting. Its target is allocated at the preset change and its programs compiled in the warm-up, never at entry.

**Retro, Retro Low and the fallback: no extra pass.**

- The road shader reflects the view ray about the plane and evaluates a lite version of the far-ring skyline function (silhouette and colour bands, no windows, stepped). The road shows a mirrored skyline and sky glow for a few instructions.
- The streak mesh gains a second quad kind: coloured **pools** (radial, additive) under every sign, shelter and vending machine. Streak sources grow to towers and video walls. The cap stays 1024.

**Car body.** Ultra: add the ring, towers and holograms to the probe's draw lists (`Game.ts` probe view). No car material changes. Retro: none. Car materials are other builders' work in flight.

Why planar and not screen-space reflection: the district is one plane, so planar is exact; screen-space loses everything off screen (the tower tops, which matter most) and needs a depth chain Ultra does not keep.

Do not change the wet darkening values. `tests/anaheim-visibility.mjs` (fails under 0.85) must still pass; the mirror only adds light.

## 4. Atmosphere

- **Height fog and neon haze.** One shared GLSL chunk, `cityHaze`, in the street, sign, tower and effects materials.
  - Density falls with height (scale about 45 m), so tower bases dissolve and tops stay crisp.
  - The haze colour varies slowly with position (teal, magenta, amber over about 400 m).
  - The scene fog colour in the district moves to a deep blue-violet at night instead of near black.
  - By day the haze is today's within 10 %.
- **Bloom.** Threshold stays 0.85 (HUD, mirrors, the hypercar's lamps). In the district at dusk and night, strength goes 0.3 to 0.42 and radius 0.45 to 0.6, driven by `local x dusk`.
  - Emissive levels are fixed per kind: tubes 2.2, sign cores 1.9, video walls 1.1, windows 0.6 to 0.9 (under the threshold).
  - A test caps clipped-white pixels.
- **Light cones.** Additive camera-facing trapezoids under each street lamp, and six to eight sweeping searchlight beams at the set pieces. They live in the one effects mesh (section 5). No god-ray post pass.
- **Night sky** (`Environment.ts`, `style.ts` RetroSky). Add one setter, `cityGlow(colour, amount)`, driven by `local x dusk`.
  - It raises the existing `skyGlow` low down.
  - It tints the cloud deck's underside magenta and teal (clouds already drift).
  - It adds a glow band to the Retro sky.
- **Grade.**
  - Ultra: a split-tone in `addUltraGrade` (teal shadows, amber and magenta highlights, black lift 0.01, mild S-curve) on a `cityGrade` uniform.
  - Retro: a two-colour tint and saturation 0.5 to 0.62 in the RetroPass shader, before the palette.
  - Both are zero outside the district.

## 5. Life and motion

New file `src/game/anaheim/CityFx.ts`. Everything is shader-animated, with no per-frame JS beyond uniforms. Reduced motion and a stepped-down governor freeze or hide it, as v80's flicker does.

- **Hero hologram: La Golondrina.** A 60 m light swallow gliding a figure-eight between the Lincoln towers, with a ribbon trail and a flock of 40 small chevrons.
  - It is ours: Orange County's swallows.
  - It was chosen over the koi so nothing reads as the reel's dragon over the road.
  - Two calls, about 1.5k triangles: strips bent and flapped in the vertex shader, scan lines, additive.
- **OC Ultra emblem.** An 18 m rotating hologram (set piece C).
- **Car holograms.** Outline turntables of Rossini GT, Tempesta and Folata from our own profile polylines. At most six in the window.
- **Sky traffic.** Far lanes are moving dots inside the ring shader (free). Ultra adds 64 instanced light points between the towers.
- **Steam vents.** At most 24 in the window, on corridor manholes. Three-quad billboards with scrolling noise, tinted by the nearest sign. Retro: two dithered levels.
- **Motes.** One points cloud in a camera box (300 on Ultra, 120 on Retro), hidden in rain.
- **Crossing lights.** Chase-light strips at crosswalk edges, in the tile batch (facade kind).
- **Glowing trees.** Every third corridor tree is a jacaranda: purple canopy by day, glowing at night. Palms get a spiral of light. Done through the canopy's instance colour and a night uniform. `tests/anaheim-canopy.mjs` must pass.
- **Lit bus shelters and vending** (`Furniture.ts`): in the batch, each with a sign panel and a pool.
- **Not in this pass:** more pedestrians, which is behaviour, not looks.
- **Cost:** Ultra +8 calls and about 8k triangles. Retro +5 calls and about 4k triangles.

## 6. Day and sunset

- **Towers by day.** Glass takes the sky gradient with a Fresnel term, a sun glint and per-pane variation. Coloured cladding accents per tower (teal, coral, saffron, ceramic white).
- **Video walls** are lit by day at about 35 % (they are screens, not neon). Ordinary neon stays plain paint by day, as v80.
- **Far ring by day:** blue aerial-perspective silhouettes with glints.
- **Facade kit, ledges, awnings and AC units** give every wall daylight detail. The jacarandas give colour.
- **Sunset:** west faces rim-lit in the sun's colour, a hash of windows flashing orange, neon at 60 %.

## 7. Set pieces

All are above the roofline or on existing roofs. Any post follows v80's gate rule: more than 0.5 m off every paved width, checked by test.

- **A. Puerta Anaheim.** A 14 m double-ring neon arch with a scrolling "ANAHEIM · OC ULTRA" ticker on the first corridor link after every ramp entry (`ANAHEIM_EXITS`) and at the Harbor start. With the skyline, this is the wow inside 20 seconds on every entry.
- **B. Lincoln tower canyon** (downtown, about 600 m). Double tower density, sky bridges over the road at 30 to 45 m, stacked signs, La Golondrina flying the canyon.
- **C. Harbor and Katella holo plaza.** The OC Ultra emblem floating 16 to 34 m over the junction (clear of the signals), three car holograms on the corner roofs, searchlights.
- **D. Katella ribbon mile** (resort to ballpark, about 1.2 km). A flowing ribbon of light 12 to 20 m over the median, one shader-animated strip.
- **E. State College ballpark halo.** A ring of light and searchlights high over the bowl, and a "GAME NIGHT" video wall on the nearest tower. No team names.

## 8. Quality tiers and budgets

| | Ultra (desktop) | Ultra (phone cap) | Retro Low |
| --- | --- | --- | --- |
| Skyline | 150 towers, ring, bridges | same | 60-triangle kit, 900 m, ring |
| Facades | 2048 kit, lines, interiors, greebles | 1024 kit, same | lines, 512 kit posterized, flat rooms |
| Signs | 2048 distance field | same | 1024 distance field |
| Road | full planar mirror, puddles, ripples | emissive mirror plus streaks | analytic skyline reflection, pools, stepped streaks |
| Atmosphere | haze, bloom tune, cones, grade | same | haze, cones, palette tint |
| Life | all | all | hologram, ribbon, steam, motes, trees; no sky-lane points |
| Governor | mirror first, then v80's extras | same | extras off on any step, as v80 |

**Targets against v80 today** (the builder logs START to final per frame, as v80's README does):

| Tier | Draw calls | Triangles | GPU memory |
| --- | --- | --- | --- |
| Retro Low | at most +12 (169 to 181) | at most +8 % (to about 265k) | at most +6 MB (expected about +2, since the sign atlas shrinks 4.2 MB) |
| Ultra, phone | at most +25 | at most +20 % | at most +16 MB: overlap peak at most 330 (assert), Anaheim at most 262 |
| Ultra, desktop | at most +45 | at most +35 % | at most +45 MB |

- Retro Low gets no new render target.
- Tile window geometry stays under the existing 12 MB assert (target at most 6 MB).

**No hitch when tiles stream:**

- All per-tile content is built inside `tile()` under the existing stream budget.
- Towers, ring and effects are resident.
- Every texture is painted at boot, time-sliced: one sign cell per idle slice, about 1 to 2 ms each (est.). A direct landing in Anaheim finishes them behind the loading screen that choice already has.
- Every new program is compiled in the warm-up where the district's material is compiled today. The builder must find that path and prove it.
- The sign buffer rebuild stays one pass (1,400 quads).

## 9. What not to do, risks, build order

**Do not:**

- add real lights, per-sign draw calls or per-building materials;
- add a god-ray or screen-space reflection pass;
- put anything on the ground the car can reach;
- touch the venues' buildings, windows or dry grounds;
- touch car materials, freeway materials or the bloom threshold;
- lengthen the district fog for the tiles (the skyline has its own haze);
- change freeway frames;
- use any real brand, logo, character or team;
- copy the reel.

**Risks:**

- Bloom washout from dense signs. Mitigation: the per-kind emissive caps and the white-pixel test.
- Shimmer from procedural windows on phones. Mitigation: the `fwidth` fade.
- The planar pass on phone Ultra. Mitigation: emissive-only, and the first governor rung.
- Interior mapping cost. Mitigation: 60 m, Ultra only.
- The Retro stylizer and raw shader materials. The builder must verify how `Stylizer` treats them; towers and effects carry their own `uRetro` flat path.
- The approach preview's cut. Every new material needs the clipping planes.
- Tests that count codes and windows (`anaheim-art`, `anaheim-depth`, `anaheim-neon`) will need the new attribute taught to them, as v80 did for code 7.
- No real phone was used for any number. The owner's iPhone on Ultra is the final gate; the crash breaker in `render/budget.ts` stays.

**Build order.** Each slice ends with the budget tests and frames. One review and one repair round at the end; show the owner frames after slice 2.

| Slice | Content | Class |
| --- | --- | --- |
| 1 | Skyline, haze and grade: `Skyline.ts`, towers data, `cityHaze`, `cityGlow`, bloom tune, grade, analytic skyline reflection in the road | Fable |
| 2 | Signs HD: distance-field atlas, density, stacked signs, video walls, pools | Opus |
| 3 | Facades HD: attribute, kit atlas, lines, interiors, greebles, day look | Opus, shader core Fable |
| 4 | Planar mirror, puddles, ripples, governor rung | Fable |
| 5 | Life: `CityFx.ts`, trees, shelters, cones | Opus |
| 6 | Set pieces A to E, sunset polish, full proof set | mixed |

Slice 1 alone is a visible leap: it replaces the black sky and the empty horizon in every frame, on both graphics choices.

## Proof

**Frames** go in `control/gfx/anaheim-neon2/`, START (v80) beside final. All are 1920 x 1080 at device scale 1, JPEG 92, shot with v80's `shoot.mjs` spots so they compare one to one.

- **v80 spots, Ultra and Retro Low, at night, dusk, day and night rain:** lincoln, harbor, ballpark, side.
- **v80 review spots:** towers-lincoln and towers-statecollege (night, both tiers), dusk-lincoln-sunset (both), junction-orangewood (live, HUD), cockpit-lincoln (live), vv day and night, diamond day and night. The venues must be unchanged.
- **Set pieces A to E:** night Ultra, night Retro, dusk Ultra, day Ultra each; plus B and C in night rain on Ultra.
- **4k sharpness:** render 3840 x 2160 on Ultra and save 1920 x 1080 crops of a sign at 8 m, a facade at 6 m, the road mirror on Lincoln and a tower crown. Each sits beside the same crop from v80.
- **Phone:** 393 x 852 at DPR 3. Retro Low on Lincoln at night and at set piece B; Ultra phone cap on Lincoln at night.
- **Every block:** a contact sheet of 12 frames, 25 m apart, down Lincoln at night, and the same on Harbor.
- **Motion:** five frames 0.5 s apart at B (hologram, video wall), and the same with reduced motion.

**Tests:**

- **New `tests/anaheim-neon2.mjs` (node):**
  - `towers.json` re-derived and equal;
  - every tower inside a non-venue footprint, none on the venues;
  - bridges at least 30 m over roads; set-piece posts off pavement;
  - every sign text against the deny-list and the hate-number list;
  - corridor sign density at least 14 per 100 m; quad and streak caps.
- **New `tests/anaheim-spectacle.mjs` (browser, at the v80 spots):**
  - night sky band above the roofline is not black and not blown (mean 8 to 70 of 255);
  - clipped-white pixels at most 1.5 %;
  - mean chroma at least 1.8 x v80;
  - road region correlates with the flipped scene above it (Ultra at least 0.35, Retro at least 0.15);
  - sign-crop sharpness (Laplacian variance) at 4k at least 2 x v80;
  - day wall regions have local contrast (never flat);
  - video-wall region changes between two frames and is still with reduced motion;
  - freeway frame outside Anaheim identical to START.
- **Budgets:** `anaheim-budget`, `anaheim-overlap-budget` (add the 330 MB Ultra and the Retro +6 MB asserts) and `phone-budget`. Also the max `stream()` time over 12 tile crossings: at most 1.25 x START on the same machine. That is a relative check, not a phone frame rate.
- **Must still pass:** `transitions`, `anaheim-park` (both venues), `anaheim-visibility`, `anaheim-neon`, `anaheim-art`, `anaheim-depth`, `anaheim-evening`, `anaheim-lamplight`, `anaheim-canopy`, `anaheim-resort`, `anaheim-footprints`, `anaheim-probe`, and the regression render group.
- **Known failures, not this work:** the regression render "blocky arms ... no metal mesh", and `tests/progress.mjs` at 105/106.

Log results in `PROJECT_OC_PROGRESS.md` and add the feature to `PROJECT_OC_HANDOFF.md`.

## Files read for this design

- `/home/user/Claude/top-speed-ultra/src/game/anaheim/{District,Neon,StreetMesh,Cyber}.ts`
- `/home/user/Claude/top-speed-ultra/src/game/env/Environment.ts`
- `/home/user/Claude/top-speed-ultra/src/game/render/{ultraPost,budget,style,probe,governor}.ts`
- `/home/user/Claude/top-speed-ultra/src/game/Game.ts` (composer set-up and the district block of `draw()`)
- `/home/user/Claude/top-speed-ultra/src/game/settings.ts`
- `/home/user/Claude/top-speed-ultra/tests/{anaheim-budget,anaheim-overlap-budget,phone-budget,transitions}.mjs`
- `/home/user/Claude/top-speed-ultra/control/gfx/anaheim-cyberpunk/` (README, `final/final-stats.json`, logs, three final frames)
- `/home/user/Claude/top-speed-ultra/owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md`
- both reference images under `/home/user/Claude/top-speed-ultra/owner-refs/images/reference-2026-12-16/`

Not read in full, so the builder must confirm before relying on this brief there: the warm-up and precompile path in `Game.ts`, how `Stylizer` handles raw `ShaderMaterial`, how the trees are instanced, and `Footprints.ts` data access for the towers tool.
