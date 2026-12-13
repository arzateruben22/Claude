import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { fixture } from './club-authority.mjs';
import { runMile } from './club-driver.mjs';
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
const race = (key,gas)=>runMile({call,advance},key,gas);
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
