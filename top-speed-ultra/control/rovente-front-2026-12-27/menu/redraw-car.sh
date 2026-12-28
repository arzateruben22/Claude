#!/usr/bin/env bash
# Every shipped picture of one car, drawn again from the car as it is now, in one go: the garage card
# (src/ui/assets/cars/<id>.webp) and the menu street's back view (src/ui/menu/art/<id>.webp, <id>-paint.webp, and its size
# in rides.ts). The other cars' files are not touched. Builds before (to draw from) and after (to ship).
#   bash tools/redraw-car.sh rossini-scarlatta
set -euo pipefail
cd "$(dirname "$0")/.."
id=${1:?which car, e.g. rossini-scarlatta}; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
npm run build > "$t/build.log" 2>&1 || { tail -20 "$t/build.log"; exit 1; }
node tools/car-pictures.mjs --only="$id" & a=$!
# (the Rossini GT is drawn too: menu-street.py scales every car by it)
node tools/menu-street.mjs cars dist/top-speed-ultra.html "$t/png" --only="rossini-gt,$id" > "$t/street.log" 2>&1 & b=$!
wait $a; wait $b || { tail -20 "$t/street.log"; exit 1; }
python3 tools/menu-street.py "$t/png" "$t/art"
for f in "$id.webp" "$id-paint.webp"; do [ -f "$t/art/$f" ] && cp "$t/art/$f" src/ui/menu/art/; done
python3 - "$id" "$t/art/rides.ts" src/ui/menu/art/rides.ts <<'P'
import re, sys
id, new, old = sys.argv[1:]; line = lambda s: re.search(r"^  '" + re.escape(id) + r"': .*$", s, re.M)
o = open(old).read(); n = line(open(new).read())[0]; open(old, 'w').write(o.replace(line(o)[0], n)); print(n.strip())
P
npm run build > "$t/build.log" 2>&1 || { tail -20 "$t/build.log"; exit 1; }
git status --short -- src/ui
