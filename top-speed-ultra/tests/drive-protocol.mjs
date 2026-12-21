// node tests/drive-protocol.mjs  — no browser, accounts, server or game build.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
const out = await build({ stdin: { contents: `
  export * from './src/net/driveProtocol';
  export { LocalTransport } from './src/net/localTransport';
  export { DriveSession } from './src/net/driveSession';
`, resolveDir: process.cwd() }, bundle: true, loader: { '.css': 'text' }, define: { 'import.meta.env': '{}' }, format: 'esm', write: false });
const { DriveGate, DriveTrack, driveRoom, safeHandle, readDrive, LocalTransport, DriveSession } =
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));

const id = 'aabbccddaabbccdd';
const packet = (changes = {}) => ({
  id, handle: 'OceanBlue', mode: 'free', car: 'oc-hyper', paint: 0x2266cc, voice: false, talking: false,
  x: 0, y: 1, z: 0, h: 0, v: 0, seq: 1, t: 0, ...changes,
});

test('freeway directions share a room, city is separate, unknown roads do not join', () => {
  for (const n of [5,405]) assert.equal(driveRoom('I-' + n, false), 'drive:i-' + n);
  for (const n of [91,55,57,22,73,133,241,261]) assert.equal(driveRoom('SR-' + n, false), 'drive:ca-' + n);
  assert.equal(driveRoom('SR-91', true), 'drive:anaheim');
  for (const r of [null, 'SR-0', 'I-5/north', 'free-drive', 'pursuit']) assert.equal(driveRoom(r, false), '');
});

test('only filtered handles and flat, finite, bounded drive packets', () => {
  for (const h of ['OceanBlue','SunsetRed','Test_One']) assert.equal(safeHandle(h), h);
  for (const h of [0, null, '', 'ab', 'x'.repeat(17), 'ass', 'idiot', 'kys', '<b>Test', '5551234567', 'a@b.com']) assert.equal(safeHandle(h), '');
  assert.deepEqual(readDrive(packet(), id), packet());
  for (const raw of [null, {}, 1, true, [], 'a'.repeat(4096), Object.create(packet()), packet({ text: '' })]) assert.equal(readDrive(raw, id), null);
  for (const k of Object.keys(packet())) {
    const missing = packet(); delete missing[k];
    assert.equal(readDrive(missing, id), null, k);
    for (const val of [null, {}, ['ok'], 'x'.repeat(20000), Infinity, -Infinity, NaN]) assert.equal(readDrive(packet({ [k]: val }), id), null, k);
  }
  for (const change of [
    { id: 'dddddddddddddddd' }, { handle: 'idiot' }, { car: 'abc' }, { mode: 'other' }, { talking: true }, { voice: true },
    { x: -60001 }, { z: 60001 }, { y: 1501 }, { y: -201 }, { v: -41 }, { v: 171 }, { h: Math.PI + 1e-6 },
    { seq: 0 }, { seq: 1.1 }, { seq: 2 ** 31 }, { t: -1 }, { paint: -1 }, { paint: 0xffffff + 1 }, { paint: 1.5 },
  ]) assert.equal(readDrive(packet(change), id), null, JSON.stringify(change));
});

test('replays, bursts, identity changes, speed inflation and forged clocks cannot move peers', () => {
  const gate = new DriveGate();
  const send = (seq, now, changes = {}) => !!gate.accept(packet({ seq, t: now, ...changes }), id, now);
  assert.ok(send(1, 0));
  assert.ok(!send(1, 250));
  for (const c of [{ t: 0 }, { car: 'vela-e' }, { handle: 'Another' }, { v: 170, z: 40 }, { v: 170 },
    { y: 20 }, { z: 50, t: 30000 }, { x: 40 }, { z: 9 }]) assert.ok(!send(2, 250, c), JSON.stringify(c));
  assert.ok(send(2, 250, { z: .3, v: 2 }));
  assert.ok(send(3, 251));
  assert.ok(send(4, 252));
  assert.ok(!send(5, 253));
  assert.ok(send(5, 500));
  assert.ok(!send(6, 501));
});

