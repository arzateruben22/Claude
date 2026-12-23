# The Founder Edition: flames past 150 mph and a 1-of-1 steering wheel emblem (2026-12-21)

## The owner's words

2026-12-21 ~4:33 PM PT (voice typing):

> Also for Sounders editions, make their be hit flames that follow the car when you go past 150mph and a 1-of-1 custom
> logo emblem in the center of the steering wheel - make it chromatic or have like an aura mist etc. just something hella
> crazy

"Sounders editions" is the **Founder Edition** OC Hypercar; "hit flames" is hot flames. And on 2026-12-03 about this
wheel's centre: "we can take off the sign in the middle for now and we'll add a new one later". This is the new one.

Who gets it: the Founder Edition only (`hypercarEdition === 'founder'`; owner mode counts). The standard OC Hypercar
earned on Founders' Road keeps its plain wheel centre and has no flames. Looks only: no speed, grip, score or cash.

## A. Founder Fire

**The idea: the fire gets hotter the faster you go.** Orange and gold when it lights at 150 mph, magenta and violet by
200, ice blue and white past 250. It reads as real fire first and as something nobody else has second.

- **When.** Lights at 150 mph with a short burst (about 0.35 s) and a low whoosh; grows until 260 mph; goes out over
  0.8 s once the car drops under 145 mph. No flicker on and off around the line.
- **What follows the car.**
  1. Two ribbons of fire from the rear tyres along the road, bending with the path the car really drove: about 12 m long
     at 150 mph and 30 m past 250, thinning into embers.
  2. Jets from the exhaust, pulsing with the throttle.
  3. Tongues that lick back off the four wheel arches and hug the body.
  4. Embers streaming behind, and a moving warm glow on the road under and behind the car.
- **From the driver's seat** (how the game is played most): the fire fills the mirrors; thin tongues stream off the front
  arches past the lower corners of the windscreen; the glow flickers softly on the door tops and the hood's edges. The
  road ahead stays clear: nothing drawn over the middle 60% of the view.
- **Quality.** Soft, layered, animated by the shader (no picture files): it must look like fire on a phone at arm's
  length, not like orange triangles. Retro has its own version in the Retro look (stepped shapes, few colours).
- **Kind to eyes.** No full-screen flash, no strobing (brightness swings under three a second and gentle). With reduced
  motion: a steady glow and short, slow ribbons, no embers.
- **A switch** in Settings > Graphics, shown only to a Founder Edition owner: "Founder flames", on by default.
- **Sound:** a low synthesized roar under the engine, quiet, following the speed; the whoosh when it lights.
- **Everywhere the car goes:** Free Drive, Pursuit and photo mode. It changes no rule, timer, police behaviour or physics.

## B. The 1-of-1 emblem

**No two founders have the same one**, because it is drawn from the founder's number, and each number is given out once
by the store's server (`founderSerial()` in `src/game/founder.ts`). The device never makes a number up: with none, the
emblem is the TEST pattern, as the plaque reads "No. 0000 · TEST".

- **The design.** A raised, jewel-like crest about 58 mm across in the centre of the wheel's gloss black cushion:
  - an outer ring cut into 32 facets, long and short: the founder's number written in light, with check facets, so two
    numbers can never give the same ring;
  - inside it a sigil grown from the number: three- to nine-fold symmetry, its blades, curls and gaps all from the number;
  - the OC mark in liquid chrome in the middle;
  - fine engraving round the edge: "No. 0042 · 1 OF 1".
- **Chromatic.** The metal shifts colour as the wheel turns and the eye moves, like oil on water or a beetle's shell:
  each number has its own pair of colours. A slow light travels inside it.
- **The aura.** A thin mist in the same two colours curls round the crest and breathes slowly, brighter when the engine
  revs. Past 150 mph it takes the fire's colour, so the wheel and the flames light up together.
- **The horn mark** stays, small, low on the cushion.
- **Same emblem, second place:** the Founder card in the garage shows it flat beside the plaque line, drawn by the same
  function.
- It must not look like any car maker's badge (no bull, horse, trident, star, crest with stripes).

## Phone cost

Flames: at most 3 draw calls and 6,000 triangles at High and Ultra, 1 draw call and 1,500 at Low; nothing allocated a
frame; not drawn, not updated and not in memory's way under 145 mph. Emblem: at most 2 draw calls and 3,000 triangles, one
256 px texture made once. The phone budget test stays where it is.

## Proof

- `tests/founder-fire.mjs`: lights at 150 and not at 149; stays on at 146 while slowing, off by 144 plus 0.8 s; only on
  the Founder Edition (the earned standard car and every other car: nothing in the scene); the setting turns it off; the
  same seeded drive with it on and off gives identical physics; draw calls, triangles and no growth in memory over
  repeated runs; the middle 60% of the driver's view has no flame pixel; brightness swings within the limit.
- `tests/founder-emblem.mjs`: numbers 1 to 10,000 all give different rings, and reading the ring back gives the number;
  no number gives the TEST pattern and none is made up; the standard car's wheel is unchanged.
- **Pictures** in `control/gfx/founder-fire-2026-12-21/`, judged by the session: from behind at 149, 155, 200 and 260 mph,
  by night in the neon streets or on the freeway and by day; from the side at 200; from the driver's seat at 155 and 220,
  mirrors included; Low, High and Ultra; upright and sideways on a phone; the emblem straight on and at an angle for
  numbers 1, 42, 777 and TEST, the wheel straight and turned; the garage card.

## After it is in the game

One line each in the store's description of the Founder Edition ("Founder Fire past 150 mph", "a steering wheel emblem
drawn from your number: 1 of 1"). Not before: nothing is sold before it exists.
