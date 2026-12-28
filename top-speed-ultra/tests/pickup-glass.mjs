// A power-up seen from the driver's seat never fills the windscreen, its pop still shows as you take it, and its glow ends before
// its picture does (no hard edge). A real take: one is placed ahead and driven through, every drawn frame is measured. About 20 s.
//   node tests/pickup-glass.mjs [game.html] [--look=retro|ultra]
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html', ultra = process.argv.includes('--look=ultra');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const page = await (await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true })).newPage();
let bad = 0; const check = (ok, what) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) bad++; };
page.setDefaultTimeout(120000); page.on('pageerror', (e) => check(false, 'page error ' + e));
await page.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: ultra ? 'ultra' : 'low', style: ultra ? 'standard' : 'retro', v: 6, adaptive: false, qualityChosen: true, time: 'day', music: 0 });
await page.goto(pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.locator('.mode-cell.pursuit > [role="radio"]').click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
const r = await page.evaluate(() => {
  const g = window.__game, P = g.pickups, p = g.path; g.skipIntro?.(); cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f));
  const draw = g.draw; let now = performance.now(); const one = (dt, real) => { g.draw = real ? draw : () => {}; now += dt * 1000; g.last = now - dt * 1000; g.frame(now); g.draw = draw; };
  const take = (cam) => { g.setCam(cam); g.held = null; g.traffic.clear(); g.traffic.tick = () => {}; for (let i = 0; i < 8; i++) one(1 / 30, true);
    P.list.length = 0; const s = g.phys.s + 45, at = p.at(s, g.phys.d); P.put('grip', p, s, p.laneOf(g.phys.d), at, 45); const k = P.list[0]; k.born = -9; g.phys.vx = 40;
    const sl = P.slots[0], rows = []; for (let i = 0; i < 90 && P.list.includes(k); i++) { one(1 / 60, true); if (!sl.disc.visible) { rows.push({ wide: 0, gone: k.gone >= 0 }); continue; }
      const v = sl.disc.position.clone().applyMatrix4(g.camera.matrixWorldInverse), e = -v.z, wide = e > 0.3 ? sl.disc.scale.x / e / (Math.tan(g.camera.fov * Math.PI / 360) * g.camera.aspect) : 0; rows.push({ wide: +wide.toFixed(3), eye: +v.length().toFixed(1), gone: k.gone >= 0 }); }
    return { wide: Math.max(...rows.map((q) => q.wide)), taken: P.stats.taken, pop: rows.filter((q) => q.gone && q.wide > 0.02).length, frames: rows.length, far: rows[0].wide }; };
  const n0 = P.stats.taken, seat = take('cockpit'), chase = take('chase'); const im = P.glowMat.grip.map.image, c = document.createElement('canvas'); let side = -1; const d = im.data ?? null;
  const W = im.width, H = im.height; let px = d; if (!px) { c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0); px = x.getImageData(0, 0, W, H).data; }
  for (let j = 0; j < H; j++) side = Math.max(side, px[(j * W) * 4 + 3], px[(j * W + W - 1) * 4 + 3]); for (let i = 0; i < W; i++) side = Math.max(side, px[i * 4 + 3], px[((H - 1) * W + i) * 4 + 3]);
  return { seat, chase, took: [seat.taken - n0, chase.taken - seat.taken], side };
});
console.log(JSON.stringify(r));
check(r.took[0] === 1 && r.took[1] === 1, 'driven through, it is taken (from the seat and from behind)');
check(r.seat.wide <= 0.4, `from the seat it is at most ${Math.round(r.seat.wide * 100)} % of the picture wide (limit 40)`);
check(r.seat.pop > 0, `its pop shows from the seat: ${r.seat.pop} frames of 60 a second at 90 mph`);
check(r.chase.wide > r.chase.far, 'from behind the car it grows as it comes, as ever');
check(r.side === 0, `its glow is gone at the edge of its picture (${r.side} of 255)`);
console.log(bad ? `${bad} failed` : 'all passed'); await browser.close(); process.exit(bad ? 1 : 0);
