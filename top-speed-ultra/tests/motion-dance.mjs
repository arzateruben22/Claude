// node tests/motion-dance.mjs [--break]
// Actual rig, both venue tempi. The audio input is just a clock.
// Verify the support shoe, independent styles, and recovery from a
// playback restart. No audio context, sound or network is used.
import {actor,G,B,cast,Three,broken} from './motion-kit.mjs';
import assert from 'node:assert/strict';
const dt=1/60, q=new Three.Vector3();
assert(new Set(G.DANCES).size>=8);
for(const bpm of [96,118]){
  const clock={beat:0,bpm};G.startBeat(clock);
  const motions=new Set();
  let worst=0,count=0,drift=0;
  for(const name of [...G.DANCES,...G.STAFF_CLIPS]){
    clock.beat=0;
    const a=actor(cast[0]),b=a.sk.bones;
    a.options={seed:77};
    a.dance=(x,y,z)=>a.anim.dance(b,a.sk.rest,0,x,y,z);
    for(let j=0;j<34;j++)a.update(dt);
    const clips=new G.ClipLayer();
    clips.play(a,name,{phase:0});
    const mark=[],step=clock.bpm/60*dt;
    let phase=0,peak=0;
    const initial=b[B.armR].quaternion.clone();
    for(let j=1;j<=165;j++){
      clock.beat=j*step;
      phase=G.advanceBeat(phase,dt,clock.bpm/60,clock.beat);
      drift=Math.max(drift,Math.abs(phase-clock.beat));
      a.update(dt);clips.apply(a,dt);
      if(broken&&j===63)b[B.root].position.y+=.04;
      const h=Math.min(b[B.footR].getWorldPosition(q).y,b[B.footL].getWorldPosition(q).y)-a.dims.ankleY;
      worst=Math.max(worst,Math.abs(h));
      if(j%9===0)mark.push(Math.round(100*b[B.head].quaternion.x),Math.round(100*b[B.chest].quaternion.y));
      peak=Math.max(peak,initial.angleTo(b[B.armR].quaternion));
    }
    if(G.DANCES.includes(name))motions.add(mark.join(','));
    else assert(peak>.12,'Staff did not reach '+name);
    count++;
  }
  G.stopBeat(clock);
  console.log(bpm,'BPM',count,'clips',motions.size,'dance signatures, supporting shoe',worst.toFixed(5),'m, beat drift',drift.toFixed(6));
  assert(drift<.001&&motions.size===G.DANCES.length&&worst<.01,'Support, beat or variety');
  assert(Math.abs(G.advanceBeat(1,dt,2,87.44)-1)<.09,'Restart jump');
}
