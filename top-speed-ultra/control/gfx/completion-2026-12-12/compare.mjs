// node control/gfx/completion-2026-12-12/compare.mjs before.html after.html [low|high]
// Fixed daylight survey views. Alternate High draws between the builds on the same GPU.
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const [before, after, quality = 'low'] = process.argv.slice(2);
const out = 'tests/out/completion/perf';
mkdirSync(out, { recursive: true });
const shots = [
  // Name, path, station (m), camera metres back, up and right, look-ahead.
  ['241-south', 17, 3300, 65, 20, 7, 100],
  ['241-north', 16, 34485, 60, 14, 10, 100],
  ['241-ramp', 743, 111, 10, 4, 0, 12],
  ['241-638', 765, 2950, 54, 13, -8, 75],
  ['91-west', 5, 12, 45, 8, -6, 40],
  ['405-edge', 2, 18834, -9, -5, 34, -9],
  ['5-crossing', 0, 58596, 0, -4, -29, 0],
  ['5-south', 970, 321, 6, 1.65, 0, 42],
];
async function load(game) {
  const { page, errors } = await open({ landscape: true, dpr: 1, game,
    settings: { quality, style: 'standard', qualityChosen: true, adaptive: false } });
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true);
    g.attract = false;
    g.setPaused(true);
    g.setCam('chase');
    g.traffic.cars.length = 0;
  });
  return { page, errors };
}
function pose([, id, s, back, up, side, ahead]) {
  const g = window.__game, m = g.net.paths[id], p = g.phys;
  g.placeCar(m, s, 0, 0);
  for (let i = 0; i < 10; i++) g.stream(500);
  if (g.roads.pending(p.x, p.z) || g.terrain.left) throw Error('Streaming incomplete');
  g.car.update(0, 1, p, false, 0, m);
  g.traffic.render(1, 0, g.car.root.position, false);
  const a = m.at(s, 0), t = m.at(s + ahead, 0), sn = Math.sin(a.h), cs = Math.cos(a.h);
  const ox = Math.round(p.x), oz = Math.round(p.z), c = g.camera;
  c.position.set(a.x - back * sn - side * cs - ox, a.y + up, a.z - back * cs + side * sn - oz);
  c.up.set(0, 1, 0);
  c.lookAt(t.x - ox, t.y + Math.min(0, up), t.z - oz);
  c.fov = 60;
  c.updateProjectionMatrix();
  g.env.set('day', 'clear', true);
  g.env.follow(g.car.root.position, c, 0, 0, g.carVel.set(0, 0, 0));
}
function draw(save) {
  const g = window.__game, gl = g.renderer.getContext(), pixel = new Uint8Array(4);
  const start = performance.now();
  g.draw(1000, 0);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const ms = performance.now() - start;
  if (gl.isContextLost()) throw Error('Lost WebGL context');
  return { ms, quality: g.settings.quality, calls: g.perfCalls, triangles: g.perfTris,
    pic: save ? gl.canvas.toDataURL('image/png') : undefined };
}
try {
  const builds = [await load(before), await load(after)];
  for (const shot of quality === 'high' ? [shots[0], shots[1], shots[7]] : shots) {
    const times = [[], []], count = quality === 'high' ? 10 : 1;
    for (const b of builds) await b.page.evaluate(pose, shot);
    for (let i = 0; i < count; i++) for (const j of i % 2 ? [1, 0] : [0, 1]) {
      const { pic, ms, ...stats } = await builds[j].page.evaluate(draw, i === 0);
      if (stats.quality !== quality) throw Error('Unexpected preset');
      if (pic) {
        const file = out + '/' + (j ? 'after' : 'before') + '-' + quality + '-' + shot[0] + '.png';
        writeFileSync(file, Buffer.from(pic.split(',')[1], 'base64'));
        console.log(file, stats);
      }
      if (i >= 2) times[j].push(Math.round(ms));
    }
    if (count > 1) console.log(shot[0], JSON.stringify(times));
  }
  for (const b of builds) if (b.errors.length) throw Error(b.errors.join('\n'));
} finally {
  await close();
}
