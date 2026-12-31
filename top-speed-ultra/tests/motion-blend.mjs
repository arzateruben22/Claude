// node tests/motion-blend.mjs [--break]
// All ordered pairs and another 500 seeded interruptions of the seven base
// Animator states. Compare the displayed pose immediately before and after.
import assert from 'node:assert/strict';
import { actor, cast, B, BONES, broken } from './motion-kit.mjs';

const moves = ['idle','turn','walk','talk','sit','counter','laugh'];
const pairs = moves.flatMap(a=>moves.map(b=>[a,b]));
let rng=71867;
function next(n){rng=(Math.imul(1664525,rng)+1013904223)>>>0;return Math.floor(rng*n/4294967296)}
let peak=0, delta=0, offender='';
for (let i=0;i<500;i++) pairs.push([moves[next(moves.length)],moves[next(moves.length)]]);
const rigs=cast.map(id=>actor(id));
for(const [n,[from,to]] of pairs.entries()) {
  const p=rigs[n%rigs.length];
  p.anim.play(from);
  for(let j=next(27)+1;j>0;j--)p.update(1/60);
  const before=p.sk.bones.map(b=>b.quaternion.clone());
  const root=p.sk.root.position.clone();
  p.anim.play(to);
  p.update(1/60);
  if(broken && n===15) p.sk.bones[B.neck].rotation.y=1;
  for(let i=0;i<BONES.length;i++) {
    const jump=p.sk.bones[i].quaternion.angleTo(before[i])*180/Math.PI;
    if(jump>peak){peak=jump;offender=from+' to '+to+' '+BONES[i]}
  }
  delta=Math.max(delta,root.distanceTo(p.sk.root.position));
}
console.log(pairs.length,'base transitions, peak first-frame angle',peak.toFixed(2),'degrees',offender,'root',delta.toFixed(4),'m');
assert(peak<15 && delta<.035,'First-frame discontinuity');
