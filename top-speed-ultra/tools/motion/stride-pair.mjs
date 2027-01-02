// node tools/motion/stride-pair.mjs old-capture new-capture [--walk]
// Native controller ticks at 60 fps, followed by an exact half-speed
// replay at 30 unique poses per second. No optical flow, retiming of individual steps or cuts.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const walking=process.argv.includes('--walk');
const dirs=process.argv.slice(2,4).map(s=>resolve(s));
assert.equal(dirs.length,2);
const pairs=dirs.map(d=>JSON.parse(readFileSync(resolve(d,'0.json'),'utf8')));
assert.notEqual(pairs[0].hash,pairs[1].hash);
const paths=pairs.map(({rows})=>rows.map(({x,z,tick},i)=>{
  assert.equal(i,tick);assert(Number.isFinite(x+z));return [x,z];
}));
assert.equal(paths[0].length,240);assert.deepEqual(...paths);
console.log('240 matched controller positions',pairs.map(r=>r.hash));
const inputs=dirs.flatMap(d=>['-threads','1','-framerate','60','-i',resolve(d,'%03d.jpg')]);
const film=resolve(dirs[1],walking?'OC-Ultra-Walk.mp4':'OC-Ultra-Stride.mp4');
const label=(msg,x,y,size,color='ffffff')=>'drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='+msg+':x='+x+':y='+y+':fontsize='+size+':fontcolor=0x'+color;
const filters=[
 '[0:v][1:v]hstack=inputs=2:shortest=1,pad=840:712:0:56:color=0x0a1421',
 'drawbox=x=418:y=56:w=4:h=600:color=0x0a1421:t=fill',
 label('BEFORE',20,18,20),label(walking?'NEW WALK':'NEW STRIDE',440,18,20,'84f2d7'),
 label(walking?'OC ULTRA    /    WALK':'OC ULTRA    /    WALK TO RUN',20,675,17,'c5d2e2'),
 'split=2[a][b];[a]'+label('1x    /    60 FPS','w-tw-20',675,17,'84f2d7')+'[real];[b]'+label('0.5x    /    REPLAY','w-tw-20',675,17,'84f2d7'),
 'setpts=2*PTS,fps=60,tpad=stop_mode=clone:stop=2,trim=end_frame=480[slow];[real][slow]concat=n=2:v=1:a=0[out]'
];
execFileSync('ffmpeg',['-y','-v','error',...inputs,'-filter_complex_threads','1','-filter_complex',filters.join(','),'-map','[out]','-an','-fps_mode','cfr','-r','60','-threads','2','-c:v','libx264','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',film],{stdio:'inherit'});
const v=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_entries','stream=nb_frames,duration,width,height',film])).streams[0];
console.log(film,v);
assert.equal(+v.nb_frames,720);assert(Math.abs(+v.duration-12)<.02);
