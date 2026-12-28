// CPU test, no build required. Exercise the actual drive and walk camera rigs at uneven refresh rates.
import {build} from 'esbuild';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import {test} from 'node:test';
globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;   // (the step reads the walking pages' upright field of view)
const {outputFiles} = await build({entryPoints:['src/game/CabinStep.ts'],write:false,bundle:true,platform:'node',format:'esm'});
const M = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64')), {CabinStep, THRESHOLD} = M;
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

// (2026-12-27) Out through the doorway, not through the rear pillar: the eye went straight from the seat to the swap and crossed
// the car's side up to 10 cm behind the doorway's rear edge, so the pillar's paint filled a quarter of the frame for a few
// frames (anaheim-park's "ground colour jump"). Each car's own doorway (car-doors.ts) and half width there, both ways
const { doorOutline } = await (async () => { const o = await build({ entryPoints: ['src/preview/car-doors.ts'], write: false, bundle: true, platform: 'node', format: 'esm', loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' } }); return import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].contents).toString('base64')); })();
for (const id of ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta']) for (const hz of [60, 24]) test(`through the doorway, ${id}, ${hz} frames a second`, () => {
  const { rt, W } = doorOutline(id), dt = 1 / hz, eye = new THREE.PerspectiveCamera(76, .47, .05, 1500), car = new THREE.Group(), door = { x: 1.1, z: 2 };
  car.rotation.y = 2.2; car.position.set(24, 5, -239); car.updateMatrixWorld();
  eye.position.set(-.37, 1.14, .16).applyQuaternion(car.quaternion).add(car.position); eye.rotation.set(-.1, car.rotation.y, 0, 'YXZ');
  const foot = eye.clone(), step = new CabinStep(eye, car, false, () => {}, () => {}, () => {}, () => {});
  step.doorRear = rt[0]; step.doorKind = /hyper|scarlatta/.test(id) ? 'butterfly' : 'swing';
  let n = 0, last = null, near = Infinity, fast = 0;
  const seen = () => { const p = car.worldToLocal(eye.position.clone()); if (last) fast = Math.max(fast, p.distanceTo(last) / dt); last = p; if (-p.x > W(p.z) - .25 && -p.x < W(p.z) + .06) near = Math.min(near, rt[0] - p.z); };
  const walk = () => { foot.position.set(door.x, 1.65, door.z); foot.rotation.set(-.1, 1.4, 0, 'YXZ'); foot.fov = 78; if (step.resumeAtDoor() || !step.canDrawLot(n)) return; step.walk(foot, door, dt); step.drawn(); };
  while (step.progress < 1 && n++ < 400) { tick(dt); if (!step.presented) { step.drive(eye, dt); step.drove(n); seen(); } walk(); }
  assert.equal(step.progress, 1); const out = near; near = Infinity; last = null;
  step.returnToSeat();
  while (step.presented && n++ < 800) { tick(dt); walk(); }
  while (step.progress > 0 && n++ < 800) { tick(dt); step.drive(eye, dt); seen(); }
  assert.equal(step.progress, 0);
  console.log(`  ${id} at ${hz}: ${(out * 100).toFixed(1)} / ${(near * 100).toFixed(1)} cm ahead of the doorway's rear edge, ${fast.toFixed(2)} m/s`);
  assert(out > .02 && near > .02, `the eye goes through the pillar: ${out.toFixed(3)}, ${near.toFixed(3)}`);
  assert(fast <= 3.5, 'moved ' + fast);
});

// (2026-12-27) The step's lift. On the realistic look it may brighten the shade but not lay a veil: a black stays black, and tones
// that differ go on differing (Retro's curve on Ultra put every tone under a tenth on one grey). (2026-12-28) Nor on Retro, whose
// own curve added 0.365 to a black: a flat grey over the whole picture from the open door until after the swap
test("the step's lift: no veil on any look, a black stays black", () => {
  const curve = (glsl, x, y) => {   // (the shader's own text, one channel at a time)
    const body = glsl.slice(glsl.indexOf('{') + 1, glsl.lastIndexOf('}')).replace(/vec3\(\s*0\.92, 1\.0, 1\.12\s*\)/, 'T').replace('vec3 q', 'let q').replace(/k\.x/g, 'kx').replace(/k\.y/g, 'ky');
    const f = new Function('c', 'kx', 'ky', 'T', 'clamp', 'max', body), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    return (c, t = 1) => f(c, x, y, t, clamp, Math.max);
  };
  const low = curve(M.STEP_LIFT_GLSL, M.STEP_LIFT, M.STEP_GLARE), hd = curve(M.STEP_LIFT_HD_GLSL, M.STEP_LIFT_HD, M.STEP_GLARE_HD);
  for (const [look, f, keeps, top] of [['Retro', low, 0.55, 1.75], ['realistic look', hd, 0.6, 1.35]]) {
    assert.equal(f(0), 0); assert.equal(f(1), 1);
    let flat = Infinity, most = 0;
    for (const t of [0.92, 1, 1.12]) for (let c = 0; c < 1; c += 0.005) { flat = Math.min(flat, (f(c + 0.005, t) - f(c, t)) / 0.005); if (c > 0.2) most = Math.max(most, f(c, t) / c); }
    console.log(`  ${look}: contrast kept at least ${flat.toFixed(2)}, a mid shade at most ${most.toFixed(2)} times as bright`);
    assert(flat >= keeps, look + ' flattens the tones: ' + flat); assert(most <= top, look + ' lifts the ground: ' + most);
  }
});
test('the light on your car during the step is one draw\'s only, whole at the swap and gone at both ends', async () => {
  const { outputFiles } = await build({ entryPoints: ['src/game/StepLight.ts'], write: false, bundle: true, platform: 'node', format: 'esm' });
  const L = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  for (const night of [0, 0.5, 1]) {
    assert.equal(L.carLightAt(0, night), 0); assert.equal(L.carLightAt(1, night), 0); assert.equal(L.carLightAt(THRESHOLD, night), 1);
    let last = 0; for (let p = 0; p <= 1; p += 1 / 240) { const k = L.carLightAt(p, night); assert(Math.abs(k - last) < 0.04, `a jump at ${p}`); last = k; }
    // (the door open beside you in the seat: some of it, eased with the door, and never less further out)
    last = 0; for (let d = 0; d <= 1; d += 1 / 60) { const k = L.carLightAt(0, night, d); assert(k >= last && k - last < 0.04, `a jump with the door at ${d}`); last = k; }
    assert(last > 0.5); for (let p = 0; p <= THRESHOLD; p += 1 / 240) assert(L.carLightAt(p, night, 1) >= last - 1e-9);
  }
  const car = new THREE.Group(), box = new THREE.BoxGeometry(), mats = ['paint', 'leather', 'door-7a6450'].map((name) => Object.assign(new THREE.MeshStandardMaterial({ color: 0x804020, emissive: 0x201008, emissiveIntensity: 0.4, envMapIntensity: 0.7 }), { name }));
  for (const m of [...mats, mats[0]]) car.add(new THREE.Mesh(box, m));
  const read = () => JSON.stringify(mats.map((m) => [m.envMapIntensity, m.emissiveIntensity, ...m.emissive.toArray(), ...m.color.toArray()])), was = read();
  for (const side of ['walk', 'drive']) for (const night of [0, 1]) for (let i = 0; i < 50; i++) {
    L.lightCar(car, side, 1, night); assert.notEqual(read(), was); assert(mats.every((m) => m.envMapIntensity >= 0.7 && (m.name === 'paint' && !night || m.envMapIntensity > 0.7)));   // (by day the paint has its own colour's share only)
    L.unlightCar(); assert.equal(read(), was);
  }
  L.lightCar(car, 'walk', 0, 1); assert.equal(read(), was);
  // (a silver of its own colour on foot, where its side stands in the shade: it went black at the swap)
  const silver = new THREE.MeshStandardMaterial({ color: 0xc8d3e8, name: 'paint' }), plain = new THREE.Group(); plain.add(new THREE.Mesh(box, silver));
  for (const night of [0, 1]) { L.lightCar(plain, 'walk', 1, night); assert(silver.emissive.r > 0.005 && silver.emissive.r < (night ? 0.2 : 0.1), 'silver ' + silver.emissive.r); L.unlightCar(); assert.equal(silver.emissive.getHex(), 0); }
  // (a pale coach-built body needs none: the OC Halo's silver and its white cabin burnt out)
  car.userData.coachDoor = {};
  const pale = new THREE.MeshStandardMaterial({ color: 0xd6d9dd, name: 'paint' }), was2 = pale.envMapIntensity; car.add(new THREE.Mesh(box, pale));
  for (const night of [0, 1]) { L.lightCar(car, 'walk', 1, night); assert.equal(pale.envMapIntensity, was2); assert.equal(pale.emissive.getHex(), 0); L.unlightCar(); }
  // (and on foot it is held down to the drive's at the swap, then its own again: its door jumped a third brighter)
  const own = pale.color.r; L.lightCar(car, 'walk', 1, 0); assert(pale.color.r < own && pale.color.r > own * 0.6); L.unlightCar(); assert.equal(pale.color.r, own);
  L.lightCar(car, 'drive', 1, 0); assert.equal(pale.color.r, own); L.unlightCar();
});