test('eight remote slots, immediate leave, silent timeout and independent per-peer rates', () => {
  const gate = new DriveGate();
  const put = (i, ms) => {
    const id = String(i).padStart(16, '0');
    return gate.accept(packet({ id }), id, ms);
  };
  for (let i = 0; i < 8; i++) assert.ok(put(i, 0));
  assert.equal(put(8, 100), null);
  gate.leave('0'.repeat(16));
  assert.ok(put(8, 100));
  assert.equal(put(0, 150), null);
  assert.ok(put(0, 3101));
});

for (const mph of [30, 200]) test(mph + ' mph, 4 Hz → 60 Hz, sender offset, throttling, coast and smooth recovery', () => {
  const track = new DriveTrack(), v = mph * .44704;
  const sample = n => track.sample(7000 + n * 1000 / 60);
  const push = n => track.push(packet({ seq: n + 1, t: n * 1000 / 60, z: n / 60 * v, v }), 7000 + n * 1000 / 60);
  let pos;
  for (let i = 0; i < 120; i++) {
    if (i % 15 === 0 && i !== 45) push(i);
    const next = sample(i);
    if (i > 8) assert.ok(Math.abs(next.z - pos.z - v / 60) < 1e-6);
    pos = next;
  }
  for (let i = 120; i < 160; i++) sample(i); // packets stop, receiver keeps rendering
  assert.ok(Math.abs(sample(160).z - v * (105 / 60 + .5)) < 1e-6);
  const held = sample(180).z;
  push(181);
  const recovery = sample(181).z - held;
  assert.ok(recovery > 0 && recovery <= (12 + 1.4 * v) / 60 + .001);
});

test('interpolation follows the short arc across the heading wrap and changes elevation', () => {
  const tr = new DriveTrack();
  tr.push(packet({ h: Math.PI - .1 }), 100);
  tr.push(packet({ h: -Math.PI + .1, seq: 2, t: 250, y: 3 }), 350);
  const mid = tr.sample(350);
  assert.ok(Math.abs(Math.abs(mid.h) - Math.PI) < 1e-6);
  assert.equal(mid.y, 2);
});

test('malformed local envelopes, chat and voice are rejected before storage or delivery', () => {
  const wire = [];
  globalThis.window = { setInterval: () => 0 };
  globalThis.addEventListener = globalThis.removeEventListener = () => {};
  globalThis.BroadcastChannel = class { postMessage(w) { wire.push(w); } close() {} };
  const local = new LocalTransport();
  const room = 'drive:i-5';
  local.join(room, () => packet({ id: local.id }));
  local.sendText({}); local.signal({});
  assert.equal(wire.length, 1);
  const envelope = { v: 1, room, from: id, w: { k: 'pres', p: packet() } };
  for (const w of [null, {}, { k:'pres' }, { k:'pres', p: packet({ text: ['z'.repeat(10000)] }) },
    { k:'pres', p: packet(), nested: [] }, { k:'pres', p: packet({ v: NaN }) }, { k:'text', m: {from:id} },
    { k:'sig', s: {from:id, to:local.id} }, { k:'block', b: { from:id, to:local.id, on:1 } }]) local.onWire({ ...envelope, w });
  local.onWire({ ...envelope, box: 'x'.repeat(5000) });
  local.onWire({ ...envelope, from: 'ffffeeeeffffeeee' });
  local.onWire({ ...envelope, room: 'drive:anaheim' });
  assert.deepEqual(local.peers(), []);
  assert.equal(local.received, 0);
  local.onWire(envelope);
  assert.deepEqual(local.peers(), [packet()]);
  // A syntactically valid replay or teleport must never reach peers().
  local.onWire(envelope);
  local.onWire({ ...envelope, w: { k:'pres', p:packet({seq:2,t:250,x:500,v:170}) } });
  assert.equal(local.received, 1);
  assert.deepEqual(local.peers(), [packet()]);
  local.onWire({ ...envelope, w: { k:'bye', from:id } });
  assert.deepEqual(local.peers(), []);
  local.close();
});

