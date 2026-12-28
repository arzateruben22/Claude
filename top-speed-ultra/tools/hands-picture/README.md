# Hands taken from the owner's picture (proof, Chad only, 2026-12-28)

`cam.mjs` writes the settled camera, `align2.py` lays the picture's panel over our own hands sheet. `dump.mjs` writes the seat's camera, the arms' bones and the sleeves' mesh
out of a built game. `build.py` (with `texture.py`, `old.py`) cuts the arms out and makes the mesh and its texture. `shoot.mjs` hangs them on
the arms of a running game and takes the pictures; `board.py` and `close.py` put them beside the owner's. Paths are those of the machine it was made on.
Nothing in the game itself uses this yet.

## Picking it up

- `data/` holds what the scripts read and write: `chad.png` (his panel), `A2.npy` (panel px to a 1920 x 1350 frame), `C2.npy` (the car's
  frame to that frame, camera settled), `dump2.json` (bones, sleeves mesh), `old.json`, and the results `mesh.json` and `tex.jpg`.
- Set `P` at the top of each script to a folder holding those files, and the built game's path in `shoot.mjs`.
- Then: `python3 build.py`, `node shoot.mjs NAME`, `python3 board.py NAME`, `python3 close.py NAME`. Add `quick,day` after NAME for a fast look.
- Wait for the camera to settle (6 s) before measuring from it. A frame taken earlier puts the hands about 8 panel px too high.
- `SH` in `build.py` slides each hand onto our rim, `WAT` places the watch, `GAIN` in `texture.py` sets the skin's colour.
