// From an assembled game, render via tools/city-v2/street-study.mjs
// --out=booths --match='^(glass|booth)-' --lights=noon,night --interior-motion
// node tests/city-v2-interior.mjs [--out=booths] [--break-motion]
// Analyse the cup and customer through the left pane. A passing pedestrian
// elsewhere in the frame cannot satisfy this test. ffmpeg is for review only.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const tag=process.argv.find(a=>a.startsWith('--out='))?.slice(6)??'booths';
const folder=resolve('tests/out/city-v2',tag);
function pixels(file){
  const buf=execFileSync('ffmpeg',['-loglevel','error','-threads','1','-i',file,'-frames:v','1',
    '-filter_threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{maxBuffer:2<<20});
  assert.equal(buf.length,1080*540*3);
  return buf;
}
for(const name of ['glass','booth'])for(const light of ['noon','night']){
  const path=resolve(folder,name+'-'+light);
  const a=pixels(path+'.png'),b=pixels(path+'-second.png');
  const stopped=readFileSync(path+'-held.png');
  const again=readFileSync(path+(process.argv.includes('--break-motion')?'-second.png':'-held-later.png'));
  assert.ok(stopped.equals(again),'scene changes under reduced motion at '+path);
  // Measurements are in pixels on the unedited 1080 x 540 study cameras.
  const [left,top,right,bottom]=name==='glass'?[132,272,219,363]:[276,294,349,357];
  let count=0;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=3*(x+1080*y);
    if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=3)count++;
  }
  assert(count>10,'no visible cafe motion in '+name+' '+light);
  console.log(name,light,count,'moving pixels in the occupied booth, held frames identical');
}
