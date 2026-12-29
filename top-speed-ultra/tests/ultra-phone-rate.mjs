// node --experimental-strip-types tests/ultra-phone-rate.mjs
// (2026-12-28, the owner's iPhone: "ultra graphics are still laggy when playing") Adaptive quality on a phone whose graphics chip
// is the limit, fed the frames such a phone shows: the game's own work is light, and a display at 60 shows a frame that is
// late at the next 1/60 s, so a chip that takes 20 ms and one that takes 32 ms look the same. A model, not a phone.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FrameGovernor } from '../src/game/render/governor.ts';
import { configureOcclusion } from '../src/game/render/ultraPost.ts';

const SHARE = { ao: 0.12, shadow: 0.02, msaa: 0.1, bloom: 0.04, draw: 0.05, props: 0.03 };   // of the chip's time (AO at half size)
const rungs = ['scale', 'ao', 'shadow', 'msaa', 'bloom', 'draw', 'props'].map((id) => ({ id, text: id, up: id + ' on' }));
function drive(chip, { secs = 300, seen = 0, cap = 1000 / 60, start = 0, g = null } = {}) {
  let level = 0, t = 0, late = 0, seed = 7, n = 0, from = 0, most = 0; const log = [];
  g ??= new FrameGovernor((l) => { level = l; }); g.gentle = true; if (seen) g.seedDisplay(seen, 0);
  g.reset(rungs); if (start) { g.recall(start); level = start; }
  while (t < secs) {
    seed = (seed * 16807) % 2147483647;
    let ms = chip * (1 + 0.12 * Math.sin(t / 9) + 0.04 * (seed / 2147483647 - 0.5)), off = 0, px = 1;
    for (let i = 0; i < level; i++) if (rungs[i].id === 'scale') px = 0.62; else off += SHARE[rungs[i].id];
    if (g.probe) px = 0.35;                                                                    // (the probe draws at half the resolution)
    most = Math.max(most, g.probe ? level - from : 0); if (!g.probe) from = level;
    let show = Math.max(1, Math.ceil((ms * px * (1 - off)) / cap)) * cap; if (g.target > 20) show = Math.max(show, 1000 / 30);
    g.tick(show, 5); t += show / 1000; if (show > cap * 1.1) late += show / 1000;
    if (g.actions !== n) { n = g.actions; log.push([Math.round(t), g.last]); }
  }
  return { level, late, cap: g.capMs, target: g.target, log, g, most };
}

for (const chip of [14, 18, 22, 26, 32, 36]) for (const seen of [0, 1000 / 60]) {
  const r = drive(chip, { seen }), what = `a chip at ${chip} ms, the display ${seen ? 'seen at 60 before' : 'never seen at 60'}`;
  assert.equal(r.cap, 0, what + ': not taken for a 30 fps display: ' + JSON.stringify(r.log));
  assert.ok(r.late < 25, `${what}: ${r.late.toFixed(0)} s of 300 under 60: ${JSON.stringify(r.log)}`);
  assert.ok(r.target < 17, what + ': still aims at 60');
  if (chip === 14) assert.equal(r.log.length, 0, what + ': Ultra in full, nothing touched');
  console.log(`PASS ${what}: ${r.late.toFixed(0)} s of 300 under 60, ${r.level} steps down, ${r.log.length} changes`);
}
for (const chip of [45, 60]) { // the whole ladder can't bring these to 60 in a heavy stretch (45 ms x 1.12 x 0.62 x 0.64 = 20 ms): a steady 30, never worse
  const r = drive(chip, { secs: 600 }), tail = r.g.mean;
  assert.ok(r.cap > 33 || r.target > 33, `a chip at ${chip} ms aims at a steady 30: ` + JSON.stringify(r.log));
  assert.ok(tail < 34, `... and holds it: ${tail} ms`);
  console.log(`PASS a chip at ${chip} ms: a steady 30, ${r.level} steps down, ${r.log.length} changes in 10 minutes`);
}
{ // a real cap (Low Power Mode): found out, every step back, and left alone
  const r = drive(10, { cap: 1000 / 30 });
  assert.ok(Math.abs(r.cap - 1000 / 30) < 0.1 && r.level === 0, 'a real 30 fps display: ' + JSON.stringify(r.log));
  assert.ok(r.log.at(-1)[0] < 10, 'settled within ten seconds'); assert.equal(r.most, 1, 'one step down to find out, never all');
  console.log(`PASS a real 30 fps display: known as one, Ultra in full again after ${r.log.at(-1)[0]} s`);
}
{ // the next visit starts where the last one settled
  const first = drive(32), again = drive(32, { start: first.level, secs: 40 });
  assert.equal(again.late, 0, 'the next visit has no late frame in its first 40 s: ' + JSON.stringify(again.log));
  const lighter = drive(14, { start: first.level });
  assert.ok(lighter.level < first.level, 'a lighter scene climbs back up from there');
  console.log(`PASS the next visit starts ${first.level} steps down: no late frame in 40 s; on a light road it climbs back`);
}
{ // the corner shadows at half size on a phone, at every size the picture takes; full size anywhere else
  const renderer = { capabilities: { isWebGL2: true }, extensions: { has: () => true } };
  for (const half of [true, false]) {
    const ao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 589, 1278), k = half ? 2 : 1, radius = ao.pdMaterial.uniforms.radius.value;
    configureOcclusion(ao, renderer, half);
    for (const [w, h] of [[0, 0], [442, 958], [1278, 589]]) {
      if (w) ao.setSize(w, h);
      for (const t of [ao.gtaoRenderTarget, ao.pdRenderTarget, ao.normalRenderTarget]) assert.deepEqual([t.width, t.height], [Math.ceil((w || 589) / k), Math.ceil((h || 1278) / k)]);
    }
    assert.equal(ao.pdMaterial.uniforms.radius.value, radius / k); ao.dispose();
  }
  console.log('PASS corner shadows: half size on a phone, full size elsewhere');
}
