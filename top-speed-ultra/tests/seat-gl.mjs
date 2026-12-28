// From the driver's seat, on all four graphics presets, by day and at night: the browser reports no GL error at all, and
// the cabin and the arms are there. Also after a change of preset in mid-drive (each to the next, round once) and after
// getting out and back in, at a phone's two pixels a point. (2026-12-28: a shadow sampler with nothing bound made WebGL2 refuse every draw of the arms on
// Retro Low and of the whole cabin on Retro Medium; only the console said so.)
//   node tests/seat-gl.mjs [dist/top-speed-ultra.html] [--shots=<dir>]
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html');
const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) ?? '').slice(8);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const PRESETS = [['Retro Low', { quality: 'low', style: 'retro' }], ['Retro Medium', { quality: 'medium', style: 'retro' }], ['High', { quality: 'high', style: 'standard' }], ['Ultra', { quality: 'ultra', style: 'standard' }]];
let pass = 0, fail = 0;
const check = (name, ok, note = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${note ? ': ' + note : ''}`); ok ? pass++ : fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear', owner: true }));   // (owner: the venue's one free guest visit is spent by the first of the two times out)
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(900000);
  let errs = [];
  page.on('pageerror', (e) => errs.push('page: ' + String(e).slice(0, 200)));
  page.on('console', (m) => { const t = m.text(); if (/GL_INVALID|GL ERROR|INVALID_(OPERATION|ENUM|VALUE|FRAMEBUFFER)|THREE.WebGLProgram|shader error|context lost/i.test(t)) errs.push(t.slice(0, 200)); });
  await page.goto(pathToFileURL(GAME).href + '?device=phone');
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  // a preset, a time of day, the seat; then frames, and what is drawn of the cabin and of the arms
  const look = async (name, patch, time) => {
    errs = [];
    await page.evaluate(async ([patch, time]) => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, ...patch, time, weather: 'clear', adaptive: false });
      await g.warmIdle?.();
      g.setCam('cockpit', true); g.camBlend = 1;
    }, [patch, time]);
    await page.waitForFunction(() => !window.__game.warming && !document.querySelector('.loadbar'));
    const f0 = await page.evaluate(() => window.__game.frames);
    await page.waitForFunction((f) => window.__game.frames >= f + 8, f0);
    const seen = await page.evaluate(() => {
      const g = window.__game, vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      let arms = 0, cabin = 0;
      g.car.arms?.group.traverse((m) => { if (m.isMesh && vis(m)) arms++; });
      g.car.interior?.group.traverse((m) => { if (m.isMesh && vis(m)) cabin++; });
      return { arms, cabin, q: g.settings.quality + '/' + g.settings.style, cam: g.cam, shade: g.cabinShade.on };
    });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) });
    return { seen, errs: [...new Set(errs)] };
  };
  for (const time of ['day', 'night']) for (const [label, patch] of PRESETS) {
    const r = await look(`${label} ${time}`, patch, time);
    check(`${label}, ${time}, from the seat: no GL error, cabin and arms drawn`, r.errs.length === 0 && r.seen.arms > 0 && r.seen.cabin > 0, JSON.stringify(r.seen) + (r.errs.length ? ' ' + r.errs.join(' | ') : ''));
  }
  // (the loop above already changed preset seven times in one drive; here each is come to from the one two on, by day)
  for (const i of [2, 0, 3, 1]) {
    const [label, patch] = PRESETS[i];
    const r = await look(`${label} after a change`, patch, 'day');
    check(`${label} after a change of preset in mid-drive: no GL error, cabin and arms drawn`, r.errs.length === 0 && r.seen.arms > 0 && r.seen.cabin > 0, JSON.stringify(r.seen) + (r.errs.length ? ' ' + r.errs.join(' | ') : ''));
  }
  // out of the car and back in, on Retro Low and on Ultra
  for (const i of [0, 3]) {
    const [label, patch] = PRESETS[i];
    await look(`${label} before out`, patch, 'day'); errs = [];
    // (parked at the Stoppage, as tests/venue-step-memory.mjs parks there; out, a few of the walk's frames, back in)
    const moved = await page.evaluate(async () => {
      const g = window.__game;
      g.placeCar(g.city.graph.links.find((l) => l.label === 'Claudina Court').path(), 7, 0, 0);
      g.stream(300); g.fastForward(1.8); g.stream(300);
      // (a phone's canvas is finer than the scene on Ultra and goes coarse for the walk; a canvas given a new size is
      // emptied, so that may only happen once the walk covers it: the drive's page is hidden then. 2026-12-28: it happened
      // in the callback that drew the drive's last picture, and the player saw the page's bare ground)
      const el = g.renderer.domElement, app = g.host.parentElement, seen = []; let w = el.width;
      const watch = setInterval(() => { if (el.width !== w) { seen.push([w, el.width, app.style.display === 'none' || !!g.walkShown]); w = el.width; } }, 4);
      const rz = g.resize.bind(g); g.resize = (...a) => { const before = el.width, r = rz(...a); if (el.width !== before) { seen.push([before, el.width, app.style.display === 'none' || !!g.walkShown]); w = el.width; } return r; };
      const parked = !!g.arriveVenue();
      // (the phone's painted mirror: in a venue's car park Ultra paints the car park, no freeway; the others paint as before)
      await new Promise((r) => setTimeout(r, 2500)); const mirror = { venue: !!g.venueState, seen: !!g.midMirrorSeen, lot: g.car.cabinMirror.was[6] };
      const t0 = performance.now(); while (!window.__onfoot && !window.__onfootError && performance.now() - t0 < 600000) await new Promise((r) => setTimeout(r, 250));
      const out = parked && await g.getOut();
      const f = window.__onfoot?.frames ?? 0, t1 = performance.now(); while ((window.__onfoot?.frames ?? 0) < f + 6 && performance.now() - t1 < 120000) await new Promise((r) => setTimeout(r, 250));
      const back = out && await g.drive();
      // the drive's first frames once drive() has answered: how old the rebuilt picture's memory is in each (Ultra). Young
      // and counting up: it was started afresh on the way back (while the walk's last picture is held, StepHold.ts), and
      // nothing from before the walk is in it. (drive() answers some frames after the first: 12 was read here, not 0)
      const ages = []; const f1 = g.frames, t2 = performance.now();
      while (g.temporal && ages.length < 14 && performance.now() - t2 < 120000) { const n = g.frames; if (n > f1 + ages.length) ages.push(g.temporal.age); await new Promise((r) => setTimeout(r, 30)); }
      clearInterval(watch); g.resize = rz;
      return { parked, out, back, mirror, walked: (window.__onfoot?.frames ?? 0) - f, ages: ages.join(' '), sizes: JSON.stringify(seen), bare: seen.some(([a, b, covered]) => b < a && !covered) };
    });
    const r = await look(`${label} back in`, patch, 'day');
    check(`${label} after getting out and back in: no GL error, cabin and arms drawn`, moved.out && moved.back && !moved.bare && (!moved.ages || (Number(moved.ages.split(' ')[0]) <= 30 && Number(moved.ages.split(' ').pop()) > Number(moved.ages.split(' ')[0]))) && r.errs.length === 0 && errs.length === 0 && r.seen.arms > 0 && r.seen.cabin > 0, JSON.stringify({ ...moved, ...r.seen }) + (r.errs.length ? ' ' + r.errs.join(' | ') : ''));
    check(`${label}, parked in a venue's car park: the mirror ${i === 3 ? 'shows the car park' : 'is painted as before'}`, moved.mirror.venue && (!moved.mirror.seen || moved.mirror.lot === (i === 3 ? 40 : 0)) && (i !== 3 || moved.mirror.seen), JSON.stringify(moved.mirror));
  }
} finally { await browser.close(); }
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
