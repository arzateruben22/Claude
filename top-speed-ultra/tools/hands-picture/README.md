# Hands out of the owner's picture

The owner's picture (`owner-refs/images/hands-target-2026-12-28/all-hands-target.png`, nine drivers) is where a driver's hands on the wheel
come from. This folder turns one driver's panel into what the game draws: a closed mesh of the two hands, its texture, and the places of
the game's own sleeve, cuff and watch on that arm. The game's side is `src/onfoot/blocky/picture-hands.ts` (and a few lines in `arms.ts`);
the made files are in `src/onfoot/blocky/picture/`. Brief: `owner-refs/briefs/hands-from-the-picture-2026-12-28.md`.

## One driver, one command

    tools/hands-picture/driver.sh <driver id> [work dir]

It runs four steps. Each can be run alone.

1. `node tools/hands-picture/rig.mjs dist/top-speed-ultra.html <work> <id> [high|ultra|low]` seats that driver in the built game (High,
   noon, the Rossini GT, the wheel straight), waits until the view stops moving, and writes `<id>-rig.json`: the camera, the arm bones,
   what the arms cost. Wait for the settle: a frame taken earlier puts the hands about 8 panel px too high. It says who it seated
   (`seated luna, high, picture hands off`) and `NOT SEATED` when the game came up with someone else: Luna needs a test locker that
   owns her, `driver-f` and `driver-m` are seated as no character (those two were never tried).
2. `python3 tools/hands-picture/make.py <id> <work>` reads the driver's cut-outs (`owner-refs/.../cut/<id>-mask.png`, `-skin.png`, and
   `-cuff.png` or `-sleeve.png`), `drivers.json` and the rig, and writes `src/onfoot/blocky/picture/<id>.ts` (mesh), `<id>.jpg`
   (texture), that driver's line in `fit.json`, and `index.ts` (who has picture hands). It also writes `<work>/<id>-picture.json`,
   the same things in one file for step 3, and `<work>/<id>-points.jpg`: the panel with each hand's knuckle (yellow) and wrist
   (blue) on it, found ones as rings and used ones as dots. Needs numpy, scipy and opencv-python-headless.
3. `node tools/hands-picture/shoot.mjs dist/top-speed-ultra.html <work> <id> [shots] [handed|before]` takes the game's own pictures
   from the seat. `handed` uses `<id>-picture.json` in place of the built data, so a new cut is seen without a build. `before` leaves
   the picture's hands out: the hands as they were. Shots: `day-s` (straight), `day-l35`, `day-r35` (any angle: `day-l12`), `day-turn1`,
   `day-turn2` (the right hand setting out), `day-knee`, `day-watch`, `day-wave`, `day-push1`, `day-push`, the same with `sunset-` and
   `night-`, `phone` and `phone-push` (393 x 852). It prints what the arms cost on the wheel and with a hand off it.
   `HANDS_QUALITY=ultra` in front shoots the Ultra look (the default is High; the two draw the hands the same way).
4. `python3 tools/hands-picture/board.py <id> <work> <out.jpg> <shot>[=label] ...` puts the owner's panel and the game's pictures side
   by side in the same crop, and prints for each hand the mean colour (picture, game) and how far the two outlines are apart.

Then LOOK at the board and the phone picture beside the owner's. The numbers are a help, not the judge: the owner threw out two rounds
that had good numbers. Change what is off in `drivers.json`, run it again. When it is right: `npm run build`,
`node tests/picture-hands.mjs`, and shoot once more without `handed` for the proof.

One browser and one build at a time on a shared machine: a shoot of ten pictures takes 6 to 10 minutes on software rendering.

## How a hand is made

- A point of the panel is a line of sight from the seat (`data/A2.npy`: panel px to the game's 1920 x 1350 frame; the rig's camera).
  Its depth: the arm's middle line, less a rounded height found from the outline, held in front of the real rim (radius 0.178 m).
  So the fingers close over our rim and the hand has a back, sides and thickness when the wheel turns.
- The mesh is the hand and the wrist's skin, nothing else. It ends a few px in under the cuff, sinking and narrowing there. The
  sleeve, the cuff and the watch stay the game's own 3D ones, moved to where the picture has them (`fit.json`). The seam is the cuff's
  own edge.
- Each point follows two bones: the hand's (it rides the rim) and the forearm's (it follows the elbow), blended around the wrist.
- The texture is helper 4's skin for that driver (watch and ring taken out, the light taken down) with a share of the picture's own
  broad light put back, so it looks like the picture by day and does not glow at night.
- In the game a hand that leaves the wheel (gear, wave, watch, push, getting out) gives way to the hand with fingers over the first
  third of the move, in a fine dot pattern, and takes over again as that one comes back.
- Chad and Luna only, with bare hands, on every look (Retro Low too since 2026-12-29: the Retro style keeps the picture as a
  picture, `retroKeepMap`, in seven steps of light) and on every rim. Gloves keep the hands they had. On the Rovente's rim Chad's
  hand covers 72 % of the rim's band and Luna's 52 % (`tests/picture-hands.mjs`, "every other rim", asks 80 and fails).

## drivers.json

`default` holds every setting; a driver's entry holds what differs.

