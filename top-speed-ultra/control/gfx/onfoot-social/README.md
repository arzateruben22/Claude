# On-foot social pass · 2026-12-16

The owner asked for three things at both walkable venues (`owner-refs/DECISIONS.md`, ~2:11 and ~2:14 PM PT):
1. Talking groups notice you and say hi.
2. The mood icon comes off.
3. One over-friendly party guest at each venue.

Branch `claude/onfoot-social-2026-12-16`.

Every frame is a phone-width page (375 × 812), headless Chromium (SwiftShader), `quality=low&day=Sat&hour=21`, with
seeded `Math.random`. Left is the build of `claude/pursuit-one` before this work; right is this branch. Both use the
same spot and the same look, taken the same number of seconds after the page loaded.

| File | Venue | What it shows |
| --- | --- | --- |
| `lot57-greet-before-after.jpg` | Diamond Boulevard | The player stands 3 m from a talking circle and looks at it. After about 1.2 s, Lena greets the player ("Yo! How's it going?"). Two reply chips appear, plus "Type your own" (Diamond Boulevard's page never had the mood pill). |
| `lot57-party-before-after.jpg` | Diamond Boulevard | (Re-shot in the repair round.) The camera stands side-on to the gap between Tomás, the party guest, and the circle he is crashing. He stops 1.4 m clear of them with both fists pumped up over his head, not forward; Jules answers "Hi. And bye." Before: the same spot and time, with Tomás still in his circle. |
| `vv-greet-before-after.jpg` | Vega & Vinnie's | Before: the "Mood · Fine" pill at the top. After: no pill; Elisa greets from the high-top ("Yo! Nice night, right?"), the friend glances over (head only), and two reply chips show. |
| `vv-party-before-after.jpg` | Vega & Vinnie's | (Re-shot in the repair round.) Before: the mood pill. After: no pill. Ryan, the party guest, dances 1.4 m or more from Joy at the bar, with both fists up over his head, not forward. The camera is side-on to the gap between them. (The Show ID pill is the guard's, at the door nearby.) |

## What the work does

**Greetings** (`src/onfoot/engine/onfoot-social.ts`, `Greeter`):
- When it happens: you're on foot and free, within 4.5 m of a talking pair or group, its centre within 20° of where
  you look, for 1.2 s.
- The one facing you most greets you and turns partly toward you; the partner glances and sometimes says "Hey.".
- The lines suit the venue and the time of day.
- A reply gets a short answer. With no reply in 4.5 s, or if you look or walk away, they turn back to each other,
  sometimes with "Anyway...".
- The same group won't greet you again for 2–3 minutes, and there are at least 20 s between any two greetings.
- Never over another line, an approach or a talk.

**The party guest** (`PartyGuest`):
- One regular from a standing group, no new actor. He does the `party` clip (`src/onfoot/engine/sim/clips.ts`):
  fist pumps, a bounce, a shuffle, a hop and spins.
- With reduced motion he does `party-small` instead: no hops, no spins.
- He goes from group to group, and to guests on their own.
- He stops 1.4 m clear of everyone (the repair round's change; it was 1 m). That covers the group he's at, bystanders,
  seated guests and staff. On the way he slides round anyone closer than 0.6 m.
- Within about 1.5 m of anyone, and the whole time he's at a group or with you, his fists pump up over his head, not
  forward. With reduced motion, the smaller dance brings his arms in to his sides instead.
- His loud line pauses their talk; one of them groans and the others shake their heads, then they carry on.
- He comes to you at most about once a minute, the first time after 40 s. He steps round you and leaves if you ignore
  him.
- He only comes out while the venue is lively.
- PG: loud and friendly, never drunk, rude or touching.

**The mood pill**: removed from Vega & Vinnie's top row at every width. The needs logic and its sheet stay.

## Cost

- No new meshes, textures or actors: the guest is an existing person, and his dance is a few bone rotations a frame.
- `node tests/venue-guests.mjs dist after vv|lot57` gives the same draw calls, triangles and GPU memory peak as the
  build before this work (`… <old dist> before vv|lot57`), at 375 and 1440 wide. That check samples the first frames,
  before the guest comes out.
- With the guest out, `node tests/onfoot-social-page.mjs dist` (375 wide, Low) compares the same frame and camera
  against the same seeded page where he never came out:

  | Venue | Without him | With him out | Camera on him (Low caps: 150 calls, 250k triangles) |
  | --- | --- | --- | --- |
  | Diamond Boulevard | 71 calls, 103,173 tris, peak 97.7 MB | 71 calls, 103,173 tris, peak 97.7 MB | 89 calls, 137,120 tris |
  | Vega & Vinnie's | 91 calls, 90,948 tris, peak 96.8 MB | 91 calls, 90,929 tris, peak 96.8 MB | 83 calls, 93,043 tris |

- In the re-shot party frames, before and after drew the same number of calls at Vega & Vinnie's (76 and 76).

## Repair round (review, 2026-12-16)

- Diamond Boulevard: the party guest out dancing is never part of your talk with his circle (no line, chips or looks
  from him while he's away). Join on his circle calls him home to the place the circle keeps for him.
- Vega & Vinnie's: someone he crashed, or who greeted you, takes their head off the spot and turns back, even with no
  group around them. He is never put back in his party's talk group while out. He has no chat icon; tapping him
  answers him if he's asking you, otherwise it shows a short note.
- Neither greetings nor the party guest start while you walk to a spot or a person you picked.
- Walking home, he steps round you and waits beside his place while you stand on it.
- Greeting lines suit the hour: no "night" by day. The partner's "Hey." comes 3 s in, once the hello has been read.
- Seated groups greet too, at both venues: the head turns, the body stays on the seat.
- At Vega & Vinnie's, "Your needs" in Tonight's sheet opens the needs panel on a phone; Tab still opens it.
- Tests:
  - `tests/onfoot-social.mjs`: 21 seeded unit tests.
  - `tests/onfoot-social-page.mjs`: 17 checks at both venues in the real pages, covering the guest out, the budgets,
    no touching, no stuck looks, Join and reduced motion.
  - Both run in `npm test` as the `onfoot-social` group.
