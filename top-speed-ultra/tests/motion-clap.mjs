// node tests/motion-clap.mjs [--break]
// Check contact planes on the crowd's block hands and the cast's actual
// HandRig. Rings, thumbs and the outer mesh still need visual review.
import assert from 'node:assert/strict';
import {actor,G,Three,B,cast,broken} from './motion-kit.mjs';

const points=[new Three.Vector3(),new Three.Vector3()], normals=points.map(()=>new Three.Vector3());
const basis=new Three.Vector3(), previous=[new Three.Vector3(),new Three.Vector3()];
const failures=[];
for(const detailed of [false,true])for(const id of cast){
  const stats={gap:0,contacts:99,rate:0,speed:0,overlap:0,normal:-1};
  for(const hz of [30,60,120]){
    const p=actor(id,73),dt=1/hz;
    const b=p.sk.bones,a=p.rig.armAngle,d=p.dims;
    const look=G.LOOKS[id],size=look.sculpt?(G.inSuit(look)?G.SUIT_GROW:G.HAND_GROW):1;
    const rig=detailed?new G.HandRig(id,b,p.rig.joints,a,b.length,size,id==='chad'):null;
    p.options={seed:73};
    p.group.rotation.y=.64;p.group.position.set(3,.5,-2);
    const clips=new G.ClipLayer();
    for(let j=0;j<hz;j++)p.update(dt);
    clips.play(p,'clap',{phase:.37});
    const joints=[B.armL,B.armR,B.foreL,B.foreR,B.handL,B.handR];
    const old=joints.map(i=>b[i].quaternion.clone());
    let taps=0,together=false;
    for(let j=1;j<2.5*hz;j++) {
      p.update(dt);clips.apply(p,dt);rig?.update(dt,j*dt);
      if(broken)b[B.handL].position.x+=.04;
      for(let k=0;k<joints.length;k++){
        const q=b[joints[k]].quaternion;
        stats.rate=Math.max(stats.rate,hz*old[k].angleTo(q));old[k].copy(q);
      }
      const chest=b[B.chest];chest.updateWorldMatrix(true,true);
      basis.set(1,0,0).transformDirection(chest.matrixWorld);
      for(let i=0;i<2;i++){
        const sd=i?-1:1,h=b[i?B.handR:B.handL];
        const n=normals[i],u=h.userData;
        if(detailed){
          n.copy(u.palmWay);
          points[i].copy(u.palmAt).addScaledVector(n,u.palm);
        }else{
          n.set(-sd*Math.cos(a),-Math.sin(a),0);
          points[i].set(sd*Math.sin(a),-Math.cos(a),0).multiplyScalar(.39*d.hand)
            .addScaledVector(n,.42*d.arm);
        }
        points[i].applyMatrix4(h.matrixWorld);
        n.transformDirection(h.matrixWorld);
        if(j>1)stats.speed=Math.max(stats.speed,hz*points[i].distanceTo(previous[i]));
        previous[i].copy(points[i]);
      }
      if(broken)b[B.handL].position.x-=.04;
      if(j/hz<.35||j/hz>1.85)continue;
      const gap=points[0].distanceTo(points[1]);
      stats.gap=Math.max(stats.gap,gap);
      stats.overlap=Math.max(stats.overlap,points[1].dot(basis)-points[0].dot(basis));
      if(gap<.02){
        if(!together)taps++;
        together=true;
        stats.normal=Math.max(stats.normal,normals[0].dot(normals[1]));
      }else if(gap>.065)together=false;
    }
    stats.contacts=Math.min(stats.contacts,taps);
  }
  const s=stats;
  console.log(id,detailed?'sculpted':'block','minimum taps',s.contacts,'opening',s.gap.toFixed(3),'m, penetration',s.overlap.toFixed(4),
    'm, normal',s.normal.toFixed(2),'peak',s.rate.toFixed(2),'rad/s',s.speed.toFixed(2),'m/s');
  if(s.contacts<3||s.contacts>5||s.gap<.105||s.gap>.46||s.overlap>.004||s.normal>-.9||s.rate>18||s.speed>5.5)failures.push(id);
}
assert.deepEqual(failures,[],'Clap contact, opening, orientation or speed');
