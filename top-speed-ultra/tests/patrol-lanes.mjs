// node tests/patrol-lanes.mjs. Exercise the real 120 Hz traffic decisions,
// on isolated straight roads with explicit lanes, seed and no random fill.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export { Traffic } from './src/game/traffic/Traffic'; export { Path } from './src/game/world/Path';", resolveDir:process.cwd() },
  define:{'import.meta.env':'{}'}, bundle:true, write:false, platform:'node', format:'esm',
});
const {Traffic,Path} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const traffic = new Traffic(null);
traffic.level = {perKmLane:0,bold:0};
const dt=1/120;
let checks=0;
function scene(lanes=4, mine=1, kind='m') {
  traffic.reseed(17);
  const path=new Path(1,kind,lanes,new Float64Array([0,0,0,0,3000,0]));
  const d=path.laneCenter(mine);
  const player={path,s:500,d,v:34,vd:0,rel:0,len:4.6,wid:1.9,psi:0,ppsi:0,x:-d,y:0,z:500,
    px:-d,pz:500,wx:0,wz:34,altitude:0};
  function unit(lane,back,props={}) {
    assert(traffic.spawnCop(player,back,lane));
    return Object.assign(traffic.cars.at(-1),{decide:0,ramT:8},props);
  }
  function tick(n=1) {
    for(let i=0;i<n;i++){
      player.pz=player.z; player.s+=player.v*dt; player.z=player.s;
      traffic.step(dt,player,i*dt);
      assert.equal(traffic.collide(player,dt),0,'unexpected contact');
      checks++;
    }
  }
  return {unit,tick,player};
}

function survey() {
  const rows=[];
  for (const side of [-1,1]) {
    // Give the wing and its support the same preferred side. The earlier
    // ID parity rule used to put both on that side.
    const {unit,tick}=scene();
    const wing=unit(1+side,12,{id:side===1?3:2});
    const support=unit(1,46,{id:side===1?5:4});
    tick();
    rows.push([wing.to,support.to,support.sig,support.sigT]);
    tick(155);
    rows.push([wing.lane,support.lane,support.t,support.ram]);
  }
  return rows;
}
const rows=survey();
console.log('Paired response, first decision and settled lanes',rows);
assert.deepEqual(rows,[[0,2,1,.15],[0,2,-1,0],[2,0,-1,.15],[2,0,-1,0]]);
assert.deepEqual(survey(),rows,'seeded replay');

// A rolling roadblock or an ordinary car can occupy the escape ahead.
// A signalled move also claims its destination before the car crosses.
for (const side of [-1,1]) for (const kind of ['block','civilian','signal']) {
  const {unit,tick}=scene(5,2);
  const follower=unit(2,22);
  if (kind==='block') unit(2,-190,{blockFor:14,v:20,v0:20});
  else unit(2,-38,{cop:false,decide:5,stopT:1});
  if (kind==='signal') unit(2+2*side,-28,{cop:false,to:2+side,t:0,sig:-side,sigT:.5,decide:5});
  else unit(2+side,-14,{cop:false,decide:5});
  tick();
  assert.equal(follower.t,-1,'took last opening with '+kind);
}
{
  const {unit,tick,player}=scene();
  const follower=unit(1,22);
  player.vd=1.2;
  tick();
  assert.equal(follower.t,-1,'cut across player lane change');
}
{
  const {unit,tick,player}=scene();
  assert(traffic.spawnBlock(player,[]));
  const block=traffic.cops[0];
  const wing=unit(2,12), follower=unit(1,46);
  tick(120);
  assert(block.blockFor>0 && block.lane===1 && block.t<0 && !block.ram);
  assert(wing.lane===2 && follower.t===-1,'blocked remaining escape lane');
}
{
  const {unit,tick}=scene();
  const c=unit(2,24,{ramT:0});
  tick();
  assert(c.ram===1.8 && c.ramT>0 && c.to===1,'existing bumper tap schedule changed');
}
{
  const {unit,tick}=scene(2,1,'l');
  const c=unit(1,22);
  tick();
  assert.equal(c.to,0,'narrow ramp decision changed');
}
console.log('PASS mirrored pairs, replay, rolling and civilian blocks, signals, player movement, tap and ramp guards,',checks,'contact-free ticks');
