# Project OC: technical notes

These notes are for whoever works on this next, person or agent. Read this before changing the road, physics or
traffic code.

## Stack

- TypeScript 5.5, Vite 5, three.js 0.160 and React 18. There's no other runtime dependency.
- `npm run build` type-checks and builds. It then folds everything into `dist/top-speed-ultra.html`, which opens
  from disk, and `dist/artifact.html`, a body fragment for hosts that add their own wrapper.
- The network data, `src/data/oc-network.json`, is about 2.3 MB. It's imported as JSON, with `json.stringify` set
  so Vite emits `JSON.parse`. The single-file build is about 3 MB.

## Coordinates and conventions

- **World.** x is east and z is south, in metres. y is height above sea level in metres. The origin is 33.72° N,
  117.83° W, projected equirectangularly; the error across OC is well under a metre.
- **Floating origin.** `ORIGIN` in `world/Path.ts` re-centres every 1.5 km. Renderable groups sit at
  `(ox - ORIGIN.x, 0, oz - ORIGIN.z)`. The simulation keeps absolute JS doubles. Path arrays are Float32, which
  gives about 3 mm precision at 45 km.
- **Heading.** h means the tangent is `(sin h, cos h)`, and right is `(-cos h, sin h)`. Increasing h turns left.
  The car model faces -z, so `root.rotation.y = psi + π`.
- **Paths.** Every path is one-way. You drive it with s increasing, and d is the offset to the right of the
  centreline.
- **Cross-section of a path.**
  - Travel lanes run from `edgeL` to `edgeR`, which are -lanes·3.66/2 to +lanes·3.66/2.
  - Paved shoulders run out to `paveL` and `paveR`.
  - Barrier faces are at `wallL` and `wallR`, 0.35 m beyond the pavement.
  - Lane 0 is the leftmost, fast lane. Trucks use the rightmost two.

## The network (`world/Network.ts`, `world/Path.ts`)

- **Paths.** 20 freeway carriageways and 1,247 ramp pieces.
  - Each is a centripetal Catmull-Rom spline through the exported control points, resampled every 2 m.
  - Each sample stores x, y, z, unwrapped heading, curvature and grade.
- **Junctions.**
  - `out` lists where you can leave a path, with a kind:
    - `diverge`: a ramp starts while this path carries on.
    - `merge`: this path ends inside another.
    - `continue`: end-to-start.
  - `next` is where the travel lanes carry on past the end, if anywhere. `prev` is the reverse.
  - Junction positions are control points, so they're exact on both paths.
- **Heights at load.** Three passes change the map's heights after the grid is built, before anything uses them. The
  build runs them once (`scripts/levels.mjs`, the first step of `npm run build`, or `npm run levels`) and bakes the
  result into `src/data/oc-levels.json`: each moved road's offsets from its map heights in millimetres, as gzipped
  int16 steps (about 85 KB). `Network.load()` applies that file (about 20 ms) when its `version` is `LEVELS` and its
  `sig` matches the data (the roads' sample counts, their ends' map heights, the junction count), and otherwise runs
  the passes (`load(true)` always does). The passes took 0.3 to 0.5 s of a desktop boot here, cold. Bump `LEVELS`
  whenever the passes change; `npm test` checks the baked heights against a fresh run of the passes (within 1 mm).
  - `bridgeSags()`: a road crossing another (more than 25° off) within 4 m of it, but 5 m or more above it (or below
    it) on both sides within 60 m, is a bridge whose middle the map brought down to the road under it. Its heights are
    taken straight across, from the top of the climb on one side to the top on the other. Only ramp 1203 (a loop over
    the I-5 by the CA-55, 117% grades, its surface 2 m over the I-5 North's left lanes) matches today. Only samples
    within 60 m of an 8% grade are looked at, every other one (the narrowest pavement is 7 m across).
  - `levelTollLanes()` (LEVELS 5) projects each CA-241 sample on ramps 743 and 188 onto the carriageway the
    ramp leaves and rejoins. Ramp 638 uses the opposing 765 between stations 500 and 1,600 m, easing both ends
    over 300 m. Both cases check heading and distance. The original map profile remains the reference for the
    grade limits below. Check those IDs and the new boot test when replacing the map.
  - `levelOverlaps()`: where a road's pavement lies along a better-ranked road's (within about 25°) with the two
    within `GIVE_WAY`, it takes that road's heights, eased back to its own over 100 m or at 4% added grade, smoothed
    over ±20 m. Mains go first in rank order, so a ramp follows a freeway's final heights. Then, at every junction node
    in the data, the road keeps level with the roads there that settled before it (their offsets, the change eased in
    from either side): without that, a ramp piece that followed a freeway while the piece it carries on from didn't
    stood up to 2.8 m above or below it, a step across the lanes. `npm test` checks every junction node's roads are
    within 0.35 m of each other (the map's own worst is 0.30 m).
  - `limitProfile()` (`world/Profile.ts`) then keeps each moved road within limits measured over 10 m: no crest a car
    leaves the ground on, and no dip that doubles its weight, below 90 m/s on a main or 50 m/s on a ramp, and no grade
    over 8% (main) or 10% (ramp), unless the map's own heights within 20 m already go that far (then up to them, or 95%
    of the map's speed). It works to a 3% margin inside those. Where the heights the levelling wants break a limit, it
    takes the nearest profile that doesn't: weighted least squares (where the road follows another, the lanes of
    pavement they share, at least 0.1, and 10,000 where the other's pavement reaches its travel lanes, so a step stays
    out of them; 0.02 elsewhere; junctions held), a smoothness term on the change, and each broken
    limit as a stiff penalty, solved by a generalised Newton method with a line search on a banded (±10 sample)
    Cholesky, over a window 300 m past the trouble. So where following the other road and easing back to a junction's
    level made a hump (the CA-55 North ending in the CA-91 East, ramps 970 and 819), a 12% drop (the CA-241 North into
    the 91 West) or a sharp dip, the road follows it less or more gently. 42 roads need it today, at most 46 steps
    each. The limits are held over one sample (2 m) as well as over 10 m (`LEVELS` 3): held over 10 m alone, a road
    pressed against a limit by heights it couldn't reach went down in 2 m steps of 14% and back up 8% once in every
    10 m (a saw-tooth with 0.45 m kinks on ramp 1262 and ramps 403, 626, 800, 495, 940 and 305), and the CA-241 North
    stepped 9 cm every 10 m for 700 m into the 91 West. The first version had 32 such spots; `npm test` checks every moved road against the map's heights (a fresh
    `Path` from the same control points). Humps the limits allow remain where a road follows another that falls away:
    the CA-55 North climbs up to 4.1 m over the map's heights to the CA-91 East's and falls 3.2 m with it (grades
    within 5%, a crest a car leaves only at 93 m/s). Where the limits stop a road reaching another's height, its lanes
    are left out over the other's pavement while it's up to 2.5 m off (the CA-241 North over the 91 West for 44 m, up to
    2.5 m above it, as at HEAD; the first version levelled it there with a 12.4% grade and a dip).
  - **Overhead clearance over a carriageway's travel lanes** (`CLEAR` = 4.5 m, `LEVELS` 2 and 3). Nothing of another road
    (surface, deck, soffit, barrier, paint, the side of a cut, an end wall) may be from 0.05 m to `CLEAR` over a
    carriageway's drawn travel lanes (widened by `SIDE_CLEAR`, 0.05 m). `laneRuns()` (in `levelOverlaps()`) takes each
    stretch of a road's deck over a better-ranked carriageway's lanes: alongside it and at grade with it somewhere in
    the stretch, it follows that carriageway over the whole stretch; crossing it or never near it, it is held
    `CLEAR_TOP` (4.9 m: `CLEAR` plus a 0.4 m `DECK_MIN` deck) plus 0.1 m over it. What the profile limits don't let it
    hold, `Roads` cuts back off those lanes (`bandOnRow()`: surface, paint, barriers and deck side go there; the soffit
    is thinned to clear them). `trimEnds()` cuts a road that just stops back so it ends before such lanes (`Path.end`,
    0.5 m off their pavement): ramp 1164 at the I-5 North's Disney Way / Gene Autry Way exit (the map ends it 5 m over
    the 5's left lanes), ramps 261 and 774 on the I-5 South; `Roads` closes the end with a wall to the ground, the
    physics' end wall and the end-of-road turn-round use `Path.end`.
  - **Cut edges.** Where a road's surface is left out over a better-ranked road (up to `LEVEL` above it), `cells()`
    cuts the quads the other road's edge crosses once along that edge, and `cutSides()` closes each edge between
    what stays and what went with a vertical side (`SIDE_PIECE`, 0.3 m pieces) down to the road under it. A piece
    stands only where `Roads.sideFoot()` allows (not 0.05 m to `CLEAR` over a carriageway's drawn lanes) and where
    `Roads.sideGround()` allows (its foot on another road's pavement, not a free wall over 0.6 m tall at the outer
    0.6 m of a shoulder under a road on the ground: there the terrain closes the gap). Paint goes with the surface
    under it (`kept()`), the soffit only under what stays. Three boot checks hold this: the lanes check (0.05 m, roads'
    surfaces 0.1 m, to 4.5 m, every chunk), the cut-edge check, and "no cut side standing on the ground, no road
    ending over a carriageway's lanes".
  - **The Go To exit ramps** (`LEVELS` 4). The 28 exit ramps of the Go To routes to Stoppage Time and Lot 57
    (`Network.GO_TO_RAMPS`: every exit in the venues' freeway-link files) have `Path.lanesClear` set, as every
    carriageway does: `laneRuns`, `trimEnds`, `bandOnRow`, `sideFoot`, the deck depths and the barriers' backs hold
    their drawn lanes clear exactly as a carriageway's, and `rank` puts them after the mains and before the other ramps
    (another ramp merging with one follows it, as a ramp does a freeway). Ramp 895 (from Harbor Boulevard) is now lifted
    to clear ramp 797's lane (the I-5 North exit to Ball Road / Harbor Boulevard) where the map had it 3.5 m over. A boot
    check scans their lanes. The other ramps' lanes are not covered yet (F7 in the handoff).
  - **Chunk build cost.** The cut is made once across the pavement and shoulders (`cells()`), and the lanes and
    shoulders take their parts of it (`part()`); one projection a road answers both the cover and the clearance test
    (`coverOrBand`); `clearUnder(i)` takes a first look from each row's centre so the deck-depth scan and the barriers'
    backs (`headroom`) only look closely where a carriageway or Go To ramp may be under them; a cut side's shared piece
    ends are judged once. Same geometry as before (a digest of 1,307 chunks), at base 8b13bf9's cost; the render
    group's timing check tracks it. `trimEnds`' result is baked into `oc-levels.json` with the heights (`ends`).
  - The passes' working arrays are allocated once at the longest road's length. `net.loadMs` has the time of the
    last load: `baked`, or `sags`, `level` and `trim`.
- **Spatial grid.** Cells are 50 m, with a path id and sample index every 8 m, one entry each time a path enters a cell
  (a ramp that curls back into a cell is listed there twice).
  - `near(x, z, r)` gives one hit per path stretch, with its projection: every path whose centreline (ends included)
    comes within r + its paved half-width. It searches r plus the widest pavement plus 5 m, so a small r is complete
    (it used to search only r, and scenery "clear of the roads" stood on wide freeways' outer lanes). A projection that
    doesn't land back on the point is stepped on, and if it still doesn't, kept at its true distance (an overstatement).
  - `pavedAt(x, z, y0, y1, self, margin)` gives the road whose pavement is under a point with its surface between two
    heights: posts, poles and columns check it before they're placed.
  - `surfaces(x, z, y)` gives the paved surfaces under a point at that height. Bridges don't count.
  - `covered()` asks whether a point is on another road: over its pavement, from 2.5 m below its surface to `LEVEL`
    (2.5 m) above it (`onTop()`). A road's surface, paint, barriers and crash cushion give way there. What hangs under
    a deck goes further, over any road up to `GIVE_WAY` (4 m) below (`pavedAt()` in `Roads`): a deck hangs 1.5 m under
    its surface, so where the map's heights have a ramp 2.5 to 4 m over a freeway's lanes (climbing away alongside it,
    or settling onto it), it hung across those lanes 1 to 2.5 m up. A surface isn't left out above `LEVEL`: a sheet
    with nothing under it isn't drawn from below, and leaving it out as well cut holes in 25 stretches of 10 to 80 m
    under anyone driving them. Nor is a barrier: one version left them out up to 4 m too, which opened 926 m of edges
    (58 m on the mains) with a 2.5 to 4 m drop and nothing at the edge.
- **Barriers.** A path has a barrier along each paved edge wherever that edge point isn't on another road (from 2.5 m
  below it to 2.5 m above it). Where a barrier's back is over another road less than 4.5 m below, `Roads` cuts it to
  0.35 m (it hangs 1.4 m), so it stays over that road's roofs.
  - **Its back goes down to the ground** (clean edges, 2026-12-07). `Roads` `fillDepth()` takes a barrier's back, 1.4 m
    deep before, down as far as the terrain can be under it (the map's ground less its noise, or the height of any road
    within 48 m that pulls the ground to it; 40 m at most): the ground's 12 m grid falls away from a road's edge beside
    a lower road or a hillside, and the barrier hung in the sky seen from below (119.9 km of edges). A bound, not the
    tile's own heights; the ground hides the rest. Not on a bridge (over 4.5 m up), not where the back is cut short or
    thinned over another road, not where pavement is under it. No triangles added. `control/gfx/freeway-clean-edges-2026-12-07/`
    has the scans (`scripts/backs.mjs` measures it against the built terrain).
    At transitions between clear and blocked 8 m samples, check each 2 m row with 2.2 m clearance. The same
    terrain query also checks the path's own distant leg where it loops over itself.
  - **Closing walls.** A road that just stops has a concrete wall across behind its crash cushion; a ramp no road runs
    into, and each part of a carriageway's start that no road runs into, has one across its start (`userData.closure`).
    Drawn only, no collision. A wall's foot stays out of the air over another road (`closeFoot`).
    At an isolated elevated start such as CA-91 West, extend the full-width box 4 m back over the pier caps
    and down to the ground, at most 8.5 m. This uses the existing closing mesh and material.
  - This one rule produces gaps where ramps split off, gore noses, merges, and Y junctions where one freeway ends in
    another. It's computed lazily per sample and cached, a window of ±32 samples at a time.
  - A ramp that starts at another road has no barrier for its first three samples. They're set outright, because the
    first look at a ramp can come from further along it, before those samples are worked out.
  - The physics collides with the actual barrier segments (`wallsNear`). Run ends (`capA`/`capB`) act as posts, so
    you can hit a gore nose.
  - The physics only takes barrier segments of roads within `LEVEL` (2.5 m) of the car's road (it was 3.5 m), the
    same roads `surfaces()` lets you drive onto. A ramp climbing past your road gets barriers once it's 2.5 m clear of
    it, and those are over your roof, not walls in your lanes.
  - A path with no `next` gets a wall across its end (and a crash cushion) over the widest part of the end that isn't
    on another road, if that's a lane wide (`endSpan`): a ramp cut off at the map's edge inside a freeway gets none,
    and one ending with an edge on another road's shoulder gets one over the rest of its width. The game turns you
    around or rejoins you before you reach it.
  - `wallsNear` copies each segment's end before checking its neighbours, because `hasWall` can reuse the shared
    `AT` buffer while it works out more of the road.
  - `npm test` scans every travel lane of the 20 carriageways for a barrier within 1 m of the lane's centre line, and
    checks that the barriers come out the same on a first look as on a second. It also checks that `near()` finds the
    road under points across every road's pavement, and builds every third terrain tile along the 20 carriageways (both
    levels of detail) to check that no plant or building stands on any pavement and no ground comes up through it, and
    builds every third road chunk and street bridge near the 20 carriageways to check that nothing in them is inside a
    carriageway's travel lanes (where they're drawn) from 5 cm to 2 m up, and no other road's surface from 0.3 m up.
    And it checks the heights the load-time passes move: every junction level within 0.35 m, no crest, dip or grade
    beyond `limitProfile()`'s limits that the map's own heights don't have, and the baked heights equal to a fresh run
    of the passes.
