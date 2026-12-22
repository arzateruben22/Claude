# Cops and Robbers (third mode) - build brief, 2026-12-21

## The owner's request (verbatim)
"Also let's make the 3rd game - cops and robbers and make it super easy and fast paced and fun to play"

## The game in three sentences
It is tag with cars on Anaheim's streets: whoever holds the gold cash bag is the Robber and banks cash every second, and the other driver is the Cop, who steals the bag by touching the Robber's car. You play one computer driver for 90 seconds, and roles swap on every touch. Higher cash wins, and one tap starts the next round on the spot.

## One round, step by step
1. Start from the third menu card, or in place from the Anaheim activities panel if already on a street there. The clock shows 1:30.
2. Round 1 you hold the bag; later rounds alternate. The rival patrol car spawns 60-110 m behind, out of sight, and waits 3 s.
3. You bank +$10/s while moving. With the Cop within 25 m it doubles ("HOT").
4. A touch (within 5 m) moves the bag: +$100 to the tagger, roles flip, 3 s with no tag-back.
5. At 0:15 left: "Last 15: double cash".
6. At 0:00 the bag holder gets +$50. A result card shows over the live drive with one AGAIN button. Ignore it for 8 s and you are in Free Drive, same car, same street.

## Robber rules
- +$10/s above 5 mph; x2 HOT; x2 in the last 15 s (stacks to x4).
- One gold cash drop stands 120-250 m away on a street; the Robber drives through it for +$150, then the next appears (grafted from proposal 2: a constant goal).
- The bag is handed over without the +$100 if you stay 3 s outside the 400 m arena ring, or 3 s on a venue road (lot rule from proposal 3; the bot cannot route into lots).
- Crashes only cost speed. Nothing ends a round early.

## Cop rules
- Touch the Robber: centre to centre under 5 m, height difference under 3 m.
- Earns nothing per second; only tags score.
- If the two cars are more than 150 m apart for 6 s, the computer car re-enters out of sight (behind you as Cop, 120-180 m ahead as Robber). No score change.
- Same rules for you and the bot: one `TagRules`, two `Actor`s.

## Controls on a phone
Existing layout in `src/ui/Touch.tsx`: left thumb steers, right thumb gas and brake. No new buttons. Item key hidden. Pause stays. Auto-drive ends the round unscored.

## Win, lose, score and rewards
- Higher cash wins; a tie goes to the bag holder. The card reads "YOU WIN $2,340 - $1,880 · Streak 3" or "Lost by $140".
- On-device best and win streak (`oc.tag.best.v1`, `oc.tag.streak.v1`). No leaderboard.
- Credits: win 40, loss 20, via `profile.reward(0, credits)`, paid once per round (the `ActivityRun.paid` pattern). That is under the sprint's 45 in `activityReward`. No XP bonus.
- No pay without 60 s of `manualPlay`, with Auto-drive, or on an iOS ad-continued run. Normal mileage earnings and `earnCap` are unchanged.
- Nothing is sold and no car drives differently.

## Computer drivers
One patrol car ("Coast Patrol") for the whole round.
- **As Cop:** spawned by the search inside `StreetChase.patrol` (60/85/110 m back, 50 m behind the view plane, 22 m clear, not `isVenueRoad`) and `Traffic.spawnCop`. Steered each tick by `LocalTraffic.pursue(unit, view.path)`, which uses the `intercept` search (64 states). Speed `unit.v0 = 16 + clamp((behind-30)*0.08, 0, 5) + gap`, where gap is -2..+3 m/s by cash lead, capped at 26 m/s. It stops at reds through the existing `phaseHeading`/`canDrive` logic.
- **As Robber:** new `LocalTraffic.flee(c, from)`. In `plan()` it scores `turnsFrom()` choices by distance from the player with a 2-link look-ahead, a penalty for leaving the arena or taking venue roads, a small pull to the cash drop, and noise. `v0` is 17-21 m/s with the reverse rubber band. Light bar off via a new `TrafficCar.lightsOff`.
- After a swap the new bot Cop holds `v0 = 0` for 1.5 s. Stuck for 4 s means re-entry out of sight.
- Mercy (proposal 3): if you have not held the bag for 25 s, the bot Robber takes the straight choice at its next two junctions.
- Local traffic stays at the light setting.

