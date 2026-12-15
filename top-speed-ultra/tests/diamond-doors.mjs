// Requires the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.
import { existsSync } from 'node:fs';
// The only placements are to set up a shot or a new test. The 10 frames in each strip follow
// consecutive stick inputs with the venue's normal frame loop, camera and rendering.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';

const html = pathToFileURL(resolve(process.env.ONFOOT_HTML || 'dist/onfoot/index.html'));
if (!existsSync(html)) throw new Error('Requires the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.');
const quality = process.env.QUALITY || 'hd';
html.search = new URLSearchParams({ quality, day: 'Tue', hour: '12', hint: '0' }).toString();
const out = 'tests/out/r4/diamond-doors';
mkdirSync(out, { recursive: true });
const browser = await venueBrowser();
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(900000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const doors = [
  { id: 'front', x: -35, z: -44, yaw: 180 },
  { id: 'side-west', x: -44, z: 8, yaw: 0 },
  { id: 'side-east', x: -37.5, z: 8, yaw: 0 },
  { id: 'back', x: -20, z: -15.7, yaw: 90 },
];

async function crossing(door, reverse) {
  const label = door.id + (reverse ? '-in' : '-out');
  const { data, steps } = await page.evaluate(async ({ x, z, yaw, reverse }) => {
    const o = window.__onfoot, view = document.querySelector('#view');
    const strip = document.createElement('canvas');
    strip.width = 1500; strip.height = 325;
    const ctx = strip.getContext('2d', { willReadFrequently: true });
    const angle = yaw + (reverse ? 180 : 0), rad = angle * Math.PI / 180;
    const dx = Math.sin(rad), dz = Math.cos(rad);
    o.go(-5100 + x - 1.96 * dx, -8350 + z - 1.96 * dz);
    o.look(angle, -4);
    const steps = [];
    for (let i = 0; i < 10; i++) {
      o.walk(0, 0.8, 0.30);
      // Let the venue draw exactly once and capture the WebGL buffer before the browser clears it.
      o.freeze(false);
      await new Promise(requestAnimationFrame);
      o.freeze(true);
      if (window.__onfoot !== o || document.querySelector('#view') !== view || document.querySelector('#loading')) throw Error('Venue reloaded');
      const style = getComputedStyle(view);
      if (style.opacity !== '1' || style.visibility !== 'visible' || style.display === 'none') throw Error('Canvas hidden');
      ctx.drawImage(view, 150 * i, 0, 150, 325);
      const pixels = ctx.getImageData(150 * i, 0, 150, 325).data;
      let sum = 0, squares = 0, n = 0;
      for (let j = 0; j < pixels.length; j += 28) {
        const y = (pixels[j] + 2 * pixels[j + 1] + pixels[j + 2]) / 4;
        sum += y; squares += y * y; n++;
      }
      const p = o.pos(), c = o.camera();
      steps.push({ frame: o.frames, y: c.y, x: c.p.x, z: c.p.z, distance: (p.lx - x) * dx + (p.lz - z) * dz,
        gap: Math.hypot(p.x - c.p.x, p.z - c.p.z), luma: sum / n, contrast: Math.sqrt(squares / n - (sum / n) ** 2) });
    }
    return { steps, data: strip.toDataURL('image/jpeg', 0.8).split(',')[1] };
  }, { ...door, reverse });
  writeFileSync(resolve(out, quality + '-' + label + '.jpg'), Buffer.from(data, 'base64'));
  let peak = 0;
  for (const [i, s] of steps.entries()) {
    const detail = label + ' frame ' + i + ' ' + JSON.stringify(s);
    assert.ok(s.luma > 5 && s.contrast > 4, 'Blank frame ' + detail);
    assert.ok(s.gap < 0.025, 'Eye detached ' + detail);
    if (!i) continue;
    const prev = steps[i - 1], d = Math.hypot(s.x - prev.x, s.z - prev.z);
    peak = Math.max(peak, d);
    assert.equal(s.frame, prev.frame + 1, detail);
    assert.ok(d < 0.53 && Math.abs(s.y - prev.y) < 0.05 && s.distance - prev.distance > 0.25, 'Camera discontinuity ' + detail);
  }
  assert.ok(steps[0].distance < -1.25 && steps.at(-1).distance > 1.25, label + ' never crossed');
  console.log('PASS', label, '10 frames, largest step', peak.toFixed(3), 'm, minimum luma', Math.min(...steps.map(s => s.luma)).toFixed(1));
}

async function tapCar() {
  await page.tap('#car');
  return page.evaluate(async () => {
    const o = window.__onfoot;
    o.freeze(false);
    await new Promise(requestAnimationFrame);
    o.freeze(true);
    return o.pos();
  });
}
async function walkBack() {
  await page.evaluate(() => {
    const o = window.__onfoot;
    o.go(-5123, -8365.7); o.look(90, -5);
  });
  const first = await tapCar();
  assert.ok(first.moving && first.lx < -22, 'The first tap skipped the walk');
  const trip = await page.evaluate(() => {
    const o = window.__onfoot, { path, end } = o.sim(90, true, 'view');
    const door = o.yourCar().door;
    let exit = false, pavers = false, gate = false, maxStep = 0;
    for (let i = 0; i < path.length; i += 2) {
      const x = path[i] + 5100, z = path[i + 1] + 8350;
      if (i) maxStep = Math.max(maxStep, Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]));
      if (Math.abs(x + 20) < 0.1 && Math.abs(z + 15.7) < 1) exit = true;
      if (exit && x > -20 && x < -15 && Math.abs(z - 4) < 0.6) pavers = true;
      if (pavers && x > -8 && x < -2 && Math.abs(z - 10) < 0.1) gate = true;
    }
    return { maxStep, exit, pavers, gate, end, distance: Math.hypot(end.x - door.x, end.z - door.z), actions: o.actions() };
  });
  assert.ok(trip.exit && trip.pavers && trip.gate && trip.maxStep < 0.12 && trip.distance < 0.5 &&
    !trip.end.moving && !trip.end.gaveUp && trip.actions.includes('Drive'), JSON.stringify(trip));
  const back = await page.evaluate(() => {
    const o = window.__onfoot;
    return [[-5117.5, -8365.7], [-5123, -8365.7]].every(([x, z]) => {
      if (!o.tap(x, z)) return false;
      const { end } = o.sim(90, true, 'view');
      return !end.moving && !end.gaveUp && Math.hypot(end.x - x, end.z - z) < 0.5;
    });
  });
  assert.ok(back, 'Cannot walk back from the car to the hall');
  assert.ok((await tapCar()).moving, 'Second walk did not start');
  const skipped = await tapCar();
  assert.ok(!skipped.moving && Math.hypot(skipped.x - trip.end.x, skipped.z - trip.end.z) < 0.5, JSON.stringify(skipped));
  console.log('PASS Car via the yard and lot gate, return, tap again to skip, max step', trip.maxStep.toFixed(3), 'm');
}

