# The owner's Sunday list (sent Thu 2026-12-17 ~6:25 PM PT, for Sun 2026-12-20)

Screenshot with it: `owner-refs/images/sunday-list-2026-12-17/menu-iphone-2026-12-17.png` (the iPhone main menu: Rovente,
I-405 North, Free Drive / Pursuit, Offline, Start Run, Founders' Road 4 / 400 mi, Heat 5 chase 0:00 / 4:00).

The owner's words, in full: "For Sundays take, make it with every heat leavel, you have to keep a minimum speed limit and
it gets higher wigb every beat level. Make the gas sound effect not as loud and make the music more louder. Make the
tempesta only unlock-able by loot now instead of miles, and make it rarity level 3/4. Also make the pop ups more
organized and aesthetic with the screen menu. And make sure we have better driving physics at high speeds so when ur max
heat, the game is still playable. Make the skill game drops that happen when playing pursuit are more amplified so the
users can feel the effects of the "power up". Make free drive have a batter image inside the banner like a combination
of Vega and vinnies, the neon buildings, the Roblox characters socializing at diamond boulevard, the OC hypercar etc."

Nothing starts before Sunday ("Pause everything", ~8:36 PM PT Wed, still holds). Numbers below marked *proposed* are
defaults the session uses unless the owner changes them.

## 1. Pursuit: a minimum speed at every heat level · Opus

- Every heat has a floor, higher each level. **Owner (~6:36 PM PT): Heat 1 50 mph, 2 75, 3 100, 4 125, 5 150.** Check every car, including the slowest earnable
  one, can hold 150 at Heat 5 in its race tune and in traffic; if one can't, tell the owner before shipping (don't
  change the numbers on your own).
- *Proposed* rule: the floor shows on the speedometer; below it the floor flashes and a 3 s grace counts down; after
  that the bust meter fills while you stay under. Getting back above the floor stops it. No floor for a moment after a
  crash, the start and a pickup's use, so one bump isn't a fail.
- Where: `src/game/Game.ts` (Pursuit state `pur`, heat climbs every `HEAT_STEP` from `HEAT_START`), the HUD speedometer
  (`src/ui/HUD.tsx`).
- Note for the owner: this makes the Founders' Road 4:00 Heat 5 chase harder (150 mph minimum the whole time). Check
  that a good player can still do it; say so in the handoff.
