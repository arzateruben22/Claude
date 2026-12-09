#!/bin/sh
# Every garage car's built geometry as numbers, from a source tree (src/preview/test-car-geo.ts: meshes, triangles, a
# hash of every vertex and index), outside (buildCar) and from the seat (&part=cockpit), phone and high quality: one line
# per car, part and quality.
#   sh control/gfx/sunday-cars/geo.sh <top-speed-ultra dir> <outDir>
D=$1; O=$2
mkdir -p "$O"
for part in car cockpit; do
  (cd "$D" && node tools/preview-shoot.mjs src/preview/test-car-geo.ts "$O/geo-$part.png" --size=320x200 --query="part=$part") > "$O/geo-$part.log" 2>&1
  node -e '
    const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").pop());
    for (const l of r.logs || []) { const m = l.match(/\[geo\] (.*)$/); if (!m) continue; const g = JSON.parse(m[1]); console.log([g.car, g.part, g.quality, g.meshes, g.tris, g.hash].join(" ")); }
    if (!r.ok) console.log("NOT OK " + JSON.stringify(r.logs));
  ' "$O/geo-$part.log"
done
