# South Harbor at Orangewood • review in progress

The released streets are still closed. The first 300 m now run directly from game sources on `codex/city-v2` when the test override is enabled. It is **not ready for release**. The remaining length of Harbor and all Diamond architecture are outstanding.

## Look here first

[Harbor speed check and rejected wall change](workshop/walls56/README.md)

[Matched dry and rainy Harbor views](workshop/rain55/comparison.jpg) · [Four settled reflection checks](workshop/rain55/README.md)

[Download the private Harbor test](workshop/OC-Ultra-Streets.zip) • [Opening instructions and build details](workshop/phone55.md). The grid55 test page is 28,280,785 bytes. The TypeScript check and production build passed. No physical phone measurement is available.

[Cometa pickup before and after](workshop/cometa-service-comparison.jpg) • [Visual review and checks](workshop/service52.md) • [Rain before and after](workshop/rain54/comparison.jpg) • [Ground samples and failed checks](workshop/reflections54.md) • [12 streaming runs](workshop/corridor52.txt) • [Diamond footprint study](DIAMOND.md)

[The diner's side wall and service path](workshop/cometa-side.jpg) and [pickup window](workshop/cometa-hatch.jpg) include the changes at 94b5dd88b. Its test copy is 28,275,993 bytes. The build and open frontage check passed. The earlier 40-command comparison and game drive cover different revisions.

[Five seconds in the car at golden hour](workshop/Harbor-golden.mp4) • [15 samples](workshop/harbor-drive.jpg). A 36 mph drive along 80 m of South Harbor, 150 distinct frames and no collisions. This cockpit capture is from the comparison build, before the palm and motel improvements. The mirror masks the sign early in the shot. Playback speed is fixed by the simulation.

1. [First actual golden hour comparison](workshop/harbor-01-golden-ultra-wide.jpg), [driveway corrections](workshop/driveways.jpg), [motel passage](workshop/motel-returns.jpg), [palm studies](workshop/harbor-palms.jpg), [crossing plan](overlay/orangewood.svg) and [lot contours](overlay/frontages.svg). Check the two halves of the intersection, the diner’s angled face and the cut through Sol Nuevo.
2. [Sidewalk movement, original above the new walk](workshop/Harbor-walk.mp4), [new reception and entrances](workshop/reception-and-fronts.jpg), [day visitors](workshop/seventeenth-day.jpg), [Cometa, Sol Nuevo and the market](workshop/tenth-light-study.jpg), [hotel entrance](workshop/eleventh-entry-study.jpg) and [drive under the rooms](workshop/twelfth-passage-study.jpg). These use actual street geometry and materials under test lights. The first game comparison uses the actual production renderer. Its navigation hint appears only in the new view.
3. [Independent review of the six golden hour views](workshop/harbor-review.md), [survey and accuracy](SURVEY.md), [rights and credits](SOURCES.md), [original test failures](BASELINE.md), [40 CPU comparisons](workshop/node-comparison.csv) and [running evidence](LOG.md).

## Measured so far

| Check | Original | Candidate | Limit or caveat |
| --- | ---: | ---: | --- |
| Largest contour error against source | 20.026 m | 1.000 m | 1.000 m |
| Directed spline to published line | — | 0.393 m | 0.500 m |
| Worst height difference on 12 sourced roofs | — | 0 m | 0.500 m |
| Six Retro tile buffers and added plates | 806,547 B | 806,352 B | ≤ original |
| Same six, Retro triangles | 15,494 | 15,304 | ≤ original |
| Six Ultra tile buffers | 806,547 B | 3,324,633 B | Whole-game peak still to check |

The buffer counts use the six surveyed tiles in assembly palm39, before rendering. They exclude instances, shader memory and the rest of the town. Map agreement is not an independent physical survey. Only four lowered kerb markers were available. The missing heights, exact kerb lines and signal layouts need the qualifications in the field book.

The [384 original stations](before.csv) are the control. The first Harbor comparison had one position error and four black cars in daylight. The replacement [24 pairs of game captures](workshop/harbor-24.csv) matched all six Harbor positions in four lighting conditions. The [third noon view](workshop/paint-03.jpg) shows the paint correction. All six noon paint samples and 24 reflection readbacks passed. Six reflection keys still indicated the previous weather or time during the change.

| 24 wide Ultra views | Original | Stride21 | Interpretation |
| --- | ---: | ---: | --- |
| Mean draws | 320.4 | 312.2 | Same cameras |
| Mean triangles | 850,978 | 712,789 | Same cameras |
| Mean textures | 98.3 | 101.8 | Increase |
| Maximum estimated GPU memory | 239.4 MiB | 193.8 MiB | Sample only |
| Lost contexts | 0 | 0 | During these captures |

These images precede the driveway lighting, sightline and sidewalk tree revisions. They cover Harbor only. No physical phone has been measured. Frame rate, 200 mph streaming in the renderer, the 10-minute memory run, full drive tests, the Diamond film and the final cross-street contact sheets remain unverified.

The game produced 997 Ultra and 258 Retro window panes across 24 buildings. Both passed the road and crossing probes. The CPU drive prepared all 24 requested sections before use across the two approaches and returns. In a later comparison with smaller hotel and motel steps, six preparation intervals exceeded 50 ms versus five on the reference. The peak fell from 168.93 to 138.43 ms. This is still a performance risk.

## Movement

The [fixed-camera comparison](workshop/Harbor-walk.mp4) uses the game’s sidewalk mesh and shader. Look at the return walk and the moment the shoe comes flat. Two measured routes showed at most 3.4 mm/s of mid-plant slip. The cast and Chad use separate rigs on their own branches. Phone frame rate remains unproven.

## Reproduce the candidate

Run from `top-speed-ultra` with dependencies installed. To freeze a copy while development continues, start with the two optional snapshot commands. Choose a fresh folder name each time.

```sh
node tools/city-v2/assemble.mjs local-review
cd tests/out/city-v2/local-review
npx tsc --noEmit -p tsconfig.game.json
npm run build
node tools/city-v2/phone.mjs
node tests/city-v2-entry.mjs
node tests/city-v2-sheet-retry.mjs
node tests/city-v2-stride.mjs
node tools/city-v2/stride-film.mjs
```

The phone page at `tests/out/city-v2/phone/OC-Ultra-Streets.html` enables both roads only in that copy. Start with the motel in dry night and rain. Look for a road seam on entry, a late sign or a black body panel. Re-enter several times to check for a reload or lost context.
