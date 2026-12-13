// Pixel change over four centimetres of travel. Same viewport, road pose,
// time of day and car. No adjustment for normal camera motion.
import { PNG } from 'playwright-core/lib/utilsBundle';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const dir='tests/out/followup';
for (const tag of process.argv.slice(2)) {
  for (const [id,time] of [[124,'day'],[124,'night'],[209,'day'],[149,'day']]) {
    const [a,b]=['-0.02','0.02'].map(s=>PNG.sync.read(readFileSync(dir+'/'+tag+'-low-'+id+'-'+time+'-'+s+'.png')));
    assert.equal(a.width,b.width); assert.equal(a.height,b.height);
    let change=0, sum=0;
    for(let k=0;k<a.data.length;k+=4) {
      const distance=(Math.abs(a.data[k]-b.data[k])+Math.abs(a.data[k+1]-b.data[k+1])+Math.abs(a.data[k+2]-b.data[k+2]))/3;
      sum+=distance;
      if(distance>=24) change++;
    }
    console.log({tag,id,time,mean:+(sum/a.width/a.height).toFixed(2),pct:+(change*100/a.width/a.height).toFixed(2)});
  }
}
