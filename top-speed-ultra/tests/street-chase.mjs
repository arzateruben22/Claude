// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export * from './src/game/anaheim/District'; export * from './src/game/settings'; export * from './src/game/anaheim/Signals'; export * from './src/game/anaheim/StreetChase'; export { Traffic } from './src/game/traffic/Traffic'; export { CarPhysics } from './src/game/vehicle/Physics'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { District, CarPhysics, Traffic, StreetChase, STREET_CHASES, CITY_STARTS, STOP, approaches } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const district = new District();
const traffic = new Traffic({},48);
const { graph } = district;
const viewAt = (path,s,lane,v=0) => {
  const d = path.laneCenter(lane);
  const pt = path.at(s,d);
  return {path,s,d,v,psi:pt.h,rel:0,...pt};
};
for (const route of STREET_CHASES) {
  const city = new District();
  traffic.reseed(405);
  const chase = new StreetChase(city,route);
  const {path,s,lane} = city.start(CITY_STARTS.find(start=>start.label === route.label));
  const player = viewAt(path,s,lane);
  chase.patrol(traffic,player,1,false);
  assert.equal(traffic.cops.length,0);
  chase.patrol(traffic,player,1,true);
  const unit = traffic.cops[0];
  assert.equal(traffic.cops.length,1);
  assert.equal(unit.path,path);
  assert.equal(s-unit.s,60);
  assert.equal(unit.lane,lane);
  assert.equal(unit.v,10,'the first unit is already moving');
  assert(unit.v0>16 && unit.v0<=20,'close a distant gap without exceeding the cap');
  const near = viewAt(path,unit.s+12,lane);
  chase.patrol(traffic,near,1,false);
  assert.equal(unit.v0,16,'drop the catch-up pace before reaching the player');
  chase.patrol(traffic,viewAt(path,unit.s-12,lane),3,false);
  assert.equal(unit.v0,18,'no extra speed ahead of the player');
  chase.patrol(traffic,player,1,false);
  assert.ok(unit.s>=30 && path.len-unit.s>=35);
  let closest=Infinity;
  for (let i=0;i<15*120;i++) {
    city.time=i/120;
    chase.patrol(traffic,player,1,false);
    city.traffic.step(1/120,i/120,traffic.cars,player.x,player.z,5);
    closest=Math.min(closest,Math.hypot(unit.x-player.x,unit.z-player.z));
  }
  console.log(route.name, 'closest patrol gap',closest.toFixed(3),'m');
  assert(traffic.cars.length<=32);
  city.dispose();
  assert(closest>5 && closest<16);
}

// On northbound State College, take a left onto East Katella. The officer turns
// with the player instead of continuing straight through the divided junction.
const chase = new StreetChase(district,STREET_CHASES[0]);
const approach = graph.links[667], path = approach.path(), turn = graph.links[668].path();
assert.match(path.label,/State College/);
assert.match(turn.label,/Katella/);
assert(approaches(graph,approach).some(a=>a.path===path));
const leader = viewAt(path,145,0);
traffic.reseed(24);
chase.patrol(traffic,leader,2,true);
const unit = traffic.cops[0];
const target = viewAt(turn,80,0);
const line = path.len-STOP-2.5;
let worst=0, reached=false, stopped=false;
for (let i=0;i<45*120;i++) {
  const time = district.time = 18+i/120;
  chase.patrol(traffic,target,2,false);
  const {x,z} = unit;
  district.traffic.step(1/120,time,traffic.cars,target.x,target.z,0);
  worst = Math.max(worst,Math.hypot(unit.x-x,unit.z-z));
  if (time<36) {
    assert.equal(unit.path,path);
    assert(unit.s <= line+1e-5);
    stopped ||= Math.abs(unit.s-line)<0.1 && unit.v<0.1;
  }
  if (unit.path===turn) { reached=true; break; }
}
console.log('Katella turn, max displacement',worst.toFixed(3),'m per 120 Hz step');
assert(reached && stopped && worst<0.25);

