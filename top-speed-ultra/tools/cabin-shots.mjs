// The OC Hypercar's modelled cabin (src/preview/cabin-glb.ts) in the built game, from the seat: frames at a phone's and a
// desktop's size and the numbers behind them (what the displays show against the game's state, how often they redraw
// and what a redraw costs here, the steering column against the drawn wheel angle, the hands' fit on the rim, what the
// seat view leaves out). Software rendering (SwiftShader): the costs are this machine's, not a phone's.
//
//   npm run build && node tools/cabin-shots.mjs [--glb=path/to/car-or-cabin.glb] [--out=dir] [--only=phone|desktop]
//
// --glb: a dev export of control/hypercar/phase4/OC_Hypercar_P4.blend (phase4/scripts/export_dev.py). The whole car (the
// default name p4_full.glb is not in the repo: 9.7 MB) shows the body through the glass; without it the suite's fixture
// (the cabin alone, tests/fixtures/oc-hypercar-p4-cabin.glb) goes inside the code-built body.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? '').slice(k.length + 3) || d;
const GAME = path.join(ROOT, 'dist', 'top-speed-ultra.html');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'oc-hypercar-p4-cabin.glb');
const GLB = path.resolve(arg('glb', FIXTURE)), OUT = path.resolve(arg('out', path.join(ROOT, 'tests', 'out', 'cabin'))), ONLY = arg('only', '');
if (!existsSync(GAME)) { console.error('No build: run `npm run build` first.'); process.exit(2); }
if (!existsSync(GLB)) { console.error(`No GLB at ${GLB}`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const b64 = readFileSync(GLB).toString('base64');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const WARM = path.join(OUT, 'warm.html'); writeFileSync(WARM, '<!doctype html><meta charset="utf-8"><title>warm</title>');
const report = {};

const VIEWS = [
  { tag: 'phone', ctx: { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } },
  { tag: 'desktop', ctx: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 } },
].filter((v) => !ONLY || v.tag === ONLY);

for (const view of VIEWS) {
  const ctx = await browser.newContext(view.ctx);
  await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html')) localStorage.setItem('tsu.settings', JSON.stringify(s)); },
    { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'none', time: 'day', weather: 'clear', handling: 0.35, owner: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(pathToFileURL(WARM).href); await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 240000 }); };
  // (a paused frame is shot without the pause screen over it)
  await page.addStyleTag({ content: 'body.proof-clear .overlay { visibility: hidden !important; }' });
  const shot = async (name, clip) => {
    await page.evaluate(() => document.body.classList.toggle('proof-clear', window.__game.paused));
    await page.screenshot({ path: path.join(OUT, `${view.tag}-${name}.png`), ...(clip ? { clip } : {}) });
    await page.evaluate(() => document.body.classList.remove('proof-clear'));
  };
  const r = (report[view.tag] = {});
  // the hypercar in Free Drive, from the seat, no traffic, cruising
  // (started the way a player does, so the menu goes and the HUD is the drive's own)
  await page.evaluate(() => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true, density: 'none' }); g.chooseOwnerCar('oc-hyper'); });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { const g = window.__game; g.setCam('cockpit'); g.fastForward(6, {}, 45); });
  await frames(6);
  await page.evaluate(() => window.__game.setPaused(true)); await frames(3);
  await shot('0-code-built');
  // the modelled cabin
  r.attached = await page.evaluate(async (b64) => {
    const g = window.__game, bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const t0 = performance.now();
    const ok = await g.useGlbCabin(u8.buffer, { exterior: true });
    const c = g.car.cabinInfo, f3 = (v) => +v.toFixed(4);
    return { ok, ms: Math.round(performance.now() - t0), rev: c?.rev, eye: c?.eye?.toArray().map(f3), hub: c?.hub.toArray().map(f3), axis: c?.axis.toArray().map(f3),
      armsAt: c?.armsAt.toArray().map(f3), grip: c?.grip, rim: c?.rim, cuts: c?.cuts,
      slots: Object.fromEntries(Object.entries(c?.slots ?? {}).map(([k, s]) => [k, s && { px: s.px, size: s.size.map(f3), fixed: s.fixed }])),
      camera: { eye: g.car.eye.position.toArray().map(f3), pitchL: g.car.seatPitchL, fov: g.car.seatFov, near: g.car.seatNear },
      renderer: { pixelRatio: g.renderer.getPixelRatio(), buffer: [g.renderer.domElement.width, g.renderer.domElement.height], carQuality: g.car.config.quality } };
  }, b64);
  if (!r.attached.ok) { console.log(view.tag, 'the cabin did not attach', r.attached, errors); await ctx.close(); continue; }
  await frames(4); await shot('1-cabin-paused');
  // at speed: the displays against the game's state, read over a few seconds of real frames
  const read = () => page.evaluate(() => {
    const g = window.__game, d = g.car.interior.group.userData.dash, p = g.phys;
    return { mph: Math.round(Math.abs(p.vx) * 2.236936), gear: p.gear, shown: { mph: d.main.shown.mph, gear: d.main.shown.gear, redline: d.main.shown.redline, centreMph: d.console?.shown.mph }, draws: [d.main.draws, d.console?.draws ?? 0], frames: g.frames, t: performance.now() };
  });
  await page.evaluate(() => { const g = window.__game; g.setPaused(false); g.autoDrive = true; g.autoCruise = 45; });
  await frames(8);
  const s0 = await read(); await shot('2-cabin-100mph');
  // the cluster alone, at the screen's own pixels
  const clip = await page.evaluate(() => {
    const g = window.__game, s = g.car.cabinInfo.slots.cluster; if (!s) return null;
    const p = s.mesh.geometry.attributes.position, V = g.camera.position.constructor, v = new V(), c = g.renderer.domElement.getBoundingClientRect();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    s.mesh.updateWorldMatrix(true, false); g.camera.updateMatrixWorld();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(s.mesh.matrixWorld).project(g.camera); const x = c.left + (v.x * 0.5 + 0.5) * c.width, y = c.top + (-v.y * 0.5 + 0.5) * c.height; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = 14; return { x: Math.max(0, x0 - m), y: Math.max(0, y0 - m), width: Math.min(c.width, x1 - x0 + 2 * m), height: Math.min(c.height, y1 - y0 + 2 * m) };
  });
  r.clusterOnScreen = clip && { cssPx: [Math.round(clip.width - 28), Math.round(clip.height - 28)], devicePx: [Math.round((clip.width - 28) * view.ctx.deviceScaleFactor), Math.round((clip.height - 28) * view.ctx.deviceScaleFactor)] };
  if (clip) await shot('2b-cluster-100mph', clip);
  await page.evaluate(() => { window.__game.autoCruise = 80; }); await frames(30);
  const s1 = await read(); await shot('3-cabin-faster');
  if (clip) await shot('3b-cluster-faster', clip);
  r.atSpeed = { a: s0, b: s1, drawsPerSecond: [0, 1].map((i) => +(((s1.draws[i] - s0.draws[i]) * 1000) / (s1.t - s0.t)).toFixed(2)), fps: +(((s1.frames - s0.frames) * 1000) / (s1.t - s0.t)).toFixed(1) };
  // what a redraw costs on this machine: the 2D drawing, and the texture's upload (renderer.initTexture after a change)
  r.cost = await page.evaluate(() => {
    const g = window.__game, c = g.car.cabinInfo, out = {};
    for (const [k, s] of Object.entries(c.slots)) {
      if (!s) continue;
      const draw = [], up = [], d = { ...g.car.interior.group.userData.dashReadout };
      for (let i = 0; i < 24; i++) {
        const ro = Object.assign({ mph: 0, gear: 'N', rpm: 0, rpmFrac: 0, kw: 0, kwMax: 1, mode: 'UNLEASHED', profile: 'sport', tcs: true, abs: true, tripMi: i / 10, topMph: 100 + i, clock: '10:0' + (i % 10), tempF: 70, tune: 'Unleashed', tank: 0.5, thrustLive: true, lock: false, hop: '', turn: '', nextMi: 0, navTo: '', dest: '', destMi: 0, road: 'I-405 N', gx: 0, gy: 0, redline: false }, d, { mph: 60 + i * 3, rpmFrac: 0.3 + i * 0.02, kw: 200 + i * 20, kwMax: 1500 });
        let t = performance.now(); const drew = s.painter.update(ro, g.car.config.quality !== 'high'); draw.push(performance.now() - t);
        if (!drew) continue;
        t = performance.now(); g.renderer.initTexture(s.painter.tex); g.renderer.getContext().finish(); up.push(performance.now() - t);
      }
      const med = (a) => a.length ? +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(2) : null, max = (a) => a.length ? +Math.max(...a).toFixed(2) : null;
      out[k] = { px: s.px, bytes: s.px[0] * s.px[1] * 4, drawMs: { median: med(draw), max: max(draw) }, uploadMs: { median: med(up), max: max(up) }, n: up.length };
    }
    return out;
  });
  // the wheel: the column against the drawn wheel angle, both ways (the game paused, the physics' steer set)
  r.steer = [];
  await page.evaluate(() => { const g = window.__game; g.autoDrive = false; g.setPaused(true); });
  for (const [name, delta] of [['left', 0.045], ['right', -0.045], ['straight', 0]]) {
    await page.evaluate((d) => { window.__game.phys.delta = d; }, delta);
    await frames(10);
    r.steer.push(await page.evaluate((name) => {
      const g = window.__game, c = g.car.cabinInfo, col = c.wheel, Q = col.quaternion.constructor, V = g.camera.position.constructor;
      // the column's turn from straight, about the axis toward the driver (the car's frame)
      g.car.body.updateMatrixWorld(true);
      const stripe = col.getObjectByName('steering_stripe_12') ?? col.children[0];
      const p = new V(); stripe.geometry.computeBoundingBox(); stripe.geometry.boundingBox.getCenter(p).applyMatrix4(stripe.matrixWorld).applyMatrix4(c.group.matrixWorld.clone().invert());
      const rel = p.sub(c.hub), up = new V(0, 1, 0), x = up.clone().cross(c.axis).normalize(), y = c.axis.clone().cross(x);
      const turn = Math.atan2(-rel.dot(x), rel.dot(y));       // + to the left, as seen from the seat
      const shroud = col.getObjectByName('steering_column_shroud'), sq = new Q(); shroud?.getWorldQuaternion(sq);
      return { name, wheelAngle: +g.car.wheelAngle.toFixed(4), columnTurn: +turn.toFixed(4), shroudWorldQuat: sq.toArray().map((v) => +v.toFixed(4)) };
    }, name));
    if (name !== 'straight') await shot(`4-steer-${name}`);
  }
  r.errors = errors;
  console.log(view.tag, JSON.stringify(r, null, 1));
  await ctx.close();
}
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
