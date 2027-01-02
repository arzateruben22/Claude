// node tests/motion-neutral.mjs [--break]
// Force the second animator to reconstruct its neutral pose on every
// sample. The first one keeps the cache through changes to the fit.
import {actor,cast,broken} from './motion-kit.mjs';
import assert from 'node:assert/strict';
let poses=0;
for(const id of cast){
 const a=actor(id),b=actor(id);
 for(let i=0;i<480;i++){
   b.anim.neutral=undefined;
   if(broken&&i===40)a.anim.neutral.fill(0);
   for(const r of [a,b]){
     const act=['idle','walk','walk','talk','laugh','idle','sit','idle'][Math.floor(i/60)];
     if(i===130)r.anim.stance={hang:4,fwd:-1,bend:4,knees:1};
     if(i===171)r.anim.stance.fwd+=1.25;
     if(i===192)r.anim.stance=null;
     if(i===213)r.anim.body.posture=.3;
     if(act==='walk')r.group.position.z+=i<120?.019:.057;
     r.anim.play(act);
     if(act==='walk'&&i%2)r.anim.carryStep(r.group,1/60);
     else r.update(act==='walk'?1/30:1/60);
   }
   assert(a.anim.neutral instanceof Float64Array);
   assert(a.sk.bones[0].position.equals(b.sk.bones[0].position),id+' root '+i);
   for(let k=0;k<a.sk.bones.length;k++)assert(a.sk.bones[k].quaternion.equals(b.sk.bones[k].quaternion),id+' pose '+i+' bone '+k);
   poses++;
 }
 console.log(id,'matched 480');
}
console.log(poses,'matched exactly');
