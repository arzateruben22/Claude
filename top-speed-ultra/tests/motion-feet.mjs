// node tests/motion-feet.mjs [--break]  (break slides one supporting shoe)
// Independent heel/toe probes at the sole extents used by blocky/figure.ts
// and blocky/shape.ts. Measure world positions after skeletal transforms.
import assert from 'node:assert/strict';
import { actor, B, broken, cast, Three } from './motion-kit.mjs';

function trace(id, walk, hz, cadence=hz) {
  const p = actor(id), {anim,sk,group,dims} = p;
  const ankle = dims.ankleY, rear = id==='chad'?.096 : dims.legD*.5+.01*dims.s+.001;
  const front = id==='chad'?.216 : dims.footLen - rear + .01;
  const feet = [sk.bones[B.footL],sk.bones[B.footR]];
  const heel = new Three.Vector3(), toe = new Three.Vector3();
  const floor = (x,z)=>walk==='slope'?.07*z : walk==='curb' && z>=1.6 ? .15 : 0;
  group.userData.footHeight = floor;
  const marks = [null,null];
  let drift=0, below=0, support=0, gap=0;
  const dt=1/hz;
  for(let tick=0;tick<hz*4;tick++) {
    const t=tick*dt;
    const v=walk==='idle'?0:1.25*Math.max(0,Math.min(1,(t-.3)*3,(3.3-t)*4));
    const theta=walk==='corner'?Math.max(0,Math.min(Math.PI/2,3*(t-1.2))):0;
    group.rotation.y=theta;
    group.position.x+=v*dt*(walk==='side'?1:Math.sin(theta));
    group.position.z+=v*dt*(walk==='side'?0:walk==='back'?-1:Math.cos(theta));
    group.position.y=floor(group.position.x,group.position.z);
    anim.play(v>0?'walk':'idle');
    if(tick%(hz/cadence)===0) p.update(tick===0 ? dt : 1/cadence);
    else anim.carryStep(group,dt);
    if (broken && tick===3) feet[0].position.x+=.02;
    group.updateMatrixWorld(true);
    for(let j=0;j<2;j++) {
      const foot=feet[j];
      toe.set(0,-ankle,front).applyMatrix4(foot.matrixWorld);
      heel.set(0,-ankle,-rear).applyMatrix4(foot.matrixWorld);
      const low=Math.min(toe.y-floor(toe.x,toe.z),heel.y-floor(heel.x,heel.z));
      below=Math.max(below,-low);
      const f=anim.feet[j];
      if (!f.down) { marks[j]=null;continue; }
      const contact=f.pitch>=0 ? toe : heel;
      support++;
      gap=Math.max(gap,low);
      if(!marks[j])marks[j]={heel:heel.clone(),toe:toe.clone()};
      const anchor=f.pitch>=0?marks[j].toe:marks[j].heel;
      drift=Math.max(drift,Math.hypot(contact.x-anchor.x,contact.z-anchor.z));
    }
  }
  return {drift,below,gap,support};
}

let failures=0;
for(const walk of ['idle','walk','side','back','corner','slope','curb']) {
  const rows=[];
  for(const id of cast) for(const hz of [30,60,120]) rows.push({id,hz,...trace(id,walk,hz)});
  if (walk==='walk' || walk==='corner') {
    for(const id of cast) for(const cadence of [30,5]) rows.push({id:id+'@'+cadence+' poses/s',hz:60,...trace(id,walk,60,cadence)});
  }
  const worst = key => rows.reduce((a,b)=>a[key]>=b[key]?a:b);
  const label = key => {const w=worst(key);return (100*w[key]).toFixed(3)+' cm ('+w.id+' at '+w.hz+')'};
  const ok=rows.every(r=>r.support>100 && r.drift<.01 && r.below<.01 && r.gap<.01);
  console.log(ok?'PASS':'FAIL',walk,'drift',label('drift'),'below',label('below'),'gap',label('gap'));
  if(!ok) failures++;
}
assert.equal(failures,0,'Sole contact failed');
