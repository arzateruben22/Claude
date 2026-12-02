#!/usr/bin/env bash
# Assemble the v3 film from the streamed chunks. Usage (from the film dir): scripts/rework/finish.sh <scratch> <review_dir>
#   chunks:  <scratch>/v3/c*.mp4 (render_film.mjs, 2 processes: --shard 0/1 --nshards 2)
set -euo pipefail
S=$(realpath "$1"); R=$(realpath "$2")
python3 -I scripts/rework/plan3.py .
python3 -I scripts/rework/film_sound.py "$S/v3_bed.wav"
ls "$S"/v3/c*.mp4 | sort | sed "s#^#file '#; s#\$#'#" > "$S/v3_chunks.txt"
ffmpeg -y -v error -f concat -safe 0 -i "$S/v3_chunks.txt" -c copy "$S/v3_picture_raw.mp4"
# final 1080p master: re-encode once at the delivery settings (CRF 16), bed muxed
ffmpeg -y -v error -i "$S/v3_picture_raw.mp4" -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -movflags +faststart "$S/v3_picture.mp4"
ffmpeg -y -v error -i "$S/v3_picture.mp4" -i "$S/v3_bed.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart \
  "$S/elevator-16x9-v3.mp4"
ffmpeg -y -v error -i "$S/elevator-16x9-v3.mp4" -vf "scale=2560:1440:flags=lanczos+accurate_rnd+full_chroma_int" -c:v libx264 -preset medium -crf 15 \
  -aq-mode 3 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a copy -movflags +faststart \
  "$S/elevator-16x9-v3-youtube1440.mp4"
ffmpeg -y -v error -i "$S/elevator-16x9-v3.mp4" -vf scale=1280:720:flags=lanczos -c:v libx264 -preset medium -crf 23 -c:a aac -b:a 160k \
  -movflags +faststart "$R/PL-elevator-into-space-REVIEW-720p-v3.mp4"
python3 -I scripts/qa.py . "$S/elevator-16x9-v3.mp4" out
# voice, when the owner's clips are in voice/:
#   python3 -I scripts/mux_voice.py . "$S/v3_picture.mp4" "$S/elevator-16x9-v3-voiced.mp4" --bed "$S/v3_bed.wav"