## Where it is played
Platinum Triangle streets around `CITY_STARTS` 'Anaheim: Platinum Triangle' (-5480, -8980), 400 m ring. An in-place start centres the ring on the car if `graph.locate` puts it on a non-venue link. Freeways are left to Pursuit.

## HUD and pop-ups
- Top centre pill: "YOU $1,240 · 1:12 · $980 RIVAL", bag icon by the holder, amber clock in the last 15 s.
- Role banner: "ROBBER · RUN" (gold) or "COP · CATCH" (blue), with a HOT chip.
- Edge chevron with metres to the rival or the cash drop.
- In the world: a roof beacon and a drop beacon from the pickup disc and glow.
- At most 3 notices a round (start line, last 15, back in bounds). Swaps are banner plus `audio.thump`, never a toast.

## Mode card and menu entry
Third card "Cops & Robbers", line: "Got the bag? Run. No bag? Touch them to steal it." Subline "vs the computer". The Offline/Online switch does not apply to this card. Also "Cops & Robbers here" in the Anaheim activities panel.

## What is reused
- `Game.ts`: `start(..., opts)` with `opts.tag` beside `opts.activity` (line 1251); the `outing`/`receipt` lifecycle (`joinActivity`, `exitActivity`, `retryActivity`, `settleActivity`); `manualPlay`; `fastForward`; `ev.toast`; `enterCity`.
- `StreetChase.patrol`, `Traffic.spawnCop`, `traffic.cops`.
- `LocalTraffic.pursue`/`intercept`/`turnsFrom`/`plan`.
- `StreetGraph.locate`, `isVenueRoad`.
- `pickups.ts` disc, glow and `PICKUP_COLOR.clear`.
- `NoticeQueue`, `audio.thump`, `audio.pickup`, `soundtrack.setIntensity`.
- `App.tsx` `.modes` cards, `ModeArt.tsx`.

Corrections to the proposals, from reading the code:
- `intercept`, `turnsFrom`, `plan` and `Traffic.addUnit` are private; `discGeometry`, `glowTexture` and `discTexture` are not exported. Each needs a small export or an in-class addition.
- `LocalTraffic.step` culls every car, patrol cars included, beyond 330 m, so the 150 m re-entry rule is required.
- `LocalTraffic` has one shared `target`, which is fine for one bot and blocks proposals 2 and 3 without a refactor.
- `c.sig` is the turn indicator, not the traffic light.
- `Pickups.placeAhead` is freeway-only (`p.main`).
- `profile.endRun` only counts runs, and I found no daily credit cap.

## What is new
- `src/game/copsRobbers.ts`: pure `TagRules` and `Actor {x, z, y, v, venue}`.
- `src/game/anaheim/TagBot.ts`.
- `LocalTraffic.flee`; `spawnBehind`/`spawnAhead` helpers pulled out of `StreetChase.ts`.
- `TrafficCar.lightsOff`.
- `src/game/tagMarks.ts`: 2 beacons.
- `Game.ts` tag block and hooks `tagState()`, `forceTag()`, `tagAgain()`.
- `src/ui/TagHud.tsx`.
- Third card held in local UI state, so the saved `Tile` and `Mode` stay unchanged.

## Rules that apply
- **One drive:** in-place start, AGAIN and the drop to Free Drive show no loading, fade or pause. The menu card's direct landing is the allowed case.
- **Solo:** no "online" or "multiplayer" text.
- **No power sold.**
- **Phone budgets:** one extra car, at most 4 extra draw calls, no texture over 128 px.

## Tests required
- **Unit, `tests/cops-robbers.mjs`:** cash rates and stacking; tag at 5 m and not at 6 m; +$100; 3 s grace; bounds and lot handover; drop +$150; ends at exactly 90 s with +$50; tie rule; the same results with actors swapped.
- **Unit, flee on the real graph:** 200 poses, never a venue road, in the arena when a choice exists, distance grows in at least 80%.
- **Regression group `cops-robbers`:** 3 cards at 375 and 1440; the bot cop closes over `fastForward(20)`; `forceTag()` flips roles and `lightsOff`; the bot robber stays in the arena for 30 s; AGAIN keeps the pose; idle returns to Free Drive; pay is 40/20 once, and 0 with Auto-drive or under 60 s; at most 3 notices; no "online" strings.
- **`tests/street-chase.mjs` and `anaheim-pursuit.mjs`** pass unchanged.
- **`tests/transitions.mjs` case:** in-place start, round, AGAIN, exit, with no loading or fade frames.
- **Headless full rounds:** one starting as Robber, one as Cop, each to the result card.
- **Frames** at 390x844 and 844x390, and the `phone`, `perf` and `tests/phone-budget.mjs` checks with a round live, heap steady over 3 rounds.

