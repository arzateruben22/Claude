// node tests/getout-stills.mjs [dist/top-speed-ultra.html] [--car=rossini-gt] [--venue=lot57] [--tag=stills] [--out=dir]
//      [--at=0,.1,.2,...] [--time=day] [--kit] [--vespera] [--chase] [--third] [--scale=0.5] [--quality=low|ultra]
// Stills of Get out and Drive on with the step's clock held (2026-12-22): the crossing is stepped a frame at a time and
// stopped at each asked progress, so every picture is the canvas at full size, at a known place on the path, with the
// eye in the car's frame, the door, the mean brightness and the near-black share beside it. At the swap both scenes are
// held at the same pose (the last drive frame and the first walking frame; the last walking frame and the first drive
// frame on the way back), so the two can be compared region by region (sky, ground, the car): the "swap" entries in
// the log give each scene's mean colour over the top third, the middle and the bottom third of the frame, and what the
// two scenes' skies are set to (sun, exposure, fog).
// Writes <out>/<tag>-<car>-<venue>-out.jpg and -back.jpg (sheets), -swap.jpg (the four swap frames side by side) and
// -stills.json. Nothing is asserted: tests/getout-doors.mjs is the test; this is the eye.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d;
const flag = (k) => process.argv.includes('--' + k);
const car = arg('car', 'rossini-gt'), venue = arg('venue', 'lot57'), tag = arg('tag', 'stills'), out = arg('out', 'tests/out/getout-stills');
// (the Retro look on Low, as phones play it; High and Ultra in the realistic look)
const quality = arg('quality', 'low'), style = quality === 'low' ? 'retro' : 'standard';
const time = arg('time', 'day'), kit = flag('kit'), vespera = flag('vespera'), halo = flag('halo'), chase = flag('chase'), third = flag('third'), full = flag('full');
const at = arg('at', '0,0.05,0.09,0.12,0.16,0.2,0.25,0.3,0.36,0.42,0.48,0.6,0.66,0.72,0.8,0.9,1').split(',').map(Number);
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
const SPOT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[venue];
mkdirSync(out, { recursive: true });
const name = `${tag}-${car}-${venue}`;

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ledger = halo ? JSON.stringify({ ...(await import('../src/ultra/rules.ts')).fresh(Date.now() - 60000), owned: ['oc_halo'], equipped: { body: 'oc_halo' } }) : '';
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1500000);
page.on('pageerror', (e) => console.log('  page error:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
await page.addInitScript(({ car, kit, vespera, time, quality, style, ledger }) => {
  if (ledger) { localStorage.setItem('oc.ultra.sandbox.v1', ledger); localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car })); }
  if (kit || vespera) localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({
    // (a whole test ledger: ultra/wallet.ts refuses a partial one, and then nothing is equipped)
    version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [],
    epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [],
    owned: [kit ? 'butterfly_doors' : 'oc_vespera'], equipped: kit ? { doors: 'butterfly_doors' } : { body: 'oc_vespera' } }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality, style, adaptive: false, qualityChosen: true, owner: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time, weather: 'clear' }));
  // (the Vespera body needs its donor car earned: ultra/atelier.ts fitted)
  if (vespera) localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', car], car }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  // the step's clock: held at 0 unless a frame is asked for (window.hold.steps), then HOLD_DT a frame
  const H = window.hold = { steps: 0, dt: 1 / 60, now: 0, last: -1, grab: null, shots: [], on: false };
  const raf = requestAnimationFrame.bind(window);
  const wait = []; H.go = () => { H.shot = false; for (const f of wait.splice(0)) raf(f); };
  window.requestAnimationFrame = (cb) => raf(function run(t) {
    if (H.film && H.shot && t !== H.last) { wait.push(run); return; }
    if (t !== H.last) { const real = H.last < 0 ? 0 : t - H.last; if (H.vt === undefined) H.vt = t; H.last = t;
      if (H.film) { H.now = 1 / 30; H.vt += 1000 / 30; } else { H.now = H.steps > 0 ? (H.steps--, H.dt) : 0; H.vt += real; } }
    t = H.vt;
    const g0 = window.__game?.frames, w0 = window.__onfoot?.frames;
    cb(t);
    const g = window.__game, o = window.__onfoot;
    if (!(H.grab || H.film) || !g || (g.frames === g0 && o?.frames === w0)) return;
    const foot = document.getElementById('view');
    const live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]');
    const cv = live ? foot : g.renderer.domElement;
    if (H.film && (live ? o?.frames === w0 : g.frames === g0)) return;
    const want = H.film ? { label: H.film + ' ' + String(H.n = (H.n ?? 0) + 1).padStart(3, '0') } : H.grab; if (want.side && want.side !== (live ? 'walk' : 'drive')) return;
    H.grab = null; if (H.film) H.shot = want.label;
    const W = 390, HH = 844;
    const c = document.createElement('canvas'); c.width = W; c.height = HH;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, W, HH);
    // the test's own measure (130 x 281): mean of the three channels, share under 28
    const s = document.createElement('canvas'); s.width = 130; s.height = 281;
    const sx = s.getContext('2d', { willReadFrequently: true }); sx.drawImage(cv, 0, 0, 130, 281);
    const b = sx.getImageData(0, 0, 130, 281).data; let y = 0, dark = 0, hot = 0, black = 0, mids = 0; const L = [];
    const band = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let j = 0; j < b.length; j += 4) {
      const v = (b[j] + b[j + 1] + b[j + 2]) / 3; y += v; if (v < 28) dark++; L.push(v); if (Math.min(b[j], b[j + 1], b[j + 2]) >= 247) hot++; if (v < 6) black++;
      const row = Math.floor(j / 4 / 130), k = row < 94 ? 0 : row < 188 ? 1 : 2;
      band[k][0] += b[j]; band[k][1] += b[j + 1]; band[k][2] += b[j + 2]; band[k][3]++;
    }
    const cam = live ? window.__walkCam : g.camera, root = g.car.root, T = g.three;
    let pose = null;
    if (cam && T && (!live || H.offset)) {
      const p = new T.Vector3().copy(cam.position);
      if (live) { p.x += H.offset.x - g.phys.x; p.z += H.offset.z - g.phys.z; } else p.sub(root.position);
      p.applyQuaternion(root.quaternion.clone().invert());
      const f = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).applyQuaternion(root.quaternion.clone().invert());
      pose = { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), yaw: +(Math.atan2(-f.x, -f.z) * 180 / Math.PI).toFixed(1), pitch: +(Math.asin(Math.max(-1, Math.min(1, f.y))) * 180 / Math.PI).toFixed(1), fov: +cam.fov.toFixed(1), near: +cam.near.toFixed(3) };
    }
    L.sort((p, q) => p - q); H.shots.push({ label: want.label, hot: +(hot / L.length).toFixed(4), black: +(black / L.length).toFixed(3), p5: Math.round(L[L.length * .05 | 0]), p50: Math.round(L[L.length >> 1]), side: live ? 'walk' : 'drive', progress: g.crossing?.progress ?? null, door: (live ? o?.carDoor?.() : g.carDoor?.())?.amount ?? null,
      luma: +(y / (b.length / 4)).toFixed(1), dark: +(dark / (b.length / 4)).toFixed(3), bands: band.map((q) => q.slice(0, 3).map((v) => Math.round(v / q[3]))), pose, url: c.toDataURL('image/jpeg', 0.9) });
  });
}, { car, kit, vespera, time, quality, style, ledger });

