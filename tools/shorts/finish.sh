#!/bin/bash
set -e
until grep -q ALLDONE /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/tasks/bcq99itqw.output 2>/dev/null; do sleep 10; done
cd /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/shorts-oo
for n in 1 2; do b=one-more-orbit-s4-part$n; D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $b-9x16.mp4); AT=$(python3 -c "print(round($D-14,2))")
  nice -n 5 python3 -I /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/cta/cta.py --video $b-9x16.mp4 --channel space --at $AT --word follow --crf 17 --preset medium --auto-y --out $b-tt.mp4
  nice -n 5 python3 -I /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/cta/cta.py --video $b-9x16.mp4 --channel space --at $AT --word subscribe --crf 17 --preset medium --auto-y --out $b-yt1080.mp4
  ffmpeg -v error -y -ss $(python3 -c "print($AT+1.3)") -i $b-yt1080.mp4 -frames:v 1 -vf scale=360:-1 cta-$n.jpg
  nice -n 5 ffmpeg -v error -y -i $b-yt1080.mp4 -vf scale=1440:2560:flags=lanczos+accurate_rnd+full_chroma_int -c:v libx264 -preset slow -crf 15 -maxrate 11M -bufsize 22M -threads 2 -pix_fmt yuv420p -c:a copy -movflags +faststart $b-9x16-youtube.mp4
  mv $b-tt.mp4 $b-9x16-final.mp4
  ffmpeg -v error -y -ss 15 -i $b-9x16-final.mp4 -frames:v 1 -q:v 2 $b-cover.jpg
  echo "part $n cta at $AT done"
done
for f in *-final.mp4 *-youtube.mp4; do echo "$f $(ffmpeg -v error -i $f -af ebur128=peak=true -f null - 2>&1 | grep -E '^\s+(I|Peak):' | tr -s ' ' | tr '\n' ' ')"; done
echo FINISHED
