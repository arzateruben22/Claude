// node tests/foot-ground.mjs [dist/top-speed-ultra.html] [--venue=lot57|stoppage] [--out=dir]
// Gets out at the venue and looks 150 ways from round the car (position, heading and pitch stepped), reading each drawn
// frame: the share of the lower half that is the dry-grass ground's olive must stay under 6% (the lots are asphalt; the
// planting that does show reads up to 3%). The one-quad 3.2 km ground drew over the asphalt at some of these views: 99%
// at Diamond Boulevard, 51% at Vega & Vinnie's (2026-12-22, engine/ground-plane.ts). A view that fails is saved with
// each large mesh hidden in turn, so the log names the one that drew it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d;
const flag = (k) => process.argv.includes('--' + k);
const car = arg('car', 'rossini-gt'), venue = arg('venue', 'lot57'), tag = arg('tag', 'stills'), out = arg('out', 'tests/out/getout-stills');
const time = arg('time', 'day'), kit = flag('kit'), vespera = flag('vespera'), chase = flag('chase'), third = flag('third'), full = flag('full');
const at = arg('at', '0,0.05,0.09,0.12,0.16,0.2,0.25,0.3,0.36,0.42,0.48,0.6,0.66,0.72,0.8,0.9,1').split(',').map(Number);
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
const SPOT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[venue];
mkdirSync(out, { recursive: true });
const name = `${tag}-${car}-${venue}`;

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1500000);
page.on('pageerror', (e) => console.log('  page error:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
await page.addInitScript(() => { const T = window.__THREE_DEVTOOLS__ = new EventTarget(); window.seen = []; T.addEventListener('observe', (e) => window.seen.push(e.detail)); });
await page.addInitScript(({ car, kit, vespera, time }) => {
  if (kit || vespera) localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({
    // (a whole test ledger: ultra/wallet.ts refuses a partial one, and then nothing is equipped)
    version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [],
    epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [],
    owned: [kit ? 'butterfly_doors' : 'oc_vespera'], equipped: kit ? { doors: 'butterfly_doors' } : { body: 'oc_vespera' } }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time, weather: 'clear' }));
  // (the Vespera body needs its donor car earned: ultra/atelier.ts fitted)
  if (vespera) localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', car], car }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  // the step's clock: held at 0 unless a frame is asked for (window.hold.steps), then HOLD_DT a frame
  const H = window.hold = { steps: 0, dt: 1 / 60, now: 0, last: -1, grab: null, shots: [], on: false };
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (t !== H.last) { H.last = t; H.now = H.steps > 0 ? (H.steps--, H.dt) : 0; }
    const g0 = window.__game?.frames, w0 = window.__onfoot?.frames;
    cb(t);
    const g = window.__game, o = window.__onfoot;
    if (!H.grab || !g || (g.frames === g0 && o?.frames === w0)) return;
    const foot = document.getElementById('view');
    const live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]');
    const cv = live ? foot : g.renderer.domElement;
    const want = H.grab; if (want.side && want.side !== (live ? 'walk' : 'drive')) return;
    H.grab = null;
    const W = 390, HH = 844;
    const c = document.createElement('canvas'); c.width = W; c.height = HH;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, W, HH);
    // the test's own measure (130 x 281): mean of the three channels, share under 28
    const s = document.createElement('canvas'); s.width = 130; s.height = 281;
    const sx = s.getContext('2d', { willReadFrequently: true }); sx.drawImage(cv, 0, 0, 130, 281);
    const b = sx.getImageData(0, 0, 130, 281).data; let y = 0, dark = 0;
    const band = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let j = 0; j < b.length; j += 4) {
      const v = (b[j] + b[j + 1] + b[j + 2]) / 3; y += v; if (v < 28) dark++;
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
    H.shots.push({ label: want.label, side: live ? 'walk' : 'drive', progress: g.crossing?.progress ?? null, door: (live ? o?.carDoor?.() : g.carDoor?.())?.amount ?? null,
      luma: +(y / (b.length / 4)).toFixed(1), dark: +(dark / (b.length / 4)).toFixed(3), bands: band.map((q) => q.slice(0, 3).map((v) => Math.round(v / q[3]))), pose, url: c.toDataURL('image/jpeg', 0.9) });
  });
}, { car, kit, vespera, time });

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

  await page.evaluate(() => document.querySelector('.venue-park .getout').click());
  await page.evaluate(() => { const H = window.hold; H.dt = 1 / 60; H.steps = 1e9; });
  await page.waitForFunction(() => window.__game.venue()?.phase === 'foot', null, { timeout: 900000, polling: 500 });
  await frames(20);
  const res = await page.evaluate(async () => {
    const o = window.__onfoot, raf = () => new Promise(requestAnimationFrame), cv = document.getElementById('view');
    const s = document.createElement('canvas'); s.width = 130; s.height = 281; const x = s.getContext('2d', { willReadFrequently: true });
    let want = null;
    // read in the same frame it was drawn: a frame callback queued after the page's own
    const read = async () => { const f = o.frames; for (;;) { await raf(); if (o.frames !== f) break; }
      x.drawImage(cv, 0, 0, 130, 281); const b = x.getImageData(0, 140, 130, 141).data; let n = 0;
      for (let i = 0; i < b.length; i += 4) if (b[i] > b[i + 2] + 45 && b[i + 1] > b[i + 2] + 35 && b[i] < 190) n++;
      return n / (b.length / 4); };
    const p0 = o.pos(), rows = [], shots = [];
    const sc = window.seen.filter((x) => x.isScene && x !== window.__game.scene).reverse().find((x) => { let n = 0; x.traverse((q) => { if (q.isMesh) n++; }); return n > 20; });
    if (!sc) return { rows: ['no scene', window.seen.length], shots };
    const info = (m) => { const mm = m.material, g = m.geometry; return { vis: m.visible, dr: [g.drawRange.start, g.drawRange.count], n: g.index?.count ?? g.attributes.position.count, ro: m.renderOrder, mat: mm.name, tex: mm.map?.name ?? null, ver: mm.map?.version, po: mm.polygonOffset, tr: mm.transparent, op: mm.opacity }; };
    const all = () => { const l = []; sc.traverse((q) => { if (q.isMesh && q.visible && q.name) l.push(q); }); return l; };
    for (let k = 0; k < 150; k++) {
      const a = k * 0.7, pit = [-0.25, -0.5, -0.9][k % 3], r = (k % 5) * 0.8, X = p0.x + Math.cos(k * 1.3) * r, Z = p0.z + Math.sin(k * 1.3) * r;
      o.camera([X, 1.65, Z, X + Math.cos(a) * 4, 1.65 + 4 * pit, Z + Math.sin(a) * 4]);
      await read(); const v = [await read(), await read()];
      rows.push([k, ...v.map((q) => +q.toFixed(3))]);
      if (Math.max(...v) > 0.06 && shots.length < 8) {
        const url0 = s.toDataURL(); const m = {}; for (const q of all()) m[q.name] = info(q);
        const again = []; for (let i = 0; i < 4; i++) again.push(+(await read()).toFixed(3));
        const by = {};
        const cand = all().filter((q) => { q.geometry.computeBoundingBox(); const bb = q.geometry.boundingBox; return bb.min.y < 0.3 && (bb.max.x - bb.min.x) > 8; }).slice(0, 40);
        for (const q of cand) { q.visible = false; await read(); by[q.name] = +(await read()).toFixed(3); q.visible = true; }
        await read(); s.toDataURL();
        shots.push({ k, v, again, by, m, url0 });
      }
    }
    return { rows, shots };
  });
  const worst = Math.max(...res.rows.map((r) => Math.max(r[1], r[2]))), over = res.rows.filter((r) => Math.max(r[1], r[2]) > 0.06).length;
  console.log(`${venue}: ${res.rows.length} views, the ground over the asphalt in ${over}, the largest olive share ${worst}`);
  if (!(res.rows.length === 150 && over === 0)) { process.exitCode = 1; console.log('FAIL'); } else console.log('PASS foot-ground');
  for (const q of res.shots) { writeFileSync(resolve(out, `olive-${q.k}.png`), Buffer.from(q.url0.split(',')[1], 'base64')); delete q.url0; const g = Object.fromEntries(Object.entries(q.m).filter(([n]) => n in q.by)); console.log(q.k, q.v, q.again, JSON.stringify(q.by), JSON.stringify(g)); }
} finally { await browser.close(); }
