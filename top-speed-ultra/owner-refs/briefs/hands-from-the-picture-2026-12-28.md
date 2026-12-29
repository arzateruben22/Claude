# Hands taken from the owner's picture (2026-12-28, ~10:50 AM PT)

The owner on the second grip look: "Bro wtf are you saying, these look like absolute dog shit". The target stays
`images/hands-target-2026-12-28/all-hands-target.png` ("Hands should look like this"). Two rounds of shaping hands by numbers
(59077ffa5, 06f4e358e) are rejected. No third round of that.

**New way: the picture itself becomes the hand.** The picture was drawn over our own hands sheet, so its camera and wheel are
nearly ours (check by lining up the rim, the hub and the dials before relying on it).
1. Cut each hand and forearm out of the owner's picture (clean mask, no wheel, no dash).
2. Build a mesh in the driver's view with exactly that outline; depth from the wheel's real rim and a rounded hand (fingers over
   the rim, thumb inside it), closed at the sides so it holds up when the head or wheel moves.
3. Lay the picture's own skin on it as the texture. Take out only the strong light and shadow, so night, tunnels and sunset
   still light it. Fine pores may be added where the picture is too small (a panel is only 557 pixels wide).
4. It hangs on the wheel where today's grip does. Stretched edges get filled from skin beside them.

Rules: Chad keeps his diamond watch; no real watch designs. No look goes to the owner unless it is beside the picture, same
crop and size, and holds up at phone size AND close up. Proof on Chad first, day and night, wheel straight and turned 60
degrees. Then the owner's yes. Then nine drivers, every rim, tests, draw calls and frame time no worse than today.

## Notes for whoever builds it (main chat, 11:36 AM PT)

- **"Chadaline" in the picture is not Chadaline.** She is retired in the game (`cast.ts` `PACK_RETIRED`, owner, Dec 7). Her panel
  is the driver before a character is chosen, female (`driver-f`: white sleeve, gold watch): her cut-out goes on `driver-f`.
  The male one, `driver-m`, is not in the picture at all: make his from the closest panel (say which) and name it in the report.
  Check every other panel's name against the cast ids in `cut/` the same way before building.
- Helper 4's last push, `01fa0db8b` on `claude/hands-skin-2026-12-28`: three watches of our own in 3D (Chad's diamond, Danny's
  white dial on a grey-blue strap, a gold mesh one; `control/hands-skin-2026-12-28/watches.jpg`), fewer triangles than before.
  Fetch it and take those; NOT the shaped grip it also carries (06f4e358e).
- Its light settings for the skins: 66 % of the broad light out, 12 % of the middle-sized (Tyrone 32 %), then 1.38 times brighter
  in linear; Chad set to his face's tone times 0.84. Pores and hairs are baked in: no skinDetail shader on top. Hands against
  faces were never compared: do it for all nine, by day and by night (Tyrone's are likely lighter than his face).

## The push hand too (owner, 2026-12-28, ~12:25 PM PT)

The owner cropped the open push hand out of the abilities picture (`owner-refs/images/hands-rejected-2026-12-28/push-hand-owner-crop.png`,
taken on Retro: flat skin, outlined, a plain white tube sleeve, a toy gold watch) and wrote: "Hands still need to be fixed".
So the picture-hands job is not done until the hand that leaves the wheel (the push, `cast-hands.ts` / `wheel-hands.ts` / `arms.ts`
on `claude/v117-helper-5` c66c69545, joined into pursuit-one today) has the same real skin, nails, knuckles, sleeve, cuff and watch
as the hands on the wheel, for every driver, on every graphics mode the real hands are in. An open palm seen from the back is not in
the picture: build it from the same skin and proportions, and show it beside the picture hands in the proof sheets.

## Arms and thumbs (owner, 2026-12-28, ~12:32 PM PT)

On the abilities clips from Chad's seat (`control/gfx/abilities-2026-12-28/*.mp4` on `claude/v117-helper-5`, today's old cockpit arms):
"Okay arms look way too skinny and long and thumbs still look weird wtf". So, for every driver: the forearms and sleeves as thick
as in the owner's picture (measure sleeve width against hand width there and match it), arms that do not read long (the elbow
low and near, as the picture's framing), and thumbs that wrap the rim like the picture's, on the wheel AND on the open push hand.
Show a seat-view frame beside the picture at phone size in the proofs, straight and during the push.

## Built: Chad's picture hands are in the game's code (2026-12-28, ~1:45 PM PT, `claude/hands-fable-local`)

Proof: `control/hands-picture-2026-12-28/` (`chad-proof.jpg`: the picture, the game straight, 35 left, 35 right, night, sunset, one
crop; `chad-phone.jpg` at 393 x 852; `chad-phone-beside.jpg`; `chad-off-the-wheel.jpg`; `chad-turned-and-night.jpg`;
`chad-before-and-now.jpg`; `chad-close-left.jpg`, `chad-close-right.jpg`). Results and what was not run: PROGRESS, the same time.

