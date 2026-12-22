# Cops and Robbers in first person, with a paint launcher (2026-12-21)

## The owner's words

> Make cops and robbers a pov type of video game pursuit with ultra seamless menu and pov navigation. It's a simple shooter game but
> the gun isn't actually a gun and keeps this within a non restricted type of game.

This changes how the mode plays. Kept from `cops-and-robbers-2026-12-21.md`: solo against named computer drivers, the bag, swapping
roles, short rounds, one-tap AGAIN, the Diamond Boulevard stash, credits, ranks. Where the two disagree, this one wins.

## The game now

Everything is seen through your own eyes, in the car and on foot, for the whole round. You chase or run, and you splash the other
side with glowing paint. Enough splashes and the bag pops loose. Grab it and the roles flip.

## The launcher (never a gun)

- A chunky, bright toy worn over the hand like a glove, with a see-through tank of glowing paint. No barrel, trigger, sight,
  magazine, muzzle flash, shell or gun sound, and no pistol or rifle outline from any angle. It lobs round, soft, slow, glowing paint
  balls that arc and splash. Our own design and name (working name: the Splasher). Cops splash blue, robbers splash gold.
- Nobody is hurt. No health, blood, death, pain, bodies or knock-downs. A splash leaves paint that fades. Words on screen: splash,
  paint, tank, refill. Never shoot, gun, kill, weapon, ammo or target.
- Three splashes on the bag holder and the bag pops loose. Splashing the chaser slows it for a moment. Your own splashes put paint
  at the edges of your view for about a second, never over the road ahead.
- Only the two sides of the round can be splashed. Bystanders, guests and other traffic never can; paint passes them harmlessly.
- The tank refills by itself, so there is nothing to manage.
- Unlaunched content only: nothing here is sold and nothing makes a paid player stronger.

## In the car

Cockpit view, both hands' worth of controls kept as today. One added button for the right thumb. Generous aim help: the launcher
leads the nearest fair mark within a wide cone, so a player steers and taps. The arm comes up into view with the launcher; the
wheel keeps a hand on it.

## On foot

- Left thumb walks, right thumb looks, one splash button. Same aim help. Jog speed, no crouch, climb or cover buttons.
- The on-foot part becomes a real chase: when the robber gets out at Diamond Boulevard, the other side gets out too, and the last
  stretch is played on foot through the venue, among the guests, with the stash as the prize. The computer driver needs a body, a
  route on the walk grid, and fair aim.
- A round has at most one on-foot stretch, and it is optional for the player.

## Ultra seamless

- Menu to playing in one tap: the card opens straight into the driver's seat with the round's first line on the windscreen. No
  setup screen, no tutorial page: the first round teaches with at most three short lines, one at a time.
- Car, get out, walk, get in and drive are one unbroken first-person shot (use the opening doors when they merge). No cut to an
  outside camera anywhere in the mode, the result card included: it appears in front of you while the world goes on.
- AGAIN, role swap and leaving never load, fade or pause.

## Easy

First splash within 10 seconds of the first round. A new player wins about 6 of 10. Works one-thumb-sloppy. Works with sound off,
with reduced motion (no shake, no paint on the view), and sideways or upright.

## Age rating

Built to stay out of a restricted rating: no realistic weapon, no injury, no menacing tone. Apple decides the rating from its own
questionnaire; the likely honest answer is mild, infrequent cartoon violence. Do not promise a number.

## Limits and proof

- Phone budgets: at most 6 more draw calls than the driving round; paint is pooled, nothing allocated a frame, and marks are capped.
- The launcher and splash rules are pure code with Node tests: same rules for player and computer; nothing hits a bystander; no
  double pay; the round always ends.