const frames = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
/** one picture of whichever scene is on screen (or the asked side), with its numbers */
async function grab(label, side = null) {
  await page.evaluate(({ label, side }) => { window.hold.grab = { label, side }; }, { label, side });
  await page.waitForFunction(() => !window.hold.grab, null, { timeout: 600000, polling: 'raf' });
}
/** step the held clock a frame at a time until the crossing is there: ['pge', v] progress >= v, ['ple', v] progress <= v,
 *  ['door', v] the door at least v open (or the eye already moving) */
async function until(cond, dt = 1 / 60, max = 6000) {
  return page.evaluate(async ({ cond, dt, max }) => {
    const H = window.hold, raf = () => new Promise(requestAnimationFrame);
    const ok = () => { const c = H.cross, [k, v] = cond; return k === 'pge' ? c.progress >= v - 1e-6 : k === 'ple' ? c.progress <= v + 1e-6 : c.door >= v - 1e-6 || c.progress > 0; };
    for (let i = 0; i < max; i++) {
      if (ok()) return true;
      H.dt = dt; H.steps = 1;
      while (H.steps > 0) await raf();
      await raf();
    }
    return false;
  }, { cond, dt, max });
}
/** a picture every 0.1 s of the step's clock until `end` holds */
async function film(way, end, max = 60) {
  for (let i = 0; i < max; i++) {
    const done = await page.evaluate(async ({ end }) => { const H = window.hold, raf = () => new Promise(requestAnimationFrame), ok = () => { const c = H.cross; return end === 'step' ? c.progress >= 0.54 - 1e-6 : end === 'on' ? c.progress >= 1 - 1e-6 : end === 'backstep' ? c.progress <= 0.54 + 1e-6 : c.progress <= 1e-6; };
      for (let k = 0; k < 2; k++) { if (ok()) return true; H.dt = 0.05; H.steps = 1; while (H.steps > 0) await raf(); H.sec = (H.sec ?? 0) + 0.05; } return ok(); }, { end });
    if (done) return; const t = await page.evaluate(() => window.hold.sec.toFixed(2)); await grab(`${way} t${t}`);
  }
}
const state = () => page.evaluate(() => { const g = window.__game, c = g.crossing; return c ? { p: c.progress, door: +c.door.toFixed(3), presented: c.presented, returning: c.returning, elapsed: c.elapsed } : null; });
const skyOf = () => page.evaluate(() => {
  const g = window.__game, o = window.__onfoot;
  const env = (e, r, s) => e ? { alt: +(e.cur.alt * 180 / Math.PI).toFixed(1), az: +(e.cur.az * 180 / Math.PI).toFixed(1), sun: +e.sun.intensity.toFixed(2), sunColor: e.sun.color.getHexString(), hemi: +e.hemi.intensity.toFixed(2), hemiColor: e.hemi.color.getHexString(), hemiGround: e.hemi.groundColor.getHexString(),
    exposure: +r.toneMappingExposure.toFixed(3), fog: [Math.round(s.fog.near), Math.round(s.fog.far), s.fog.color.getHexString()], gain: +e.sky.material.uniforms.skyGain.value.toFixed(3), sat: +e.sky.material.uniforms.skySat.value.toFixed(3), cloud: +e.clouds.material.opacity.toFixed(2) } : null;
  return { drive: env(g.env, g.renderer, g.scene), walk: o?.sky ? o.sky() : null };
});

