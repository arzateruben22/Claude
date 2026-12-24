#!/usr/bin/env bash
# Turns the frames of basalt.py into the files the page uses.
#   python basalt.py tall 0 1 640 10 2 ; python basalt.py wide 0 1 1280 10 2 ; python basalt.py still 0 1 1600 24 4
#   bash film.sh <folder with tall/ wide/ counter.png> <img folder>
set -euo pipefail
from="$1"; to="$2"
for kind in tall wide; do
  ffmpeg -y -loglevel error -framerate 30 -i "$from/$kind/%03d.png" -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 23 -preset veryslow -g 3 -bf 0 -movflags +faststart -an "$to/walk-$kind.mp4"
  ffmpeg -y -loglevel error -i "$from/$kind/000.png" -c:v libwebp -quality 82 "$to/street-$kind.webp"
  ffmpeg -y -loglevel error -i "$from/$kind/083.png" -c:v libwebp -quality 80 "$to/chair-$kind.webp"
done
ffmpeg -y -loglevel error -i "$from/counter.png" -vf format=gray -c:v libwebp -quality 78 "$to/counter.webp"
ffmpeg -y -loglevel error -i "$from/counter.png" -vf format=gray,scale=800:-2 -c:v libwebp -quality 76 "$to/counter-800.webp"
ffmpeg -y -loglevel error -i "$from/wide/083.png" -vf "crop=iw*.38:ih*.55:0:ih*.42,scale=1000:-2,gblur=sigma=2" -c:v libwebp -quality 62 "$to/floor.webp"
