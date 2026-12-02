#!/bin/bash
# scripts/render_all.sh <pid-to-wait-for|0> <chapter numbers...>: composite chapter segments in order (skips finished ones).
# 'tiles' as a chapter makes the payoff strip tiles. Run two of these at most (CPU share).
cd "$(dirname "$0")/.."
W=$1; shift
while [ "$W" != 0 ] && kill -0 "$W" 2>/dev/null; do sleep 10; done
S=${OO_SCRATCH:-/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/oo-build}
for n in "$@"; do
  if [ "$n" = tiles ]; then python3 -I scripts/composite.py tiles || exit 1; continue; fi
  f=$S/seg/seg$(printf %02d "$n").mp4
  [ -f "$f" ] && { echo "skip $f"; continue; }
  python3 -I scripts/composite.py seg "$n" || exit 1
done
echo ALL DONE "$@"
