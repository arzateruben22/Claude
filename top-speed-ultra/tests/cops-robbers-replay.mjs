// A previous frame is late when the player presses Again while moving.
// node tests/cops-robbers-replay.mjs [game.html]
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const { page, ctx, errors } = await open({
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
  const cdp = await ctx.newCDPSession(page);
  const pad = await page.locator('.touch-steer').boundingBox();
  for (const side of [-1, 0, 1]) {
    const point = { id: 5, x: pad.x + pad.width * (.5 + .35 * side), y: pad.y + pad.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    assert.equal(await page.evaluate(() => Math.sign(window.__game.input.touch.steer)), side);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.evaluate(() => window.__game.input.touch.steer), 0);
  }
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
  // The Cop can pass through a missed drop. A return lob can go right
  // through the seat too. Neither should fill the windshield for a frame.
  const closePass = await page.evaluate(() => {
    const g = window.__game, v = g.splashView, p = g.tag.paint;
    const eye = g.camera.getWorldPosition(g.camera.position.clone());
    const at = { x: eye.x + v.origin.x, y: eye.y, z: eye.z + v.origin.z };
    g.tagMarks.frame(g.camera, 0, null, { ...at, y: at.y - 1.3 }, 1);
    p.clear(); p.fresh();
    Object.assign(p.balls[0], { ...at, by: 1, t: .5, on: true });
    v.frame(g.camera, 0, p, g.tagBodies(), null);
    return { coin: g.tagMarks.disc.visible, paint: v.balls.count };
  });
  assert.deepEqual(closePass, { coin: false, paint: 0 });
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
  // Again sits under the old Splash button. The touch which began on
  // Splash must not trigger the next round when it ends over Again.
  for (const [width, height] of [[375, 667], [390, 844], [667, 375]]) {
    await page.setViewportSize({ width, height });
    const button = page.locator('.tag-splash');
    await button.waitFor({ timeout: 10000 });
    const box = await button.boundingBox();
    const point = { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    assert.ok(await page.evaluate(() => window.__game.input.touch.splash));
    await page.evaluate(() => {
      const g = window.__game;
      g.tag.rules.t = 89.98; g.tag.manual = 61;
      g.fastForward(.1, {}); g.sendHud();
    });
    const again = page.locator('.tag-result [data-tag-again]:enabled');
    await again.waitFor({ timeout: 10000 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok(await page.evaluate(() => window.__game.tagState()?.result), 'lifting Splash skipped the card');
    await again.tap({ timeout: 10000 });
    await button.waitFor({ timeout: 10000 });
    assert.equal(await page.evaluate(() => window.__game.tag.rules.t), 0);
    console.log(width, 'release kept the result, a fresh tap started Again');
  }
  // Repeat the same end notification, including at the exact credit boundary.
  const paid = await page.evaluate(() => {
    const g = window.__game, payments = [], reward = g.profile.reward;
    g.profile.reward = function (xp, credits) {
      payments.push(credits);
      return reward.call(this, xp, credits);
    };
    try {
      return [[59.99, 0, 0], [79, 20, 0], [80, 20, 0], [60, 0, 1]].map(([active, onFoot, winner]) => {
        g.endTag(); g.startTag();
        g.tag.manual = active; g.tag.footTime = onFoot;
        const message = { kind: 'end', winner };
        g.tagEvent(message); g.tagEvent(message);
        return [g.tag.result.credits, payments.splice(0)];
      });
    } finally { g.profile.reward = reward; }
  });
  console.log('credit gate and repeated end', paid);
  assert.deepEqual(paid, [[0, []], [0, []], [40, [40]], [20, [20]]]);
  // This connector used to send the car into exactly the same wall every four seconds.
  const recovery = await page.evaluate(() => {
    const g = window.__game, p = g.phys;
    g.endTag();
    const path = g.city.graph.locate(-5481, -9353, .82).path;
    g.placeCar(path, path.len, 2, 0);
    const x = p.x = -5470.86, z = p.z = -9337.77;
    p.psi = path.heading(path.len) - .3; p.d = 4.46;
    g.traffic.clearAround(x, z, 80);
    g.tagFirst = 1; g.startTag();
    g.input.touch.active = g.input.touch.splash = g.input.town = true;
    let reverse = false;
    for (let i = 0; i < 30 * 8; i++) {
      g.input.update(1 / 30, Math.abs(p.vx));
      g.fastForward(3.9 / 120); g.time += 1 / 30;
      reverse ||= p.vx < -1;
    }
    return { reverse, start: path.id, road: g.path.id, metres: Math.hypot(p.x - x, p.z - z) };
  });
  console.log('recovery', recovery);
  assert.ok(recovery.reverse && recovery.start !== recovery.road && recovery.metres > 30);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
