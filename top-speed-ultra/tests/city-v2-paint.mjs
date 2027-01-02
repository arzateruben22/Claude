// From top-speed-ultra, after rendering at least the six noon Ultra landscape
// views along Harbor (camera.mjs). Uses FFmpeg to read the original PNGs.
// node tests/city-v2-paint.mjs --set=before
// node tests/city-v2-paint.mjs --set=proof21 --probe
// The default red coupe became a black silhouette even as the road stayed
// visible. The mirrored glass can betray a poisoned probe one frame earlier.
// A failed pixel check needs visual review if the default car ever changes.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
const {values:v}=parseArgs({options:{set:{type:'string',default:'after'},probe:{type:'boolean'}}});
const root=resolve('tests/out/city-v2',v.set);
const noon=[
  ['chase',145,161,77,18], ['cockpit',27,184,52,8],
  ['chase',28,164,74,19], ['chase',170,158,56,19],
  ['cockpit',399,163,44,8], ['chase',405,165,66,16],
];
const failures=[];
let revision, checks=0;
function load(i,light){
  const file=root+'/harbor-0'+(i+1)+'-'+light+'-ultra-wide';
  const m=JSON.parse(readFileSync(file+'.json','utf8'));
  revision??=m.hash;
  assert.equal(m.hash,revision,'Do not mix builds');
  assert.equal(m.cam,noon[i][0]);assert.equal(m.actualQuality,'ultra');
  assert.equal(m.lighting,light);assert.equal(m.shape,'wide');
  if(v.probe){
    const p=m.probe;
    assert(p?.map,'Capture all four lights with --probe-log');
    if(p.map.bad || !p.map.lit || p.cube?.some(face=>face.bad)){
      failures.push(m.name+' invalid reflection, cycle '+p.cycles+' '+JSON.stringify(p));
    }
    checks++;
  }
  return file;
}
for(const [i,[cam,x,y,w,h]] of noon.entries()){
  const file=load(i,'noon');
  const [X,Y,W,H]=[x,y,w,h].map(n=>Math.round(n*2556/597));
  const image=spawnSync('ffmpeg',['-v','error','-threads','1','-i',file+'.png','-vf',
    'format=rgb24,crop='+[W,H,X,Y].join(':'),'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);
  if(image.error)throw image.error;
  assert.equal(image.status,0,image.stderr.toString());
  const pixels=image.stdout;
  assert.equal(pixels.length,3*W*H);
  let red=0,black=0;
  for(let k=0;k<pixels.length;k+=3){
    const r=pixels[k],g=pixels[k+1],b=pixels[k+2];
    if(r>g+20 && r>b+20 && r>50)red++;
    if(Math.max(r,g,b)<15)black++;
  }
  console.log(i+1,cam,'red %',(100*red/W/H).toFixed(1),'black %',(100*black/W/H).toFixed(1));
  if(red<W*H*.08 || black>W*H*.85)failures.push('Noon paint missing at Harbor 0'+(i+1));
}
if(v.probe){
  for(const light of ['golden','night','wet'])for(const i of noon.keys())load(i,light);
  assert.equal(checks,24);
}
assert(!failures.length,failures.join('\n'));
console.log('PASS',v.set,'6 daylight paint samples,',checks,'reflection readbacks');
