# Two more things to find in Pursuit: Autopilot, and the loop track (2026-12-21)

## The owner's words (~6:55 PM PT)

> Make a power up to have auto drive as well too for like 10 seconds and let's you collect some gems too etc. And make an ultra
> rare drop where it loads the hot wheels like track that we designed a while ago and you just collect gems too. It's to go super
> fast and seamlessly drive going on a crazy track. But this should be very rare to have this drop as well too.

The track "we designed a while ago" is our **Loop Lab** (`../top-speed-oc/loop.html`, playable in a browser: the loop, the banked
turns, the hill, the boost pads, the violet night). Never name or copy a toy brand, its colours or its track parts.

These sit beside the crazier Pursuit (`pursuit-crazier-2026-12-21.md`: fast heat, spikes, nitro, helicopter, jets), which is being
built on its own branch.

## 1. Autopilot

- A pickup with a glowing white ring and a steering wheel in it. **Swing through it and it fires at once**, like nitro.
- For **10 seconds the car drives itself, better than you**: flat out, threading the traffic with clean near misses, police
  falling behind, spikes and roadblocks taken with style. The wheel turns under the driver's hands; a thin ring counts down.
- It follows **a line of gems** floating down its path. You can still lean left or right to pick a richer line, and touching the
  brake gives you the car back early.
- The last second hands over softly: a chime, the wheel lights up, the car stays straight and fast, never into a hole.
- From Heat 2. About one every 60 to 75 s, never two in a row. Its seconds don't count toward Founders' Road's 4:00 (that asks
  for your own driving), and it can't be used to idle: it never appears twice for a player who stopped steering.

## 2. The loop track

- **Very rare:** only at Heat 5, held for a minute or more: about 1 run in 25 of those, once a day at most. Nobody can buy it, and no
  screen hints at when.
- **It announces itself:** the radio cuts to music, the sky goes violet at the edges, and far ahead a golden ribbon of road peels up
  from the freeway. Reach it and you are on it. Miss it and it's gone.
- **No loading screen, no fade, no cut.** The ribbon is under the wheels, the freeway drops away below, the police stop at the foot
  of the ramp. The track is built in small slices while you approach.
- **About 30 seconds of the craziest road in the game,** at 300 mph climbing past 500: a climb over the neon city, a giant loop, a
  corkscrew, a banked spiral round a tower of light, a gap you fly across in slow motion, a final dive. Boost pads, and gems in
  sweeping lines across three lanes. You steer between the lanes and choose your lines; you cannot fall off and cannot crash.
- **The dive puts you back on the freeway** at speed, in a clear lane, still at Heat 5, with everybody hunting for you again. The
  chase clock waits while you are up there.
- It must be **comfortable**: from the driver's seat the car rolls with the road but the view keeps a steady horizon line of light,
  no fast spins; with reduced motion the same ride is seen from behind with the horizon level, and nothing flips.
- It looks like ours: the Loop Lab's violet night and glowing rails over neon Orange County. Retro has its own version.

## 3. The gems

- Real Ultra Gems, earned. Today the game gives free gems nowhere, so this is the first way to earn them by playing, which the owner
  asked for on 2026-12-17 ("open cases by earning gems through the game").
- **On the road:** 1 gem each, 5 in an Autopilot line, **at most 15 a day** (Pacific). **On the loop track:** 40 for a full ride, outside
  that limit. Past the day's limit the same lines are silver and pay in-game cash (10 each), so there is always something to take.
- Written once, at the end of the run or when the ride ends, by the wallet's own rules (`src/ultra/rules.ts`), with its own ledger
  entry ("Found on the road") and the day's limit kept there, not in the game code, so the server enforces the same limit when it goes
  live. Restarting, quitting, a second tab, a changed clock or a replayed message never pays twice.
- They never buy odds, and nothing about cases changes: same table, same counters. The soonest free Tempesta stays a player's second
  week (check it: two earned cases a week plus at most 15 gems a day and one ride a day).
- Not in Free Drive, Cops and Robbers, or any run an ad continued.

## Limits

- Phone: the track at most 8 draw calls and 25,000 triangles, the far city thinned while you ride; Autopilot adds at most 2 calls.
  Nothing allocated while driving, nothing loaded mid-run, memory back to where it was afterwards.
- One drive, no loading (`CLAUDE.md`): `tests/transitions.mjs` gains the ride up and the dive back.
- No pop-up cards. One radio line each.
- Own files under `src/game/pursuit/` (`autopilot`, `gems`, `loop/`), thin hooks in `Game.ts`, one table of numbers; the crazier
  Pursuit branch merges first or right after.

## Proof

- Autopilot: 500 seeded activations at every heat, freeway and Anaheim: no crash, no spike, no wrong turn, hand-over straight and clear.
- The loop track: 200 seeded rides; the way up and the way back never cut, jump or block; the car back in a free lane; memory flat after
  ten rides; the frame time inside the phone budget.
- Gems: the ledger tests (limit, day change, double pay, clock, two tabs, server copy); 10,000 simulated days never pass the limits.
- How rare: 100,000 simulated runs by the average bot: the share that meets the ride, and never twice a day.
- Frames at 390 x 844 and 844 x 390, Retro Low and Ultra: the ring on the road, the gem line, the ribbon peeling up, the loop from the
  seat and from behind, the corkscrew, the flight, the dive, the landing; a contact sheet. The session judges them.
