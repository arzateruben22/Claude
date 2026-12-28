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
    { const q = x.getImageData(0, 0, W, HH), h = {}; let n = 0; const e = document.createElement('canvas'); e.width = W; e.height = HH; const ex = e.getContext('2d'), im = ex.createImageData(W, HH);
      for (let j = 0; j < q.data.length; j += 4) { const A = q.data[j + 3]; if (A < 250) { n++; const kk = Math.round(A / 10) * 10; h[kk] = (h[kk] ?? 0) + 1; } im.data[j] = im.data[j + 1] = im.data[j + 2] = A; im.data[j + 3] = 255; }
      ex.putImageData(im, 0, 0); const back = []; for (let el = cv; el; el = el.parentElement) back.push((el.id || el.tagName) + ' ' + getComputedStyle(el).backgroundColor);
      H.alpha = { share: n / W / HH, h, back, png: e.toDataURL('image/png') }; }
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
  if (/swap/.test(label)) {
    await page.screenshot({ path: resolve(out, `${name}-SCREEN-${label.replace(/ /g, '_')}.png`), scale: 'css' });
    const al = await page.evaluate(() => { const { png, ...r } = window.hold.alpha; window.hold.png = png; return r; });
    writeFileSync(resolve(out, `${name}-ALPHA-${label.replace(/ /g, '_')}.png`), Buffer.from((await page.evaluate(() => window.hold.png)).split(',')[1], 'base64'));
    console.log('ALPHA', label, JSON.stringify(al));
  }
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
  const TH = 0.54;   // (CabinStep THRESHOLD)
  await grab('out t0'); await film('out', 'step');
  await until(['pge', TH]);
  await frames(2);
  await grab('out swap drive', 'drive');
  log.swap.outSky = await skyOf();
  await page.evaluate(() => { window.hold.holdSwap = false; });
  await page.waitForFunction(() => window.hold.cross.presented, null, { timeout: 900000, polling: 'raf' });
  await frames(2);
  await grab('out swap walk', 'walk');
  log.swap.outSkyWalk = await skyOf();
  await film('out', 'on');
  await page.evaluate(() => { const H = window.hold; H.dt = 1 / 60; H.steps = 1e9; });   // (the door's own clock runs on)
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot');
  await frames(30);
  await grab('on foot');
  log.out = await page.evaluate(() => { const s = window.hold.shots; window.hold.shots = []; window.hold.keep = (window.hold.keep ?? []).concat(s); return s.map(({ url, ...r }) => r); });
  // ---- Drive on: walk nowhere, just turn back to the seat (the page's own Drive, at the door)
  await page.evaluate(() => { const H = window.hold; H.steps = 0; H.holdSwap = true; });
  await page.waitForFunction(() => window.__onfoot.actions().includes('Drive'), null, { timeout: 600000, polling: 'raf' });
  await page.evaluate(() => { window.hold.steps = 0; });
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(() => window.hold.cross.returning, null, { polling: 'raf' });
  await page.evaluate(() => { window.hold.sec = 0; }); await film('back', 'backstep');
  await until(['ple', TH]);
  await frames(2);
  await grab('back swap walk', 'walk');
  await page.evaluate(() => { window.hold.holdSwap = false; });
  await page.waitForFunction(() => !window.hold.cross.presented, null, { timeout: 900000, polling: 'raf' });
  await frames(2);
  await grab('back swap drive', 'drive');
  log.swap.backSky = await skyOf();
  await film('back', 'in');
  await page.evaluate(() => { const H = window.hold; H.dt = 1 / 60; H.steps = 1e9; });
  await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: 900000, polling: 1000 });
  await frames(50);
  await grab('seated');
  log.back = await page.evaluate(() => window.hold.shots.map(({ url, ...r }) => r));
  // the swap's own change of picture: each pair of frames, held at the same pose, compared pixel by pixel (130 x 281,
  // mean absolute difference of the three channels, 0..255), over the whole frame and its three bands
  log.swap.diff = await page.evaluate(async () => {
    const all = (window.hold.keep ?? []).concat(window.hold.shots), px = async (l) => { const s = all.find((s) => s.label === l), i = new Image(); await new Promise((r) => { i.onload = r; i.src = s.url; }); const c = document.createElement('canvas'); c.width = 130; c.height = 281; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 130, 281); return x.getImageData(0, 0, 130, 281).data; };
    const out = {};
    for (const k of ['out', 'back']) { const a = await px(k + ' swap drive'), b = await px(k + ' swap walk'), d = [0, 0, 0]; for (let j = 0; j < a.length; j += 4) d[Math.min(2, Math.floor(j / 4 / 130 / 94))] += (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2])) / 3; out[k] = { all: +((d[0] + d[1] + d[2]) / (a.length / 4)).toFixed(2), bands: d.map((v, i) => +(v / (130 * (i < 2 ? 94 : 93))).toFixed(1)) }; }
    return out;
  });
  log.doorCheck = await page.evaluate(() => window.__game.doorCheck?.() ?? null);
  // ---- the sheets
  const sheet = async (pick, file, scale, cols) => {
    const jpeg = await page.evaluate(({ pick, scale, cols }) => {
      const all = (window.hold.keep ?? []).concat(window.hold.shots).filter((s) => new RegExp(pick).test(s.label));
      return Promise.all(all.map((s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = s.url; }))).then((imgs) => {
        const W = Math.round(390 * scale), H = Math.round(844 * scale), label = 30, rows = Math.ceil(all.length / cols);
        const c = document.createElement('canvas'); c.width = W * cols; c.height = rows * (H + label);
        const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
        all.forEach((s, i) => {
          const cx = (i % cols) * W, cy = Math.floor(i / cols) * (H + label);
          x.drawImage(imgs[i], cx, cy + label, W, H);
          x.fillStyle = '#e8eef5'; x.font = '11px sans-serif';
          x.fillText(`${s.label} ${s.side[0]} d${s.door == null ? '-' : s.door.toFixed(2)}`, cx + 3, cy + 12);
          x.fillText(`L${s.luma} k${s.dark}` + (s.pose ? ` y${s.pose.y} yaw${s.pose.yaw} pit${s.pose.pitch}` : ''), cx + 3, cy + 25);
        });
        return c.toDataURL('image/jpeg', 0.86).split(',')[1];
      });
    }, { pick, scale, cols });
    writeFileSync(file, Buffer.from(jpeg, 'base64'));
  };
  const sc = +arg('scale', '0.5');
  await sheet('^(out |on foot)', resolve(out, `${name}-out.jpg`), sc, 8);
  await sheet('^(back |seated)', resolve(out, `${name}-back.jpg`), sc, 8);
  await sheet('swap', resolve(out, `${name}-swap.jpg`), 1, 4);
  if (full) {
    const urls = await page.evaluate(() => (window.hold.keep ?? []).concat(window.hold.shots).map((s) => [s.label, s.url.split(',')[1]]));
    for (const [label, b64] of urls) writeFileSync(resolve(out, `${name}-${label.replace(/[^a-z0-9.]+/gi, '_')}.jpg`), Buffer.from(b64, 'base64'));
  }
  writeFileSync(resolve(out, `${name}-stills.json`), JSON.stringify(log, null, 1));
  const line = (s) => `  ${s.label.padEnd(18)} ${s.side[0]} p${s.progress == null ? '-' : s.progress.toFixed(3)} door ${s.door == null ? '-' : s.door.toFixed(2)} luma ${String(s.luma).padStart(5)} dark ${s.dark.toFixed(3)} black ${s.black} WHITE ${s.hot} p5 ${s.p5} p50 ${s.p50} bands ${s.bands.map((b) => b.join(',')).join(' | ')} ${s.pose ? `eye ${s.pose.x},${s.pose.y},${s.pose.z} yaw ${s.pose.yaw} pitch ${s.pose.pitch} fov ${s.pose.fov} near ${s.pose.near}` : ''}`;
  console.log('Get out'); for (const s of log.out) console.log(line(s));
  console.log('Drive on'); for (const s of log.back) console.log(line(s));
  console.log('sky', JSON.stringify(log.swap)); console.log('swap diff', JSON.stringify(log.swap.diff)); console.log('doorCheck', JSON.stringify(log.doorCheck));
} finally { await browser.close(); }
