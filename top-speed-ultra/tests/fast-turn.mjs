// High-speed turning, measured (owner, 2026-12-15: "improve driving physics when going super fast so its easier for
// users to turn"). Needs a build: npm run build. Usage:
//   node tests/fast-turn.mjs dist/artifact.html <car id>          (rossini-gt, oc-hyper, ...)
// For each speed: the car placed on a long straight freeway at that speed, the stick held (full, or TUNE's fraction)
// for up to 3 s at 90% throttle; prints the speed it ends at, the turning radius and lateral g, and the largest body
// slip angle. TUNE (JSON, optional): [[lock, floor, steer, grip], ...] sets phys.fastTurn when it exists.
// Also prints the freeway mains' tightest-curve radii (min, 10th and 50th percentile) for comparison.
// 2026-12-20: the first version of this test measured the barrier, not the car. A freeway is 15 to 18 m wide: at 1 g
// the car crosses it in 1.3 s, and the old window (the last 1.5 s of 3) was the car grinding along the median barrier
// ("0.16 g, 10 degrees of slip, 200 -> 176 mph"); Free Drive's Light traffic was also on the road. Now: the traffic is
// cleared, the car starts in the lane furthest from the turn, the run stops at the first barrier touch (`wall` s), and
// g and radius are the mean from 0.8 s (the yaw has settled) to the touch. The old window is still printed as `old`
// for the record (it only means something when `wall` is empty).
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const [GAME, CAR] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
await ctx.addInitScript((car) => { localStorage.setItem('tsu.ownerCar', car); localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'off', time: 'day', weather: 'clear', owner: true })); }, CAR);
const page = await ctx.newPage(); page.setDefaultTimeout(300000);
await page.goto(pathToFileURL(GAME).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
await page.locator('text=START RUN').click(); await page.waitForFunction(() => !window.__game.attract, null, { timeout: 120000 });
const out = await page.evaluate((tune) => {
  const g = window.__game, net = g.net;
  // freeway curve radii: each main's tightest 100 m stretch
  const radii = [];
  for (const m of net.mains) { let kmax = 0; for (let i = 0; i < m.ks.length; i++) kmax = Math.max(kmax, Math.abs(m.ks[i])); if (kmax > 0) radii.push(1 / kmax); }
  radii.sort((a, b) => a - b);
  // a long straight
  let straight = null;
  g.setPaused?.(true); g.traffic.level.perKmLane = 0; g.traffic.clear();
  for (const m of net.mains) { if (m.lanes < 4) continue; const step = m.len / (m.ks.length - 1); let run = 0; for (let i = 0; i < m.ks.length; i++) { run = Math.abs(m.ks[i]) < 2e-4 ? run + step : 0; if (run > 1500) { straight = { m, s: i * step - 1400 }; break; } } if (straight) break; }
  const rows = [];
  const all = [];
  for (const [lock, floor, steer, grip] of tune) {
  if (g.phys.fastTurn) Object.assign(g.phys.fastTurn, { lock, floor, grip }); const rows = [];
  for (const mph of [120, 160, 200, 240]) {
    const v = mph / 2.237;
    g.traffic.clear();
    g.placeCar(straight.m, straight.s, straight.m.lanes - 1, v);            // the lane furthest from a left turn
    let rs = [], vs = [], ro = [], vo = [], bmax = 0, wall = -1;
    for (let k = 0; k < 360; k++) {                                         // one physics step at a time: a barrier touch inside a longer step goes unseen
      g.fastForward(1 / 120, { steer: -steer, throttle: 0.9, brake: 0 });
      if (wall < 0 && g.phys.grinding) wall = (k + 1) / 120;
      if (wall < 0) { bmax = Math.max(bmax, Math.abs(Math.atan2(g.phys.vy, g.phys.vx)) * 57.3); if (k >= 96) { rs.push(Math.abs(g.phys.r)); vs.push(g.phys.vx); } }
      if (k >= 180) { ro.push(Math.abs(g.phys.r)); vo.push(g.phys.vx); }
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const r = mean(rs), vx = mean(vs) || v, r0 = mean(ro), v0 = mean(vo);
    rows.push({ mph, endMph: +(vx * 2.237).toFixed(0), R: rs.length ? +(vx / Math.max(r, 1e-4)).toFixed(0) : '-', g: rs.length ? +(vx * r / 9.81).toFixed(2) : '-', delta: +(g.phys.maxDelta(vx) * 57.3).toFixed(2), slipMax: +bmax.toFixed(1),
      wall: wall < 0 ? '' : wall.toFixed(2), old: `${(v0 * 2.237).toFixed(0)}mph R${(v0 / Math.max(r0, 1e-4)).toFixed(0)} ${(v0 * r0 / 9.81).toFixed(2)}g` });
  }
  all.push(`lock ${lock} floor ${floor} grip ${grip} steer ${steer}: ` + rows.map((r) => `${r.mph}->${r.endMph} R${r.R} ${r.g}g slip${r.slipMax}${r.wall ? ` wall@${r.wall}s` : ''} (old window: ${r.old})`).join(' | '));
  }
  return { car: g.driving, all, radii: { min: radii[0]?.toFixed(0), p10: radii[Math.floor(radii.length * 0.1)]?.toFixed(0), p50: radii[Math.floor(radii.length * 0.5)]?.toFixed(0) }, rows };
}, JSON.parse(process.env.TUNE ?? "[[0,0,1,0],[0,0,0.5,0]]"));
console.log(out.car); for (const l of out.all) console.log(l);
await browser.close();
