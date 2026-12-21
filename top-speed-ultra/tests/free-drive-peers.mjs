// Owner test build. Run after npm run build, or set GAME_HTML to a frozen artifact.html.
// Two genuine Free Drive simulations in one browser context. Hold the render loops so a slow
// software GPU can't become a network clock. Step the game physics and real transport timers
// together, sample the instance matrices every frame, then force actual WebGL draws on both.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const html = readFileSync(process.env.GAME_HTML || 'dist/artifact.html');
const host = createServer((req, res) => {
  if (req.url !== '/artifact.html') return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
});
const browser = await venueBrowser();
await new Promise(resolve => host.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + host.address().port + '/artifact.html#owner=1';
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
context.setDefaultTimeout(600_000);
const errors = [];
const quality = process.argv.includes('--retro') ? 'low' : 'high';
const handles = ['OceanBlue', 'SunsetRed'];

async function boot(paint, preset) {
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('websocket', () => errors.push('unexpected network session'));
  await page.addInitScript(({ paint, preset }) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: preset, style: preset === 'low' ? 'retro' : 'standard', owner: true, paints: { 'oc-hyper': paint }, pursuitMusic: 0,
      qualityChosen: true, adaptive: false, start: 'I-405 North', time: 'day', weather: 'clear', chat: false }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: preset, scale: 1, target: 60, skipped: true, rounds: [] }));
    localStorage.setItem('tsu.ownerCar', 'oc-hyper');
    localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true }));
  }, { paint, preset });
  await page.goto(url);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  console.log('Menu ready, selecting Free Drive');
  await page.evaluate(() => window.__game.hold(true));
  await page.getByRole('radio', { name: /Pursuit/ }).evaluate(el => el.click());
  assert.equal(await page.locator('.mp-net').count(), 0, 'Pursuit is strictly offline');
  await page.getByRole('radio', { name: /Free Drive/ }).evaluate(el => el.click());
  const online = page.locator('.mp-net .soon');
  assert.equal(await online.getAttribute('aria-disabled'), 'true');
  assert.equal(await online.getAttribute('aria-pressed'), 'false');
  assert.match(await online.getAttribute('title'), /online.*coming soon/i);
  await page.getByRole('button', { name: 'Start run', exact: true }).evaluate(el => el.click());
  console.log('Starting owner run');
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  const initial = await page.evaluate(async () => {
    const g = window.__game;
    g.hold(true);
    await g.warmIdle();
    g.fastForward(0); // dismiss the menu-start intro before placing either car
    return [g.ownerMode, g.mode, g.driving, g.settings.quality, !!g.driveSession, typeof g.testDriveSession, devicePixelRatio];
  });
  assert.deepEqual(initial, [true, 'free', 'oc-hyper', preset, false, 'function', 3]);
  console.log(preset, 'Offline Free Drive started at 393 × 852 DPR 3, Online still coming soon');
  return page;
}

const join = (page, i) => page.evaluate(async handle => {
  // Reproduce timer throttling on one tab. No packet modification or bypass of the receiver.
  const interval = window.setInterval;
  let n = 0;
  window.stride = 1;
  window.setInterval = (f, ms, ...args) => interval(ms !== 250 ? f : () => {
    if (++n % window.stride === 0) f();
  }, ms, ...args);
  try { return await window.__game.testDriveSession({ handle }); }
  finally { window.setInterval = interval; }
}, handles[i]);

