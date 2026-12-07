# Brief: Pursuit's intro, the police chasing you, about 3 seconds (owner, 2026-12-07 ~1:55 PM PT)

The owner: "Also should we do like a 3 second animation of the cops chasing us when we click pursuit?" The session
recommended it with a plan and asked which shot (from behind the police car, or from in front of the player's car with
the lights in the mirrors). The owner: "Yes do both".

Queued: starts when the first of the three running passes lands (lean usage). Branch `claude/pursuit-intro`, from
`claude/pursuit-one`.

## What to build
- **When:** on starting a Pursuit run (not Free Drive), before the player has control.
- **Both shots, cut together in about 3 seconds:**
  1. From in front of the player's car, low, looking back: the car coming at the camera, the police lights rising
     behind it and filling the frame (about 1.2 s).
  2. From behind the police car, lights flashing, siren rising: the camera sweeps forward past it to the player's car
     and settles into the driving view the player has chosen (seat or chase), the HUD fading in (about 1.8 s).
- In the game's own scene: the player's chosen car and paint, the chosen freeway, time and weather, the game's own
  police car and lights (`src/game/` Pursuit code). No video file.
- **Skippable:** any tap, click or key ends it at once and gives control.
- **Not every time:** the full intro on the first Pursuit run of a session; a retry gets a half-second flash of the
  lights only.
- **Fair:** the chase clock, the bust meter, the pickups' timer and the police's own logic start when the player gets
  control, exactly as they do now; scores can't differ with or without the intro.
- **Reduced motion** (`prefers-reduced-motion` and the game's own setting if it has one): a still frame with the
  lights, no camera sweep.
- **Audio:** the siren's rise through the existing audio code; nothing new that isn't our own.
- Phones first: no hitch at the cut (pre-warm what the shots need), Retro Low and Ultra both.

## Proof
A strip of frames from each shot on Retro Low and Ultra, phone 390 x 844 and 844 x 390; checks in the suite's
`pursuit` group: the intro plays on the first run and not on a retry, a tap skips it, the run's clock starts at control,
reduced motion gets the still; `--only=boot,pursuit,abilities,perf` on the start and final builds; notes in
`control/pursuit-intro-2026-12-07/`; a progress log entry.
