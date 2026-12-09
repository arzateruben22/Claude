// Pursuit pickups proof (2026-12-06, brief owner-refs/briefs/pursuit-pickups-2026-12-06.md): a phone (390 x 844,
// touch, DPR 2) in Pursuit on Retro (Low, the Retro style) and on Ultra (Ultra quality, standard), day, the chase camera
// on I-405 North at 30 m/s. For each look: a pickup put ahead by the game's own placing (pickups.ts placeAhead: the same
// freeway / gore / other-road / busy-lane checks as the schedule), then
//   1 ahead  : about 120 m ahead (the beam) and 2 near: about 45 m ahead,
//   3 taken  : the step it is driven through (the pop, the toast),
//   4 key    : a second later, the round key holding it (and a close crop of the key),
//   5 used   : the key tapped (a real touch tap), the effect measured the way the abilities group measures it
//              (Clear Path: traffic scale 0.65, fewer cars, every car in view kept; Focus Time: the world at 0.70x),
//              then the effect's end and the key hidden again,
//   6 night  : the same look at night, a pickup ahead,
// and the cost: draw calls and triangles with the pickup on screen against the same frame with the pickups' group hidden.
// Usage: node shots.mjs <frozen build dir> [retro|ultra]   (writes the frames and results.json next to this script;
// with a look named, only that look, merged into results.json)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const [dir, only] = process.argv.slice(2);
const OUT = path.dirname(new URL(import.meta.url).pathname);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const LOOKS = [
  { tag: 'retro', settings: { quality: 'low', style: 'retro' }, kind: 'clear' },
  { tag: 'ultra', settings: { quality: 'ultra', style: 'standard' }, kind: 'focus' },
];
const RES = path.join(path.dirname(new URL(import.meta.url).pathname), 'results.json');
const results = existsSync(RES) ? JSON.parse(readFileSync(RES, 'utf8')) : {};
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 900000, polling: 100 }); };
const shot = (page, name, clip) => page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 86, ...(clip ? { clip } : {}) });

// (in the page) keep the run alive and its cops away while the proof drives: no new patrol, no bust
const calm = () => { const g = window.__game; g.pur.spawnT = 99; g.pur.bust = 0; for (const c of [...g.traffic.cops]) g.traffic.cars.splice(g.traffic.cars.indexOf(c), 1); g.traffic.cops.length = 0; };
// (in the page) a pickup of `kind` put `ahead` m in front in your lane or the next (moving on 3 s where the road says no)
function putAhead({ kind, ahead }) {
  const g = window.__game, P = g.pickups;
  g.holdItem(null); P.next = 1e9;
  for (let tries = 0; tries < 12; tries++) {
    window.__calm();
    const mine = g.path.laneOf(g.phys.d), lanes = [mine, mine + 1, mine - 1].filter((l) => l >= 0 && l < g.path.lanes);
    for (const lane of lanes) if (P.placeAhead(g.view(), g.traffic, g.net, kind, ahead, lane)) { g.apLane = lane; return { lane, road: g.path.label, s: Math.round(g.phys.s) }; }
    g.fastForward(3, {}, 30);
  }
  return null;
}
// (in the page) the live pickup's distance ahead along the road, and the draw counts
const status = () => {
  const g = window.__game, k = g.pickups.list.find((p) => p.gone < 0);
  return { ahead: k && k.path === g.path ? Math.round(k.s - g.phys.s) : null, held: g.held, daylight: +g.env.daylight.toFixed(2), calls: g.perf.calls, tris: g.perf.tris };
};