## Build order
1. `TagRules` and its unit tests.
2. `spawnBehind` extraction, bot as Cop, Game tag block and hooks; a robber-only round is playable.
3. `flee`, `lightsOff`, swaps, re-entry; the full round.
4. HUD, beacons, result card, AGAIN, rewards.
5. Menu card, activities entry, cash drop, mercy.
6. Regression, transitions and phone frames; one tuning pass.

## Open questions for the owner
1. Is the name "Cops & Robbers" right with tag rules? Recommended: yes.
2. Should credits be 40 for a win and 20 for a loss? Recommended: yes, and add a daily limit only if farming shows up.
3. Should the round be 90 s or 120 s? Recommended: 90.

## Scores table for the proposals and why the winner won

| Proposal | Easy | Pace | Fun | Code fit | Phone risk (10 = safe) | Effort (10 = small) | Total |
|---|---|---|---|---|---|---|---|
| 1 Bag Tag | 10 | 9 | 8 | 8 | 9 | 8 | 52 |
| 2 Heist / Patrol | 6 | 8 | 9 | 6 | 6 | 4 | 39 |
| 3 Rob or Chase, adaptive | 6 | 8 | 8 | 5 | 6 | 4 | 37 |

Proposal 1 won because it has one rule, one bot and one symmetric state machine. That fits `LocalTraffic`'s single target and a one-day build, and a person can later take the bot's seat. Proposal 2 needs a per-car target refactor, up to 4 patrol cars, 14 hand-placed spots and two bots. Proposal 3 changes the `Mode` union and leans on in-drive Pursuit starts that are still queued. Grafted in: the cash drop (2), and the lot rule, re-entry, mercy and the no-online string scan (3).

## Owner's answers and addition (2026-12-21 ~1:55 PM PT)

The owner's words: "Go with ur suggestion of all 3 and make it where you have to step off on foot as well too or have a bonus loot etc inside diamond boulevard". So: the name "Cops & Robbers", 40/20 credits and 90 seconds are settled.

### The Diamond Boulevard stash (on foot)

- Once a round, a bonus stash is marked inside Diamond Boulevard (a gold beacon over the venue and a HUD chevron "STASH · Diamond Blvd"). It is optional and worth much more than a cash drop: +$500.
- Only the bag holder (the Robber) can take it. They drive into the lot (drivable since the wall fix, `src/game/anaheim/LotSurface.ts`), park, get out with the existing Park and Get out flow, walk to the stash a short way inside (10 to 15 m from the door, about 15 to 20 seconds on foot there and back), touch it, walk back and Drive on. No loading screen, fade or pause at any step (the one-drive rule; `tests/anaheim-park.mjs` and `tests/transitions.mjs` must cover it).
- Risk: while the Robber is out of the car the per-second cash stops, and the computer Cop drives to the lot entrance. If the Cop waits at the entrance for 5 seconds while the Robber is on foot, the Cop takes the bag (+$100, roles flip) and the Robber comes back to an ordinary chase. The clock keeps running, and collecting the stash adds 15 seconds to it once, so the detour never ends a round on foot.
- When the player is the Cop and the computer holds the bag, the computer never goes on foot; the stash simply stays unclaimed (keeps the bot simple). The player-as-Cop may not collect it.
- This replaces the earlier lot rule for the Diamond Boulevard lot only ("3 s on a venue road hands the bag over"): the Robber may be in that lot. The rule stays for Vega & Vinnie's.
- The arena must contain the Diamond Boulevard lot: centre the 400 m ring so both the start streets and the lot are inside, or use a 500 m ring; say which in the progress log.
- Build it as step 7, after the driving round is complete and tested, so the driving game ships even if the on-foot part needs another pass. Tests: a headless round that parks, gets out, takes the stash, gets back in and finishes with +$500 and +15 s once; the Cop-at-the-entrance handover; no stash for the Cop; no loading or fade frames; walking-page memory and frame-time budgets unchanged.

## Must fix before the first build ships (added 2026-12-21 ~3:05 PM PT, from the design run's code check)

