#!/bin/bash
# One driver's hands out of the owner's picture, start to finish:   tools/hands-picture/driver.sh <driver id> [work dir]
#   1 the seat's camera and that driver's arm bones out of the built game (rig.mjs; builds the game first if there is no dist/)
#   2 the mesh, its texture and where the sleeve, cuff and watch go (make.py: src/onfoot/blocky/picture/<id>.ts, <id>.jpg, fit.json, index.ts)
#   3 the game's own pictures with them on, without a rebuild (shoot.mjs ... handed), beside the owner's panel (board.py)
# Then LOOK at <work dir>/<id>-board.jpg and <id>-phone.png. What is off is set in drivers.json (README.md says which line does what); run this again.
# When it is right: npm run build, node tests/picture-hands.mjs, and shoot once more without `handed` for the proof.
set -e
id=$1; here=$(cd "$(dirname "$0")" && pwd); root=$(dirname "$(dirname "$here")"); work=${2:-${TMPDIR:-/tmp}/hands-picture}
[ -n "$id" ] || { echo "usage: driver.sh <driver id> [work dir]"; exit 1; }
cd "$root"; mkdir -p "$work"
[ -f dist/top-speed-ultra.html ] || npm run build
[ -f "$work/$id-rig.json" ] || node tools/hands-picture/rig.mjs dist/top-speed-ultra.html "$work" "$id"
python3 tools/hands-picture/make.py "$id" "$work"
node tools/hands-picture/shoot.mjs dist/top-speed-ultra.html "$work" "$id" day-s,day-l35,day-r35,day-turn2,day-knee,phone,sunset-s,night-s handed
python3 tools/hands-picture/board.py "$id" "$work" "$work/$id-board.jpg" day-s="game, straight" day-l35="35 left" day-r35="35 right" night-s=night sunset-s=sunset
echo "look at $work/$id-board.jpg and $work/$id-phone.png"
