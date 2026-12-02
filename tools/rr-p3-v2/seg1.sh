#!/bin/bash
set -e
cd "$(dirname "$0")"
MI="minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1"
ffmpeg -v error -y -i /root/.claude/uploads/4a3ba513-421d-5923-9d9f-eb1b1341c5b2/81e2855f-800EAE86-364D-49D7-B196-36D506F267B2.mp4 -filter_complex "
[0:v]split=4[a0][b0][c0][d0];
[a0]trim=0:1.0,setpts=(PTS-STARTPTS)*3.4,$MI[a];
[b0]trim=1.0:2.6,setpts=(PTS-STARTPTS)*2.375,$MI[b];
[c0]trim=2.6:5.0,setpts=(PTS-STARTPTS)*2,fps=30[c];
[d0]trim=5.0:9.0,setpts=(PTS-STARTPTS)*2,fps=30[d];
[a][b][c][d]concat=n=4:v=1:a=0,setsar=1[o]" -map "[o]" -c:v libx264 -crf 12 -preset fast -pix_fmt yuv420p -r 30 seg1.mp4
echo done > seg1.done
