// Reproduce the automatic turn to a guest without waiting for a particular crowd to spawn.
import { build } from 'esbuild';
import { PerspectiveCamera, Vector3 } from 'three';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  stdin: { contents: `export { BarPlayer } from './src/onfoot/venues/sportsbar/player';
    export { ColliderSet } from './src/onfoot/engine/collide';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { BarPlayer, ColliderSet } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
let worst = 0, settled = 1, count = 0;
for (const dt of [1 / 60, 1 / 30, 0.1]) for (const door of [false, true]) {
  for (const turn of [-1.55, -0.9, 0, 0.9, 1.55]) {
    const p = new BarPlayer(new ColliderSet(), null, () => false, { indoor: () => true }, { A: [1, 0], B: [0, 1] });
    const cam = new PerspectiveCamera(), prev = new Vector3();
    p.x = p.y = p.z = 0;
    p.view = 'third';
    p.camDt = dt;
    if (door) p.doorways = [[0, 0]];
    // Cross the wrap at +/- pi. An animated eye point sits a little off the guest's centre.
    p.yaw = Math.PI - 0.1;
    p.camera(cam);
    p.yaw = Math.atan2(Math.sin(p.yaw + turn), Math.cos(p.yaw + turn));
    const head = new Vector3(Math.sin(p.yaw + 0.18), 1.67, Math.cos(p.yaw + 0.18));
    p.talkAt = head;
    for (let i = 0; i < 150; i++) {
      prev.copy(cam.position);
      p.camera(cam);
      worst = Math.max(worst, cam.position.distanceTo(prev));
    }
    settled = Math.min(settled, p.talkBlend);
    p.reducedMotion = true;
    p.talkAt = null;
    p.camera(cam);
    assert.equal(p.talkBlend, 0);
    count++;
  }
}
console.log({ count, worst, settled });
assert(worst <= 0.35);
assert(settled >= 0.98);

// The close table-side case from the 393 px Talk. Check the actual projection
// through an ordinary conversation, including a guest leaning off axis.
let minimum = Infinity, largest = 0;
for (const dt of [1/60,1/30,.1]) for (const dx of [-.22,0,.22]) for (const space of [.58,.624,.8,1,1.5]) {
  const p = new BarPlayer(new ColliderSet(), null, () => false, {indoor:()=>true}, {A:[1,0],B:[0,1]});
  const cam = new PerspectiveCamera(78,393/852,.05,2600);
  p.x=p.y=p.z=0;
  p.camDt=dt;
  p.view='third';
  p.yaw=0;
  p.camera(cam);
  const target = new Vector3(space*Math.sin(dx),1.522,space*Math.cos(dx));
  const eye = new Vector3(0,1.851,0);
  const advance=()=>{
    const start=cam.position.clone();
    p.camera(cam);
    largest=Math.max(largest,start.distanceTo(cam.position));
  };
  p.talkAt=target;
  for(let i=0;i<160&&p.talkBlend<.98;i++)advance();
  assert(p.talkBlend>=.98);
  cam.updateMatrixWorld();
  const a=eye.project(cam),b=target.clone().project(cam);
  assert([a,b].every(v=>Math.abs(v.x)<1&&Math.abs(v.y)<1&&Math.abs(v.z)<1));
  minimum=Math.min(minimum,Math.abs(a.x-b.x)*393/2);
  p.talkAt=null;
  for(let i=0;i<160;i++)advance();
}
console.log({minimum,largest});
assert(minimum>=60);
assert(largest<=.35);

// A guest can start speaking while the camera is still coming around the
// shoulder. The two speech anchors need to stay within portrait bounds.
let visible=0,total=0;
for(const turn of [-1.5,-1,-.5,0,.5,1,1.5])for(const space of [.6,.9,1.5,2.1]){
  const p=new BarPlayer(new ColliderSet(),null,()=>false,{indoor:()=>true},{A:[1,0],B:[0,1]});
  p.x=p.y=p.z=0;
  p.camDt=.1;p.view='third';p.yaw=turn;
  const cam=new PerspectiveCamera(78,393/852,.05,2600);
  p.camera(cam);
  p.yaw=0;
  p.talkAt=new Vector3(0,1.6,space);
  for(let i=0;i<4;i++)p.camera(cam);
  cam.updateMatrixWorld();
  for(const anchor of [new Vector3(0,2,0),new Vector3(0,1.92,space)]){
    const v=anchor.project(cam);
    if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1)visible++;
    total++;
  }
}
console.log({visible,total});
assert.equal(visible,total);
