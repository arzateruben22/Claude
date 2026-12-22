# The cars look HD on the main menu, also while moving between them (2026-12-21)

## The owner's words

- 2026-12-21 ~4:41 PM PT: "And make sure they look HD on the main menu as well too when navigating between cars"
- Same day: "make the new cars that are unlocked through chests etc. are fully rendered for maximum graphics as well too"
- Earlier (2026-12-21, v88 on his iPhone): "Figure out why the cars wont display there" (fixed in v92: iPhone canvas
  memory).

## What happens today (read in the code, v93)

- The centred car in the garage is live 3D on the showroom stage. Its neighbours, and every card while a swipe is
  moving, are **still pictures of 480 x 270 pixels** (`Game.ts` `renderStills`), drawn at no more than twice the CSS size
  (`App.tsx` `ShowroomStill`, `Math.min(2, devicePixelRatio)`).
- On an iPhone (three pixels per point) a garage card about 390 points wide needs about 1,170 pixels, so a moving card
  shows a picture stretched about 2.4 times: soft while you swipe, then a jump to sharp when the live car takes over.
- The model on the stage follows the driving graphics setting (`revealQuality()`), so a phone on Retro Low can show the
  simpler model in the garage too.
- The stills are kept as canvases, and iPhone Safari has a small total canvas memory: that is what blanked them before
  v92.

## What to build

1. **Sharp stills.** Render each still at the size the largest card shows it in real pixels (cap 1,280 x 720), read it
   out, encode it once (WebP or JPEG, quality about 0.9) and keep the encoded picture, not the canvas. Cards show it as an
   image decoded before it is swapped in. Canvas memory goes down, not up.
2. **Sharp from the first swipe.** Ship one picture of each car in its default paint (1,200 x 675, about 50 KB each) with
   the game, made by the game's own stage, so no card is ever empty, soft or waiting. A repainted car replaces its picture
   as soon as its own is ready.
3. **The neighbours are ready before you swipe:** the next car on each side is always made first.
4. **No jump** when the live car takes over from the still: same angle, same light, same colour, a short cross-fade.
5. **The menu always shows the full model.** In the garage and on the home page the centred car uses the detailed model
   whatever the driving setting, with the menu's own memory check: a phone that can't hold it keeps the simpler model
   and the sharp still.
6. The fitted body (the OC Vespera, later the OC Halo and the OC Monarch) shows in every one of these pictures.

## Proof

- On an iPhone-sized page (393 x 852, three pixels per point): a swipe through all the cars filmed frame by frame: every
  frame's moving card has at least 90% of the sharpness of the settled live car (measure edge energy on the car, not by
  eye alone), no blank card, no size or colour jump over 3% at the hand-over.
- The v92 checks for cars that don't show still pass; canvas memory during a full swipe is lower than today's (say both
  numbers); `tests/phone-budget.mjs` unchanged or better.
- Pictures in `control/ui/menu-cars-hd-2026-12-21/`: the home strip and the garage mid-swipe, before and after.

## When

Right after the menus branch merges (same files), before the whole-game menu build in look B, which reuses it.
