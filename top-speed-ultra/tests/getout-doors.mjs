// node tests/getout-doors.mjs [dist/top-speed-ultra.html] [--car=rossini-gt] [--tag=after] [--out=dir] [--measure]
// Park, Get out, a few steps and Drive on at both Anaheim venues on a 390 x 844 phone, recorded tick by tick
// (owner, 2026-12-21: "make sure the animations when getting out the car and parking is super smooth and butterfly
// doors work accordingly"). For every browser tick it logs which renderer is on screen, the camera in the car's own
// frame (both scenes share it: the walking page's origin offset is read from its door), the field of view, the
// driver's door (Game.carDoor / __onfoot.carDoor) and the frame callbacks' script time; it writes one contact sheet per
// venue (four rows of 12 evenly spaced frames: Park, Get out, steps, Drive on) and a JSON log.
//
// Checks (skipped with --measure, which only records, for a build without the door hooks):
//   - the door goes 0 -> open -> 0 across the get-out and again across the drive-on (both door types);
//   - a butterfly car's door turns on the upward hinge (its leaf rises), an ordinary car's swings flat (it does not);
//   - the camera never jumps more than CAM_STEP metres or CAM_TURN degrees, or the field of view FOV_STEP degrees,
//     from one drawn frame to the next during either transition (measured in the car's frame, across the scene swap);
//   - no loading screen, veil or fade on any tick; each tick's frame callbacks within SCRIPT_MS.
// The display gap between ticks is reported, not asserted (the software renderer's raster inflates it).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d;
const car = arg('car', 'rossini-gt'), tag = arg('tag', 'after'), measure = process.argv.includes('--measure'), closeups = process.argv.includes('--closeups');
const out = arg('out', 'control/anim/getout-2026-12-21');
const only = arg('venues', 'lot57,stoppage').split(',');
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
// thresholds, per frame at 60 fps (each drawn frame's motion scaled by 1/60 s over the time it stood for, capped as the
// game's clocks are at 1/16 s): 0.08 m (4.8 m/s), 6 degrees (360 degrees/s) and 1.5 degrees of field of view; a cut
// or a pop is a move with no time behind it and lands far over these
const CAM_STEP = 0.08, CAM_TURN = 6, FOV_STEP = 1.5, SCRIPT_MS = 250;
mkdirSync(out, { recursive: true });

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1500000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(({ car }) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  const raf = requestAnimationFrame.bind(window);
  const W = 130, H = 281;
  window.requestAnimationFrame = (cb) => raf((t) => {
    const g0 = window.__game?.frames, w0 = window.__onfoot?.frames;
    const s0 = performance.now();
    cb(t);
    const script = performance.now() - s0;
    const rec = window.rec;
    if (!rec?.on) return;
    let f = rec.ticks.at(-1);
    if (f?.t !== t) {
      f = { t, script: 0 }; rec.ticks.push(f);
      // what is on screen this tick, read after all of this tick's callbacks have run (a later callback of the same
      // tick adds to the script time and replaces the sample)
    }
    f.script += script;
    const g = window.__game, o = window.__onfoot;
    if (g.frames === g0 && o?.frames === w0) return;   // (nothing drawn by this callback)
    const foot = document.getElementById('view');
    const live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]');
    f.side = live ? 'walk' : 'drive';
    const cam = live ? window.__walkCam : g.camera;
    const root = g.car.root;
    if (cam) {
      const off = live ? rec.offset : null;
      if (!live || off) {
        const T = g.three;
        const p = new T.Vector3().copy(cam.position);
        // the drive scene draws round its own origin (root = game position - origin); the walking page round the
        // venue's (local + offset = game position, ground at 0): both into the car's frame
        if (live) { p.x += off.x - g.phys.x; p.z += off.z - g.phys.z; }
        else p.sub(root.position);
        p.applyQuaternion(root.quaternion.clone().invert());
        const q = root.quaternion.clone().invert().multiply(cam.quaternion);
        f.cam = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, cam.fov];
      }
    }
    f.phase = g.venue()?.phase ?? null;
    f.progress = g.crossing?.progress ?? null;
    f.door = live ? o?.carDoor?.() ?? null : g.carDoor?.() ?? null;
    f.body = [root.position.x, root.position.y, root.position.z, g.car.body.position.y, g.car.body.rotation.x];
    f.avatar = live && o?.avatarShown ? o.avatarShown() : null;
    const covered = [...document.querySelectorAll('[data-arrival],#loading,.loading-screen,.loadbar,[data-vv-title],[data-veil]')].some((n) => {
      if (!n.getClientRects().length) return false;
      for (let e = n; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity <= 0) return false; }
      return true;
    });
    let faded = false; const cv = live ? foot : g.renderer.domElement;
    for (let e = cv; e && !faded; e = e.parentElement) faded = +getComputedStyle(e).opacity < 1;
    f.covered = covered || faded;
    if (cv && rec.pixels) {
      rec.ctx ??= Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
      rec.ctx.drawImage(cv, 0, 0, W, H);
      f.px = rec.ctx.getImageData(0, 0, W, H);
      const a = rec.last?.data, b = f.px.data;
      if (a) { let d = 0; for (let j = 0; j < b.length; j += 4) d += Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]); f.diff = d / (3 * b.length / 4); }
      rec.last = f.px;
    }
  });
}, { car });

