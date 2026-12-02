#!/bin/bash
# usage: push-one.sh <commit> <channel> <relpath-under-channel...>   (e.g. ep07 or compilations/s2)
set -e
C=$1; CH=$2; shift 2
S=/tmp/claude-0/-home-user-Claude/4a3ba513-421d-5923-9d9f-eb1b1341c5b2/scratchpad/push-batch/$CH-$C
rm -rf "${S:?}"; mkdir -p "$S/prism-studio/scripts"
cp /home/user/Claude/prism-studio/scripts/push-media.mjs "$S/prism-studio/scripts/"
cd "$S"
paths=()
for p in "$@"; do
  if [[ $p == ep* ]]; then
    for f in out film.json script.md claims.json; do
      git -C /home/user/Claude cat-file -e "$C:films/channels/$CH/$p/$f" 2>/dev/null && paths+=("films/channels/$CH/$p/$f")
    done
  else paths+=("films/channels/$CH/$p"); fi
done
git -C /home/user/Claude archive "$C" "${paths[@]}" | tar -x
find films \( -name '*draft*' -o -name '*-quick.mp4' -o -name '*-preview.mp4' -o -name 'preview-*.mp4' -o -name '*-16x9-1080p.mp4' \) -delete
find films -type d \( -name review -o -name cover-options \) -prune -exec rm -rf {} +
find films \( -name '*cover*.jpg' -o -name '*thumb*.jpg' -o -name 'thumbnail.jpg' \) -exec touch -d '+2 minutes' {} +
STUDIO_URL=https://claude-production-f7fc.up.railway.app MEDIA_PUSH_TOKEN=proxy-injected-placeholder-0000000000000000 node prism-studio/scripts/push-media.mjs --no-import "$CH" 2>&1 | grep -E "failed|sent .*mp4" | cut -c1-160
cd / && rm -rf "${S:?}"   # free the batch copy once pushed (disk allowance)
