// Run from either revision of top-speed-ultra. The browser drives are in
// tests/anaheim-pursuit.mjs. This isolates just the signal and tyre model.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
const result = await build({
  stdin: { contents: [
    "export { District } from './src/game/anaheim/District'",
    "export { STOP } from './src/game/anaheim/Signals'",
    "export * from './src/game/anaheim/StreetChase'",
    "export { CarPhysics } from './src/game/vehicle/Physics'",
  ].join(';'), resolveDir:process.cwd() },
  define: { 'import.meta.env':'{}' }, format:'esm', platform:'node', bundle:true, write:false,
  plugins: [{ name:'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents:await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { District, CarPhysics, StreetChase, STREET_CHASES, STOP } =
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const district = new District();
const {graph} = district;

function approach(street,speed,phase,grip=1) {
  const harbor = street==='Harbor', end = graph.links[harbor ? 34 : 667].path();
  const car = new CarPhysics(), chase = new StreetChase(district,STREET_CHASES[harbor ? 1 : 0]);
  let path = harbor ? graph.links[33].path() : end;
  const line = end.len-STOP-2.5;
  const gap = () => (path===end ? 0 : path.len)+line-car.s;
  let first=0, guards=0, loss=0, impacts=0;
  car.grip = grip;
  car.placeAt(path,line+(harbor ? path.len : 0)-105,path.laneCenter(1),speed);
  for (let i=0; i<=120*13; i++) {
    district.time = phase+i/120;
    const vx = car.vx, brake = chase.brake(path,car.s,vx,1/120,car.ax);
    if (brake && !first) first = gap();
    car.hold = !!brake;
    car.step(1/120,{throttle:brake ? 0 : 1,steer:0,brake,handbrake:false},path,graph);
    car.hold = false;
    // Newer builds spread a confirmed emergency stop across the approach.
    car.vx = Math.min(car.vx,chase.stopSpeed ?? Infinity);
    const q = graph.locate(car.x,car.z,car.psi,path);
    // Same last-resort guard as Game.simulate. Count moving interventions.
    if (chase.stopAt>=0 && q.path===path && q.s>chase.stopAt) {
      car.placeAt(q.path,chase.stopAt,q.d,0);
      if (vx>0.1) guards++;
    } else { path=q.path; car.s=q.s; car.d=q.d; }
    loss = Math.max(loss,vx-car.vx);
    impacts += car.impacts.length;
    if (path===end && car.s>line) break; // clear on green, no steering past the line
  }
  console.log([street,phase,speed,grip,first.toFixed(2),guards,loss.toFixed(3),gap().toFixed(3),impacts].join(','));
}

console.log('street,start_s,speed_mps,grip,brake_m,guards,loss_mps_per_step,gap_m,impacts');
const sweep = process.argv.includes('--sweep');
for (const street of ['Katella','Harbor']) {
  for (const speed of [18,24,28,32,38]) {
    if (sweep) for (let phase=9;phase<=14.5;phase+=0.25) approach(street,speed,phase);
    else for (const phase of [12,18]) approach(street,speed,phase);
  }
  if (!sweep) for (const phase of [12,18]) approach(street,32,phase,0.65);
}
district.dispose();
