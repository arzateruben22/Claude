# Chad closer to the owner's picture (2026-12-28, ~10:02 AM PT)

Owner: "Also make Chad resemble this character more". Target: `owner-refs/images/chad-target-2026-12-28/chad-four-views-target.png`.
Today: `owner-refs/images/chatgpt-refs-2026-12-28/CHAD-reference-4-views.png`. Same four views: `tools/chad-sheet.mjs`.

He stays the same person: black swept hair with the loose curl, black sunglasses, stud earrings, black double-breasted suit, open white shirt,
white pocket square, six silver buttons, watch on his left wrist. What changes is that he stops being a block figure and is built like Luna is.

**Head and neck** (today: a wide box with a flat chin, wider at the jaw than at the eyes, no neck to speak of)
- a man's real head: temples, cheekbones, a strong jaw that narrows to a defined chin, soft planes, rounded underside; a little smaller against the body
- a real nose with bridge, tip and nostrils; full lips with a closed, slightly amused mouth; soft day-old stubble; brows just over the glasses' top edge
- smaller natural ears with a small stud each; a visible, strong neck that runs into the shoulders; hair as today, a little fuller, temples covered, soft fade behind
**Body and suit** (today: arms like separate tubes stuck on, a flat boxy trunk, straight glossy trouser legs)
- sloping shoulders that run into the sleeves with no step or seam, big upper arms, tapering forearms, a chest and back with shape, a clearly narrow waist, the jacket opening again over the hips
- matte charcoal-black wool, peak lapels in a slightly shinier cloth that lie flat, sharp collar, soft folds at the elbows; trousers with thighs, knees and calves, no shine
- shirt cuffs, the watch, fuller relaxed hands (his figure hands; the hands at the wheel are another job, `hands-real-grip-2026-12-28.md`)

Rules: same skeleton, seats, animations and Person interface; one skinned mesh and draw call a level of detail; no more triangles or memory than Luna's; every level of detail and
Retro Low too; his outfits in the wardrobe still fit; everybody else unchanged. Our own marks only, no real brand on the glasses or the watch. No test limit loosened.
**First look (the four views beside the target) to the owner before the venues, the car, the portrait and the full tests.**

## Round 2: his skeleton (owner, 2026-12-28, ~12:50 PM PT)

Shown the rebuilt Chad (e1b20558a, `claude/chad-body-local`) and asked whether to change his skeleton so the arms and hands match:
"Yes fix his skeleton so the arms match". This lifts "same skeleton" for Chad only.
- Arms as in the target: hanging close to the body, not wide; wrists lower (the fingertips reach mid-thigh as in the picture);
  shoulders as wide as the picture's against the head; fuller, less spread hands; bigger chest and upper arms; knees not pushed forward.
- Everything that hangs on his skeleton must still be right, and is the proof: sitting in every car and holding the wheel (the cockpit
  hands are another job: do not touch `real-hands.ts`, `wheel-*`, `cast-hands.ts`, `arms.ts`), getting in and out, walking, the cup
  and glass grip, sitting at the venues, his 10 outfits, the wardrobe on him, his fans' scenes. Everybody else byte-for-byte unchanged.
- Still: one mesh and draw call a level, no more triangles than Luna, no test or limit edited.

## Round 3 (owner, 2026-12-28, ~4:33 PM PT)

"Take off the diamond ear rings from Chad and make his hair more sleek and less poofy". These two points replace the four-view
picture: no earrings at all (both ears, every level, every outfit, his card); the hair keeps its swept-back shape, side parting
and fade but sits lower and tighter to the head, combed back and glossy, with less height on top and less bulk at the sides and
back. Everything else from rounds 1 and 2 stays.

## Round 3 target pictures (owner, via ChatGPT, 2026-12-28 ~5:00 PM PT)

`owner-refs/images/chatgpt-launch-2026-12-28/11-chad-hair/Chad-Card.png` and `Chad-Eight-Views.png` are the target for the hair:
black, glossy, combed straight back from a clean side parting, low and tight to the skull with visible fine comb lines, a
short skin fade at the sides and nape with a sharp line where it meets the top, no height, no loose lock on the forehead, no
earrings. Match the hair and the fade; his face, sunglasses and suit stay as they are in the game.
