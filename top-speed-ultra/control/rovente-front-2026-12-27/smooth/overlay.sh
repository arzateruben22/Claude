#!/bin/bash
# overlay.sh <tag> [views, e.g. "1 2 3"]: our car with the cameras of the owner's picture (owner-refs/images/rovente-front-smooth-2026-12-27/):
#   <tag>-sheet.jpg   left the owner's picture, right ours
#   <tag>-over.jpg    one laid over the other at 50 %
# Run it from top-speed-ultra/ of the checkout you want to see. About 50 s for all six.
set -e; T=$1; V=${2:-1 2 3 4 5 6}; H=$(cd "$(dirname "$0")" && pwd); R=${TARGETS:-$H/../../../owner-refs/images/rovente-front-smooth-2026-12-27}; O=${OUT:-/tmp/rovente-smooth}; mkdir -p "$O"
shot() { node tools/preview-shoot.mjs src/preview/test-car.ts "$O/$1.png" --size=1100x720 --query="car=rossini-scarlatta&world=0&q=high&$2" >/dev/null 2>&1 || echo "FAIL $1"; }
export -f shot; export O
Q=(x "cam=-1.5,0.95,-4.2&at=-0.35,0.5,-1.7&fov=30&time=day" "cam=0,0.7,-4.6&at=0,0.45,-1.6&fov=30&time=day" "cam=-3.4,0.8,-2.7&at=-0.5,0.45,-1.5&fov=28&time=day" "cam=-1.5,0.95,-4.2&at=-0.35,0.5,-1.7&fov=30&time=day&paint=f2f2f0" "cam=0.4,1.9,-3.6&at=0.1,0.6,-1.2&fov=34&time=day&paint=f2f2f0" "cam=-1.5,0.95,-4.2&at=-0.35,0.5,-1.7&fov=30&time=night&lit=1&head=night")
for i in $V; do echo "$T-$i|${Q[$i]}"; done | xargs -d '\n' -P 3 -I{} bash -c 'x="{}"; shot "${x%%|*}" "${x#*|}"'
S=(); L=(); for i in $V; do S+=("$R/target-$i.jpg" "$O/$T-$i.png"); composite -blend 50 "$R/target-$i.jpg" "$O/$T-$i.png" "$O/$T-$i-over.jpg"; L+=("$O/$T-$i-over.jpg"); done
montage "${S[@]}" -tile 2x -geometry 1100x720+4+4 -background '#111' "$O/$T-sheet.jpg"; montage "${L[@]}" -tile 2x -geometry 1100x720+4+4 -background '#111' "$O/$T-over.jpg"; ls "$O/$T-sheet.jpg" "$O/$T-over.jpg"
