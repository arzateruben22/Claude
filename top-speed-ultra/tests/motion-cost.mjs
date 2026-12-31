// node --expose-gc tests/motion-cost.mjs [--break] [--base=/path/to/original/top-speed-ultra]
// Reproducible CPU preflight for staggered animation. Does not measure
// the venue renderer or Apple hardware. For those use separate captures.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {G,cast,actor,loadRig,broken} from './motion-kit.mjs';
assert.ok(global.gc,'Run node --expose-gc tests/motion-cost.mjs');
const base=resolve(process.argv.find(x=>x.startsWith('--base='))?.slice(7)??'tests/out/motion/frozen');
assert.ok(existsSync(resolve(base,'src/onfoot/people/anim.ts')),'First prepare the frozen baseline per docs/motion/BASELINE.md');
const old=await loadRig(base);
const count=48, now=()=>{const p=process.cpuUsage();return (p.user+p.system)/1000};
const heap=()=>{global.gc();const p=process.memoryUsage();return p.heapUsed+p.arrayBuffers};
function create(game) {
  const crowd=[];
  for(let i=0;i<count;i++){
    const person=actor(cast[i%cast.length],1000+i,game);
    const speed=i%9===0?2.7:i%3===0?1.25:0;
    person.anim.play(speed?'walk':i%5===0?'talk':'idle');
    if(game===G && G.Utterance) {
      let seed=i*37+5;
      const voice=new G.Utterance(()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      person.anim.voice=voice;
      if(i%5===0)voice.say('Ready for another drive?',30);
    }
    crowd.push({person,speed,every:i<16?2:i<36?6:12});
  }
  return crowd;
}
function sample(crowd,start,length) {
  const t0=now();
  for(let frame=start;frame<start+length;frame++) {
    for(let i=0;i<count;i++) {
      const {person:p,speed,every}=crowd[i];
      p.group.position.z+=speed/60;
      if((frame+i)%every===0){
        p.anim.voice?.step(every/60,0);
        p.update(every/60);
      }else if(speed&&p.anim.carryStep)p.anim.carryStep(p.group,1/60);
    }
  }
  return (now()-t0)/length;
}
sample(create(old),0,60); sample(create(G),0,60);
// Eliminate load-order bias. Keep both copies alive while measuring
// retained memory, once with the original first, once with the new first.
const h0=heap(),a=create(old),h1=heap(),b=create(G),h2=heap();
const c=create(G),h3=heap(),d=create(old),h4=heap();
const aBytes=(h1-h0+h4-h3)/2,bBytes=(h2-h1+h3-h2)/2;
const dm=bBytes-aBytes;
assert.equal(a.length+b.length+c.length+d.length,count*4);
console.log('Retained bytes per 48 rigs, baseline',Math.round(aBytes),'current',Math.round(bBytes));
const before=[],after=[];
for(let j=0;j<7;j++){
  const start=120*j;
  if(j%2){before.push(sample(a,start,120));after.push(sample(b,start,120))}
  else{after.push(sample(b,start,120));before.push(sample(a,start,120))}
}
const mid=values=>values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)];
const delta=mid(after)-mid(before);
const size=which=>gzipSync(readFileSync(resolve('tests/out/motion/kits/'+process.pid+'-'+which+'.mjs'))).length;
const bytes=size('local')-size('control');
const retained=dm+(broken?8*1048576:0);
console.log('Rig preflight only.',count,'actors. Median CPU ms/frame old',mid(before).toFixed(3),'new',mid(after).toFixed(3),'delta',delta.toFixed(3));
console.log('Retained rig delta',retained,'bytes. Gzip difference of measurement bundles',bytes,'bytes.');
assert.ok(delta<=.5,'CPU budget');
assert.ok(retained<=4*1048576,'Rig memory budget');
assert.ok(bytes<=1.5*1048576,'Preflight module budget');
