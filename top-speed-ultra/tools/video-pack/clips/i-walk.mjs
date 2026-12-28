// shared by the two walking clips of part I: a small walker that holds the page's own keys (W, Shift) and turns its head smoothly.
import { spawnSync } from 'node:child_process';
import { open, footUp, tick, wallet } from '../lib.mjs';
const VIEW = [896, 504, 1920 / 896];   // the lift's buttons lie in a row along the bottom on a phone this high (from 521 points up they stand in a column that runs off the top)
export async function inside(o) {
  const x = await open(undefined, { query: '?venue=lot57', view: VIEW, seed: 7, seconds: o.seconds + 3, settings: { owner: false }, store: await wallet(['rooftop_key']) });
  if (process.env.DRAFT) await x.page.setViewportSize({ width: VIEW[0], height: VIEW[1] });
  await footUp(x.page); await x.page.waitForTimeout(1500);
  await x.page.evaluate(() => window.__det());
  console.log('placed', JSON.stringify(await x.page.evaluate((o) => {
    const f = window.__onfoot, T = f.schefllerTest; f.hint(false); f.setClock('Sat', o.hour); T.put(...o.at); if (o.cat != null) T.cat(o.cat); f.view('first'); f.look(o.yaw, o.pitch ?? 0);
    const key = (t, code, key) => dispatchEvent(new KeyboardEvent(t, { code, key, bubbles: true }));
    const W = window.__w = { yaw: o.yaw, pitch: o.pitch ?? 0, vy: 0, vp: 0, down: false, fast: false, i: 0, wait: 0, t: 0, log: [],
      keys(on, fast) { if (on !== W.down) { key(on ? 'keydown' : 'keyup', 'KeyW', 'w'); W.down = on; } const s = on && fast; if (s !== W.fast) { key(s ? 'keydown' : 'keyup', 'ShiftLeft', 'Shift'); W.fast = s; } },
      // legs: { to: [x, z], look: [yaw, pitch], fast, near, hold, until, act }: walk to a point, or stand and look
      step(legs) {
        const dt = 1 / 60, p = f.pos(), L = legs[W.i]; W.t += dt; let ty = W.yaw, tp = 0, go = false, fast = false;
        if (L) {
          W.wait += dt; let done = false;
          if (L.to) { const dx = L.to[0] - p.lx, dz = L.to[1] - p.lz, d = Math.hypot(dx, dz); ty = Math.atan2(dx, dz) * 57.29578; tp = L.pitch ?? 0; let e = ((ty - W.yaw + 540) % 360) - 180; go = Math.abs(e) < (L.cone ?? 60) && d > (L.near ?? 0.35); fast = L.fast !== false; done = d <= (L.near ?? 0.35); }
          else { ty = L.look[0]; tp = L.look[1]; done = W.wait >= (L.hold ?? 0) && (!L.until || !!new Function('s', 'f', 'return ' + L.until)(f.schefller(), f)); }
          if (L.act && !L.acted && W.wait >= (L.actAt ?? 0)) { L.acted = window.__acted ??= {}; if (!window.__acted[W.i]) { window.__acted[W.i] = true; W.log.push([+W.t.toFixed(2), 'act', new Function('f', 'return ' + L.act)(f)]); } }
          if (done) { W.log.push([+W.t.toFixed(2), 'leg ' + W.i, +p.lx.toFixed(1), +p.lz.toFixed(1)]); W.i++; W.wait = 0; }
        }
        // a head turns like a spring with no overshoot
        const w = L?.turn ?? 4.2, e = ((ty - W.yaw + 540) % 360) - 180; W.vy += (w * w * e - 2 * w * W.vy) * dt; W.vy = Math.max(-130, Math.min(130, W.vy)); W.yaw += W.vy * dt; W.vp += (w * w * (tp - W.pitch) - 2 * w * W.vp) * dt; W.pitch += W.vp * dt;
        f.look(W.yaw, W.pitch); W.keys(go, fast); const l = W.log; W.log = []; return l;
      } };
    return { s: f.schefller().state, p: f.pos(), clock: f.clock().label, night: f.clock().night };
  }, o)));
  await tick(x.page, 45); for (let i = 0; i < 40; i++) await x.page.evaluate(() => { const f = window.__onfoot; f.freeze(true); return window.__tick(200); });   // (time for the arrival's notice to go, nothing moving)
  await x.page.evaluate(() => window.__onfoot.freeze(false)); await tick(x.page, 5);
  return x;
}
/** the picture: this frame's step of the walk */
export const walk = (legs, t0 = Date.now()) => async (p, f) => { const l = await p.evaluate((q) => window.__w.step(q), legs); for (const a of l) console.log(`   frame ${f}`, JSON.stringify(a)); };

/** On the rooftop, at full size in Ultra, many pictures come out with a black block over half of them. It comes from the mesh `roof-paint`: hidden, the
 *  block never came in ten test views (a fault in the game, reported, not fixed here). Each picture is looked at before it is kept; a blocked one is drawn again at the same moment with the view
 *  turned a hundredth of a degree or so. The game is not changed. */
export function keepClean(page) {
  const shot = page.screenshot.bind(page), stat = { frames: 0, again: 0, tries: 0, left: [] }; let last = null;
  const dark = (jpg) => { const b = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'mjpeg', '-i', '-', '-vf', 'scale=192:108:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { input: jpg }).stdout; let n = 0; for (const v of b) if (v < 8) n++; return n / b.length; };
  page.screenshot = async (o) => {
    let b = await shot(o), k = dark(b), t = 0; const bad = () => k > (last ?? 0.12) + 0.12, i = stat.frames++;
    if (bad()) { stat.again++; for (; bad() && t < 14; t++) {
      const e = (t % 2 ? -1 : 1) * 0.006 * (1 + (t >> 1)); stat.tries++;
      await page.evaluate((e) => { const f = window.__onfoot, W = window.__w; f.look(W.yaw + e, W.pitch + e * 0.6); f.stepFrames(1, 1e-5, { x: 0, y: W.down ? 0.75 : 0, run: false }, 99); f.look(W.yaw, W.pitch); f.freeze(false); }, e);
      b = await shot(o); k = dark(b);
    } if (bad()) stat.left.push(i); }
    if (!bad()) last = k; return b;
  };
  return stat;
}
