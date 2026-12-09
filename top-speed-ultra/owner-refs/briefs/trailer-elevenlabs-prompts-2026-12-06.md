# ElevenLabs prompts for the trailer (2026-12-06)

The owner, ~8:25 PM PT: "so give me a prompt to give to eleven labs". These are the prompts sent back in the chat, for
the 25 s trailer (`briefs/trailer-update-2026-12-06.md`). Its cuts (measured): 4.0, 6.0, 9.5, 12.0, 14.0, 16.8, 20.5,
~22.0 (end card), with a black flash at ~2.5. Almost every cut sits on a 120 BPM beat (one beat = 0.5 s). Files back:
WAV if the plan allows, named as below, placed at the times given.

## The simple version (owner, ~8:55 PM PT: "okay you gotta make that more simple for me")

What the owner was sent: one music prompt (whooshes and hits inside the music, so no separate sound effects), an
optional single voice line, uploaded to `owner-refs/audio/trailer-2026-12-06/`.

Music (ElevenLabs, Music, length 25 seconds):
> 25-second instrumental trailer music for a night-time street racing game. 120 BPM. Dark, modern synthwave with big
> trailer drums. Starts quiet and tense, hits hard at 4 seconds, keeps building, goes darker at 17 seconds, rises
> again, then one huge final hit at 22 seconds that rings out to silence. Whooshes and impacts on the big hits. No
> vocals.

Voice (optional; Text to Speech, a deep calm voice): "OC Ultra. Coming soon."

The detailed version below is kept for reference.

## 1. Music (ElevenLabs Music) -> `music.wav`

Instrumental only, no vocals. Exactly 25 seconds. 120 BPM, D minor. A cinematic dark synthwave trailer cue for a
night-drive racing game set on Southern California freeways: a pulsing analog sub bass, tight modern hybrid-trailer
drums, glassy arpeggiated synths, big low braams. Polished and modern, not cheesy retro.
Structure, to the second:
0–4 s: intro. Dark and tense. A low sub pulse and a ticking hi-hat, a rising tone, a sudden one-beat silence at
2.5 s, then a reverse swell into 4 s.
4–6 s: the drop. Full drums and driving bass hit together on 4.0.
6–9.5 s: a reveal. The drums pull back, a wide shimmering synth pad swells, a braam on 6.0.
9.5–14 s: full energy driving groove, arpeggio on top, a fill into 14.
14–16.8 s: a lift. Brighter, more hopeful chords, open hi-hats, like sunrise.
16.8–20.5 s: night. Filter the top end down, darker, the bass forward, a slow pulse.
20.5–22 s: a fast riser and snare build that stops dead just before 22.
22–25 s: one huge final hit on 22.0 and a long ringing tail that fades to silence by 25.

## 2. Sound effects (ElevenLabs Sound Effects): one generation each, at the length given

| File | Length | Goes at | Prompt |
|---|---|---|---|
| `sfx-01-wheel.wav` | 4 s | 0.0 | Close-up of a hypercar wheel spinning up on a garage turntable: a carbon brake disc whirring, a smooth electric motor whine rising in pitch, ending in a sharp mechanical clunk. |
| `sfx-02-flash-hit.wav` | 1.5 s | 2.5 | A deep cinematic impact: sub-bass boom with a short metallic tail. |
| `sfx-03-whoosh.wav` | 1 s | 4.0, 9.5, 14.0, 20.5 | A fast cinematic whoosh, air rushing past, for a video cut. |
| `sfx-04-flyby.wav` | 2 s | 4.0 | A high-revving mid-engine supercar passing fast on an open freeway, engine roar and wind rush. |
| `sfx-05-reveal.wav` | 3.5 s | 6.0 | Big garage lights switching on one by one with deep electric thunks, then a futuristic LED light strip humming to life with a rising shimmer. |
| `sfx-06-cockpit.wav` | 2.5 s | 9.5 | Inside a supercar at 100 mph: a muffled engine drone, a quick downshift with an exhaust crackle, wind against the windshield. |
| `sfx-07-chase.wav` | 2 s | 12.0 | A sports car accelerating hard through traffic, the engine climbing through two fast upshifts. |
| `sfx-08-drift.wav` | 3 s | 14.0 | Tires squealing through a long controlled drift on asphalt, the engine bouncing off the rev limiter, then gripping and pulling away. |
| `sfx-09-night.wav` | 3.5 s | 16.8 | A supercar cruising on a freeway at night: a deep exhaust burble, distant traffic hiss, one exhaust pop. |
| `sfx-10-taillight.wav` | 1.5 s | 20.5 | A car's rear light bar switching on: a soft electric hum and a click. |
| `sfx-11-end-hit.wav` | 3 s | 22.0 | A huge cinematic trailer hit: a deep boom with a long metallic ring-out fading to silence. |

## 3. Voiceover, optional (ElevenLabs Text to Speech) -> `vo-1.wav`, `vo-2.wav`, `vo-3.wav`

Voice: from the Voice Library, a low, calm, confident voice (male or female), close to the mic, unhurried, like a
car commercial. Stability medium, so it stays even. Three separate generations:
- `vo-1.wav` (at 4.0): "Orange County. The real 405."
- `vo-2.wav` (at 14.0): "Sunrise to midnight."
- `vo-3.wav` (at 22.0): "OC Ultra. Coming soon."

The music must be original or licensed (`CLAUDE.md`): ElevenLabs output on a plan whose terms allow commercial use.
