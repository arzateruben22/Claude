#!/bin/bash
# RR S3 Part 3 v2: mux, 1440 YouTube file, pop-up on the spoken like (43.75 s), audio gain pass (+4.5 dB, limiter 0.76)
set -e
cd /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/rr-p3/b
mkdir -p ../final2
ffmpeg -v error -y -i video2_noaudio.mp4 -i audio2_d3.wav -c:v copy -c:a aac -b:a 320k -shortest m2_follow.mp4
ffmpeg -v error -y -i video2_noaudio.mp4 -i audio2_d4.wav -vf scale=1440:2560:flags=lanczos -c:v libx264 -crf 14 -preset medium -pix_fmt yuv420p -c:a aac -b:a 320k -shortest m2_sub.mp4
python3 -I /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/cta/cta.py --video m2_follow.mp4 --channel physics --at 43.75 --word follow --out ../final2/f.mp4 --crf 16 --preset medium --auto-y
python3 -I /tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad/cta/cta.py --video m2_sub.mp4 --channel physics --at 43.75 --word subscribe --out ../final2/s.mp4 --crf 16 --preset medium --auto-y
ffmpeg -v error -y -i ../final2/f.mp4 -c:v copy -af "volume=4.5dB,alimiter=limit=0.76:attack=3:release=50:level=disabled" -c:a aac -b:a 320k ../final2/reality-rulebook-s3p3-9x16.mp4
ffmpeg -v error -y -i ../final2/s.mp4 -c:v copy -af "volume=4.5dB,alimiter=limit=0.76:attack=3:release=50:level=disabled" -c:a aac -b:a 320k ../final2/reality-rulebook-s3p3-9x16-youtube.mp4
rm -f ../final2/f.mp4 ../final2/s.mp4
echo post3-done
