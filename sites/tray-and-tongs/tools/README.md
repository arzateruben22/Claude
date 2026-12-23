# How the pictures of La Vitrina are made

Every piece of bread, the pans, the tray, the tongs, the box, the cake and the bag are 3D models of our own. Nothing here is a photo. Run everything from this folder, with Python and `bpy` (Blender as a module), `numpy`, `Pillow` and `opencv-python`.

1. One piece of bread: `python pan.py concha-vainilla 0 full/concha-vainilla-0.png 680 48` (name, which of the four, file, pixels, light samples). The names are in `sprites.py`, and each needs numbers 0 to 3.
2. The sheets of four the page loads: `python sprites.py 340 80`, into `../img/pan/`. The crumbs of an empty pan: `python crumbs.py`.
3. The big things: `python props.py pan props/pan.png 1100 64`, and the same for `disc`, `tongs`, `box`, `cake` and `bag`. The bag needs `sansita-800.ttf` next to the script (Sansita, SIL Open Font License, from the font's own site). Then `python towebp.py` for the files in `../img/`, and `python cursors.py` for the mouse pointer.
4. The piped letters on the cake: `python piping.py <EMS Allure as an SVG font>` writes `../piping.js`.

`full/` and `props/` are left out of the repo: they can be made again.