try {
  await page.goto(html.href);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError);
  assert.equal(await page.evaluate(() => window.__onfootError), undefined);
  await page.waitForSelector('#loading', { state: 'detached' });
  await page.evaluate(() => window.__onfoot.freeze(true));
  for (const door of doors) for (const reverse of [false, true]) await crossing(door, reverse);
  await walkBack();
  const front = await page.evaluate(() => {
    const o = window.__onfoot;
    o.go(-5135, -8392);
    const path = o.tap(-5135, -8403.8);
    if (!path || path.length > 12.5) return false;
    const { end } = o.sim(12, true);
    return !end.gaveUp && !end.moving && end.z < -8403.5 && end.y > 0.1;
  });
  assert.ok(front, 'Cannot reach Orangewood via the front gate');
  console.log('PASS Front door to Orangewood');
  const seats = await page.evaluate(() => {
    const o = window.__onfoot, tables = new Map();
    for (const s of o.seats()) {
      if (!/^(hall table|patio) /.test(s.at) || tables.has(s.at)) continue;
      o.go(s.approach.x, s.approach.z);
      const route = o.tapSeat(s.id);
      const arrived = o.sim(10, true).end;
      const stood = o.press('Stand').did;
      tables.set(s.at, !!route && arrived.sitting === s.id && stood === 'stand');
    }
    return [...tables];
  });
  assert.ok(seats.length >= 8 && seats.every(([, ok]) => ok), JSON.stringify(seats));
  console.log('PASS Sit and stand at', seats.length, 'new tables');
  const closed = await page.evaluate(doors => {
    const o = window.__onfoot;
    o.setClock('Tue', 4);
    return !o.sight(-5135, -8396, -5135, -8400) && doors.every(({ x, z, yaw }) => {
      const dx = Math.sin(yaw * Math.PI / 180), dz = Math.cos(yaw * Math.PI / 180);
      return !o.sight(x - 5100 - dx, z - 8350 - dz, x - 5100 + dx, z - 8350 + dz);
    });
  }, doors);
  assert.ok(closed, 'Unlocked door after hours');
  assert.deepEqual(errors, []);
  console.log('PASS All entrances close after hours');
} finally {
  await browser.close();
}
