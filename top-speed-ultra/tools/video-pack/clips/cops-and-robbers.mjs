// node clips/cops-and-robbers.mjs [seconds]: Cops & Robbers from the driver's seat, Ultra, at night in Anaheim: three paint splashes on the gold car, the bag pops
// out, is grabbed, and the sides swap. The mode rests in the game today (COMING SOON): window.__copsOpen, the suite's own switch, opens its card here.
// This script drives the player's car (it follows the gold car's own trail and taps SPLASH); the computer drives the gold car. The staging is tests/cops-robbers-frames.mjs's.
import { open, menuUp, tap, ready, record, tick } from '../lib.mjs';
const seconds = +(process.argv[2] ?? 15), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, ctx, page, errors } = await open(undefined, { car: 'rossini-gt', seed: +(process.env.SEED ?? 5), seconds: seconds + 3, settings: { time: process.env.HOUR ?? 'night', start: 'Anaheim: Platinum Triangle' } });
await ctx.addInitScript(() => { window.__copsOpen = true; }); await page.reload();
await menuUp(page); log('menu'); await page.evaluate(() => window.__det());
log('card', await tap(page, '.tag-cell [role="radio"]')); await ready(page);
for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.__game.tagState())); i++) await tick(page, 1, 50);
log('round', JSON.stringify(await page.evaluate(() => {
  const g = window.__game, t = g.tag, trail = []; window.__drive = { trail, taps: [], gap: +(window.__gap ?? 10), tapAt: 1e9 }; const D = window.__drive;
  g.input.update = () => {
    const c = g.input.c, p = g.phys, u = t.bot.unit; c.handbrake = false; if (!u || g.tag !== t) { g.autopilot(c, 14); return; }
    const cop = t.rules.holder === 1 || t.paint.bag.on, last = trail[trail.length - 1];
    if (!cop) { g.autopilot(c, 20); return; }                                        // the bag is yours: the game's own street driver takes you away
    if (!last || Math.hypot(last[0] - u.x, last[1] - u.z) > 0.7) trail.push([u.x, u.z]);
    const sin = Math.sin(p.psi), cos = Math.cos(p.psi), look = 7 + p.vx * 0.5; let to = [u.x, u.z];
    while (trail.length > 1 && (trail[0][0] - p.x) * sin + (trail[0][1] - p.z) * cos < look) trail.shift(); if (trail.length) to = trail[0];
    const bag = t.paint.bag; if (bag.on && Math.hypot(bag.x - p.x, bag.z - p.z) > 5) to = [bag.x, bag.z];
    const dx = to[0] - p.x, dz = to[1] - p.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx * cos - dz * sin, dx * sin + dz * cos);
    const gap = Math.hypot(u.x - p.x, u.z - p.z), want = bag.on ? 9 : Math.max(0, u.v + (gap - D.gap) * 0.55);
    D.a = a; const v = Math.max(3, p.vx), k = 2 * Math.sin(a) / Math.max(4, d); c.noLine = true;   // (pure pursuit with yaw damping, as the game's own autopilot steers)
    c.steer = Math.max(-1, Math.min(1, -(Math.atan(2.7 * k) + 0.55 * (k * v - p.r) * 2.7 / v) / p.maxDelta())); c.throttle = Math.max(0, Math.min(1, (want - p.vx) * 0.35 + 0.12)); c.brake = p.vx > want + 1.5 ? Math.min(1, (p.vx - want) * 0.2) : 0;
  };
  const u = t.bot.unit; g.placeCar(u.path, Math.max(1, u.s - 11), u.path.laneOf(u.d), u.v); trail.length = 0; t.paint.clear();
  for (let i = 0; i < 3.6 * 120; i++) { g.input.update(); g.fastForward(1 / 121); } g.camBlend = 1; const q = g.tagState();
  return { left: q.left, count: q.splash.count, fair: q.splash.fair, gap: Math.hypot(t.bot.unit.x - g.phys.x, t.bot.unit.z - g.phys.z), v: g.phys.vx, bot: t.bot.unit.v, a: D.a };
})));
const record_ = process.env.DRY ? async (p, o) => { await p.evaluate(() => { window.__game.draw = () => {}; }); for (let f = 0; f < o.seconds * 60; f++) { await o.step(p, f); await tick(p, 1); } } : record;   // (DRY=1: the story without a picture)
await record_(page, { name: 'cops-and-robbers', seconds, warm: 30, step: async (p, f) => {
  const r = await p.evaluate((f) => {
    const g = window.__game, t = g.tag, D = window.__drive, s = g.tagState(); if (!t || !s) return { over: true };
    if (s.role === 'cop' && !s.splash.loose && s.splash.fair && f >= 50 && f >= (D.next ?? 0)) { g.splashTap(); D.next = f + 105; D.taps.push(f); }
    return { left: +s.left.toFixed(1), role: s.role, count: s.splash.count, loose: s.splash.loose, fair: s.splash.fair, you: Math.round(s.you), rival: Math.round(s.rival), gap: t.bot.unit ? +Math.hypot(t.bot.unit.x - g.phys.x, t.bot.unit.z - g.phys.z).toFixed(1) : null, mph: Math.round(g.phys.vx * 2.237), hits: g.collisions, d: +(g.phys.d - (t.bot.unit?.d ?? 0)).toFixed(1), st: +g.input.c.steer.toFixed(2), road: g.path.label, line: s.line };
  }, f);
  if (f % 30 === 0) log(f, JSON.stringify(r));
} });
log('taps', JSON.stringify(await page.evaluate(() => window.__drive.taps))); log('page errors', errors.length, errors[0] ?? ''); await browser.close();
