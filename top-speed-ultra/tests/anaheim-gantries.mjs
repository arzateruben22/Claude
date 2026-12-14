// node tests/anaheim-gantries.mjs — sweep the chase camera without a GPU.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const result=await build({
  stdin:{contents:`export {Network} from './src/game/world/Network';
    export {ORIGIN} from './src/game/world/Path';
    export {StreetGraph,EAST,SOUTH} from './src/game/anaheim/StreetGraph';
    export {GantryGuard} from './src/game/anaheim/Gantry';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {Network,StreetGraph,EAST,SOUTH,ORIGIN,GantryGuard}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
import {Vector3,Box3,Ray} from 'three';
const graph=new StreetGraph(undefined,undefined,await Network.load()), city={graph,lift:0};
const base=typeof graph.ramps[0].gap!=='function';
const guard=new GantryGuard(), world=y=>graph.base+y+city.lift;
let checked=0,miss=0,poles=0,boards=0,normal=0,altered=0,largest=0,settle=0,postStep=0,boardStep=0;
for(const link of graph.ramps) {
  const p=link.path(), sign=base ? {s:29,offset:link.width+1}:link.sign;
  if(!sign) {miss++;continue;}
  const q=p.sample(sign.s), s=Math.sin(q.h),c=Math.cos(q.h);
  const panel=base ? 3.64 : Math.abs(sign.offset);
  const post=sign.offset;
  const boxes=[
    new Box3(new Vector3(post-.1,-.1,-.1),new Vector3(post+.1,6.1,.1)),
    new Box3(new Vector3(-panel,base?5.015:5.02,-.09),new Vector3(panel,base?6.225:6.58,.09)),
    new Box3(new Vector3(-panel+.05,5.05,base?-.16:-.14),new Vector3(panel-.05,base?6.2:6.53,base?-.16:-.14)),
  ];
  if(!base)boxes.push(new Box3(new Vector3(-.8,4.955,-.085),new Vector3(.8,5.025,.085)));
  const loc=(u,h,v)=>{
    const x=q.x-u*c+v*s,z=q.z+u*s+v*c;
    return new Vector3(x-ORIGIN.x,world(h)+x*EAST+z*SOUTH,z-ORIGIN.z);
  };
  const inv=e=>{
    const x=e.x+ORIGIN.x, z=e.z+ORIGIN.z;
    return new Vector3(-(x-q.x)*c+(z-q.z)*s,e.y-world(0)-x*EAST-z*SOUTH,(x-q.x)*s+(z-q.z)*c);
  };
  function clear(car,eye,pad) {
    const a=inv(car),b=inv(eye);a.y+=.8;
    const length=a.distanceTo(b), ray=new Ray(a,b.clone().sub(a).normalize());
    return boxes.every(box=>{
      const hit=ray.intersectBox(box.clone().expandByScalar(pad),new Vector3());
      return !hit || hit.distanceTo(a)>length;
    });
  }
  for(const origin of [[0,0],[q.x+19.5,q.z-54.25]]) for(const lift of [-11.8,0,17.7]){
    [ORIGIN.x,ORIGIN.z]=origin;city.lift=lift;
    for(const k of [-1,1]) {
      const car=loc(post-1.1*k,0,4),eye=loc(post+1.1*k,2.8,-4);
      const length=eye.clone().sub(car).setY(0).length();
      guard.apply(null,car,eye,0);
      assert(!clear(car,eye,0));
      guard.apply(city,car,eye,1/60);
      assert(clear(car,eye,.12),'post '+link.departure.ramp.id);
      assert(Math.abs(eye.clone().sub(car).setY(0).length()-length)<1e-6);
      const a=eye.clone();guard.apply(city,car,eye.copy(loc(post+1.1*k,2.8,-4)),0);
      assert(eye.distanceTo(a)<1e-6,'paused post hold');
      poles++;
      const high=loc(0,6.7,-.95), origin=loc(0,0,6);
      guard.apply(null,origin,high,0);
      assert(!clear(origin,high,0));
      guard.apply(city,origin,high,1/60);
      assert(clear(origin,high,.15),'board '+link.departure.ramp.id);
      assert(inv(high).y>4.6,'board correction preserves chase height');
      boards++;
      let last=10;
      const safe=loc(0,2.6,-6);
      for(let i=0;i<60;i++) {
        const e=safe.clone(); guard.apply(city,origin,e,1/60);
        assert(clear(origin,e,0));
        const delta=e.distanceTo(safe); assert(delta<=last); last=delta;
      }
      settle=Math.max(settle,last);assert(last<.001);
      const disabled=safe.clone();guard.apply(null,origin,disabled,1/60);
      assert.deepEqual(disabled,safe);
    }
    checked++;
  }
  // Check the flared approach to a fixed high lens and a lateral close pass.
  // The independent clearance boxes include the label and downlight.
  for(const kind of ['post','board']) {
    const hold=new GantryGuard();
    let prev=new Vector3();
    for(let i=0;i<=150;i++) {
      const v=6-i*.05;
      const car=kind==='post' ? loc(post-1,0,v+4):loc(0,0,v+6);
      const wanted=kind==='post' ? loc(post+1,2.9,v-4):loc(0,5.48,v-2);
      const eye=wanted.clone();
      hold.apply(city,car,eye,1/60);
      assert(clear(car,eye,.12),'sweep '+kind+' '+link.departure.ramp.id+' '+i);
      const correction=eye.clone().sub(wanted);
      const jump=prev.distanceTo(correction);
      if(kind==='post') postStep=Math.max(postStep,jump); else boardStep=Math.max(boardStep,jump);
      prev=correction;
    }
  }
  if(!base) {
    const car=loc(0,0,6), eye=loc(0,6.7,-.95), original=eye.clone();
    link.sign=undefined;
    new GantryGuard().apply(city,car,eye,1/60);
    assert.deepEqual(eye,original,'missing R2 sign');
    link.sign=sign;
  }
  // Ordinary 30 and 60 Hz runs use the actual curved ramp, rendered lift,
  // smoothed chase direction, vertical spring and phone/landscape offsets.
  for(const fps of [30,60])for(const back of [6.6,8.2])for(const speed of [9,18,26]) {
    const dt=1/fps, f=new Vector3(Math.sin(p.heading(0)),0,Math.cos(p.heading(0)));
    let y=0;
    for(let i=0;i*dt*speed<Math.min(p.len,sign.s+18);i++) {
      const a=p.at(i*dt*speed,0), k=Math.min(1,i*dt*speed/link.departure.station);
      city.lift=link.departure.rise*k*k*(3-2*k);
      const car=new Vector3(a.x-ORIGIN.x,a.y+city.lift,a.z-ORIGIN.z);
      f.lerp(new Vector3(Math.sin(a.h),0,Math.cos(a.h)),1-Math.exp(-dt*4)).normalize();
      const up=back===6.6?2.25:2.9;
      y=i?y+(car.y+up-y)*(1-Math.exp(-8*dt)):car.y+up;
      const e=car.clone().addScaledVector(f,-back);e.y=y;
      const prev=e.clone();guard.apply(city,car,e,dt);
      if(e.distanceTo(prev)>1e-6) altered++;
      largest=Math.max(largest,e.distanceTo(prev));normal++;
      assert(clear(car,e,0),'crossing '+link.departure.ramp.id);
    }
  }
}
console.log({base,ramps:graph.ramps.length,miss,checked,poles,boards,normal,altered,largest,settle,postStep,boardStep});
assert(postStep<.1 && boardStep<.1);assert.equal(altered,0);