const deg = (r) => (r * 180) / Math.PI;
function analyse(ticks) {
  const drawn = ticks.filter((f) => f.cam);
  let jump = 0, turn = 0, fov = 0, at = null;
  // per drawn frame, scaled to one 60 fps frame by the time the frame stood for: the game's and the pages' clocks
  // step at most 1/16 s a frame (CabinStep.advance, the rigs' own caps), so a slow software frame moves the camera
  // further in a smooth path and is not a pop; a pop moves it with no time behind it
  let raw = 0;
  for (let i = 1; i < drawn.length; i++) {
    const a = drawn[i - 1].cam, b = drawn[i].cam;
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const dot = Math.min(1, Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]));
    const ang = deg(2 * Math.acos(dot)), df = Math.abs(b[7] - a[7]);
    const k = (1 / 60) / Math.min(1 / 16, Math.max(1 / 144, (drawn[i].t - drawn[i - 1].t) / 1000));
    raw = Math.max(raw, d);
    if (d * k > jump) { jump = d * k; at = { i, side: drawn[i].side, swap: drawn[i].side !== drawn[i - 1].side, metres: +d.toFixed(3) }; }
    turn = Math.max(turn, ang * k); fov = Math.max(fov, df * k);
  }
  const swapAt = drawn.findIndex((f, i) => i && f.side !== drawn[i - 1].side);
  let swap = null;
  if (swapAt > 0) {
    const a = drawn[swapAt - 1].cam, b = drawn[swapAt].cam;
    const dot = Math.min(1, Math.abs(a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]));
    swap = { metres: +Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]).toFixed(3), degrees: +deg(2 * Math.acos(dot)).toFixed(2), fov: +Math.abs(b[7] - a[7]).toFixed(2) };
  }
  // the picture's own change from tick to tick (mean absolute difference, 0..255), largest and median
  const diffs = ticks.filter((f) => f.diff !== undefined).map((f) => f.diff);
  const sorted = [...diffs].sort((x, y) => x - y);
  const gaps = ticks.slice(1).map((f, i) => f.t - ticks[i].t);
  const doors = ticks.map((f) => f.door?.amount ?? null).filter((v) => v !== null);
  return {
    ticks: ticks.length, drawn: drawn.length, seconds: +((ticks.at(-1)?.t - ticks[0]?.t) / 1000 || 0).toFixed(3),
    drive: ticks.filter((f) => f.side === 'drive').length, walk: ticks.filter((f) => f.side === 'walk').length,
    camJump: +jump.toFixed(3), camJumpAt: at, camJumpRaw: +raw.toFixed(3), camTurn: +turn.toFixed(2), fovStep: +fov.toFixed(2), swap,
    picDiffMax: +(sorted.at(-1) ?? 0).toFixed(1), picDiffMedian: +(sorted[sorted.length >> 1] ?? 0).toFixed(1),
    maxScript: +Math.max(0, ...ticks.map((f) => f.script)).toFixed(1),
    maxScriptAt: (() => { let b = null; ticks.forEach((f, i) => { if (!b || f.script > b.ms) b = { i, ms: +f.script.toFixed(1), side: f.side ?? null, progress: f.progress, prevSide: ticks[i - 1]?.side ?? null }; }); return b; })(), maxGap: +Math.max(0, ...gaps).toFixed(1),
    medianGap: +([...gaps].sort((x, y) => x - y)[gaps.length >> 1] ?? 0).toFixed(1),
    covered: ticks.filter((f) => f.covered).length,
    doorMax: doors.length ? +Math.max(...doors).toFixed(3) : null, doorFirst: doors[0] ?? null, doorLast: doors.at(-1) ?? null,
    doorKind: ticks.find((f) => f.door)?.door.kind ?? null, doorRise: ticks.reduce((m, f) => Math.max(m, f.door?.rise ?? 0), 0),
  };
}

