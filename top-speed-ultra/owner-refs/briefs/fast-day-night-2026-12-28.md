# Fast day and night; a shorter Paused panel (owner, 2026-12-28, 4:51 PM PT)

The owner's words and screenshot: `owner-refs/DECISIONS.md` (4:51 PM PT), `owner-refs/images/owner-phone-2026-12-28/paused-panel-4-51pm.png`.

## What the player gets

1. **The Paused panel (and Settings, wherever the same rows show) loses what a player does not need:**
   - Graphics: two choices, "Low · retro" and "Ultra". The HD choice is not offered. A player whose saved choice is HD lands
     on Low retro. The HD mode stays in the code for our tests and the owner's copy; it is only not offered.
   - Ultra is still the paid add-on with its free try and its fit check; nothing about what is sold changes.
   - Clock: the whole row goes (This device / Set, the weekday picker, the time slider).
   - The long paragraphs go. One short line at most under Graphics. Motion and Clear glass keep their switches, with no
     paragraph (a few words beside each if needed).
   - The map data credit (Overture Maps, OpenStreetMap contributors, ODbL, Microsoft ML Buildings, USGS lidar) is a licence
     duty: it moves to the credits or About page reached from More, word for word, and the panel no longer shows it.
   - The honest-claims line stays true wherever time is mentioned: the clock and weather are simulated.
2. **Day and night run by themselves, fast.** A whole day takes 24 real minutes by default (one number, `DAY_MINUTES` or the
   like, so the owner can ask for 12 or 60). Night is the game's best look, so the dark hours get the larger share of the 24
   minutes (about 14 of them from dusk to dawn) by running the day hours faster, with sunrise and sunset each a slow, visible
   change of a minute or so. A new session starts shortly before sunset. The time carries on through the drive, the walk,
   the venues and the house: one clock for the whole game, never jumping when the player gets out of the car.
3. **What used to follow the clock still makes sense.** Diamond Boulevard's fictional hours and crowd, venue hours, shop
   signs, the weekday: nothing may close on the player or empty the street every few minutes. Venues are open at every hour;
   crowds follow day and night smoothly. Say plainly what you did with each thing that read the clock.

## Rules

- One drive, no loading screens: the changing light may never cause a hitch, a recompile or a visible step. Run
  `tests/transitions.mjs`, `tests/anaheim-park.mjs`, `no-new-programs` and the getout tests with the clock running.
- The tests' own hooks for setting the time (`window.__game`, URL flags) stay: the suite holds the clock where it needs to.
  The owner's copy (owner mode) keeps a way to set the time, out of the players' sight.
- Phone cost: moving the sun every frame must not re-render shadow maps or rebuild sky textures every frame; step them.
- No test or limit loosened; a test that asserts the removed rows is rewritten for the new panel, and you say which.
- Helper 7 is repairing the ground's brightness at dusk for getting out of the car (`claude/v117-helper-7`, cc1ccf19d):
  do not edit `stepLight()` or the walk's ground tones; if the running clock shows a step there, report it.
