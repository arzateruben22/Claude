# The police radio: lines to record (2026-12-22)

The game speaks these lines today in a garbled voice made in code, with the words on the screen. If you make real
recordings, they play instead, one by one: any line without a file keeps the made voice.

**How to add one:** save it as an mp3 with the exact name below in `top-speed-ultra/src/game/audio/radio/`, then build.

**How to make them** (any voice tool, or your own voice):

- Mono mp3, 64 to 96 kbps, **1.6 seconds at most** (the line shows for 2 seconds; anything past 3 seconds is cut).
- Start talking at once, no silence at either end. No music, no siren, no radio clicks: the game adds the clicks and static.
- Use voices you have the right to use in a sold game. No impression of a real officer, pilot, actor or agency.
- For the radio sound: cut below 400 Hz and above 3 kHz, then a little distortion. Plain voice works too.
- Level: peaks at about -6 dB, all lines alike.

**The voices** (keep each one the same person throughout):

| Voice | Who |
|---|---|
| Command | man, shouting: only as Heat 5 begins |
| Unit 12 | man, 30s, calm patrol officer, the first one on you |
| Unit 7 | woman, 30s, quick and dry, the spikes are hers |
| Unit 20 | man, 40s, level, in charge of the roadblock |
| Unit 40 | man, 50s, deep and slow, drives the armoured truck |
| Unit 31 | man, 20s, eager |
| Air One | man, 40s, helicopter pilot, flat and close to the microphone |
| SWAT One | man, 50s, SWAT team leader at the barricade, low and dead calm (since 2026-12-27) |
| Dispatch | woman, 40s, clear, never raises her voice |
| Command | man, shouting, heard once: as Heat 5 begins |

## The lines

| File | Voice | Say | How |
|---|---|---|---|
| `heat1.mp3` | Unit 12 | "I've got a speeder." | routine, almost bored |
| `heat2.mp3` | Unit 12 | "Suspect isn't stopping. Send backup." | awake now, a little faster |
| `heat3.mp3` | Unit 7 | "Spikes are going down. Everybody clear." | an order, sharp on "clear" |
| `heat4.mp3` | Air One | "Eyes on the suspect." | flat, sure, over a rotor |
| `heat5.mp3` | Command | "Heat five! SWAT is moving in!" | shouted, over everything, "Heat five!" twice. Made (2026-12-27, three versions: `owner-refs/audio/heat5-shout-2026-12-27/`); a new one brings its own clicks and static and may be 2.6 s long |
| `jets.mp3` | Dispatch | "Falcon flight, cleared for a low pass." | very calm, as if it were nothing |
| `outran.mp3` | Dispatch | "That car just beat the jets!" | awed, half a laugh, forgetting the radio is on |
| `spikes.mp3` | Unit 7 | "Spikes on the far left." | quick, pleased with herself |
| `lane.mp3` | Unit 7 | "Spikes in your lane." | quick, close, a dare |
| `block.mp3` | Unit 20 | "Rolling roadblock ahead." | steady |
| `truck.mp3` | Unit 40 | "Truck is in front." | slow, heavy |
| `wedge.mp3` | Unit 31 | "Closing the wedge." | eager, breathless |
| `strip.mp3` | Unit 7 | "Spikes across the lanes." | urgent |
| `hit.mp3` | Unit 7 | "Tires are gone. Move in." | triumph held back |
| `losing.mp3` | Dispatch | "We're losing the suspect." | tense |
| `lost.mp3` | Dispatch | "Lost visual. Spread out." | annoyed, short |
| `dark.mp3` | Air One | "Lost the light." | irritated |
| `pilot.mp3` | Unit 12 | "Nobody drives like that." | disbelief, half a laugh (your car has started driving itself) |
| `down.mp3` | Air One | "It came down again. Go, go." | can't believe it, then all business (your car has just come back down off the golden ribbon) |
| `street.mp3` | Unit 12 | "Suspect is on the surface streets." | running, urgent |
| `wall.mp3` | SWAT One | "SWAT wall, far left." | calm, a plain warning: he knows nobody gets past it (Heat 5, since 2026-12-27) |

## Ready to paste into a voice tool

> A short police radio call, American English, close microphone, no background sound, no music, no beep. Voice: [the voice
> from the table]. Delivery: [the last column]. Under 1.6 seconds. Say exactly: "[the line]"