async function record(name, fn, pixels = true) {
  await page.evaluate((pixels) => { window.rec.ticks = []; window.rec.pixels = pixels; window.rec.on = true; window.rec.last = null; }, pixels);
  await fn();
  // the 12 frames for the sheet stay in the page (window.sheetRows); only the numbers come back
  return page.evaluate((name) => {
    const r = window.rec; r.on = false; const t = r.ticks; r.ticks = [];
    const fr = t.filter((f) => f.px), N = 12, keep = [];
    for (let i = 0; i < N && fr.length; i++) keep.push(fr[Math.round((i * (fr.length - 1)) / (N - 1))]);
    (window.sheetRows ??= []).push({ name, frames: keep.map((f) => ({ px: f.px, side: f.side, progress: f.progress, door: f.door })) });
    return t.map(({ px, ...f }) => f);
  }, name);
}

// four rows of 12 frames, put together in the page from the frames record() kept
async function sheet(file) {
  const jpeg = await page.evaluate(() => {
    const rows = window.sheetRows; window.sheetRows = [];
    const W = 130, H = 281, N = 12, label = 18;
    const c = document.createElement('canvas'); c.width = W * N; c.height = rows.length * (H + label);
    const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
    rows.forEach((r, ri) => {
      const y0 = ri * (H + label);
      x.fillStyle = '#e8eef5'; x.font = '13px sans-serif'; x.fillText(r.name, 4, y0 + 13);
      r.frames.forEach((f, i) => {
        x.putImageData(f.px, i * W, y0 + label);
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * W, y0 + label + H - 14, W, 14);
        x.fillStyle = '#fff'; x.font = '10px sans-serif';
        x.fillText(`${f.side[0]} ${f.progress != null ? 'p' + f.progress.toFixed(2) : ''} ${f.door ? 'd' + f.door.amount.toFixed(2) : ''}`, i * W + 3, y0 + label + H - 3);
      });
    });
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  });
  writeFileSync(file, Buffer.from(jpeg, 'base64'));
}