// Each car has a clear lane for the constant-speed measurement. No repositioning during a run.
async function startPair(pages, mph) {
  await Promise.all(pages.map(p => p.evaluate(() => window.__game.testDriveSession(null))));
  await Promise.all(pages.map((page, index) => page.evaluate(({ index, mph }) => {
    const g = window.__game, path = g.path;
    g.traffic.cars.length = 0;
    g.traffic.level.perKmLane = 0;
    g.apLane = 1;
    // Avoid curves where the game's autopilot brakes below 200 mph. Include its 3 s lookahead.
    let station = Math.round(path.len * .12);
    for (; station + 900 < path.len; station += 50) {
      let k = 0;
      for (let d = 0; d < 900; d += 5) k = Math.max(k, Math.abs(path.sample(station + d).k));
      if (k < .0008) break;
    }
    if (station + 900 >= path.len) throw Error('No straight found on ' + path.label);
    g.placeCar(path, station + 36 * index, 1, mph * .44704);
    g.stream(200);
    g.updateCamera(1);
  }, { index, mph })));
  assert.ok(await join(pages[0], 0));
  const first = (await drive(pages, mph, 30)).at(-1);
  assert.equal(first[0].state.peers.length, 0);
  assert.equal(first[1].state, null);
  assert.ok(await join(pages[1], 1));
  await drive(pages, mph, 45); // acquire through the low-rate wire and fill the interpolation window
}

