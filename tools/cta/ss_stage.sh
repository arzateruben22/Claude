#!/bin/bash
# Skin Sense S3 v2 -> Prism: join the split masters, copy covers/packaging, film.json at real time (captions / pace),
# and composite the like/follow pop-up (at the spoken "like" if there is one, else silent at AT_SILENT).
# usage: ss_stage.sh NN <masters branch> <film branch> <covers dir rel. to repo> [AT_SILENT]
set -e
S=/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad
N=$1; MB=$2; FB=$3; CD=$4; AS=${5:-}
R=/home/user/Claude; D=films/channels/skincare; B=$S/push-batch/ss$N; W=$S/ss$N-w
rm -rf $B $W; O=$B/$D/ep$N/out; mkdir -p $O $B/prism-studio/scripts $W
cp $R/prism-studio/scripts/push-media.mjs $B/prism-studio/scripts/
cd $R
for k in 1080 youtube-1440; do f=skin-sense-0$N-9x16-$k.mp4
  for p in $(git ls-tree --name-only $MB $D/ep${N}v2/out/ | grep "$f.part" | sort); do git show $MB:$p; done > $W/$f
  [ "$(git show $MB:$D/ep${N}v2/out/$f.SHA256 | awk '{print $1}')" = "$(sha256sum $W/$f | awk '{print $1}')" ] || { echo "SHA MISMATCH $f"; exit 1; }
done
for k in 1080 youtube-1440; do f=skin-sense-0$N-9x16-$k.mp4; if [ $k = 1080 ]; then AU=${AUDIO1080:-}; else AU=${AUDIOYT:-}; fi
  if [ -n "$AU" ]; then ffmpeg -hide_banner -loglevel error -i $W/$f -i "$AU" -map 0:v:0 -map 1:a:0 -c:v copy -c:a copy -movflags +faststart -y $W/re.mp4 && mv $W/re.mp4 $W/$f
    echo "audio replaced in $f: video $(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 $W/$f) audio $(ffprobe -v error -select_streams a -show_entries stream=duration -of csv=p=0 $W/$f)"; fi
done
if [ -n "$TRIM" ]; then for k in 1080 youtube-1440; do f=skin-sense-0$N-9x16-$k.mp4   # even episode: end before the spoken ask
  ffmpeg -hide_banner -loglevel error -i $W/$f -t $TRIM -vf "fade=out:st=$(python3 -c "print($TRIM-0.8)"):d=0.8" -af "afade=out:st=$(python3 -c "print($TRIM-1.0)"):d=1.0" -c:v libx264 -crf 12 -preset fast -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart -y $W/t.mp4 && mv $W/t.mp4 $W/$f; done; fi
for f in $(git ls-tree --name-only $FB $CD/ | grep -E "cover|thumb|packaging.json|posting.json|POSTING.md" | grep -v -E "\.mp4$"); do git show $FB:$f > $O/$(basename $f); done
for j in film film-yt; do git show $FB:$D/ep${N}v2/$j.json > $W/$j.json 2>/dev/null || cp $W/film.json $W/$j.json; done
[ -n "$TRIM" ] && for j in film film-yt; do python3 -I - $W/$j.json $TRIM <<'PY'
import json,sys
p,T=sys.argv[1],float(sys.argv[2]); d=json.load(open(p)); P=d.get('pace',1.2)
d['captions']=[c for c in d['captions'] if c['t0']/P < T-0.3]; d['dur']=round(T*P,3); json.dump(d,open(p,'w'))
PY
done
python3 -I - $W/film.json $B/$D/ep$N/film.json <<'PY'
import json,sys
d=json.load(open(sys.argv[1])); P=d.pop('pace',1.2); d['dur']=round(d['dur']/P,3)
for c in d['captions']: c['t0']=round(c['t0']/P,3); c['t1']=round(c['t1']/P,3)
json.dump(d,open(sys.argv[2],'w'),indent=1)
PY
like() { python3 -I - $1 <<'PY'
import json,sys,re
d=json.load(open(sys.argv[1])); P=d.get('pace',1.2); c=d['captions']
for i,x in enumerate(c):
    if re.sub(r'[^a-z]','',x['w'].lower())=='like' and any(k in ' '.join(y['w'].lower() for y in c[i:i+4]) for k in ('follow','subscribe')):
        print(round(x['t0']/P-0.25,3)); sys.exit(0)
sys.exit(1)
PY
}
for v in "1080:skin-sense-0$N-9x16.mp4:follow:film" "youtube-1440:skin-sense-0$N-9x16-youtube.mp4:subscribe:film-yt"; do IFS=: read src out word fj <<<"$v"
  AT=$(like $W/$fj.json) || AT=$AS; [ -n "$AT" ] || { echo "no like line and no AT_SILENT"; exit 1; }
  python3 -I $S/cta/cta.py --video $W/skin-sense-0$N-9x16-$src.mp4 --channel skincare --at $AT --word $word --crf 16 --preset medium --auto-y --out $O/$out | grep "auto y" | tr '\n' ' '
  ffmpeg -hide_banner -loglevel error -ss $(python3 -c "print($AT+1.3)") -i $O/$out -frames:v 1 -vf scale=300:-1 -y $S/qa/cta-frames/skincare-ep$N-$word.jpg; echo "$out at $AT ok"
done
find $B/films -name '*cover*.jpg' -exec touch -d '+2 minutes' {} +; rm -rf $W; echo staged $B
