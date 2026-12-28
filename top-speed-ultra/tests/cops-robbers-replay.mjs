// A previous frame is late when the player presses Again while moving.
// node tests/cops-robbers-replay.mjs [game.html]
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const { page, errors } = await open({
  game: path.resolve(process.argv[2] ?? 'dist/top-speed-ultra.html'), dpr: 1,
  init: () => { window.__copsOpen = true; }, settings: { quality: 'low', style: 'retro' },
});
try {
  await page.locator('.tag-cell > [role="radio"]').tap();
  await page.waitForFunction(() => window.__game.tagState() && document.querySelector('.tag-splash'));
  await page.evaluate(() => {
    cancelAnimationFrame(window.__game.raf); // keep inputs attached, advance frames by hand
    window.__game.raf = 0;
  });
  // Count the actual submissions for the mitt, paint, bag, drop and
  // beacon. Exercise the loose bag and the regular drop in separate frames.
  const draws = await page.evaluate(() => {
    const g = window.__game, t = g.tag;
    let calls = 0;
    for (const group of [g.car.splasher.group, g.splashView.group, g.tagMarks.group]) {
      group.traverse(m => {
        if (!m.isMesh) return;
        const before = m.onBeforeRender;
        m.onBeforeRender = function (...args) {
          calls += m.material.transparent && m.material.side === 2 && !m.material.forceSinglePass ? 2 : 1;
          return before.apply(this, args);
        };
      });
    }
    if (t.rules.holder !== 0) g.forceTag();
    const p = g.phys, x = p.x + 10 * Math.sin(p.psi), z = p.z + 10 * Math.cos(p.psi);
    t.rules.stash = { x, z };
    t.rules.drop = { x, z };
    const mark = t.paint.marks[0];
    Object.assign(mark, { x, y: p.y + .05, z, life: 4, on: -1 });
    g.splashTap();
    g.fastForward(.16, {});
    return [false, true].map(loose => {
      Object.assign(t.paint.bag, { on: loose, x, y: p.y, z });
      t.rules.loose = loose;
      const now = performance.now();
      g.last = g.lastDrawn = now - 40;
      calls = 0;
      g.frame(now); cancelAnimationFrame(g.raf); g.raf = 0;
      return { loose, calls };
    });
  });
  console.log('mode draws', draws);
  for (const { calls } of draws) assert.ok(calls >= 4 && calls <= 6);
  for (const speed of [25, -25, 0]) {
    await page.evaluate(v => {
      const g = window.__game;
      g.endTag(); g.tagFirst = 0;
      const at = g.city.graph.locate(-5480, -8780, Math.PI);
      g.placeCar(at.path, at.s, 0, v);
      g.traffic.clearAround(g.phys.x, g.phys.z, 30);
      g.startTag(); g.tag.rules.t = 89.97; g.tag.manual = 61;
      g.fastForward(.06, {}); g.sendHud();
    }, speed);
    await page.waitForSelector('.tag-result [data-tag-again]:enabled');
    const result = await page.evaluate(() => {
      const g = window.__game, { x, z, vx } = g.phys;
      const distance = () => Math.hypot(g.phys.x - x, g.phys.z - z);
      g.lastDrawn = g.last = performance.now() - 110;
      document.querySelector('[data-tag-again]').click();
      const jump = distance(), change = g.phys.vx - vx;
      g.frame(performance.now()); cancelAnimationFrame(g.raf); g.raf = 0;
      return { jump, change, moved: distance(), t: g.tag.rules.t, role: g.tagState().role };
    });
    console.log(speed, result);
    assert.equal(result.jump, 0);
    assert.equal(result.change, 0);
    assert.equal(result.role, 'cop');
    assert.ok(result.moved < 2 && result.t < .075, 'time from before the click leaked into the next round');
    await page.waitForSelector('.tag-hud');
  }
  assert.deepEqual(errors, []);
} finally {
  await close();
}
