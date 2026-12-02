#!/bin/bash
# Stage a channel's episode out/ folders from a commit and composite the like/follow pop-up into each delivery mp4.
# Sound effects: if the episode has sfx.json (sfx.py cue sheet), its stem is built per file (film.json / film-yt.json) and mixed in.
# usage: cta_stage2.sh <commit> <channel> <epNN...>   -> $S/push-batch/cta-<ch>-<commit>/ ; QA frames in $S/qa/cta-frames/
set -e
S=/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad
C=$1; CH=$2; shift 2
B=$S/push-batch/cta-$CH-$C; rm -rf "${B:?}"; mkdir -p "$B/prism-studio/scripts" $S/qa/cta-frames
cp /home/user/Claude/prism-studio/scripts/push-media.mjs "$B/prism-studio/scripts/"
cd "$B"; paths=()
for p in "$@"; do for f in out film.json film-yt.json script.md claims.json sfx.json; do
  git -C /home/user/Claude cat-file -e "$C:films/channels/$CH/$p/$f" 2>/dev/null && paths+=("films/channels/$CH/$p/$f"); done; done
git -C /home/user/Claude archive "$C" "${paths[@]}" | tar -x
find films \( -name '*draft*' -o -name '*-quick.mp4' -o -name '*-preview.mp4' -o -name 'preview-*.mp4' -o -name '*-16x9-1080p.mp4' \) -delete
find films -type d \( -name review -o -name cover-options \) -prune -exec rm -rf {} +
for p in "$@"; do d=films/channels/$CH/$p; [ -f $d/film.json ] || continue
  T=$(python3 -I $S/cta/cta_time.py $d/film.json) || { echo "$p: no like line, skipped"; continue; }
  TY=$T; [ -f $d/film-yt.json ] && TY=$(python3 -I $S/cta/cta_time.py $d/film-yt.json || echo $T)
  for v in $d/out/*-9x16.mp4 $d/out/*-9x16-youtube.mp4; do [ -f "$v" ] || continue
    case "$v" in *-youtube.mp4) W=subscribe; AT=$TY; K=yt; FJ=$d/film-yt.json; [ -f $FJ ] || FJ=$d/film.json;; *) W=follow; AT=$T; K=tt; FJ=$d/film.json;; esac
    SFX=(); if [ -z "$NOSFX" ] && [ -f $d/sfx.json ]; then /root/.cache/cinema-voice/venv/bin/python -I $S/cta/sfx.py $FJ $d/sfx.json $B/sfx-$p-$K.wav | head -1; SFX=(--sfx $B/sfx-$p-$K.wav); fi
    python3 -I $S/cta/cta.py --video "$v" --channel $CH --at $AT --word $W --crf 16 --preset medium $([ -n "$CTA_Y" ] && echo --y $CTA_Y || echo --auto-y) "${SFX[@]}" --out "$v.cta.mp4" | grep "auto y" | tr "\n" " " && mv "$v.cta.mp4" "$v"
    ffmpeg -hide_banner -loglevel error -ss $(python3 -c "print($AT+1.3)") -i "$v" -frames:v 1 -vf scale=300:-1 -y $S/qa/cta-frames/$CH-$p-$K.jpg
    echo "$p $K $W at $AT ok"
  done; done
rm -f $B/sfx-*.wav
find films \( -name '*cover*.jpg' -o -name '*thumb*.jpg' -o -name 'thumbnail.jpg' \) -exec touch -d '+2 minutes' {} +
echo staged $B
