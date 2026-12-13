// The test driver follows the road locally. Its only submission is a series
// of small input batches. The independent server car must cross the line.
import assert from 'node:assert/strict';
import { course } from '../server/club/mile.mjs';
const {net,car,start,road,MILE,SPEC} = await course();
function drive(gas) {
  const p = car(), inputs = [];

  for (let tick=0;tick<14400;tick++) {
    if (tick%6===0) {
      const v = Math.max(2,p.vx);
      const target = road.at(p.s+Math.max(9,6+.75*v),road.laneCenter(1));
      const dx=target.x-p.x, dz=target.z-p.z;
      const k = 2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/(dx*dx+dz*dz);
      const L = SPEC.a+SPEC.b, delta = Math.atan(L*k)+.55*(k*v-p.r)*L/v;
      inputs.push([gas,0,Math.round(1000*Math.max(-1,Math.min(1,-delta/p.maxDelta())))]);
    }
    p.step(1/120,{steer:inputs.at(-1)[2]/1000,throttle:gas/1000,brake:0,handbrake:false},road,net);
    if (p.impacts.length||p.d<road.edgeL+SPEC.halfW||p.d>road.edgeR-SPEC.halfW) throw Error('Test driver left the course');
    if (p.s>=start+MILE) return {ms:Math.round((tick+1)*1000/120),inputs};
  }
}

export async function runMile({call,advance},key,gas) {
  const begin = key=>call(key,'mile-start');
  const input = (key,run,first,moves)=>call(key,'mile-input',{run,first,moves});
  const {inputs,ms} = drive(gas);
  const {run,version} = await begin(key);
  assert(version.startsWith('club-mile-1-'));
  let status;
  for (let first=0;first<inputs.length;first+=10) {
    const moves = inputs.slice(first,first+10);
    advance(moves.length*50);
    status = await input(key,run,first*6,moves);
    assert.ok(status);
    if (first+10<inputs.length) assert.deepEqual(status,{tick:(first+10)*6});
  }
  assert.equal(status.ms,ms);
  assert.equal(await input(key,run,0,inputs.slice(0,1)),false);
  return ms;
}
