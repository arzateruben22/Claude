// node tests/motion-tread.mjs [--break]
// Measure both directions while the hips are moving, before the seated
// endpoint checked by motion-seat. Use the plate centre as a fixed frame.
import assert from 'node:assert/strict';
import {actor,cast,B,Three,broken} from './motion-kit.mjs';
const p=new Three.Vector3(),check=(v,note)=>assert(v<.005,note+' '+(1000*v).toFixed(2)+' mm');
let failed=0;
for(const hz of [30,60,120]){
  let worst=0,high=0,visits=0,points=0;
  for(const side of [-1,1])for(const id of cast){
    const a=actor(id),g=a.group,dt=1/hz,face=side*.81,s=Math.sin(face),c=Math.cos(face);
    const dx=.55*s+side*.14*c,dz=.55*c-side*.14*s;
    const ankle=a.sk.bones[side===1?B.footR:B.footL];
    function stand(){
      g.position.set(dx,0,dz);g.rotation.y=face+side*.34;g.userData.floor=0;g.userData.seatKind=undefined;
      a.anim.play('idle');
    }
    stand();a.update(0);
    for(let k=0;k<hz;k++)a.update(dt);
    g.userData.seatKind=side>0?'stool':'hightop';
    g.position.set(0,.31,0);g.rotation.y=face;a.anim.play('sit');
    for(const mount of [true,false]){
      if(!mount)stand();
      let anchor;
      for(let k=1;k<=2.5*hz;k++){
        a.update(dt);
        const u=mount?k*dt/1.9:1-k*dt/1.9;
        if(u<.49||u>.89)continue;
        if(broken&&k===Math.round(hz*1.17))ankle.position.x+=.03;
        ankle.getWorldPosition(p);
        if(!anchor)anchor=p.clone();
        worst=Math.max(worst,Math.hypot(p.x-anchor.x,p.z-anchor.z));
        high=Math.max(high,Math.abs(p.y-a.dims.ankleY-.465));
        points++;
      }
      assert(anchor&&Math.abs(anchor.x*c-anchor.z*s)<.20&&Math.abs(anchor.z*c+anchor.x*s-.13)<.15,'Missing the plate');
      visits++;
    }
  }
  console.log(hz,'Hz,',visits,'transfers,',points,'samples, drift mm',(1000*worst).toFixed(3),'vertical error mm',(1000*high).toFixed(3));
  try{check(worst,'Planted ankle moved');check(high,'Ankle above or below tread')}catch(e){failed++;console.error(e.message)}
}
assert.equal(failed,0,'Bad support during transfer');
