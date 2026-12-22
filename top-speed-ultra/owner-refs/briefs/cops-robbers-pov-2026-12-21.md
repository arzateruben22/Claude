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
