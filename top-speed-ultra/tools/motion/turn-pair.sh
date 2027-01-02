#!/bin/sh
# sh tools/motion/turn-pair.sh path/to/driver-reel path/to/regular-reel
# Both inputs come from run-record.mjs. Keep each frame at native size and
# require the same player commands, times and resulting speeds in both.
set -eu
driver=${1:?Driver recording required}
other=${2:?Regular recording required}
node --input-type=module - "$driver" "$other" <<'JS'
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const rows=process.argv.slice(2).map((root,i)=>{
  const {version,rows}=JSON.parse(readFileSync(root+'/0.json','utf8'));
  assert.match(version,/^[0-9a-f]{64}$/);
  assert.equal(rows.length,150);
  console.log(i?'Danny':'Chad',version);
  return rows.map(({step,v,t,hips,lh,rh,fl,fr},f)=>{
    assert(statSync(root+'/'+String(f).padStart(3,'0')+'.jpg').size>0);
    assert(Math.abs(30*t-f-1)<.002);
    for(const point of [hips,lh,rh,fl.heel,fr.heel])assert(point.length===3&&point.every(Number.isFinite));
    return [step,v,t];
  });
});
assert.deepEqual(rows[0],rows[1],'Controller inputs or pace differed');
JS
# The recorder labels the run button, but a full stick by itself also
# engages running. Retain the two original camera panes and the measured
# speed. Give both recordings a single input caption below the pair.
file="$driver/OC-Ultra-Turns.mp4"
font="fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize=21:fontcolor=0x83E9D5:x=22:y=h-34"
pair="[0:v]crop=696:502:0:0[a];[1:v]crop=696:552:0:0[b];[a][b]vstack=inputs=2:shortest=1,drawbox=x=0:y=ih-50:w=265:h=50:color=0x091420:t=fill"
for v in "0:5:Ready" "6:21:Walk" "22:45:Run" "46:81:Reverse" "82:98:Turn" "99:107:Release" "108:126:Run back" "127:149:Release"; do
  end=${v%:*}
  pair="$pair,drawtext=$font:text='${v##*:}':enable='between(n,${v%%:*},${end#*:})'"
done
ffmpeg -hide_banner -loglevel error -y -threads 1 -framerate 30 -i "$driver/%03d.jpg" \
  -threads 1 -framerate 30 -i "$other/%03d.jpg" -filter_complex_threads 1 \
  -filter_complex "$pair[v]" -map '[v]' -frames:v 150 -an \
  -threads 1 -c:v libx264 -crf 15 -pix_fmt yuv420p -preset fast -movflags +faststart "$file"
ffprobe -v error -show_entries stream=codec_name,duration,nb_frames,r_frame_rate,width,height "$file"
test "$(ffprobe -v error -select_streams v:0 -show_entries stream=nb_frames -of csv=p=0 "$file")" = 150
ffmpeg -hide_banner -loglevel error -y -threads 1 -i "$file" -filter_threads 1 \
  -vf "select=eq(mod(n\,10)\,4),scale=184:-2,tile=5x3" -frames:v 1 -q:v 2 -threads 1 "$driver/poses.jpg"
