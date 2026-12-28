// Part D's shared staging (Pursuit). `stage(page, o)` puts the car on a freeway with the police on it; the wheel is held by a second copy
// of the game's own Autopilot class (src/game/pursuit/autopilot.ts), one that shows nothing on the screen: a "script" at the wheel.
// SEEK=1: run the scene without drawing it, print what happens, record nothing.
import { tick, record, OUT } from '../lib.mjs';
export const SEEK = !!process.env.SEEK;
export async function stage(page, o = {}) {
  await page.evaluate((o) => {
    const g = window.__game, log = (window.__log = []);
    g.skipIntro?.(); g.setPaused(true); window.__reseed(o.seed ?? 7);
    const Pilot = g.pilot.constructor, gh = (window.__gh = new Pilot());
    gh.X = g.chase; gh.T = g.traffic; gh.take();
    const pull = gh.pull; window.__cruise = o.cruise ?? 60;
    gh.pull = (v, t) => Math.min(pull(v, t), Math.max(-3, Math.min(9, (window.__cruise + 0.3 - v) * 1.5)));
    g.input.update = () => {};
    const c = g.input.c; Object.assign(c, { steer: 0, throttle: 0, brake: 0, handbrake: false });
    window.__escort = o.escort;
    window.__own = null;                                    // a scene's own hands for a while: (c, dt) => void
    const O = (window.__orig ??= { sim: g.simulate, chase: g.chase.on, drops: g.drops.on, wheel: g.drops.wheel });
    // the escort: up to `n` units on your tail are told to come level and close, where their lane is free (the game's own unit orders)
    let et = 0; const T = g.traffic, half = (k) => T.classes[k.cls].len / 2;
    const free = (L, me, a, b) => !T.cars.some((k) => k !== me && k.path === g.path && (k.lane === L || k.to === L || Math.abs(k.d - g.path.laneCenter(L)) < 2.3) && k.s + half(k) > g.phys.s + a && k.s - half(k) < g.phys.s + b);
    const escort = (dt) => {
      const E = window.__escort; if (!E || !g.path.main) return;
      const q = g.phys, P = g.path, mine = P.laneOf(q.d); et -= dt;
      if (et <= 0) { et = 0.2;
        const U = T.cops.filter((k) => k.path === P && (!k.order || k.esc) && k.s < q.s + 12).sort((a, b) => b.s - a.s); let n = 0;
        for (const k of U) { if (n >= E.n) { if (k.esc) { k.order = null; k.esc = 0; } continue; } n++;
          const L = P.laneOf(k.d), x = k.s - q.s, slow = (j) => { let m = 200; for (const o of T.cars) if (o !== k && o.path === P && !o.esc && (o.to === j || Math.abs(o.d - P.laneCenter(j)) < 2.3) && o.s > k.s - 2) m = Math.min(m, o.s - k.s - half(o) - half(k)); if (j === mine && x < 0) m = Math.min(m, 200); return m; };
          const enter = (j) => j === L || (free(j, k, x - 8, x + 9) && !(j === mine && x > -11) && !(j !== L && Math.abs(q.d - P.laneCenter(j)) < 2.6 && x > -11));
          const want = (j) => (slow(j) < 75 ? -40 + slow(j) / 4 : 0) + (Math.abs(j - mine) === 1 ? 14 : j === mine ? 6 : 0) + (j === L ? 4 : 0) - (T.cops.some((c) => c !== k && c.esc && c.s > k.s - 6 && Math.abs(c.d - P.laneCenter(j)) < 2.3) ? 7 : 0);
          let to = L; for (const j of [L - 1, L + 1]) if (j >= 0 && j < P.lanes && enter(j) && want(j) > want(to)) to = j;
          const lead = n === 1, ds = Math.abs(to - mine) === 1 && Math.abs(L - mine) >= 1 && slow(to) > 30 ? (lead ? -2.4 + 2 * Math.sin(q.s / 150) : -11 - 2 * n) : -13 - 6 * (n - 1);
          let gap = 99; for (const x of T.cars) if (x !== k && x.path === P && Math.abs(x.d - k.d) < 2.2 && x.s > k.s) gap = Math.min(gap, x.s - k.s - half(x) - half(k));
          gap = Math.min(gap, Math.abs(q.d - k.d) < 2.2 && q.s > k.s ? q.s - k.s - 5 : 99);
          k.esc = 1; k.order ??= { v: k.v, d: k.d, lat: 3.8 }; k.order.d = P.laneCenter(to); k.goal = ds; k.gap = gap; }
      }
      for (const k of T.cops) if (k.esc && k.order) { let v = q.vx + Math.max(-9, Math.min(11, 0.8 * (q.s + k.goal - k.s))); if (k.gap < 14) v = Math.min(v, q.vx - (14 - k.gap) * 0.8); k.order.v = k.v < v - 0.3 ? 115 : Math.max(5, v); if (k.v < v && k.gap > 16) k.v += 5 * dt; }
    };
    const sim = O.sim.bind(g);
    // (the world is stepped by `__step`, before a frame, not by the frame: a scene tried without pictures then runs the same with them)
    let open = true;
    window.__step = () => { open = true; g.fastForward(1 / 60 - 1e-6, {}, 0); open = false; g.acc = 1e-4; };
    g.drops.wheel = (...a) => (open ? O.wheel.apply(g.drops, a) : false);
    g.simulate = (dt) => {
      if (!open) return;
      if (!g.pilot.on && !g.over) {
        gh.t = 0.5; gh.giving = -1; gh.coast = -1; gh.on = true;
        if (window.__aim) window.__aim(gh);
        if (window.__own) window.__own(c, dt); else gh.drive(dt, c, g.phys, g.path, g.traffic, g.worldScale);
        if (g.phys.vx > window.__cruise + 1 && g.chase.burn.left <= 0) c.throttle = 0;
      } else gh.plan.ready = false;
      escort(dt); sim(dt);
      const S = (window.__st ??= { min: 999, near: 0, close: 0 }); S.min = Math.min(S.min, g.phys.vx); for (const e of g.passEvents) if (e.close) S.near++;
      if (T.cops.some((k) => k.path === g.path && Math.abs(k.s - g.phys.s) < 14)) S.close += dt;
    };
    const on = O.chase; g.chase.on = (e, i) => { on(e, i); log.push(`${window.__f ?? -1}:${e} ${i}`); };
    const dr = O.drops; g.drops.on = (e, n) => { dr(e, n); log.push(`${window.__f ?? -1}:drop ${e} ${n}`); };
    const m = g.findMain(o.road ?? 'I-405 North'); g.placeCar(m, o.at ?? 9000, o.lane ?? 2, window.__cruise);
    g.collisions = g.nearMisses = g.streak = g.overtakes = 0; g.score = 0; g.combo = 1; g.held = null; g.pickups.reset(false); window.__cruise = o.cruise ?? 60; gh.plan.ready = false; g.over = false; g.chase.reset({ seed: o.seed ?? 12, heat: o.heat ?? 3, top: g.chase.top, mass: 1480 });
    g.traffic.reseed(o.seed ?? 12); g.traffic.fill(g.view());
    g.drops.quietRing = true; if (o.noLoop !== false && g.loop) g.loop.chosen = false;
    if (o.rules) Object.assign(g.chase.rules, o.rules);
    Object.assign(g.pur, { t: 95, heat: o.heat ?? 3, bust: 0, spawnT: 0, free: 5, under: 0 }); g.chase.opened = true; g.copTune();
    g.setCam(o.cam ?? 'chase'); g.setPaused(false);
    g.fastForward(o.lead ?? 8, {}, 0); g.camBlend = 1; window.__st = null;
    if (o.escort) {                                         // the units start close behind, each in a lane that is free there
      const q = g.phys, P = g.path; let n = 0;
      for (const [L, back] of [1, -1, 0, 2, -2].map((x) => P.laneOf(q.d) + x).flatMap((L) => [[L, 16], [L, 30], [L, 44]]).sort((a, b) => a[1] - b[1])) {
        if (n >= o.escort.n || L < 0 || L >= P.lanes || (L === P.laneOf(q.d) && back < 20)) continue;
        const k = T.cops.filter((c) => c.path === P && !c.put && c.s < q.s)[0]; if (!k) break;
        if (T.cars.some((c) => c !== k && c.path === P && (c.lane === L || c.to === L) && Math.abs(c.s - q.s + back) < 11)) continue;
        k.put = 1; n++; k.s = k.ps = q.s - back; k.d = k.pd = P.laneCenter(L); k.lane = k.from = k.to = L; k.t = -1; k.v = q.vx; k.order = { v: q.vx, d: k.d, lat: 3.8 }; k.esc = 1; k.goal = -back; k.gap = 99;
      }
    }
  }, o);
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 60; i++) g.updateCamera(1 / 30); });
}
export const state = (p) => p.evaluate(() => { const g = window.__game, q = g.phys, l = window.__log.splice(0), T = g.traffic; return JSON.stringify({ mph: Math.round(q.vx * 2.237), ln: +((q.d - g.path.laneCenter(0)) / 3.6576).toFixed(1), heat: +g.chase.bar.bar.toFixed(2), hits: g.collisions, over: g.over, combo: g.combo, cops: T.cops.filter((c) => c.path === g.path).map((c) => `${Math.round(c.s - q.s)}/${Math.round(c.d - q.d)}`).join(' '), bust: +g.pur.bust.toFixed(2), off: +window.__gh.seen.off.toFixed(2), road: g.path.label, s: Math.round(q.s), radio: g.chase.radio.id, say: [...document.querySelectorAll('.toast,.notice,[class*=notice]')].map((e) => e.innerText).filter(Boolean).slice(0, 2).join('|'), log: l }); });
export async function shoot(page, o) {
  const step = async (p, f) => { await p.evaluate(([f, src]) => { window.__f = f; eval(src)(f, window.__game); window.__step(); }, [f, `(${o.mark})`]); const r = undefined; if (process.env.PEEK && (f === 40 || f % 200 === 199)) await p.screenshot({ path: `${OUT}/peek-${o.name}-${f}.jpg`, type: 'jpeg', quality: 80 }); if (f % (SEEK ? 30 : 60) === 0) console.log((f / 60).toFixed(1), await state(p)); return r; };
  if (!SEEK) return record(page, { ...o, step, warm: WARM, warmStep: (p) => p.evaluate(() => window.__step()) });
  await page.evaluate(() => { window.__det(); window.__aud = false; window.__game.draw = () => {}; });
  for (let i = 0; i < WARM; i++) { await page.evaluate(() => window.__step()); await tick(page, 1); } for (let f = 0; f < o.seconds * 60; f++) { if ((await step(page, f)) === 'stop') break; await tick(page, 1); }
}