- The race tune applies to every car during a round (the paid cars' rule).
- 200 simulated rounds with an average script: win rate, time to first splash, swaps a round.
- `tests/transitions.mjs` and `tests/anaheim-park.mjs` with a whole round, on foot included.
- A word check: none of the banned words, and nothing that says online or multiplayer.
- Pictures upright and sideways, day and night: seat view with the launcher up, a splash landing, the swap, getting out, the foot
  chase, the result. The launcher alone from eight angles: would a parent call it a gun? If yes, redesign it.

---

## Build plan

Written 2026-12-22 on `claude/cops-robbers-2026-12-21`, on top of steps 1 to 7 of the first brief. No game code yet.
Pictures and the two small simulators: `control/ui/cops-robbers-2026-12-21/pov/`.

**How sure the numbers are.** The car numbers were tuned with `splash-sim.mjs`: the built mode's own streets, traffic, `TagRules`
and `TagBot`, plus a stand-in splash layer. The foot numbers come from `foot-sim.mjs`, an open-ground sketch with no guests or
furniture. Results are at the end. Everything not listed there is a design value to confirm in the game.

### 1. Splash rules (one set, player and computer)

| | In the car | On foot |
|---|---|---|
| Reach | 40 m | 12 m |
| Flight time | 0.25 s + distance / 50 (40 m: 1.05 s) | 0.3 s + distance / 20 (12 m: 0.9 s) |
| Arc | gravity 12 m/s², so about 1.7 m high at full reach | same, about 1.2 m |
| Aim cone | 40° each side ahead; the Robber also 40° each side behind | 60° each side ahead; the Robber also behind |
| Lead | to where the mark will be if it holds its speed and heading | same |
| Hit | the ball lands inside the car's box (4.6 x 1.9 m) grown 0.5 m | within 0.55 m of the body's centre line, 0 to 1.9 m up |
| Player scatter | 0.6 m (standard deviation) | 0.45 m |

- **Tank:** 4 balls, at least 0.5 s apart, one back every 0.9 s. Holding the button repeats. Empty only means a short wait; the
  globe shows the level and no number is shown.
- **Fair mark:** only the other side of the round. In the car it must be on the same or a joining street; on foot
  `ColliderSet.ray` must be clear. Traffic and guests are never tested, so paint can't hit them. A ball that meets a wall or
  the ground leaves a mark.
- **No crosshair and no automatic camera turn.** In reach, the roof light on the mark brightens and the SPLASH button lights up.
- **You can miss.** The ball flies to the led point and never bends, so a turn or a brake dodges it.

**The bag.** Three splashes on the holder pop it. The count drops by one after 15 s without a splash. No splash counts in the 3 s
after a swap.
- It lands on the road 8 m from the holder, toward the splasher. On foot: 4 m, on a free cell.
- Only the two sides can grab it: within 6 m in a car, 1.6 m on foot. After 0.4 s it slides to the splasher at 8 m/s when they
  are within 12 m.
- The old holder can't take it back for 3 s. If they do, the count starts again and nobody is paid.
- Not grabbed in 5 s: it goes to the splasher, so the round never stalls.
- A grab pays $100 and flips the roles. Nothing banks while the bag is loose.

**The chaser, splashed:** 80 % speed for 1 s, then can't be slowed for 5 s. A speed limit in the round only; handling is unchanged.

**Touch-to-steal is dropped from the game.** One bump would beat three splashes and teach the wrong lesson. `TagRules` gets a mode
(`'touch'` by default, so the old unit tests stay exactly as they are; the game uses `'splash'`). Hard-hit DROP goes too: only paint
moves the bag. Contact is just contact. Near bonus (HOT x2 within 25 m), 90 s rounds and the stash stay.

### 2. The computer driver

- **Aim:** same reach, cone, flight and tank. Scatter 0.9 m; one ball about every 0.8 s as Cop and 3 s as Robber (each varied by 30 %).
- **Driving** (`BOT`): as Cop, base speed 26 to 28 m/s, starts 50/60/70/90 m behind, and re-enters only after 4 s beyond 100 m.
  Robber unchanged. The first round's driver aims worse (section 9).
- **First round:** the player is the Cop. The Robber starts 45 m ahead and holds 8 m/s until the first splash, 12 s at most. Later
  rounds alternate sides.
- Scatter, rate and base speed go in the driver's `tune`, so the named drivers (fun pass, later) need no new code.
- **On foot** (`footBot.ts`): a blocky figure in Cop blue or Robber gold, built while the car is parked. It uses one parked car
  about 25 m west of your bay (local -30, 27), staged before the walk is first drawn. If that spot would be in view, it walks in
  from the west aisle mouth (-49, 27).
  - Gets out clamp(street distance / 16, 4, 12) s after you.
  - Jogs 2.7 m/s against your 3.0 on `grid.path`, replanned twice a second; steps around guests; never passes through anyone.
  - Splashes within 12 m with a clear line: scatter 0.8 m, one ball about every 1.6 s. Keeps 5 m away.
  - With the bag it runs to its car. It never takes the stash, and never starts the foot part itself.
- The stash stays where it is ($500, +15 s, once). The present 20 + 5 s door handover stays as the fallback if no path exists.

### 3. Controls

| | 390 x 844 | 844 x 390 |
|---|---|---|
| Car: SPLASH, round | 76 px, x 299 to 375, y 646 to 722 | 76 px, x 753 to 829, y 192 to 268 |
| Gap to GAS | 12 px above; centres about 98 px (16 mm) apart | 12 px above |
| Foot: SPLASH | 84 px, right 18, bottom 44 | 84 px, right 18, bottom 30 |
| Foot: act key (DRIVE, TAKE) | 76 px, 12 px above it | 76 px, 12 px left of it |
| Foot: walk / look | left 45 % / right 55 % (as now) | same |

- SPLASH takes the ability key's and JUMP's place; both, the View button, the freeway sign and the drift box are hidden in a round.
- **Sloppy thumb:** holding SPLASH keeps the gas on, and gas bridges 0.35 s while the thumb moves. BRAKE always wins. A finger that
  slides from GAS onto SPLASH splashes.
- Keys: F or Enter. Pad: RB (its shift-up is off in a round). On foot also a click.
- STEER, BRAKE and GAS don't move. Buttons are 76 px or more; labels stay readable in sun and at night.

### 4. One tap, one shot, three lines

- Tapping the Cops & Robbers card starts the round, in the seat, at once. Arrow keys only select it; Enter starts. "Start round" goes.
- Starting from Free Drive keeps the current car and place, no load. From the main menu the city still has to be built once: show the
  menu until the seat is ready, never a second screen. (Limit: that first wait is the game's normal start time.)
- Lines on the windscreen, one at a time, first round only, sharing the limit of 3 notices:
  1. "Tap SPLASH to paint the gold car"
  2. at the first splash: "3 splashes pop the bag"
  3. at the pop: "Grab the bag, then run"
- Camera: cockpit is forced by the existing 0.5 s blend and the player's own view comes back after. The outside look-back is replaced
  by the mirror. The result card hangs in front of you while both cars drive on.
- Getting out and in uses `CabinStep`, one eye path. The splash state, round clock and paint live in `Game`, so nothing resets.

### 5. The launcher: the Splasher

A padded cream mitt, 20 cm long and 17 cm wide, with coral finger pads, a coral and mint cuff, a clear globe of glowing paint on the
back of the hand, and a shallow open yellow scoop above the knuckles holding the next ball. Wide, round and soft all over. **No tube,
handle, trigger, sight or straight edge.** The scoop tips the ball up and out; the hand flicks, nothing recoils. Sound: a soft "bloop"
out and a wet "splat".

- Sketch: `pov/splasher-sketch-8-angles.png`. My reading: an oven mitt with a snow globe and an ice-cream scoop; no angle has a gun's
  outline. The side view with the ball forward is the one to recheck on the real model.
- It sits on the right hand; the left stays on the wheel. New pose `'splash'` in `arms.ts`: right wrist about (-0.20, 0.96, -0.40),
  up in 0.3 s for the round. It must stay below the windscreen's lower edge except for the top of the ball.
- View paint: CSS drops in the outer 18 % of each side for 1 s; none with reduced motion, which also drops the flick and any shake.

### 6. Files and hooks

| File | What |
|---|---|
| `src/game/splash.ts` (new, pure) | tanks, balls, lead, hits, count, loose bag, slow; fixed pools |
| `src/game/copsRobbers.ts` | mode `'splash'`, `pop`, `grab`; numbers in `TAG` |
| `src/game/anaheim/TagBot.ts` | aim, `tune`, first-round hold, new `BOT` numbers |
| `src/game/splasher.ts`, `splashView.ts` (new) | launcher geometry; balls, marks, bag |
| `src/game/Game.ts` tag block | input, camera hold, slow limit, `tagState().splash`, `g.splash()` test hook |
| `src/onfoot/blocky/arms.ts`, `src/preview/hands.ts` | pose `'splash'` |
| `src/onfoot/lot57/footBot.ts` (new), `src/onfoot/main.ts`, `embed.ts` | other side's body; a per-frame round interface in `MountOptions` (the 100 ms timer stays as fallback) |
| `src/ui/TagHud.tsx`, `tag-hud.css`, `tagFoot.ts`, `App.tsx` | button, 3 drops, lines, view paint, one tap |

**Draw calls (limit +6):** launcher 1, globe 1, balls 1 (8, instanced), marks 1 (12, instanced), bag 1 = **5**. On foot the body adds
1, so **6**. No texture over 128 px, no new light, nothing allocated a frame. The launcher is under 2,000 triangles.

### 7. Build order (each step ends in one commit)

1. **Base.** Rebuild, prove the pending stash test (`cops-robbers-stash.mjs`) in a browser. Nothing below starts on a red base.
2. **Rules.** `splash.ts`, `TagRules` mode, bot aim. Gate: `tests/splash.mjs`, then 200 rounds in the band of section 8.
3. **Look.** Splasher, pose, balls, marks, bag. Gate: eight angles of the real model, and the draw-call count.
4. **In the car.** Button, camera, view paint, lines, sounds, result. Gate: a whole browser round, upright and sideways.
5. **One tap.** Card start and AGAIN.
6. **Merge the opening doors** (`doors` branch; it also edits `CabinStep.ts` and `Game.ts`). Do this before step 7.
7. **On foot.** Round interface, launcher in hand, `footBot`, bag on the ground. Gate: `anaheim-park.mjs --tag` with a chase.
8. **Proof.** Transitions, phone budget, word check, pictures, one review, one repair round.

Steps 2 and 3 can run side by side. If time is short, 1 to 5 are a complete, shippable car game; 7 is the largest risk.
The menu system rebuild also edits the card in `App.tsx`: whichever lands second re-does step 5.

### 8. Tests

- `tests/splash.mjs` (new, Node): flight and lead; a turn dodges; reach and cone edges; tank; grace; the count fading; pop, slide,
  lockout, take-back, 5 s fallback; slow and immunity; bystanders never hit; same result with the sides exchanged; pays once; always
  ends; no pool growth over 10,000 steps.
- `cops-robbers-play.mjs`: 200 rounds (100 per opening side) with the average script. Pass: player wins 50 to 70 %; first splash in
  the opening round within 10 s in 9 of 10; swaps median 3 to 6; at least 9 of 10 rounds with 2 or more.
- Foot chase in Node on the real `WalkGrid`: 100 runs, no pass through a guest or wall; a prompt player keeps the bag 80 to 95 %.
- `cops-robbers.mjs` gets the one-tap, no-outside-camera, sound-off and reduced-motion cases; `transitions.mjs` and
  `anaheim-park.mjs` a whole round, foot included; `phone-budget.mjs` +6 at most.
- Word check over every on-screen string of the mode (banned words, plus online and multiplayer).
- **Tests that must change, because the owner changed the rule.** Same or stronger checks, each listed in the log: the menu check that
  clicks the card and then "Start round" (select by keyboard, plus a new one-tap check); browser checks that expect a touch to swap
  the bag (now three splashes and a grab); parts of `cops-robbers-stash.mjs` that expect the handover with nobody on foot (kept as the
  no-path case). The Node unit tests don't change.

### 9. What the simulators said

**Car, final numbers, 80 rounds** (`splash-sim.mjs`, 20 rounds per side, seeds 2 and 3). The 200-round run was queued but got no
machine slot, so it is step 2's gate, not a result.

| Opening side | Player wins | First player splash, middle / 9 in 10 | Swaps, middle | Rounds with 2+ swaps |
|---|---|---|---|---|
| Cop (the first round's side) | 50 % and 60 % | 6.8 s / 9.2 s | 4 and 6 | 100 % |
| Robber | 60 % and 60 % | 16.8 s / 26 s | 4 and 4 | 100 % and 95 % |

- Together: 57.5 % wins. That is why the first round opens as Cop: as Robber the first splash comes too late.
- A player who never moves lost 10 of 10.
- **Warning:** a slower player (a ball every 1.6 s, wider aim, 4 m/s slower) won only 4 of 10 as Robber and 3 of 10 as Cop, measured
  just before the last bag change. So the first round needs an easier driver: start with scatter 1.4 m and one ball every 1.4 s
  (not simulated), and pass the 200 rounds for this slower script too.
- Sizes of 10 to 20 rounds a side swing by 10 to 20 points; read them as a direction.

**Foot, 200 runs per case** (`C=-30,27 node foot-sim.mjs`). Bay to stash to car takes 19.3 s at a jog.

| Case | You keep the bag | First splash on you |
|---|---|---|
| Straight there and back, Cop out after 4 s | 89.5 % | 14.2 s |
| You wait 4 s first | 73 % | 16.3 s |
| Cop out after 8 s, you wait 4 s | 84 % | 18.3 s |
| Cop walks in from the aisle mouth (-49, 27) instead | 99.5 % | 16.5 s |

So it is tense, winnable, and a pause costs you. From the aisle mouth it is nearly free, so that spot is the fallback only.

### 10. Open points

- The simulated player is not a person. "A new player wins 6 of 10" still needs real hands on a phone.
- Reach of 40 m is longer than it looks from the seat at night: if the mark is too small to read, brighten the roof light before
  shortening the reach.
- Whether the raised launcher hides road on the narrowest phones: check at 375 px first.
- The age rating is Apple's to decide. This design aims for mild, infrequent cartoon violence.

