// Inspect the same-weather A/B image pairs in workshop/rain54.
// The strict cross-weather probe test remains separate in verge-review.mjs.
// This reports statistics only. It never certifies a whole-frame comparison.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const root='docs/city-v2/workshop/rain54';
const width=2556,height=1179;
const windows={lane:[229,680,491,819],byPole:[1435,716,1557,812],verge:[1840,715,2153,808]};
function read(set,light){
 const path=join(root,set,'harbor-04-'+light+'-ultra-wide');
 const v=JSON.parse(readFileSync(path+'.json','utf8'));
 assert.equal(v.point,'harbor-04');
 assert.equal(v.lighting,light);
 assert.equal(v.time,'night');
 assert.equal(v.weather,light==='wet'?'rain':'clear');
 assert.equal(v.wet,+(light==='wet'));
 assert.equal(v.gpu.lost,0);
 assert(v.probe.on && v.probe.map.lit>0 && v.probe.map.bad===0);
 const png=readFileSync(path+'.png');
 assert.equal(png.readUInt32BE(16),width);
 assert.equal(png.readUInt32BE(20),height);
 const pixels=execFileSync('ffmpeg',['-threads','1','-loglevel','error','-i',path+'.png',
   '-filter_threads','1','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],
   {maxBuffer:4*width*height});
 assert.equal(pixels.length,width*height*3);
 return {v,pixels};
}
function same(a,b){
 for(const k of ['cam','id','lane','reverse','hudRoad','path','style','actualQuality','dpr','shape',
   's','x','z','heading','speed','lookYaw','canvas','weather','wet','time'])assert.deepEqual(a[k],b[k],k);
 for(const k of ['key','cycles','step'])assert.equal(a.probe[k],b.probe[k],k);
 assert.equal(a.ms.length,b.ms.length);
 assert.notEqual(a.hash,b.hash);
}
for(const light of ['night','wet']){
 const {v:a,pixels:p}=read('service52-04',light),{v:b,pixels:q}=read('wet54-04',light);
 const settled=a.probe.key.startsWith('night|'+a.weather+'|');
 console.log(light,settled?'Car probe key current':'STALE CAR PROBE. Whole-frame comparison invalid.',a.probe.key);
 for(const [name,[l,t,r,d]] of Object.entries(windows)){
   const count=(r-l)*(d-t);
   function stats(rgb){
     let red=0,green=0,blue=0,warm=0;
     for(let y=t;y<d;y++)for(let x=l;x<r;x++){
       const i=3*(width*y+x);
       red+=rgb[i];green+=rgb[i+1];blue+=rgb[i+2];
       if(rgb[i]>125&&rgb[i]-rgb[i+1]>40)warm++;
     }
     return {rgb:[red,green,blue].map(n=>+(n/count).toFixed(2)),warmPercent:+(100*warm/count).toFixed(2)};
   }
   console.log(JSON.stringify({name,count,original:stats(p),revised:stats(q)}));
 }
 console.log("Station difference in metres",a.x-b.x,a.z-b.z);
 // Retain the strict station failure after reporting independent samples.
 assert.throws(()=>same(b,{...b,x:b.x+.0001}),/x/);
 assert.throws(()=>same(b,{...b,probe:{...b.probe,step:0}}),/step/);
 same(a,b);
}
