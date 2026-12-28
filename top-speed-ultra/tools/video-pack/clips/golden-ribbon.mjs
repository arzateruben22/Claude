// The Golden Ribbon, one ride in two clips (part F). A script sets up a Pursuit run at Heat 5 at night on I-405 with the ribbon ahead, the
// game's own autopilot drives up to its foot, and up there a small script steers from lane to lane along the gems.
//   node clips/golden-ribbon-1.mjs   the peel, the climb, the loop, the corkscrew
//   node clips/golden-ribbon-2.mjs   the tower, the slow-motion flight, the dive, the landing (the same ride, not drawn until its start)
//   node clips/golden-ribbon.mjs     no picture: the ride's timeline, in frames
import { open, menuUp, begin, record, tick } from '../lib.mjs';
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
async function ride({ name, warm = 20, seconds = 18, cams = [], dry = 0 }) {
  const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: (warm + (dry || seconds * 60)) / 60 + 2, settings: { time: 'night' } });
  try {
    await menuUp(page); log('menu'); await begin(page, 'Pursuit'); log('driving');
    await page.evaluate(async () => {
      const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(7);
      g.drops.quietRing = true; g.endRun = () => {};
      g.setCam('chase'); g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; g.traffic.reseed(12); g.traffic.fill(g.view());
      Object.assign(g.pur, { t: 95, heat: 5, bust: 0, spawnT: 0, free: 99, under: 0 }); g.chase.setHeat(5); g.copTune(); g.chase.rules.waves = g.chase.rules.jets = false;
      const sweeps = [['climb', 0.55, 5, 0, 1], ['loop', 0.14, 4, 1, 0], ['loop', 0.6, 4, 0, -1], ['link', 0.3, 3, -1, 0], ['cork', 0.16, 4, 0, 1], ['cork', 0.62, 4, 1, 0], ['spiral', 0.1, 4, 0, -1], ['spiral', 0.55, 4, -1, 0], ['gap', 0.2, 3, 0, 0], ['dive', 0.24, 5, 0, 0]];
      const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
      window.__lane = (l) => { const L = g.loop.laid; let u = 0; for (const [k, a, n, u0, u1] of sweeps) { const at = L.where(k, a); if (l >= at - 60) u = u0 + (u1 - u0) * ease((l - at) / ((n - 1) * 27)); } return u * 3.3; };
      g.input.update = () => {
        const c = g.input.c, L = g.loop; c.handbrake = false;
        if (L.riding) { const e = window.__lane(L.l + L.v * 0.12) - L.u; c.throttle = 1; c.brake = 0; c.steer = Math.abs(e) < 0.12 ? 0 : Math.max(-0.8, Math.min(0.8, e * 0.55)); return; }
        g.autopilot(c, L.mode === 'gone' ? Math.max(75, g.phys.vx - 1) : 72);
      };
      g.setPaused(false); g.fastForward(4, {}, 72);
      const n = g.frames; void n; for (let i = 0; i < 400 && g.roads.pending(g.phys.x, g.phys.z) > 0; i++) { g.stream(4); await new Promise((r) => setTimeout(r, 0)); }
    });
    const state = (p) => p.evaluate(() => { const g = window.__game, L = g.loop, at = L.laid && L.mode === 'ride' ? ['foot', 'climb', 'loop', 'link', 'cork', 'join', 'spiral', 'kick', 'gap', 'dive', 'out'].filter((k) => L.l >= L.laid.where(k, 0)).pop() : ''; return { mode: L.mode, at, x: at ? +((L.l - L.laid.where(at, 0)) / (L.laid.where(at, 1) - L.laid.where(at, 0))).toFixed(2) : null, t: +L.t.toFixed(1), foot: L.laid && L.mode === 'live' ? Math.round(L.laid.s0 - g.phys.s) : null, mph: Math.round(g.phys.vx * 2.237), gems: L.gold + L.silver, u: +L.u.toFixed(1), heat: g.pur.heat, hits: g.collisions, over: g.over, cops: g.traffic.cops.length, log: L.log.at(-1)?.end + ' ' + L.log.at(-1)?.gold }; });
    const start = (p) => p.evaluate(() => { if (!window.__game.loopNow(520)) throw Error('no room for the ribbon'); });
    const still = (p, on) => p.evaluate((on) => { const g = window.__game; g.__draw ??= g.draw; g.draw = on ? () => {} : g.__draw; }, on);
    if (dry) {
      await still(page, true); await page.evaluate(() => { window.__det(); window.__aud = true; }); await start(page); let was = '';
      for (let i = 0; i < dry; i++) { await tick(page); const s = await state(page); if (s.mode + s.at !== was || i % 60 === 0) { was = s.mode + s.at; log(i + 1, JSON.stringify(s)); } }
    } else {
      // (sound from the ribbon's first frame, so its music is where it belongs)
      await record(page, { name, seconds, warm, warmStep: async (p, i) => { if (i === 0) await start(p); if (i === 301) { const s = await p.evaluate(() => window.__game.score); log('score', s); if (Math.abs(s - SCORE) > 2) throw Error('another ride'); } if (i === 0 && warm > 60) await still(p, true); if (warm > 60 && i === warm - 30) { await still(p, false); await p.evaluate(async () => { const g = window.__game; for (let i = 0; i < 400 && g.roads.pending(g.phys.x, g.phys.z) > 0; i++) g.stream(4); }); } },
        step: async (p, f) => {
          const c = cams.find((c) => c[0] === f); if (c) await p.evaluate((c) => window.__game.setCam(c, true), c[1]);
          if (f % 60 === 0) log(f, JSON.stringify(await state(p)));
        } });
    }
    log('page errors', errors.length, errors[0] ?? '');
  } finally { await browser.close(); }
}
// (both clips must be the same ride, to the score on the display; now and then a start comes out different: then it is started again)
const SCORE = 2255.38;
export async function ribbon(o) { for (let i = 0; ; i++) try { return await ride(o); } catch (e) { if (e.message !== 'another ride' || i > 5) throw e; log('again'); } }
if (process.argv[1]?.endsWith('/golden-ribbon.mjs')) await ribbon({ dry: 2400 });
