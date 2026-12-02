#!/bin/bash
# Stage a Possibility Lab v3 part (files in epNN/out/v3/) for Prism: v3 files replace out/, pop-up only (sfx already mixed).
# usage: pl_v3_stage.sh <commit> <epNN> <pN>
set -e
S=/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad; C=$1; EP=$2; P=$3
B=$S/push-batch/pl-$EP-$C; rm -rf "${B:?}"; mkdir -p $B/prism-studio/scripts; cp /home/user/Claude/prism-studio/scripts/push-media.mjs $B/prism-studio/scripts/
cd $B; git -C /home/user/Claude archive $C films/channels/whatif/$EP | tar -x; D=films/channels/whatif/$EP
rm -rf $D/out/cover-options $D/out/*preview*.mp4 $D/out/v2 $D/out/possibility-lab-s3$P-9x16.mp4 $D/out/possibility-lab-s3$P-9x16-youtube.mp4
mv $D/out/v3/possibility-lab-s3$P-v3-9x16.mp4 $D/out/possibility-lab-s3$P-9x16.mp4
mv $D/out/v3/possibility-lab-s3$P-v3-9x16-youtube.mp4 $D/out/possibility-lab-s3$P-9x16-youtube.mp4
[ -f $D/out/v3/possibility-lab-s3$P-v3-9x16.srt ] && mv $D/out/v3/possibility-lab-s3$P-v3-9x16.srt $D/out/possibility-lab-s3$P-9x16.srt
mv $D/out/v3/film.json $D/film.json; rm -rf $D/out/v3
T=${AT:-$(python3 -I $S/cta/cta_time.py $D/film.json)}; echo "pop-up at $T"
for v in $D/out/possibility-lab-s3$P-9x16.mp4 $D/out/possibility-lab-s3$P-9x16-youtube.mp4; do case $v in *youtube*) W=subscribe; K=yt;; *) W=follow; K=tt;; esac
  python3 -I $S/cta/cta.py --video $v --channel whatif --at $T --word $W --crf 16 --preset medium --auto-y --out $v.cta.mp4 | grep 'auto y'; mv $v.cta.mp4 $v
  ffmpeg -v error -y -ss $(python3 -c "print($T+1.3)") -i $v -frames:v 1 -vf scale=300:-1 $S/qa/cta-frames/whatif-$EP-v3-$K.jpg; done
find . -name '*.jpg' -exec touch -d '+2 minutes' {} +; echo staged $B
