# v117, all eight jobs joined: how the joins and the tests hold together

One reader, one checker (2026-12-27, about 5 PM PT, on 0af0238b0). Nothing here is a fault a player sees in v117 as released; most are tests that could pass wrongly.

## J1 · fix before live · The ground-show release check fails only in the joined game (the check's own rule is wrong, not the picture)

**Where:** top-speed-ultra/tests/ground-show.mjs:134 (check 'they are never on your own pavement ahead of you or beside you ...'); release job `ground`

**Why it is real:** I ran only this check in my own copy of 0af0238b0, with a trace. The failing line is hit nine times in one stretch: I-5 South, t 43.0 to 43.3 s. The unit is a 'back' unit on path 1 (the freeway). The test car is on connector 1196 (main = false). The unit is 172 to 182 m behind and 170 to 180 m away, and its projection falls at d 4.50 to 3.18. Line 133 leaves such units out (`c.kind !== 'back' || c.u > -25`), line 134 does not. With those nine left out the check passes: 250,440 places on sixteen drives. No player sees anything wrong: the unit drives on its own freeway, far behind. release-part.mjs would print MORE for `ground`, because v116 fails that job for another reason, so a false alarm would hide a real one. It needs repair before the release run, not for the player.

**The repair:** top-speed-ultra/tests/ground-show.mjs:134: put `if (c.kind !== 'back' || c.path === p || c.u > -25) ` in front of `expect(q.d + w <= p.edgeL + 0.01 || q.d - w >= p.edgeR - 0.01, ...)`. Units on your own road stay checked at any distance. Test only.

**State:** DONE on claude/v117-rc.

## J2 · later · The Autopilot release test passes on an empty road

**Where:** top-speed-ultra/tests/pursuit-autopilot.mjs:60-120 (part `drives`, no check that anybody was on the road); tests/headless-game.mjs:20-21 (the made-up Environment); release job `autopilot`

**Why it is real:** Real, but smaller than reported. I took `visibility = 1` out of the made-up Environment again. Part `drives` has no assertion about traffic, and the reader's logs show 0.0 passes a ride and PASS. I also ran `walls` and `hands --heats=2` without traffic, and both pass. But part `rules` then fails every time: 'NOT OK - hands off: the path's gems are taken, written once when the run ends: 2', then FAILED. With the field back it passes. The release job `autopilot` runs all parts, so today it would go red on an empty road, but only by luck: a gem count, not a check that anybody was there. The title 'the release test passes on an empty road' is true of the part, not of the job. The game itself is right in the joined version (4 to 5 cars passed a ride).

**The repair:** tests/pursuit-autopilot.mjs, straight after the line that prints the `bad` list inside the `drives` loop: `if (done >= 10 && sum.pass < done) { console.log(`   an empty road: ${sum.pass} cars passed in ${done} rides`); process.exitCode = 1; }`. The lowest real figure is 4.1 a ride. Keep the limit at 1 a ride, so that a change in density does not trip it.

**State:** DONE on claude/v117-rc.

## J3 · later · The Golden Ribbon's 'one in twenty-five' proof reads runs recorded on v116, so it passes whatever the new game does, and no release job runs it

**Where:** top-speed-ultra/tests/pursuit-loop.mjs:124 and 157-181 (part `rare` reads tests/data/loop-runs.json); tests/data/loop-runs.json (last written before v117); release-jobs.txt job `ribbon` (`--only=runs,rides,rules,still`, no `rare`)

**Why it is real:** Followed to the end. `rare` only reads tests/data/loop-runs.json, whose last commit is from before v117. In those rows the ribbon came in 77 of the 107 runs that held Heat 5 for a minute (72 %). It never plays a run, and release-jobs.txt leaves `rare` out. At 47 % my own simulation of its sum gives 1 in 37.5, outside its limit of 31. The reader missed that the limit can also break the other way. The ribbon repair and the new pace raise the share above v116's. I ran the real `rare` with rows set to 93 % and it gives 1 in 20.3, against a lower limit of 20. At 100 % my simulation gives 19.7, which fails. So after the repair the ribbon may be more common than the promised one in twenty-five. The reader's fix also has a hole: pursuit-loop.mjs does not get FLOOR_MPH from headlessGame.

**The repair:** After the ribbon repair: 1. Run `node tests/pursuit-loop.mjs --only=runs --write` (200 runs) and commit tests/data/loop-runs.json. 2. Run `--only=rare` and read its number. If it is under about 22, set `odds` in src/game/pursuit/loop/loop-table.ts:12 from 16 to 18; do not widen the test's limits. 3. release-jobs.txt, job `ribbon`: `--only=runs,rare,rides,rules,still`. 4. To notice stale rows: add `export { FLOOR_MPH } from './src/game/Game';` to pursuit-loop.mjs's `extra`, write `for: { bar: M.CHASE.bar, swat: M.CHASE.swat, floors: M.FLOOR_MPH }` beside `rows`, and `assert.deepEqual` it at the start of `rare`.