try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 });
  await page.evaluate(async ({ link, s, lane }) => {
    const g = window.__game, root = g.car.root;
    g.three = { Vector3: root.position.constructor, Quaternion: root.quaternion.constructor };
    await g.warmIdle();
    g.setCam('cockpit'); g.camBlend = 1;
    g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(), s, lane, 3);
    g.stream(300);
    g.fastForward(.55, { steer: .22 });
    g.input.clear(); g.stream(300);
    for (let i = 0; i < 60 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: .5 });
    g.input.clear();
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
  }, { link: SPOT[0], s: SPOT[1], lane: SPOT[2] });
  await page.waitForSelector('.venue-prompt:not(.street-prompt)');
  await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
  await page.waitForSelector('.venue-park .getout');
  await page.waitForFunction(() => window.__onfoot, null, { timeout: 900000, polling: 2000 });
  await frames(60);
  if (third) await page.evaluate(() => window.__onfoot.view('third'));
  if (chase) { await page.evaluate(() => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; }); await frames(6); }
  console.log('is', JSON.stringify(await page.evaluate(() => { const g = window.__game; return { car: g.carId, name: g.carName, driving: g.driving, q: g.settings.quality, style: g.settings.style, time: g.settings.time, venue: g.venueState?.id ?? g.venue?.()?.id, scale: g.renderer.getPixelRatio() }; })), new Date().toISOString());
  const log = { car, venue, tag, time, quality, html, at: new Date().toISOString(), out: [], back: [], swap: {} };
  // ---- Get out: the clock held from the first frame
  await page.evaluate(() => {
    const g = window.__game, H = window.hold;
    document.querySelector('.venue-park .getout').click();
    const c = g.crossing;
    c.clock = () => H.now;
    H.cross = c; H.offset = null; H.holdSwap = true;
    const walk = c.walk, drove = c.drove, again = c.resumeAtDoor, drawn = c.drawn;
    c.walk = function (eye, door, dt) {
      window.__walkCam = eye;
      if (!H.offset) { const d = (window.__onfoot.yourCar?.() ?? window.__onfoot.outside?.()).door; H.offset = { x: d.x - door.x, z: d.z - door.z }; }
      return walk.call(this, eye, door, dt);
    };
    // the swap held until asked: the drive stays on screen at the step (Get out), the walk at the step (Drive on)
    c.drove = function (now) { if (!H.holdSwap) drove.call(this, now); };
    c.resumeAtDoor = function () { return !H.holdSwap && again.call(this); };
    c.drawn = function () { if (H.holdSwap && this.returning && this.presented) return; return drawn.call(this); };
  });
  const hide = () => page.addStyleTag({ content: '#onfoot-host > *:not(canvas):not(:has(canvas)), #hud, .hud { visibility: hidden !important; }' });
  const shoot = async (done) => { for (;;) {
    const l = await page.evaluate(() => window.hold.shot || null);
    if (l) { const p = await page.evaluate(() => window.hold.shots.at(-1).progress); if (p != null && p > 0.38 && p < 0.8) await page.screenshot({ path: resolve(out, `${name}-S-${l.replace(' ', '_')}.png`), scale: 'css' }); await page.evaluate(() => window.hold.go()); }
    else { if (await page.evaluate(done)) return; await page.waitForTimeout(15); }
  } };
  await page.evaluate(() => { const H = window.hold; H.holdSwap = false; H.film = 'out'; }); const clean = await hide();
  await shoot(() => !!window.__onfootError || window.__game.venue()?.phase === 'foot');
  await page.evaluate(() => { const H = window.hold; H.film = null; H.go(); }); await clean.evaluate((e) => e.remove()); await page.evaluate(() => { const H = window.hold; H.steps = 0; H.n = 0; });
  await page.evaluate(() => { const H = window.hold; H.dt = 1 / 60; H.steps = 1e9; });
  await frames(12);
  await page.waitForFunction(() => window.__onfoot.actions().includes('Drive'), null, { timeout: 600000, polling: 'raf' });
  // standing beside the car, 2 to 4 m from its sill, eye 1.65 m: side on, from the front corner, from the rear corner
  if (flag('stand')) {
    const veil = await hide();
    if (!flag('bays')) for (const d of [2, 3, 4]) for (const [k, along] of [['side', 0], ['front', 1.6], ['rear', -1.6]]) {
      const got = await page.evaluate(async ([d, along]) => {
        const o = window.__onfoot, c = o.yourCar(), s = [c.door.x - c.stall.x, c.door.z - c.stall.z], l = Math.hypot(...s), n = [s[0] / l, s[1] / l], f = [-n[1], n[0]];
        const at = (a, b, y) => [c.stall.x + n[0] * a + f[0] * b, y, c.stall.z + n[1] * a + f[1] * b];
        o.camera([...at(0.95 + d, along, 1.65), ...at(0.95, 0, 0.25)]);
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        return { l, pools: document.visibilityState };
      }, [d, along]);
      await page.screenshot({ path: resolve(out, `${name}-stand-${d}m-${k}.png`), scale: 'css', timeout: 300000 }); console.log('stand', d, k, JSON.stringify(got));
    }
    if (flag('bays')) {
      // the accessible bays (whole, across, and the symbol from close by) and the painted arrows
      const views = await page.evaluate(() => {
        const o = window.__onfoot, probe = (x, z) => { o.camera([x, 1.65, z, x + 1, 1, z]); const c = o.debug().cam; return [c.x, c.z]; }, out = o.outside(), c0 = out.adaStalls[0], R = [c0.x, c0.z];
        const O = probe(...R), X = probe(R[0] + 200, R[1]), Z = probe(R[0], R[1] + 200), bx = [(X[0] - O[0]) / 200, (X[1] - O[1]) / 200], bz = [(Z[0] - O[0]) / 200, (Z[1] - O[1]) / 200], det = bx[0] * bz[1] - bx[1] * bz[0];
        const G = (x, z) => { const a = x - O[0], b = z - O[1]; return [R[0] + (a * bz[1] - b * bz[0]) / det, R[1] + (bx[0] * b - bx[1] * a) / det]; };
        const ex = [bz[1] / det, -bx[1] / det], ez = [-bz[0] / det, bx[0] / det];   // the lot's own x and z, in game metres
        const at = (p, a, b, y) => [p[0] + ex[0] * a + ez[0] * b, y, p[1] + ex[1] * a + ez[1] * b], list = [];
        out.adaStalls.forEach((s, i) => { const p = [s.x, s.z]; for (const [k, sg] of [['n', 1], ['s', -1]]) {
          list.push([`bay${i}${k}`, [...at(p, 1.2, sg * 5.6, 1.65), ...at(p, 0, 0, 0)]]); list.push([`sym${i}${k}`, [...at(p, 0.9, sg * 2.9, 1.65), ...at(p, 0.2, sg * 0.6, 0)]]); } });
        (out.exitArrows ?? []).forEach((q, i) => { list.push([`exit${i}`, [...at(q, -3.6, 0.8, 1.65), ...at(q, 0.3, 0, 0)]]); list.push([`exitfar${i}`, [...at(q, -11, 1.5, 1.65), ...at(q, 1, 0, 0)]]); });
        let root = o.yourCarGroup(); while (root.parent) root = root.parent;
        const seen = []; root.traverse((m) => { if (!m.isMesh || m.name !== 'venue-markings') return; const p = m.geometry.attributes.position, k = m.geometry.attributes.color, v = new (m.position.constructor)(); if (!k) return;
          for (let i = 0; i < p.count; i++) { if (Math.abs(k.getX(i) - .888) > .012 || Math.abs(k.getY(i) - .871) > .012 || Math.abs(k.getZ(i) - .807) > .012) continue; v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const g = G(v.x, v.z); if (!seen.some((q) => Math.hypot(q[0] - g[0], q[1] - g[1]) < 4)) seen.push(g); } });
        seen.slice(0, 4).forEach((q, i) => list.push([`arrow${i}`, [...at(q, -3, -2.4, 1.65), ...at(q, 0, 0, 0)]]));
        return list;
      });
      console.log('bays', views.map((v) => v[0]).join(' '));
      for (const [k, c] of views.filter((v) => !arg('only', '') || arg('only', '').split(',').includes(v[0]))) {
        await page.evaluate(async (c) => { window.__onfoot.camera(c); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); }, c);
        await page.screenshot({ path: resolve(out, `${name}-line-${k}.png`), scale: 'css', timeout: 300000 });
      }
      console.log('bays done'); await browser.close(); process.exit(0);
    }
    if (flag('lines')) {
      // the painted lines: plain, and again with all paint bright green (what shows of it, and where)
      const views = await page.evaluate(() => {
        const o = window.__onfoot, probe = (x, z) => { o.camera([x, 1.65, z, x + 1, 1, z]); const c = o.debug().cam; return [c.x, c.z]; };
        const c = o.yourCar(), O = probe(0, 0), X = probe(200, 0), Z = probe(0, 200), bx = [(X[0] - O[0]) / 200, (X[1] - O[1]) / 200], bz = [(Z[0] - O[0]) / 200, (Z[1] - O[1]) / 200], det = bx[0] * bz[1] - bx[1] * bz[0];
        const G = (x, z) => { const a = x - O[0], b = z - O[1]; return [(a * bz[1] - b * bz[0]) / det, (bx[0] * b - bx[1] * a) / det]; };
        let root = o.yourCarGroup(); while (root.parent) root = root.parent;
        const pts = [], marks = window.__marks = [];
        root.traverse((m) => { if (!m.isMesh || !m.name.includes('markings')) return; marks.push(m); m.updateMatrixWorld(); const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, v = new (m.position.constructor)();
          for (let i = 0; i + 2 < n; i += 3) { let x = 0, z = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); x += v.x / 3; z += v.z / 3; } pts.push(G(x, z)); } });
        const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), S = [c.stall.x, c.stall.z], near = pts.filter((p) => far(p, S) < 55 && far(p, S) > 5), pick = [S];
        while (pick.length < 9) pick.push(near.reduce((b, p) => { const d = Math.min(...pick.map((q) => far(p, q))); return d > b[1] ? [p, d] : b; }, [near[0], -1])[0]);
        const s = [c.door.x - S[0], c.door.z - S[1]], l = Math.hypot(...s), u = [s[0] / l, s[1] / l], f = [-u[1], u[0]], at = (a, b, y) => [S[0] + u[0] * a + f[0] * b, y, S[1] + u[1] * a + f[1] * b];
        const list = [['ahead', [...at(1.6, -5, 1.65), ...at(2.2, 14, 0)]], ['ahead2', [...at(5, -3, 1.65), ...at(1, 16, 0)]], ['behind', [...at(1.6, 5, 1.65), ...at(2.2, -14, 0)]], ['over', [...at(-3.5, 1, 1.65), ...at(4, -1, 0)]], ['low', [...at(-3.5, 1, 0.5), ...at(4, -1, 0.2)]], ['tail', [...at(1, -6, 1.65), ...at(1, 4, 0)]], ['nose', [...at(1, 6, 1.65), ...at(1, -4, 0)]]];
        pick.slice(1).forEach((p, i) => { const d = far(p, S), w = [(S[0] - p[0]) / d, (S[1] - p[1]) / d]; list.push(['p' + i + 'a', [p[0], 1.65, p[1], p[0] + w[0] * 7, 0, p[1] + w[1] * 7]]); list.push(['p' + i + 'b', [p[0], 1.65, p[1], p[0] - w[1] * 9, 0, p[1] + w[0] * 9]]); });
        return { list, n: pts.length, names: marks.map((m) => m.name), S };
      });
      console.log('lines', views.n, views.names.join(' '), JSON.stringify(views.list));
      for (const [k, c] of views.list) {
        await page.evaluate(async (c) => { window.__onfoot.camera(c); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); }, c);
        await page.screenshot({ path: resolve(out, `${name}-line-${k}.png`), scale: 'css', timeout: 300000 });
        await page.evaluate(async () => { window.__was = window.__marks.map((m) => [m.material, m.material.emissive.getHex(), m.material.emissiveIntensity]); for (const m of window.__marks) { m.material.emissive.setRGB(0, 1, 0); m.material.emissiveIntensity = 4; } for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); });
        await page.screenshot({ path: resolve(out, `${name}-mask-${k}.png`), scale: 'css', timeout: 300000 });
        await page.evaluate(() => { const done = new Set(); for (const [m, e, i] of window.__was) if (!done.has(m)) { done.add(m); m.emissive.setHex(e); m.emissiveIntensity = i; } });
      }
      console.log('lines done'); await browser.close(); process.exit(0);
    }
    await page.evaluate(() => window.__onfoot.camera(null)); await veil.evaluate((e) => e.remove()); await frames(3);
  }
  await page.evaluate(() => { const H = window.hold; H.steps = 0; });
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(() => window.hold.cross.returning, null, { polling: 'raf' });
  await page.evaluate(() => { window.hold.film = 'back'; }); await hide();
  await shoot(() => !window.__game.venue() && !window.__onfoot);
  await page.evaluate(() => { window.hold.film = null; window.hold.go(); });
  log.back = await page.evaluate(() => window.hold.shots.map(({ url, ...r }) => r));
  if (full) {
    const urls = await page.evaluate(() => (window.hold.keep ?? []).concat(window.hold.shots).map((s) => [s.label, s.url.split(',')[1]]));
    for (const [label, b64] of urls) writeFileSync(resolve(out, `${name}-${label.replace(/[^a-z0-9.]+/gi, '_')}.jpg`), Buffer.from(b64, 'base64'));
  }
  writeFileSync(resolve(out, `${name}-stills.json`), JSON.stringify(log, null, 1));
  const line = (s) => `  ${s.label.padEnd(18)} ${s.side[0]} p${s.progress == null ? '-' : s.progress.toFixed(3)} door ${s.door == null ? '-' : s.door.toFixed(2)} luma ${String(s.luma).padStart(5)} dark ${s.dark.toFixed(3)} black ${s.black} WHITE ${s.hot} p5 ${s.p5} p50 ${s.p50} bands ${s.bands.map((b) => b.join(',')).join(' | ')} ${s.pose ? `eye ${s.pose.x},${s.pose.y},${s.pose.z} yaw ${s.pose.yaw} pitch ${s.pose.pitch} fov ${s.pose.fov} near ${s.pose.near}` : ''}`;
  console.log('Drive on'); for (const s of log.back) console.log(line(s));
} finally { await browser.close(); }