| setting | what it does |
| --- | --- |
| `panel` | the driver's corner in the sheet (panels are 557 x 280) |
| `cut` | whose cut-out to read, where the name differs: the panel named Chadaline is the game's `driver-f` |
| `kn`, `wr` (`L`, `R`) | the knuckle on the rim and the wrist's middle, in panel px; left out, they are found. The found wrist is good (4 and 14 px from Chad's set by eye); the found knuckle is not (32 and 62 px off on Chad): look at `<id>-points.jpg` and type it in |
| `slide` | px each hand is moved to lie on our rim (ours is larger and lower than the picture's) |
| `mix`, `gain`, `side` | how much of the picture's own light goes back in; the colour's gain; one hand's own gain (Chad's right, 0.9: the game's sun finds it first) |
| `tex`, `jpeg` | texture px per cut-out px (the cut-outs are 4 x the panel), and the JPEG's quality |
| `edge`, `grid` | px between the mesh's points along the outline and inside: the triangle count |
| `under`, `sink`, `narrow` | px of skin kept under the cloth, how far it sinks there (m), how much it narrows |
| `cuffMore`, `fit.grow`, `fit.watchUp` | the cuff longer (m), the sleeve and cuff wider (m), the watch's place up the forearm (m) |
| `Dk`, `Dw`, `cap`, `blend`, `hand` | depths of the knuckles and the wrist (m), the height's cap, the wrist's blend between the two bones (px), the hand's length (px) |

## The other eight

Their panels' corners are in `drivers.json`; none is made yet, and none is in the game. For each: `driver.sh <id>`, look, tune.

**One was tried, untuned: Luna** (`control/hands-picture-2026-12-28/luna-trial-not-in-the-game.jpg`, `luna-trial-points.jpg`).
One run of the four steps put the picture's hands on the rim within a pixel of the picture (outlines apart: median 0.7 and 0.3
panel px), with her lace cuff and sleeve joined on. What it showed is still to do for her:

- **Her rings float.** The game's 3D rings sit where the hand with fingers has its fingers, which is not where the picture's
  fingers are. With the picture's hands on, a driver's 3D rings must be left out on the wheel (the picture has its own) or be
  placed again. Nothing in `arms.ts` does that yet.
- Her left hand came out too dark and too red (game less picture [-19, -28, -29]); the right too light ([+20, +18, +10]).

Before the others, know:

- **Bare arms** (Mateo, Danny, Tyrone, Kate) have no sleeve cut-out. The mesh then runs to the end of the mask, over the game's
  own forearm. How the two skins meet there has not been looked at on anyone: expect to tune `under`, `sink` and `narrow`, or to
  end the mesh at the wrist and match the forearm's tone to the texture.
- **Their watches** (Danny's, the first driver's) are the game's own; their place comes from `fit.watchUp`.
- **Very dark skin** (Tyrone): the game's night help for dark skin reads the material's flat colour, which is white on a picture
  hand. Look at him at night before anything else.
- `driver-m` is not in the picture: make him from the nearest panel and say which.
- The panel named Chadaline is the game's `driver-f` (`cut` in `drivers.json` says so).

## Only Chad and Luna are in the game (owner, 2026-12-28, ~4 PM PT)

"Put everyone except [Chad and Luna] back to the block style." The game has only `picture/chad*` and `picture/luna*`; the
other drivers' entries in `drivers.json` are kept so a hand can be made again, and `make.py` writes `index.ts` from what is in
`picture/`. Their arms are built by `src/onfoot/blocky/picture-arms.ts`; everybody else's by `arms.ts`, untouched.

- `open.py <chad|luna> <work>`: the open push hand, cut from the owner's picture of that driver's own
  (`owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png` for Chad, `06-luna-hands/04-open-push.png` for Luna; `CFG`
  has each one's picture, wrist, fingertip and palm): laid straight, the wrist drawn on under the watch's line, toned to that
  driver's wheel hands (Luna: the picture's dark-red nails repainted in her figure's pale polish, `polish`, and two rings
  painted in; its pink and blue light evened out, `even`), meshed as a rounded closed hand. Writes `picture/<id>-open.ts` and `.jpg`, and `<work>/<id>-open-look.jpg` to look at.
- `frames.mjs <game> <out> <id> <frames> [car] [body]`: phone frames from the seat (390 x 844), e.g.
  `day-rest,day-l35,day-r35,day-push,sunset-rest,night-rest`. Cars and rims: `rossini-scarlatta` (the Rovente's),
  `rossini-corsa oc_vespera` (thin), `rossini-gt oc_halo` (the Halo's grips). It runs the game on until the sky has settled.
- `others-unchanged.mjs <other tree's top-speed-ultra>`: every driver's block arms from this tree and that one, hashed:
  geometry, materials, patched shaders, each pose. `git archive claude/pursuit-one top-speed-ultra/src | tar -x -C <dir>` makes the other tree.

## Older scripts here

`build.py`, `texture.py`, `align.py`, `align2.py`, `cam.mjs`, `dump.mjs`, `dump2.mjs`, `cut.py`, `skin.py`, `nine.py`, `old.py`,
`close.py`, `zoom.py` and `data/` are the first proof of Chad (outside the game) and the cut-outs' own tools. `make.py` took over
`build.py` and `texture.py`; `rig.mjs` took over `cam.mjs` and `dump*.mjs`. `data/A2.npy` is still read.
