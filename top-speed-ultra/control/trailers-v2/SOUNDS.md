# OC Ultra · sound edit

## Sources

The four effects below are in [the previous trailer package](../trailers-three-2026-12-23/SOUNDS-MADE.md). Its log credits ElevenLabs sound effects and records the original prompts. Times in the third column are seconds into each new cut.

| Cut | Source under `control/trailers-three-2026-12-23/` | In points | Purpose |
|---|---|---|---|
| After Dark, both formats | `t1-after-dark/sounds/rain.mp3` | 0, 17.38, 21.6 | Rain on the car, the lot and the city |
| Heat 5 | `t2-heat-5/sounds/jets.mp3` | 16 | The low pass after the break |
| Friday Night in OC | `t3-friday-night/sounds/murmur.mp3` | 0, 4.37, 4.69, 12.91, 19.07 | Club ambience, layered into a wider crowd indoors |
| Friday Night in OC | `t3-friday-night/sounds/cheer.mp3` | 11.2 | Crowd cheering on the TV goal |

All other sound comes from [mix.py](mix.py). The three original scores use oscillators and seeded noise. The script generates the instruments, rhythms, mechanical effects, stereo movement and room reflections locally. There are no other recordings, voice tracks or sampled music.

## Cue sheet

- **Shared** — `drive` follows crank speed through gear changes, with uneven exhaust harmonics, intake noise and a low motor pulse. `asphalt` layers wind and tyre noise, with a brighter wet surface. `passby` pans the car and road sound with distance, Doppler shift and optional spray. `smash` combines a pitched sub hit with a brief filtered crack. `sweep` makes the risers and falling air. `logo` lands a single combined bass, bell and brass accent on each end card.
- **After Dark** — Bowed synth, bell and electric keys open in F-sharp minor. A four-note figure turns into a 150 BPM launch with bass, plucked synth, brass, kicks, snares, rims and hats. Pitch-bent droplets, a brake relay, headlight switches, a cabin latch, passing cars, brake deceleration, door detents, a gas strut and a power cut mark the edits. The entire mix goes silent from 20.98 to 21.60. The city returns on a low hit under widening brass, strings, a bell reprise and a row of switching clicks. The two door clicks sit at opposite sides of the stereo field.
- **Heat 5** — The 120 BPM offbeat bass, synth pulse, brass, strings, kick, snare and hats subdivide as the gaps close. A slowing truck horn and double heartbeat replace the beat in the near miss. The other sounds are siren sweeps, spike strip links, rotor pulses, nonverbal radio beeps and squelch, and two close passes before the jet. The break runs from 15.60 to 16.00. The last engine run, tyre bed, pass, reverb and limiter envelope continue through the loop. The first-second picture variants can use the same rush of sound.
- **Friday Night in OC** — A syncopated bass and electric keys set up the stare. A single rim knock answers it. Bells, brass stabs, rising strings, shuffled hats, kick, snare and an accelerating rim roll build to a break from 10.90 to 11.20. The goal lands with a hit, a snap, brass and the cheer. Falling bass notes give way to the sirens, wet road chase and a pitched brake squeal. A camera shutter at 8.23 returns louder at 20.90 with a flash chime. Each shutter combines a release click, a mechanical clack and the return stroke.

## Render

Run from `top-speed-ultra/` with Python 3, NumPy, SciPy and FFmpeg on PATH. Each invocation writes one 48 kHz stereo PCM WAV. Use the 32 s T1 master for both edits. T2 runs 21 s and T3 runs 24 s. The mix targets –14 LUFS integrated with a true peak at or below –2 dBTP before AAC. The script meters the quantized master and prints the readings to stderr. Check the encoded file separately against the –1 dBTP delivery limit.

```sh
mkdir -p tests/out
for film in T1 T2 T3; do
  python3 control/trailers-v2/mix.py "$film" "tests/out/$film.wav"
done
```

Pass `-` as the output to stream WAV to FFmpeg. Use `--clip 0 2.4` for an independently leveled T1 pilot, `--clip 0 1` for T2 or `--clip 0 1.9` for T3. Keep the untrimmed master for a full cut.

## Version 3: the Heat 5 call

`sounds/heat5.mp3` is the live game's own shouted radio warning (`src/game/audio/radio/heat5.mp3` in v117; an AI voice through the project's own radio effect, made by `tools/heat5-shout.py` there). It starts on the Heat 5 cut at 12.5 s. The rest of the mix drops 9 dB while it speaks, and it ends before the silence at 15.6 s.