- **In the game.** `src/onfoot/blocky/picture-hands.ts` and `src/onfoot/blocky/picture/` (mesh, texture, placement, made by the tool).
  `arms.ts` uses them when the cockpit asks (`picture: true`, `PlayerCar.ts`): High and Ultra, the shared rim, bare hands, a driver who
  has them (today: Chad). Retro Low, the Rovente's rim, the thin rim, the OC Halo and gloved hands keep the hands they had, to the
  last point (tested).
- **What is the picture and what is ours.** The hand and the wrist's skin are the picture's. The sleeve, the cuff and the diamond
  watch are the game's own 3D ones (helper 4's cloth, cuff and watch), moved and widened to where the picture has them. The seam is
  the cuff's edge.
- **Turning.** The hand rides the rim; the wrist and forearm follow to the elbow. Looked at 12, 20 and 35 degrees, both ways.
- **Off the wheel** (gear, wave, watch, the push, getting out): the picture's hand gives way to the hand with fingers over the first
  third of the move, in a fine dot pattern, and takes over again on the way back. For about a tenth of a second the two are seen
  through each other in different places. The hand that is off the wheel is still the old one: long fingers, flat skin. The owner's
  "Hands still need to be fixed" and "arms too skinny and long, thumbs weird" for the push hand are NOT answered by this.
- **Night.** The picture's light is mostly out of the texture, so the hands go dark with the cabin. The back of a hand lying as in the
  picture faces the driver, away from the display, and took almost none of the display's light: dark red-brown beside a white cuff.
  That light now comes round further on these hands (`cabin-light.ts`, `fillWrap`).
- **Cost on High and Ultra, Chad, on the wheel:** 13,253 triangles in 2 draw calls (before: 22,919 in 2), one texture of 868 x 525
  (47 KB in the build, about 2.4 MB on the GPU with its smaller copies), 99 KB of mesh in its own part of the build, loaded when his
  arms are built. With a hand off the wheel: 16,233 triangles in 3 draw calls. Retro Low: 22,919 in 2, as before.

### The tool: one command a driver

`tools/hands-picture/driver.sh <driver id> [work dir]`, then look, tune `tools/hands-picture/drivers.json`, run again; then
`npm run build` and `node tests/picture-hands.mjs`. The steps, every setting and what to know before the other eight are in
`tools/hands-picture/README.md`. Only Chad is made and in the game. Luna was run through it once, untuned, to try the tool
(`control/hands-picture-2026-12-28/luna-trial-not-in-the-game.jpg`): her hands land within a pixel of the picture with her lace
cuff joined on, but her 3D rings float where the old fingers were and her left hand is too dark. So "one command each" holds for
the mesh, texture and placement; each driver still needs a look and a few settings, and rings need a rule in `arms.ts`.
Not tried: a bare arm (no sleeve to end under), Tyrone at night, `driver-f` from the panel named Chadaline, `driver-m` (not in
the picture). The automatic wrist point is good; the automatic knuckle point is not (32 and 62 px off on Chad): set it by eye from
`<work>/<id>-points.jpg`.


## The open push hand: the owner's target (2026-12-28, ~2:20 PM PT)

`owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png` (made for the owner by ChatGPT from the hands picture): the left hand
off the wheel, raised at the left of the windscreen, palm forward, fingers together and up, seen from the back; thick suit forearm
with a white cuff; the right hand stays on the rim. This is the look for the push hand: skin, proportions, sleeve thickness and
how short the arm reads. Our own watch, not the one drawn.

## Luna's target (owner, via ChatGPT, 2026-12-28 ~4:45 PM PT)

`owner-refs/images/chatgpt-launch-2026-12-28/06-luna-hands/` holds four pictures of a woman's hands from the driver's seat:
`01-straight.png`, `02-turn-left.png`, `03-turn-right.png`, `04-open-push.png`. They are LUNA's target: slim hands, long dark-red
almond nails, a thin gold bangle on the left wrist, bare slim forearms, thumbs wrapped over the rim, and for the push one open
palm raised flat toward the windshield with the fingers together and up. Chad keeps the owner's earlier picture.

## Chad at the wheel: more targets (owner, via ChatGPT, 2026-12-28 ~5:00 PM PT)

`owner-refs/images/chatgpt-launch-2026-12-28/12-chad-hands/` (`01-Straight.png`, `02-Turn-Left.png`, `03-Turn-Right.png`,
`04-Open-Push.png`): Chad from the seat: broad strong hands, black suit sleeves, a white cuff, thumbs over the rim, forearms
filling the lower corners of the frame, and the open push with a flat raised palm. Use them for the poses, the arm thickness
and the push; the owner's earlier picture stays the source for the hands themselves. The watch here is plain silver; the
owner has not chosen between it and the diamond watch: keep the diamond watch until they do.

## Built: Chad and Luna only, and the open push hand (2026-12-28 evening, `claude/hands-fable-local`)

The owner, ~4:00 PM PT: "put everyone except [Chad and Luna] back to the block style and make sure Chad and Lunas hands look good now".