These two are part of the first build, not a later pass. Whoever reads this next: if they are not fixed when you start,
fix them (a builder or the repair) or report them as must-fix (the reviewer).

1. **The two-tune rule: a round runs the race tune.** A round is scored (a clock, a computer opponent, credits), so the
   two paid cars (the OC Hypercar Founder Edition and the Rovente) must run their race tune in it, never their Free Drive
   tune (`CLAUDE.md`, "Never sell power"; `PROJECT_OC_MONETIZATION.md` rule 3a). Today `startTag()` (`Game.ts`) starts a
   round inside Free Drive (`mode === 'free'`) without re-applying the car, and `tuneFor(c, mode)` (`cars.ts`) gives the
   race tune only when the mode is not `'free'`: so those two cars keep the faster tune, and the Hypercar its thrust,
   in a round that pays credits.
   - When a round starts: apply the race tune (`applyCar(car, 'tag')`, and everything else that follows the tune: grip,
     top speed, the sound) and switch the hyper ability off (`setHyper(false)`).
   - When the round ends or is left (the result card closed without AGAIN, `endTag`, leaving for a venue, the menu): put
     the Free Drive tune and the ability back, with no jump in speed (cap the speed to the race tune's top speed on the
     way in; never add speed on the way out).
   - AGAIN keeps the race tune between rounds.
   - A round's bests, if any, are race-tune bests (the `open` board, never `unleashed`).
   - Check to add (CPU-only where possible): for each of the two cars, the power, top speed and ability read race-tune
     values during a round (at or under the Tempesta's) and Free Drive values again after it; every other car is unchanged.
2. **Other notices are held, not dropped.** The round's wrapper round `ev.toast` (`Game.ts`, "pop-ups stay rare while a
   round is live") returns without showing anything that is not the round's own line. That also throws away what the
   player must not lose: the hourly break reminder, an unlock, a purchase result, a failure. Keep the cap of three for
   the round's own lines, drop tips and rewards as now, but hold `critical` and `result` notices (and the break reminder,
   whatever its priority) and show them when the result card is up. Check to add: a break reminder raised mid-round
   appears after the round, once.


---

## The fun pass (2026-12-21)

*The owner's answer (~4:21 PM PT): "Yes to all": named computer drivers, ranks and the daily job as written; Cops and
Robbers is not one of the weekly goals.*

Checked against `src/` and the first build's worktree. No win rate is measured yet: driver numbers are starting values, and section 9's bands decide.

### 1. The loops
- **Ten seconds.** Robber: the next drop (80–180 m), HOT cash, shaking the Cop. Cop: closing, then the steal. Wants: the bag.
- **One round.** 4–8 swaps, the stash, double cash from 0:15. Wants: the bag at 0:00.
- **One session (five rounds).** Best-of-three sets against one computer driver. Wants: the decider, then the next driver.
- **One week.** Six drivers, ten ranks, a job a day. Wants: Midnight; Legend.

### 2. Fun pass 1, in build order
0. **Fixes first** (`Game.ts` tag block).
   - Rounds run in mode `free`, so the two-tune cars (OC Hypercar, Rovente; both sold) drive Unleashed (2,012 hp) in a scored round. The two-tune rule says race tune: `applyCar(car, 'tag')` and `setHyper(false)` for the round.
   - The `toast` wrapper drops other notices mid-round, the hourly break note included. Hold them for the card.
1. **Feedback** (section 6): new `AudioEngine.tagSting(up)`, `hotPulse(m)`, `tick()`; a `style` argument on `platform.haptic`; the existing `.hud-flash` and `FOV_KICK`.
2. **Close call** (`copsRobbers.ts`, shaped like `RunHighlights.evade`): Cop within 8 m, no tag, then the gap past 25 m inside 4 s. +$25 to the Robber, at most 4 a side.
3. **Drivers, sets and rank** (sections 4, 7): new pure `src/game/tagLadder.ts`, key `oc.tag.ladder.v1`. `TagBot` takes a `tune` in place of the module `BOT`; `FleeFrom` gains `depth`, `noise`, `greed` (literals in `fleeChoice` today).
4. **Card** (new pure `src/ui/tagResult.ts`, drawn by `TagHud.tsx`), four lines at most: headline; streak and credits; "Set 1–1 vs Rosa, decider next"; the nearest goal ("4 RP to Wheelman") or, after a loss, one tip from the round's own numbers. AGAIN's small print names what is next: "Cop first, Gold Rush".
5. **Twists** (section 5): `TagRules` takes a `tune`; the drop placement in `Game.ts` reads it too.
6. **Daily job:** `calendar(now).day` (`src/ultra/rules.ts`, Pacific) picks one of 14, such as "3 steals in one round" or "Win a set". +3 RP, once. No timer shown; a missed job costs nothing.

