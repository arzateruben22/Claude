#!/bin/bash
# How the pictures of Layover were made: the shop as a 3D model (scene.py), lit by the sun over Fullerton on December 22
# (sun.py). Needs Python with bpy (Blender 5), OpenEXR, numpy, Pillow, fonttools and brotli, and ffmpeg.
# Everything it makes stays in this folder until the last lines. The whole day takes hours on a computer without a
# graphics card, so run only the lines you need.
set -e; cd "$(dirname "$0")"; P=${PYTHON:-python3}; W=1920; mkdir -p fonts out frames lamps
$P - <<'PY'
from fontTools.ttLib import TTFont
for a, b in (("manufacturing-consent", "oldenglish"), ("libre-franklin", "franklin")):
    f = TTFont(f"../fonts/{a}.woff2"); f.flavor = None; f.save(f"fonts/{b}.ttf")
PY
hours() { $P -c "a,b,s=$1,$2,$3
print(','.join('%.4f' % (a + i * s) for i in range(int((b - a) / s + 1e-6) + 1)))"; }
# 1. the light, one layer at a time: what never moves, what the floor throws back, and the sun on white clay every five minutes
$P passes.py static low,top,lamp,g0,g1,g2,g3 $W 20 4
$P clay.py albedo $W 24 4
$P passes.py bounce 8.0,9.0,10.0,11.0,12.5,14.0,15.0,16.0,16.75 $W 14 4
$P clay.py "$(hours 8 16.7 0.08333333)" $W 16 4
# 2. a frame for every five minutes from 8:00 to 19:00, and the lamp of each chair on black
$P movie.py 0 1; $P movie.py lamps
ffmpeg -y -framerate 30 -i frames/%03d.png -c:v libx264 -preset veryslow -crf 26 -g 4 -keyint_min 4 -pix_fmt yuv420p -movflags +faststart -an ../img/day.mp4
# 3. the wall, the front at dusk, the counter and the card
$P stills.py wall 2880 28 4 9.2; $P stills.py front 2400 40 4   # counter and card were stills.py too; generated photographs took their place
$P stills_to_webp.py out ../img
# 4. from green to cocoa and chrome: the pictures one by one, the film through a color table
$P cocoa.py ../img ../img; $P cocoa.py --cube cocoa.cube
ffmpeg -y -i ../img/day.mp4 -vf "format=rgb24,lut3d=cocoa.cube:interp=tetrahedral,format=yuv420p" -c:v libx264 -preset slow -crf 25 -g 4 -keyint_min 4 -movflags +faststart -an day.mp4 && mv day.mp4 ../img/day.mp4
