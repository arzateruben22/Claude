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
