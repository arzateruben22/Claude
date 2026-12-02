#!/bin/bash
# Add sound effects to an already-staged batch (video untouched: -c:v copy). The cue sheets come from a later commit.
# usage: sfx_mux.sh <staged dir> <sfx commit> <channel> <epNN...>     (then: KEEP=0 cta_push2.sh <dir> <channel> + POST import)
set -e
S=/tmp/claude-0/-home-user-Claude/4a3ba513-421d-5923-9d9f-eb1b1341c5b2/scratchpad; B=$1; C=$2; CH=$3; shift 3
for p in "$@"; do d=$B/films/channels/$CH/$p
  git -C /home/user/Claude show "$C:films/channels/$CH/$p/sfx.json" > $d/sfx.json 2>/dev/null || { echo "$p: no sfx.json at $C"; rm -f $d/sfx.json; continue; }
  for v in $d/out/*-9x16.mp4 $d/out/*-9x16-youtube.mp4; do [ -f "$v" ] || continue
    case "$v" in *-youtube.mp4) FJ=$d/film-yt.json; [ -f $FJ ] || FJ=$d/film.json;; *) FJ=$d/film.json;; esac
    $S/audiolab/venv/bin/python -I $S/cta/sfx.py $FJ $d/sfx.json $B/stem.wav | head -1
    ffmpeg -hide_banner -loglevel error -y -i "$v" -i $B/stem.wav -filter_complex "[0:a]aformat=sample_rates=48000:channel_layouts=stereo[a];[1:a]aformat=sample_rates=48000:channel_layouts=stereo[x];[a][x]amix=inputs=2:normalize=0:duration=first,alimiter=limit=-1.5dB:level=disabled[o]" -map 0:v -map "[o]" -c:v copy -c:a aac -b:a 192k -movflags +faststart "$v.sfx.mp4" && mv "$v.sfx.mp4" "$v"
    echo "$p $(basename $v) $(ffmpeg -hide_banner -i "$v" -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+(I|Peak):' | tr -s ' ' | tr '\n' ' ')"
  done; done
rm -f $B/stem.wav; find $B/films \( -name '*cover*.jpg' -o -name '*thumb*.jpg' -o -name 'thumbnail.jpg' \) -exec touch -d '+2 minutes' {} +