// Red grants a breather. Passing the line commits the player to clearing it.
district.time=21;
assert(chase.brake(path,line-10,16)>0 && chase.waiting && chase.stopAt===line);
assert.equal(chase.brake(path,line+1,14),0);
assert.equal(chase.stopAt,-1);
district.time=35.9;
assert.equal(chase.brake(path,line,0),1);
district.time=36.1;
assert.equal(chase.brake(path,line,0),0);
assert(chase.waiting);
district.time=41;
chase.brake(path,line,0);
assert(!chase.waiting);
assert.equal(chase.goal(225,0),'775 m left');

// A patrol whose exit is streamed out must not leave a stale HUD unit. Only
// respawn if the camera faces forward, the link is long enough and a lane is clear.
traffic.cars.length=0;
chase.patrol(traffic,target,2,false);
assert.equal(traffic.cops.length,0);
chase.patrol(traffic,viewAt(path,60,1),2,true);
assert.equal(traffic.cops.length,0);
chase.patrol(traffic,{...leader,psi:leader.psi+Math.PI},2,true);
assert.equal(traffic.cops.length,0);
for (const back of [60,85,110]) traffic.cars.push({...unit,...viewAt(path,leader.s-back,1),cop:false});
chase.patrol(traffic,leader,2,true);
assert.equal(traffic.cops.length,0);
traffic.cars.length=0;
chase.patrol(traffic,leader,2,true);
assert.equal(traffic.cops.length,1);
assert.equal(traffic.cops[0].blockFor,0);
assert.equal(traffic.cops[0].v,0,'a replacement respects a stationary player');
console.log('Passed signal grace, stop line, safe replacement and stale HUD checks.');

// Apply the pedal to the real tyre and drivetrain model before the same
// emergency limit as Game.simulate. The two fastest entries exceed tyre grip.
for (const speed of [12,16,21,32,38]) {
  const p = new CarPhysics();
  const light = new StreetChase(district,STREET_CHASES[0]);
  let guards = 0, loss = 0;
  p.placeAt(path,line-35,path.laneCenter(1),speed);
  for (let i=0;i<=19.5*120;i++) {
    district.time = 18 + i/120;
    const vx = p.vx, brake = light.brake(path,p.s,p.vx,1/120,p.ax);
    p.hold = !!brake;
    p.step(1/120,{throttle:brake ? 0 : 1,steer:0,brake,handbrake:false},path,graph);
    p.hold = false;
    if (brake) p.vx = Math.min(p.vx,light.stopSpeed);
    const q = graph.locate(p.x,p.z,p.psi,path);
    assert.equal(q.path,path);
    if (light.stopAt >= 0 && q.s > light.stopAt) {
      p.placeAt(path,light.stopAt,q.d,0);
      guards++;
    } else { p.s = q.s; p.d = q.d; }
    loss = Math.max(loss,vx-p.vx);
    if (district.time<36) assert(p.s<=line);
    if (i===11*120) {
      console.log(speed,'m/s approach, stopped',(line-p.s).toFixed(3),'m short, guard uses',guards,'peak loss',loss.toFixed(3));
      assert(line-p.s >= -0.01 && line-p.s < 1 && Math.abs(p.vx)<0.1);
      assert.equal(guards,0);
      assert(loss<0.18);
    }
  }
  assert(p.s>line && p.vx>1 && p.gear>0, 'must move off on green');
}

// A late red may request a correction. Reversing or a green preview must not.
const emergency = new StreetChase(district,STREET_CHASES[0]);
district.time=18;
assert.equal(emergency.brake(path,line-10,32),1);
assert.equal(emergency.stopSpeed,32-21/120);
assert.equal(emergency.brake(path,line-10,-2),0);
assert.equal(emergency.stopSpeed,Infinity);
const preview = new StreetChase(district,STREET_CHASES[0]);
district.time=13.95;
assert.equal(preview.brake(path,line-10,32),1);
assert.equal(preview.stopSpeed,Infinity,'no emergency correction on green');
assert.equal(preview.waiting,false);
assert.equal(preview.stopAt,-1);

