# How the pictures of Skylark are made

The cars, the foam, the vacuum, the palms, the street and the whole lot are 3D models of our own, lit by one sun and seen from straight above. The concrete, the asphalt and the painted lines are drawn by `ground.py`. Nothing here is a photo and no car is a real make. You need Python with `bpy` (Blender as a module), `numpy` and `Pillow`.

`bash all.sh` makes everything again. One at a time:

1. A car in the line: `python lanes.py sedan-white full/sedan-white.png 84 40` (name, file, pixels to the metre, light samples). The names and paints are at the top of `lanes.py`.
2. The yellow car in one of the four washes: `python wash.py sedan 3 up full/sedan-3-up.png 92 40` (body `sedan`, `suv` or `van`, number of the wash, `up` for the bays and `side` for the rows, file, pixels to the metre, light samples). Number 5 is the car with a bow.
3. The windshield the number is written on: `python shield.py full/glass.png 2240 88`. It is a model of its own, with glass, wipers, seats and a wheel; a fifth argument like `.3,.6,.2,.5` renders only that part of it. Where the glass is on the picture stands at the top of `../glass.js`. What stands on the roof: `python things.py ac ...`, `turbine`, `pipe`, `disc`, `palm`. The rain: `python wet.py full/wet.png 1380 60`.
4. The whole lot: `python lot.py full/lot.png 24 34`, then `python lotcars.py full street ../img` puts the cars on it. The lettering on the lot needs `shrikhand.ttf` and `figtree.ttf` next to the script (both SIL Open Font License; the pages carry them as `../fonts/*.woff2`).
5. The files the pages load: `python towebp.py full ../img`, or only one of them: `python towebp.py full ../img glass`.

`full/`, `street/`, `tiles/` and the two `.ttf` files are left out of the repo: they can be made again.