const log = { car, tag, html, at: new Date().toISOString(), thresholds: { CAM_STEP, CAM_TURN, FOV_STEP, SCRIPT_MS }, venues: {} };
async function visit(id, link, s, lane) {
  console.log('Visiting', id, car);
  await page.evaluate(async ({ link, s, lane }) => {
    const g = window.__game;
    await g.warmIdle();
    g.setCam('cockpit'); g.camBlend = 1;
    g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(), s, lane, 3);
    g.stream(300);
    g.fastForward(.55, { steer: .22 });
    g.input.clear(); g.stream(300);
    for (let i = 0; i < 40 && g.phys.vx > 1.6; i++) g.fastForward(.05, { brake: 1 });
    g.input.clear();
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
    window.rec = window.rec ?? { ticks: [], on: false };
  }, { link, s, lane });
  await page.waitForSelector('.venue-prompt:not(.street-prompt)');
  // 1. Park: from the tap until the car has settled (1.2 s of game time and at least 8 drawn ticks)
  const park = await record(`Park · ${car} · ${id} · ${tag}`, async () => {
    await page.tap('.venue-prompt:not(.street-prompt)');
    await page.waitForSelector('.venue-park .getout');
    await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 1500 || n < 10) { await new Promise(requestAnimationFrame); n++; } });
  });
  // the walk builds ahead while parked (Game.stageVenue): wait as a player would, then wrap the crossing's walk() to
  // read the walking page's camera and its door point (local) for the origin offset
  await page.waitForFunction(() => window.__onfoot, null, { timeout: 900000 });
  await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 3000 || n < 120) { await new Promise(requestAnimationFrame); n++; } });
  // (--closeups) the drive scene from the chase camera with the door held open (a posed proof shot)
  if (closeups) {
    await page.evaluate(async () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; g.doorPose = 1; for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
    await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${tag}-${car}-${id}-drive-chase-door.jpg`) });
    await page.evaluate(async () => { const g = window.__game; g.doorPose = null; g.setCam('cockpit'); g.camBlend = 1; for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  }
  // 2. Get out
  const getout = await record('Get out', async () => {
    await page.evaluate(() => {
      const g = window.__game;
      document.querySelector('.venue-park .getout').click();
      const c = g.crossing, walk = c.walk, rec = window.rec;
      rec.offset = null;   // (each venue its own origin)
      c.walk = function (eye, door, dt) {
        window.__walkCam = eye;
        if (!rec.offset) { const d = (window.__onfoot.yourCar?.() ?? window.__onfoot.outside?.()).door; rec.offset = { x: d.x - door.x, z: d.z - door.z }; }
        return walk.call(this, eye, door, dt);
      };
    });
    await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot');
    await page.evaluate(async () => { for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  });
  if (await page.evaluate(() => window.__onfootError)) throw Error(await page.evaluate(() => window.__onfootError));
  // (--closeups) on foot, beside the car: a fixed camera ahead and out from the driver's door; a butterfly door is
  // held open by your being beside it, an ordinary door is posed open (it shuts behind you)
  if (closeups) {
    await page.evaluate(async (butterfly) => {
      const o = window.__onfoot, g = window.__game, yaw = g.car.root.rotation.y, cx = g.phys.x, cz = g.phys.z;
      const W = (x, y, z) => [cx + x * Math.cos(yaw) + z * Math.sin(yaw), y, cz - x * Math.sin(yaw) + z * Math.cos(yaw)];
      if (!butterfly) o.posedDoor(1);
      o.camera([...W(-4.2, butterfly ? 2.1 : 1.7, -3.4), ...W(-1.2, butterfly ? 1.25 : 0.95, -0.2)]);
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    }, car === 'rossini-scarlatta');
    await page.screenshot({ type: 'jpeg', quality: 82, path: resolve(out, `${tag}-${car}-${id}-walk-door-open.jpg`) });
    log.closeup ??= {}; log.closeup[id] = await page.evaluate(() => ({ door: window.__onfoot.carDoor(), avatar: window.__onfoot.avatarShown(), check: window.__game.doorCheck() }));
    await page.evaluate(async () => { const o = window.__onfoot; o.camera(null); o.posedDoor(null); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  }
  // 3. a few steps away from the car and back to its door
  const steps = await record('A few steps, then back to the door', async () => {
    await page.evaluate(async () => {
      const o = window.__onfoot, g = window.__game, p = o.pos();
      const yaw = g.car.root.rotation.y;
      // out from the driver's side (the car's left) first, then round the compass, 4.5 then 3.5 m: the first spot the
      // page can walk to that ends well clear of the door (past the butterfly hold, 2.4 m)
      let tried = 0, went = null;
      for (const r of [4.5, 3.5]) for (let k = 0; k < 8 && !went; k++) {
        const a = Math.PI + k * Math.PI / 4;           // k 0: the car's -x side
        const lx = Math.cos(a) * r, lz = 0.6 * Math.sin(a) * r;
        const tx = p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), tz = p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        tried++;
        if (!o.tap(tx, tz)) continue;
        const t0 = performance.now();
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
        while (o.pos().moving && performance.now() - t0 < 60000) await new Promise(requestAnimationFrame);
        const q = o.pos(), d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d > 3) went = { k, r, d: +d.toFixed(2) };
      }
      window.rec.away = { ...o.pos(), tried, went, door: o.carDoor?.() ?? null };
    });
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(() => { const o = window.__onfoot; return !o.pos().moving && o.actions().includes('Drive'); }, null, { timeout: 600000, polling: 'raf' });
    await page.evaluate(async () => { for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); });
  });
  const away = await page.evaluate(() => window.rec.away);
  // 4. Drive on
  const back = await record('Drive on', async () => {
    await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
    await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: 900000 });
    await page.evaluate(async () => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 1200 || n < 10) { await new Promise(requestAnimationFrame); n++; } });
  });
  const res = { park: analyse(park), getout: analyse(getout), steps: analyse(steps), back: analyse(back), away };
  // the park: did the car move (it must not: anaheim-park), and how far the body dipped
  const bodies = park.filter((f) => f.body && f.phase === 'parked'), b0 = bodies[0]?.body;
  res.park.carMoved = b0 ? +Math.max(...bodies.map((f) => Math.hypot(f.body[0] - b0[0], f.body[2] - b0[2]))).toFixed(4) : null;
  res.park.bodyDip = +Math.max(0, ...bodies.map((f) => Math.abs(f.body[4]))).toFixed(4);
  await sheet(resolve(out, `${tag}-${car}-${id}.jpg`));
  // the door's whole story across get-out + steps + drive-on, as amounts per tick (for the 0 -> open -> 0 checks)
  res.doorTrack = { getout: getout.map((f) => f.door?.amount ?? null), steps: steps.map((f) => f.door?.amount ?? null), back: back.map((f) => f.door?.amount ?? null) };
  log.venues[id] = res;
  const brief = (k) => { const r = res[k]; return `${k}: ${r.seconds}s ${r.ticks} ticks (drive ${r.drive}/walk ${r.walk}) camJump ${r.camJump} m, turn ${r.camTurn} deg, fov ${r.fovStep}, swap ${JSON.stringify(r.swap)}, script ${r.maxScript} ms, gap ${r.maxGap} ms (median ${r.medianGap}), covered ${r.covered}, door ${r.doorKind}:${r.doorFirst}->${r.doorMax}->${r.doorLast}`; };
  for (const k of ['park', 'getout', 'steps', 'back']) console.log(' ', brief(k));
  console.log('  park: car moved', res.park.carMoved, 'body pitch peak', res.park.bodyDip);
  return res;
}

try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 });
  await page.evaluate(() => {
    // no THREE handle on the hook: borrow the classes from the car's own objects
    const g = window.__game, root = g.car.root;
    g.three = { Vector3: root.position.constructor, Quaternion: root.quaternion.constructor };
    // how long the driving side's GPU release takes at the swap (Game.parkGpu), and the retire call around it
    window.parkTimes = [];
    if (typeof g.parkGpu === 'function') { const f = g.parkGpu; g.parkGpu = function (...a) { const t0 = performance.now(); const r = f.apply(this, a); window.parkTimes.push(+(performance.now() - t0).toFixed(1)); return r; }; }
  });
  log.driving = await page.evaluate(() => window.__game.carId);
  assert.equal(log.driving, car, 'the car under test');
  const results = {};
  if (only.includes('lot57')) results.lot57 = await visit('lot57', 880, 58, 1);
  if (only.includes('stoppage')) results.stoppage = await visit('stoppage', 745, 152, 1);
  // the door's clipping report (preview/car-doors.ts doorClearance) on the car as built: the mirror stays clear, no leaf
  // point (away from the hinge) inside the roof or the skin, and the hinge the car's kind asks for
  log.parkGpuMs = await page.evaluate(() => window.parkTimes);
  console.log('  parkGpu ms', JSON.stringify(log.parkGpuMs));
  log.doorCheck = await page.evaluate(() => { const g = window.__game; const c = g.doorCheck?.(); return c && { ...c, hinge: g.car.door.hinge.name }; });
  writeFileSync(resolve(out, `${tag}-${car}${only.length < 2 ? '-' + only[0] : ''}-log.json`), JSON.stringify(log, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v), 1));
  assert.deepEqual(errors, []);
  if (!measure) {
    const fails = [];
    const expect = (ok, msg) => { if (!ok) fails.push(msg); };
    for (const [id, r] of Object.entries(results)) {
      for (const k of ['park', 'getout', 'steps', 'back']) {
        expect(r[k].covered === 0, `${id} ${k}: ${r[k].covered} ticks under a loading screen, veil or fade`);
        expect(r[k].maxScript <= SCRIPT_MS, `${id} ${k}: a tick's frame callbacks took ${r[k].maxScript} ms (limit ${SCRIPT_MS})`);
      }
      for (const k of ['getout', 'back']) {
        expect(r[k].camJump <= CAM_STEP, `${id} ${k}: the camera jumped ${r[k].camJump} m in one frame (limit ${CAM_STEP}) ${JSON.stringify(r[k].camJumpAt)}`);
        expect(r[k].camTurn <= CAM_TURN, `${id} ${k}: the camera turned ${r[k].camTurn} degrees in one frame (limit ${CAM_TURN})`);
        expect(r[k].fovStep <= FOV_STEP, `${id} ${k}: the field of view changed ${r[k].fovStep} degrees in one frame (limit ${FOV_STEP})`);
        expect(r[k].drive >= 3 && r[k].walk >= 3, `${id} ${k}: both scenes must draw (${r[k].drive} drive, ${r[k].walk} walk)`);
      }
      expect(r.park.carMoved < 0.02, `${id} park: the car moved ${r.park.carMoved} m after the tap`);
      const butterfly = car === 'rossini-scarlatta';
      const kinds = [r.getout.doorKind, r.back.doorKind];
      expect(kinds.every((k) => k === (butterfly ? 'butterfly' : 'swing')), `${id}: door kinds ${kinds} for ${car}`);
      expect(butterfly ? r.getout.doorRise > 0.5 : r.getout.doorRise < 0.05, `${id}: the door's leaf rose ${r.getout.doorRise} m (butterfly: up, ordinary: flat)`);
      // 0 -> open -> 0: get-out opens (from shut), and the door is shut again once you have walked over 3 m away;
      // the drive-on opens it again and it is shut once you're back in the seat
      const t = r.doorTrack, num = (a) => a.filter((v) => v !== null);
      const go = num(t.getout), st = num(t.steps), bk = num(t.back);
      expect(go[0] < 0.02 && Math.max(...go) > 0.95, `${id} get-out: door ${go[0]} -> ${Math.max(...go)}`);
      expect(r.away?.went, `${id}: could not walk more than 3 m from the door (${r.away?.tried} spots tried)`);
      expect(r.away?.door && r.away.door.amount < 0.02, `${id}: the door once walked away (${JSON.stringify(r.away?.went)}): ${JSON.stringify(r.away?.door)}`);
      expect(Math.max(...bk) > 0.95 && bk.at(-1) < 0.02, `${id} drive-on: door peak ${Math.max(...bk)}, end ${bk.at(-1)}`);
      expect(st.length > 0, `${id}: the door was read while walking`);
    }
    const dc = log.doorCheck;
    expect(dc && dc.inside === 0, `door clipping: ${JSON.stringify(dc)} (leaf points inside the roof or the skin)`);
    expect(dc && dc.mirrorMin >= 0.03, `door mirror clearance ${dc?.mirrorMin} m (at least 0.03)`);
    expect(dc && dc.hinge === (car === 'rossini-scarlatta' ? 'left-butterfly' : 'left-door'), `hinge ${dc?.hinge}`);
    if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exitCode = 1; }
    else console.log('PASS getout-doors', car, Object.keys(results).join(','));
  }
} finally { await browser.close(); }
