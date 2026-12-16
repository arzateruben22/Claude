# One-drive audit · 2026-12-16 ~2:35 PM PT

Owner, ~2:06 PM PT: "everything can be accessible in one drive with no pause screen unless we choose to land there
directly" (CLAUDE.md, "One drive, no loading screens"). Three auditors (code, player journeys, tests) and a planner who
re-checked every break against the code (workflow `wf_18fa4642-119`), on `claude/pursuit-one` after round 7 (#45, #47)
with #46 and the five round 8 branches read from their PR heads.

## 17 places that still stop the drive

1. **Go to a venue from the freeway parks you on the off-ramp behind a 1 s blackout** (codex-round, medium (already written in #46))
   - Where: `src/game/Game.ts:3336-3339 (the ARRIVE_M trigger), 4469 (the fade); tests/regression.mjs:8666-8682 asserts this behaviour`
   - What the player sees: About 1 s of black (360 ms fade, 240 ms hold, 420 ms back). The car is then stopped about 80 m short of the street, under "Drove <street> to <venue> · automatic parking from the exit". The player never reaches Anaheim's streets. Triggers: Go to, World Map Navigate or Auto-drive to Diamond Boulevard or Vega & Vinnie's from a freeway. It also fires on any venue ramp (124, 573, 1142, 1264, 562) while a freeway Go to is active, because `district` is false whenever routeTarget is set.
   - Fix: Merge #46 (origin/codex/r7-streets 408e2f762) once QC passes. It removes the ARRIVE_M auto-park branch and sends routed venue trips into Anaheim with StreetDirections. Then delete ARRIVE_M. Rewrite regression 8666-8682 to assert the lot is reached by street with no [data-veil] above 0.
2. **A "Park at <venue>" button on the freeway off-ramp blacks out and parks you on the ramp** (codex-round, small code, medium test rewrite)
   - Where: `src/game/Game.ts:4448 (localVenue returns vramps().get(path) when !this.city), prompt at 4295, src/ui/App.tsx:838-842, fade at 4469`
   - What the player sees: During an unrouted drive down a venue ramp, before the street, a Park button shows. Tapping it gives the same 1 s blackout and leaves the car parked on the ramp, not at the lot. #46 keeps this path: its comment says "the optional shortcut on an unrouted exit ... still use automatic parking", and it hides the button only while routeVenue is set.
   - Fix: Make localVenue() return undefined when !this.city, so Park only shows at the lot in Anaheim. jumpToVenue passes vr explicitly, so it is unaffected. Move the regression checks that place the car on ramp 1142 or 124 and call arriveVenue() (regression.mjs 8730, 8764, 8847, 9255, 9406) onto the street approach anaheim-park uses (links 880 and 745).
3. **Get out after a freeway park fades to black and shows the venue's full loading screen** (codex-round, small (after the items above))
   - Where: `src/game/Game.ts:4648-4667 (getOut with no CabinStep: fade(true) at 4650, app display none, fade back at 4667); src/onfoot/embed.ts:162-167 (#loading is hidden only on the staged path)`
   - What the player sees: A fade to black, then the driving view is hidden. Next comes the venue's own loading card (the V&V art and bar, or Diamond Boulevard's "Drawing the lot…") before you can walk.
   - Fix: This goes away once the freeway Park, the routed park and the direct link's ramp landing are gone. After that, every Get out goes through stageVenue and CabinStep. Keep the !cross branch for handoff (direct link) only, and assert that it never runs without a handoff. Rewrite regression 8679-8682, which asserts gameHidden.
4. **Drive / Drive on after a freeway park or a direct link fades to black and teleports you to an on-ramp** (codex-round, medium)
   - Where: `src/game/Game.ts:4780-4794 (fade(true), placeCar(onRampNear) at 4783-4784, up to 300 build steps at 4788, fade(false) at 4794)`
   - What the player sees: Black, then the cockpit at 0 mph at the start of an on-ramp up to 1.5 km away, with "On the ramp to <freeway>". You never see the lot exit or the street.
   - Fix: Once every arrival happens in Anaheim (the items above, plus the direct-link item below), Drive always takes the city branch at 4763: CabinStep.returnToSeat, then drive out from your own bay. Delete the fade and onRampNear branch. Rewrite regression 8710-8714, 8759 and 8827-8833 to assert the car is back in its own bay with the same pose, as anaheim-park.mjs:195 does.
5. **Both direct venue links park the car on the freeway ramp, so leaving them is the teleport above** (codex-round, medium)
   - Where: `src/game/Game.ts:4476-4485 (jumpToVenue: start at STARTS[0], then placeCar on vr.path at 4480)`
   - What the player sees: The ?venue=stoppage and ?venue=lot57 landings themselves are fine. Walking back to the car and tapping Drive gives the blackout and the jump to an on-ramp.
   - Fix: Land in Anaheim. Use the city start at the lot (CITY_STARTS has LOT57_START; for V&V use the StreetDirections lot point near -6621,-9343), call arriveVenue with this.city set, then getOut with the title handoff on the staged path. Keep vv-title.mjs passing. Extend it, and add a ?venue=lot57 test, to walk to the car, tap Drive and audit frames as anaheim-park does.
6. **Dead-end roads teleport the car (rejoin)** (fable-design, large)
   - Where: `src/game/Game.ts:2797-2825, called at 3343`
   - What the player sees: An instant cut with no fade. At the end of an off-ramp with no streets, the car is placed on an on-ramp within 700 m at 12 m/s ("Back on: X"), or on the last freeway at 15 m/s. At a freeway's map edge it is flipped onto the opposite carriageway at up to 25 m/s ("End of the freeway. Turned around: X"). In Pursuit every exit does this, Anaheim's included, because venueAllowed is Free Drive only.
   - Fix: #46's FreewayReturn loops replace many of these. HANDOFF:13 says 79 cuts still need a designed return: all 130 proposed I-405 North joins hit a rail, and 78 others fail on spacing, conflicts or grade. Design returns for the rest, and let Pursuit enter Anaheim on its exits. After that, rejoin() stays only as a guard, with a test proving it never fires.
7. **With a freeway Go to active, an Anaheim exit doesn't enter the city and ends in a teleport** (codex-round, small)
   - Where: `src/game/Game.ts:3261 and 3336 (`!this.routeTarget` in both district checks); #46 relaxes this only for routeVenue (r7-streets Game.ts:3301)`
   - What the player sees: You are routed to a freeway and take an Anaheim exit by choice or by mistake. There is no street preview. At the end of the ramp comes rejoin's "Back on: X" cut. On a venue ramp you get the 1 s blackout auto-park instead.
   - Fix: Drop `!this.routeTarget` from both checks, on top of #46. After enterCity (which clears the route), re-issue the freeway target through navigateTo so StreetDirections guides you back out, as updateDeparture does in reverse. Add a routed-exit case to anaheim-approach.mjs.
8. **CA-22 exits 339 and 1016 jump the car onto The City Drive ("Map gap skipped")** (fable-design, large)
   - Where: `src/game/Game.ts:418-422 (placeCar at 419, toast at 421); src/game/anaheim/District.ts:70 and 105; tests/anaheim-approach.mjs:21 asserts it`
   - What the player sees: The freeway and its traffic vanish in one tick. The car reappears about 0.5-0.8 km away on The City Drive, facing π, with "Anaheim · Map gap skipped".
   - Fix: Needs street data south of the current extract from a licensed source; HANDOFF:13 keeps it open until then. Interim owner decision: drop 339 and 1016 from ANAHEIM_EXITS so they act as ordinary ramps with a designed return loop. Then change the test to assert no teleport.
9. **Go to an unreachable freeway from Anaheim teleports you out of the city** (claude-now, small)
   - Where: `src/game/Game.ts:2048-2059 (leaveCity, placeCar(best,4,0,0), stream(100))`
   - What the player sees: The city vanishes, with a hitch from the synchronous build. The car appears at 0 mph on a distant entrance ramp, with "No street link · Starting on the X ramp". Trigger: in Anaheim, Go to a direction no mapped entrance reaches (CA-73 or CA-261 North, per the comment).
   - Fix: Never move the car. Use StreetDirections to reach the nearest entrance whose freeway net.route reaches the target, and let the freeway navigator take over after the merge. Otherwise refuse with a toast, as the venue case already does. Add this case to transitions.mjs, asserting the pose does not change.
10. **Activity finish freezes the world under a modal dialog** (codex-round, small)
   - Where: `src/game/Game.ts:345-350 (settleActivity suspends audio), 2959-2964 and 3299 (the frame loop and simulate stop on outing.finished); src/ui/Activities.tsx:47-51 (showModal)`
   - What the player sees: Crossing a sprint's finish, delivering, or taking the activity photo freezes the car mid-motion and cuts the sound. A modal (Sprint finished / Car delivered / Photo taken) then blocks the drive until you press Try again or Keep driving.
   - Fix: Stop only the activity's clock. Keep simulate, traffic and audio running, and show the result as a non-modal card the player can drive away from; Keep driving just dismisses it. Optionally, Try again re-arms in place (guide back to the start) instead of App.startActivity's full start().
11. **Delivering a phone errand ends Free Drive** (codex-round, small)
   - Where: `src/game/Game.ts:3582 (errandTick calls endRun('Delivered')); endRun at 3607-3645`
   - What the player sees: Taking the errand's exit takes control away ("Delivered with … to spare"). 1.2 s later the end card replaces the drive.
   - Fix: Pay that errand's job and toast it, then clear this.errand so endRun cannot pay it twice. Keep driving.
12. **Parked at an Anaheim lot, the whole city freezes** (codex-round, small)
   - Where: `src/game/Game.ts:3301 returns before city.time and city.traffic.step (3380-3383)`
   - What the player sees: Every car on the street, the signals and the city clock stop moving while the Get out / Drive on panel is up. They resume when you drive.
   - Fix: While parked, keep stepping city time, local traffic and the departure or approach previews. Freeze only the player car's physics, and keep collisions with the parked car.
13. **Crossing an Anaheim seam before its preview is ready pops the world** (codex-round, medium)
   - Where: `src/game/Game.ts:397-408 (enterCity without a preview clears roads, terrain and traffic, then stream(25)), 458-460 (updateDeparture without a departure preview: city.dispose plus stream(60)); applyQuality clears both previews at 2156 and 2168`
   - What the player sees: No fade, but the freeway and its traffic vanish in one tick and the district appears after a long frame. Leaving town does the reverse. It happens on a fast entry before v.city.ready, on a slow phone, or after a preset change on the ramp.
   - Fix: Never cross either seam without its preview. Start building earlier, ease the car's speed on the ramp as #46's autopilot does, and keep the previews across a preset switch. Add a frame-pacing assertion at both seams.
14. **Stepping down to the lot and back is still a renderer swap with stalls** (fable-design, large)
   - Where: `src/game/CabinStep.ts:58-60 (the head turn holds at 29% until the walk is ready); src/game/Game.ts:4534-4554 (parkGpu disposes driving textures and geometry); 4583-4586 (app hidden, the venue renderer presented)`
   - What the player sees: If you tap Get out before the walk is built (within 0.4 s of parking, or on a slow phone), the head turns and waits with the controls off. The first walking frame can freeze for about 1.2 s (PROGRESS v69). Pavement and shadows change between the two renderers. Drive back freezes while every disposed texture re-uploads. Scorecard 1a still lists "pavement changes, slow ticks".
   - Fix: Short term: stage the walk at the approach (preloadWalk), skip parkGpu's texture disposal when there is memory headroom, and re-upload in stages while CabinStep returns. Long term: one renderer, or a swap with no stall. Tighten anaheim-park.mjs so it catches these (see untested).
15. **Pursuit, the street chases and the standing mile can't be reached or left within one drive** (fable-design, large)
   - Where: `src/ui/App.tsx:446 (drive() calls Game.start, loading at Game.ts:1204), Start pursuit at App.tsx:734, chase tiles at 566, Club.tsx:50; the end card from endRun (Game.ts:3607-3645, App.tsx:961), Drive again at 1009; the iOS continue hold at Game.ts:3554 and continueChase placeCar at 815`
   - What the player sees: From Free Drive the path is End drive, end card, menu, Start pursuit, then a loading screen (and a 3 s intro on the first run). Busted, a crash or an escape takes control, and 1.2 s later an end card covers the drive. Drive again is another loading screen. The iOS build also freezes the world under the continue card, then places the car back.
   - Fix: Add in-drive starts at the current pose, with no leaveCity, placeCar or prebuild and only the 0.5 s flash intro: Pursuit from the HUD or radial or a patrol encounter, chase markers in Anaheim like the activity markers, and a standing-mile marker on I-405 North. When a run ends, drop back into Free Drive in place with a dismissible result card. The continue card is the owner's call (Codex may not touch ads). The menu starts stay allowed as direct landings.
16. **Closing time teleports you out of both venues** (claude-now, small)
   - Where: `src/onfoot/venues/sportsbar/main.ts:435 (player.place outside the main door); src/onfoot/main.ts:414 (the lot walk by the gate); re-checked every 60 s (sportsbar 1004, onfoot 811)`
   - What the player sees: Inside V&V or on its patio, or inside Diamond Boulevard's fence, you are suddenly standing outside with "… is closed · opens …". It fires on the live clock, or when you set a closed hour on the venue's clock.
   - Fix: Announce last call and walk the player out with player.goTo() (the Car button's path), or let them stay until they leave. No place().
17. **Overhead view toggle at V&V dips the screen** (claude-now, small)
   - Where: `src/onfoot/venues/sportsbar/main.ts:688; src/onfoot/sportsbar.html:108-110`
   - What the player sees: A 0.45 s dip to 90% dark violet (#0b0a18) on every switch into or out of the Overhead view during the walk.
   - Fix: Blend the camera instead (reuse gamecams' 0.5 s blend; overhead.moveTo already eases the target), then delete the #fade dip.

## Allowed (direct landings and the player's own pause)

- First boot loading screen (Game.ts:825 'Building the freeway').
- Direct venue links: ?venue=stoppage shows the VenueTitle art handing over to the bar's loading card, and ?venue=lot57 shows the game's loading screen, then Lot 57's (App.tsx:345). Only the landing is allowed; the way out is a break above.
- Menu starts through the loading screen (Game.ts:1204 'Merging onto …'): Start run, Start pursuit, chase tiles, the activity chooser, the club mile, Homes and World Map 'Start here', Restart on the pause screen, Drive again, and an activity's Try again (App.tsx:461).
- The Pursuit intro after a menu start (Game.ts:1265-1290): a 3 s skippable cinematic on the first run, a 1.6 s still under reduced motion, and a 0.5 s flash after that.
- The player-opened pause and its panels: Store, Map, Settings, Photo Mode, Go to, and Garage from the radial. They return to the same frame. A preset change inside Settings shows 'Preparing Ultra' (Game.ts:891); its side effect, clearing the ramp previews, is in the seam-pop break.
- The V&V HUD quality switch, 'Switching to …' (sportsbar/main.ts:707): a settings change the player picks. Optional: prepare it in the background.
- Auto-pause when the tab or app goes to the background (Game.ts:2577; not on foot).
- The 'Graphics reset' card after a lost WebGL context (Game.ts:2606, App.tsx:1049): fault recovery. Optional: auto-resume once the context is back.
- Double-tapping Car to skip to the car door (sportsbar/main.ts:673, onfoot/main.ts:537): the player's own shortcut.
- Leaving the page for Stripe checkout (store/payments.ts:165) and, on r8-cloud, Apple sign-in on the web or Restore and reload (Profile, menu only): the player leaves the game, and the drive is lost. Saving the pose and offering to resume is the owner's call, since the store is off-limits to Codex.
- Street ends in Anaheim (StreetGraph.ts:213): a curb, with no load or cut. #46's Turnaround bulbs replace them.
- Not rule breaks, but feel bugs to fix: tapping Park at speed zeroes the car in one tick (Game.ts:4460, no speed check), and the street-chase late-amber guard pins the car on the stop line (Game.ts:3318-3320).

## Journeys no test covers

- The end of an ordinary (non-Anaheim) exit ramp. rejoin()'s teleport: no test mentions rejoin, 'Back on' or 'Turned around'.
- Driving into a freeway's map-edge end. regression.mjs:1598 only checks that the end walls exist.
- Any exit taken in Pursuit, and any Anaheim exit taken with a freeway Go to active.
- Go to an unreachable freeway direction from Anaheim. transitions.mjs:41 only covers reachable I-5 North.
- Leaving after either direct link. vv-title.mjs stops at the first walking frame, and ?venue=lot57 has no test.
- A full rendered drive: freeway, exit, streets, park, walk, drive out, entrance, freeway, with traffic on, at Low, High and Ultra and at 375 and 1440. anaheim-approach and anaheim-return are simulation-only at Low/Retro. transitions.mjs calls leaveCity() and enterPath() directly. anaheim-park starts from placeCar at the bay and is hardcoded to Low/Retro, day, clear and the cockpit camera.
- anaheim-park.mjs's cover check cannot fail. audit.fades is never incremented (lines 97 and 211), [data-arrival] matches nothing in src, the veil only counts when opacity is exactly '1', and no loading cover is checked. No tick-gap budget is asserted, and liveTraffic is recorded but never asserted.
- Get out and Drive from the chase, hood, free-look or cinematic camera (CabinStep.rebase).
- Crossing an Anaheim seam before its preview is ready, or right after a preset change on the ramp.
- Activity finish followed by Keep driving (whether the world keeps running), and an errand delivery that should keep the drive going.
- Parked at a lot: whether city traffic and signals keep moving.
- Closing time while inside either venue.
- Ramp 791 (I-5 South to Katella) on the current branch. It is a venue ramp but not an Anaheim exit, so it may auto-park without a tap, depending on ramp 573's street station. Not checked.
- The house venue: not on this branch.

## Round 8

- None of the five round 8 branches adds an automatic fade, loading screen, teleport, setPaused or hold on a drive or walk path. Checked: codex/r8-garage 229e84221, r8-rewards 3de7ce6a6, r8-wardrobe c030c2c76, r8-showcase 9f154ac82 and r8-cloud b4d950875, diffed against c3d5ad305.
- Player-opened only, so allowed. Crew Arrival (r8-garage crew.ts:12-40) is a full-screen #030915 modal with Skip; it is offered by a button after the walk-in, and the venue loop holds while it is open. Also player-opened: the Ultra collection study in the Garage, the Wardrobe and Garage previews (they open on a Preview tap in Store > Rewards), Showcase (menu or hash link only, gated on inMenu), and Account & saves in Profile (sign-in uses location.assign, Restore uses location.reload at cloudSave.ts:23).
- Overlap with the breaks: r8-rewards credits a freeway-ramp park as the weekly 'exit' objective (events.ts:37-38, via the park hook `!this.city && this.path === vr.path`). Removing the freeway Park makes that branch dead, but the objective stays reachable through the city entry (viaExit). Update its test with that fix.
- Optional: Crew Arrival shows the dark panel before crew-shot.ts has loaded. Draw the first frame first.
- Not round 8, but new today: the in-progress claude/house-venue-2026-12-16 adds a third closing-time teleport ("Mara's shut the shop for the night", player.place to sideStep) and an instant park under reduced motion. Fix both with a walk-out before it merges.

## The planner's prompt for Codex

> In arzateruben22/claude, top-speed-ultra/, branch from claude/pursuit-one on top of #46 (codex/r7-streets) and open PRs into claude/pursuit-one that remove every automatic stop on a drive or walk path, keeping only direct landings (first boot, ?venue= links, menu starts) and the player-opened pause: (1) a routed venue Go to drives into Anaheim with no fade and no ARRIVE_M auto-park; (2) Game.localVenue returns undefined off the streets, so Park shows only at the lot; (3) jumpToVenue lands at the lot in Anaheim (a city start, arriveVenue with city set, then a staged getOut with the title handoff), so Drive uses CabinStep; then limit getOut's unstaged fade branch to handoffs and delete drive()'s fade and onRampNear branch; (4) drop !routeTarget from the district checks at Game.ts:3261 and 3336, and re-issue the freeway target through navigateTo after enterCity; (5) never cross either Anaheim seam without its preview (build earlier, keep the previews across a preset switch); (6) keep city time and local traffic stepping while parked; (7) an activity finish keeps the world, audio and car running under a non-modal result card; (8) an errand delivery pays and toasts without endRun; rewrite the regression.mjs venue checks (8645-8900, 9255, 9406) and the anaheim-approach and vv-title assertions that lock in the old fade or teleport; tighten anaheim-park.mjs (count any [data-veil] opacity above 0 and any visible .loadbar, .loading-screen, [data-vv-title] or #onfoot-host #loading on every tick, assert the largest tick gap and liveTraffic>0, take quality and style from argv); add a spy that fails if placeCar, car.teleport or fade() runs during play outside start(); and prove each fix with tests/transitions.mjs and tests/anaheim-park.mjs frames at 375 and 1440 on Low, High and Ultra with traffic on, plus a new rendered test for every journey that has none (the routed venue trip, the way out of both direct links, a routed Anaheim exit, traffic while parked, an activity finish, an errand delivery); do not touch ads, the store or payments.
