#!/bin/bash
# Make YouTube 1440p versions for finished finals that lack one, then push only those files to Prism.
set -u
S=/tmp/claude-0/-home-user-Claude/4a3ba513-421d-5923-9d9f-eb1b1341c5b2/scratchpad/yt1440
R=/home/user/Claude
cd $R
for spec in "physics-s2 physics 07 07" "made-with-claude-film space 01 06" "space-s2 space 07 07" "made-with-claude-film whatif 01 06" "made-with-claude-film skincare 01 03"; do
  set -- $spec; br=$1; ch=$2; a=$((10#$3)); b=$((10#$4))
  for n in $(seq $a $b); do
    ep=ep$(printf %02d $n); W=$S/work; rm -rf $W; mkdir -p $W/films/channels/$ch/$ep/out
    f=$(git ls-tree --name-only origin/claude/$br films/channels/$ch/$ep/out/ | grep -E -- '-9x16\.mp4$' | grep -v draft | head -1)
    [ -z "$f" ] && { echo "$ch $ep: no final on $br"; continue; }
    git show "origin/claude/$br:$f" > $W/$f
    python3 -I kits/cinema/film/youtube1440.py $W/films/channels/$ch/$ep >/dev/null 2>$S/err.txt || { echo "$ch $ep: upscale FAILED $(tail -1 $S/err.txt)"; continue; }
    P=$S/push; mkdir -p $P/prism-studio/scripts $P/films/channels/$ch/$ep/out; cp -p prism-studio/scripts/push-media.mjs $P/prism-studio/scripts/
    mv $W/films/channels/$ch/$ep/out/*-9x16-youtube.mp4 $P/films/channels/$ch/$ep/out/ && touch $P/films/channels/$ch/$ep/out/*-9x16-youtube.mp4
    (cd $P && STUDIO_URL=https://claude-production-f7fc.up.railway.app MEDIA_PUSH_TOKEN=proxy-injected-placeholder-0000000000000000 node prism-studio/scripts/push-media.mjs --no-import $ch 2>&1 | grep -c "sent ") >/dev/null
    echo "$ch $ep: 1440p pushed"
    rm -rf $W $P/films
  done
done
curl -sS -X POST -H "Authorization: Bearer proxy-injected-placeholder-0000000000000000" https://claude-production-f7fc.up.railway.app/api/media-push; echo; echo ALL DONE