**State:** DONE in the release list: `ribbon` writes fresh runs and then runs `rare`.

## J4 · later · No layout or readability test ever shows the SWAT tab: hud-map tests Pursuit only at Heat 1, and the Neon HUD check feeds no wall

**Where:** top-speed-ultra/tests/hud-map.mjs, the PARTS list ('.hud-heat' is in it, '.hud-swat' and '.heat-radio' are not) and the 'Pursuit' part near the end; tests/regression.mjs:6827-6828 (`pu()` has no `wall`)

**Why it is real:** HUD.tsx:201 shows the tab only when `pu.wall >= 0`. regression's `pu()` has no `wall`, so the tab stays hidden at all five heats. hud-map's PARTS has neither '.hud-swat' nor '.heat-radio', and its Pursuit part drives 3 s at Heat 1. swat-wall.mjs has no page. So no release job ever has the tab on a screen. That includes the test which the blocker's repair (tab left in the next Free Drive) asks for 'in tests/swat-wall.mjs': it cannot run there. The reader's fix would fail wrongly on the phone held sideways. The tab's box starts at x 0 by design and its padding carries the 59 px safe area, so clashes() would report it as 'past the safe area'. I did not run a browser.

**The repair:** 1. tests/hud-map.mjs: add '.hud-swat' and '.heat-radio' to PARTS. In clashes(), begin the safe-area line with `for (const [n, b] of all) if (n !== '.hud-swat' && (...the four tests as they are...))`, because the tab starts at the edge by design. 2. After the Pursuit loop, feed the made-up Heat 5 update as the reader wrote it (g.ev.hud wrapped with heat 5, wall 4 and the SWAT line as radio), check that the tab is up, call `tidy('Pursuit, Heat 5, a wall called', { column: false })`, then put g.ev.hud back. 3. Put the blocker's proof there too: with the tab up, quitToMenu, start Free Drive, and check that `.hud-swat` has `hidden`. 4. tests/regression.mjs:6828: `wall: heat === 5 ? 4 : -1,` in `pu()`, and '.hud-swat' in GLASS. Do this after the planned repair of the tab's place on short screens, or 375 x 667 fails rightly.

**State:** Open: tests/swat-tab.mjs proves the tab goes; hud-map with a wall called comes with the next version.

## J5 · later · Heat 4 and Heat 5 on Retro Low are now both over the project's 5,000 triangle limit, and the release run would file it as an old failure

**Where:** top-speed-ultra/tests/ground-show.mjs:171-178 (check 'Heat 4 and 5 with the air show over them'); tools/session-kit/helper/release-part.mjs, `bare()` (leaves the numbers out)

**Why it is real:** The numbers hold, but the picture is milder than the finding says. The check adds the ground show's highest moment to the air show's highest moment, which need not come together. I measured both in the same picture on Low in the joined game. Heat 4, the check's own driver and seeds: 5,317 at most, over 5,000 in 27 of 3,600 pictures. Heat 4, the strong driver on CA-91 East: 4,398 at most, never over. Heat 5 with a wall: 5,093 at most, over in 13 of 3,421, and swat's own check already allows that in writing (5,700 at most, one picture in 25). So the limit is passed for under 1 % of the time, and no player feels it. It is true that the check stops at its first row and that the release run would file it under OLD. The reader's game fix does nothing: LOW_MOST is 8 and Heat 4's convoy is only 5 (`Math.min(CONVOY[heat], c.low ? LOW_MOST : 99, files * 5)`, convoy.ts:114), so taking one off LOW_MOST thins Heat 5 only. I did not measure v116 the same-picture way.

**The repair:** Test only, leave the game alone. tests/ground-show.mjs:175: collect the rows over the limit in the two loops and call `expect(!over.length, over.join(', '))` once after them. For Low, judge the same-picture sum by swat's rule instead of adding two separate peaks: extend the 'Heat 5 on Retro Low with a SWAT wall...' check to Heat 4 without the `if (!q.walls) continue` (at most 5,700, over 5,000 in one picture in 25 at most), and drop Low from the added-up check. Tell the owner's side about that rule in one line, since the brief says 5,000.

**State:** DONE by ruling: the same rule for Heat 4 and 5 on Low (at most one picture in 25 over 5,000, never over 5,700).

## J6 · later · When the phone refuses a canvas as the parking lot is built, the asphalt round your HD parked car loses its calming

