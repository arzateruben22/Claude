# swat: faults found in the joined game, each confirmed by a second agent

Found at a71944c4f on `claude/v117-try` (line numbers are from that commit). Four readers and four sceptics, Dec 27, 2026, 3:48 to 4:07 PM PT.
`blocker` and `fix before live` must be repaired before v117 goes live. `later` is repaired now only where it is a small safe edit in files this job already owns.

## screen P1 · blocker · The red SWAT tab stays on screen in the next Free Drive after a run ends at (or near) a SWAT wall

**Where:** src/ui/HUD.tsx:166-191 (hidden is only set inside `if (pu)`), HUD.tsx:507 (.hud-swat sits outside .hud-heat); src/game/Game.ts:6462 (pursuit is null outside a Pursuit), Game.ts:5365 (wall), src/game/pursuit/Wall.ts:62 (next)

**The moment:** 1. Pursuit, Heat 5. You touch the SWAT wall, or end the drive from Pause while the tab is showing. 2. Results card, then Main menu. 3. Start Free Drive. A glowing red tab with a shield, "SWAT" and "Now" (or the last "3 s") stands on the left edge at 35 % of the height for the whole drive, although Free Drive has no police. It only goes when another Pursuit starts. Every size, skin and HUD style has it, desktop too.

**Why it is real:** I followed it to the end and found nothing that stops it.

- HUD.tsx hides .hud-swat only inside `if (pu)` (the line `swat.current.hidden === pu.wall >= 0`), and the tab is a sibling of .hud-heat, not inside it.
- After a touch the wall stays live and called. `passed` only comes when m < -long - half the car (Wall.ts tick), and the car stands at the wall, so hudChase() keeps returning wall = 0 ("Now").
- On the results card and in the menu the whole .hud is hidden (visible = playing), so nobody notices it there.
- startAttract() sets attract = true, so sendHud() sends pursuit: null, and that skips the block.
- prepareRun is fully synchronous from attract = false (Game.ts:2156) to the new `pur` with on = false. publish() in between only reports the stage, so no HUD frame with wall = -1 slips in.
- The HUD stays mounted, and React does not touch `hidden` because the prop never changes.
- The only CSS that hides the tab is .hud-swat[hidden].

Every run that ends "Stopped by SWAT", followed by Free Drive, shows the red tab for the whole drive, at every size and on a desktop. So does any run ended by a bust or from Pause while the tab is up. Restarting straight into Pursuit clears it, which is why the job's own tests did not see it. v116 has no such tab.

**The repair:** src/ui/HUD.tsx: delete the comment and the two swat lines inside `if (pu)`. Directly after the closing brace of `if (heat.current) {...}` (before the siren line) add: `const wall = pu ? pu.wall : -1; if (swat.current && swat.current.hidden === wall >= 0) swat.current.hidden = wall < 0; if (wall >= 0) put(swatT.current, 'swat', wall >= 0.5 ? `${Math.round(wall)} s` : 'Now');`. In tests/swat-wall.mjs add: touch a wall, quit to the menu, start Free Drive, wait for a HUD tick, and assert that .hud-swat has `hidden`.

## pursuit P1 · fix before live · The SWAT walls nearly shut out the Golden Ribbon, and a run that is due one keeps going quiet instead

**Where:** src/game/pursuit/loop/LoopTrack.ts:184 (place: no = 'swat') and :130 (lull / rest); src/game/pursuit/Wall.ts:91 and place() (the next wall stands as soon as one is passed); src/game/Game.ts:5389 (X.clear = loop.seeking); src/game/pursuit/loop/loop-table.ts at.lull / at.rest

**The moment:** 1. A run is one of the 1 in 16 that may meet the ribbon, and the player has held Heat 5 for 60 s. 2. The ribbon may only come if no SWAT wall stands between the car and its landing. It is 3,532 m long with its climb and landing, so it needs about 4.8 km or more free of walls. 3. The next wall takes its place 1.25 to 1.9 km ahead almost the moment the last one is passed, so one nearly always stands there. 4. The chase then goes quiet for 8 s (no new wave, spikes, jets or wall), carries on for 8 s, goes quiet again, and so on. At 175 mph a wall can take 24 s to reach, so 8 s is usually too short. 5. The player gets a Heat 5 that keeps pausing and usually no ribbon before the run ends.

