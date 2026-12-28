// The first time each power-up is picked up in Pursuit, its icon and a few words say what it does; never again after that
// (src/ui/powerTips.ts; owner, 2026-12-23).
//   node tests/power-tips.mjs [dist/top-speed-ultra.html] [--shots=<dir>]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const FILE = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html'), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args })), errors = [];
const WORDS = { clear: 'Clear Path · Tap it: traffic moves over', focus: 'Focus Time · Tap it: the world slows down', grip: 'Locked In · Tap it: extra grip',
  nitro: 'Nitro · A burst of speed, right away', pilot: 'Autopilot · It drives. Push hard to take over', loop: 'Loop track · Steer to grab the gems' };
const open = async (width, height) => {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { window.__kept = !!localStorage.getItem('tsu.profile'); if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', qualityChosen: true, v: 6, adaptive: false, graphicsCheck: 'done' })); });
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(FILE).href); await drive(page); return page;
};
const drive = async (page) => {
  await page.waitForFunction(() => window.__game?.net && window.__game.inAttract && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 });
  await page.evaluate(async () => { const g = window.__game; await g.start('survival', g.settings.start, 'medium'); g.setPaused(false); g.floorRule = false; g.bests.forgiveUntil = 1e9; Object.assign(g.pur, { spawnT: 99 }); });
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loading-screen,.loadbar'), null, { polling: 300 });
  await page.waitForTimeout(500);
};
/** take one, by the game's own hand: the three off the road by driving through them, the rest by what the game does as each is taken */
const take = (page, id) => page.evaluate((id) => {
  const g = window.__game, P = g.pickups, T = g.traffic; window.__notices.clear();
  g.bests.forgiveUntil = 1e9; g.pur.bust = 0;
  if (id === 'nitro') { g.chaseEvent('nitro', ''); return true; }
  if (id === 'pilot') { g.dropEvent('take', 0); g.dropEvent('hand', 0); return true; }
  if (id === 'loop') { const on = g.loop.on; g.ev.power('loop'); return !!on; }
  g.setPaused(true); const m = g.findMain('I-405 North'); let s = m.len * 0.3; while (P.byJunction(m, s + 60) || P.byJunction(m, s + 120)) s += 50;
  g.placeCar(m, s, 1, 30); g.holdItem(null); P.reset(true, 3); P.next = 1e9; g.pur.spawnT = 99;
  for (let k = 0; k < 4 && !g.held; k++) { T.clearAround(g.phys.x, g.phys.z, 500); g.apLane = 1; P.placeAhead(g.view(), T, g.net, id, 60 + 20 * k, 1); for (let t = 0; t < 6 && !g.held; t += 0.25) g.fastForward(0.25, {}, 30); }
  g.setPaused(false); return g.held === id;
}, id);
const shown = (page) => page.evaluate(() => { const n = window.__notices.current, e = document.querySelector('.notice[data-icon]'), b = e?.getBoundingClientRect(); return { text: n?.icon ? n.text : null, svg: !!e?.querySelector('.notice-ico svg path'), box: b && [b.left, b.top, b.right, b.bottom].map(Math.round), vw: innerWidth, vh: innerHeight,
  size: e && Math.min(...[...e.querySelectorAll('b, .notice-detail')].map((x) => parseFloat(getComputedStyle(x).fontSize))),
  over: b && [...document.querySelectorAll('.hud-ability, .touch button, .touch [data-pad], .hud-heat, .hud-main')].filter((k) => { const r = k.getBoundingClientRect(); return r.width && getComputedStyle(k).visibility !== 'hidden' && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1; }).map((k) => k.className) }; });
const waitTip = (page) => page.waitForFunction(() => document.querySelector('.notice[data-icon]'), null, { timeout: 8000, polling: 50 });
try {
  await Promise.all([[390, 844], [844, 390]].map(async ([w, h]) => {
    const page = await open(w, h), at = `${w}x${h}`;
    // the heat box has its corner to itself, from a chase's first second: no map, compass or sky camera over it
    for (const corner of ['map', 'sky']) {
      await page.evaluate((corner) => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== corner; i++) g.cycleCorner(); g.sendHud(); }, corner); await page.waitForTimeout(250);
      const on = await page.evaluate(() => { const h = document.querySelector('.hud-heat').getBoundingClientRect(); return { heat: h.width, corner: window.__game.settings.corner, over: [...document.querySelectorAll('.corner, .hud-compass, .tbar')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < h.right - 1 && r.right > h.left + 1 && r.top < h.bottom - 1 && r.bottom > h.top + 1; }).map((e) => e.className) }; });
      assert.ok(on.heat > 60 && on.corner === corner, JSON.stringify(on)); assert.deepEqual(on.over, [], `${at}: over the heat box with ${corner}`);
    }
    for (const id of Object.keys(WORDS)) {
      assert.ok(await take(page, id), `${at} ${id}: taken`); await waitTip(page); await page.waitForTimeout(350);
      const r = await shown(page);
      assert.equal(r.text, WORDS[id], `${at} ${id}`); assert.ok(r.svg && r.size >= 12, `${at} ${id}: its icon, words 12 px or larger ${JSON.stringify(r)}`);
      assert.ok(r.box[0] >= 0 && r.box[2] <= r.vw && r.box[1] >= 0 && r.box[3] <= r.vh, `${at} ${id}: on the screen ${r.box}`); assert.deepEqual(r.over, [], `${at} ${id}: clear of the controls`);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${at}-${id}.png`) });
      console.log(`  ${at} ${id}: "${r.text}" at ${r.box}`);
    }
    for (const id of Object.keys(WORDS)) { await take(page, id); await page.waitForTimeout(250); assert.equal((await shown(page)).text, null, `${at} ${id}: once only`); }
    if (w === 390) {
      // (headless Chromium sometimes hands a reloaded file:// page an empty storage, the profile gone with everything else: on v116 too, and never over http, 2026-12-27.
      // That is the browser's loss, not the tip's, so the step starts over; the tip's note missing while the profile is there still fails)
      for (let k = 1; ; k++) {
        await page.reload(); const kept = await page.evaluate(() => window.__kept); await drive(page); await take(page, 'nitro'); await page.waitForTimeout(300);
        if (kept) break;
        assert.ok(k < 4, 'the browser lost its whole storage at four reloads in a row'); console.log(`  the browser lost its whole storage at reload ${k}: again`); await waitTip(page);   // (said again, and noted, before the next reload)
      }
      assert.equal((await shown(page)).text, null, 'not after a reload either');
      // one swept away before it was seen comes back the next time
      await page.evaluate(() => localStorage.removeItem('tsu.powerups.seen')); await page.reload(); await drive(page);
      await page.evaluate(() => { const g = window.__game; g.ev.power('nitro'); window.__notices.clear(); }); await page.waitForTimeout(200); assert.equal((await shown(page)).text, null);
      await take(page, 'nitro'); await waitTip(page); assert.equal((await shown(page)).text, WORDS.nitro, 'unread, so said the next time');
    }
  }));
  assert.deepEqual(errors, []); console.log('PASS power-tips');
} finally { await browser.close(); }
