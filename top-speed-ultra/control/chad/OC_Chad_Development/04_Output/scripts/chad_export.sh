#!/usr/bin/env bash
# OC Chad: from static LOD meshes (game frame) to the game's skinned, meshopt-packed tier files.
#   bash chad_export.sh <work dir> <L0.glb> <L1.glb> <L2.glb> [frame=game] [simplify="1 1 1"] [sg="" | sg=<sunglasses.glb>]
# - <work dir> holds field.npz from `chad_rig.py field` (the shared skeleton and bind field).
# - each mesh is skinned by chad_rig.py (same skeleton, same field, so the tiers deform alike), its textures capped to
#   the tier's size (base colour L0 4096, L1 2048, L2 1024; other images half that), then packed by gltfpack (meshopt, quantised; -kn -ke keep the bones'
#   names and the rig's extras). `simplify` is gltfpack's triangle ratio per tier (1 = as given).
# - the packed files go to src/onfoot/assets/cast/chad/ (the game's GLB cast, src/onfoot/castGlb.ts) and a report
#   to 04_Output/rig/export.json. Nothing is uploaded; the inputs are only read.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; GAME="$(cd "$HERE/../../../../.." && pwd)"; OUT="$HERE/../rig"; DEST="$GAME/src/onfoot/assets/cast/chad"
WORK="$1"; shift; SRC=("$1" "$2" "$3"); shift 3
FRAME="${1:-game}"; SIMPLIFY=(${2:-1 1 1}); SG="${3:-}"
CAP=(4096 2048 1024); CAP2=(2048 1024 512); mkdir -p "$OUT" "$DEST"       # the base colour, and every other image
# L0 keeps the source's texture. L1 and L2 are vertex-coloured: the source atlas is thousands of tiny charts, and a
# simplifier either stalls on their seams or tears the texture (both were tried; rig/previews/tiers_textured_rejected.jpg)
MODE=("" "--vertex-colour" "--vertex-colour")
echo "[" > "$OUT/export.json"
for n in 0 1 2; do
  ATT=(); [ -n "$SG" ] && ATT=(--attach "head=$SG")
  python3 "$HERE/chad_rig.py" skin --mesh "${SRC[$n]}" --frame "$FRAME" --work "$WORK" --out "$WORK/chad_L${n}_skinned.glb" --name "chad_L$n" --max-texture "${CAP[$n]}" --max-texture-other "${CAP2[$n]}" ${MODE[$n]} --stats "$WORK/chad_L${n}_skin.json" "${ATT[@]}" > /dev/null
  # (a ratio with an "a" on the end, e.g. 0.1a, is gltfpack's aggressive mode: the Low tier, where the plain mode stalls on UV seams)
  SI=(); R="${SIMPLIFY[$n]}"; if [ "$R" != "1" ]; then SI=(-si "${R%a}"); [ "${R: -1}" = "a" ] && SI+=(-sa); fi
  (cd "$GAME" && npx gltfpack -i "$WORK/chad_L${n}_skinned.glb" -o "$DEST/chad_L$n.glb" -cc -ce ext -kn -ke -km -vp 15 -vt 13 "${SI[@]}" -r "$WORK/chad_L${n}_pack.json" > /dev/null)
  python3 - "$n" "$WORK" "$DEST" >> "$OUT/export.json" <<'PY'
import json, os, sys
n, work, dest = sys.argv[1:4]; p = json.load(open(f'{work}/chad_L{n}_pack.json')); s = json.load(open(f'{work}/chad_L{n}_skin.json'))
print(json.dumps({'tier': ['ultra', 'hd', 'low'][int(n)], 'file': f'chad_L{n}.glb', 'bytes': os.path.getsize(f'{dest}/chad_L{n}.glb'), 'triangles': p['render']['triangleCount'], 'source_triangles': s['tris'], 'draws': p['render']['drawCount'],
                  'geometry_bytes': p['data']['buffers']['vertex'] + p['data']['buffers']['index'], 'image_bytes': p['data']['buffers']['image'], 'skin': {k: s[k] for k in ('vertices', 'off_field', 'rigid_head', 'max_influences', 'mean_influences')}}) + (',' if n != '2' else ''))
PY
done
echo "]" >> "$OUT/export.json"; cat "$OUT/export.json"