**Why it is real:** Proven twice in the real game in Node at a71944c4f. (1) The reader's check repeated: the ribbon came in 12 of 12 with walls off and 3 of 12 with walls on, 283 looks refused for 'swat'. (2) The project's own kind of run: the average bot, seeds 1 to 30, every run allowed the ribbon. Of the runs that held Heat 5 for 60 s it came in 15 of 15 with walls off and 7 of 15 with walls on (47 %). tests/pursuit-loop.mjs --only=runs asserts at least 70 % over 200 runs, so it should fail; I did not run that test itself. The code: LoopTrack.place (line 184) refuses while any unpassed wall stands before s1 + 620 + 230 m, about 4.8 km. SwatWall.tick places the next wall 1.25 km or more ahead in the first step in which none is unpassed. 'calm' holds that back only for the 8 s of A.lull, and then come 8 s of A.rest. v116 had no walls and no such refusal. It touches the 1 run in 16 that may meet the ribbon, but that is the rarest find in the game and more than half of them are lost. IMPORTANT: the reader's fix (no new wall once the ribbon is earned) is too late for real runs. With it the same bots met it in only 8 of 15, because the last wall placed before 60 s still stands up to 24 s ahead and the run often ends first. Holding new walls back from 36 s of Heat 5 gave 14 of 16.

**The repair:** Hold new walls back before the ribbon is due, not after. 1. loop-table.ts, block `at`: add `bare: [36, 120]` (s of Heat 5 held between which a run that may still meet it gets no new SWAT wall). 2. LoopTrack.ts, beside `seeking`: `bare(heat: number, held: number) { return !this.free && this.chosen && this.mode === '' && this.finds.open && heat >= LOOP.heat && held >= A.bare[0] && held < A.bare[1]; }`. 3. Chase.ts: a field `bare = false;` beside `clear`, and in tick() the last argument of this.swat(...) becomes `kept || this.bare`. 4. Game.ts:5389: `X.bare = !!this.loop?.bare(P.heat, X.bar.held);`. Waves, spikes and jets are untouched, and so is every run that is not chosen. Walls already standing stay. Tried in Node by wrapping Wall.tick from 36 s on, without the upper limit: 14 of 16. The upper limit of 120 s only makes sure walls return where the road never has a place for it; I did not test it, but with walls off every ribbon came by 81 s. Then run tests/pursuit-loop.mjs --only=runs,rare.

## pursuit P2 · fix before live · App build: continue after a SWAT hit can put you back stopped against the same wall, and the run ends again 3 s later

**Where:** src/game/Game.ts:5327-5329 (intoWall sets the place 60 m past the wall, then returns), :5236 area ('if (playing && this.pur.on && !this.over) this.pursuitTick', same step), :5441 (pursuitTick overwrites that place)

**The moment:** iPhone app with ads only. 1. You touch the wall at Heat 5 with no police unit within 42 m. 2. 'Stopped by SWAT · Watch an ad to continue' comes up and promises 'You pick up from just past the wall'. 3. You watch the ad. 4. The car stands in the far left lane at 0 mph with its nose on the wall. 5. You hold the gas, and 3.0 s later the run ends with 'Stopped by SWAT' for good.

**Why it is real:** Followed and run in Node with the app switch on. intoWall (Game.ts:5327) writes the place 60 m past the wall, sets hold and returns. The same simulate() step still reaches line 5236, because `over` is false. In pursuitTick, crashed() has just set P.free = 4, so the floor is off and under = 0. With no unit within 42 m copSlow is false and bust is 0, so line 5441 overwrites the place with the car at the wall. Result: put back at -2.0 m, lane 1, 0 mph, and the run ended 'Stopped by SWAT' 3.02 s after the continue with the gas held. With a unit close by it was right (+82 m, lane 3). In the average bot's Heat 5 no unit was within 42 m for 68 % of the time. New in v117 and app build only: IOS_APP is false on the web, so the owner's live link is not touched.

**The repair:** Game.ts:5236: `if (playing && this.pur.on && !this.over && !(IOS_APP && adHooks.run.hold)) this.pursuitTick(dt, view);`. It needs P3's fix with it: otherwise the next steps of the same frame call intoWall again and write the place anew with the stopped car's speed.

