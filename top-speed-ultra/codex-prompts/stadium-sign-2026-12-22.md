# The stadium, the big R sign and The Schefller's outside (2026-12-22, for ChatGPT)

The owner's words, with three pictures: "Needs to resemble this as closely possible", "And also the outside design and stadium", "ASAP!!!"
One goal decides pass or fail: from the same standing point, a phone picture of the game must look like each target picture.

## The three targets (look at them before anything else)

In `top-speed-ultra/owner-refs/images/schefller-2026-12-21/` on `claude/pursuit-one`:

1. `the-schefller-near-corner-view.png`: the building's front and corner.
2. `the-schefller-far-corner-view.png`: the corner and the long side wing.
3. `big-r-sign-v2-and-stadium.png`: the big R with the stadium right behind it. **This one is furthest off today, so do it first.**

`the-schefller-exterior-design.png` there is the first design. Ignore `big-r-sign.png`: the ring was dropped.

## Where to work

- Branch from `claude/schefller-2026-12-21`; it holds the first build. Name yours `codex/stadium-sign-2026-12-22` and merge the newest `claude/pursuit-one` into it first.
- Open one draft pull request into `claude/pursuit-one` early. Don't merge it yourself. Say "ready" in it when it is done.
- Read `top-speed-ultra/CLAUDE.md` ("Rules that always apply") and `owner-refs/briefs/schefller-exterior-2026-12-21.md`. Where the brief and this file differ, this file wins.
- One shared plan feeds both the walk and the drive: `src/onfoot/schefller/plan.ts`, with `shell.ts`, `src/game/anaheim/RSign.ts`, `Ballpark.ts`, `Schefller.ts` and `BallparkLots.ts`. Keep it one plan.
- Other jobs own these now, so leave them alone: the inside, the roof and the Rooftop Key (new files in `src/onfoot/schefller/`), the HUD and menus (`src/ui/`), Pursuit (`src/game/pursuit/`), people and chat boxes. Hooks in shared files stay thin.
- Nothing outside `top-speed-ultra/`.

## What is wrong today

- From the Diamond Boulevard lawn the R is about 320 m away and looks tiny. In the picture it fills about half the height of the phone.
- The stadium is a thin flat strip. In the picture its curved wall fills the whole width behind the R.
- In the drive at night, the neon city's arcs cross the stadium and tangle with it.

## The layout to start from

Worked out from picture 3 but **not built or tested yet**. Same axes as `plan.ts`; check it against the picture, then adjust.

| | Today | Start from |
|---|---|---|
| R sign | x 200, z -250, faces 200°, 30 m | x 74, z -108, faces 188°, 41 m to the tip of the swoosh, plinth 3.6, depth 3.4. About 80 m from the lawn's camera |
| Stadium | centre 233.15, -524.55; radii 102 by 94; roof edge 28.5; towers 52 | centre 182, -356; radii 128 by 118; wall 12; roof edge 50; four light towers to 82; 32 bays, main gate in bay -5 |
| Where the map has the stadium | drawn there | open paving at 233.15, -524.55, so there are never two stadiums |

Prove that Orangewood, its pavements, the drivable stadium lots, traffic, parking and every collider still work with it. What you see is what you hit.

## The R sign

- A giant slanted red R. Its top left runs out into a long sharp point.
- Bevelled red faces that catch light and shade differently, and thick dark navy sides.
- Three silver slashes cut across the stem. Two dark plinths with big bolts.
- One bright red-white neon line round the outer edge and one round the hole. It reads by day and glows at night, with light on the ground.

## The stadium

- A tall curved bowl: cream concrete columns and arches with real depth, green steel trusses and roof edge, red seats showing through.
- A green lattice arch over the main gate, with a giant red cap carrying our white R on each side.
- Red banners between the columns, red flags on the roof, lattice light towers with rows of lamps, potted palms along the foot.
- A backdrop: nobody goes in. Nothing from a real team, league or stadium: no name, logo or lettering but our R.
- At night the lit stadium and the R are the best thing in view. Keep the neon city's arcs and beams off them.

## The building

Close already. Match what still differs in pictures 1 and 2: crisp dark edge lines, black palm trunks, big dark glass with palm reflections and white
frames, dark balcony rails, red, yellow, blue and teal balcony walls, orange panels at the ground floor, white frames round the blocks, the grey stair bay,
double-tube red neon letters on the magenta box, and the brick wall with its pale top, soil and agaves in front. The name is spelled **THE SCHEFLLER**, the owner's spelling.

## Limits

- One continuous drive and walk: no loading screen, fade or pop-in when you walk, drive past or arrive.
- The owner's iPhone recently ran out of graphics memory on Ultra. Repeat shared parts, use no large new textures, and report draw calls, triangles and texture memory before and after, on Retro Low and Ultra.
- Retro Low and Ultra both match the pictures. Ultra is never softer than Retro Low.
- Never loosen or skip a test. If one names the old position or size, change it to the new truth and list it.

## Proof, in the pull request

1. Three sheets, each with the target on the left and the game on the right: 390 x 844, Sunday 12:30, same standing point and direction. Save them in `control/onfoot/schefller-2026-12-21/`. Look at each, fix what differs, shoot again. At least three rounds for picture 3.
2. The same three views at sunset and at night, then driving past on Orangewood both ways and from the freeway, on Retro Low and Ultra.
3. Exact results of: `npx tsc --noEmit`, `npm run build`, `tests/schefller-drive.mjs`, `tests/schefller-budget.mjs`, `tests/anaheim-park.mjs`, `tests/transitions.mjs`, `tests/phone-budget.mjs` with and without `--graphics=ultra`, and `tests/regression.mjs --only=boot,venues`.
4. A short list of what still differs from the pictures. Say it plainly.

Push as soon as the lawn view matches picture 3, before the long tests, and say so in the pull request, so the owner can see it early.
