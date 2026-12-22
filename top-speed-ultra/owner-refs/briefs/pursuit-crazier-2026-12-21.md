# Pursuit, crazier with every heat (2026-12-21)

## The owner's words (~6:50 PM PT)

> Put spike traps whenever ur in the left side too long (the lane with no cars). Also make like a nitro power up when you
> swing by. Also make the police hear easier to level up if that make sense. Like it should escalate heat levels very quickly
> so the user can get to level 5 and try to keep it at that pace of being followed. Also with Every heat level, make the police
> chase get crazier and crazier. Like heat level 5 should have helicopter and fighter jet announcements etc.

Standing asks it must respect: "50, 75, 100, 125, 150 for heat levels" (the speed floors); "These pops up need to be less
distracting when driving", "those pop ups are way too common and way too distracting"; "make it temple run style, one
difficulty"; "Make the skill drops that happen when playing pursuit more amplified so the users can feel the power up";
"lower the acceleration volume still".

## The new Pursuit in three sentences

The heat shoots up: a fast driver is at Heat 5 inside a minute. From there the game is **holding Heat 5**: the whole county, a
helicopter and two fighter jets are on you, and every second you stay fast and followed is worth more. The road fights back
(spikes where you hide) and helps you (nitro where you dare).

## 1. Heat climbs fast

- Heat has a bar that always fills with time and fills faster for driving like you mean it: over the floor, near misses,
  passing close between cars, taking nitro. Clean and fast: Heat 5 at about 40 to 50 s. Slow but alive: about 75 s. Never slower.
- Each step is felt: a siren layer joins, the light on the road changes, the new units arrive within 3 s.
- **Holding Heat 5** is the goal the player sees: a clock, "Heat 5 · 1:24", and the score of each second grows while a unit is
  close behind (within about 60 m). Losing everyone for 12 s cools it to Heat 4, with a clear warning first; it climbs back
  fast. The floors stay 50, 75, 100, 125, 150.
- Founders' Road still asks for one run of 4:00 that has reached Heat 5. Its sentence about "two minutes in" is corrected.

## 2. Every heat is crazier than the last

| Heat | On the road | In the air | On the radio (one short line each) |
|---|---|---|---|
| 1 "Noticed" | one patrol car, lights on | | "Unit 12, I've got a speeder, southbound." |
| 2 "Backup" | three cars, one tries to pull level and box you in | | "Suspect isn't stopping. Send backup." |
| 3 "The net" | heavier SUVs that nudge from behind; a moving roadblock with a gap to find; first spike strips | a news helicopter appears far off | "Spikes are going down. Everybody clear." |
| 4 "All units" | armoured trucks in front that brake; two-car wedges; flares on the road; more spikes | the police helicopter overhead, its searchlight hunting for you | "Air One has eyes on the suspect." |
| 5 "Everything" | all of it at once, faster, in waves with a breath between them | the searchlight locked on you; **two fighter jets**: a low pass over the freeway, the boom shakes the car and sends the traffic to the shoulders, opening the road for a moment | "Falcon flight, you are cleared for a low pass." |

- **The searchlight** is a rule you can see: inside its circle the units close in quicker; weaving, an underpass or a truck's
  shadow shakes it off for a while.
- **The jets** come every 35 to 50 s at Heat 5, announced 3 s ahead by the radio line and a rising roar, so the boom is a moment
  to use, not a surprise. Nothing explodes, nobody is hurt: it is a show of force.
- Waves, not a wall: at every heat there is always a way through, and after a hard moment 4 to 6 s of air.
- Our own forces: Orange County Highway Patrol cars as they are, "Air One", "Falcon flight". No real agency, badge, aircraft
  type or marking.
- The same ladder on Anaheim's streets, scaled to them (the helicopter's light between the neon towers is the picture to get).

## 3. Spike traps in the empty left lane

- The far left lane has no traffic, so it is a free ride. Six seconds in it (or ten of the last twenty) and the police lay spikes
  there: 200 to 280 m ahead, across that lane only, with red flares, a glint and a small lane arrow on the HUD.
- Each time you go back to hiding there, the next set comes sooner, and at Heat 4 and 5 it covers the shoulder too.
- **Hit them:** the tyres go for 4 s: sparks, a wobble you can hold, top speed cut to about 60%, then they come back (run-flats).
  It hurts, it can get you caught, it never ends the run by itself.
- Give the lane a little life too: now and then a fast car uses it, so it is not a rule but a road.

## 4. Nitro

- A new pickup: a glowing blue canister over a lane, seen from far off. **Swing through it and it fires at once**, no button:
  3 s of brutal push, 60 mph more at the top, blue-white flames from the exhaust, the view stretching, wind roaring. Two in a row
  chain and burn hotter.
- About one every 12 to 16 s, placed where it is a small dare: beside a truck, in a closing gap, just past a spike strip. Never
  where taking it means a crash. The three items you hold and use (Clear Path, Focus Time, Locked In) stay as they are.
- It also feeds the heat bar. It is found on the road, never sold, never in a case.

## 5. The radio, instead of pop-ups

- One thin line under the heat stars, "AIR ONE: Eyes on the suspect.", at most 2 s, at most one every 8 s; a heat change may cut in.
  No card over the windscreen for any of this. The existing heat and roadblock notices move into it.
- Sound: a radio click, a burst of static, a garbled voice made in code, and the line readable on screen. The code looks for real
  recordings first (`src/game/audio/radio/<id>.mp3`): if the owner makes them, they play instead. Write the list of lines with
  a voice direction for each, ready to paste into a voice tool: `owner-refs/briefs/police-radio-lines-2026-12-21.md`.
- Sirens, rotor and jets are synthesized, sit under the music, and fade with distance.

## Limits

- Reduced motion: no shake, no stretch. No strobing light (red and blue at most three changes a second, never full screen).
- Phone: at most 6 more draw calls and 12,000 triangles at Heat 5 on Ultra, 4 and 5,000 on Low; nothing allocated while
  driving; nothing loaded in the middle of a run.
- One drive, no loading: nothing here stops, fades or pauses the run.
- The faster cars are being built on `claude/speed-2026-12-21` (police speeds change there too). Put every number of this brief in
  one table in code, and bench again after that branch is in.

## Proof

- The bots (weak, average, strong: `tests/max-heat*.mjs` extended), 200 runs each: time to Heat 5 (strong and average inside
  55 s, weak inside 80 s); time held at Heat 5 (average 60 to 120 s); busts by cause (no single cause over 45%); spikes hit; nitro
  taken; there is always a lane open (a check that walks every wave).
- Camping the left lane for 30 s is never the best strategy for any bot.
- No card over the windscreen; at most one radio line in 8 s; the reading time of each.
- Frames at 390 x 844 and 844 x 390, day and night, Retro Low and Ultra: each heat's signature moment, the spikes from the seat,
  nitro from the seat and from behind, the searchlight, the jets' pass, the same on Lincoln's neon. A contact sheet.
- Regression groups pursuit, survival, abilities, phone, nav-hud; `tests/notices.mjs`; `tests/anaheim-pursuit.mjs`;
  `tests/phone-budget.mjs`; `tests/transitions.mjs`.