try {
  for (const look of LOOKS.filter((l) => !only || l.tag === only)) {
    const r = (results[look.tag] = {});
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35, start: 'I-405 North', ...look.settings });
    const page = await ctx.newPage(); page.setDefaultTimeout(900000);
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
    await page.locator('.mode-cell.pursuit > [role="radio"]').click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await page.evaluate(`window.__calm = ${calm.toString()}`);
    r.look = await page.evaluate(() => { const g = window.__game; g.paused = true; return { quality: g.settings.quality, style: g.settings.style, mode: g.mode }; });   // (the flag alone: no pause screen over the frames)
    // a few seconds into the run on I-405 North, the chase camera
    await page.evaluate(() => { const g = window.__game; window.__calm(); g.setCam('chase'); g.fastForward(4, {}, 30); });
    // 1 ahead (placed at 150 m, grown in over a second of driving); steps 1-3 again if a car takes it off the road first
    r.tries = 0;
    for (; r.tries < 4; r.tries++) {
    r.placed = await page.evaluate(putAhead, { kind: look.kind, ahead: 150 });
    if (!r.placed) throw new Error(`${look.tag}: no spot for a pickup`);
    await page.evaluate(() => { window.__calm(); window.__game.fastForward(1, {}, 30); });
    await frames(page, 4);
    r.ahead = await page.evaluate(status);
    await shot(page, `${look.tag}-1-ahead`);
    // the cost: the same frame with the pickups' group hidden
    await page.evaluate(() => { window.__game.pickups.group.visible = false; });
    await frames(page, 4);
    r.hidden = await page.evaluate(status);
    await page.evaluate(() => { window.__game.pickups.group.visible = true; });
    // 2 near
    await page.evaluate(() => { const g = window.__game; window.__calm(); const k = g.pickups.list.find((p) => p.gone < 0); let t = 0; while (k && k.gone < 0 && k.s - g.phys.s > 45 && t < 10) { g.fastForward(0.1, {}, 30); t += 0.1; } });
    await frames(page, 4);
    r.near = await page.evaluate(status);
    await shot(page, `${look.tag}-2-near`);
    // 3 taken: driven through, stopped on the step it is in hand
    r.taken = await page.evaluate(() => { const g = window.__game, k = g.pickups.list.at(-1); window.__calm(); let t = 0; while (!g.held && k.gone < 0 && k.log.end === '' && t < 8) { g.fastForward(1 / 60, {}, 30); t += 1 / 60; } return { held: g.held, t: +t.toFixed(2), log: k.log.end, by: k.log.by ?? '' }; });
    if (!r.taken.held) { console.log(look.tag, 'not taken, again:', JSON.stringify(r.taken)); continue; }
    await frames(page, 4);
    await shot(page, `${look.tag}-3-taken`);
    break;
    }
    if (!r.taken.held) throw new Error(`${look.tag}: never taken`);
    // 4 the key holding it
    await page.evaluate(() => { window.__calm(); window.__game.fastForward(1, {}, 30); });
    await frames(page, 4);
    r.key = await page.evaluate(() => { const b = document.querySelector('.hud-ability'), q = b.getBoundingClientRect(); return { hidden: b.hidden, text: b.textContent.trim(), aria: b.getAttribute('aria-label'), abil: b.dataset.abil, box: { x: q.left, y: q.top, w: q.width, h: q.height } }; });
    await shot(page, `${look.tag}-4-key`);
    const k = r.key.box, pad = 70;
    await shot(page, `${look.tag}-4-key-close`, { x: Math.max(0, k.x - pad), y: Math.max(0, k.y - pad), width: Math.min(390 - Math.max(0, k.x - pad), k.w + pad * 2), height: Math.min(844 - Math.max(0, k.y - pad), k.h + pad * 2) });
    // 5 used: a real tap on the key, the drive running
    r.before = await page.evaluate(() => {
      const g = window.__game, p = g.phys, fx = Math.sin(p.psi), fz = Math.cos(p.psi), far = g.traffic.viewAhead * 0.8;
      const seen = g.traffic.cars.filter((c) => { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); return d < 40 || (d < far && (dx * fx + dz * fz) / Math.max(1, d) > 0.5); });
      return { cars: g.traffic.cars.length, seen: seen.map((c) => c.id), scale: g.traffic.scale, world: g.worldScale, held: g.held };
    });
    await page.evaluate(() => { const g = window.__game; g.paused = false; g.last = performance.now(); });
    await page.locator('.hud-ability').tap({ force: true });
    await page.evaluate(() => { window.__game.paused = true; });
    await frames(page, 4);
    r.during = await page.evaluate((seen) => { const g = window.__game, ids = new Set(g.traffic.cars.map((c) => c.id)); g.sendHud(); const b = document.querySelector('.hud-ability');
      return { cars: g.traffic.cars.length, kept: seen.filter((i) => ids.has(i)).length, of: seen.length, scale: g.traffic.scale, world: g.worldScale, held: g.held, last: g.fx.last, keyRing: b.classList.contains('on'), keyHidden: b.hidden }; }, r.before.seen);
    r.before.seen = r.before.seen.length;
    await shot(page, `${look.tag}-5-used`);
    r.after = await page.evaluate(() => { const g = window.__game; window.__calm(); g.fastForward(6.2, {}, 30); g.sendHud(); return { scale: g.traffic.scale, world: g.worldScale, held: g.held, keyHidden: document.querySelector('.hud-ability').hidden }; });
    // 6 night: the same look after dark, a pickup ahead
    await page.evaluate(() => { const g = window.__game; g.updateSettings({ ...g.settings, time: 'night' }); g.env.set('night', g.settings.weather, true); });
    await page.evaluate(() => { window.__calm(); window.__game.fastForward(2, {}, 30); });
    r.nightPlaced = await page.evaluate(putAhead, { kind: 'grip', ahead: 150 });
    await page.evaluate(() => { window.__calm(); window.__game.fastForward(1, {}, 30); });
    await frames(page, 8);
    r.night = await page.evaluate(status);
    await shot(page, `${look.tag}-6-night-ahead`);
    r.errors = errors;
    console.log(look.tag, JSON.stringify(r));
    writeFileSync(RES, JSON.stringify(results, null, 1) + '\n');
    await ctx.close();
  }
} finally { await browser.close(); }