- **Routing.** `route(from, s, to)` is a small Dijkstra over (path, entry s) states. Its cost is distance plus 30 m
  for each ramp piece. It returns the list of junctions to take, or null if there's no way.
  - Turnarounds and street exits aren't edges, so from the far south of the 405 and the 5 (past about 42.6 km and
    53 km) there's no planned way back north.
  - `Game.followRoute()` keeps the navigator on track whenever the road under you changes: it ticks off a hand-off,
    plans again if you've left the route, or arrives. If there's no way from the road you're on, it keeps the
    destination and tries again at the next road, and after a turnaround or rejoin.
  - **What the driver sees (U2).** `Game.nextManoeuvre()` turns `route[0]` into the card's arrow and words (a diverge,
    or a ramp that forks at its end, is "Keep left/right"; the road named is the first freeway along the route), and
    `sendHud()` adds the next exit along this road from `net.signs` (`exitsAlong`, one entry per ramp, built once per
    road), the destination, its distance along the route, and a time at your pace (`pace`: your speed damped over about
    12 s; no estimate under 4.5 m/s). `road/chevrons.ts` lays the blue chevrons: one `InstancedMesh` (about 80 flat
    quads, no shadows, no fog, no depth write) whose legs (road, start, end, the lane needed) are rebuilt only when the
    route or your road changes; each frame places the chevrons every 4 m for 300 m from the car. Lanes: the exit lane
    within 1600 m of a diverge (the autopilot's distance), the side a forking ramp goes, the outside lane where a ramp
    merges; the move over is a smoothstep from your lane. Because OSM ramps leave from the middle of the carriageway
    (below), a leg ends where the ramp line is further out than the exit lane, not at the junction. The blend is
    premultiplied (`src + dst * (1 - core)`): the glow adds light, the core also covers the road a little so the blue
    reads on sunlit concrete. Hidden in the attract drive and in the corner's sky camera.

**OSM quirk to know about.** Ramp lines leave from the middle of the carriageway; that's where OSM puts the node.
For the first 100 to 300 m a ramp's centreline runs inside the freeway's pavement. Two things depend on this:
- Rendering hides the overlapped part of the lower-ranked road.
- The autopilot only steers for a ramp once the ramp line is further out than its lane.

## Rendering

### The picture rebuilt over time (2026-12-27, the second leap's first step)

Ultra and High (`QualityPreset.temporal`) draw the scene with no MSAA and build the screen's picture over several frames
(`src/game/render/temporal.ts`, `TemporalPass`, the composer's last pass). Brief and plan:
`owner-refs/briefs/ultra-graphics-fable-2026-12-27.md`, `...-plan-2026-12-27.md`.

- **Order:** scene (camera set a fraction of a scene pixel aside, 16 steps, Halton 2/3; one depth texture) -> AO from
  that same depth (`GTAOPass.setGBuffer`: the near scene is no longer drawn a second time for normals) -> bloom -> grade
  and OutputPass -> TemporalPass (resolve into an 8-bit history at the canvas's size, then crisp + grain to the screen).
- **Sizes on a phone (393 x 852 at 3x):** scene 589 x 1278 (ratio 1.5, `Game.scenePixelRatio`), canvas and history
  786 x 1704 (ratio 2). `Game.resize`: canvas = max(scene, min(device, 2, preset ratio x 4/3)). The governor's resolution
  rungs lower the scene only. Anything that means "the scene's pixels" reads `scenePixelRatio`, not
  `renderer.getPixelRatio()` (stars, the wet-street mirror's `scale`, the grade's resolution, the reports).
- **Finding the past:** each pixel takes the nearest depth of itself and its four neighbours, rebuilds that sample's
  world point AT THE SAMPLE'S OWN PLACE (not the pixel's: on a road at a low angle that error slid the history along
  the motion), and asks where it was with last frame's view. The player's car (`car.body`, `CAR_BOX`) and the 6 nearest
  traffic vehicles (`Traffic.movers`, the matrices `render()` placed, whichever body they wear) move as rigid boxes.
  The sky (depth 1) is carried with the eye. `shift()` follows `Game.recentre`.
- **Trusting it:** the history's alpha holds the log distance of its surface (to 52 km). Same surface: clipped only far
  outside this frame's nine samples (3 sigma), so a line thinner than a pixel survives. Not the same (something moved
  away): strict clip and 30 % of the new frame. Each frame gives 4 to 10 % where the picture stands still on the screen
  and 10 to 25 % where it moves a pixel or more a frame (the higher figure when its sample fell near). Rain: 45 %
  everywhere; speed streaks: 35 % at the view's sides (`lively`). A view that jumps 14 m or turns past 31 degrees starts again.
- **The last step:** crisping 1.2 that may pass its neighbours' range by 12 % of it, then the grade's grain on the wall
  clock. The history gets a dither that does NOT change with time (a changing one read as flicker and kept a restored
  picture from settling).
- **The one buffer that must not be cleared:** the OutputPass can land in the scene's target; its draw is wrapped so
  three does not clear the depth the AO and this pass read (`applyQuality`).
- **Memory:** no MSAA target and no AO normal target; two histories (10.2 MB) and a finer canvas. While the player
  walks in a venue the canvas is the scene's size again (`canvasCoarse`, `parkGpu`; finer 60 frames after driving off).
- **What is now idle under it:** the AO's `overrideVisibility` list (far ring, far meshes, `Traffic.aoNear`) only runs
  when the AO draws its own normals, which no preset with `temporal` does. The grade's own crisping and grain are off
  (they are this pass's last step); MSAA's governor rung is gone (10 rungs on Ultra).
- **Tools and checks:** `tests/ultra-temporal.mjs` (unit half in Node; page half: sizes, crawl flicker against a plain
  frame, a car taken away, detail kept at speed). `tools/ultra-views.mjs` shoots the eight fixed views with frames
  stepped at 1/60 s (`--plain=1` no reconstruction, `--keep=1` every frame for a clip, `--held=n` frames into a pause).
  A picture taken after the game drew frames of its own with a stepped clock is NOT the last stepped frame: the tool
  cancels the loop first. Software frames a second apart say nothing about motion; step them.
- **A lost context:** the restored picture is whole only once the history has filled again (the regression check waits
  24 frames on these presets).
- **Not known:** the cost on an iPhone. Here (software) nothing about speed can be said. Whether the AO bands on far
  hills now that its normals come from depth: not seen in the eight views.

### Ultra's night (2026-12-28)

Owner, after the sunset on Ultra in the iPhone app: "Make sure night time looks just as goated and also the police chase".
Ultra only (`Environment.deepNight`, set by `Game.applyQuality` from `preset.grade` and not Retro), clear weather only, and only
uniforms and colours of things already drawn: no pass, no program, no draw call, no texture.

- **The moon is the old sky's own sun.** After dark the film sky is off and the stock sky dome is drawn; its shader's sun is put
  where the night's lamp shines from (`MOON` at the foot of `Environment.ts`: 19.5 degrees up at azimuth 298, low ahead on the
  northbound freeways, where the sunset's sun stands), so the disc, the bright air round it and a faintly lit sky come from the
  program that was there. Its gain is small (`MOON.sky`), and the deep blue low in the sky is the dome's `skyGlow`.
- **The handover.** The dusk's last sky fades out between 4.3 and 6.3 degrees under the horizon and the moon's comes up from 6.3
  to 11.5, so the dome's sun changes place while nothing of it shows. The lamp's own handover (the fast clock's) is as it was.
- **With it:** the moon lamp about twice as strong on a clear night, coming up with the moon's sky and not before it (long
  cool shadows; the road's own streaks toward the light now run toward the moon), the cloud dome a moonlit silver at half cover, the stars 60 % brighter.
- **What it leaves alone:** the sky that lights the scene (`envSky`, the reflection map), the fog, the lamps, Anaheim's own
  glow and cloud (by `cityAmount`), rain, fog and cloud (the old night), High, Retro and the venue pages.
- **Looking at it:** `tools/ultra-views.mjs --size=390x844 --dpr=2 --only=chase-sunset,chase-night,seat-night,harbor-night`
  (the first two are new, asked for by name), `tests/pursuit-look.mjs --look=ultra --time=night`; `--perf=20` there and
  `--frames=1200` on the first time every frame (software: compare a run only with another on the same machine). Sheet:
  `control/gfx/ultra-night-2026-12-28/sheet.jpg`.
- **Not known:** how it reads on the iPhone's screen (these are software frames), and the moon is not in the reflections.
- **Known and left:** behind you the cloud dome stands in front of a tall peak, so silver cloud shows on its dark face; from 4
  to 10 degrees of dusk the range and haze are still pale under a black sky (both older than this). `tests/pursuit-look.mjs
  --eval=<js>` forces a sun height for a dusk picture (`const e=g.env;e.cur.alt=e.tgt.alt=-0.05;e.apply()`).

### The Ultra leap (2026-12-22)

High and Ultra by day only. Retro Low keeps its own materials and sky, and after dark `film.k` is 0, so the night is the old one (on Ultra with the moon's sky over it, above). Everything is worked out in shaders or drawn once by the game: no image files.

- **Sky (`env/FilmSky.ts`).** `Environment.setFilm` turns it on when the preset has post and the style isn't Retro.
  - Clouds are ray-marched once into a 4096 by 768 two-byte panorama, in 64 slices, and drawn again in place when the sun has moved about 2 degrees or the weather changes. The loading screen makes them four slices at a time (`Environment.warmSky`), and the noise and the bake's program even for a night start. After a lost context they come back a slice a frame and fade in.
  - `FilmFog` is a linear fog flagged as FogExp2. Only materials drawn under it take the changed fog chunks: haze that starts nearer and takes the sun's colour toward the sun.
  - `FILM_KEYS` holds the light by the sun's height. `Game` sets `env.town` (0 to 1 into Anaheim) and then clamps the fog, in that order: the setters reset the fog's distances.
- **Hills (`env/FilmHills.ts`).** Three ranges, their relief baked once into one texture. Released while the player walks and baked again on return.
- **Roads (`road/surfaces.ts`, `road/plants.ts`).** One shader per surface over two shared tiling maps (`T.grain`, `T.wear`). Along a wall every map period divides `WALL_WRAP`; keep that when changing one, or ivy is cut at each 160 m chunk. Lanes restart every 3.66 km.
- **Anaheim by day (`anaheim/DayStreet.ts`, `anaheim/Planting.ts`).** Gated on `look.day`; nothing of it draws after dark.
- **Water (`world/water.ts`).** Colour and foam come from the distance to the shore (`Network.seaFloor`), because the map has no real depths. Wave speeds are multiples of 0.001 so all of them repeat in the 1000 s that `SEA_TIME` wraps at.
- **What paid for it.** The reflection maps are packed to R11F_G11F_B10F (`packed`), half the size.

- **Roads (`world/Roads.ts`).** Chunks are 160 m per path, plus one per street overpass. They're built nearest and
  ahead first, with a budget per frame.
  - Each chunk has lane and shoulder strips. Quads covered by a better-ranked road (mains before ramps, then lower
    id) are dropped: a quad covered at both sides of both ends goes, one covered nowhere stays, and one the other road's
    edge runs through is cut into strips about 0.6 m wide that go or stay on their own (whole quads by their centre left
    trenches of ground along junctions). The test is skipped where no better-ranked road is within 40 m.
  - Each chunk also has paint (lane dashes, edge lines, reflectors), barrier runs (Jersey, or a 4.6 m block sound
    wall in town), light standards, and guide-sign gantries 800 m and 260 m before each exit.
  - Elevated sections (more than 2 m above ground) get a deck underside and columns. The deck goes only under the
    road's own surface: its soffit is cut by the same overlap test as the lanes (a ramp climbing along the top of the
    I-5 North had its surface dropped but its soffit kept, a slab lying on the freeway's lanes), and a side goes where
    the edge above it is dropped or where it would stand on another road. Soffit and sides also go over any road from
    4 m under the surface up to 2.5 m under it, and nearer than that along the road's edges and past them (a freeway
    ending in another passed under its edge). Columns are never placed on another road at any height under the deck.
    Light standards and sign-bridge posts skip another road's pavement too (a post moves out past it and the truss
    spans it); a sound wall becomes a Jersey barrier where a road passes over it lower than its top; a street
    overpass's approaches are left out where they'd pass over another road with less than 5 m to spare.
  - A sign bridge with no room where it should stand (a post on another road within 40 m, a road's deck through its
    truss or panels, up to 1.5 m over their tops, or a street bridge's deck, `overpassAt()`) moves along the road in
    10 m steps, up to 120 m either way and never within 60 m of the exit (`gantrySpot`). 28 of the 827 move, by 10 to
    70 m; none is left out. (12 had been left out; 16 more stood with their panels through a street bridge's deck.)
  - The tests against other roads are skipped where no other road is within 40 m of the chunk (`crowded`), and the
    overlap test for surfaces keeps each row's nearby roads in flat lists shared by every chunk, so it allocates
    nothing a row. `keepUnder()` in `Terrain` allocates nothing a point either.
- **Road surfaces.** `Roads` picks the lane material per path: `pcc` (concrete slabs, `textures.ts` `pcc()`, tiled one
  lane wide by `SLAB` = 4.57 m along, so `vRow` uses `SLAB` for those paths) for mains that are not toll roads
  (`TOLL` set), `asphalt` otherwise. `setWet` darkens and glosses both. Lane lines are Botts' dots: four 0.11 m
  quads per dash period at 0.45 + k × 0.92 m, lifted 0.02 m, plus the reflector in the gap. Sound walls use
  `blockWall()` (courses along the strip's u, which runs up the face; blocks along v, the road).
- **Terrain (`world/Terrain.ts`).** Tiles are 480 m. LOD 0 has a 12 m grid within about 520 m; LOD 1 has a 40 m
  grid.
  - Heights are the 60 m elevation grid plus noise. Every road sample then pulls nearby vertices toward the road's
    height (level with the vertex, along the road's grade), so embankments and cuts form. Last, `keepUnder()` puts
    every corner of every triangle that a road's pavement crosses 0.25 m under that pavement, from the roads alone so
    two tiles agree on their shared corners: a 12 m (or 40 m) triangle with a corner up a cut's slope leaned up
    through the lanes.
  - Bridges cap the ground below the deck instead of pulling it up. Vertex colours show dry grass, chaparral on
    slopes, irrigated green in town, and sand at sea level.
  - Scenery sits on a jittered grid and is always clear of roads: shrubs and street trees by their own footprint
    (`footprint()`), houses by 16 m, offices by 30 m, all through `near()`. On the flats it's stucco houses with tile roofs
    and office blocks; elsewhere, palms, trees and shrubs.
  - Buildings (W1). Houses are four plans in `Terrain.ts` `house(plan, detail)`: an L-shaped ranch and a two-storey
    with a garage wing (hipped), a ranch with a gabled garage and a two-storey gabled house. On Low (`props < 0.6`)
    plans 2 and 3 fold into 0 and 1, so a tile costs two house draw calls. Offices are three types in `props.ts`
    `buildings()` (2, 3 and 8 storeys, with rooftop units and a penthouse on the tower). Every building is one
    InstancedMesh per plan or type per tile, built face by face with `props.ts` `Shell`, over one of two atlases:
    `textures.ts` `stucco(detail)` (window, upper, front and plain wall strips; Spanish tile, composite and shake
    roof rows) and `facade(detail)` (curtain wall, tower glass and precast styles, then roof, rooftop units and
    penthouse panel). Each atlas's alpha is a tint mask, not transparency. `props.ts` `buildingMat` patches
    MeshStandardMaterial so that the instance colour packs tint.r + 2 × strip in r and tint.g + 2 × shade (one of four) in g. The
    vertex colour marks what each face is: r tinted, g a baked shade, b whether the strip shift applies. One draw
    call carries each house's stucco colour, roof row and shade, and each office's glass colour and style. The old
    house's five random draws are kept in order and the look comes from a third stream, so the rest of the
    scenery stays where it was. `detail` (props ≥ 1) adds soffits, both atlases' normal maps and the stucco's roughness map (the facade
    always has one, for its glass).
    Preview: `src/preview/test-buildings.ts`.
  - Palms (`road/props.ts` `palmTrunk()`, `palmCrown(detail)`; `textures.ts` `bark()`, `frond()`) are one
    InstancedMesh per part per tile. The crown is frond cards folded along the midrib and cut out by the frond
    texture's alpha (alphaTest 0.4, double-sided): 12 live and 5 dead fronds (382 triangles) on High and Ultra, 10 and
    4 (222) when `props < 1`. The frond texture is uploaded as ImageData, not a canvas, so its transparent texels keep
    their colour for the mip-maps. three.js's shadow pass reuses a material's `map` and `alphaTest`, so the shadows
    are frond-shaped with no custom depth material. Trunks lean up to 3.4 degrees; the lean, the crown's yaw and its
    size come from a second random stream, so the rest of the scenery stays where it was.
  - A sea plane sits at y = -0.4.
- **The player's car (`vehicle/PlayerCar.ts`).** Built from the realism preview's modules, which the game now
  depends on (read-only: `src/preview/car.ts` `buildCar`, `cockpit.ts` `buildCockpit`, `hands.ts`
  `buildDriverArms`, `car-wheel.ts` `addWheel`, `spec.ts` `EYE`). `configure({ car, paint, quality, look,
  presentation, nails })` rebuilds only what changed: car id or quality → the exterior (`cabin: 'full'`, no wheels),
  the cockpit (`body: false`, `mirrors: 'env'`) and four wheel groups (hub kit on a steering group, spinning kit
  inside it, placed from `bodyFor(id).AXLE`); paint → the shared paint material's colour; look, presentation or
  nails → the hands. Quality tiers: Low and Medium → 'phone', High and Ultra → 'high'. From the seat the exterior's
  glass, frit and cabin silhouette are hidden (`setOutsideView`). `updateCockpit()` steers the wheel mount
  (`delta × steerRatio`, clamped to ±2.2 rad), the hands follow it, and the tach needle takes the rpm. Build cost in
  SwiftShader: about 0.4 s car, 0.6 s cockpit, 1 s hands (the hands' SDF is meshed at load and cached per
  presentation and quality). `Cockpit.ts` and `Instruments.ts` are the previous look and are no longer used.
  - The steering wheel's tier is a per-car field, `cockpit.ts` Theme `wheelTier` (2026-11-16): `'luxury'` (the premium
    sport wheel: dials, knurled rings, shift lights, the premium centre) on the OC Hypercar only, `'sport'` (the default
    sport wheel, `wheel-sport.ts` `addDefaultSpokes` and the simpler centre) on the GT and the Corsa, `'own'` on the
    Brio and the Vela E; the Scarlatta M1 (the Chad car) sets `'luxury'` with its own trim when it is built.
- **Traffic bodies (`traffic/carModels.ts`).** All seven classes come from `src/preview/traffic.ts`
  `trafficParts(kind, 'phone', { wheels: false })`: `paint` (the body loft and end caps, no colour attribute so the
  instance colour paints it), `glass` (the band), `trim` (vertex-coloured, one shared material and one more
  `InstancedMesh` per class), and `spec` (length, width, wheel radius, track, every axle's z) for the class's
  dimensions and wheel positions. The game keeps its own wheels and lamps. The body material is the preview's
  `M.paint` with a white base, which honours `instanceColor`. The semi is a rig: the loft is a conventional tractor
  (boxy sections, a narrowed 2.2 m hood, glass only over the doors via `glassEnd`, chrome grille and bumper, sun
  visor, a roof fairing in paint, stacks, tanks, frame rails, fifth wheel, west-coast mirrors) placed at the front of
  a 20 m frame, and the 45 ft trailer (box, floor frame, skirts, conspicuity tape, landing gear, door rods, mud flaps,
  underride guard) is trim in that frame; `rig.axles` lists all five axles, so the game instances ten wheels.
  Since W2 (2026-10-16) the trim also carries the body's details, laid on the loft's own section (`traffic.ts`
  `bodyDetails()`, per kind from the `DOORS` table): door mirrors (a pod with a back-facing glass on a stalk; a
  west-coast mirror on two arms on the box truck and the semi), the doors' cut lines as 14 mm dark strips from the
  sill or arch up to the glass, matt black pillars across the glass band (the B-pillar, the rear door's divider),
  door handles, wheel-arch liners (a six-segment tunnel and inboard wall), dark sills between the arches, blank
  licence plates front and back (no text) and an unlit third brake light under the roof's back edge (not on the box
  truck or semi). Still one trim mesh per class: the phone-tier trim the game instances grows from 30–110 to 188–258
  triangles a vehicle (sedan 30 to 212, box truck 110 to 258, semi 498 to 578), and the 49 instanced traffic meshes
  stay 49. The player's door mirror pods and stalks use their own key, `mirrorPaint`: the car's paint without
  shut lines (the shader draws those by position, so the door's line crossed the stalk); `PlayerCar.setPaint` tints
  `paint` and `mirrorPaint` together. That is one more mesh on the player's car.
- **Headlights.** Two narrow soft spotlights (angle 0.20, penumbra 0.88) aimed just above level light traffic and
  walls; the pool on the road is painted: `textures.ts` `beamPool()` on a 12 × 38 m additive strip of 14 rows that
  `PlayerCar` re-lays each frame on the road's height ahead (`path.height`), opacity = beam level × lerp(0.35, 1,
  dark). `Game.weatherTick` fades the beams in with gloom (smoothstep 0.35–0.8).
- **Environment.** The sky shader, PMREM lighting, sun shadows following the car, haze and the far mountain ring
  are unchanged from Ultra. Since 2026-10-15 the sun has a lens flare: a warm glow at the sun and four ghost rings
  down the lens axis, from two canvas textures (`T.flareGlow`, `T.flareGhost`). It is drawn by `Environment` itself,
  not three's `Lensflare` (that one reads the framebuffer back for its occlusion test, which fails on the
  multisampled target High and Ultra render into and left a black square at the sun): `updateFlare()` projects
  `sunDir` through the camera each frame and places five additive planes in a screen-space scene (sizes in shares
  of the screen's height, so they stay round in portrait), and `renderFlare()` draws that scene over the finished
  frame after the composer (so bloom and AO never see it). Strength = daylight × the sun's height × the weather's
  sun factor, so it fades under cloud, goes in rain and fog, and is off at night; it fades as the sun leaves the
  frame. Occlusion: the mountain ring's crest height at the sun's azimuth (`ridgeAltitude`, soft over the sun's
  half-degree disc), a raycast toward the sun every third frame through the roads, the traffic and the terrain's
  instanced props (not its ground; `maxDistance` 400 m, see-through and hidden meshes ignored), and for the
  player's car `PlayerCar.sunBlocked`: the cabin as a box with the glass as openings and the rear-view mirror in
  it, since the real body (180k triangles) is too heavy to raycast. The result blends over 0.3 s. The ring writes
  depth now, so the stars and clouds no longer show through its ridges. The sunset preset's sun now sits at 5.5°
  at azimuth 292° (was 3° at 258°, behind a 6.9° crest, so it never showed): 292° is where the ring's crest is
  lowest in the west (5.1°), and 5.5° keeps daylight at 0.91 (`smoothstep(-0.1, 0.14, alt)`), so the preset stays
  dimmer and warmer than day, which the regression suite's sunset check requires.
- **Corner window.** It's either a 2D heading-up map drawn into a canvas at 10 Hz, or a scissored second render from
  a camera 150 m above the car.
- **A lost WebGL context (`Game.onContextRestore`, 2026-11-16).** iOS drops the context when the app goes to the
  background or memory runs short and hands back an empty one later, sometimes more than once. three re-creates its
  own state (programs, buffers, and every texture with a CPU source: canvas, ImageData, data arrays) on first use,
  but anything only ever drawn on the GPU is gone. Before this, the environment map (`Environment.rebuildEnv`, a PMREM
  of the sky) was rebuilt only when the sky moved, so on a still day it stayed empty after a restore: every lit
  material lost its sky light and reflections, and the cabin drew pure black (about 35% of the seat view) for good.
  The one restore path, `Game.restoreGpu`, runs once per loss (a guard drops a second restored event) and in order:
  the environment map drawn again and any material or uniform holding the old one moved to the new; the scene's
  textures with a source marked `needsUpdate`; the sun's shadow map let go and redrawn; `applyQuality()` (the
  composer and its targets at the current size, the Retro pass kept); the garage's reveal stage rebuilt if open (its
  own PMREM); the sky camera's corner copied at once. Then the registered hooks run.
  - **The hook for other parts:** `const off = game.onContextRestored((n) => { ... })` runs after the game's own
    rebuild (`scene.environment` is already the new map), with the restore's number; `off()` unregisters it. Use it
    for anything drawn on the GPU: a procedural texture rendered by a shader into a target, a reflection probe or
    cube camera, a baked PMREM. Do not add a second `webglcontextrestored` listener. `game.contextRestores` counts
    the restores (for tests).
  - Measured on SwiftShader (640x360, paused): in the seat view Low, Medium and High drew 31-36% pure black after a
    restore on 7a033fa, and every view and tier (chase too) differed from the frame before by about 28 levels a channel
    on average; Retro's toon materials by 0.7. With the restore path: 0.02 to 0.13, inside the 0.02 to 0.28 two settled
    frames differ by, the sky camera's corner too. The render group's check holds it under 2.0 at Low and High.

### Frame rate: the governor, the graphics check, the overlay (SMOOTH, 2026-11-16)

- **The frame-time governor** (`render/governor.ts`, wired in `Game.ts`: govRungs, govLadder, applyGov, adapt).
  Settings' "Adaptive quality (holds 60 fps)" (`settings.adaptive`) is its switch; it replaced the resolution-only
  step. It aims at 60 fps (16.7 ms), or a steady 30 (the frame loop then draws every other display frame, still only
  on requestAnimationFrame) once the whole ladder is down and frames still miss for 3 s, or from the start where the
  graphics check found the device can't hold 60 (`lock30`). Rolling window of 30 frames:
  - a step DOWN after 1 s of window means more than 10 % over the budget (18.3 ms at 60);
  - a step UP after 4 s holding the target (mean within 4 %) with 25 % headroom on the frame's own work (under 12.5
    ms at 60). The work is the frame function's CPU time, because a display locked to 60 Hz shows 16.7 ms intervals
    however light the frame is; GPU time isn't measured yet (the `gpuMs` hook below);
  - one step at a time, a 0.5 s settle after each (the window starts afresh); one or two frames over 250 ms are a
    hitch and skipped, three in a row are load;
  - a step down through a rung whose step up still stands and has held less than 120 s (`quietS`) is a bounce on
    that rung, however late it comes (repair r2: before, only a step down within 10 s counted, so a heavy stretch 20
    to 30 s later, an interchange or a cluster of traffic, never counted, the back-off stayed at 64 s and Bloom came
    on and off every 90 s for ever). Each bounce makes the next step up wait 4x longer (4, 16, 64 s). Bounces are
    forgotten only once a step up has HELD for 120 s: that clock runs only while the last step up stands, never
    during a back-off wait (repair r1: before, the 120 s clock ran during the wait, so a graphics-bound scene popped
    Bloom on and off every 1 to 2 minutes for ever). So a step up either holds 120 s (the bounces clear) or comes
    back down (a bounce): nothing falls between. A rung that bounces twice is blocked
    for 1,200 s (`blockS`, doubling on each further bounce), or until a new ladder (the preset, the mode or the
    world changes: `gov.reset`). Paused, hidden, parked or on foot, or during the graphics check: not judged.
  - **a display or browser cap is not load, but it is never taken on trust** (repair r1, probe in r2): iOS Low Power
    Mode, a battery saver, a throttled iframe or a 50 Hz screen holds every frame at 33.3, 25 or 20 ms however light
    it is, and a graphics chip that holds the game at exactly 30 with light CPU work looks the same. A suspected cap:
    the window's mean within 4 % of one of those intervals (`capPeriod`), its frames within 1.5 ms (or 6 %) of each
    other, the work under half the interval, and this device has never shown 10 frames in a row faster than 0.9 of
    it (`capSeen`; every drawn frame counts: the menu, a pause, a venue; and the graphics check's rounds and earlier
    visits, below). Then the governor PROBES: the whole ladder down at once ("Checking for a 30 fps cap, all steps
    down"), judged for 1 s once its window is full (about 2.5 s in all). Frames faster than 0.85 of the interval
    prove load: the ladder goes back to where it was ("Not a display cap, steps back") and walks down as usual.
    The same frames: a cap; the probe is undone (no net step, the effects as before: "Display capped at 30 fps,
    steps back") and the governor judges against it (`gov.capMs`): no steps down, no 30 <-> 60 cycling. Settings
    and the overlay say "display capped at 30 fps" only after a probe confirmed it; while one runs they say "frames
    steady at 30 fps: checking for a display cap". It lifts when frames get faster or the work heavy. Detection runs
    only at the 60 target (at 30 the game paces its own frames).
  - **what the display has shown is kept per device** (`tsu.display`, `settings.ts loadDisplay/saveDisplay`): the
    fastest 10-frame mean drawn and the cap a probe confirmed. The governor is seeded from it and from the saved
    graphics check's rounds (`Game.seedDisplay`: any round faster than 0.9 of a cap's interval rules that cap out),
    so a device seen faster never probes, and one with a confirmed cap judges against it without a new probe.
  - The probe's cost: for about 2.5 s, once per device (then `tsu.display` remembers the answer), the whole ladder is
    down: a shorter draw distance, smaller shadows, no AO, MSAA or bloom, and the floor resolution; scenery
    changes only for what is built in those seconds. A player on a capped display sees one such dip.
  - Limit (until a GPU timer feeds `gpuMs`): a chip that holds 30 even with the whole ladder down is, to the probe, a
    cap; it keeps the preset in full at 30, which is what it would get anyway (nothing on the ladder made it
    faster). A device whose cap was confirmed and which later showed faster frames (Low Power Mode turned off, then
    on again) has its cap ruled out by those frames: it walks the ladder down to 30 and climbs back up at the 30
    target (the frames are 30 throughout).
  - a try at 60 from the top of the ladder (after `back60S` at 30) that misses with light work goes straight back to
    30 without walking the ladder (the frames were 30 either way).
- **The ladder** (costliest first, smallest visible loss first; only the rungs the preset has): AO off → shadow map
  one size down (4096→2048, 2048→1024, 1024→512) → MSAA off (no FXAA: none) → bloom off → draw distance −20 % →
  scenery density −25 % (tiles built from then on; nothing is rebuilt) → render scale in 5 % steps. Up is the
  reverse. Ultra has 11 rungs, High 10, Medium 13, Low 12 (Low has no shadows or post). There is no traffic step.
- **The traffic is the same in every look** (2026-12-22, `Traffic.ts` `TRAFFIC_REACH`, 1,600 m): which cars are made, kept, thinned
  or put in the road never depends on the preset, the draw distance or a step-down. It came from the draw distance before (855 m in
  Retro Low, 2,280 m in Ultra), so the same drive met different cars. `Traffic.drawReach` is what the look draws of them. A car made
  in the distance (1,152 m or more ahead) comes up to its size over 1.2 s of picture time. Checks: `tests/traffic-reach.mjs`
  (Node), `tests/ultra-addon-page.mjs --only=trace` (the page).
- **The floors** (`settings.ts GOV_FLOOR`): the render scale is a share of the preset's own resolution on this screen
  (its clamped pixel ratio), never under 0.75 on High and Ultra, 0.5 on Low and Medium, and never under 0.5 device
  pixels per CSS pixel. Retro keeps its own fixed picture (no ladder). Reduced motion isn't touched.
- **The live preset.** Roads and Terrain hold `Game.live`, a copy of the preset the governor edits in place (draw
  distance, scenery), so a step needs no rebuild. MSAA off sets the composer targets' samples to 0 and disposes them
  (three reallocates them on the next frame); AO and bloom are their passes' `enabled`.
- **The hooks for the SMOOTH CORE lane.** `gov.tick(intervalMs, workMs, gpuMs)`: a GPU timer query's time, when there
  is one, counts toward the headroom. Each rung is one entry in `Game.govRungs` and one case in `Game.applyGov`, so an
  effect with cost levels (shadow update rate, half-resolution effects, far LODs) adds rungs there, in its place in
  the order, and the governor steps them like the rest. `Game.injectMs` adds artificial work to every frame (tests).
- **The graphics check** (`Game.benchmark`, `App.tsx runBench`): on a device's first run (nothing saved, the player
  hasn't chosen a preset; never on its own in an automated browser unless `?bench=1`), a card on the menu with Skip;
  Settings > "Run graphics check" runs it again. It draws the menu's freeway drive with each preset's effects and
  resolution in turn (Ultra, Ultra at 75 %, High, High at 75 %, Medium, Low; 0.25 s to settle, 0.65 s measured) and
  stops at the first that holds 60 (mean within 10 % of 16.7 ms, at most a tenth of frames slow); if none does, the
  costliest that holds 30. The world isn't rebuilt for it (draw distance and scenery stay the menu's). The pick is
  saved as `tsu.bench` (`settings.ts saveBench`): the preset, its starting render scale and the target, and each
  round's interval, work and slow share. The start scale applies only while Adaptive quality runs the preset and only
  when the check chose it (repair r1): Adaptive off, or the player's own choice (`qualityChosen`), renders the preset
  at full resolution, and Settings and the overlay say "starts at 75% resolution (graphics check)" when it applies.
  A 30 pick sets `gov.lock30` before the ladder's reset, so the 30 target holds from the first frame. If every round
  sits at a display cap with light work the result is `inconclusive` (the player's preset stays, no start scale,
  never a 30 lock) and the toast says the frames sat at 30 fps in every round, so the check couldn't tell (it only
  infers a cap). It becomes the Graphics preset unless the player chose one (`settings.qualityChosen`, set by
  Settings' Graphics buttons); a Settings run is the player asking, so its pick applies. Skip on the first run saves a
  `skipped` record so it doesn't ask again. On real hardware it takes about 5.4 s plus shader compiles; on SwiftShader
  here it took 106 and 121 s.
- **The overlay** (`ui/PerfOverlay.tsx`; Settings "Show performance", off by default, or `?perf` for one visit): fps
  over the last 60 frames, the 1 % low (99th-percentile interval over the last 240), a frame-time graph against the
  60 and 30 lines, the last frame's interval and work, the main view's draw calls and triangles (every pass of the
  frame counted together: `info.autoReset` is off around the main render only), the pixel ratio, the label ("Ultra ·
  auto") and the governor's level and last action ("MSAA off: frame 22 ms · 4 s ago"; shown only while the governor
  runs). Every drawn frame feeds its ring (`gov.record`), governor on or off, so it shows real fps with Adaptive off,
  on Retro and during the check. It reads `Game.perf` four times a second; it never takes a tap; it is a plain
  `role="group"` (not a live region, so screen readers aren't sent its updates). Top right on a desktop, at 38 % down on an upright phone.
- **The warm-up** (`Game.warmUp`, 2026-11-24; owner: "have everything set and working smoothly before the game starts
  playing ultra"). On the presets with post (High and Ultra; Low, Medium and Retro skip it, so their start is
  unchanged) everything the first seconds draw is prepared behind the loading screen before control is handed over:
  the environment map for the run's sky (`Environment.flushEnv`); every texture the scene's materials hold
  (`renderer.initTexture`, hidden parts too: the cockpit from outside, a traffic class not on the road yet); every
  material's program (`compileAsync`, parallel where the browser has KHR_parallel_shader_compile) compiled for the
  composer's linear half-float target (three keys a program on its output's tone mapping and colour space, so a compile
  for the screen would be the wrong variant); then one hidden frame from every camera View cycles to (cockpit, hood,
  chase, free, cinematic; the menu only its film camera), each finished on the GPU with a one-pixel read. That last
  step is the one that matters most: the measured stall was not a shader compile but the first draws (a live mirror's
  render target and the buffers for everything behind the car that the forward view never drew, and the GPU's
  pipeline for each new draw state, which browsers build at the first draw). The frame loop draws nothing during a
  warm-up (`warming`), the governor doesn't see the gap (`lastDrawn = 0`), and warm-ups run one at a time
  (`warmChain`). Where it runs: the boot (into the menu), every run's start (after the prebuild), a preset switch
  mid-drive (`prepareSwitch`: a "Preparing Ultra" sheet over the pause screen until it's ready), a preset switch on
  the menu (quietly), and each graphics-check round before it is measured (so the check measures frames, not
  compiles). `Game.warmLog` holds the last one (why, ms, programs before and after, textures, views).
- **The phone's graphics-memory budget** (`render/budget.ts`, 2026-11-24; the owner's iPhone died on a mid-drive switch
  to Ultra on v32: the page's process was killed, the Claude viewer showed "Something went wrong" and reloaded it).
  iOS kills a page that crosses its memory limit with no event; the limit isn't published. The working heuristic: stay
  well under about 1 GB for the whole page, so GPU allocations under about 300-400 MB on a 6 GB iPhone. What a page
  asks of the GPU is counted by `tests/gpu-mem.mjs` (an init script that wraps the WebGL calls: texture levels, a whole
  mip chain at generateMipmap, renderbuffers times their samples, buffers, deletes; plus the drawing buffer at the
  canvas's size: colour + depth, x4 samples and a resolve when antialiased, and the compositor's copy). It is a model:
  drivers round up and keep caches, and iOS also counts the canvases the textures were painted from.
  - A fast start can leave car pictures queued behind the main menu. `Game.start` clears the requests and
    releases any unfinished showroom stage as soon as its shaders finish compiling. Otherwise the drive's
    camera warm-up can build a whole showroom, with its own environment map, between two road views.
    Finished 2D pictures stay cached. Mounting a card again requests any missing picture.
  - Measured at 393x852 CSS px, DPR 3 (SwiftShader, the model's MB), Retro Low -> drive -> Ultra mid-drive: v31 604 MB
    peak, v32 616 MB (then 681 and 741 on the 2nd and 3rd round trips; Retro Low after each 353, 415, 474 MB from 146);
    start on Ultra 644 MB. Where it went: the composer's two 4x MSAA half-float targets with depth (112 bytes a pixel at
    786x1704: 150 MB), the 4096 shadow map (RGBA8 + depth: 128 MB), the canvas's own 4x MSAA buffer (51 MB, never seen
    on High, Ultra or Retro), about 240 MB of textures, and Retro's targets still alive under Ultra's. The leaks:
    `EffectComposer.dispose` frees only its two buffers (the bloom chain and GTAO's targets stayed), and every texture
    only Ultra used stayed uploaded.
  - What the game does now. `applyQuality` frees first (`disposeComposer`: every pass's own targets too; the Retro
    pass's target when Retro goes), then builds; three allocates the new targets and textures at their first use, so
    the two presets are never on the GPU together. After the rebuild it disposes every texture the old scene held (and
    the last warm-up uploaded) that the new scene, as it will be drawn (after the style is attached), doesn't hold. The
    composer's second buffer has no MSAA and no depth (`draw` swaps the buffers back after each frame so the scene is
    always drawn into the first); GTAO's AO/denoise targets and the bloom chain have no depth buffers (desktop too).
  - Phone caps (`deviceClass`: iOS, or a coarse pointer on a screen under 600 px; `?device=phone|desktop` forces it;
    `capPreset` applies them to High and Ultra only, through `Game.preset()`): pixel ratio 2 -> 1.5; shadow map 4096 ->
    2048; procedural textures at most 1024; the building atlases without normal and roughness maps (`leanTextures`);
    and the canvas made without its own MSAA (`antialias: false`; standard Low and Medium, internal presets now, lose
    their edge smoothing). Bloom isn't capped (UnrealBloomPass already works at half resolution). Settings' Ultra line
    says so on a phone. After: Ultra mid-drive 299 MB peak (286 on later rounds), Retro Low back to 111-117 MB from 111;
    start on Ultra 334 MB peak. The phone group's check holds the peak under 350 MB and the return within 12 MB.
  - The phone's warm-up is staged: its yields wait for a display frame, textures go up four at a time, and only those of
    visible parts (a View's hidden frame uploads what that View shows).
  - The crash-loop breaker: on a phone a High or Ultra warm-up saves a mark (`tsu.gpuRisk`), cleared after 30 frames
    over 15 s of drawing (`Game.riskTick`) or when the preset leaves for one without post. A page that boots and finds a
    mark under 30 minutes old with High or Ultra saved starts on Retro Low (saved) and says why (App).
  - A lost context is never answered with a reload. On a phone on High or Ultra (page visible: a background loss is the
    app going away, not memory), or anywhere during a warm-up, `onContextLost` switches to Retro Low as Settings does
    (`GameEvents.settings`), so the restore makes Retro's resources only; the "Graphics reset" panel (now on top of the
    pause screen and the Preparing sheet) says why and stays until Resume.
- **Driving or menu: one answer** (2026-12-22, the owner's frozen iPhone on v96). `Game.stage` ('menu', 'playing',
  'paused', 'over', 'foot') is worked out from the game's own state and told to the App by `GameEvents.stage`, at every
  transition and at the top of every frame. The App never sets its screen itself (only 'loading' until `init` is done); a
  one-second check in `App.tsx` corrects a mismatch with a console warning, and `tests/ultra-loss.mjs` fails if it ever
  has to. New code that starts, ends, pauses or leaves a drive changes the game's state and calls `publish()`.
  - The lost context is `Game.context3D`: 'ok', 'lost', 'stuck' (not back after `GFX_WAIT_MS`, 6 s: the card's one button
    reloads the page) or 'back' (a note to read). The card's button calls `resumeGraphics()`, which resumes a drive and
    leaves the menu and an end card alone. A loss inside a start (`prepareRun`) prepares the same start again once it is
    back; a start that throws goes to the menu with a toast.
  - Never await three's `compileAsync` where the player waits: it never settles after a loss (`Game.compiled` does).
    Whatever hides objects for a pass must put them back in a `finally`: a loss can throw out of any draw.
  - The phone's memory since then: MSAA 2x (was 4x), a 16-bit depth buffer for the sun's map, roughness maps in two
    channels, the showroom's maps freed after the menu's pictures, the freeway's textures off the GPU while the streets
    stand alone (`trimTextures`, back one a frame from the ramp: `reloadAway`), and the walking pages at the drive's caps.
    After a loss, a killed page or the driver's own out-of-memory error, `markLean()` makes Ultra lighter on that phone
    for 14 days (`PHONE_LEAN`). The phone's ladder takes the resolution first, in one step, and frees what it turns off.
  - The breaker's mark carries `left` (`leaveGpuRisk`, on pagehide, pageshow and visibilitychange): a page the player closed,
    reloaded or left for another app says nothing about memory, so the next boot stays on Ultra, not lighter, with no note.
    Only a page that died in front of the player counts. A test of a killed page must crash it (`killed` in
    `tests/ultra-loss.mjs`), not reload it.
  - A step into or out of the car (`CabinStep`) goes on without being drawn while the drive's context is lost (`frame`), so
    the player always arrives on foot or in the seat, where the card is. The walking page's own lost context is noted on its
    host (`data-lost`), and `checkWalk` puts the player in the seat when that page can no longer finish its half.
  - `Game.testHold`: a test that sets `paused` by hand to hold the world and keep the driving screen sets this first.
- **The loading bar is real progress now** (`GameEvents.loading(on, text, progress)`; App `.loadbar.det`): the prebuild
  counts chunks and tiles built against what is still wanted (`Roads.pending`, `Terrain.left`), the warm-up its
  textures, compile and views. Without a progress value the bar runs on its own as before.
- **The graphics check and a chosen preset.** Picking a preset while the first-run check runs stops the check
  (`stopBench`; its pick would not apply anyway), and starting a run stops it before the prebuild, with the player's
  preset back in force, so the warm-up prepares the right one (before, the check's round, "Trying High at 75%", stayed
  in force behind the loading screen and the check put Ultra back on the run's first frames: a new composer and its
  targets mid-drive).
- **The environment map keeps one PMREM generator** (`Environment.rebuildEnv`): a new generator per rebuild, and the
  background-box material three makes and disposes in each `fromScene`, compiled two programs (SphericalGaussianBlur,
  PMREM.Background) on a driven frame at every sky change, on every preset. The generator keeps its blur material and
  `pmKeep` (a twin of the box's material, same program key) keeps the other program cached.
- **Frame pacing basics, checked:** one requestAnimationFrame loop (the venues stop it); the simulation runs on the
  fixed 1/120 s step with render interpolation (`acc / DT` into car.update and traffic.render), as before.

## UI

- `src/ui/styles.css` is the "Chrome noir" stylesheet: every colour, font and gradient is a token at the top
  (`--void`, `--night`, `--volt`, `--mag`, `--chrome`, `--f-display`, `--f-ui`, `--f-mono`, …). The fonts load from
  Google Fonts through the link in `index.html` and in `scripts/single-file.mjs`; keep the two in step.
- The menu is `.overlay.menu > .menu-col` with a `.row.dock` that is `position: sticky; bottom: 0` (the Drive
  button stays reachable while the column scrolls), and `.menu-aside` fixed to the viewport on wide screens. Panels
  (`.panel`) have a sticky last `.row` as their footer. Every `.overlay` sets `scroll-padding-bottom`, so anything
  scrolled into view (by a tap, a tab, or Playwright) lands above those footers.
- The column's slide-in animates its children, not the column: a transform on the column would make the fixed
  aside position itself relative to the column.
- `tools/ui-shots.mjs` captures the 13 screens and waits for entrance animations to finish before each shot; in
  SwiftShader the first frames after load take seconds (shader compilation), which delays the animations' start.
- **The Garage** (`src/ui/garage/`, 2026-12-27; the decided design is `control/garage-2026-12-27/design/direction.md`). One
  collector's card (`Frame.tsx`) for every car, body and colour, on one of four stocks; foil means it is yours.
  - `badges.ts` is the one badge rule: a case item wears the tier of the cases' own table (`ultra/rules.ts`), everything
    else goes by how it becomes yours. The guide ("What the badges mean") prints the same lines. Two are the owner's own
    calls (2026-12-28): a pack's car (the Rovente) is Ultra and the OC Vespera is Epic. Neither is a case item, so these are
    the Garage's badge only: `rules.ts` (POOL, ODDS, prices) and `Rarity.tsx` do not read `badges.ts`.
  - `CarCards.tsx`: the rail (a tab list) and the cards, a scroll-snap track. `entriesOf()` is the order: by rarity, the
    lowest rank first and the rarest last (`badges.ts` `byRank`, owner 2026-12-28), and within a rank as before:
    `garageCars` (by speed), each body right after its donor (`oc_vespera` after `rossini-corsa`). The owner's studies, which
    have no rank, stay last in the private build. The menu's row of cars (`App.tsx` `MenuCars`) is not this list: it still
    goes by speed, the car you drive first.
    One live car, on the card in the middle; the others are pictures. A card's Drive drives what the card shows.
  - `Paint.tsx` and `colors.ts`: `coloursOf()` lists a car's paints, the Founders finishes and the wraps with whose they are
    and how they open. A colour that isn't yours is only tried on (component state); nothing is written.
  - `landing.ts`: another page says which card or colour the Garage opens on, and the Garage leaves its own there when it
    goes to the Store or Rewards. A `RewardRoute` with `to` makes Rewards' Back go straight to the page that opened it.
  - `garage.css` hangs on `#gx`, `#gx-head` and `#gx-guide`, each named twice and started from `all: revert`, so no older
    menu rule reaches in; the shared progress widgets (`.car-slot`) keep their own CSS. A container of 620 px and up puts
    the window at the left and the facts at the right.
  - `tests/garage-routes.mjs` checks every way in and back, the badges, trying a colour on, and the Vespera on and off.

## Simulation

- Fixed 120 Hz physics with an accumulator and interpolation.
- **`CarPhysics.step(dt, controls, path, net)`** (the model is specified and measured in `PROJECT_OC_DYNAMICS.md`).
  - A single-track (bicycle) body with longitudinal and lateral load transfer and tyre load sensitivity
    (`SPEC.track`, `rollF`, `loadSens`, `h`), one combined-slip tyre law for both axles (a friction circle in
    normalised slip with a falloff past the peak that grows with the handling slider), and a wheel-speed state per
    axle (`wF`, `wR`; slip ratios `kF`, `kR`) updated by a linearised backward-Euler step in two substeps. The body
    receives the force the implicit step solved for, so the wheel and the body exchange the same impulse.
  - At parking speeds, rear axle lateral velocity is `vy - SPEC.b * r`. Ease the velocity vector towards
    rolling along the steered arc, removing the perpendicular component. The correction fades out by 6 m/s
    and is off with the handbrake. The drift tests integrate a second of rear scrub in both directions.
  - ABS (`absP.f/r`) and traction control (`tcM`) are dead-beat slip-ratio controllers on those states: each substep
    they set the brake pressure / drive torque that lands the axle on a target slip given in normalised slip (so it
    follows the road's grip and the axle's load); ABS dumps at once and re-applies at 8/s. A value under 0.95 is the
    warning light. The switches `abs` / `tc` exist for the harness; the game never turns them off. In a held drift
    (counter-steer, the handbrake flick, or the throttle past the arcade profiles) the TC's target lifts out of reach
    and the stability control backs off.
  - The drivetrain reflects the engine's inertia to the driven axle through the gearing; the tach reads the wheel, so
    wheelspin flares it. The handbrake goes with the clutch in (the clutch kick): the rear locks on its own inertia,
    the engine revs free, and the clutch comes back over 0.25 s after the pull; the automatic holds its gear meanwhile.
  - The hypercar's interfaces: `ext.fx` (a body force, Cold Thrust) and `ext.fz` (a load pressed onto the axles 45/55,
    Ground Lock) are the caller's to write every step; `driveFront`, `vector` (torque vectoring on the rear), `hop()`
    and the `airborne` state (a scripted parabola bound to the road, `altitude` for the car's mesh, a `'land'` impact).
    Every optional `CarDef` field is copied by `applyCar` with a default that changes nothing for the earnable cars.
  - **Driving profiles** (hypercar M4, Settings): Arcade, Sport and Simulation are named points on the handling slider
    (0.15, 0.5, 0.9; `PROFILES`, `profileOf`, `customLine` in `settings.ts`). The slider value (`Settings.handling`,
    read by `CarPhysics.handling`) stays the only saved value, so older saves load as they were; any other value reads
    Custom. A new player starts in Arcade (0.15; the default was 0.35 before the profiles, which a save made then
    still holds and Settings shows as Custom). The profiles change no physics: every term is the dynamics model's
    function of `h` (`PROJECT_OC_DYNAMICS.md` §3.9).
  - Nothing in the step depends on the step size (exact exponentials for every filter, the velocity turned through
    the step's yaw exactly, the implicit wheel update). `tests/dynamics.mjs` runs the whole matrix at 120 and 240 Hz.
  - Allocation: the step holds no object, array or closure of its own (the tyre law writes into module-level records,
    the walls and the traffic contacts into preallocated buffers). What remains is the JIT's: V8 boxes the double
    arguments of the calls it does not inline into `step` (`tyre`, `loadMu`, `steerLock`, `maxDelta`; seen with
    `--trace-turbo-inlining`), measured at 80-180 B per step in optimised code after warm-up (the parent commit's step:
    3-180 B), about 10-20 KB/s at 120 Hz, a minor GC every couple of minutes; in the first second, while the function
    is still interpreted, 1-2 KB per step. Measured in Node 22 with `--expose-gc`, `heapUsed` over 20,000 steps after
    1.2 M warm-up steps, a semi-space large enough that no scavenge fell in the window.
  - After moving, the car is projected onto the current path for s, d, height and grade. It then collides with
    barrier segments from `net.wallsNear`. In the air (a hop) the pose is taken from the road directly and
    `Game.trackPath()` is skipped.
- **`Game.trackPath()`.**
  - If the car is outside its path's lanes (or every fourth step anyway), it scores the surfaces under the car. The
    score rewards being inside a path's lanes, heading alignment, the current path (stickiness), and the route's
    next path. The car switches to the best one.
  - This is how you go onto ramps, off them, and through Y junctions. No scripted hand-offs.
- **Traffic (`traffic/Traffic.ts`).**
  - Cars live on freeway carriageways within view. Each carriageway is its own queue: IDM gaps, signalled lane
    changes with gap checks, yielding to a fast player.
  - At a freeway's end a car carries on into `next`; otherwise it despawns.
  - Collisions are oriented boxes in world space, within 2.5 m of height, so they work across roads and at
    junctions. The player's box is swept over the step (`traffic/contact.ts`, pure, no three.js): the first
    sub-position that overlaps is the contact and its normal is the axis the approach came along, so a rear-end at
    120 m/s reads as a rear-end (100 % of the closing speed along the nose at every offset up to 1.6 m) rather than
    a sideways rub, and ends a Speed Survival run. `collide()` fills a preallocated buffer and returns a count; a car
    below the player's altitude (a hop) is skipped.
  - Past 80 mph (2026-12-20, `LINE` and `FULL` in `Physics.ts`; all of it fades in from 36 to 50 m/s, is zero below,
    scales with the profile's assist and is off in Simulation). Full lock is the wheel angle of the steady turn that
    uses `FULL.share` of the car's own lateral grip at that speed (`fastLock()`: axle loads with downforce, load
    sensitivity, the weaker axle, the ESC's sideways bleed, capped at `FULL.cap` g). The ESC's yaw target there is
    `(wheel angle / full lock) · g / v`. With the stick near centre the line assist adds a wheel angle that follows
    the road's curvature (`roadK`, up to `LINE.road` g) and closes the angle between the car's course and the road
    (`LINE.tau`, up to `LINE.g` g); it fades with the stick (against the stick `LINE.s0` to `LINE.s1`; with the stick linearly to zero at full stick
    and capped at `LINE.same` of full lock, so the wheel angle never falls as the stick rises), with a large heading
    error and with the handbrake, and
    the autopilot switches it off (`Controls.noLine`). `node tests/max-heat-bench.mjs --check` (Node, 20 s) holds
    the bounds; `tests/max-heat.mjs` runs the same scenarios, the chase camera and a Heat 5 run in the game;
    `control/physics/max-heat-2026-12-20/README.md` has the reasoning and numbers.
  - The dynamics harness: `node tests/dynamics.mjs` (about 15 s, no browser) bundles the physics with esbuild and
    writes `tests/out/dynamics-report.md`: the control table against the parent commit, brakes/TC, the drift
    scenarios, the stability runs, the swept contact and the 120/240 Hz comparison. It exits non-zero on a failed
    bound. `tests/out/` is gitignored: the report is regenerated by every run, and the committed record of the numbers
    is `PROJECT_OC_DYNAMICS.md` §11.
  - Spawning is deterministic for a seed, at cars per km per lane. It happens beyond 72% of the view distance, so
    nothing pops in close.
- **Autopilot** (the menu demo, and the test driver).
  - Pure pursuit on whichever road it means to be on.
  - Lane choice for gaps and for the next exit.
  - Curve speed √(7.5 / k).
  - Gap control by closing speed.

## Modes and scoring

Two modes (owner, 2026-11-08: "only stick to free drive and try to stay over 100mph"): `Mode` is `'free' | 'survival'`.
Races and Time Trial were removed with all their code (`race.ts`, the AI racers in `Traffic`, the countdown, the race
and Time Trial HUD, results and bests). `settings.modeOf()` reads any other saved or passed mode (an older `'race'` or
`'time'`) as Free Drive; `Game.start()` runs it. `readSettings()` drops an older save's `mode` and `course` keys, and
`profile.migrate()` drops `racesWon`. Old `tsu.best.time`, `tsu.race.<course>` and the `time` and `race` lists in
`tsu.runs.v1` stay on the device unread.

- **Free Drive.** Start on any of 12 carriageway points. Navigate anywhere.
- **Speed Survival.**
  - Score is distance times a speed band (×1 at 100 mph, more above), times a streak multiplier of up to ×3 after
    60 s over 100 mph.
  - Clean passes score 100 and near misses (gap under 0.9 m) score 250, times a combo of up to ×8.
  - Each car scores once. Cars under 10 m/s don't score. Nothing scores while wrong-way.
  - Hitting a wall above 3 m/s, or any contact, resets the streak.
  - A crash ends the run: a car above 7 m/s, or a wall above 17 m/s.
- **Runs.** Stored per mode, top ten, in `localStorage` under `tsu.runs.v1`. Always labelled local.

## Testing hooks

- `window.__game` exposes:
  - `fastForward(seconds, controls, cruise)`: runs the simulation without rendering; cruise > 0 drives with the
    autopilot.
  - `navigateTo(label)` sets a route.
  - `stats` returns the path, position, speed, roads and tiles built, path switches, freeways visited and the route.
  - `frames` counts rendered frames.
- `window.__store` (while the Store panel is open) exposes `open(sku)` (that item's checkout), `preview(sku)` (any
  item's checkout with paying switched off, for the club's terms) and `close()`.
- A test that reloads or kills its page opens it over http (`tests/serve-page.mjs`), never as file://: headless Chromium can hand a
  file:// page an empty storage afterwards, everything saved gone (v116 too, 2026-12-27). Over http no save was lost.
- A run's records when the phone throws a hidden page away: `Game.holdScores` files them as the page is hidden, one entry per run,
  replaced when the run ends (`tests/hidden-records.mjs`).
- Playwright runs headless Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader`. Tests use
  `fastForward` for distance (about 25× real time) and real frames only where rendering is the point.
- In this sandbox SwiftShader draws Low at about 1.6–2.3 fps (at 320×180 as at 640×360, so it's limited by geometry,
  not pixels), Medium at 0.3–0.7 fps, and High and Ultra at about 0.3 fps once warm. The first frames after a switch
  to High or Ultra take minutes. None of this says anything about a phone.

## The regression suite (`npm test`)

- `tests/regression.mjs` drives the built `dist/top-speed-ultra.html` through `window.__game` and prints PASS or FAIL
  with the numbers each check saw. Run `npm run build` first. It takes about 10 minutes here.
- Groups: `boot`, `interchanges`, `survival`, `modes`, `abilities`, `progression`, `render`, `phone`, `nav-hud` (the
  driving HUD with a destination set, phone at DPR 3 and desktop), `launch`, `store`, `store-live`, `venues`,
  `venues-trips` (three Lot 57 round trips and the memory after each), `economy`, `economy-venue` and `economy-phone`
  (progress.ts in the real game, Vega & Vinnie's membership and passport, and the frames at 390 x 844; the logic alone
  is `npm run test:progress`). Run some with
  `npm test -- --only=modes,survival`. Add `--slow` to render the High and Ultra presets too.
- `GAME_HTML=path/to/top-speed-ultra.html npm test` tests another build, such as an older commit's.
- `SUITE_HANDLING=0.9 npm test` drives every group at that handling value (Arcade 0.15, Sport 0.5, Simulation 0.9).
  Without it the suite drives at 0.35, the value its checks were tuned at. The survival and race groups run the OC
  Hypercar's race tune too, and check that the run drove at the suite's value.
- Every group opens a fresh browser context, so each starts with an empty profile. Screenshots go to `tests/out/`
  (git-ignored).
- A page gets up to 5 minutes (`BOOT_MS`) to reach the main menu. That's about 13 s on a quiet machine, but other
  passes' renders and builds share these 4 cores, and under that load a boot has taken more than 2 minutes. The boot
  check prints the real time.
- Free Drive and Speed Survival seed their traffic at random. The suite puts the car back on its mark and seeds the
  traffic (`traffic.reseed(n)` and `fill()`), so every run is the same drive. The autopilot isn't a perfect driver:
  in Heavy traffic it crashed in 2 of 12 seeded two-minute Survival runs. Since hypercar M4 it lifts the throttle in a
  slide (from 1.4° of body slip, nearly off by 3.4°): in Simulation, 0.85 throttle out of a slow-down stepped the tail
  out of torquey cars and walked them across a lane.

## Game systems added after the network

- **`profile.ts`.** `ProfileBook.add()` takes small increments (time, distance, passes, freeways, interchanges) and
  returns level-ups and unlocks. It saves when there's something worth saving. `choose` handles the garage; `reward`
  pays story jobs. Migration lives in `migrate()`. Cars are no longer bought or sold (`buy` and `sell` only answer why
  not): `setEarnedCars()` puts the cars progress has opened (the miles' cars, the earned OC Hypercar) into the garage,
  outside the slot count, and keeps them through a store sync (`setStoreCars`). The credits are shown as "cash".
- **`progress.ts` (the economy, 2026-11-22).** Pure logic with no run-time imports, so `tests/progress.mjs` loads it in
  plain Node. `Progress` (saved as `tsu.progress`, versioned, `migrate()`) holds the active miles, Road Points, the
  Hypercar's `earnedAt`, the venue passports, the memberships and cash cosmetics, today's goals, the streak and the
  weekly challenge. The game feeds it `tick(dt, {mps, paid, driving, auto, wrongWay, controls, tier})` each simulation
  step (`Game.simulate`) and the venue page's `passport()` hook once a second (`Game.startFootPoll`); it reads it for
  the garage (`carGate`), the widgets (`founders()`, `goals()`, `stampList()`) and the result's line. Cash goes through
  a `Wallet` (the profile's credits). Events (`carUnlock`, `hypercar`, `goal`, `stamp`, `ladder`, `break`, ...) become
  toasts (`Game.onProgress`; in a venue, the passport card's message line). "Active" = unpaused, above 40 mph, driven
  by you (not Auto-drive, not the attract drive, not the wrong way) and a control input in the last 30 s of simulation
  time (steering, braking, the handbrake, or a change of throttle; a pedal held flat does not count). Under the OC
  Hypercar's Free Drive earnings cap the miles, points and speed bonus use the capped speed (`paid`). The tunables are
  constants at the top of the file. UI: `src/ui/progress.tsx` and `progress.css` (menu widget, garage gate, goals,
  passport card, membership, run line) and `src/ui/progressVenue.ts` (the passport card inside a venue, plain DOM with
  inline styles because the game's stylesheets are off while a venue is up). The venues' `passport()` hooks are in
  `src/onfoot/main.ts` and `src/onfoot/venues/sportsbar/main.ts`.
- **`drivers.ts`.** `DRIVERS` (looks only since 2026-12-06: no driver or character carries an ability), `ABILITIES`,
  `lookFor()`, which gives the cockpit's cosmetic look, and `Effects`, the three abilities' timers (no cooldown).
- **`pickups.ts`** (2026-12-06). Pursuit's pickups, the only source of the abilities: tokens over a freeway lane
  ahead, placed by `Pickups.tick` from `Game.pursuitTick` and drawn by `Pickups.frame` (at most 3, two draw calls
  each). Spacing by when each comes along (`PICKUP.every`, kept inside `PICKUP.gap`), clear of ramp gores
  (`byJunction`), other roads (`onOtherRoad`) and cars (`laneBusy`, and `carOn` takes one off the road). One held at a
  time (`Game.held`; a second driven through stays on the road); the round key or F uses it (`Game.tryAbility`).
  Free Drive has none. Test hooks: `placeAhead`, `log`, `stats`, `why`, `Game.holdItem`.
  - Clear Path sets `Traffic.scale = 0.65` (fewer spawns), `Traffic.thin()` (out of view only) and
    `Traffic.makeWay()` (gap-checked lane changes).
  - Focus Time steps traffic with `dt × 0.7`.
  - Locked In multiplies grip by 1.3.
  - `PlayerCar.setLook()` and `setPose('wave' | 'watch' | 'knee' | null)` handle the hands: Clear Path waves the left
    hand at the window for 1.6 s, Focus Time brings the left wrist up for a 0.9 s watch check, Locked In rests the
    right hand on the console for its duration.
- **`pursuitIntro.ts`** (2026-12-07). Pursuit's intro: the timings (`INTRO`), the patrol car's gap (`copGap`) and the
  two shots' cameras per orientation (`introCam`). `Game.start(mode, start, diff, { intro: true })` (App's `drive()`
  passes it; the suite's own starts don't) plans it: the two shots on the session's first Pursuit run, a half-second
  wash of the lights over the HUD after that, one still under reduced motion.
  - The run is made before it plays and nothing is stepped until control. `Game.introStep` runs in place of the
    simulation: the player's car is put back along its road with `phys.placeAt` and brought up to its start; the
    traffic is drawn back with it (`Traffic.rewind`, drawing only); the patrol car is `Traffic.setGhost`, drawn only,
    never in `cars`. `endIntro` places the car with the arguments `start()` used. `introSnap` before and after is the
    check that the run is the same.
  - Any key, tap or click ends it (`introSkip`, capture on the window, the event swallowed); so do a pause,
    `fastForward` and a new start. `updateCamera` calls `introCamera` over the driving camera it has just worked out.
  - UI: `GameEvents.intro(phase)`, `.app[data-intro]` and `.pintro` in `styles.css` (the HUD, top bar, corner and touch
    controls wait, then fade in). Sound: `AudioEngine.siren()`, made from oscillators.
  - Test hooks: `introState`, `introLog`, `introHold(t)`, `introFrame()`, `introForget()`, `skipIntro()`. The suite's
    `drive()` helper ends the intro unless asked to keep it. Frames: `tests/pursuit-intro-shoot.mjs`, strips:
    `tests/pursuit-intro-strips.py`.
- **`audio/Score.ts`** (2026-12-07). Pursuit's music, the owner's two tracks (`owner-refs/audio/pursuit-music-2026-12-07/`),
  as 119 s loops in `src/game/audio/music/` (made by `tools/pursuit-music.py`: the seam is cross-faded into the file,
  96 kbps AAC). They live in the `pursuitTracks` chunk, imported on a Pursuit run's start only when Settings' Music
  (`Settings.pursuitMusic`) is over 0; the single-file page carries them as data URIs inside that chunk
  (`scripts/single-file.mjs` MEDIA). Both decode to buffers (at 32 kHz) and loop together from the same instant;
  `Game.pursuitTick` picks the track (a unit within 60 m or the Busted meter up; back once clear of 110 m) and
  `Score.update` cross-fades over 2 s, equal power. Out through `AudioEngine.scoreBus` (the master volume, outside the
  muffle). `Game.soundtrack` is the instance; `Score.fake` lets a test stand in two buffers.
- **Start at your exit.** `Game.exitsFor(label)` lists a carriageway's real exits from `net.signs` (key, sign text,
  s, miles, side), de-duplicated by key `'<carriageway> @ <metres>'`. `Settings.exit` holds a key; `Game.start()`
  resolves it to the sign (within 20 m, so a rebuilt data file still matches) and places the car at `sign.s - 450`
  (clamped to the road) in the second lane. An empty key, or one the data no longer has, falls back to `Settings.start`.
- **Run cards (`src/ui/runCard.ts`).** `drawRunCard(result, name)` draws a 1080 × 1350 canvas; `shareRunCard()` tries,
  in order: `navigator.share` with the PNG as a file where `canShare` allows it (phones); the hosted page's viewer
  save prompt (`window.claude.use('downloads')` → `save({filename, data})`, which the claude.ai artifact viewer
  provides when the artifact is published with `capabilities: {downloads: true}`; a plain download does nothing in
  that viewer); else an `<a download>` of a blob URL (the file:// build and ordinary hosting). `Result.road` carries
  the carriageway for the shield.
- **Feedback report.** `Game.report()` gathers the device and drive numbers (`Report`); `src/ui/feedback.ts` formats
  them and copies to the clipboard (falling back to select-and-`execCommand('copy')`). `VERSION` in `settings.ts`
  must be bumped with `package.json`.
- **`cars.ts`.** `applyCar()` writes a car's numbers into the physics `SPEC`. `figures()` gives the garage card's
  numbers. Since 2026-12-21 they are what the physics does, not estimates: 0-60 is a real standing start in Arcade, the
  top speed is solved from the same drag, slip and gearing (Rossini GT: 1,170 hp, 2.6 s, 255 mph).
- **The `modes` group** (2026-11-08) checks the two modes: the menu's cards are exactly 01 Free Drive and 02 Speed
  Survival; a saved mode `'race'` (first load) and `'time'` (second load, with an old profile's `racesWon`, Time Trial
  and race runs and bests) both open on Free Drive, and the old keys are dropped or ignored; `start('race')` and
  `start('time')` run Free Drive; the phone and the World Map have no Races; Speed Survival scores over 100 mph and a
  crash into a stopped car ends it; Auto-drive isn't offered in Speed Survival; the hypercar is Unleashed in Free Drive
  and on its race tune in Speed Survival. A stopped car is an existing traffic car moved into your lane and held by its
  own stop timer (`stoppedCarAhead` in the suite), since `Traffic.addRacer` went with the races.
- **`env/Environment.ts`.**
  - `sunPosition()` is an astronomical sun position for 33.72° N, 117.83° W.
  - Weather presets come from the `WX` table. The state eases toward its target over about 2.5 s.
  - The PMREM environment map is rebuilt at most every 4 s when things change.
  - Rain streaks are a 1,800-segment `LineSegments` round the camera.
- **`audio/Radio.ts`.** A sixteenth-note scheduler on the audio clock, looking 250 ms ahead. Each station has a key,
  chords, tempo, swing and style (pads, synthwave or lo-fi). It plays into `AudioEngine.musicBus`, which bypasses the
  Ultra Realism muffle.

## Bodies and hover (`src/ultra/atelier.ts`, `halo*.ts`, `src/game/vehicle/hover.ts`)

A body is a look over a donor car, never a car: `BODIES` in `atelier.ts` has one row each (donor, door kind, paint, wheel, hover,
build, driver). Physics, collision box and speeds stay the donor's; `tests/halo-drive.mjs` holds the drives' traces equal to the bit.
The Halo has one switch, `HALO.on` in `src/ultra/rules.ts` (then `npm run store:sync`): on, its row, pictures and code are in every
build (the flag `__HALO__`, `vite.config.ts`), it is in the cases and on sale, and an owned one is worn from the collection's `body` slot by
the car it drives as (`src/ultra/haloDrive.ts`); off, it is in none, the owner's test build too. `__game.tryBody('oc_halo')` is a test's hook.

- **What each view draws.** From outside: the body's shell, its own parts (`frame`), its light and shadow on the road (`ground`).
  From the seat: the body's `seat` group, its own bonnet, flanks and door leaf over the same vertex buffers (a new index only), on the
  sprung body and not the bobbing shell. Of the donor's shell only the door mirrors stay. A body without `seat` (the Vespera) shows
  the donor's shell in its own paint there, as before.
- **The driver.** `halo-driver.ts`, loaded after the car: the character you drive as from the waist up, sized so that head and hat fit
  under the glass. One draw call, from outside only. The other cars have dark glass and need none.
- **The wet street's mirror** draws layer 5 only: signs, towers, and of the traffic cars their lamps. The Halo adds twins of its
  shell and lamps there (`halo-mirror`), with alpha 1 + the height above the road, as `Mirror.ts` asks. No other car's body is in it.
- **Silver at night.** `paint({ liquid })` mirrors a drawn street (`LIQUID_GLSL`). From the seat (`EYE`) the bonnet lies at the
  horizon's angle all along, so its lit columns and the signs' light come down there.
  On the walking pages the parked car's paint sets `LIQUID` for its own draw only (`lot57/lot.ts yourCar`), from the lot lamps' level.
- **Hover.** `up` runs 0 (on the skids) to 1 (floating) on one quintic from any point and speed, so a Park or a Get out cut short has
  no step. `lift` keeps the shell off the road: it reads the road up to 0.46 s ahead, so it starts up before a ramp's foot, and moves
  at most 1.6 m/s. The seat takes a third of the bob; with reduced motion there is none. `HOVER` in `halo-body.ts` has the heights.
- **Pictures.** `carPictures.ts SHIPPED` and `ui/menu/art/rides.ts`; made by `tools/car-pictures.mjs` and `tools/menu-street.*`.
- **The menu's film** (`ui/menu/Film.tsx`, 2026-12-28). The top of Home is five shots of the player's car on the neon avenue, cut one
  to the next: behind it, at the front wheel, a crane coming down, ahead of it, and from the next lane as it goes by. No two shots
  that follow each other are from the same side of the car, the last and the first included (the first order ended on the crane, high
  behind, and began again behind: a jump, not a cut; second look, 2026-12-28 evening).
  - **Prepared, not drawn live.** The menu covers the game (`Game.setCovered`) and its scene is the freeway, not Anaheim. A live film
    would mean the district loaded and drawn under the menu on every phone, before the player has asked for anything. So every frame
    is drawn once by the game itself (`tools/menu-film.mjs`: High, night, rain, the car driven along East Lincoln Avenue) and played back.
  - **Motion.** The street's frame is nine to thirteen moments added up as light over half the frame's time (real motion blur); the car
    is drawn sharp at the middle moment and set over it with its shadow, lamp pools and road reflections; wheels are turned in their
    own plane (`tools/menu-film.py spin`). 15 frames a second, 656 x 400.
  - **Any paint, no script per frame.** Each car is drawn twice, in white and in black paint. The difference is where the paint is and
    how lit; the black one is everything else (what the lacquer mirrors, glass, lamps). A frame is saved with a window where the paint
    is (alpha), and the menu puts the paint's colour behind the picture (`coatOf`). The window is the mean of the three colours'
    shares of the light, in 32 levels (WebP `alpha_quality` 72); neon is coloured light, so half of what each colour's share is over
    or under the mean is laid into the picture itself, as on a mid-grey paint; and the colour behind is the paint curved
    (`paint ^ 1.3`, 6 % of the way to its strongest colour). All three were fitted against the game's own picture of five paints on
    the Tempesta in three shots: mean error over the paint 0.028 of 1. The first version (the largest colour's share, 10 levels, the
    paint as it is) measured 0.062 and showed flat, over-bright paint with speckle. `tools/menu-film.py` `window` and `curve` and
    `Film.tsx` `coatOf` must stay alike. A body with a colour of its own (OC Vespera, OC
    Halo) has no window. A finish (satin, chrome, pearl) is only hinted at by what stands behind the window, not drawn. A shot is one animated WebP that plays once; the cut is a new picture.
  - **Never in the menu's way.** The pictures are `public/film/<car>-<shot>.webp`, copied to `dist/film/` by the build, not inlined:
    the one-file page does not grow. `Film.tsx` asks for the chosen car's shots 350 ms after the menu is first seen, one after
    another in the order they play; today's still stands in and the film fades in over it. It begins only when the shots still on
    their way will be there before their cuts at the speed the first ones came (`keepsUp`: each shot's size is in `art/film.ts`), so
    on a slow line it waits for more of them, with today's street driving by, and never stands frozen on a shot's last picture
    (the first version fetched one shot ahead: at 150 KB/s two of the five shots froze for 2.5 and 3.3 s). A car left behind is
    fetched no further. If a picture can't be had, the still and its own loop stay.
  - **Another car: its still at once, then a cut.** The film goes with the tap and that car's still stands, its street driving by,
    for `CARD_MS` (0.45 s) and as long as its first shot takes; then the film cuts in with no dissolve (`data-on="cut"`). The first
    version brought the film back with no wait and a 0.22 s dissolve, so the still blinked up for a tenth of a second with both cars
    in the dissolve. Keeping the other car's shot up until the new one was ready was tried and taken out: the game builds the new
    car inside the tap and in the frames after it (`game.applyCarChoice`, pursuit-one the same), which held this machine's page for
    up to 11 s on software drawing, and a held shot stands frozen there under the new car's name. The still's street is drawn by
    the browser's compositor and keeps moving through that.
    Reduced motion never asks for it. Unseen (another tab, a covering page, scrolled away, the page hidden) it stops and holds nothing.
    `tools/three-file-page/split.mjs` copies the folder beside the three files; `ios-app/scripts/copy-web.mjs` copies it to `www/film/`.
  - **Where the car may be.** Every shot keeps the car right of 0.55 across and between 0.37 and 0.76 down the picture, which is what
    the logo, the route, the buttons and the words leave free from 320 x 568 to 1440 x 900. `tests/film-masks.json` holds where each
    car ever is in each shot (64 x 40 cells; not in the page), and `tests/home-street.mjs` checks it against the real boxes at six
    sizes, with each car's own name up. Two shots stand a little apart (`kit.css`): the rear one 8 px lower on a hero under 200 px
    (the Tempesta's wing), and for a long name (`data-wide`, the OC Hypercar's) the wheel shot 8 px higher, and on phones under
    360 px across the two side shots a tenth larger from the left edge.
  - **Remaking it.** `node tools/menu-film.mjs street <game.html> <work>`, then `car ... --car=a,b,c` (one page, several cars; a fitted
    body with `--car=<its car> --body=<id>`), then `python3 tools/menu-film.py car <work> <id>` and `index <work>`. A new car needs
    only its own car pass. A changed camera needs that shot's street again.

## Store (`src/store/`, `src/ui/Store.tsx`, `server/`)

The paywall, built the way Lumevina's was (one payment engine with one Stripe integration point, magic-link sign-in
that signs straight in during the demo, records on the device in the demo and in Supabase live, a Stripe webhook that
writes paid orders on the server). It is in **test mode** unless the build sets `VITE_SUPABASE_URL`,
`VITE_SUPABASE_ANON_KEY` and `VITE_PAYMENTS_LIVE=true` (`src/store/config.ts`; `.env.example`). The rules are in
`CLAUDE.md`, the reasons and prices in `PROJECT_OC_MONETIZATION.md`, the go-live steps in `server/README.md`.

- **The data.** `src/store/catalog.json` (what is sold, its price, what it grants, `available`) and
  `src/store/cosmetics.json` (what each grant unlocks, with a `status`: `ready`, `hook` or `build`) are the only
  source of items and prices. `src/store/catalog.ts` types them. `tools/store-check-catalog.mjs` checks them
  against each other and the code; `npm run store:sync` writes the server's copy
  (`server/supabase/functions/_shared/catalog.json`, with `grants_ready` and `while_subscribed` per sku) and
  `npm run store:check` runs both checks.
- **The modules.**
  - `config.ts`: the build-time switch and the Supabase request headers (`apikey` always; a player's token, or a
    legacy JWT anon key, in `Authorization`).
  - `account.ts`: the neutral age question (month and year, no default; only "13 or over, or not" is kept, under
    `ocu.store.age`), magic-link sign-in (test: signs straight in with a test account id derived from the email;
    live: Supabase Auth's `/auth/v1/otp`, the session read from the link's `#fragment` and cleared, tokens refreshed
    a minute before expiry), `ensureProfile()` (live: upserts `profiles.is_13_plus`), sign-out.
  - `entitlements.ts`: what the signed-in account owns, `has(id)`, `list()`, `restore()`. Test mode keeps a ledger and
    the test receipts per test account in `localStorage` (`ocu.store.owned`, `ocu.store.receipts`). Live reads the
    `entitlements` table (own rows only, `revoked_at is null`) and caches it in the same key for offline play.
  - `payments.ts`: the one integration point, `checkout(request, card?)`. `precheck()` applies the store's rules
    (exists, available, in window, 13+, signed in, the 18-or-guardian tick, the renewal tick for a subscription, the
    car in your garage for a car's wheel set, the tip between its floor and ceiling). **Test mode:** Luhn, expiry and
    CVC checks, then Stripe's test cards only (`4242 4242 4242 4242` and two others succeed, `4000 0000 0000 0002`
    and `4000 0000 0000 9995` decline, any other number is refused unread); the card number is never stored (the
    receipt keeps brand and last four). **Live:** `POST /functions/v1/create-checkout` with the token and the sku (no
    price), then `location.assign` to the returned URL, followed only if it is on `checkout.stripe.com`. On return
    (`?checkout=success&session_id=cs_…`), `confirmReturn()` polls the player's own `purchases` row for up to about
    20 s, reloads the entitlements and shows the receipt; `?checkout=cancel` says nothing was charged.
    `storeReturnPending()` tells App.tsx to open the Store at boot after a Stripe return or a sign-in link.
  - `locker.ts`: the store paint each car wears (`ocu.store.equipped`, per car id), re-checked against `has()` on
    every read, so a refund or sign-out puts the factory paint back. `inGame(id)` says which grants show in the game
    today: every paint, and the Founder '26 badge and Founders frame (on the run card).
  - `bus.ts`: storage that never throws, and the one change event (`onStoreChange`) that the Store panel and the
    game listen to.
- **In the game.** `Game.configureCar()` asks `equippedPaint(car)` and passes its colour and finish to
  `PlayerCar.configure`; the Game re-applies on every store change. `PlayerCar.setPaint(hex, finish)` swaps the body
  paint material on every mesh that wears it (in the game that is the exterior's one merged body mesh, also what the
  seat sees through the glass, since the cockpit is built without its own body) for the cached one of that colour
  and finish (`carPaint` in `src/preview/car.ts`; `paint()` in `car-mats.ts` now takes the clear coat). It swaps
  rather than recolours, because materials are cached by colour: recolouring the factory material in place would
  leave the next car built in that colour wearing the store paint. Finishes come from `cosmetics.json`
  (`paint_finishes`); gloss and satin drop the metallic flake, metallic and pearl keep it. The run card
  (`src/ui/runCard.ts`) draws the Founder '26 badge under the name and the sunset frame round the card when owned.
  **Data only, no hook yet:** wheel sets (`CarOptions` has no wheel style or rim override), driver styles (`lookFor`
  takes no overrides, `dialTexture` no colour), liveries, body kits, the Spider, Lot 57 outfits, the club items, the
  supporter and club badges on the profile card (the profile panel lives in App.tsx, which is being reworked), and the
  Founders roll (no credits screen). Test mode can buy them; they are saved to the account and listed in Your items.
- **The panel** (`src/ui/Store.tsx`, styles under `.store` at the end of `styles.css`, using today's tokens with
  `var(--sunset, …)`, `var(--ember, …)` and `var(--amber, …)` first so the sunset pass's tokens take over). The test
  mode banner; the account box (sign in, Restore purchases, sign out, badges); Your items (the paint picker for the
  car you drive, receipts); the Founder Pack with its fixed end date and no countdown; the catalog grouped by kind
  with each price, what it unlocks and whether it shows in the game yet; "Earn the … first" for a car you don't have;
  draft store terms. The checkout sheet asks the age question before the email, shows "Looks only", the AB 2426
  licence line, the 18-or-guardian box, the tip's amount (test mode; live, Stripe's page asks), the Founders roll
  opt-in, and a subscription's price, billing and cancellation terms above an unticked checkbox. Test mode card
  fields use `autocomplete="off"`, so a browser never offers a saved real card. App.tsx has one Store entry in the
  main menu's aside, one in the pause menu, and the panel line.
- **The server** (`server/supabase/`, nothing deployed). `migrations/0001_oc_ultra_store.sql`: `profiles`,
  `purchases` (`stripe_session_id` unique; plus `stripe_subscription_id` and `roll_name` beyond the brief),
  `entitlements` (primary key user + entitlement), `waitlist` (anonymous insert of email, ZIP and referrer only) and
  `invite_codes`, all with row-level security and explicit grants. `functions/create-checkout` (GET: what is on sale;
  POST: checks the token with `/auth/v1/user`, the server catalog, the window, `grants_ready` when the Stripe key is
  live, `profiles.is_13_plus`, the consent ticks and ownership, then creates the Checkout Session with
  `client_reference_id`, `metadata.sku` and the success and cancel URLs from `SITE_URL`; the tip uses a Stripe Price
  with `custom_unit_amount`, found or made by lookup key). `functions/stripe-webhook` (signature check in
  `_shared/stripe-signature.ts` with Web Crypto; `checkout.session.completed` inserts the purchase with
  `ignore-duplicates` and upserts the grants unless that purchase is no longer `paid`; `charge.refunded` and
  `customer.subscription.deleted` revoke what no other paid purchase covers). Both deploy with `--no-verify-jwt` and
  check their own callers. Stripe and Supabase are called with `fetch`; no SDK and no new npm dependency.
- **Checks.** The `store` suite group (catalog checks, the signature check against RFC 4231 and a Node-signed
  delivery, the form encoding, the catalog on show, a decline, the Founder Pack bought with 4242, the paint on the
  car, the tip's floor, the club's terms, a reload, the run card, the phone layout, and no request to a Supabase or
  Stripe host). The `store-live` group builds the game a second time with live settings pointed at a mock project
  (`mock-oc-ultra.supabase.co`, into `tests/out/store-live-build/`), serves it on `http://127.0.0.1`, and answers
  Supabase Auth, REST and Functions and Stripe's Checkout page with Playwright routes: the magic-link request and
  return, the profile upsert, a checkout call with the token and the sku and no price, no card form, the hand-off to
  Stripe and back, the receipt from the purchase row, a refused item and a cancelled checkout.
  `server/supabase/tests/run-local.sh` runs the migration on a throwaway Postgres and probes its row-level security.
  The functions themselves have never run in Supabase's Edge Runtime or against Stripe: nothing is deployed
  (`server/README.md` lists what to verify).

## Known issues

- **Unresolved crossings.** 4 of 506 crossings don't fully clear (the builder prints them): a ramp clips another road
  at about 3 places.
- **Junction height steps.** Up to 0.29 m.
- **Lane counts.** They're per route, so lane drops and adds aren't modelled. HOV and express lanes aren't separate.
- **Exits.** There are no exit numbers, since the source data has no `junction:ref`.
- **Street ramps.** They end at a barrier. The game moves you to a nearby on-ramp instead of driving surface
  streets.
- **Hands.** Anatomical since 2026-10-15 (the preview's). The ability poses are on them since the same day
  (`DriverArms.setPose`: a pose names the wrist's place and which way the hand points and its back faces; the bone's
  rotation is solved from the bind hand's measured axes, the arm's IK follows, and it blends in and out over 0.3 s).
  The fingers keep their grip curl in every pose: there is no finger rig. The cockpit's side screens are static; the
  paddles don't flick.
- **Switching graphics presets leaks a little.** Each round trip to Ultra leaves about 17–20 more textures alive
  (36 → 56 → 73), probably the bloom and GTAO passes' render targets, which `EffectComposer.dispose()` doesn't free.
  The frame rate on Low afterwards is unchanged.
- **Traffic can cut in close.** A traffic car (not an aggressive one) changed lanes into the autopilot about 5 m ahead
  while closing at 20 m/s, in Heavy traffic.
