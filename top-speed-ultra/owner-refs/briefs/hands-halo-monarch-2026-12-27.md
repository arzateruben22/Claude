# Everyone's hands, the OC Halo, the OC Monarch: finish them and bring them into the game (December 27, 2026, 10:20 PM PT)

The owner, 10:13 PM PT, quoting my line "On hold since your "Stop": everyone's hands, the OC Halo and the OC Monarch. They have no
ETA until you tell me to start them again.": **"continue this instead"** (instead of the four films, which are halted). The hold of
December 24 is over for these three. The owner is waiting: good and tested, but fast. Five machines, one job each.

## Rules for every job
- Today's game is `claude/pursuit-one` (v119, live since 10:11 PM PT; code dc3bf1694). CLAUDE.md in `top-speed-ultra/` binds.
- Work only inside `top-speed-ultra/`. Push only to your own branch, never to `claude/pursuit-one` or `main`; only the main chat joins
  branches and updates the live links. No pull requests. Never bypass a git hook. No keys, names, emails or account details anywhere.
- Commit footer: the two lines `Co-Authored-By: Claude Code <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_0192s8Y6Rpx81cfM22doBd7V`. No model name in anything you push.
- **Looks only, never power.** A body has its donor's speed, grip and collision box. Own designs, no real maker's face, badge or name.
- Never weaken a test or raise a limit to pass. A test that names an old truth: say which, why, and what it checks now.
- A failure: run the same test on `claude/pursuit-one` too, so we know whether it is new. Known old ones: HANDOFF and PROGRESS.
- No new shader program while driving (`tests/no-new-programs.mjs`), phone budgets hold (`tests/phone-budget.mjs`,
  `tests/venue-step-memory.mjs`, limit 296 MB).
- One drive, no loading screens (`tests/transitions.mjs`, `tests/anaheim-park.mjs`).
- Look at every picture yourself, phone size first (393 x 739 upright, 844 x 390 sideways), day and night, Retro Low, High and Ultra.
- Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or DECISIONS.md: send me your results, I write them down.
- Opus for every helper agent. Push early and often; tell me when a step is pushed (branch, commit, what passed, what did not, in plain
  words, under 25 lines). Give your own finish time in Pacific time once you have timed the first step, and tell me if it slips.
