// CPU test, no build required. Exercise the actual drive and walk camera rigs at uneven refresh rates.
import {build} from 'esbuild';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {test} from 'node:test';
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;   // (the step reads the walking pages' upright field of view)
const {outputFiles} = await build({entryPoints:['src/game/CabinStep.ts'],write:false,bundle:true,platform:'node',format:'esm'});
const {CabinStep, THRESHOLD} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
// the door keeps its own clock, one tick a displayed frame (performance.now): the test's frames carry their own time
let clock = 0; const tick = (dt) => { clock += dt * 1000; };
const real = performance; globalThis.performance = Object.create(real, { now: { value: () => clock } });
for (const sports of [false,true]) for (const reduced of [true,false]) {
  test([sports?'sports':'taproom',reduced?'reduced':'standard'].join(' '),async()=>{
    const eye = new THREE.PerspectiveCamera(76, .47, .05, 1500), car = new THREE.Group();
    car.rotation.y = sports ? 3.08 : 4.63;
    car.position.set(24,5,-239);
    eye.position.set(-.31,1.14,.12).applyQuaternion(car.quaternion).add(car.position);
    eye.rotation.set(-.23,car.rotation.y,0,'YXZ');
    const pos=eye.position.clone(), rot=eye.quaternion.clone(), foot=eye.clone();
    const door={x:1.1,z:2}, events=[];
    const step = new CabinStep(eye,car,reduced,()=>events.push('walking'),()=>events.push('driving'),()=>events.push('retired'),()=>events.push('walk retired'));
    let last=eye.clone();
    // Slow first visit. The driver keeps looking while construction proceeds.
    for(let i=0;i<900;i++) {
      const dt=[1/60,1/120,1/24,1/48][i%4]; tick(dt); step.drive(eye,dt);
      assert(eye.position.distanceTo(last.position)>1e-8 || eye.quaternion.angleTo(last.quaternion)>1e-7);
      assert(eye.position.distanceTo(last.position)<.3);
      last.copy(eye);
    }
    assert(!step.presented && step.progress<.3);
    assert.equal(step.canDrawLot(0),false);
    assert.deepEqual(events,[]);
    let frames=0;
    const walk=()=>{
      foot.position.set(door.x,1.65,door.z-.2);foot.rotation.set(-.1,1.4,0);foot.fov=78;
      if(step.resumeAtDoor() || !step.canDrawLot(frames))return;
      assert.equal(events[0],'retired');
      step.walk(foot,door,1/60);step.drawn();
    };
    while(!step.presented && frames++<150){
      tick(1/60);
      const driving=!events.includes('retired');
      // Both requestAnimationFrame registration orders occur on cold and staged visits.
      if(sports)walk();
      if(driving){step.drive(eye,1/60);step.drove(frames);}
      if(!sports)walk();
      if(driving)assert.equal(step.presented,false,'the same tick cannot draw both scenes');
      else assert.equal(step.presented,true,'the next tick must present the walk');
    }
    assert.deepEqual(events,['retired','walking']);
    assert(eye.quaternion.angleTo(foot.quaternion)<1e-6);
    assert(Math.abs(eye.fov-foot.fov)<1e-5);
    assert(Math.abs(eye.position.y-5-foot.position.y)<1e-5);
    while(step.progress<1 && frames++<150){tick(1/60);walk();}
    assert.equal(step.progress,1,'on foot after '+frames);
    await step.entered;
    assert.equal(foot.fov,78);
    assert(Math.abs(foot.position.y-1.65)<1e-5);
    const seated=step.returnToSeat();
    while(step.presented && frames++<250){
      tick(1/60);const p=step.progress;walk();
      if(!step.presented) assert.equal(p,step.progress,'one final walk frame at the door before Drive');
      else if(step.progress===THRESHOLD) assert.equal(events.at(-1),'walk retired');
    }
    assert.deepEqual(events,['retired','walking','walk retired','driving']);
    while(step.progress>0 && frames++<350){tick(1/60);step.drive(eye,1/60);}
    assert.equal(step.progress,0,'seated after '+frames);
    await seated;
    assert(eye.position.distanceTo(pos)<1e-7&&eye.quaternion.angleTo(rot)<1e-6);
    assert.equal(eye.fov,76);
  });
}

// (2026-12-23) Drive on facing dead away from the step's look, from the widest seat view: the time left for the walking
// half turned it at 253 degrees a second (the door tests' limits: 240, and 1.8 s for the whole step; and the view may
// widen at most 30 degrees a second, for the seat views up to 92.6 that the step gives their full time)
for (const fov of [76, 79, 84, 87, 89, 91, 92.6]) for (const hz of [60, 16]) test(`drive on facing away, seat view ${fov}, ${hz} frames a second`, () => {
  const eye = new THREE.PerspectiveCamera(fov, .47, .05, 1500), car = new THREE.Group(), door = { x: 1.1, z: 2 }, dt = 1 / hz;
  eye.position.set(-.31, 1.14, .12); eye.rotation.set(-.1, 0, 0, 'YXZ');
  const foot = eye.clone(), step = new CabinStep(eye, car, false, () => {}, () => {}, () => {}, () => {});
  const rig = () => { foot.position.set(door.x, 1.65, door.z); foot.rotation.set(-.1, Math.PI - .14, 0, 'YXZ'); foot.fov = 78; };
  let n = 0;
  const walk = () => { rig(); if (step.resumeAtDoor() || !step.canDrawLot(n)) return false; step.walk(foot, door, dt); step.drawn(); return true; };
  while (step.progress < 1 && n++ < 400) { tick(dt); if (!step.presented) { step.drive(eye, dt); step.drove(n); } walk(); }
  assert.equal(step.progress, 1);
  step.returnToSeat();
  let peak = 0, last = null, wide = 0, was = null;
  const seen = (q) => { if (last) peak = Math.max(peak, last.angleTo(q) / dt * 180 / Math.PI); last = q.clone(); };
  while (step.presented && n++ < 800) { tick(dt); if (walk()) seen(foot.quaternion); }
  while (step.progress > 0 && n++ < 800) { tick(dt); step.drive(eye, dt); seen(eye.quaternion); if (was !== null) wide = Math.max(wide, (eye.fov - was) / dt); was = eye.fov; }
  console.log(`  seat view ${fov} at ${hz}: ${peak.toFixed(1)} degrees/s, ${step.elapsed.toFixed(3)} s, widens ${wide.toFixed(1)} degrees/s`);
  assert.equal(step.progress, 0);
  assert(peak <= 240, 'turned ' + peak); assert(step.elapsed <= 1.8, 'took ' + step.elapsed); if (fov <= 92.6) assert(wide <= 30, 'widened ' + wide);
});