## pursuit P3 · fix before live · App build: the continue card can come up over a run that has already ended, so the ad gives nothing

**Where:** src/game/Game.ts:4529 (the frame loop's 'while (this.acc >= DT && steps < 12)' does not look at run.hold), :5329-5331 (wall), :5459-5460 (bust); src/game/Game.ts:1646 (continueChase returns when over)

**The moment:** iPhone app with ads only. Bust: 1. The Busted meter fills and the card comes up. 2. The next 1/120 s step in the same frame finds the offer already made and ends the run. 3. The results open under the card. 4. The player watches the ad and nothing continues. At 60 frames a second a frame holds two steps, so this is about every other bust. The SWAT wall has the same fault when three more steps are left in the frame, which needs about 30 frames a second or a hitch.

**Why it is real:** Run in Node. After the card of a bust the very next step ends the run ('Busted'). After the wall's card the third further step ends it, at 134, 174 and 224 mph, gas on or off. The frame loop (Game.ts:4529) checks run.hold only once before its `while`. fastForward does check it each step (line 7080), which is why the app test never sees it. continueChase returns at once when `over`, so the ad gives nothing. The bust half is in v116 with the same lines, so it is an old fault; the wall half is new and needs three steps left in the frame (about 30 frames a second or a hitch). App build only.

**The repair:** Game.ts:4529: `while (this.acc >= DT && steps < 12 && !(IOS_APP && adHooks.run.hold)) {`, and the line after the loop: `if (steps === 12 || (IOS_APP && adHooks.run.hold)) this.acc = 0;`. The second half matters too: otherwise alpha = acc / DT stays over 1 while the card is up and the car is drawn ahead of where it is. In the web build both fold away.

## pursuit P4 · later · 'That car just beat the jets!' is mostly not said any more

**Where:** src/game/pursuit/Chase.ts (tick: radio.say('outran', t, false, true) as the golden run ends; swat(): radio.say('wall', t, true)); src/game/pursuit/radio.ts say() (a booked line still loses to the 8 s quiet)

**The moment:** 1. Heat 5: the jets are called and the player outruns them. 2. The 6 golden seconds at x5 run. 3. Somewhere in the 9 s from the jets' call to the end of the golden run a SWAT wall is called. 4. That line starts 8 s of radio quiet. 5. The golden run ends and its line, text and voice, is silently dropped.

**Why it is real:** Counted again in the real game on four stretches, car held at 179 mph. With walls off the line was said for 11 of 11 golden runs, with walls on for 5 of 12. The code: swat() says 'wall' with cut = true, which sets quiet = 8. 'outran' is said once as `booked`, and say() refuses anything but a cut while quiet > 0. In v116 the golden run kept the air reserved and nothing could cut into it but a change of heat. The points are paid; only the reward's text and voice are lost, at a moment players work for.

**The repair:** Chase.ts: a field `private beat = false;`, set to false in reset(). Where the golden run ends, replace the say with `if (this.gold <= 0) { this.gold = 0; this.beat = bar.heat >= 5; }`. After that block add: `if (this.beat && (bar.heat < 5 || (this.radio.left <= 0 && !this.due))) { this.beat = false; if (bar.heat >= 5) this.radio.say('outran', t, true); }`. The wall's own line still goes first, because swat() runs earlier in the step and `due` is respected. Tried in Node: 10 of 12 golden runs told, at most 1.4 s late, and all 19 of 19 wall lines still said. Without walls nothing changes (11 of 11, 0 s late).

## pursuit P5 · later · App build: after the continue, the wall you crashed into pays a near miss

**Where:** src/game/pursuit/Wall.ts:85-90 (gap is kept below 0 at the touch, then 'passed'); src/game/pursuit/Chase.ts swat(): 'if (w.gap < shave)'; src/game/Game.ts:5583-5588

**The moment:** iPhone app with ads only, once P2 is fixed (or with a unit on you). The car is put back 60 m past the wall. In the first step the game sees the wall go by at -1.85 m and shows 'Near miss +1875' with the whoosh, beside 'Chase continued'.

**Why it is real:** Run again: the gap kept at the hit is -1.85 m with `passed` false. After being put past the wall the toast is 'Near miss +1875' and near misses go from 1 to 2, with combo still 7.5. One correction to the reader: once P2 is fixed this mostly goes away for a head-on hit, because the step of the hit no longer runs Wall.tick and gap stays at 99. It stays for a hit from the side, where the gap was already counted down beside the wall; that part I only read. App build only, in a run that is already off the board and earns nothing.

**The repair:** Chase.ts swat(): change `else if (w) { if (w.gap < CHASE.swat.shave) ...` to `else if (w && !w.hit) { ...`. intoWall sets w.hit before the card. In Game.intoWall, on the line with `this.walled = true`, add `this.combo = 1; this.comboT = 0;` as the other crashes do.

## pursuit M1 · later · App build: a continue after an ordinary bust can put you back in front of a SWAT wall you had already passed, and it is never announced again

**Where:** src/game/Game.ts:1642-1658 (continueChase puts the car at the snapshot, line 5441) with src/game/pursuit/Wall.ts tick(): `if (w.passed) continue;` and next() skipping passed walls, while hit() tests every live wall

**The moment:** iPhone app with ads only. 1. Heat 5: you are in the far left lane, a SWAT wall is called, and you drop under 175 mph. 2. You move over and pass the wall, stay too slow and are busted some 300 m past it. 3. You watch the ad. 4. The car goes back to the last place where you were still fast enough: in the far left lane, before that wall. 5. The wall still stands (it goes only 420 m behind you), but it counts as passed: no radio line, no mark on the HUD. 6. If you keep your lane the run ends about 5 s later with 'Stopped by SWAT'. Run in Node with the app switch on: busted 289 m past the wall, put back 381 m before it in lane 1, wall live and passed, hit after 4.7 s, HUD mark never shown. It is rare: you must have been in that lane, and the bust must come within about 440 m of the wall.

**Why it is real:** (found by the second agent)

**The repair:** In continueChase, right after placeCar: `for (const w of this.chase.wall.list) if (w.live && w.path === this.path && w.s > this.phys.s) { w.passed = w.called = w.hit = false; w.gap = 99; }`. The wall is then called, spoken and marked again in the next step like any other. After a wall hit nothing changes, because the car stands past that wall.

## screen P3 · later · The SWAT tab covers the start of its own radio line on shorter screens, including a normal iPhone Safari tab

**Where:** src/ui/styles.css:2308 (.hud-swat top: 35 % of the height); src/ui/hud-neon.css:256-257 (.heat-radio at --plate-b + 104 px, under the mirror; sideways + 8 px)

**The moment:** Heat 5, about five seconds before a wall. "SWAT One: SWAT wall, far left." and the tab appear together. On a short view the tab lies over the first 52 px of the line, so the words "SWAT One" are cut or hidden during the 2 s the warning shows. On the shortest view the tab also stands on the bottom of the mirror.

**Why it is real:** The numbers hold. In the job's 393x739 picture the plate ends at y 114, the line is y 218..243, x 10..206, and the tab is x 0..62 from y 259: 16 px clear. The line hangs in pixels (--plate-b + 104) and the tab at 35 %, so with the same plate:
- 375x667: the tab starts at 233, 10 px into the line.
- 393x659: 231, 12 px into it.
- 393x852 with a 59 px top inset: the line ends at 302 and the tab starts at 298.

Both appear on the same HUD tick, when the wall is called, and the tab is later in the page, so it paints over the line. The line shows for 2 s (CHASE.radio.show).

I rate it lower than the reader because what is covered is only the sender's name. "SWAT wall, far left." stays readable, and the tab and the heat box say SWAT too. The owner's own view (393x739) is clear. Sideways at 393 high the two just touch (line to about 138, tab from 137.5); at about 340 high they overlap. The sideways plate height is computed from the rules, not measured.

**The repair:** src/ui/hud-neon.css, after line 257, two rules. Upright: `.app[data-skin][data-hud="pp"] .hud-swat { top: max(35%, calc(var(--plate-b, 118px) + 136px)); }   /* (under its own radio line on a short view) */`. At 393x739 that is 250, so 35 % still wins and nothing moves. Sideways do NOT push the tab down: at 340 high it would reach the DRIFT chip over the pad. Move the line aside instead while the tab is up: `.app[data-skin][data-hud="pl"]:has(.hud-swat:not([hidden])) .heat-radio { left: calc(var(--sa-l) + 68px); }`. The sideways rule relies on P1's fix, so that the tab is really hidden when there is no wall.

## screen M1 · later · The SWAT tab is set in the phone's system font, not the game's

**Where:** src/ui/styles.css:2308 (.hud-swat: font 800 14px/1.15 var(--font-ui, system-ui, sans-serif))

**The moment:** Heat 5, every wall call: "SWAT / 4 s" on the left edge is in the system face, while the speed, "Heat 5" and "SWAT wall · 4 s" beside it are in the game's Chakra Petch. It can be seen in the job's own picture sun/swat/p3/r-day-call.jpg. --font-ui is not defined in any file in src or in the pages; the game's token is --f-ui (styles.css:97), so the fallback always wins.

**Why it is real:** (found by the second agent)

**The repair:** styles.css:2308: replace `var(--font-ui, system-ui, sans-serif)` with `var(--f-ui)` and the weight 800 with 700, as the rest of the HUD uses. Nothing else changes.

## words W6 · later · The continue ad is now also offered after hitting the SWAT wall, but the app's first ad question, the store texts and the project's rule say only after a bust

**Where:** top-speed-ultra/src/game/Game.ts:5315-5332 (intoWall); top-speed-ultra/src/ads/AdLayer.tsx, the 'Ads in OC Ultra' card ('after a bust in Pursuit you can choose to watch one'); top-speed-ultra/ios-app/store/listing.md:52-54, 118-119, 124; top-speed-ultra/ios-app/store/age-rating.md:30; top-speed-ultra/PROJECT_OC_ADS.md:25; the Ads rule in CLAUDE.md

**The moment:** App build only. At first start the player reads that an ad can be watched after a bust. In a run they touch the SWAT wall and the card 'Stopped by SWAT. Watch an ad to continue the chase?' appears. Apple's reviewer reads the same 'after a bust' wording in the review notes.

**Why it is real:** Proven, app build only. Game.ts intoWall calls adHooks.bust(WALLED), and AdLayer then shows the card headed 'Stopped by SWAT'. The consent card in the same file (AdLayer.tsx:152) still says 'after a bust in Pursuit', and the project's Ads rule in CLAUDE.md says 'once after a bust'. The job's brief does order the continue at the wall ('the optional "continue" ad still works and puts you back clear of the wall'), so the code follows its brief; the owner's own words don't cover it. The reader missed two places: site/privacy.html:76 ('after you are busted'), and the Remove ads text in src/store/catalog-app.ts:18 ('so there is no continue after a bust'). The app isn't released, so nobody sees it with v117 on the web.

**The repair:** Keep the code and ask the owner to confirm 'after a bust or a SWAT stop'. Then change 'after a bust' or 'after being busted' to 'after the police stop you' in AdLayer.tsx:152, catalog-app.ts:18, site/privacy.html:76, ios-app/store/listing.md:52 and :118, ios-app/store/age-rating.md:30, PROJECT_OC_ADS.md:25 and the Ads rule in CLAUDE.md. Leave listing.md:124, the reviewer's steps: 'slow down ... until Busted' is still right. If the owner says no: delete the `if (!adHooks.run.offered && adHooks.bust?.(WALLED)) ...` line in intoWall.

**DECISION (main chat): keep the code (the brief ordered it). Change the wording to 'after the police stop you' in the places the finding names, except CLAUDE.md: that rule is the owner's; the main chat asks the owner and edits it.**

## words W7 · later · The age-rating answers describe Pursuit without the SWAT team and its shields

**Where:** top-speed-ultra/ios-app/store/age-rating.md:14-17 and :53

**The moment:** The owner fills in Apple's age questionnaire from this file. The reviewer plays to Heat 5 and sees a team in dark gear behind riot shields at a barricade that the player's car can hit, which the notes do not mention.

**Why it is real:** ios-app/store/age-rating.md:15 describes only following cars and the Busted bar. show/swat.ts draws a team with helmets and shields behind a barrier that ends the run on touch. The answers stay correct: nobody carries a firearm (swat.ts:5), the team stands behind the wall, and there are no injuries. So this is an incomplete description, not a wrong rating.

**The repair:** ios-app/store/age-rating.md:15, after 'a "Busted" bar fills while a unit is close;' add 'at Heat 5 a SWAT barricade can close the far left lane, with officers behind shields, no firearms; touching it ends the run and hurts nobody;'. Before submission only.