test('owner loopback uses only an eligible account handle and leaves the old room before joining the next', async () => {
  const signals = [], storage = new EventTarget();
  let links = 0, timers = 0, groups = 0, age = null, route = 'I-405';
  globalThis.window = storage;
  window.setInterval = () => ++timers;
  globalThis.clearInterval = () => --timers;
  globalThis.addEventListener = storage.addEventListener.bind(storage);
  globalThis.removeEventListener = storage.removeEventListener.bind(storage);
  globalThis.localStorage = { getItem: key => key === 'ocu.store.age' ? age : null };
  globalThis.BroadcastChannel = class {
    constructor() { links++; }
    postMessage(m) { signals.push(m); }
    close() { links--; }
  };
  const element = () => ({ setAttribute() {}, append() {}, remove() {} });
  globalThis.document = { createElement: element, body: element() };
  const game = { phys: { ...packet(), psi: 0, vx: 0 }, inAnaheim: false, adopt: (_, add) => groups += add ? 1 : -1,
    renderer: { domElement: { getBoundingClientRect: () => ({}) } } };
  const source = { eligible: () => true, route: () => route, car: () => ({ car: 'rossini-gt', paint: 1 }) };
  const open = fixture => DriveSession.open(game, source, { fixture });
  const account = { handle: 'OceanBlue' };
  assert.equal(await open(account), undefined);
  age = JSON.stringify({ ok13:false });
  assert.equal(await open(account), undefined);
  age = JSON.stringify({ ok13:true });
  for (const bad of [null, { name:'Other' }, { ...account, nickname:'Nick' }, { handle:'idiot' }])
    assert.equal(await open(bad), undefined);
  assert.equal(links + timers + groups, 0);
  const session = await open(account);
  assert.equal(session.state().room, 'drive:i-405');
  const old = { v:1, room:'drive:i-405', from:id, w:{ k:'pres', p:packet() } };
  session.t.onWire(old);
  assert.equal(session.state().received, 1);
  assert.ok(session.block(id));
  session.t.onWire({ ...old, w: { k:'bye', from:id } });
  session.t.onWire(old);
  assert.equal(session.state().received, 1);
  assert.ok(session.block(id, false));
  assert.deepEqual(signals.filter(e => e.w.k === 'block').map(e => e.w.b.on), [true,true,false]);
  game.inAnaheim = true;
  session.frame(.01);
  assert.equal(session.state().room, 'drive:anaheim');
  session.t.onWire(old);
  assert.equal(session.state().received, 1);
  game.inAnaheim = false; route = 'SR-91';
  session.frame(.01);
  assert.equal(session.state().room, 'drive:ca-91');
  assert.equal(timers, 1);
  age = null; storage.dispatchEvent(new Event('storage'));
  assert.deepEqual([timers,links,groups], [0,0,0]);
  assert.deepEqual(signals.filter(e => e.w.k !== 'block').map(e => [e.w.k, e.room]), ['drive:i-405','drive:anaheim','drive:ca-91'].flatMap(room => [['pres',room],['bye',room]]));
  assert.deepEqual(signals.filter(e => e.w.k === 'pres').map(e => e.w.p.seq), [1,2,3]);
  session.dispose();
  assert.deepEqual([timers,links,groups], [0,0,0]);
});

test('a packet arriving one frame early or late does not jump the ghost at 30 or 200 mph', () => {
  for (const mph of [30,200]) {
    const track = new DriveTrack(), v = mph * 0.44704;
    let last;
    for (let i = 0; i <= 150; i++) {
      const t = Math.round(i * 1000 / 60);
      if (i % 15 === 0) {
        const jitter = i === 75 ? -17 : i === 105 ? 17 : 0;
        track.push(packet({ t, z: v * t / 1000, v }), 7000 + t + jitter);
      }
      const z = track.sample(7000 + t).z;
      if (i > 15) assert.ok(z > last && z - last <= 2 * v / 60, mph + ' mph, step ' + (z - last));
      last = z;
    }
  }
});