- **Who.** Only Chad and Luna have hands out of the picture, on High. Their arms are built by `src/onfoot/blocky/picture-arms.ts`
  (`usesPicture`, `buildPictureArms`); `PlayerCar.ts` chooses. Everybody else, and Chad and Luna on Low or in gloves, goes
  through `arms.ts`, which is `claude/pursuit-one`'s own file again, as are `spec.ts` and `tests/wheel-hands.mjs`. The other
  eight drivers' picture meshes are out of `src/`; their tool data stays in `tools/hands-picture/drivers.json`.
  `tools/hands-picture/others-unchanged.mjs <other tree>` holds every driver's block arms against another checkout.
- **The push.** The open hand is cut out of the owner's own picture of it (`chatgpt-launch-2026-12-28/04-open-push.png`) by
  `tools/hands-picture/open.py`, the same way the wheel hands are: a closed mesh with the picture's skin
  (`picture/<id>-open.ts` and `.jpg`). In a push the closed left hand gives its screen dots straight to it; no hand with
  fingers is drawn. It is nearer the eye than the block style's push hand, so it and the sleeve are as large as in the picture.
  Luna's is the same hand with her tone, her figure's pale nails and two rings painted in.
- **Light.** `duskFill` (picture-hands.ts): the cabin's bounce on skin the sun does not reach or that is turned from it. Until
  then both hands were near black driving into the low sun.
- **Chad's sleeves and watch.** `fit.grow` 0.011 to 0.032 (a jacket's cuff, wide as the hand, as the 12-chad-hands pictures
  have it). The diamond watch (our own design) has larger bezel stones at their full fire, a paved dial, every seen link set,
  and a slow glint of its own besides the one that follows the wheel.
- **Not done, the owner's to decide.** Luna's own target (`06-luna-hands`, ~4:45 PM PT) has bare forearms, long dark-red
  almond nails and a gold bangle; her figure wears lace sleeves, pale nails and rings, and this build keeps the figure's.
  The plain silver watch of `12-chad-hands` against the diamond watch: the diamond watch is kept.

## Repair round after the review (2026-12-28, ~10:30 PM PT, `claude/hands-fable-local`)

A review of the build above found twelve things, worst first. What this round did with each:

1. **Retro Low had none of it** (the look most players are on): now it has. `usesPicture` no longer asks for High; the
   picture mesh and the open hand are on the arms' own bones on every look, and the Retro style keeps the picture as a
   picture (`retroKeepMap`; in seven steps of light, with the style's outline).
2. **Luna's push hand was Chad's, re-toned:** hers is now cut from her own picture (`06-luna-hands/04-open-push.png`): a
   slim hand, 92 mm across. The picture's long dark-red nails are repainted in her figure's pale polish and two rings are
   painted in (the nails' length and shape are the picture's).
3. **The Rovente's push hand stood over the speed readout:** it goes left of it and higher (`PUSH_NEAR`). Its sleeve is still
   a dark block in the lower left corner.
4. **The push hand darker and more orange than the wheel hand, glowing at night:** the open hand's bounce light is greyer and
   it takes less of the night's fill. Measured in the frames (sRGB): by day Chad's open hand 180/120/88 against his wheel
   hand 193/138/105 (157/99/70 before), Luna's 200/138/100 against 201/133/94; at night 125/67/45 against 130/69/49.
5. **Focus (the look at the watch) showed the old fingered hand:** the picture's closed hand stays, lifted off the rim toward
   the eyes with the watch up (10 cm; 3 cm in the Rovente and the OC Hypercar, where the wheel is near). It is the hand as it
   holds the rim, held in the air: it does not open or turn.
6. **Chad's watch buried:** the cuff sits 11 mm further up the left arm, the watch 1.5 mm higher off the wrist, the open
   hand's wrist lower under it; the dial is a deep blue-black with bright hour bars and hands (the paved dial was one white
   speckled dot at a phone's size). The bezel and the bracelet keep the diamonds.
7. **Sunset:** the bounce is stronger (0.42 to 0.5) and greyer, and Luna's lace takes it too. The wheel hand at sunset is still 129/71/50 against 193/138/105 by day: dark and orange.
9. **Two ghost hands as the push starts:** the open hand takes the closed hand's dots over the first 7 % of the move
   (`PUSH_TURN`; it was 35 %). Not looked at frame by frame.
11. **Cost:** Chad's arms are 25,060 triangles built (22,926 in the block style; 25,736 before this round).

Not done: 8 (at full lock the forearms are long, corner to corner), 10 (the Rovente's rim: Chad covers 72 % of the band and
Luna 52 %; `tests/picture-hands.mjs` asks 80 and that test still fails; no limit was changed), 12 (a pale wedge in the Halo's
push frame). Chad's black sleeves have no shape at sunset. The wave and the hand on the knee are still the hand with fingers.

The owner's to decide, unchanged: Luna's own target has bare forearms, dark-red nails and a gold bangle; the plain silver
watch of `12-chad-hands` against the diamond watch.

Sheets: `control/hands-picture-2026-12-28/chad-and-luna/` (`chad.jpg`, `luna.jpg`, and `retro-low.jpg`, `focus-and-rovente.jpg`).

