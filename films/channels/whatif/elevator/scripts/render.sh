#!/usr/bin/env bash
# Whole build, in order. Usage: scripts/render.sh <scratch_dir>   (run from the film dir: films/channels/whatif/elevator)
# Heavy files (live frames, segments, mp4s, bed.wav) stay in <scratch_dir>; at most 2 render processes at a time.
set -euo pipefail
S=$(realpath "$1"); F=$(pwd)
python3 -I scripts/plan.py .                                   # timeline/film.json, voice_slots.json, out/chapters.txt
python3 -I scripts/prep_art.py . "$S/art"                       # climber alpha clean-up, Mono cut-out
python3 -I scripts/plan.py . --live "$S/live.json"              # the live-view frames to render
node scripts/shoot.mjs "$S/live.json" "$S/live" 1600 900 0 1 &       # two processes, from both ends of the list
REV=1 node scripts/shoot.mjs "$S/live.json" "$S/live" 1600 900 0 1; wait
python3 -I scripts/mono_anim.py "$S/mono" "$S/mono.json"           # the 3D Mono's animation (cold open, twist, payoff, bonus)
node scripts/mono/render.mjs "$S/mono.json" 0 2 & node scripts/mono/render.mjs "$S/mono.json" 1 2; wait
python3 -I scripts/sound.py "$S/bed.wav"                        # the music/sfx bed, -17 LUFS
python3 -I scripts/comp.py . "$S/live" "$S/art" "$S/segA.mp4" 0 282 --mono "$S/mono" &
python3 -I scripts/comp.py . "$S/live" "$S/art" "$S/segB.mp4" 282 564 --mono "$S/mono"; wait
printf "file '%s'\nfile '%s'\n" "$S/segA.mp4" "$S/segB.mp4" > "$S/segs.txt"
ffmpeg -y -v error -f concat -safe 0 -i "$S/segs.txt" -c copy "$S/picture.mp4"
ffmpeg -y -v error -i "$S/picture.mp4" -i "$S/bed.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart \
  "$S/elevator-16x9.mp4"
# YouTube 1440p: careful Lanczos upscale of the master (as kits/cinema/film/youtube1440.py does for 9:16), sound copied
ffmpeg -y -v error -i "$S/elevator-16x9.mp4" -vf "scale=2560:1440:flags=lanczos+accurate_rnd+full_chroma_int" -c:v libx264 \
  -preset medium -crf 15 -aq-mode 3 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a copy -movflags +faststart "$S/elevator-16x9-youtube1440.mp4"
python3 -I scripts/qa.py . "$S/elevator-16x9.mp4" out
# when the owner's clips are in voice/:  python3 -I scripts/mux_voice.py . "$S/picture.mp4" "$S/elevator-16x9-voiced.mp4" --bed "$S/bed.wav"
