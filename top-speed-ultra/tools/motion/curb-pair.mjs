// node tools/motion/curb-pair.mjs previous-capture [revised-capture]
// Retain the original frames and 60 Hz tick sequence. Play at 15 fps so
// there are four seconds to inspect each one-second segment.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const folders=process.argv.slice(2).map(x=>resolve(x));
assert(folders.length===1||folders.length===2);
const both=folders.length===2;
const results=folders.map(root=>[0,1,2,3].map(i=>JSON.parse(readFileSync(resolve(root,i+'.json'),'utf8'))));
for(const result of results){
  assert.equal(new Set(result.map(x=>x.hash)).size,1);
  for(const {rows} of result){
    assert.equal(rows.length,60);
    for(let i=1;i<60;i++)assert.equal(rows[i].tick,rows[i-1].tick+1);
  }
  console.log(result[0].hash);
  console.table(result.map(({rows},take)=>{
    const largest=field=>Math.max(...rows.slice(1).map((a,j)=>1000*Math.abs(a[field]-rows[j][field])));
    return {take,shinDeg:Math.max(...rows.map(r=>r.delta)),ankleMm:largest('shoe'),hipMm:largest('hip')};
  }));
}
const positions=take=>take.map(({rows})=>rows.map(({x,z,tick})=>[x,z,tick]));
if(both)assert.deepEqual(positions(results[0]),positions(results[1]),'Capture path changed');
const to=folders.at(-1);
const film=resolve(to,both?'OC-Ultra-Curb.mp4':'Before-curb.mp4');
const st=both?'[0:v][1:v]hstack=inputs=2:shortest=1':'[0:v]null';
const layers=[st+',pad=iw:628:0:56:color=0x091420'];
const text=(msg,x,y,sz,color='f7f8fb',when='')=>layers.push(
 'drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='+msg+':fontsize='+sz+':fontcolor=0x'+color+':x='+x+':y='+y+when);
text('BEFORE',20,17,21);
if(both){
 text('AFTER',500,17,21,'73ebd0');
 layers.push('drawbox=x=478:y=56:w=4:h=512:color=0x091420:t=fill');
}
['Walk up','Run up','Run down','Diagonal run'].forEach((s,i)=>text(s,20,586,22,'73ebd0',":enable='between(n,"+(i*60)+','+(i*60+59)+")'"));
text('15 cm   /   0.25x','w-tw-20',587,20);
const inputs=folders.flatMap(root=>['-threads','1','-framerate','15','-i',resolve(root,'%03d.jpg')]);
execFileSync('ffmpeg',['-loglevel','error','-y',...inputs,'-filter_complex_threads','1','-filter_complex',layers.join(',')+'[out]','-map','[out]','-frames:v','240','-an','-threads','1','-c:v','libx264','-crf','15','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',film],{stdio:'inherit'});
const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_entries','stream=duration,nb_frames,r_frame_rate,width,height',film])).streams[0];
assert.equal(+stream.nb_frames,240);assert.equal(+stream.duration,16);assert.equal(stream.r_frame_rate,'15/1');
console.log(film,stream);