- Another branch is about to land: the Rovente's new front (about 11:45 PM PT), in `src/preview/{car-body,car-shape,car-tex,car,
  rovente-nose}.ts` and `src/onfoot/lot57/lot.ts`. When I say it is in, merge `claude/pursuit-one` again.

## Job 1: everyone's hands (branch `claude/everyone-hands-2026-12-23`, edab1894c)
Owner: "Thumbs still need to be better", then "let's give everyone fixed hands excerpt chad will have a diamond watch etc" and
"prioritize the hands for everyone". Built and reviewed December 24; it stopped in the last tests.
1. Merge `claude/pursuit-one`. Conflicts to expect: `src/game/Game.ts`, `src/onfoot/blocky/arms.ts`, `src/preview/hands.ts`, two docs
   (keep pursuit-one's docs whole; send me the lines of yours that are missing there). Keep what came since: the arm's length and movement
   on getting out (owner, December 24: "make the arm match the length and animation when getting out the car as it looks weird and
   extended"), the camera through the doorway, the Rovente's butterfly doors, Pursuit's nitro and Autopilot hands, the parked car in HD.
2. Prove that getting out and in looks right with the new hands for all eight characters: hand on the door, arm length, no jump, no hole at
   the wrist or elbow (films at both venues, the Rovente and one ordinary car, day and night).
3. Measure memory again: it was 288.7 of 296 MB at Vega & Vinnie's before the parked HD car came in. If it is over, find real savings.
4. No arm is built on a driven frame. Tests: wheel-hands, hands-figure, wardrobe, luna-figure, luna-memory, chad-look, kate-look,
   cockpit-reach, cockpit-visibility, cockpit-turns, vespera-cockpit, cast-lock, getout-doors, getout-abort, no-new-programs,
   venue-step-memory, `regression --only=scarlatta,cast,phone,render`. v119's scarlatta group has two hands lines (skin inside the rim up to
   23.8 mm): do yours end that?
5. The hands also hold the Halo's yoke (`rims.ts`, kind `halo`, is yours already) and later the Monarch's wheel (job 5 uses one of your
   existing rims). When job 2 has pushed, check the Halo's yoke with all eight.
Pictures for the owner: every character at the wheel and standing, day and night, on today's game, one sheet.
**Goal: ready for the release tests by 11:20 PM PT.**

## Job 2: the OC Halo joined with today's game (new branch `claude/halo-join-2026-12-27`)
The Halo is built, reviewed (body 8, cockpit 6, motion 7.5) and repaired on `claude/halo-2026-12-23` (66db27ce9). Owner: "Okay yea forsure
keep rendering it". Its state and every number: that branch's PROGRESS (December 23, 2:55, 5:00 and 9:35 PM PT) and technical notes, "Bodies
and hover".
1. Start from `claude/pursuit-one` and merge the Halo branch into it. About sixteen files conflict: `Game.ts`, `PlayerCar.ts`, `style.ts`,
   `car.ts`, `car-mats.ts`, `lot57/lot.ts`, `atelier.ts`, `App.tsx`, `pursuit/show/ground.ts`, `vite.config.ts`, `tools/menu-street.py`,
   the tests `getout-doors`, `ultra-garage`, two docs; `src/ultra/CollectionStage.tsx` is gone today (the new Garage replaced it: its
   studies are in `src/ui/garage/Study.tsx`). Read both sides of each hunk; today's behaviour stays for every other car.
2. What came since must work with the Halo: the parked car in HD, the camera leaving through the doorway, no wheel stop in your own bay, the
   new Garage (its own card in the one row of cars, floating, as the OC Vespera has), the neon look, the wet road, Pursuit in HD.
3. Repair what its log left open: `getout-doors --halo --chase` at Vega & Vinnie's (the camera turns 262 degrees a second, limit 240; the step
   takes 2.5 s, limit 2.4); the mirror's housing dark at night on a phone; the door gaps' dark dots from 10 m; kerb pictures.
4. Leave the way players get it to job 3: keep the switch closed on your branch, but build so that opening it is one line.
5. Tests: halo, halo-cockpit, halo-drive, halo-memory, vespera, vespera-cockpit, vespera-frames, ultra-garage, ultra-garage-render,
   menu-cars-hd, getout-doors (`--halo`, `--vespera`, the Rossini GT), getout-abort `--halo`, transitions, no-new-programs, phone-budget,
   `regression --only=boot,venues,modes`.
**Goal: the merge pushed and building by 11:15 PM PT, all of it by 12:30 AM PT.**

## Job 3: how players get the Halo (new branch `claude/halo-rules-2026-12-27`, from `claude/pursuit-one`)
Decided by the owner on December 23 (DECISIONS): players get it both ways, "both": from cases and directly. "No don't make a guaranteed deal or
anything like that. Keep it like crash royale. And yes for this - A. Drive it right away (my pick): it starts at the starter car's speed, then gets
the Vela E's speed once they've earned that car. Nobody waits, and nobody pays for speed."
1. `src/ultra/rules.ts`: the Halo as an Epic case item behind one switch, like Luna's (`LUNA`, `offered`): item `oc_halo`, slot `body`, 675 gems or
   225 Style Credits directly, never cash. Six Epics share the tier's 9 % (1.5 % each); the four tiers' odds never move. A case issued before
   keeps its own pool. The screens work every figure out; none is typed in. No guarantee, no counter, no hint of one, anywhere.
2. `npm run store:sync`, `npm run store:check`, the server's copy, the ledger and cloud tests, the monetization document's lines.
3. The speed: with the Halo on, the car drives with the Rossini GT's numbers until the player has earned the Vela E, then with the Vela E's.
   Same physics, gears, sound and collision box as that car, to the bit (extend `halo-drive`). No screen may show or promise more. Records
   and boards carry the car whose numbers were driven. Pursuit, races and every scored mode: the same rule.
4. Every place that shows it: the case page's odds list, the case reveal (the car itself), Rewards, the direct buy, the Garage's card (badge
   Epic; Drive works at once for an owner without the Vela E; the facts say plainly which car's speed it has now and what changes it), the
   collection. Words for players, short and plain, our style; nothing about builders or tests.
5. Ages, parents, countries: as for every case item (13+, under 18 a parent or guardian says yes, US only, off in Belgium; under 13 cases are
   earned free only).
6. The Halo's model is not on your branch. Build and test with the switch and a stand-in, and make the last step one line for whoever joins.
**Goal: pushed by 11:45 PM PT.**

## Job 4: the OC Monarch, outside and motion (new branch `claude/monarch-2026-12-27`, from `claude/halo-2026-12-23`)
The owner's pictures: `owner-refs/oc-ultra-master-2026-12-16/OC_Ultra_Master/vehicles/hover/art/OC_Monarch.png`, `Monarch_Arrival.png`, words in
`Art_Prompts.md` and `README.md`; the plan and the owner's words: `owner-refs/briefs/prize-cars-2026-12-21.md`, build 2.
1. A floating luxury SUV, unmistakably that car: tall, upright, box-shaped with jewel-cut corners; obsidian paint with deep purple in the light;
   one blade of champagne gold along the roofline and down the rear pillar; two crisp double white light lines round the front corners; no
   wheels and no wheel openings; four square pads underneath with soft gold light and a breath of mist; ivory seats behind smoked glass; four
   flush doors; its own rear (none is drawn: carry the double light lines round the back in red). **The front must not read as a real maker's
   radiator:** no bright upright slats. Keep the idea (a tall dark relief mask between the lights, a small gold OC) but flush, dark on dark, cut in
   our own facets.
2. A body like the Halo: a row in `BODIES` (`src/ultra/atelier.ts`), donor the Vela E, its own files `src/ultra/monarch*.ts`, built on the Halo's
   machinery (`halo*.ts`, `src/game/vehicle/hover.ts`): it hovers, bobs, settles on its pads when parked, opens the driver's door (front hinged),
   lights up and lifts off. It stays inside the donor's collision box in length and width; it may be taller. Never slower or faster.
3. Standard: the paid cars. 90,000 to 150,000 triangles at `high`; 45,000 or fewer and 18 draw calls or fewer at `phone`; Retro Low its own
   simple, good version. A driver seen through the glass; its mirror in the wet street; parked in HD at both venues.
4. **It stays in the owner's test build only** (the `__PRIVATE_GARAGE__` gates), as `oc_monarch`, offered nowhere, until the owner decides how
   players get it. No price, no odds, no hint.
5. Order: shape first. Push a first sheet (front three quarter, side, rear three quarter, day and night, beside the owner's picture) as soon as it
   is recognisable; I look at it, then you finish. Then motion, then tests of its own modelled on `tests/halo*.mjs`.
**Goal: the first sheet by 12:15 AM PT.**

## Job 5: the OC Monarch's cockpit (new branch `claude/monarch-cockpit-2026-12-27`, from `claude/halo-2026-12-23`)
Owner: "And give you the new cars a unique cockpit as well too - whether ultra super simplistic, or one has ambient lighting, one looks old school with
widgets and buttons, etc." The Monarch is the one with ambient lighting: a lounge that glows. The table in `prize-cars-2026-12-21.md` binds:
midnight leather, brushed gold, smoked glass; a two-spoke wheel in quilted leather with a gold ring in the hub; a wide curved screen with a soft
glow behind it (speed in the middle, music and map at the sides); light lines in the doors, dash and floor that change with the hour, the music's beat
and the heat level; a ceiling of small stars; the light breathes when you stop and runs forward when you launch.
1. Its own file `src/preview/cockpit-monarch.ts` and test page, reached through the table in `cockpits.ts`, modelled on `cockpit-halo.ts` and
   `cockpit-vespera.ts`. Every value it shows is the game's real one. Upright, wide and proud like an SUV's, but the road stays as free as in the
   Halo: the driver's eye is the donor's.
2. The rim is one the hands already know (the shared one or the thin one in `src/preview/spec.ts`), because everyone's new hands come tonight.
3. By night it is the star of the show, by day it is calm; on Retro Low it has its own simple glow. Reduced motion: no pulsing. No light may
   blink faster than three times a second.
4. Cost: no more than the cockpit it replaces on a phone; no new program while driving; mirrors, warnings, sun shade, left and right turns, upright
   and sideways as today.
5. First pictures as early as you can (day, night, Heat 5, upright and sideways), then finish, then `tests/monarch-cockpit.mjs` modelled on
   `tests/halo-cockpit.mjs`.
**Goal: the first pictures by 11:45 PM PT.**

## After that (main chat)
The order into the live game: the Rovente's front, everyone's hands, the Halo, each with its own release tests. The Monarch is shown to the owner first,
with one question: how players should get it.
