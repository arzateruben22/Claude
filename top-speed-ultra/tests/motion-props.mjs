// node tests/motion-props.mjs [--break]
// No draw context. Trace the stroke relative to the breastbone to rule
// out an apparent "reach" caused entirely by a torso lean or camera move.
import {actor,B,cast,Three,broken,G} from './motion-kit.mjs';
import assert from 'node:assert/strict';
const v=new Three.Vector3();
for(const id of cast){
  let count=0;
  const signatures=new Set();
  for(const name of ['pay','tray','door','lean-wall','lean-car','lean-rail']) {
    const a=actor(id),other=actor(id), b=a.sk.bones;
    for(let j=0;j<60;j++){a.update(1/60);other.update(1/60)}
    if(!(broken&&name==='tray'))a.anim.signals.start(name);
    const trace=[];
    let peak=0,tail=0,reach=0,back=0,rise=0,hold=0;
    for(let i=0;i<152;i++){
      a.update(1/60);other.update(1/60);
      const x=b[B.armR].quaternion.angleTo(other.sk.bones[B.armR].quaternion);
      peak=Math.max(peak,x);tail=x;
      b[B.chest].worldToLocal(G.handPoint(b,false,v));
      if(i%10===0)trace.push(Math.round(x*100),Math.round(100*v.y));
      if(i===48){reach=v.z;hold=v.y}
      if(i===88){back=reach-v.z;rise=v.y-hold}
    }
    assert(peak>.1 && tail<.005,name+' did not rise and release for '+id);
    if(name==='tray'||name==='pay'||name==='door'){
      assert(reach>.24&&back>.08,name+' reach '+reach+' and release '+back+' for '+id);
      if(name==='tray')assert(rise>.025,'Lift the drink before returning '+id+' '+rise);
      count++;
    }
    signatures.add(trace.join(','));
  }
  assert.equal(signatures.size,6);
  console.log('PASS',id,signatures.size,'distinct overlays,',count,'reaches followed by withdrawal');
}
