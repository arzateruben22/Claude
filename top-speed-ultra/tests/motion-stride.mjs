// node tests/motion-stride.mjs [--break]
// Read the silhouette from world-space wrists and ankles, not the
// animator's reference phase. A delayed or same-side pump must fail.
import assert from 'node:assert/strict';
import {actor,cast,B,Three,range,broken} from './motion-kit.mjs';

const failures=[];
const rad=180/Math.PI;
for(const id of cast) {
  const p=actor(id),{group,sk,anim}=p,b=sk.bones;
  const v=new Three.Vector3(),w=v.clone();
  const separation=(i,j)=>b[i].getWorldPosition(v).z-b[j].getWorldPosition(w).z;
  const elbow=[B.foreL,B.foreR],prev=elbow.map(i=>b[i].quaternion.clone());
  let peak=0, armDrive=0;
  const swings=[], arcing=[], opposing=[];
  for(const speed of [1.35,2.3,3,4.3,0]){
    const lift=[], swing=[];
    let xy=0,xx=0,yy=0;
    for(let i=0;i<180;i++){
      group.position.z+=speed/60;
      anim.play(speed?'walk':'idle');
      p.update(1/60);
      if(broken && !speed && i===5)b[B.foreL].rotation.x-=.55;
      for(let j=0;j<2;j++){
        const q=b[elbow[j]].quaternion;
        peak=Math.max(peak,prev[j].angleTo(q)*rad);
        prev[j].copy(q);
      }
      if(i<60||speed===0)continue;
      const x=separation(B.handL,B.handR);
      const y=separation(B.footR,B.footL);
      xy+=x*y;xx+=x*x;yy+=y*y;
      lift.push(b[B.hips].getWorldPosition(v).y);
      swing.push(b[B.armL].rotation.x*rad);
    }
    if(speed){
      opposing.push(xy/Math.sqrt(xx*yy));
      arcing.push(range(lift)*100);
      swings.push(range(swing));
    } else armDrive=anim.armRun;
  }
  // Review thresholds for these rigs. A shoulder stroke is measured from
  // one extreme to the other. The elbow cap includes a full sprint release.
  const good=opposing.every(x=>x>.9) && swings[0]>40 && swings[0]<68 &&
    swings[1]>64 && swings[2]>80 && swings[3]>84 &&
    arcing[0]>1.4 && arcing.slice(2).every(x=>x>2.6 && x<5.1) &&
    peak<12 && armDrive<.002;
  console.log(good?'PASS':'FAIL',id,'walk/jog/run/sprint opposition',opposing.map(x=>x.toFixed(2)).join('/'),
    'hip cm',arcing.map(x=>x.toFixed(2)).join('/'),'arm degrees',swings.map(Math.round).join('/'),
    'elbow max degrees per 60Hz tick',peak.toFixed(2));
  if(!good)failures.push(id);
}
// The idle clock continues during travel. A scheduled fidget must not
// enter at full height just because the walk ended during its hold.
for(const id of cast){
  const p=actor(id),b=p.sk.bones;
  const v=new Three.Vector3(),w=v.clone();
  let below=Infinity;
  for(let i=0;i<108;i++){
    const moving=i>=15&&i<69;
    if(moving)p.group.position.z+=1.4/60;
    p.anim.play(moving?'walk':'idle');
    p.update(1/60);
    if(i<81)continue;
    if(broken&&i===89)b[B.handL].position.y+=.6;
    for(const [a,h] of [[B.armL,B.handL],[B.armR,B.handR]]){
      const drop=b[a].getWorldPosition(v).y-b[h].getWorldPosition(w).y;
      below=Math.min(below,drop);
    }
  }
  console.log(id,'minimum wrist drop below shoulder after walk cm',(100*below).toFixed(1));
  if(below<.2)failures.push(id);
}
assert.deepEqual(failures,[],'Gait opposition, spring or release');
