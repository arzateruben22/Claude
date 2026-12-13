// The test driver follows the road locally. Its only submission is a series
// of small input batches. The independent server car must cross the line.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { fixture } from './club-authority.mjs';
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
mkdirSync('tests/out',{recursive:true});
const tmp = mkdtempSync('tests/out/club-mile-');
const database = tmp+'/room.sqlite';
const {start:launch,call,enter,advance} = fixture();
let club;
async function restart(timedMile=true) {
  if (club) await club.close();
  club = await launch({database,timedMile});
}
const begin = key=>call(key,'mile-start');
const input = (key,run,first,moves,extra={})=>call(key,'mile-input',{run,first,moves,...extra});
const board = async viewer=>(await call(viewer,'sync',{bay:0})).rows.filter(r=>r.mileMs).sort((x,y)=>x.mileMs-y.mileMs);
const listing = async viewer=>(await board(viewer)).map(row=>[row.alias,row.mileMs]);
async function race(key,gas) {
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
try {
  await restart(false);
  assert.equal(await begin(await enter(0)),false);
  await restart();
  const a = await enter(0), b = await enter(1);
  assert.equal(await call(a,'score',{mileMs:15000}),false);
  assert.equal(await call(a,'mile-start',{car:'test'}),false);
  const {run} = await begin(a);
  assert.equal(await input(b,run,0,[[1000,0,0]]),false);
  assert.equal(await input(a,run,0,[[1000,0,0]]),false); // no elapsed time
  for (const [moves,extra] of [[[[2000,0,0]],{}],[[[1000,0,0]],{mileMs:15000}],[[[1,0,0]],{samples:[0,0]}],[[],{}]]) {
    advance(2000);
    const next = await begin(a);
    assert(next.run);
    advance(100);
    assert.equal(await input(a,next.run,0,moves,extra),false);
  }
  advance(2000);
  const late = await begin(a);
  advance(2000);
  assert.equal(await input(a,late.run,0,[[1000,0,0]]),false);
  const repeated = await begin(a);
  advance(50);
  assert.equal((await input(a,repeated.run,0,[[1000,0,0]])).tick,6);
  assert.equal(await input(a,repeated.run,0,[[1000,0,0]]),false);
  assert.deepEqual(await listing(b),[]);
  console.log('PASS opt-in, session binding, server clock, invalid input, scores, ghosts, duplicate and stale batches refused');

  advance(2000);
  const off = await begin(a);
  assert(off.run);
  let rejected = false;
  for (let t=0;t<20;t++) {
    advance(500);
    if (!await input(a,off.run,t*60,Array(10).fill([1000,0,1000]))) { rejected = true; break; }
  }
  assert(rejected);
  assert.deepEqual(await listing(b),[]);
  console.log('PASS sustained steering off the carriageway ends the run without a score');

  advance(2000);
  const fast = await race(a,1000);
  let viewer = await enter(2);
  assert.deepEqual(await listing(viewer),[[0,fast]]);
  const slower = await race(await enter(1),700);
  assert(fast < slower);
  viewer = await enter(2);
  assert.deepEqual(await listing(viewer),[[0,fast],[1,slower]]);
  const slowest = await race(await enter(0),500);
  assert(slower < slowest);
  await restart();
  viewer = await enter(2);
  assert.deepEqual(await listing(viewer),[[0,fast],[1,slower]]);
  const [{sid}] = await board(viewer);
  assert(await call(viewer,'report',{sid,why:'spam'}));
  const [caseId] = club.reports.keys();
  assert(club.review(caseId,'suspend'));
  assert.deepEqual(await listing(viewer),[[1,slower]]);
  assert(await call(viewer,'block',{sid:(await board(viewer))[0].sid}));
  await restart();
  assert.deepEqual(await listing(await enter(2)),[]);
  console.log('PASS three complete GT miles (ms)', [fast,slower,slowest], 'best retained across restart and hidden by moderation');
} finally {
  if (club) await club.close();
  rmSync(tmp,{recursive:true,force:true});
}
