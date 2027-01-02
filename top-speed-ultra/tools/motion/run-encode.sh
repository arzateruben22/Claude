#!/bin/sh
# sh tools/motion/run-encode.sh [output-directory]
set -eu
cd "${1:-tests/out/motion/run}"
test -s 0.json && test -s 1.json && test -s 2.json || exit 1
ffmpeg -y -loglevel error -framerate 30 -threads 1 -i %03d.jpg -filter_threads 1 -c:v libx264 -threads 1 -crf 15 -preset fast -pix_fmt yuv420p -movflags +faststart OC-Ultra-Run.mp4
ffprobe -v error -show_entries stream=codec_name,duration,nb_frames,r_frame_rate OC-Ultra-Run.mp4
ffmpeg -v error -y -threads 1 -i OC-Ultra-Run.mp4 -filter_threads 1 -vf "select=eq(mod(n\,30)\,15),scale=316:-2,tile=5x3" -frames:v 1 -q:v 2 -threads 1 checks.jpg
test "$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 OC-Ultra-Run.mp4)" = 450
