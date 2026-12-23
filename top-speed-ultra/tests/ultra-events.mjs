// CPU-only. Exercises the actual active-mile, progress, pool and darts code without an on-foot build.
import { build } from 'esbuild';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const code = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/ultra/events';
    export { Games } from './src/onfoot/venues/sportsbar/games';
    export { Progress } from './src/game/progress';
    export { fresh, transact, GOALS, SEASON_START } from './src/ultra/rules';` },
  footer: {js:'//# sourceURL=ultra-event-fixture.js'}, write: false, bundle: true, loader: { '.webp': 'dataurl', '.glb': 'dataurl' }, platform: 'node', format: 'esm', define: { 'import.meta.env': '{}' },
});
const { DriveEvents, played, dailyComplete, photoResult, Games, Progress, fresh, transact, GOALS, SEASON_START } =
  await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].contents).toString('base64'));

let now, events, store;
const labels = () => events.map(e => e.event);
const context = () => ({now, sandbox:true, age:18, country:'US', wardrobe:true, garage:true});
beforeEach(t => {
  now = SEASON_START + 3600000; events = []; store = new Map();
  t.mock.method(Date, 'now', () => now);
  globalThis.window = new EventTarget();
  globalThis.document = {getElementById:()=>null};
  globalThis.addEventListener = window.addEventListener.bind(window);
  window.addEventListener('ocu:activity', e => events.push(e.detail));
});
afterEach(() => { delete globalThis.window; delete globalThis.document; delete globalThis.addEventListener; });

function driver() {
  const wallet = {c:0, add(value) { this.c += value; }, cash() { return this.c; }};
  const pr = new Progress({ getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v) }, wallet, Date.now, []);
  const run = new DriveEvents();
  pr.on(e => { if (e.type === 'allthree') dailyComplete(); });
  pr.runStart(); run.start();
  function drive(seconds, speed = 90, overrides = {}) {
    const pin = { mps:speed * .44704, controls:{steer:.1,throttle:1,brake:0,handbrake:false},
      tier:'free',driving:true,...overrides };
    for (let i=0; i<seconds*10; i++) {
      const before = pr.s.miles;
      pr.tick(.1, pin);
      run.drive(pr.s, before, !!pin.wrongWay);
    }
  }
  return {pr, run, drive, wallet};
}

test('active miles exclude demo, automatic, paused, slow, wrong way, idle and above-cap distance', () => {
  const {pr,drive} = driver();
  for (const blocked of [{driving:false},{auto:true},{paused:true},{wrongWay:true}]) drive(80,90,blocked);
  drive(80,39);
  drive(31,0,{controls:{steer:0,throttle:1,brake:0,handbrake:false}});
  drive(150,94,{controls:{steer:0,throttle:1,brake:0,handbrake:false}});
  assert.equal(pr.recentDriverInput, false);
  assert.equal(pr.s.miles, 0);
  drive(30,200,{paid:20});
  assert.ok(pr.s.miles > .37 && pr.s.miles < .38);
  assert.deepEqual(labels(),[]);
  drive(26);
  assert.deepEqual(labels(),['miles','tutorial']);
  assert.equal(pr.recentDriverInput,true);
  pr.runStart();
  assert.equal(pr.recentDriverInput,false);
});

test('solo accumulates across saves and resets Monday Pacific even across a continuous drive', () => {
  const first = driver();
  first.drive(92); first.pr.save();
  const {pr,drive} = driver();
  assert.equal(pr.s.miles,first.pr.s.miles);
  drive(29);
  assert.deepEqual(labels(),['miles','tutorial','solo']);
  now = SEASON_START + 7 * 86400000;
  drive(39); assert.equal(events.length,3);
  drive(82);
  assert.deepEqual(labels().slice(3), ['miles','miles','solo']); // distinct extra mile for week-one pass catch-up
  assert.equal(new Set(events.map(e=>e.key)).size,events.length);
  assert.equal(pr.s.ultraDrive.week,'2026-12-21');
});

test('finish a clean Free Drive separately, never for a collision, wrong-way, auto or short drive', () => {
  const {run, drive, pr} = driver();
  drive(42);
  assert.ok(!labels().includes('clean'));
  run.finish(pr.runDelta().miles,0); run.finish(2,0);
  run.start(); run.finish(.99,0);
  run.start(); run.finish(10,1);
  run.start(); run.automated(); run.finish(10,0);
  run.start(); drive(1,90,{wrongWay:true}); run.finish(10,0);
  assert.equal(labels().filter(x=>x==='clean').length,1);
});

test('freeway exit needs manual parking and cannot be replayed by re-parking in the district', () => {
  const run = new DriveEvents();
  run.start(); run.park(true); // a direct landing is not a freeway trip
  run.enterCity(false); run.park(true);
  run.enterCity(true); run.park(false); run.park(true);
  assert.deepEqual(labels(), []);
  run.enterCity(true); run.park(true); run.park(true);
  assert.deepEqual(labels(), ['exit']);
  run.enterCity(true); run.park(true); run.park(true);
  assert.deepEqual(labels(), ['exit','exit']);
  assert.notEqual(events[0].key,events[1].key);
});

test('legacy odometer, daily payout, career and achievement are independent of gem rewards', () => {
  const {pr,drive,wallet} = driver();
  drive(1810,200);
  assert.deepEqual(labels(), ['miles','tutorial','solo','career','achievement']);
  assert.equal(pr.s.daily.bonus,false);
  pr.venueEnter('lot57'); pr.venueDid('lot57','sit'); pr.venueDid('lot57','talk');
  assert.equal(pr.s.daily.bonus,true);
  assert.equal(labels().filter(x=>x==='daily').length,1);
  const cash = wallet.cash();
  const c = context();
  let ledger = fresh(now);
  for (const {event,key} of events) {
    const request = {id:key,type:'event',event,revision:ledger.revision};
    ledger = transact(ledger, request, c);
    assert.equal(transact(ledger, request, c),ledger);
  }
  assert.equal(ledger.gems,100+15+50+100+5);
  assert.equal(wallet.cash(),cash);
});

test('game input releases only, never CPU turns, staging or an aborted shot', () => {
  const ctx = { F: {fromFrame:(x,z)=>[x,z],dirToLocal:(x,z)=>[x,z],yawFromFrame:()=>0},
    house:()=>({x:0,z:0,walkTo(){},home(){}}), tell(){}, competitive:()=>.5, person:()=>null, energy:()=>1,
    canvas:{clientHeight:600,addEventListener(){}}, player:{clearance:()=>5}, grid:{height:()=>0} };
  const g = new Games(ctx);
  g.begin('pool-1');
  g.mine.setAim(90,.01); g.mine.up();
  assert.deepEqual(labels(), []);
  g.mine.setAim(90,.75); g.mine.up(); g.mine.up();
  assert.deepEqual(labels(), ['pool']);
  g.begin('darts-1');
  g.mine.down(10,300); g.mine.up(10,300);
  assert.deepEqual(labels(), ['pool']);
  g.mine.down(10,300); g.mine.up(10,90); g.mine.up(10,90);
  assert.deepEqual(labels(), ['pool','darts']);
});

test('successful photo only, all ten live goal ids, one completion per event key', () => {
  photoResult('declined'); photoResult('failed'); assert.deepEqual(events,[]);
  photoResult('saved'); photoResult('shared');
  assert.deepEqual(labels(), ['photo','photo']);
  assert.notEqual(events[0].key,events[1].key);
  const g = readFileSync('src/game/Game.ts','utf8');
  assert.match(g,/if \(went > 0 && this\.manualPlay && view\.v > 0\) played\('heat'\)/);   // (went: the heat rose this step)
  assert.match(g,/if \(this\.manualPlay\) played\('escape'\);\s+this.ev.toast\('Lost the tail'/);
  assert.match(g,/pr\.venueEnter\(id\);\s+if \(!this.deviceRun && !this.attract\) played\(id\)/);
  for (const id of ['lot57','stoppage','heat','escape','darts','pool','exit','clean']) played(id);
  driver().drive(42);
  let ledger = fresh(now);
  for (const {event,key} of events) ledger = transact(ledger,{id:key,type:'event',event,revision:ledger.revision},context());
  assert.deepEqual(ledger.goals['2026-12-14'].sort(),Object.keys(GOALS).sort());
  assert.equal(ledger.seasons['2026-12-14'].level,10);
  assert.equal(ledger.cases.length,2);
});