Rounds that pay no credits earn none of this.

### 3. Fun pass 2
- Looks and sounds earned by play only, never shown before they exist, with a pause-menu picker: bag-icon and flash colours (one per driver beaten), steal stings (ranks), siren voices (`AudioEngine.siren` needs its filter as a parameter).
- Sweep stars (a 2–0 set), Midnight stars (+1 m/s each, to 5), streak marks at 3, 5 and 8.
- Harbor Blvd arena (`CITY_STARTS`), Tight Ring, Night Shift: each after its flee or frame test.
- The ladder moves into `tsu.progress`; `cloudSave.ts` carries no `oc.tag` key.

### 4. The computer driver
Target: the average script wins 55% of rounds over the ladder (band 50–60). Each driver is a fixed set of numbers. Today's build: Cop 26–34 m/s, `SWAP_HOLD` 1.5 s, Robber to 19, `MERCY_S` 10; the brief's 26 m/s cap is gone.

|Driver|Style|Cop m/s (`COP_BASE`–`COP_CAP`)|`SWAP_HOLD`|`ROBBER_MAX`|`MERCY_S`|Trait|Average script wins|
|---|---|---|---|---|---|---|---|
|Dale|steady|22–29|3.0 s|16|8 s|noise 60|75%|
|Rosa|plans ahead|24–31|2.5 s|17|10 s|looks 3 links ahead|66%|
|Tank|hits hard|26–34|2.0 s|18|10 s|`LUNGE_V` 13|60%|
|Nico|cash hungry|26–34|1.5 s|20|12 s|always takes the drop|54%|
|Vee|never far behind|28–36|1.5 s|20|14 s|`COP_APART_M` 55|48%|
|Midnight|no weak side|29–37|1.0 s|22|18 s|3 links, noise 20|42%|

Adapting: within a round, only the build's pace band (`clamp(lead/100, -2, 3)` m/s) and mercy. Between rounds, only the driver changes, and the card says so: a set win unlocks the next; two lost sets add an "Easier: Dale" button; with all six beaten, AGAIN picks the driver whose last ten rounds sit nearest 55%. First three rounds ever: Dale, no twist. Copy says "computer driver"; the regression bans "rivals".

### 5. Twists and arenas
From round 4, a shuffled bag of ten: five plain rounds and five twists, named on AGAIN and in the start line. Twist rounds set no best.
- Gold Rush: `DROP` $300
- Quick Drops: `DROP_NEAR` 40, `DROP_FAR` 110
- Short Fuse: `GRACE` 1.5 s
- Big Steal: `TAG_BONUS` $250
- Long Finish: `LAST` 30 s

No Twin Drops: `tagMarks.ts` uses 3 of the 4 draw calls and the stash beacon takes the last.

Arenas: Platinum Triangle (500 m ring, the stash) and a 400 m ring where you are; `startTag` does both.

### 6. Feedback
|Moment|Sound|Buzz|Camera and banner|
|---|---|---|---|
|You steal|`tagSting(true)`: 523, 659, 784 Hz|[30,40,60]|gold flash, 7° kick, role banner flips, "+$100"|
|Robbed|392 then 294 Hz|[40]|blue flash|
|HOT as Robber|110 Hz pulse, 2 a second at 25 m to 5 at 5 m|none|"Hot ×2" chip (exists)|
|Closing as Cop|880 Hz ping, 1 a second at 60 m to 4 at 10 m|none|metres (exists)|
|Drop|`pickup()`|[12]|"+$150"|
|Close call|`passBy()`|[12]|"+$25"|
|From 0:10|a tick a second|none|clock pulse (exists)|
|Lead change after 0:15|`thump(4)`|none|"LEAD" or "BEHIND"|

None of this is a notice; notices stay at 3 a round (`TAG.NOTICES`). Words show in the TagHud row for 1.2 s, one at a time. Reduced motion: no flash or kick. iPhone Safari cannot vibrate, so sound and flash must carry it.

