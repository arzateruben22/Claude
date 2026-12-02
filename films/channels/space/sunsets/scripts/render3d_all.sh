#!/bin/bash
# scripts/render3d_all.sh <pid-to-wait-for|0> <chapter numbers...>: 3D-render chapter segments in order (skips finished ones).
cd "$(dirname "$0")/.."
W=$1; shift
while [ "$W" != 0 ] && kill -0 "$W" 2>/dev/null; do sleep 15; done
S=${OO_SCRATCH:-/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/oo-build}
mkdir -p $S/seg3d
for n in "$@"; do
  f=$S/seg3d/seg$(printf %02d "$n").mp4
  [ -f "$f" ] && { echo "skip $f"; continue; }
  python3 -I scripts/film3d.py seg "$n" || exit 1
done
echo ALL DONE "$@"
