#!/bin/bash
# scripts/render_flights.sh <chapter numbers...>: re-render only the flight windows [start-2.5, start+3.5] into
# <scratch>/flights/flightNN.mp4 (spliced into the picture by splice_flights.py). Two of these at most.
cd "$(dirname "$0")/.."
S=${OO_SCRATCH:-/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/oo-build}
mkdir -p $S/flights
for n in "$@"; do
  b=$(python3 -I -c "import sys; sys.path.insert(0,'scripts'); import film; print(film.CHAPTERS[$n]['start'])")
  f=$S/flights/flight$(printf %02d $n).mp4
  [ -f "$f" ] && continue
  python3 -I scripts/composite.py seg 0 --from $(python3 -c "print($b-2.5)") --to $(python3 -c "print($b+3.5)") --out "$f" || exit 1
done
echo ALL DONE "$@"