- Proof: a regression check (under the floor fills the meter after the grace; above it doesn't), a scripted Heat 5 run,
  transitions and anaheim-park untouched.

## 2. Sound mix: engine quieter, music louder · Opus

- "Gas sound" = the engine under throttle. Defaults today (`src/game/settings.ts`): master 0.8, engine 0.9, radio
  (`music`) 0.6, `pursuitMusic` 0.5; the music bus scales radio by 0.55 (`AudioEngine.setMusicVolume`).
- *Proposed:* engine default about 0.6 and the throttle-load part of the engine sound a little softer; radio default
  about 0.85 and its bus factor about 0.8; Pursuit music about 0.75. Players who already moved a slider keep their
  choice; untouched defaults move to the new ones.
- Proof: loudness of engine vs music measured from the audio graph before and after (regression audio group); the
  reverse-sound test still passes.

## 3. The Tempesta: from cases only, Epic (tier 3 of 4) · owner chose (~6:36 PM PT)

- **Owner:** "you can open cases by earning gems through the game but that car is only unlock able by cases which you
  can earn through gems". So: the Tempesta comes only from cases, at Epic; those cases open with gems earned by playing.
- **Changed ~7:41 PM PT, the middle route (owner: "Yea let's go the middle route then like you suggested"):** one gem
  balance; any gems, bought or earned, open the case that can drop the Tempesta at Epic. Every player is guaranteed it
  free through play: a guarantee counter that lands it by a stated case number, reachable with earned gems in a stated
  number of hours of normal play (target about 10 h; set and measure Sunday from the earn rates). Paying only skips the
  wait, like the Founder Edition. Shown before every open: odds, the counter, the real-money cost and the most it can
  take to reach the guarantee (App Store 3.1.1). Not buyable directly for money (an exception to "every case item is
  also buyable directly", the owner's call); still 18+ for paid cases, off in Belgium. Credits no longer buy it; owners
  keep theirs. Update CLAUDE.md's "Gems and cases" and "Never sell power" lines and PROJECT_OC_MONETIZATION.md to say so;
  a Fable review of the rule change before it ships.
- Depends on round 8's cases and gem ledger (in the paused integration) being merged.

### Earlier notes (before the owner's choice)


- Today the Tempesta is bought with 30,000 earned credits at level 5 (`src/game/cars.ts`), not miles.
- The case tiers (ChatGPT's round 8, not yet merged; in the paused integration): common, rare, epic, ultra, so
  "3/4" = **Epic**.
- **Conflict with the standing rules.** Cases can be bought with gems; bought and earned cases share one odds table; and
  every case item must also be buyable directly. Putting the Tempesta, the fastest earnable car, in those cases sells
  power for real money (CLAUDE.md "Never sell power"; "Everything the game has today stays free").
- Options:
  - **A (recommended): an earned-only case.** The Tempesta drops at Epic from a case you can only earn (Pursuit
    milestones or heat goals), never sold and never in gem cases, with its own odds shown and a guarantee counter. Fits
    "loot only, Epic" and keeps power unsold. In gem cases: Tempesta cosmetics only (paint, wheels, kits).
  - **B: the Tempesta in every case, gem cases included.** Needs the owner to change the "never sell power" rule;
    it would also have to be buyable directly. Pay-to-win risk for Pursuit's leaderboards.
  - **C: keep it earnable by credits too,** and add an Epic Tempesta edition (cosmetic) to the cases.
- Whatever the choice: anyone who already owns the Tempesta keeps it. Depends on the round 8 cases being merged.
- If B: a Fable business-rule review first (Fable-class per the triage rule).

## 4. Pop-ups that match the menu · Opus

- Every pop-up (toasts, sheets, unlock and reward notices, the store's and Founders' Road's dialogs, the in-run notices)
  in one style taken from the menu in the screenshot: dark glass panels, the italic display type, the pale-blue edge
  and accents, the same corners and spacing; one place they appear, one at a time (queued, never stacked over each
  other), the same close button, inside the iPhone safe areas.
- First step: an inventory with a frame of each, so the owner sees before and after. Ask the owner which ones bother
  them most (a screenshot helps).
- Proof: frames at 375 and wide, regression phone and nav-store groups.

## 5. Physics at high speed, playable at max heat · Fable

- Max heat means top speed, dense patrols and blocks. Wanted: the car stays controllable and readable at Heat 5 speeds
  on every car: steering that doesn't twitch, stable lane changes, braking you can judge, recoverable slides, a camera
  that doesn't hide the road. Builds on the earlier high-speed pass (see PROGRESS, "driving physics when going super
  fast").
- Fable prompt in `PROJECT_OC_HANDOFF.md` (Fable queue).

## 6. Pursuit pickups you can feel · Opus

- The three pickups (`src/game/pickups.ts`, abilities in `src/game/drivers.ts`): Clear Path, Focus Time, Locked In.
- Feel: a bigger moment when you take and use one (a flash in the item's colour, a sound sting, a short camera FOV
  kick, iPhone haptics in the app build), a clear on-screen effect while it lasts (Focus Time's slow-motion tint,
  Clear Path's traffic visibly moving aside, Locked In's tyre glow and steadier steering) and a ring timer on the HUD
  key. *Proposed:* also a modest boost to each effect's strength or length, tuned so a run with them is still fair.
- They come from the road in a run; never sold.
- Proof: frames of each effect, the pickups regression checks, a Heat 5 run with each.

## 7. A Free Drive banner picture · Opus (after the futuristic Anaheim is live)

- The Free Drive card on the menu gets a picture: Vega & Vinnie's, the neon buildings, our blocky characters
  socializing at Diamond Boulevard, the OC Hypercar, in one composed key art from our own renders. Our own characters
  and brands only; no Roblox name or logo.
- Readable with the label over it; small file (WebP, a budget agreed in the build); Pursuit's card gets a matching one
  so the pair looks even.
- Proof: frames at 375 and wide; build size before and after.

## Sunday order (proposed)

1. Finish the paused work: futuristic Anaheim (retest, merge, QC, live), then ChatGPT's nine PRs (the failing checks).
2. Opus, at most two at a time: 2 (sound), 4 (pop-ups), 6 (pickups), 1 (minimum speed).
3. 7 (banner) once the neon Anaheim is live.
4. 3 (Tempesta) once the owner picks A, B or C and the cases are merged.
5. From ~2 PM PT, when Fable's weekly limit resets: 5 (high-speed physics); the Tempesta review if B.
