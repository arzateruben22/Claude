# Brief: the eight characters as blocky toy figures (2026-12-06)

The owner asked for the characters "roblox style instead so its easier for you to actually make and have them hd",
then sent ChatGPT sheets for all eight and six face decals: transcribed, with every colour code, in
`owner-refs/briefs/blocky-cast-sheets-2026-12-06.md` (the images reached the chat only; the transcription is the
source until the image files are saved). Our own style: no Roblox or LEGO names, marks or likenesses.

Build (Opus; one agent):
1. **A blocky figure builder** (a new module beside `src/onfoot/people/`): each of the eight (`src/onfoot/cast.ts` ids:
   mateo-reyes, danny-tran, marcus-bell, leila-farahani, jas-cruz, kate-morgan, chad, chadaline) as rounded blocks
   (a square head as wide as the shoulders, a torso, shoulder blocks, upper and lower arms and legs with a seam at the
   knee, block hands with a thumb, shoes with soles), their hair, clothes and accessories as simple shapes, the colours
   exactly as transcribed; matte, softly bevelled. Chadaline curvy, Marcus tall and broad, Jas petite, as the sheets.
2. **Faces as decals** drawn in code (canvas or SVG to a texture) to the transcribed faces: brows, eyes with lids,
   irises and highlights, lashes, noses, smiles, freckles, stubble, Marcus's beard and scar, Chadaline's red lips;
   Mateo and Danny on the shared simple face (Danny's glasses a 3D frame). Crisp at a phone's distance (a texture
   sized for it, mipmapped).
3. **Into the game where the cast appears on foot**: your character at Lot 57 and Vega & Vinnie's, the crowd (every NPC
   is one of the eight, `CROWD_CAST`), with the animations those places use today (walk, idle, sit, talk, the walk out
   to the car) driven on the blocky figures; the character picker's portraits and the garage's character card rendered
   from the new figures. The realistic builder stays in the code (not deleted) until the owner has seen the result.
4. **The driving view's hands become blocky too** (owner, 2026-12-06: "yes make the hands blocky"), the next step
   after the eight are on foot: block hands with a thumb gripping the rim (no fingers through the rim, the wheel's
   castings or the door: the hand checks in `regression.mjs` widened by the cars pass, `scarlatta` group), each
   character's own forearm, sleeve or cuff, watch and rings from the sheets; seat pairs on Retro Low and Ultra, the
   wheel straight and turned both ways, for the GT, the OC Hypercar and the Rovente; the cockpit's cost.
Proof: each character in four views beside its sheet's (front, three-quarter, side, back); your character and the crowd
at Vega & Vinnie's and Lot 57 on a phone (390 x 844, DPR 2) by day and night, Retro and HD; the frame costs against the
venues' budgets (`tests/sportsbar-s4.mjs --only=budgets --presets=low,hd`, `tests/sportsbar.mjs`), and the cast's suite
groups (`cast`, `cast-venues`, `cast-pack`, `cast-pack-venues`, `cast-seat`) updated where they test the realistic
builder's details (say exactly which checks changed and why), the others passing. Notes in `control/blocky-cast/`.
Stop after the eight are in the game on foot with their proof; report what is left (e.g. LODs, more poses).
