# ChatGPT prompts: the eight characters in a blocky toy-figure style (2026-12-06)

The owner: "for the charcters we have, give me a prompt for chatgpt to make each character roblox style instead so its
easier for you to actually make and have them hd instead, would that be easier ?" (`owner-refs/DECISIONS.md`).

Send ChatGPT the STYLE block first, then one CHARACTER block at a time (one image per message), and ask for the face
decal as a second image for each. Save what comes back in `owner-refs/images/blocky-cast-<date>/` (send it to me in
the chat; I save it).

## STYLE (paste first, once)

> I'm making a phone driving game with its own original characters. Draw each character I describe as a **blocky
> toy-figure character** in the spirit of building-block avatar games, but as **our own original design: no logos, no
> brand names, no Roblox or LEGO marks or likenesses**.
> Proportions: a cube-ish head about as wide as the shoulders, a rectangular torso, separate rectangular upper and lower
> arms and legs, simple block hands (a thumb block and a fingers block, no individual fingers), flat shoes as blocks.
> Surfaces: clean, slightly rounded edges (a 2 to 4 % bevel), smooth matte plastic, soft studio light, no outlines, no
> fabric folds or wrinkles; clothes, hair and accessories as separate simple shapes on the blocks (a cap as a block
> with a brim, hair as a few chunky shapes, a chain as a simple ring of beads, glasses as two thin frames).
> Face: printed on the front of the head as a flat decal: simple eyes with a white highlight, eyebrows, a small nose
> line, a mouth; no 3D facial features.
> Output for each character: **one character sheet** on a plain light-grey background: the character standing in an
> A-pose in four views side by side, front, three-quarter front, side and back, all the same size and height, with a
> thin grid behind them; under the views, colour swatches with **hex codes** for skin, hair, every garment and every
> accessory. Then, as a **second image**, the face decal alone, flat, front-on, on a transparent or plain white
> square. Keep every character the same scale and style so they look like one set.

## CHARACTER blocks (one per message)

1. **Mateo Reyes**, 27, heavyset and broad, medium-tan skin. Black tightly curled hair showing under a **black cap**
   (a small white "OC" mark on the front, grey under the brim), no beard, clean jaw. **Black T-shirt**, a thin
   **silver chain**, **straight dark jeans**, **low black sneakers**. Mechanic and tuner from Santa Ana.
2. **Danny Tran**, 31, slim, light-medium skin. Short black hair with a **side part**, clean-shaven, **thin
   glasses**. **White T-shirt under an open olive overshirt**, **grey chino trousers**, **white sneakers**, a **steel
   watch**. Architect from Westminster.
3. **Marcus Bell**, 38, tall and muscular, deep brown skin. **Bald**, a **short full black beard**, a small scar
   through his right eyebrow. **Sunglasses pushed up on his head**. **Light-grey henley**, **khaki chino shorts**,
   **brown sandals**. Lifeguard captain and surf coach from Huntington Beach.
4. **Leila Farahani**, 29, slim, olive skin. **Long dark-brown flowing waves**. **Gold hoop earrings**. **Fitted
   cream top under a camel blazer**, **tailored black trousers**, **low black heels**. Real-estate agent from Irvine.
5. **Jas Cruz**, 24, petite and athletic, light-tan skin. **High black ponytail** with a black hair tie. **White
   tank top under a black bomber jacket**, **light-wash jeans**, **chunky white sneakers**. Barista and sim racer from
   Anaheim.
6. **Kate Morgan**, 35, tall and athletic, fair sun-tanned skin with freckles. **Sun-bleached blonde low ponytail**.
   **White T-shirt under an open light-blue overshirt**, **olive cargo trousers**, **navy deck shoes**. Ex-pro surfer and
   boat captain from San Clemente.
7. **Chad**, 28, tall and athletic, light skin. **Swept-back wavy brown hair**, **light stubble**. **A sharp navy
   suit**: fitted white shirt open at the collar, suit jacket with a white pocket square, suit trousers, **black oxford
   shoes**, small silver stud earrings. Confident, polished.
8. **Chadaline**, 27, curvy hourglass figure, light-tan skin. **Long dark wavy hair**. **A fitted red dress** with a
   **soft faux-fur shrug** over the shoulders, **black stiletto heels** (as simple blocks), **gold hoop earrings**, a
   **gold watch on her right wrist**, gold rings. Glamorous.

(These follow each character's current look in the game, `src/onfoot/cast.ts`; change anything you want changed in the
block before you send it.)

## Why this is easier, and what changes (for the owner)
- Realistic faces, hands and cloth are the hardest thing to build in code (Chad's collar and hands took several passes
  and still aren't right). Blocky figures are a handful of rounded boxes with flat decals: crisp at any distance, the
  same quality on every character, far fewer triangles (more people at the venues, a steadier frame rate on a phone).
- The face decal is the character's whole face: a clean front-on decal image is the most useful thing to get back.
- The cars and freeways stay semi-realistic: blocky people suit the Retro look best. Decide whether the **first-person
  hands on the wheel** go blocky too (to match) or stay as they are.
