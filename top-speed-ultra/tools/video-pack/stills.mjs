// GAME_HTML=<build> VPACK_OUT=<folder> node stills.mjs <prefix> [names]: the same places in any build at 1920x1080, for before-and-after pictures.
// The same road, hour, car, camera and traffic seed each time; only the build differs. Uses hooks that v96 has too.
import { open, menuUp, begin, tick, tap, OUT, GAME } from './lib.mjs';
const prefix = process.argv[2] ?? 'now', only = process.argv[3]?.split(','), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', prefix, ...a);
const want = (n) => !only || only.some((o) => n.startsWith(o));
const shot = async (page, n) => { await page.screenshot({ path: `${OUT}/${prefix}_${n}.jpg`, type: 'jpeg', quality: 93 }); log(n); };
// the road round the car made and the page calm: steps without drawing, then a few drawn frames
const settle = async (page, n = 40) => { const draw = (on) => page.evaluate((on) => { const g = window.__game; g.__draw ??= g.draw; g.draw = on ? g.__draw : () => {}; }, on), t = Date.now();
  await draw(false); for (let i = 0; i < 400 && Date.now() - t < 60000; i++) { await tick(page, 1); if (i >= n && await page.evaluate(() => { const g = window.__game, p = g.phys; return !g.roads?.pending || g.roads.pending(p.x, p.z) === 0; })) break; if (i > n) await page.waitForTimeout(40); }
  await draw(true); await tick(page, 6); };
let errors = 0;
async function drive(mode, o, shots) {
  const s = await open(GAME, { car: o.car, seed: 7, sound: false, settings: { time: o.time, start: o.start ?? 'I-405 North', ...(o.settings ?? {}) } }), { page } = s;
  await menuUp(page); await begin(page, mode);
  for (const x of shots) { if (!want(x.name)) continue;
    await page.evaluate((x) => { const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(5);
      if (x.spot) { const q = g.city.graph.locate(x.spot[0], x.spot[1], x.spot[2]); g.placeCar(q.path, Math.max(2, q.s), q.path.laneOf(q.d), x.v); } else if (x.road) g.placeCar(g.findMain(x.road), x.s, x.lane, x.v);
      g.stream?.(25); g.traffic.reseed?.(12); if (!x.spot) g.traffic.fill?.(g.view()); if (x.heat && g.pur) { g.pur.heat = x.heat; g.pur.t = 20 * x.heat; g.pur.bust = 0; g.chase?.setHeat?.(x.heat); g.copTune?.(); }
      g.setCam(x.cam); g.camBlend = 1; g.setPaused(false); g.input.update = () => { const c = g.input.c; c.handbrake = false; if (x.v) g.autopilot(c, x.v); };
      if (x.v) g.fastForward(x.ff ?? 3, {}, x.v); }, x);
    await settle(page, 40); await shot(page, x.name); }
  errors += s.errors.length; if (s.errors.length) log('ERRORS', s.errors.slice(0, 3)); await s.browser.close();
}
const jobs = {
  menu: async () => { const s = await open(GAME, { car: 'rossini-scarlatta', sound: false, settings: { time: 'sunset' } }), { page } = s; await menuUp(page); await page.waitForTimeout(5000); await shot(page, '1-menu'); errors += s.errors.length; await s.browser.close(); },
  garage: async () => { const s = await open(GAME, { sound: false, settings: { time: 'sunset', owner: false } }), { page } = s; await menuUp(page);
    log('garage', await tap(page, 'text=^garage')); await page.waitForTimeout(6000); await shot(page, '2-garage'); errors += s.errors.length; await s.browser.close(); },
  freeway: () => drive('Free Drive', { car: 'rossini-gt', time: 'sunset' }, [{ name: '3-freeway-sunset', road: 'I-405 North', s: 5200, lane: 2, v: 55, cam: 'chase' }, { name: '4-freeway-seat', road: 'I-405 North', s: 5200, lane: 2, v: 55, cam: 'cockpit' }]),
  pursuit: () => drive('Pursuit', { car: 'oc-hyper', time: 'night' }, [{ name: '5-pursuit-night', road: 'I-405 North', s: 5200, lane: 2, v: 62, cam: 'chase', heat: 3, ff: 6 }]),
  street: () => drive('Free Drive', { car: 'rossini-scarlatta', time: 'night', start: 'Anaheim: Harbor Blvd' }, [{ name: '6-anaheim-night', spot: [-7716, -12917, 1.85], v: 0, cam: 'chase' }, { name: '7-anaheim-night-seat', spot: [-7716, -12917, 1.85], v: 0, cam: 'cockpit' }]),
  day: () => drive('Free Drive', { car: 'rossini-scarlatta', time: 'day', start: 'Anaheim: Harbor Blvd' }, [{ name: '8-anaheim-day', spot: [-7716, -12917, 1.85], v: 0, cam: 'chase' }]),
};
const N = { menu: ['1'], garage: ['2'], freeway: ['3', '4'], pursuit: ['5'], street: ['6', '7'], day: ['8'] };
for (const [k, f] of Object.entries(jobs)) if (N[k].some((n) => !only || only.includes(n))) try { await f(); } catch (e) { errors++; log(k, 'FAILED', String(e).slice(0, 300)); }
log('done, errors', errors);
