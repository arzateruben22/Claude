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
| `lot57-party-before-after.jpg` | Diamond Boulevard | The player stands about 3.4 m from Tomás, the party guest, as he dances into a circle with "You gotta see this!" Before: the same circle, talking. |
| `vv-greet-before-after.jpg` | Vega & Vinnie's | Before: the "Mood · Fine" pill at the top. After: no pill; Elisa greets from the high-top ("Yo! Nice night, right?"), the friend glances over (head only), and two reply chips show. |
| `vv-party-before-after.jpg` | Vega & Vinnie's | Before: the mood pill. After: no pill; the party guest mid-hop with a fist pumped, and Joy groans "We were kind of in the middle of something." (The top caption and its chips are a guest visit, the existing feature, that came by during the shot.) |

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
- He goes from group to group, and to guests on their own. He stops an arm's length (1 m) from everyone.
- His loud line pauses their talk; one of them groans and the others shake their heads, then they carry on.
- He comes to you at most about once a minute, the first time after 40 s. He steps round you and leaves if you ignore
  him.
- He only comes out while the venue is lively.
- PG: loud and friendly, never drunk, rude or touching.

**The mood pill**: removed from Vega & Vinnie's top row at every width. The needs logic and its sheet stay.

## Cost

- No new meshes, textures or actors: the guest is an existing person, and his dance is a few bone rotations a frame.
- `node tests/venue-guests.mjs dist after vv|lot57` gives the same draw calls, triangles and GPU memory peak on the
  old build and this one, at 375 and 1440 wide. That check samples the first frames, before the guest comes out.
- In these frames, with the guest out:

  | Venue | Draw calls (old) | Draw calls (new) |
  | --- | --- | --- |
  | Diamond Boulevard | 73 | 74 |
  | Vega & Vinnie's | 106 | 106 |

  At Diamond Boulevard the guest stands within the view.
