#!/bin/bash
# Every picture of the site, four at a time.  bash all.sh <python with bpy>
cd "$(dirname "$0")"; V=${1:-python}; mkdir -p full street tiles
{ for k in sedan suv van; do for w in 1 2 3 4; do echo "wash.py $k $w up full/$k-$w-up.png 92 40 1"; echo "wash.py $k $w side full/$k-$w-side.png 96 40 1"; done; done
  for c in sedan-white suv-black hatch-red pickup-silver sedan-blue van-white hatch-green suv-silver hatch-sky mine-car mine-suv mine-oversize; do echo "lanes.py $c full/$c.png 84 40 1"; done
  echo "wash.py sedan 5 side full/gift.png 130 48 1"; echo "lanes.py mine-car full/mine-large.png 150 44 1"
  for f in 0 1 2 3 4 5 6 7; do echo "things.py turbine full/turbine-$f.png 150 48 1 $f"; done
  echo "things.py ac full/ac.png 100 48 1"; echo "things.py pipe full/pipe.png 120 48 1"; echo "things.py disc full/disc.png 160 48 1"; echo "things.py palm full/palm.png 60 48 1"
  echo "lanes.py hatch-red street/hatch-red-up.png 26 24 1 90"; echo "lanes.py sedan-white street/sedan-white-up.png 26 24 1 90"
  echo "lanes.py suv-silver street/suv-silver-down.png 26 24 1 -90"; echo "lanes.py sedan-blue street/sedan-blue-down.png 26 24 1 -90"; } | xargs -P 4 -I{} sh -c "$V {}"
$V shield.py full/glass.png 2240 88 4
$V wet.py full/wet.png 1380 60 4
$V lot.py full/lot.png 24 34 4
$V ground.py tiles && cp tiles/*.webp ../img/
$V towebp.py full ../img && $V lotcars.py full street ../img
