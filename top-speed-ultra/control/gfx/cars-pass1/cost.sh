#!/bin/sh
# The car part's own cost (src/preview/test-car.ts: draw calls and triangles with the part shown minus hidden, shadow
# passes included) at the chase camera (the car outside) or, with VIEW=seat, from the seat (the cockpit), phone and high
# quality, for each car named, from a source tree.
#   [VIEW=seat] sh control/gfx/cars-pass1/cost.sh <src/preview dir> <outDir> car [car ...]
# One line per car and quality: car quality calls tris (spec.ts BUDGET.car: 60 calls, 300,000 triangles; cockpit 90,
# 350,000).
P=$1; O=$2; shift 2
V=${VIEW:-chase}
mkdir -p "$O"
for car in "$@"; do for q in phone high; do
  node tools/preview-shoot.mjs "$P/test-car.ts" "$O/cost-$V-$car-$q.png" --size=390x422 --query="view=$V&car=$car&q=$q&time=day&world=0&probe=0" > "$O/cost-$V-$car-$q.log" 2>&1
  node -e '
    const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").pop());
    const l = (r.logs || []).map((x) => (x.match(/\[car\] (.*)$/) || [])[1]).find(Boolean);
    const c = l ? JSON.parse(l) : {};
    console.log([process.argv[2], process.argv[3], c.calls, c.tris, r.ok ? "" : "NOT OK " + JSON.stringify(r.logs)].join(" "));
  ' "$O/cost-$V-$car-$q.log" "$car" "$q"
done; done
