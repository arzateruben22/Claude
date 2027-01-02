// node tools/motion/replay.mjs compare [15|30|60]
// A real-speed companion to the slow-motion comparison. Use only the
// four revised locomotion shots. Preserve the source timing, show both
// cameras and label the different walking, running and stopping actors.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const tag=process.argv[2]||'compare';
assert.match(tag,/^[a-z0-9-]+$/);
const fps=Number(process.argv[3]??15);
assert([15,30,60].includes(fps));
const cwd=resolve('tests/out/motion',tag);
const shots=[
  ['mateo-reyes','walk','JORDY','WALK'],
  ['chad','jog','CHAD','RUN'],
  ['danny-tran','stop','DANNY','STOP'],
  ['kate-morgan','corner','KATE','TURN']
];
const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-y','-threads','1','-filter_threads','1',...args],{cwd});
const read=name=>JSON.parse(readFileSync(resolve(cwd,name),'utf8'));
const parts=[];
let version;
const label=(text,x,y,size,color='white')=>'drawtext=font=DejaVuSans-Bold:fontsize='+size+':fontcolor='+color+':x='+x+':y='+y+':text='+text;
for(const [id,action,name,text] of shots) {
  const src='clips/'+id+'-'+action;
  const meta=read(src+'.json');
  version??=meta.siteHash;
  assert.equal(meta.siteHash,version);
  assert.deepEqual([meta.who,meta.move,meta.width,meta.fps,meta.duration],[id,action,216,fps,4]);
  const filters=['crop=432:288:10:38','pad=460:388:14:48:color=0x0a111b',
    label('OC ULTRA',15,16,15),label('1x  /  '+fps+' fps',346,17,13,'0xA9BCCC'),
    label(name,15,353,16,'0x76E5CD'),label(text,122,353,16),label('FRONT  +  SIDE',331,355,13,'0xA9BCCC')];
  ff('-i',src+'.mp4','-vf',filters.join(','),'-an','-pix_fmt','yuv420p','-c:v','libx264','-threads','1',
    '-crf','16','-preset','veryfast',action+'.replay.mp4');
  parts.push("file '"+action+".replay.mp4'");
}
writeFileSync(resolve(cwd,'replay.txt'),parts.join('\n')+'\n');
ff('-f','concat','-safe','1','-i','replay.txt','-c','copy','-movflags','+faststart','stride.part.mp4');
const info=JSON.parse(execFileSync('ffprobe',['-v','quiet','-of','json','-show_entries',
  'stream=width,height,r_frame_rate,duration,nb_frames','stride.part.mp4'],{cwd})).streams[0];
assert.equal(Number(info.nb_frames),16*fps);
assert.equal(info.r_frame_rate,fps+'/1');
assert(Math.abs(Number(info.duration)-16)<.001);
renameSync(resolve(cwd,'stride.part.mp4'),resolve(cwd,'stride.mp4'));
ff('-i','stride.mp4','-vf','select=eq(mod(n\\,'+fps+')\\,'+Math.round(.55*fps)+'),scale=310:-2,tile=4x4','-frames:v','1','-threads','1','-q:v','2','stride.jpg');
writeFileSync(resolve(cwd,'stride.json'),JSON.stringify({version,shots,info},null,2)+'\n');
console.log(version,info);
