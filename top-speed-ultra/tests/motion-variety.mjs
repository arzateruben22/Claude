// node tests/motion-variety.mjs [--break]
// Five neighbors in each of four conversation groups, same 60 s elapsed.
// The fault injection gives the first two people identical gesture slots.
import assert from 'node:assert/strict';
import { actor, B, broken, cast, G, range, Three } from './motion-kit.mjs';
const schedules = [], signatures = new Set();
let worst = 0;
for (let j=0;j<20;j++) {
  const p=actor(cast[j%cast.length], 983+71*j);
  const { anim, sk, group } = p, slot = broken && j===1 ? 0 : j%5;
  group.userData.restSlot = slot;
  const shifts = [], samples = [], x=[], z=[];
  const point = new Three.Vector3(), base = [null,null];
  const times = [];
  for(let i=0;i<60*30;i++){
    const t = group.userData.restTime = (i+1)/30;
    p.update(1/30);
    group.updateMatrixWorld(true);
    const root = sk.root.position;
    if(x.length&&Math.sign(root.x)!==Math.sign(x.at(-1))) shifts.push(t);
    x.push(root.x); z.push(root.z);
    if(i%15===0)samples.push(sk.bones[B.chest].quaternion.x.toFixed(3));
    for(let side=0;side<2;side++) {
      sk.bones[side?B.footL:B.footR].getWorldPosition(point);
      base[side]??=point.clone();
      worst=Math.max(worst,base[side].distanceTo(point));
    }
    const start=G.socialStart(anim.ph,Math.floor(t/18));
    if(t>=start&&t-start<1/30)times.push({act:G.socialAct(t,slot), t});
  }
  assert(times.length>=3 && shifts.length>=3, 'Held a pose for a minute');
  for(let i=1;i<shifts.length;i++) assert(shifts[i]-shifts[i-1]>=5 && shifts[i]-shifts[i-1]<=20, 'Weight shift outside 5–20 s');
  assert(range(x)>.05 && range(z)>.012,'Pressure never shifts between the feet');
  if(slot || j%5) for(const other of schedules.slice(j-j%5)) for(const a of other) for(const b of times) {
    assert(a.act!==b.act || Math.abs(a.t-b.t)>=5, 'Neighbor repeated a gesture in less than five seconds');
  }
  schedules.push(times); signatures.add(samples.join(','));
}
assert.equal(signatures.size,20,'Two people have the same movement trace');
assert(worst<.01,'Planted foot moved');
console.log('20 independent idle traces,',schedules.flat().length,'acts, peak ankle drift', (worst*1000).toFixed(3),'mm');

// Watch the regulars for a minute on parallel straight paths at equal speed.
// Compare every support change, then compare the 60-second activity trace.
// Unlike checking independent random seeds, these signatures must actually
// differ in the body animation at the same wall clock times.
const plants=new Set();
for(let j=0;j<20;j++){
  const p=actor(cast[j%cast.length],983+71*j);
  p.anim.play('walk');
  const marks=[];
  let prior=3;
  for(let i=0;i<1800;i++) {
    p.group.position.z+=1.25/30;
    p.update(1/30);
    const state = (p.anim.feet[0].down?1:0)|(p.anim.feet[1].down?2:0);
    if(prior!==state) marks.push(i*4+state);
    prior=state;
  }
  assert(marks.length>100,'Gait stopped during the walk');
  plants.add(marks.join(','));
}
assert.equal(plants.size,20,'Two walkers matched for a minute');
console.log(plants.size,'distinct 60-second contact traces at 1.25 m/s');
