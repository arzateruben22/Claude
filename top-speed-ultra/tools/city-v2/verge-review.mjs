// node tools/city-v2/verge-review.mjs service52-04 wet54-04 [--self-test]
// Controlled capture comparison. Reads raw PNGs and sidecars, changes neither.
// The windows are fixed before the final captures, from the earlier proof21.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const width=2556,height=1179;
const variants=['night','wet'];
const selected=process.argv.slice(2).filter(x=>!x.startsWith('--'));
assert(selected.length>0,'Specify at least one capture directory');
const windows={
  lane:[229,680,491,819],
  byPole:[1435,716,1557,812],
  verge:[1840,715,2153,808],
};
function verify(v,light){
  const rain=light==='wet',weather=rain?'rain':'clear';
  assert.equal(v.point,'harbor-04');
  assert.equal(v.time,'night');
  assert.equal(v.weather,weather);
  assert.equal(v.wet,+rain);
  assert.equal(v.lighting,light);
  assert.equal(v.actualQuality,'ultra');
  assert.equal(v.shape,'wide');
  assert.equal(v.dpr,3);
  assert.equal(v.gpu.lost,0);
  assert(v.probe.on&&v.probe.key.startsWith('night|'+weather+'|'),'reflection key');
  assert(v.probe.map.lit>0&&v.probe.map.bad===0,'reflection readback');
}
function sameCamera(a,b){
  for(const k of ['cam','id','lane','reverse','hudRoad','path','style'])assert.equal(a[k],b[k],k);
  for(const k of ['x','z','s','heading','lookYaw'])assert(Math.abs(a[k]-b[k])<.0001,'changed camera '+k);
  assert.deepEqual(a.canvas,b.canvas);
}
function measure(path){
  const png=readFileSync(path);
  assert.equal(png.readUInt32BE(16),width);
  assert.equal(png.readUInt32BE(20),height);
  const pixels=execFileSync('ffmpeg',['-threads','1','-loglevel','error','-i',path,
    '-filter_threads','1','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],
    {maxBuffer:4*width*height});
  assert.equal(pixels.length,width*height*3);
  const rows={};
  for(const [name,[l,t,r,b]] of Object.entries(windows)){
    let red=0,green=0,blue=0,warm=0;
    for(let y=t;y<b;y++)for(let x=l;x<r;x++){
      const i=3*(width*y+x);
      red+=pixels[i];green+=pixels[i+1];blue+=pixels[i+2];
      if(pixels[i]>125&&pixels[i]-pixels[i+1]>40)warm++;
    }
    const n=(r-l)*(b-t);
    rows[name]={pixels:n,rgb:[red,green,blue].map(x=>+(x/n).toFixed(2)),warmPercent:+(100*warm/n).toFixed(2)};
  }
  return rows;
}
let first;
for(const set of selected){
  let hash;
  for(const light of variants){
    const path=join('tests/out/city-v2',set,'harbor-04-'+light+'-ultra-wide');
    const v=JSON.parse(readFileSync(path+'.json','utf8'));
    verify(v,light);hash??=v.hash;
    assert.equal(v.hash,hash,'mixed build');
    first??=v;sameCamera(first,v);
    if(process.argv.includes('--self-test')){
      assert.throws(()=>verify({...v,probe:{...v.probe,key:'old'}},light),/reflection key/);
      assert.throws(()=>sameCamera(v,{...v,x:v.x+.25}),/changed camera/);
      assert.throws(()=>verify({...v,probe:{...v.probe,map:{...v.probe.map,bad:1}}},light),/readback/);
    }
    console.log(JSON.stringify({set,light,hash,calls:v.calls,triangles:v.tris,programs:v.programs,
      gpuPeakMiB:v.gpu.peak,probeKey:v.probe.key,measurements:measure(path+'.png')}));
  }
}