**Where:** top-speed-ultra/src/onfoot/lot57/retro.ts:98-100 (RETRO_CALM is only inside `#ifdef RETRO_ATLAS`), :117-121 (face: no tile, so 'it keeps its own map'), :270-274 (parked: a calm material gets no posterizing)

**Why it is real:** Followed in the code. SurfaceAtlas.get returns null when ownPixels is refused, or when the asphalt's own picture is still the one clear texel (all zero counts as empty). convert() then sets RETRO_CALM but no RETRO_ATLAS. The only line that uses RETRO_CALM sits inside `#ifdef RETRO_ATLAS`, and `calm !== undefined` has already switched RETRO_POSTER off. The material stays in the cache for the visit. sync() later hands over the plain map, and nothing builds a tile then. So the grain shows at full contrast, neither calmed nor posterized. Before the join, each side had one of the two. It needs a refused or emptied canvas at the moment the lot is built, so it is rare, and it only looks grainier. How strong it looks, only a browser can tell: refuse getContext('2d') while the lot loads on Low, then allow it, and look at the ground beside the car by day.

**The repair:** src/onfoot/lot57/retro.ts, ATLAS_FRAG, `#else` branch, after `#include <map_fragment>`: `#if defined( RETRO_CALM ) && defined( USE_MAP )` / `diffuseColor.rgb = mix( diffuse * 0.068, diffuseColor.rgb, RETRO_CALM );` / `#endif`. `diffuse * 0.068` rather than a bare vec3 gives the same sum as the sheet branch for any material colour. No other material has `calm`, so nothing else changes.

**State:** Open: goes to the parked car's job.

## J7 · later · The 'hard but fair' yardstick does not know the SWAT wall is there

**Where:** top-speed-ultra/tests/max-heat-ways.mjs:16-20 (`note()` collects only traffic.cars) and :25 (`lo = P.edgeL + 1`, the far left lane counts as free); used by tests/max-heat-runs.mjs:35 and :58-62

**Why it is real:** max-heat-ways.mjs collects only g.traffic.cars, and `lo = P.edgeL + 1` leaves the far left lane open. A wall reaches 3 m into that 3.66 m lane for 22 m and is never read. I put the walls in and ran 30 runs of the average driver with them: 75 walls met, 'no line past everything' at Heat 5 still 0.0 % of the time, and no run ended at traffic nobody could have passed. So the yardstick is wrong, but it has not hidden an unfair ending in these runs. Only the fairness number is affected, never a player.

**The repair:** tests/max-heat-ways.mjs: `constructor(g, long = 22) { this.g = g; this.long = long; ... }`. In note(), just before `this.log.push(...)`: `for (const w of g.chase.wall?.list ?? []) if (w.live && w.path === P && w.s - p.s < 520 && w.s + this.long - p.s > -25) cars.push({ id: -w.id, s: w.s + this.long / 2, d: w.d, v: 0, hl: this.long / 2, hw: w.wid / 2 });`. In tests/max-heat-runs.mjs, playRun: `new Ways(g, M.CHASE.swat.long)`. Tried in a scratch copy with the number 22 written in: it runs, and the figures are above.

**State:** Open: next version (30 runs with the walls in: no unfair ending).

## J8 · later · The board tag on the results card lost its ice blue

**Where:** top-speed-ultra/src/ui/BestsCard.tsx:101 (`className="chip ice"`); src/ui/styles.css:858 (only the plain `.chip::before` is left; v116 had `.chip.ice::before { background: var(--founder); }` at line 903)

**Why it is real:** v116 styles.css:903 had `.chip.ice::before { background: var(--founder); }`. The joined css has no rule for `.chip.ice` anywhere in src/ui; menu/skin.css:67 sets only the chip's shape. BestsCard.tsx:101 still asks for `chip ice`, and the result page shows it (App.tsx:1198). Both tags now take `--cyan`, which menu/skin.css:12 sets to #2fe6ff, where the board used to be #8fd0ff. The words stay readable. It is a small loss of a colour that told the two tags apart, not a wrong word or number.

**The repair:** src/ui/styles.css, right after line 858 (`.chip::before { ... }`): `.bests-card .chip.ice::before { background: var(--founder); }`. It touches the results card only, not the new Garage's chips.

**State:** Open: goes to the Garage's job; v117 without the Garage still has the rule.

## Found by the checker · later · The new arms test passes when the arms are not drawn at all

**Where:** top-speed-ultra/tests/getout-arms.mjs:84 (`cover: a.visible ? ... : 0, through: a.visible ? ... : ''`) and the `need(...)` list near the end; release jobs `arms1` and `arms2`; the game's switch is PlayerCar.setCabinHidden (src/game/vehicle/PlayerCar.ts:624)

