#!/bin/bash
# Quick 9:16 "stacked" Short from a finished 16:9 chapter: blurred fill, a near-square crop of the picture (keeps the
# figure + Sun), a title + subtitle on top, "Part N of 8 / Full video on YouTube" in the last 3 s, bed audio slice.
# usage: make_stacked_short.sh <chapter.mp4> <bed.wav> <bed_start_s> <part_n> "<title>" "<subtitle>" <fonts_dir> <out.mp4>
# (One More Orbit style: Unbounded + Lexend, colours EEF0FF / 4FE3C6.) Run ONE at a time per output name (parallel runs
# writing the same file corrupt it). Then add the like/follow pop-up with tools/cta/cta.py (see tools/shorts/finish.sh).
set -e; V=$1; BED=$2; ST=$3; n=$4; T1=$5; T2=$6; F=$7; OUT=$8; W=$(mktemp -d)
printf '%s' "$T1" > $W/t1; printf '%s' "$T2" > $W/t2; printf 'Part %s of 8' "$n" > $W/p; printf 'Full video on YouTube' > $W/y
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V"); E=$(python3 -c "print($D-3)"); FO=$(python3 -c "print($D-1.2)")
ffmpeg -v error -y -i "$V" -ss $ST -t $D -i "$BED" -filter_complex "
[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=50,eq=brightness=-0.12:saturation=1.2[bg];
[b]crop=1200:1080:330:0,scale=1080:972:flags=lanczos[fg];[bg][fg]overlay=0:520,
drawtext=fontfile=$F/Unbounded-VF.ttf:textfile=$W/t1:fontcolor=0xEEF0FF:fontsize=72:x=(w-text_w)/2:y=300,
drawtext=fontfile=$F/Lexend-VF.ttf:textfile=$W/t2:fontcolor=0x4FE3C6:fontsize=50:x=(w-text_w)/2:y=410,
drawtext=fontfile=$F/Unbounded-VF.ttf:textfile=$W/p:fontcolor=0xEEF0FF:fontsize=64:x=(w-text_w)/2:y=1560:enable='gte(t,$E)':alpha='min(1,(t-$E)/0.5)',
drawtext=fontfile=$F/Lexend-VF.ttf:textfile=$W/y:fontcolor=0x4FE3C6:fontsize=46:x=(w-text_w)/2:y=1660:enable='gte(t,$E)':alpha='min(1,(t-$E)/0.5)'[v];
[1:a]afade=t=in:d=0.3,afade=t=out:st=$FO:d=1.2[a]" -map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 18 -threads 2 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
rm -rf $W; echo "wrote $OUT ($D s)"