// Two seconds of green remain, but the driver's current speed puts the
// intersection beyond that. The assist may slow the car without activating
// the red guard. Reaching the line before amber and backing up stay manual.
const change = new StreetChase(district,STREET_CHASES[0]);
district.time=12;
assert(change.brake(path,line-95,32)>0);
assert.equal(change.stopAt,-1);
assert.equal(change.waiting,false);
assert.match(change.goal(0,line-95),/Signal/);
assert.equal(change.brake(path,line-35,32),0);
assert.equal(change.brake(path,line-5,-2),0);
assert.equal(change.brake(path,line-2,0),0);

// Three seconds to amber. At 32 m/s the player would cover 96 m, but
// at -3 m/s² they would only cover 82.5 m. A predicted miss may cue
// a farther light before the pedal engages. It cannot grant grace.
district.time=11;
const lift = new StreetChase(district,STREET_CHASES[0]);
assert.equal(lift.brake(path,line-90,32,1/120,0),0);
assert(lift.brake(path,line-90,32,1/120,-3)>0);
assert.equal(lift.stopAt,-1);
assert.equal(lift.stopSpeed,Infinity);
assert.equal(lift.waiting,false);
assert.equal(lift.brake(path,line-80,32,1/120,-3),0);
assert.equal(lift.brake(path,line-95,28,1/120,-2),0);
assert.match(lift.goal(0,line-95),/Signal/);

// Two same-phase signals 78 m apart. Clear the first and brake for the
// next at Wright Circle, even before the path's id changes.
const wright = graph.links[655].path();
assert.match(wright.label,/State College/);
district.time=13.2;
assert(change.brake(wright,wright.len-30,35)>0);
assert.equal(change.stopAt,-1);

// Hold the gas for each entire approach. No speed assignment after launch.
// Harbor's painted line is 28 m into link 34, beyond a short lane split.
const reports=[];
for (const street of ['Katella','Harbor']) for (const phase of [12,18]) {
  for (const [speed,grip] of [[18,1],[24,1],[28,1],[32,1],[38,1],[32,0.65]]) {
    const car = new CarPhysics(), harbor=street==='Harbor';
    const light = new StreetChase(district,STREET_CHASES[harbor ? 1 : 0]);
    const end = harbor ? graph.links[34].path() : path;
    const stop = end.len-STOP-2.5;
    let road = harbor ? graph.links[33].path() : end;
    if (harbor) assert.match(road.label,/Harbor/);
    car.grip = grip;
    car.placeAt(road,stop+(harbor ? road.len : 0)-105,road.laneCenter(1),speed);
    let began=0, loss=0;
    for (let i=0;i<=120*13;i++) {
      district.time=phase+i/120;
      const vx=car.vx, brake=light.brake(road,car.s,vx,1/120,car.ax);
      if (brake && !began) began=stop+(road===end ? 0 : road.len)-car.s;
      if (road!==end) assert.equal(light.stopAt,-1,'a preview must not clamp position');
      car.hold=!!brake;
      car.step(1/120,{throttle:brake ? 0 : 1,steer:0,brake,handbrake:false},road,graph);
      car.hold=false;
      assert.equal(light.stopSpeed,Infinity,'ordinary approach must use tyres alone');
      const q = graph.locate(car.x,car.z,car.psi,road);
      assert(light.stopAt<0 || q.path!==road || q.s<=light.stopAt,'assist required the emergency guard');
      road=q.path; car.s=q.s; car.d=q.d;
      loss=Math.max(loss,vx-car.vx);
      assert.equal(car.impacts.length,0);
    }
    assert.equal(road,end);
    assert(began>60 && loss<0.22 && stop-car.s>0 && stop-car.s<1 && Math.abs(car.vx)<0.1);
    assert(light.waiting);
    reports.push({street,phase,speed,grip,began:+began.toFixed(2),loss:+loss.toFixed(3),gap:+(stop-car.s).toFixed(3)});
  }
}
console.log(reports.length,'approaches on dry and reduced grip, no guard. Worst 120 Hz speed loss',Math.max(...reports.map(r=>r.loss)),'m/s');
district.dispose();