**The moment:** Getting out of the car or back in, seen from the seat: the owner's own complaint was about these arms. If a join or a later change hides the arm group (setCabinHidden with `leaving` not set is enough), the player sees no arms, and both release jobs still say PASS. Every length, reach and jump is measured on the bones, which move whether they are drawn or not. A hidden arm covers 0 % of the picture and passes through nothing, and both count as good. The arms are drawn today: the job's own logs have each arm covering 2.9 to 7.7 % at rest. Read in the code, not run in a browser.

**The repair:** tests/getout-arms.mjs, beside the `cover` line in the loop over the arms: `need(home.cover > 0.015, `no arm in the picture at rest (${(home.cover * 100).toFixed(1)} %)`);`. The smallest at rest in the logs is 2.9 %. For the way out also add `on: a.visible` to what `__arms` returns, and `need(leg !== 'out' || frames.filter((f) => D(f.eye, rest.eye) < AWAY).every((f) => f.on), 'the arms are gone while you still sit there')`; try that second line once before it is relied on.

**State:** Open: next version; helper 7 made the test check that the arms are drawn.

## Found by the checker · later · No release job runs the proofs that the harder Pursuit is still fair

**Where:** top-speed-ultra/tools/session-kit/helper/release-jobs.txt (no line with max-heat-runs.mjs); top-speed-ultra/tests/max-heat-runs.mjs (`--check` makes it exit 1)

**The moment:** A player would feel it as runs that end at a wall of cars with no way through, or as Heat 5 coming much later than about a minute. pace changed the bar, the traffic and the minimum speeds. swat then put a wall in the far left lane, and in the reader's 40 runs the time Heat 5 is held fell from 128 s to 94 s. The seven proofs that say whether this is still right (Heat 5 inside 66 s, held 60 to 120 s, a way through every row, nobody ended by traffic that could not be passed) exist and are quick to run, but the release list never calls them. `crazier`, `ultra` and `swatwall` check single rules, not whole runs. The repairs under way in pace and swat change these figures again.

**The repair:** Add to release-jobs.txt under v117's own tests: `fair | 500 | new | node tests/max-heat-runs.mjs --bots=average --runs=200 --jobs=2 --check`. Do not use fewer than 200 runs. With 30 runs one proof failed for me by chance ('no way of ending over 45 %': caught 53 %), while the reader's 40 runs gave 38 %. Run it once on the repaired join first; I have not run it with 200.

**State:** DONE: job `fair` in the release list.

## Found by the checker · later · The check that the free Hypercar shows none of the Founder Edition's list looks for a class that no longer exists

**Where:** top-speed-ultra/tests/regression.mjs:10885 and :10888 (`fe: !!hy.querySelector('.fe-list')`, then `!r.fe`), group economy-garage; the new pieces are `.fe-crest` (src/ui/garage/Founder.tsx:27) and `.gx-only` (Founder.tsx:67)

**The moment:** A player who earned the OC Hypercar by driving opens its card in the Garage. If the paid car's page ('Only on this car': fire, lights, emblem, Glacier Silver) ever showed there, this check would not notice, because `fe-list` was removed with the old card and `!r.fe` is now always true. The game is right today: CarCards.tsx:53 and :117 show the section only when `hypercarEdition === 'founder'`. The next check in the same test covers the nameplate and the words 'Founder Edition' only.

**The repair:** tests/regression.mjs:10885: replace `fe: !!hy.querySelector('.fe-list')` with `fe: !!hy.querySelector('.fe-crest, .gx-only')`. In the locked-card check at :6510, add `.gx-only, .fe-crest` to the `stage:` selector list. Test only.

**State:** Open: goes to the Garage's job.

## Found by the checker · later · The test of the menu's and Garage's car pictures cannot even start in the joined commit, and nothing in the release list would show it

**Where:** top-speed-ultra/tests/menu-cars-hd.mjs:478 at 0af0238b0 (an apostrophe inside a quoted name: `on its car's home card`); it is not in tools/session-kit/helper/release-jobs.txt

**The moment:** No player sees the error itself. This is the test that the cars look sharp on Home and in the Garage while you swipe, and that the Vespera's own card shows the Vespera. The garage job rewrote it for seven cards, but in the joined commit Node stops at once: 'SyntaxError: missing ) after argument list'. It is the only file in tests/ that does not parse. The garage branch already has the line right (030681bf0), so a re-join brings it. But this test cannot have run on the joined game, and the release run would not say so.

**The repair:** Join garage from 030681bf0 or later, then run `node --check` over tests/*.mjs once after every join. Add to release-jobs.txt: `carshd | 600 | new | node tests/menu-cars-hd.mjs $GAME_HTML --only=shipped,shape,own,body` (the time is a guess), after one run on the joined game.

**State:** DONE in the Garage's later commits; every test file parses on claude/v117-rc.
