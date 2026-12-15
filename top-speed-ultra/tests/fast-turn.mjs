// High-speed turning, measured (owner, 2026-12-15: "improve driving physics when going super fast so its easier for
// users to turn"). Needs a build: npm run build. Usage:
//   node tests/fast-turn.mjs dist/artifact.html <car id>          (rossini-gt, oc-hyper, ...)
// For each speed: the car placed on a long straight freeway at that speed, the stick held (full, or TUNE's fraction)
// for 3 s at 90% throttle; prints the speed it ends at, the turning radius and lateral g over the last 1.5 s, and the
// largest body slip angle. TUNE (JSON, optional): [[lock, floor, steer, grip], ...] sets phys.fastTurn when it exists.
// Also prints the freeway mains' tightest-curve radii (min, 10th and 50th percentile) for comparison.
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
  for (const m of net.mains) { const step = m.len / (m.ks.length - 1); let run = 0; for (let i = 0; i < m.ks.length; i++) { run = Math.abs(m.ks[i]) < 2e-4 ? run + step : 0; if (run > 1500) { straight = { m, s: i * step - 1400 }; break; } } if (straight) break; }
  const rows = [];
  const all = [];
  for (const [lock, floor, steer, grip] of tune) {
  if (g.phys.fastTurn) Object.assign(g.phys.fastTurn, { lock, floor, grip }); const rows = [];
  for (const mph of [120, 160, 200, 240]) {
    const v = mph / 2.237;
    g.placeCar(straight.m, straight.s, 1, v);
    let rs = [], vs = [], lat = 0, bmax = 0;
    for (let k = 0; k < 30; k++) { g.fastForward(0.1, { steer: -steer, throttle: 0.9, brake: 0 }); bmax = Math.max(bmax, Math.abs(Math.atan2(g.phys.vy, g.phys.vx)) * 57.3); if (k >= 15) { rs.push(Math.abs(g.phys.r)); vs.push(g.phys.vx); } }
    const r = rs.reduce((a, b) => a + b) / rs.length, vx = vs.reduce((a, b) => a + b) / vs.length;
    rows.push({ mph, endMph: +(vx * 2.237).toFixed(0), R: +(vx / Math.max(r, 1e-4)).toFixed(0), g: +(vx * r / 9.81).toFixed(2), delta: +(g.phys.maxDelta(vx) * 57.3).toFixed(2), slipMax: +bmax.toFixed(1) });
  }
  all.push(`lock ${lock} floor ${floor} grip ${grip} steer ${steer}: ` + rows.map((r) => `${r.mph}->${r.endMph} R${r.R} ${r.g}g slip${r.slipMax}`).join(' | '));
  }
  return { car: g.driving, all, radii: { min: radii[0]?.toFixed(0), p10: radii[Math.floor(radii.length * 0.1)]?.toFixed(0), p50: radii[Math.floor(radii.length * 0.5)]?.toFixed(0) }, rows };
}, JSON.parse(process.env.TUNE ?? "[[0,0,1,0],[0,0,0.5,0]]"));
console.log(out.car); for (const l of out.all) console.log(l);
await browser.close();
