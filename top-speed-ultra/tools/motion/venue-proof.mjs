// node tools/motion/venue-proof.mjs patio60
// Verify the full-length file, then write a review grid and the measured
// frame count and camera drift beside the recording.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const tag=process.argv[2]??'patio60';
assert.match(tag,/^[a-z0-9-]+$/);
const cwd=resolve('tests/out/motion',tag);
const read=file=>readFileSync(resolve(cwd,file));
const hash=file=>createHash('sha256').update(read(file)).digest('hex');
const meta=JSON.parse(read('take.json'));
assert(meta.mode==='still'&&meta.seconds===60&&meta.camera.pose==='patio');
assert.equal(meta.camera.view,'first');
assert(meta.maxDrift<.01&&meta.frames===60*meta.fps);
assert.equal(meta.camera.clock.hour,21);
const stream=JSON.parse(execFileSync('ffprobe',['-v','quiet','-select_streams','v:0','-of','json',
  '-show_entries','stream=codec_name,width,height,r_frame_rate,duration,nb_frames','film.mp4'],{cwd})).streams[0];
assert.equal(Number(stream.nb_frames),meta.frames);
assert(Math.abs(Number(stream.duration)-60)<.001);
const seen=new Set();
for(let i=0;i<meta.frames;i++)seen.add(hash(i.toString().padStart(4,'0')+'.jpg'));
assert(seen.size>=meta.frames*.95,'Too many identical source frames');
execFileSync('ffmpeg',['-loglevel','error','-threads','1','-filter_threads','1','-y','-i','film.mp4',
  '-vf','select=not(mod(n\\,'+(meta.fps*5)+')),scale=320:-2,tile=3x4','-frames:v','1','-threads','1','-q:v','2','review.jpg'],{cwd});
const record={...meta,stream,unique:seen.size,videoSHA256:hash('film.mp4')};
writeFileSync(resolve(cwd,'proof.json'),JSON.stringify(record,null,2)+'\n');
console.log(record);