### 7. Progress
Rank points (RP) only rise: win 3, loss 1, set +2, job +3; about 14 a session. Ranks: Rookie 0, Lookout 6, Runner 14, Wheelman 26, Getaway Driver 40, Hotshot 60, Ace 84, Ringleader 110, Kingpin 138, Legend 166, then a star every 28. A rank is a title on the card. The win streak resets on a loss; nothing rides on it. Credits stay 40 or 20 a round.

Expected, average driver:

|Day|A session a day|Three a week (days 1, 3, 5, 8, 10, 12)|
|---|---|---|
|1|Lookout, Runner; beats Dale|the same|
|2|Wheelman; Rosa| |
|3|Getaway Driver; Tank|Wheelman; Rosa|
|4|Nico| |
|5|Hotshot; Vee|Getaway Driver; Tank|
|6|Ace; Midnight| |
|8|Ringleader|Nico|
|10|Kingpin|Hotshot; Vee|
|12|Legend|Ace; Midnight|
|14|first star| |

Days 7, 9, 11 and 13 bring only the job until pass 2.

### 8. Guardrails and tests
|Guardrail|Test|
|---|---|
|No pay to win, continue or skip|In a round both two-tune cars run race-tune numbers; the card links to no store or ad; no `tag` id in `catalog.json`|
|40 or 20, once|30 rounds with everything on each pay 40, 20 or 0; RP changes neither credits nor XP|
|Looks and sounds only|A seeded round's events are identical with any look on|
|No timers, urgency or punished missed day|With the clock moved 1 and 30 days, `startTag()` works and no RP, rank, driver or streak changes; the only countdowns are the round clock and the card's seconds|
|No nagging|3 notices a round, none outside one; no Notification API|
|Solo, 13+|Every string sits in `TAG_COPY` (as `GOAL_COPY`), scanned for online, multiplayer, players, rivals, hurry, last chance, buy, gems|
|One drive, phone|No loading or fade frame at a set end; draw calls and decoded audio as before|

### 9. Play-test targets
`tests/cops-robbers-play.mjs` gains `--driver=weak|average|strong` (17/19, 21/23, 25/27 m/s as Robber/Cop; average is today's `runner`) and `--rival=1..6`.
- Events (tag, handover, drop, close call, HOT entered, lead change): median 12 or more a round, 1.3 per ten seconds; longest quiet stretch 15 s or less in 90% of rounds.
- Swaps: median 4–8; 2 or more in 95%.
- Win rate, 200 rounds a pairing: average within 7 points of each target, falling driver by driver; weak 50% or more against Dale; strong 50–65% against Midnight.
- Finishes: half within $400.
- Round 1: first HOT between 0:08 and 0:20.
- Result to next round: AGAIN to a running clock within 0.1 s.
- Pace: 14 five-round sessions bring something new in each of the first six.

Add: `tests/tag-ladder.mjs`; close call, twist and copy checks in `tests/cops-robbers.mjs`; the race tune, the card and a held break note in the `cops-robbers` regression group; a set end in `tests/transitions.mjs`.

### 10. Open questions for the owner
1. Named computer drivers rather than numbered levels? Recommended: yes; every card still says "vs the computer".
2. A Cops & Robbers goal among the ten weekly goals? It changes the Tempesta's "six of the ten". Recommended: not now.

### 11. Scores and grafts
|Proposal (out of 10)|Round feel|Come back|Code fit|Guardrails|Phone budget|Low effort|Total|
|---|---|---|---|---|---|---|---|
|1|9|4|6|9|7|8|43|
|2|5|9|5|8|8|5|40|

Base: proposal 1's feedback, shake-off (the close call), card tip and twists. Grafted from 2: named drivers, sets, ranks, the daily job, earned looks. Cut from 1: the music cue (`soundtrack.setIntensity` plays nothing outside Pursuit), Twin Drops, hidden auto levels (two up, two down settles at 50%, not 55%). Cut from 2: bag meshes and trails (the bag is a HUD icon), the horn, Tank's closer start (spawns stay out of sight), Vee's search (`hunt` already does it). Neither saw the Unleashed tune.

Source: the design run of 2026-12-21 (two independent proposals, one judge; no code). The owner asked (2026-12-21): "make sure the cops and robbers game is fun and \"addicting\" like every video game is supposed to feel, like something that you look forward to and don't even realize time went by". Item 0 (the race tune in a round, and the held break note) applies to the first build before it ships, not only to this pass.