async function drive(pages, mph, frames) {
  const log = [];
  for (let t = 0; t < frames; t++) {
    await Promise.all(pages.map(page => page.evaluate(speed => {
      const g = window.__game;
      g.fastForward(1 / 60, {}, speed);
      g.car.update(1 / 60, 1, g.phys, false, g.time, g.path);
      g.updateCamera(1 / 60);
    }, mph * .44704)));
    await context.clock.runFor([17, 16, 17][t % 3]);
    log.push(await Promise.all(pages.map(page => page.evaluate(() => {
      const g = window.__game, { x, z } = g.phys;
      g.driveSession?.frame(1 / 60);
      const state = g.driveSession?.state() ?? null;
      const mesh = g.scene.getObjectByName('free-drive-peers')?.children.find(o => o.instanceColor);
      const m = mesh?.instanceMatrix.array, pos = g.car.root.position;
      const model = mesh?.count === 1 ? { x: m[12] + x - pos.x, z: m[14] + z - pos.z } : null;
      return { at: performance.now(), x, z, car: g.driving, paint: g.paintNow(), state, model };
    }))));
  }
  return log;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function motion(log, mph, throttled) {
  const speed = mph * .44704;
  for (const i of [0, 1]) {
    const other = 1 - i;
    let last, lastAt = 0, travelled = 0, max = 0, lag = 0;
    for (const frame of log) {
      const { state, model } = frame[i], driver = frame[other];
      const [peer] = state.peers;
      assert.equal(state.drawn, 1);
      assert.equal(peer.id, driver.state.id);
      assert.equal(peer.handle, handles[other]);
      assert.equal(peer.car, driver.car);
      assert.equal(peer.paint, driver.paint);
      assert.ok(model && distance(model, peer) < .005, 'rendered body tracks the received pose');
      lag = Math.max(lag, distance(model, driver));
      if (last) {
        const step = distance(model, last);
        const dt = frame[i].at - lastAt;
        assert.ok(dt === 16 || dt === 17, 'unexpected simulation step ' + dt);
        assert.ok(step > 0 && step <= 2 * speed / 60,
          `held frame or jump for ${handles[i]} at ${mph} mph, ${dt} ms step, ${step} m moved, last pose ${peer.age} ms old, ${state.received} packets`);
        max = Math.max(max, step);
        travelled += step;
      }
      last = model;
      lastAt = frame[i].at;
    }
    const hz = throttled && i === 1 ? 2 : 4;
    const sent = log.at(-1)[i].state.sent - log[0][i].state.sent;
    assert.equal(sent, hz * log.length / 60);
    const measured = travelled * 60 / (log.length - 1) / .44704;
    console.log(handles[i], throttled ? 'throttle' : 'normal', 'sent', sent, 'saw', measured.toFixed(1), 'mph, max step', max.toFixed(3), 'm, lag', lag.toFixed(2), 'm');
    assert.ok(Math.abs(measured - mph) < mph * .05);
    assert.ok(lag < speed * .30, 'remote pose must follow actual peer motion');
  }
}

// Aim at the other driver (the leading car looks back). Inspect the main-camera draw,
// not just the existence of an object or a tag. Read back a pixel to finish GPU work.
async function render(page, name, count) {
  const snap = await page.evaluate(name => {
    const g = window.__game, session = g.driveSession, camera = g.camera;
    const peer = session.state().peers.find(p => p.handle === name);
    const pos = g.car.root.position;
    camera.position.copy(pos);
    camera.position.y += 3;
    camera.lookAt(pos.x + peer.x - g.phys.x, peer.y + 1, pos.z + peer.z - g.phys.z);
    camera.updateMatrixWorld(true);
    session.frame(1 / 60);
    const mesh = g.scene.getObjectByName('free-drive-peers').children.find(o => o.instanceColor);
    const old = mesh.onBeforeRender;
    let drawn = 0;
    mesh.onBeforeRender = function (...args) {
      if (args[2] === camera) drawn = this.count;
      old.apply(this, args);
    };
    try { g.draw(performance.now(), 1 / 60); }
    finally { mesh.onBeforeRender = old; }
    const gl = g.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const labels = [...document.querySelectorAll('.drive-peers .pc-tag b')]
      .filter(b => b.checkVisibility({ visibilityProperty: true }) && b.getBoundingClientRect().width > 0).map(b => b.textContent);
    const color = session.cars.col.clone();
    mesh.getColorAt(0, color);
    const model = document.querySelector('.drive-peers [data-car="oc-hyper"] small')?.textContent;
    return { model, paint: color.getHex(), expected: peer.paint, drawn, labels, gpu: window.__gpuMem.snap(),
      calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles };
  }, name);
  assert.equal(snap.drawn, count);
  assert.equal(snap.paint, snap.expected);
  assert.equal(snap.labels.length, count);
  assert.match(snap.model, /^OC Hypercar · /);
  assert.ok(snap.labels.includes(name), 'missing visible handle ' + name);
  assert.equal(snap.gpu.lost, 0);
  assert.ok(snap.gpu.peakBytes < 296 * 1048576, JSON.stringify(snap.gpu));
  return snap;
}

async function capacity(page) {
  // Same camera, same instant, same renderer and first peer. Seven more valid senders and
  // one excess sender all use the normal loopback channel, with the receiver cap in force.
  const one = await render(page, handles[1], 1);
  await page.evaluate(() => {
    const s = window.__game.driveSession.state(), lead = s.peers[0];
    const bc = new BroadcastChannel('tsu.chat.v1');
    for (let i = 1; i <= 8; i++) {
      const id = 'ExtraDriverPeer0' + i;
      const down = 12 + 9 * Math.floor((i - 1) / 3), lane = 4 * ((i - 1) % 3 - 1);
      const x = lead.x + Math.sin(lead.h) * down + Math.cos(lead.h) * lane;
      const z = lead.z + Math.cos(lead.h) * down - Math.sin(lead.h) * lane;
      const p = { id, handle: 'Guest' + i, x, y: lead.y, z, h: lead.h, v: 0,
        car: 'rossini-gt', paint: 0x22cc55, mode: 'free', voice: false, talking: false, t: performance.now(), seq: 1 };
      bc.postMessage({ v: 1, room: s.room, from: id, w: { k: 'pres', p } });
    }
    bc.close();
  });
  await context.clock.runFor(1);
  const eight = await render(page, handles[1], 8);
  console.log(quality, '1 → 8 ghosts, GPU MiB', one.gpu.total, '→', eight.gpu.total, 'peak', eight.gpu.peak,
    'buffer bytes', one.gpu.bufferBytes, '→', eight.gpu.bufferBytes, 'calls', one.calls, '→', eight.calls, 'triangles', one.triangles, '→', eight.triangles);
  assert.equal(eight.gpu.bufferBytes, one.gpu.bufferBytes);
  assert.equal(eight.gpu.bytes, one.gpu.bytes);
  assert.equal(eight.gpu.peakBytes, one.gpu.peakBytes);
  assert.equal(eight.calls, one.calls);
  return eight;
}

try {
  await context.addInitScript(gpuMemInit);
  // Boot the second driver on Retro first. A High warm-up intentionally marks
  // localStorage until 30 live frames, which a paused tab hasn't had yet.
  const b = await boot(0x7d828a, 'low'), a = await boot(0x9cc8ff, quality), pages = [a, b];
  assert.notEqual(...await Promise.all(pages.map(p => p.evaluate(() => window.__game.paintNow()))));
  await context.clock.install();
  await context.clock.pauseAt(new Date(Date.now() + 1000));
  await a.evaluate(() => localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: false })));
  assert.equal(await join(a, 0), false);
  await a.evaluate(() => localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true })));
  assert.equal(await a.evaluate(() => window.__game.testDriveSession({ handle: 'idiot' })), false);
  assert.equal(await a.evaluate(() => window.__game.testDriveSession({ handle: 'ValidName', extra: true })), false);
  for (const mph of [30, 200]) {
    await startPair(pages, mph);
    motion(await drive(pages, mph, 120), mph, false);
    await render(a, handles[1], 1);
    await render(b, handles[0], 1);
  }
  await b.evaluate(() => { window.stride = 2; });
  motion(await drive(pages, 200, 120), 200, true);
  const eight = await capacity(a);
  await b.evaluate(() => { window.stride = Infinity; });
  await context.clock.runFor(3250);
  const remaining = page => page.evaluate(() => {
    const session = window.__game.driveSession;
    session.frame(1 / 60);
    return [session.state().peers.length, session.state().drawn, document.querySelectorAll('.drive-peers .pc-tag').length];
  });
  assert.deepEqual(await remaining(a), [0, 0, 0], 'silent handles and cars expire');
  await b.evaluate(() => { window.stride = 1; });
  await context.clock.runFor(250);
  assert.deepEqual(await remaining(a), [1, 1, 1]);
  const reported = await a.evaluate(() => {
    const session = window.__game.driveSession, id = session.state().peers[0].id;
    if (!session.report(id, 'safety') || !session.block(id, true)) return false;
    const last = JSON.parse(localStorage.getItem('tsu.drive.reports')).at(-1);
    return last.id === id && last.reason === 'safety' && !('handle' in last) && id;
  });
  assert.ok(reported);
  await context.clock.runFor(250);
  assert.deepEqual(await remaining(a), [0, 0, 0]);
  assert.deepEqual(await remaining(b), [0, 0, 0]);
  assert.ok(await a.evaluate(id => window.__game.driveSession.block(id, false), reported));
  await context.clock.runFor(500);
  assert.deepEqual(await remaining(a), [1, 1, 1]);
  await b.close();
  await context.clock.runFor(250);
  assert.deepEqual(await remaining(a), [0, 0, 0], 'closed peer leaves before timeout');
  // No physics or camera advance since the eight-peer sample. Measure the normal
  // offline game again after disposing the last shared instance buffers.
  const offline = await a.evaluate(async () => {
    const g = window.__game;
    await g.testDriveSession(null);
    g.draw(performance.now(), 1 / 60);
    const gl = g.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return { gpu: window.__gpuMem.snap(), calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles };
  });
  console.log(quality, 'offline → 8 ghosts, GPU MiB', offline.gpu.total, '→', eight.gpu.total, 'delta bytes',
    eight.gpu.bytes - offline.gpu.bytes, 'calls', offline.calls, '→', eight.calls,
    'triangles', offline.triangles, '→', eight.triangles);
  assert.ok(eight.gpu.bytes - offline.gpu.bytes < 1048576, 'shared ghost geometry must fit within 1 MiB');
  assert.ok(await join(a, 0));
  await context.clock.resume();
  const pursuit = await a.evaluate(async handle => {
    const g = window.__game;
    await g.start('survival', g.path.label, 'medium', { intro: false });
    return [g.mode, !!g.driveSession, await g.testDriveSession({ handle })];
  }, handles[0]);
  assert.deepEqual(pursuit, ['survival', false, false]);
  assert.deepEqual(errors, []);
  console.log('PASS: Free Drive two-page loopback, late join, throttle, cap, timeout, close, age gate, offline Pursuit');
} finally {
  await browser.close();
  host.close();
}