/** while the scene is only being tried or set up: no sound, no notices, no gems written, no result card */
const mute = (page, on) => page.evaluate((on) => { const g = window.__game, dumb = (o) => new Proxy(o, { get: (t, k) => (typeof t[k] === 'function' ? () => undefined : t[k]) }), K = (window.__kept ??= { audio: g.audio, ev: g.ev });
  g.audio = on ? dumb(K.audio) : K.audio; g.ev = on ? dumb(K.ev) : K.ev;
  if (on) { g.drops.finds.take = () => {}; g.endRun = () => { g.over = true; }; } else { delete g.drops.finds.take; delete g.endRun; } }, on);
/** the scene run without pictures or sound, physics only (about a second): how did it go? */
export async function trial(page, o, mark, seconds) {
  await mute(page, true);
  await stage(page, o);
  const r = await page.evaluate(([src, secs, WARM]) => { const g = window.__game, mark = eval(src), h0 = g.collisions; let back = 0, see = 0, first = 0, lead = 0, wob = 0;
    for (let i = 0; i < WARM; i++) { window.__step(); g.time += 1 / 60; } window.__log.length = 0; window.__st = null;
    for (let f = 0; f < secs * 60 && !g.over; f++) { window.__f = f; mark(f, g); window.__step(); g.time += 1 / 60;
      const n = Math.max(-99, ...g.traffic.cops.filter((c) => c.path === g.path && c.s < g.phys.s + 3).map((c) => c.s - g.phys.s));
      if (g.input.c.lookBack && n > -26) back++; if (g.traffic.cops.some((c) => c.path === g.path && c.s - g.phys.s > -5.5 && c.s - g.phys.s < 25 && Math.abs(c.d - g.phys.d) < 9)) see++; if (f < 120 && n > -22) first++; if (n > -26) lead++; wob = Math.max(wob, Math.abs(g.phys.r)); }
    g.input.c.lookBack = false; const S = window.__st ?? { min: 0, near: 0, close: 0 };
    return { min: Math.round(S.min * 2.237), near: S.near, close: +S.close.toFixed(1), back, first, see: +(see / 60).toFixed(1), tail: +(lead / 60).toFixed(1), wob: +wob.toFixed(2), hits: g.collisions - h0, over: !!g.over, end: [+g.phys.s.toFixed(3), +g.phys.d.toFixed(3)].join(), log: window.__log.splice(0) }; }, [`(${mark})`, seconds, WARM]);
  await mute(page, false);
  return r;
}
const WARM = 100;
export const place = (seed) => ({ seed, at: 6000 + (seed * 2700) % 26000 });
/** the first of `seeds` whose scene comes out good twice running in this very page, staged and ready to record; HUNT=1: print them all */
export async function pick(page, seeds, o, mark, seconds, good) {
  await page.evaluate(() => { window.__game.skipIntro?.(); window.__game.fastForward(0.05, {}, 30); }); await tick(page, 6);      // (the intro ends, and its words go, before anything is muted)
  for (const seed of seeds) {
    const a = await trial(page, { ...o, ...place(seed) }, mark, seconds), ok = good(a); if (process.env.HUNT) { console.log(ok ? 'GOOD' : '    ', seed, JSON.stringify(a)); continue; }
    if (!ok) continue; const b = await trial(page, { ...o, ...place(seed) }, mark, seconds); console.log('seed', seed, JSON.stringify(b)); if (!good(b)) continue;
    await mute(page, true); await stage(page, { ...o, ...place(seed) }); await mute(page, false); return seed;
  }
  throw new Error('no good run');
}
