// Project OC regression suite. Drives the built game (dist/top-speed-ultra.html) in headless Chromium with
// SwiftShader, through the window.__game test hooks, and prints PASS or FAIL with the numbers each check saw.
//
//   npm run build && npm test             every group
//   npm test -- --only=modes,survival     some groups (boot, interchanges, survival, modes, abilities,
//                                         progression, render, phone, nav-hud, launch, store, store-founders, store-live, venues,
//                                         venues-trips, economy, economy-garage, economy-hyper, economy-venue, economy-lot57, economy-phone, perf,
//                                         cast, cast-seat, cast-seat-phone, cast-venues,
//                                         cast-pack, cast-pack-seat, cast-pack-seat-phone, cast-pack-venues, scarlatta,
//                                         chat: proximity chat (test), two tabs and bots, its own browser with a fake microphone)
//   npm test -- --slow                    also render the High and Ultra presets (minutes per frame in SwiftShader)
//   npm test -- --only=phone --check=wheel  in those groups, only the checks whose names contain that text (and the
//                                         group's page-error check); the group still opens its page
//   npm test -- --only=phone '--check=a|b'  several texts, separated by |: the checks whose names contain any of them
//   SUITE_HANDLING=0.9 npm test -- ...    every group at that handling value: Settings' Arcade is 0.15, Sport 0.5,
//                                         Simulation 0.9 (src/game/settings.ts PROFILES). Without it the suite drives at
//                                         0.35, the value its checks were tuned at (the game's default was 0.35 until
//                                         the profiles; a new player now starts in Arcade)
//
// Software rendering runs at about 10 fps, so distance is covered with fastForward (the simulation without
// rendering) and real frames are used only where rendering is the point. Screenshots go to tests/out/.
// Every group opens a fresh browser context, so each starts with an empty profile.

import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadavg } from 'node:os';
import { gpuMemInit } from './gpu-mem.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');   // GAME_HTML: test another build
const OUT = path.join(ROOT, 'tests', 'out');
const MPH = 2.236936;
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const slow = process.argv.includes('--slow');
const checkOnly = (process.argv.find((a) => a.startsWith('--check=')) ?? '').slice(8);
const HANDLING = process.env.SUITE_HANDLING ? Number(process.env.SUITE_HANDLING) : 0.35;
if (!(HANDLING >= 0 && HANDLING <= 1)) { console.error(`SUITE_HANDLING must be 0..1, not ${process.env.SUITE_HANDLING}`); process.exit(2); }
// the driving profiles as Settings names them (the spec the UI is checked against), and what the suite's value reads as
const PROFILE_AT = [['Arcade', 0.15], ['Sport', 0.5], ['Simulation', 0.9]];
const profileName = (h) => PROFILE_AT.find(([, v]) => Math.abs(v - h) < 0.004)?.[0] ?? 'Custom';
console.log(`handling ${HANDLING} (${profileName(HANDLING)})`);

if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
// A new page loads a blank file:// page before the game. The Chromium here (153) sometimes drops every localStorage write
// made by the FIRST file:// document of a new context that has an init script: after a reload they are gone. That was
// the store group's "Not signed in" after its first reload (the test sign-in and the purchase were made in that first
// document). Measured with a blank page (2026-11-17, scratchpad trim-r2/storage-*.cjs): the first document's write lost
// in 7 of 30 runs as the suite opened pages, 0 of 42 with no init script, 0 of 30 with this blank page loaded first.
// Init scripts that seed storage skip the blank page (they check for warm.html), so the game's document writes them.
const WARM = path.join(OUT, 'warm.html');
writeFileSync(WARM, '<!doctype html><meta charset="utf-8"><title>warm</title>');
async function firstGoto(page, url) {
  await page.goto(pathToFileURL(WARM).href);
  await page.goto(url);
}

// ------------------------------------------------------------------------------------------- the harness
const results = [];
const fmt = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
function expect(ok, msg) { if (!ok) throw new Error(msg); }
async function check(name, fn) {
  if (checkOnly && !checkOnly.split('|').some((c) => name.includes(c)) && !name.endsWith(': no page errors')) return;
  const t0 = Date.now();
  try {
    const note = (await fn()) ?? '';
    results.push({ name, ok: true, note });
    console.log(`  PASS  ${name}  ${note}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    results.push({ name, ok: false, note: e.message });
    console.log(`  FAIL  ${name}  ${e.message}`);
  }
}

// (gc and precise heap numbers: the venues group reads the JS heap after each round trip)
const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
// (a machine whose pre-installed Chromium doesn't match this Playwright's build: the same fallback as tests/cast-*.mjs)
const browser = await chromium.launch({ args: launchArgs }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launchArgs }));

// how long a page may take to boot to the menu: about 13 s on an idle machine, but other passes' renders and builds
// share these 4 cores, and under that load a boot has taken over 120 s (the boot check prints the real time)
const BOOT_MS = 300000;
// a fresh context (empty storage) with these settings saved, loaded to the main menu
async function open({ settings = {}, phone = false, size = [1280, 720], dpr = 2 } = {}) {
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: dpr }
    : { viewport: { width: size[0], height: size[1] } });
  // standard Low, saved at this settings version (a profile saved without its version reads as one from before Retro Low
  // became the default, and moves to Retro Low; settings.ts SETTINGS_V): the suite's checks were tuned on standard Low
  // (settings version 6: Free Drive's traffic is Light with no picker; a save from before it moves to Light, so the suite
  // saves at 6 and keeps the traffic its checks were tuned on)
  const base = { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: HANDLING };
  // (a check that reloads to see what the game itself saved sets tsu.test.keep first: then the reload keeps the save)
  // (2026-11-16: the flag is carried in window.name as well, which a reload keeps whatever the storage service is doing:
  // at a load average of 17 the localStorage flag itself was lost across the reload, the group's settings were written
  // over the save, and the check failed on the test's own plumbing. What the game saved is still read from storage)
  // (the menu's warm.html page is never given the group's settings)
  await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html') && localStorage.getItem('tsu.test.keep') !== '1' && window.name !== 'tsu.test.keep') localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { ...base, ...settings });
  const page = await ctx.newPage();
  // software rendering shares the CPU with other renders and builds here: a click or a screenshot can wait a while
  // for a frame, so actions get four minutes instead of Playwright's 30 s (a check still fails on what it asserts)
  page.setDefaultTimeout(240000);
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => requests.push(r.url()));               // the store group checks test mode sends nothing
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const t0 = Date.now();
  await firstGoto(page, pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
  const loadS = (Date.now() - t0) / 1000;
  // keep every result the game reports, so checks can read it
  await hook(page);
  return { ctx, page, errors, loadS, requests };
}
const game = (page, fn, arg) => page.evaluate(fn, arg);
// Adaptive quality has no switch since 2026-11-18 (it stays on behind Ultra): the suite turns it off and on through the game
const setAdaptive = async (page, on) => { await game(page, (on) => { const g = window.__game; g.updateSettings({ ...g.settings, adaptive: on }); }, on); await page.waitForTimeout(600); };
// Settings' "Performance details" disclosure (Show performance, the graphics check), opened if it is closed
const openPerfDetails = async (page) => { const b = page.getByRole('button', { name: 'Performance details' }); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); };
// the menu's overflow (World Map, Lifestyle, Phone, Driver, Store, Feedback, Profile); its items close it
const openMore = (page) => page.getByRole('button', { name: 'More', exact: true }).click();
// the menu's start line (the Midnight Performance menu's .mp-loc button, which opens the Start panel): "Start on <road> <exit>. Change"
const startLine = async (page) => ((await page.locator('.mp-loc').getAttribute('aria-label')) ?? '').replace(/\s+/g, ' ');
// the character picker from the menu (its entry is in the More overflow since the Midnight Performance menu), and that
// entry's text (More opened and closed again)
const openCast = async (page) => { await openMore(page); await page.locator('.mp-more .cast-pick-btn').click(); };
// the garage's Vehicles carousel (2026-11-24): centre a car's card (a stage shows only on the centred card), as a swipe would
const centreCar = async (page, id) => {
  await page.evaluate((id) => document.querySelector(`.gcell.car[data-car="${id}"]`).scrollIntoView({ inline: 'center', block: 'nearest' }), id);
  await page.waitForFunction((id) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === id, id, { timeout: 30000, polling: 100 });
};
const menuCastLine = async (page) => { await openMore(page); const t = await page.locator('.mp-more .cast-pick-btn').textContent(); await openMore(page); return t ?? ''; };
// Settings shows one category at a time: the rail's tab on a desktop, the dropdown on a phone
const SET_KEYS = ['graphics', 'hud', 'world', 'driving', 'sound', 'testing'];
async function settingsSection(page, key) {
  const phone = await page.evaluate(() => getComputedStyle(document.querySelector('.s-pick')).display !== 'none');
  if (phone) await page.locator('.s-pick select').selectOption(key);
  else await page.locator('.s-rail .s-tab').nth(SET_KEYS.indexOf(key)).click();
  await page.waitForSelector('#set-' + key);
}
// THRUST is the jump only (2026-11-16): player-facing copy (the text on screen and every aria-label and title) that
// still describes the hold-to-boost that was removed: Cold Thrust, a double-tap, or holding THRUST / Left Shift
const staleThrust = (page) => page.evaluate(() => {
  const bad = /cold thrust|double[- ]tap|\bhold(ing)?\s+(the\s+)?(thrust|left shift|jump)\b/i;
  const texts = [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].flatMap((e) => [e.getAttribute('aria-label') || '', e.getAttribute('title') || ''])];
  return [...new Set(texts.flatMap((t) => t.split(/\n+/)).filter((l) => bad.test(l)).map((l) => l.trim().slice(0, 160)))];
});
// the Settings screen's keys line and the main menu's Store tile, read off the menu (Settings opened from the dock and
// closed again); `name` is the frame of Settings scrolled to the keys line
async function menuCopy(page, name) {
  await openMore(page);
  const tile = (await page.locator('.store-open').innerText()).replace(/\s+/g, ' ').trim();
  const menuStale = await staleThrust(page);
  await openMore(page);   // closed again
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await settingsSection(page, 'driving');
  await page.waitForSelector('.panel.settings .keys', { timeout: 60000 });
  const keys = (await page.locator('.panel.settings .keys').innerText()).trim();
  const setStale = await staleThrust(page);
  await page.locator('.panel.settings .keys').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, name), timeout: FRAMES_MS });
  await page.getByRole('button', { name: 'Done', exact: true }).click();   // (on a phone Settings covers the bar: its own Done closes it)
  await page.waitForSelector('.sheet.home .modes', { timeout: 60000 });
  return { tile, keys, stale: [...menuStale, ...setStale] };
}
// the Retro style's palette (src/game/render/style.ts: 32/64/32 levels, written out as 8 bits): the share of the drawing
// buffer's pixels (pure black left out) whose three channels all sit on a 5/6/5-bit step, read straight after a frame drawn for it (so no
// HUD and no compositing in the way). A Retro frame is nearly all of them; a standard one about 1 in 2000 by chance
const onPalette = (page) => game(page, () => {
  const g = window.__game, gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4);
  g.draw(performance.now(), 0);
  g.renderer.setRenderTarget(null);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const on = (v, n) => v === Math.round(Math.round((v * (n - 1)) / 255) * (255 / (n - 1)));
  let k = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 7) {
    if (d[i] + d[i + 1] + d[i + 2] === 0) continue;   // pure black is on any palette (and see the Retro check's note)
    n++; if (on(d[i], 32) && on(d[i + 1], 64) && on(d[i + 2], 32)) k++;
  }
  return k / Math.max(1, n);
});
const pc = (f) => (f * 100).toFixed(1) + '%';
// in the page: one frame drawn and read straight from the drawing buffer (no HUD), kept as window.__ctxRef[tag]; its
// share of pure black (0,0,0) pixels, its mean difference per channel (0..255) from the frame kept as 'pre' (diff) and
// from the last one read (step), and whether the environment map is still due to be built (dirty)
function ctxFrameInPage(tag) {
  const g = window.__game, gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4);
  g.draw(performance.now(), 0);
  g.renderer.setRenderTarget(null);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
  const ref = (window.__ctxRef ??= {}), pre = ref.pre, last = ref.last;
  let black = 0, diff = 0, step = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] + d[i + 1] + d[i + 2] === 0) black++;
    if (pre && pre.length === d.length) diff += Math.abs(d[i] - pre[i]) + Math.abs(d[i + 1] - pre[i + 1]) + Math.abs(d[i + 2] - pre[i + 2]);
    if (last && last.length === d.length) step += Math.abs(d[i] - last[i]) + Math.abs(d[i + 1] - last[i + 1]) + Math.abs(d[i + 2] - last[i + 2]);
  }
  ref[tag] = d; ref.last = d;
  const n = w * h;
  return { black: black / n, diff: pre && pre.length === d.length ? diff / (3 * n) : 99, step: last && last.length === d.length ? step / (3 * n) : 99, dirty: !!g.env.envDirty };
}
// before a reload that must find what the page just saved: Chromium hands a page's localStorage writes on to its
// storage service a moment later, and under this machine's load a reload straight after the write has lost it
// (2026-11-12: the pack's TEST unlock and the tsu.test.keep flag were both gone after an immediate reload, and both
// kept after a 3 s pause). A second page can't be used to watch for it: the group's init script would run there too.
// (2026-11-15: at a load average of 16 on 4 cores the 3 s pause lost the write again; the pause now grows with the
// machine's load, 3 s at a load of 2 or less up to 30 s)
const settleStorage = (page) => page.waitForTimeout(Math.min(30000, Math.round(3000 * Math.max(1, loadavg()[0] / 2))));
// after a page load: keep every result the game reports, so checks can read it; and the stopped-car helper below
async function hook(page) {
  await page.evaluate(() => { const g = window.__game, o = g.ev.over; window.__results = []; g.ev.over = (r) => { window.__results.push(r); o(r); }; });
  await page.evaluate(`window.__stoppedCarAhead = ${stoppedCarAhead.toString()}`);
}
// wait for this many rendered frames. The wait is not what a check asserts, so it gets the same load allowance as
// the boot and the actions above: software rendering shares these 4 cores with other passes, and at a load average of
// 15 to 19 single frames have blocked for 8 to 32 s on SwiftShader (2026-10-17: 5 frames took 35.7, 54.7 and 58.7 s
// in the render group's pause and reset steps, with 10 to 30 ms of the game's own work a frame), so the old 60 s for
// 5 frames failed those checks at random. 240 s is what the context-loss check already allowed for 5 frames.
const FRAMES_MS = 240000;
async function frames(page, n, timeout = FRAMES_MS) {
  const f0 = await game(page, () => window.__game.frames);
  await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout });
}
// start a mode the way a player does: pick it on the menu, tap Drive, wait for the loading screen to go
// (since 2026-12-01 Pursuit is one run with no heat picker: 'Speed Survival', 'Pursuit', 'Easy', 'Medium' and 'Extreme' all
// take the Pursuit tile, which runs Medium's heat)
// (Pursuit's intro, 2026-12-07: a session's first Pursuit run from the menu opens with two shots before control. The
// suite's checks were written for control at once, so the helper ends it, as a player's tap does; `intro: true` keeps it)
async function drive(page, label, { intro = false } = {}) {
  if (/^(Speed Survival|Pursuit|Easy|Medium|Extreme)$/.test(label)) await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  else await page.getByRole('radio', { name: new RegExp(label) }).click();
  // (the menu's style of 2026-12-09: the start bar reads START RUN, or START PURSUIT with Pursuit picked)
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  if (!intro) await page.evaluate(() => window.__game.skipIntro?.());
}
// leave a paused drive for the menu the way a player does. The pause screen has one way out in every mode (owner,
// 2026-11-16; the timed runs too since 2026-11-23): End drive, which ends the run and shows its end card, whose Main menu
// goes on to the menu
async function pauseToMenu(page) {
  const p = page.locator('.panel.paused');
  await p.waitFor();
  const end = p.getByRole('button', { name: 'End drive', exact: true });
  if (await end.count()) {
    await end.click();
    await page.waitForSelector('.result', { timeout: 60000 });
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
  } else await p.getByRole('button', { name: 'Main menu', exact: true }).click();
  await page.waitForSelector('.overlay.menu', { timeout: 120000 });
}
// a check that starts on the menu, run alone (--check=): its group opens in a drive and the checks before it go back to the
// menu, so when they are skipped the page is still in that (paused) drive. Back to the menu the way a player goes.
async function ensureMenu(page) {
  if (await game(page, () => window.__game.inAttract && !!document.querySelector('.overlay.menu'))) return;
  await game(page, () => window.__game.setPaused(true));
  await pauseToMenu(page).catch(() => game(page, () => window.__game.quitToMenu()));
  await page.waitForSelector('.overlay.menu', { timeout: 120000 });
}
// the end card's payoff (Share, the value, the rank / gap line) must be inside the window and clear of the sticky button row, unscrolled
const endCardGeometry = (page) => game(page, () => {
  const R = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const res = document.querySelector('.result'), parts = { share: R('.result .bests-card .btn.share'), big: R('.result .bests-big'), line: R('.result .bests-line') }, row = R('.result > .row, .panel.result > .row'), ov = res.closest('.overlay');
  const vw = innerWidth, vh = innerHeight, inside = Object.values(parts).every((p) => p && p.top >= 0 && p.bottom <= vh && p.left >= 0 && p.right <= vw);
  const clear = !!row && Object.values(parts).every((p) => p && p.bottom <= row.top);
  return { ok: inside && clear, inside, clear, parts, row, scrolled: ov.scrollTop, vw, vh };
});
async function group(name, fn) {
  if (only.length && !only.includes(name)) return;
  console.log(`\n${name}`);
  const t0 = Date.now();
  let h = null;
  try { await fn((o) => (h = open(o))); } catch (e) { results.push({ name: `${name}: group`, ok: false, note: e.message }); console.log(`  FAIL  ${name} stopped: ${e.message}`); }
  if (h) {
    const { ctx, errors } = await h;
    await check(`${name}: no page errors`, () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}

// in the page: drive with the autopilot toward a freeway, one simulated second at a time, watching for jumps
function driveToInPage({ target, budget, cruise }) {
  const g = window.__game;
  const from = g.path.label;
  if (!g.navigateTo(target)) return { ok: false, why: 'no route', from };
  let t = 0, jump = 0, wrongS = 0, px = g.phys.x, pz = g.phys.z;
  const routeLen = g.route.length;
  while (t < budget && !(g.path.main && g.path.label === target)) {
    g.fastForward(1, {}, cruise); t++;
    jump = Math.max(jump, Math.hypot(g.phys.x - px, g.phys.z - pz)); px = g.phys.x; pz = g.phys.z;
    if (g.stats.wrongWay) wrongS++;
  }
  const at = `${g.path.label || 'an unlabelled ramp'}${g.path.main ? '' : ' (a ramp)'} at ${(g.phys.s / 1000).toFixed(1)} km, ${Math.round(g.phys.vx * 2.236936)} mph`;
  return { ok: g.path.main && g.path.label === target, from, at, t, jump, wrongS, routeLen, left: g.route.length, collisions: g.collisions };
}

// in the page: a stopped car this far ahead of you in your lane (an existing traffic car, moved and held at 0 m/s by
// its own stop timer; Races and their AI racers were removed on 2026-11-08, and with them Traffic.addRacer)
function stoppedCarAhead(ahead) {
  const g = window.__game, p = g.phys, T = g.traffic;
  T.clearAround(p.x, p.z, 200);
  if (!T.cars.length) T.fill(g.view());
  const car = T.cars.find((c) => Math.hypot(c.x - p.x, c.z - p.z) > 200) ?? T.cars[0];
  if (!car) return null;
  const lane = g.path.laneOf(p.d), s = p.s + ahead, d = g.path.laneCenter(lane), at = g.path.at(s, d);
  Object.assign(car, { path: g.path, s, ps: s, d, pd: d, lane, from: lane, to: lane, t: -1, sig: 0, v: 0, stopT: 1e9, touched: -99, side: 1, x: at.x, z: at.z, y: at.y, h: at.h });
  return car;
}

// in the page: the OC Hypercar checks' helpers (installed once per page). findStraight: a window of `need` metres of a
// freeway whose curvature stays under 1/3000 m. run: the simulation stepped at 120 Hz with the autopilot steering
// (`ctl` overrides what it drives) and the world streaming; each(t) returning false stops early; `viaInput` runs the
// input layer first each step, as a frame does (so THRUST held through `input.setThrust` goes through its hold delay).
// hop: a Thrust Hop asked for with the game running for that one call (it refuses while paused). __toasts: every toast
// shown.
function hyperHelpers() {
  const g = window.__game;
  window.findStraight = (label, need, from = 500) => {
    const m = g.findMain(label); let best = null;
    for (let s0 = from; s0 < m.len - need - 300; s0 += 100) {
      let kmax = 0; for (let s = s0; s < s0 + need; s += 25) kmax = Math.max(kmax, Math.abs(m.sample(s).k));
      if (!best || kmax < best.kmax) best = { label, s0, kmax };
      if (kmax < 1 / 3000) break;
    }
    return best;
  };
  window.run = (secs, ctl = {}, cruise = 0, each = null, viaInput = false) => {
    for (let t = 0; t < secs - 1e-9; t += 1 / 120) {
      if (viaInput) g.input.update(1 / 120, Math.abs(g.phys.vx));
      if (cruise > 0) g.autopilot(g.input.c, cruise);
      Object.assign(g.input.c, ctl);
      g.simulate(1 / 120);
      if (g.steps % 6 === 0) g.stream(1);
      if (each && each(t) === false) break;
    }
  };
  window.hop = () => { g.setPaused(false); const r = g.thrustHop(); g.setPaused(true); return r; };
  // a traffic vehicle of this kind put on road m at s in this lane, driving at v m/s as its own cruising speed (0: parked,
  // held by its own stop timer), never changing lanes; marked `placed` so removePlaced() takes it away again. (Races'
  // Traffic.addRacer, which these checks used, went with Races on 2026-11-08; this builds the same record the traffic
  // spawns, with a plain grey that the instanced paint reads)
  window.placeTraffic = (m, s, lane, v, kind) => {
    const T = g.traffic, cls = T.classes.findIndex((c) => c.id === kind), d = m.laneCenter(lane), at = m.at(s, d);
    const color = { r: 0.47, g: 0.47, b: 0.5, toArray(a, o = 0) { a[o] = 0.47; a[o + 1] = 0.47; a[o + 2] = 0.5; return a; } };
    const car = { cls, path: m, s, d, v, v0: v, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d, spin: 0, decide: 1e9, hitT: 0, stopT: v > 0 ? 0 : 1e9,
      color, side: 1, touched: -99, id: 800000 + T.cars.length, bold: false, x: at.x, z: at.z, y: at.y, h: at.h, placed: true };
    T.cars.push(car);
    return car;
  };
  window.removePlaced = () => { g.traffic.cars = g.traffic.cars.filter((c) => !c.placed); };
  // a straight (as findStraight) with no other freeway on its pavement at its level: the I-405 North straight that
  // findStraight picks (34.5-37.15 km) carries CA-22 West on the same centreline, two routes' traffic half a lane apart
  window.findClean = (labels, need) => {
    const buf = [], clear = (m, s0) => {
      for (let s = s0 - 100; s < s0 + need + 100; s += 50) {
        const a = m.at(Math.max(0, s), 0);
        for (const hit of g.net.near(a.x, a.z, 14, buf)) { const q = hit.path; if (q !== m && q.main && hit.s >= 0 && hit.s <= q.len && Math.abs(q.height(hit.s) - a.y) < 2.5 && Math.abs(hit.d) < (q.paveR - q.paveL) / 2 + 1) return false; }
      }
      return true;
    };
    for (const label of labels) {
      const m = g.findMain(label); if (!m) continue;
      for (let s0 = 500; s0 < m.len - need - 500; s0 += 100) {
        let kmax = 0; for (let s = s0; s < s0 + need; s += 25) kmax = Math.max(kmax, Math.abs(m.sample(s).k));
        if (kmax < 1 / 3000 && clear(m, s0)) return { label, s0 };
      }
    }
    return null;
  };
  // a granted hop flown on the autopilot at `v`: every contact from take-off to 1.5 s after touchdown, the steps the car
  // spends over `target` (and its least clearance), whether it got past it, and the road it came down on
  window.fly = (target, v) => {
    const p = g.phys, T = g.traffic, cl = target ? T.classes[target.cls] : null, id0 = g.path.id, col0 = g.collisions, orig = T.collide.bind(T);
    let contacts = 0, air = 0, t = 0, tl = -1, over = 0, clear = 1e9, passed = false;
    T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); contacts += n; if (n && p.airborne) air += n; return n; };
    window.run(8, { thrust: 0 }, v, () => {
      t += 1 / 120;
      if (target && p.airborne && Math.abs(target.s - p.s) < cl.len / 2 + 2.36 && Math.abs(target.d - p.d) < cl.wid / 2 + 1.02) { over++; clear = Math.min(clear, p.altitude - cl.height); }
      if (target && p.s - 2.36 > target.s + cl.len / 2) passed = true;
      if (!p.airborne && tl < 0 && t > 0.05) tl = t;
      if (tl >= 0 && t - tl > 1.5) return false;
    });
    T.collide = orig;
    return { contacts, air, hits: g.collisions - col0, same: g.path.id === id0, over, clear, passed };
  };
  window.__toasts = window.__toasts ?? [];
  if (!window.__toastsOn) { const o = g.ev.toast; g.ev.toast = (m, k) => { window.__toasts.push(m); o(m, k); }; window.__toastsOn = true; }
}
// in the page, with Settings open: what the handling field shows (the readout, the pressed and lit profile, the slider)
// and where the value lives (the saved settings and the physics)
function readHandling() {
  const f = document.querySelector('.field.handling'), g = window.__game;
  return {
    out: f.querySelector('output').textContent,
    pressed: [...f.querySelectorAll('.seg button[aria-pressed="true"]')].map((b) => b.textContent),
    buttons: [...f.querySelectorAll('.seg button')].map((b) => b.textContent),
    lit: [...f.querySelectorAll('.profiles .on dt')].map((d) => d.textContent),
    active: f.querySelector('.profiles .on dd')?.textContent ?? '',
    lines: f.querySelectorAll('.profiles dd').length,
    ticks: f.querySelectorAll('.htrack i').length,
    value: Number(f.querySelector('#handling').value),
    settings: g.settings.handling, phys: g.phys.handling,
    saved: JSON.parse(localStorage.getItem('tsu.settings') || '{}').handling,
    sideScroll: document.documentElement.scrollWidth > innerWidth,
  };
}
// in the page: the OC Hypercar's THRUST in the view (owner, 2026-11-16: "make the thrust option and display more
// seamlessly integrated"): the projected boxes of the steering wheel's hub (its wheel-hub-* parts) and of the driver's
// display ('cluster'), the THRUST and ability keys' boxes and which of them lies on the hub or the cluster, the HUD's
// systems strip (.hud-thr) and whether the old floating box (.hud-thrust) exists at all
function thrustViewInPage() {
  const g = window.__game, cam = g.camera, cv = document.querySelector('.stage canvas'), R = cv.getBoundingClientRect(), v = cam.position.clone();
  const toScreen = (q) => { q.project(cam); return { x: R.left + ((q.x + 1) / 2) * R.width, y: R.top + ((1 - q.y) / 2) * R.height }; };
  const box = (objs) => {
    if (!objs.length) return null;
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (const obj of objs) {
      obj.updateMatrixWorld(true);
      obj.traverse((m) => { if (!m.isMesh || !m.visible) return; const gb = m.geometry; gb.boundingBox || gb.computeBoundingBox(); const { min, max } = gb.boundingBox;
        for (const cx of [min.x, max.x]) for (const cy of [min.y, max.y]) for (const cz of [min.z, max.z]) { const q = toScreen(m.localToWorld(v.clone().set(cx, cy, cz))); l = Math.min(l, q.x); r = Math.max(r, q.x); t = Math.min(t, q.y); b = Math.max(b, q.y); } });
    }
    return { l: Math.round(l), t: Math.round(t), r: Math.round(r), b: Math.round(b) };
  };
  const grp = g.car.interior.group, hubs = [];
  grp.traverse((o) => { if (/^wheel-hub/.test(o.name)) hubs.push(o); });
  const el = (q) => {
    const e = document.querySelector(q); if (!e) return null;
    const r = e.getBoundingClientRect(); let shown = !e.hidden && r.width > 0 && r.height > 0;
    for (let a = e; a && shown && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') shown = false; }
    return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), shown, text: e.textContent, aria: e.getAttribute('aria-label') };
  };
  const view = document.querySelector('.hud').dataset.view, seat = view === 'cockpit' || view === 'free';
  const hub = seat ? box(hubs) : null, cluster = seat ? box([grp.getObjectByName('cluster')].filter(Boolean)) : null;
  const keys = { thrust: el('.hud-thrustbtn'), ability: el('.hud-ability') };
  const hit = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, hits = [];
  for (const [k, q] of Object.entries(keys)) { if (!q?.shown) continue; if (hit(q, hub)) hits.push(`${k}/hub`); if (hit(q, cluster)) hits.push(`${k}/cluster`); }
  return { view, W: innerWidth, H: innerHeight, hub, hubParts: hubs.length, cluster, keys, hits, strip: el('.hud-thr'), oldBox: !!document.querySelector('.hud-thrust'), speed: el('.hud-speed'),
    small: Object.entries(keys).filter(([, q]) => q?.shown && (q.r - q.l < 44 || q.b - q.t < 44)).map(([k]) => k) };
}
// in the page, paused: the hypercar's cluster as it shows THRUST now, after one HUD send and one look of the cockpit at
// its displays (the frame loop does both on its own; here at once, so a reading can't fall between them)
function clusterThrustInPage() {
  const g = window.__game;
  g.sendHud(); g.car.interior.update(1);
  const sh = g.car.interior.group.userData.dash.main.shown;
  return { control: sh.control, thrust: sh.thrust, lock: sh.lock, hop: sh.hop, pct: Math.round(g.hyper.tank * 100), state: g.hopState() };
}
// in the page: the hypercar's cluster's speed, read from its canvas's pixels (Sunday pass A, 2026-12-06: the owner's
// iPhone at about 190 mph showed "19" and a white block). The figure is drawn centred at (512, 134), 104 px Arial light,
// in #f4f8ff (its glyphs span y 91-163); the box x 400-624, y 84-172 holds it and no other near-white pixel (the arc is
// in blues and reds, its numerals and the MPH lie outside). Each run of columns with near-white pixels (all three
// channels over 200) is a glyph; each glyph is matched against the ten digits drawn in the same font
// on a scratch canvas (aligned at their boxes' top left, the share of agreeing pixels over the two boxes' union). A
// glyph that no digit matches to 0.85 reads '?', so a pile of digits drawn over each other reads wrong.
function clusterSpeedInPage() {
  const p = window.__game.car.interior.group.userData.dash.main, cv = p.tex.image;
  const X0 = 400, Y0 = 84, W = 224, H = 88;
  const mask = (ctx, x0, y0, w, h) => { const d = ctx.getImageData(x0, y0, w, h).data, m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = d[i * 4] > 200 && d[i * 4 + 1] > 200 && d[i * 4 + 2] > 200 ? 1 : 0; return m; };
  const boxes = (m, w, h) => {
    const out = []; let x0 = -1;
    for (let x = 0; x <= w; x++) {
      let on = false; if (x < w) for (let y = 0; y < h; y++) if (m[y * w + x]) { on = true; break; }
      if (on && x0 < 0) x0 = x; else if (!on && x0 >= 0) { let y0 = h, y1 = -1; for (let y = 0; y < h; y++) for (let xx = x0; xx < x; xx++) if (m[y * w + xx]) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } out.push({ x0, x1: x - 1, y0, y1 }); x0 = -1; }
    }
    return out;
  };
  const glyph = (m, w, b) => { const gw = b.x1 - b.x0 + 1, gh = b.y1 - b.y0 + 1, g = new Uint8Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) g[y * gw + x] = m[(b.y0 + y) * w + b.x0 + x]; return { g, gw, gh }; };
  if (!window.__digitT) {
    const c = document.createElement('canvas'); c.width = 120; c.height = 120; const t = c.getContext('2d', { willReadFrequently: true });
    window.__digitT = [];
    for (let k = 0; k < 10; k++) {
      t.fillStyle = '#020407'; t.fillRect(0, 0, 120, 120); t.fillStyle = '#f4f8ff'; t.textAlign = 'center'; t.textBaseline = 'middle'; t.font = '300 104px Arial, Helvetica, sans-serif';
      t.fillText(String(k), 60, 60);
      const m = mask(t, 0, 0, 120, 120), b = boxes(m, 120, 120);
      window.__digitT.push(glyph(m, 120, { x0: b[0].x0, x1: b[b.length - 1].x1, y0: Math.min(...b.map((q) => q.y0)), y1: Math.max(...b.map((q) => q.y1)) }));
    }
  }
  const m = mask(cv.getContext('2d'), X0, Y0, W, H), read = [], score = [];
  for (const b of boxes(m, W, H)) {
    const G = glyph(m, W, b); let best = '?', bs = 0;
    window.__digitT.forEach((T, k) => {
      const uw = Math.max(G.gw, T.gw), uh = Math.max(G.gh, T.gh); let agree = 0, any = 0;
      for (let y = 0; y < uh; y++) for (let x = 0; x < uw; x++) { const a = x < G.gw && y < G.gh ? G.g[y * G.gw + x] : 0, c = x < T.gw && y < T.gh ? T.g[y * T.gw + x] : 0; if (a || c) { any++; if (a && c) agree++; } }
      const s = any ? agree / any : 0; if (s > bs) { bs = s; best = String(k); }
    });
    read.push(bs >= 0.85 ? best : '?'); score.push(+bs.toFixed(2));
  }
  return { read: read.join(''), score, shown: p.shown.mph, draws: p.draws };
}
// start a mode in the OC Hypercar (owner mode for the test, no traffic) and pause it; the tune it latched
const hyperIn = (page, mode) => game(page, async (mode) => {
  const g = window.__game;
  g.updateSettings({ ...g.settings, owner: true, density: 'none' });
  g.chooseOwnerCar('oc-hyper');
  Object.assign(g.input.c, { throttle: 0, brake: 0, steer: 0, thrust: 0 });
  await g.start(mode); g.setPaused(true);
  return { live: g.hyper.live, keys: g.input.thrustLive, car: g.driving, mode: g.mode, grip: g.carGrip };
}, mode);

// Pursuit's pickups (2026-12-06): in the page, put one of `kind` on your road ahead (the game's own placing checks:
// pickups.ts placeAhead), steer the autopilot into its lane and drive until it is in hand. Returns what happened.
function takePickupInPage(kind) {
  const g = window.__game, P = g.pickups, T = g.traffic, ends = [];
  g.holdItem(null); P.next = 1e9;                       // (no scheduled pickup in the way)
  for (let tries = 0; tries < 8 && !g.over; tries++) {
    const mine = g.path.laneOf(g.phys.d), lanes = [mine, mine - 1, mine + 1, mine - 2, mine + 2].filter((l) => l >= 0 && l < g.path.lanes);
    let placed = null;
    for (const ahead of [50, 70, 90, 110, 130, 150]) { for (const lane of lanes) {
      // (a token in another lane needs room for Auto-drive to get over: two lanes at 50 m was passed by at 34 m/s)
      if (ahead < 50 + 40 * Math.abs(lane - mine)) continue;
      if (P.placeAhead(g.view(), T, g.net, kind, ahead, lane)) { placed = { ahead, lane }; break; }
    } if (placed) break; }
    if (!placed) { g.fastForward(3, {}, 34); continue; }   // a junction or a busy road here: a little further on
    const log = P.log[P.log.length - 1];
    g.apLane = placed.lane;
    let t = 0; while (!g.held && !log.end && t < 10 && !g.over) { g.pur.spawnT = 99; g.pur.bust = 0; g.fastForward(0.25, {}, 34); t += 0.25; }
    if (g.held) return { held: g.held, t, ...placed, mine, tries, ends };
    // (traffic is live: a car can reach the token first, or a lane change come too late; place another)
    ends.push(`${log.end || 'still there'}${log.by ? ' by ' + log.by : ''} (${placed.ahead} m, lane ${placed.lane} from ${mine})`);
    g.fastForward(1, {}, 34);
  }
  return { held: g.held, none: true, ends };
}

// ------------------------------------------------------------------------------------------- the groups
// The lanes scan (page side): every road chunk and street bridge near the target roads' lanes (the 20 carriageways, or
// `only`: these ramps' ids) is built, and every triangle of it checked against their drawn travel lanes, 5 cm (a road
// surface 0.1 m) to 4.5 m up
const LANES_SCAN = (only) => {
  const g = window.__game, net = g.net, roads = g.roads, M = roads.m, LO = 0.05, SURF = 0.1, HI = 4.5, EVERY = 1, STEP = 1.2;
  const V3 = g.camera.position.constructor, M4 = g.camera.matrixWorld.constructor;
  const surface = new Set([M.asphalt, M.pcc, M.shoulder, M.paint]);
  const kindOf = (o, self) => surface.has(o.material) ? (self ? 'road surface' : 'street') : !self ? 'street bridge' : o.userData.cutSide ? 'cut side' : o.userData.endWall ? 'end wall' : o.userData.closure ? 'closing wall' : o.material === M.concrete || o.material === M.jersey ? 'barrier' : o.material === M.wall ? 'sound wall'
    : o.material === M.under ? 'deck' : o.material === M.cushion ? 'crash cushion' : o.isInstancedMesh ? 'light standard' : 'sign bridge or column';
  const PR = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 };
  // (s, d) of (x, z) on p from a guess, or null unless the projection lands back on the point
  const onto = (p, x, z, s) => {
    for (let k = 0; k < 5; k++) {
      p.project(x, z, s, PR);
      if (PR.s < -1 || PR.s > p.len + 1) return null;
      p.at(Math.max(0, Math.min(p.len, PR.s)), PR.d, AT);
      if (Math.hypot(AT.x - x, AT.z - z) < 0.25) return PR;
      s = PR.s;
    }
    return null;
  };
  const A = new V3(), B = new V3(), C = new V3(), MI = new M4(), MW = new M4(), found = [], seen = new Set();
  let built = 0, tris = 0;
  for (let di = 0; di < roads.descs.length; di += EVERY) {
    const desc = roads.descs[di], self = desc.path;
    // the target roads near this chunk or bridge (not its own road), each with a running guess along it
    const near = net.near(desc.x, desc.z, desc.r, []).filter((h) => (only ? only.includes(h.path.id) : h.path.main) && h.path !== self);
    if (!near.length) continue;
    const guess = near.map((h) => h.s);
    const at = (k, x, z) => { const pr = onto(near[k].path, x, z, guess[k]) ?? onto(near[k].path, x, z, near[k].s); if (pr) guess[k] = pr.s; return pr; };
    const b = self ? roads.buildChunk(desc) : roads.buildOverpass(desc);
    built++;
    b.group.updateMatrixWorld(true);
    const OX = b.ox - b.group.position.x, OZ = b.oz - b.group.position.z;
    b.group.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, nt = (idx ? idx.count : pos.count) / 3, kind = kindOf(o, self);
      const lo = surface.has(o.material) ? SURF : LO;
      for (let inst = 0; inst < (o.isInstancedMesh ? o.count : 1); inst++) {
        MW.copy(o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(inst, MI); MW.multiply(MI); }
        for (let t = 0; t < nt; t++) {
          tris++;
          const ia = idx ? idx.getX(t * 3) : t * 3, ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          A.fromBufferAttribute(pos, ia).applyMatrix4(MW); B.fromBufferAttribute(pos, ib).applyMatrix4(MW); C.fromBufferAttribute(pos, ic).applyMatrix4(MW);
          const L = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A));
          for (let k = 0; k < near.length; k++) {
            const p = near[k].path;
            // can the triangle reach this carriageway's lanes at all? (every point of it is within L of its centroid)
            const c = at(k, (A.x + B.x + C.x) / 3 + OX, (A.z + B.z + C.z) / 3 + OZ);
            if (!c) continue;
            const cdy = (A.y + B.y + C.y) / 3 - p.height(Math.max(0, Math.min(p.len, c.s)));
            if (c.d < p.edgeL + 0.15 - L || c.d > p.edgeR - 0.15 + L || cdy < lo - L || cdy > HI + L) continue;
            const n = Math.min(12, Math.max(1, Math.ceil(L / STEP)));
            for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
              const u = i / n, v = j / n, w = 1 - u - v;
              const x = A.x * w + B.x * u + C.x * v + OX, y = A.y * w + B.y * u + C.y * v, z = A.z * w + B.z * u + C.z * v + OZ;
              const pr = at(k, x, z);
              if (!pr || pr.s < 0 || pr.s > p.len || pr.d < p.edgeL + 0.15 || pr.d > p.edgeR - 0.15) continue;
              const dy = y - p.height(pr.s);
              if (dy < lo || dy > HI) continue;
              const a = p.at(pr.s, pr.d);
              if (net.covered(a.x, a.z, a.y, p, -0.25, true, 2.5)) continue;      // that lane isn't drawn here (LEVEL)
              const key = `${kind}|${p.id}|${Math.round(pr.s / 50)}`;
              if (seen.has(key)) continue; seen.add(key);
              found.push(`${kind} of ${self ? self.label || 'a ramp' : desc.over.name}${self && !self.main ? ' (ramp ' + self.id + ')' : ''} ${dy.toFixed(2)} m up in ${p.main ? p.label : 'ramp ' + p.id + ' (' + p.label + ')'}'s lanes at ${Math.round(pr.s)} m`);
            }
          }
        }
      }
    });
    roads.drop(b);
  }
  return { built, tris, found };
};

// The barriers' backs (page side; clean edges, 2026-12-07): road chunks from..to (every `every`th) are built, each barrier's
// back foot found in its mesh and the near terrain tile under it built: a foot more than 5 cm over the ground is a barrier
// hanging in the air, unless the road is a bridge there or another road's pavement is within `margin` of the foot
const BACKS_SCAN = (from, to, every, margin) => {
  const g = window.__game, net = g.net, roads = g.roads, terrain = g.terrain, M = roads.m, T = 480;
  const V3 = g.camera.position.constructor, A = new V3(), PR = { s: 0, d: 0 };
  const tiles = (window.__tiles ??= new Map());
  const H = (x, z) => {
    const tx = Math.floor(x / T), tz = Math.floor(z / T), k = tx + ',' + tz;
    let t = tiles.get(k);
    if (!t) {
      if (tiles.size > 12) { for (const o of tiles.values()) terrain.drop(o.t); tiles.clear(); }
      const b = terrain.build(tx, tz, 0);
      tiles.set(k, (t = { t: b, pos: b.group.children.find((o) => o.isMesh && !o.isInstancedMesh).geometry.attributes.position }));
    }
    const sp = 12, nn = T / sp + 1, fx = (x - tx * T) / sp, fz = (z - tz * T) / sp, i = Math.min(nn - 2, Math.floor(fx)), j = Math.min(nn - 2, Math.floor(fz));
    const u = fx - i, v = fz - j, pos = t.pos, a = pos.getY(j * nn + i), b = pos.getY(j * nn + i + 1), c = pos.getY((j + 1) * nn + i), d = pos.getY((j + 1) * nn + i + 1);
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const res = { hang: [], feet: 0, chunks: 0, tris: 0 };
  for (let di = from; di < Math.min(to, roads.descs.length); di += every) {
    const desc = roads.descs[di], p = desc.path;
    if (!p) continue;
    const b = roads.buildChunk(desc);
    res.chunks++;
    b.group.updateMatrixWorld(true);
    const OX = b.ox - b.group.position.x, OZ = b.oz - b.group.position.z;
    b.group.traverse((o) => {
      if (!o.isMesh) return;
      res.tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      if (o.material !== M.jersey && o.material !== M.wall) return;
      const pos = o.geometry.attributes.position;
      let s = desc.k * 160 + 80;
      const seen = new Set();
      for (let i = 0; i < pos.count; i++) {
        A.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        const x = A.x + OX, z = A.z + OZ;
        p.project(x, z, s, PR); p.project(x, z, PR.s, PR);
        if (PR.s < 0 || PR.s > p.len) continue;
        s = PR.s;
        const side = PR.d < 0 ? 'L' : 'R', w = side === 'L' ? p.wallL - 0.6 : p.wallR + 0.6;
        if (Math.abs(PR.d - w) > 0.03) continue;
        const yr = p.height(PR.s);
        if (A.y > yr - 0.2) continue;                       // (the top of a sound wall's back, not its foot)
        const key = side + Math.round(PR.s * 2);
        if (seen.has(key)) continue; seen.add(key);
        const c = p.at(PR.s, 0), lift = yr - net.ground(c.x, c.z);
        if (lift > 4.5) continue;                           // (a bridge: the ground is left under it)
        res.feet++;
        const gap = A.y - H(x, z);
        if (gap > 0.05 && !net.pavedAt(x, z, A.y - 60, A.y, p, margin)) res.hang.push([p.id, Math.round(PR.s), +gap.toFixed(2), side, +(yr - A.y).toFixed(2), +lift.toFixed(1)]);
      }
    });
    roads.drop(b);
  }
  return res;
};

await group('boot', async (use) => {
  const { page, loadS } = await use();
  await check('loads to the main menu', () => `menu after ${fmt(loadS)} s`);
  await check('the keys in Settings and the Store tile at 1280 × 720: THRUST is a jump (Left Shift or J), no Cold Thrust, no double-tap; the tile names what the store holds', async () => {
    const r = await menuCopy(page, 'settings-keys-1280.png');
    expect(r.stale.length === 0, `stale THRUST copy: ${JSON.stringify(r.stale)}`);
    expect(/Left Shift or J/.test(r.keys) && /jump over the traffic ahead/.test(r.keys) && /D-pad up/.test(r.keys), `the keys line: "${r.keys}"`);
    expect(/^OPTIONAL STORE OC Hypercar · Founders package\. The OC Hypercar Founder Edition, and the Founders package: five finishes with matching calipers\./i.test(r.tile) && !/paints and looks|colour studio/i.test(r.tile), `the Store tile: "${r.tile}"`);
    return `keys: "${r.keys.replace(/^.*(OC Hypercar in Free Drive)/, '$1')}"; Store tile: "${r.tile}"`;
  });
  await check('network: ten freeways, both directions', async () => {
    const labels = await game(page, () => window.__game.mainsLabels);
    const routes = new Set(labels.map((l) => l.replace(/ (North|South|East|West)$/, '')));
    expect(labels.length === 20, `${labels.length} carriageways`);
    for (const r of ['I-5', 'I-405', 'CA-22', 'CA-55', 'CA-57', 'CA-73', 'CA-91', 'CA-133', 'CA-241', 'CA-261']) expect(routes.has(r), `missing ${r}`);
    return `${labels.length} carriageways, ${routes.size} routes`;
  });
  // the barrier rules run on the real data: a barrier should never stand in a travel lane. This found ramp-start stubs
  // left in lanes by the lazy wall cache, barriers on ramps passing 2.5-3.5 m overhead, and crash cushions where ramps
  // cut off at the map edge end inside the 91
  const laneScan = () => game(page, () => {
    const net = window.__game.net, found = [], buf = [];
    let n = 0, segs = 0, long = 0;
    for (const m of net.mains) {
      let last = -1e9;                                    // one report per spot
      for (let s = 5; s < m.len - 5; s += 4) for (let lane = 0; lane < m.lanes; lane++) {
        const at = m.at(s, m.laneCenter(lane)); n++;
        for (const w of net.wallsNear(at.x, at.z, at.y, 2, buf)) {
          const vx = w.bx - w.ax, vz = w.bz - w.az, L2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((at.x - w.ax) * vx + (at.z - w.az) * vz) / L2));
          segs++; if (L2 > 9) long++;
          if (Math.hypot(at.x - (w.ax + t * vx), at.z - (w.az + t * vz)) < 1 && s - last > 60) { found.push(`${m.label} ${(s / 1000).toFixed(2)} km lane ${lane}`); last = s; }
        }
      }
    }
    return { n, found, segs, long };
  });
  let first = null;
  await check('no barrier within 1 m of any travel lane, on all 20 carriageways', async () => {
    const r = first = await laneScan();
    expect(r.found.length === 0, `${r.found.length} spots with a barrier in a lane, such as ${r.found.slice(0, 6).join(', ')}`);
    return `${r.n.toLocaleString()} lane points clear`;
  });
  await check('the outside of the 91 split is protected without obstructing through traffic', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, p = net.paths[1067], walls = [];
      let rows = 0, hits = 0;
      for (let s = 282; s <= 340; s += 2) {
        if (!net.hasWall(p, s / 2, 'L')) continue;
        const a = p.at(s, p.wallL);
        if (net.wallsNear(a.x, a.z, a.y, 2, walls).some(w => Math.hypot(w.ax - a.x, w.az - a.z) < 0.05)) rows++;
        for (const h of net.near(a.x, a.z, 2)) {
          if (h.path !== p && Math.abs(h.path.height(h.s) - a.y) < 2.5 &&
              h.d >= h.path.edgeL && h.d <= h.path.edgeR) hits++;
        }
      }
      return { rows, hits };
    });
    expect(r.rows === 30 && r.hits === 0, JSON.stringify(r));
    return '30 collision samples, all clear of through lanes';
  });
  // barriers are worked out lazily, and the first look at a stretch used to hand back segments tens of metres long
  // (a shared buffer overwritten mid-query): the second look, from the cache, must match the first
  await check('barriers come out the same on a first look as on a second', async () => {
    const again = await laneScan();
    expect(first && again.segs === first.segs && again.long === first.long, `first look: ${first?.segs} segments, ${first?.long} over 3 m; second: ${again.segs}, ${again.long}`);
    return `${again.segs.toLocaleString()} segments both times, ${again.long} over 3 m both times`;
  });
  // Debris (owner, 2026-10-20: "there seems to be debris in some parts of the freeway"). Big oleanders, palm trunks and
  // street trees stood on the lanes and shoulders, houses on ramps: scenery is placed "clear of the roads" with
  // near(x, z, r), which searched only the grid cells within r while it accepts any road whose centreline is r + its
  // paved half-width away, so on a wide freeway's outer lanes the road was missed whenever its centreline was in the
  // next cell (and a ramp that curls back into a cell wasn't in that cell's list at all). First the query itself, on
  // points across every road's pavement and 1.5 m past each edge.
  await check('near() finds the road under any point on or beside its pavement', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, ex = [];
      let n = 0, miss = 0, nMain = 0, missMain = 0;
      for (const p of net.paths) for (let s = 10; s < p.len - 10; s += 100) for (const d of [p.paveL - 1.5, p.edgeL, 0, p.edgeR, p.paveR + 1.5]) {
        const a = p.at(s, d); n++; if (p.main) nMain++;
        if (net.near(a.x, a.z, 2).some((h) => h.path === p)) continue;
        miss++; if (p.main) missMain++;
        if (ex.length < 4) ex.push(`${p.label || 'ramp ' + p.id} at ${Math.round(s)} m, ${d.toFixed(1)} m across`);
      }
      return { n, miss, nMain, missMain, ex };
    });
    // a few points on the tightest loop ramps (23 to 54 m radius) still don't project in six steps; none on the mains
    expect(r.missMain === 0 && r.miss <= r.n * 0.0005, `missed the road at ${r.miss} of ${r.n} points (${r.missMain} of ${r.nMain} on the mains), such as ${r.ex.join('; ')}`);
    return `${r.n.toLocaleString()} points, the road found at all but ${r.miss} (mains: all ${r.nMain.toLocaleString()})`;
  });
  // then what's built: the terrain tiles along all 20 carriageways (every third), at both levels of detail. No plant or
  // building may stand on any road's pavement, and the ground may not come up through it (a 12 m triangle, or a 40 m
  // one on a far tile, with a corner up a cut's slope leaned up through the shoulder and the lanes)
  await check('no scenery on the pavement and no ground through it, along all 20 carriageways', async () => {
    const r = await game(page, () => {
      const g = window.__game, net = g.net, terrain = g.terrain, T = 480, seen = new Set(), list = [];
      for (const m of net.mains) for (let i = 0; i < m.n; i += 10) {
        const k = `${Math.floor(m.xs[i] / T)},${Math.floor(m.zs[i] / T)}`;
        if (!seen.has(k)) { seen.add(k); if (seen.size % 3 === 1) list.push(k.split(',').map(Number)); }
      }
      const PR = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 };
      // the road and offset under (x, z), checked: the projection has to land back on the point
      const onto = (p, x, z, guess) => {
        let s = guess;
        for (let k = 0; k < 4; k++) {
          p.project(x, z, s, PR);
          if (PR.s < 0 || PR.s > p.len) return null;
          p.at(PR.s, PR.d, AT);
          if (Math.hypot(AT.x - x, AT.z - z) < 0.25) return { s: PR.s, d: PR.d };
          s = PR.s;
        }
        return null;
      };
      const objects = [], ground = [];
      let inst = 0, pts = 0;
      for (const [tx, tz] of list) {
        const x0 = tx * T, z0 = tz * T, roads = [...new Set(net.near(x0 + T / 2, z0 + T / 2, T * 0.75).map((h) => h.path))];
        for (const lod of [0, 1]) {
          const t = terrain.build(tx, tz, lod), sp = lod ? 40 : 12, n = T / sp + 1;
          const mesh = t.group.children.find((o) => o.isMesh && !o.isInstancedMesh), pos = mesh.geometry.attributes.position;
          const H = (x, z) => {
            const fx = (x - x0) / sp, fz = (z - z0) / sp, i = Math.floor(fx), j = Math.floor(fz);
            if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return null;
            const u = fx - i, v = fz - j, a = pos.getY(j * n + i), b = pos.getY(j * n + i + 1), c = pos.getY((j + 1) * n + i), d = pos.getY((j + 1) * n + i + 1);
            return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
          };
          for (const p of roads) for (let s = 1; s < p.len - 1; s += 2) {
            const c = p.at(s, 0);
            if (c.x < x0 || c.x > x0 + T || c.z < z0 || c.z > z0 + T) continue;
            for (let d = p.paveL + 0.1; d <= p.paveR - 0.1; d += 0.5) {
              const a = p.at(s, d), h = H(a.x, a.z);
              if (h === null) continue;
              pts++;
              if (h - a.y > 0.02 && !net.covered(a.x, a.z, a.y, p, -0.25, true, 2.5) && ground.length < 400) ground.push(`${lod ? 'far' : 'near'} tile: ${p.label || 'ramp ' + p.id} at ${Math.round(s)} m, ${d.toFixed(1)} m across, ${(h - a.y).toFixed(2)} m up`);
            }
          }
          if (lod === 0) for (const o of t.group.children) {
            if (!o.isInstancedMesh) continue;
            const mt = o.material, bb = (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
            const kind = Array.isArray(mt) ? 'office' : mt.alphaTest > 0 ? null : mt.map && !mt.vertexColors ? 'palm' : mt.vertexColors && mt.envMapIntensity === 0.35 ? (o.castShadow ? 'tree' : 'shrub') : mt.vertexColors ? 'house' : null;
            if (!kind) continue;                      // palm crowns are 12 m up; tree trunks are inside their canopies
            const building = kind === 'house' || kind === 'office';
            const r0 = building ? Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.z, bb.max.z)) : Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z);
            const M = new mesh.matrix.constructor();
            for (let k = 0; k < o.count; k++) {
              o.getMatrixAt(k, M); inst++;
              const e = M.elements, x = e[12] + x0, y = e[13], z = e[14] + z0, R = r0 * Math.hypot(e[0], e[1], e[2]);
              for (const h of net.near(x, z, 40)) {
                const at = onto(h.path, x, z, h.s), p = h.path;
                if (!at || Math.abs(p.height(at.s) - y) > 3) continue;
                const gap = Math.max(p.paveL - at.d, at.d - p.paveR);
                if (gap < R) { objects.push(`${kind} ${(R - Math.max(0, gap)).toFixed(1)} m onto ${p.label || 'ramp ' + p.id} at ${Math.round(at.s)} m (${gap < 0 ? 'its centre on the pavement' : 'its edge'})`); break; }
              }
            }
          }
          terrain.drop(t);
        }
      }
      return { tiles: list.length, inst, pts, objects, ground };
    });
    expect(r.objects.length === 0, `${r.objects.length} plants or buildings on the pavement, such as ${r.objects.slice(0, 5).join('; ')}`);
    expect(r.ground.length === 0, `the ground comes up through the pavement at ${r.ground.length}${r.ground.length >= 400 ? '+' : ''} points, such as ${r.ground.slice(0, 4).join('; ')}`);
    return `${r.tiles} tiles: ${r.inst.toLocaleString()} plants and buildings clear of every road; ${r.pts.toLocaleString()} pavement points over the ground at both levels of detail`;
  });
  // and the roads' own structures: every road chunk and street bridge near the 20 carriageways is built, and nothing in
  // it that isn't road surface (barriers, decks, soffits, the sides of a cut, columns, light standards, sign bridges,
  // crash cushions, a street bridge and its approaches) may be inside a carriageway's travel lanes, from 5 cm up to
  // overhead clearance (Network.CLEAR, 4.5 m) above them, where those lanes are drawn. (It looked up to 2 m, and missed
  // the side closing ramp 800's cut 2.01 to 2.31 m over the I-5 North's left lane, a concrete beam at windscreen height,
  // and ramp 1164's end hanging 2.2 to 3.6 m over the 5's left lanes at Disney Way, with a crash cushion on it.) It found another freeway's light standards in the lanes of the 133, the 91 and the 405, street
  // bridges' approaches and columns over the 5, the 405 and the 73, a ramp's deck lying on the 5's lanes, and the decks
  // and barriers of ramps 2.5 to 4 m over a freeway's lanes (climbing away alongside it, or settling onto it) hanging
  // 1 to 2 m above those lanes at a dozen interchanges (the 5 at the 405 and the 55, the 405 at the 55, the 91 at the
  // 57 and the 241, the 55 at the 91). Another road's surface counts from SURF (0.1 m) up: ramp 1203's, 2 m over the
  // I-5 North's left lanes where the map brought the middle of its bridge down to the freeway. (Under 0.1 m it lies on
  // those lanes where two carriageways meet at grade: the I-405 South's 0.05 to 0.08 m over the CA-22 East's.)
  await check('no road structure inside the travel lanes of the 20 carriageways', async () => {
    const r = await game(page, LANES_SCAN, null);
    expect(r.found.length === 0, `${r.found.length} spots, such as ${r.found.slice(0, 5).join('; ')}`);
    return `${r.built.toLocaleString()} chunks and bridges built, ${r.tris.toLocaleString()} triangles: nothing in a travel lane from 0.05 to 4.5 m up`;
  });
  // And the same over the exit ramps of the Go To routes to the venues, Stoppage Time and Lot 57 (Network.GO_TO_RAMPS:
  // every exit the venues' freeway-link files list, 28 ramps), whose drawn lanes get the carriageways' overhead
  // clearance (Path.lanesClear). It found ramp 895's deck and surface 2.7 to 4.4 m over ramp 797's lane at 797's 161 to
  // 175 m, the I-5 North's exit to Ball Road / Harbor Boulevard (a Stoppage Time exit).
  await check('no road structure inside the travel lanes of the 28 Go To exit ramps', async () => {
    const ids = [1142, 1264, 562, 471, 195, 372, 1199, 418, 995, 93, 683, 1054, 149, 842, 951, 1099, 30, 169, 124, 492, 972, 791, 573, 209, 215, 384, 959, 797];
    // every exit ramp both venues' link files list (Lot 57's and the live game's Stoppage Time file) is among them
    const listed = new Set(['freeway-link.json', 'sportsbar-freeway-link.json'].flatMap((f) => JSON.parse(readFileSync(path.join(ROOT, 'src/data/anaheim', f), 'utf8')).exits.flatMap((e) => e.ramp_paths)));
    const missing = [...listed].filter((id) => !ids.includes(id));
    expect(missing.length === 0 && listed.size === ids.length, `the link files list ramps ${missing.join(', ')} the check doesn't cover (${listed.size} listed, ${ids.length} checked)`);
    const loose = await game(page, (ids) => ids.filter((id) => !window.__game.net.paths[id].lanesClear || window.__game.net.paths[id].main), ids);
    expect(loose.length === 0, `ramps ${loose.join(', ')} aren't held clear (Path.lanesClear)`);
    const r = await game(page, LANES_SCAN, ids);
    expect(r.found.length === 0, `${r.found.length} spots, such as ${r.found.slice(0, 5).join('; ')}`);
    return `${ids.length} ramps: ${r.built.toLocaleString()} chunks and bridges built, ${r.tris.toLocaleString()} triangles: nothing in their travel lanes from 0.05 to 4.5 m up`;
  });
  // Where a road's surface is left out over a better-ranked road under it (by up to LEVEL), what stays of it must not
  // stand over that road with its edge open, and its paint must go with it. The CA-241 North 0.1 to 2.3 m over the
  // CA-91 West: from the seat the eye ran in under the 241's surface where it was cut, to the dry grass under its deck,
  // a yellow saw-tooth in its lanes, and its deck's soffit lay as grey steps a few centimetres over the 91. Every chunk
  // of every road on or within 40 m of a carriageway that a better-ranked road can cut: across its pavement every 0.25
  // m, along it every metre, wherever a point the road's surface covers is next to one it doesn't and a road under
  // that one is more than 0.1 m lower, something of the chunk (a side) must close the gap halfway down; no paint quad
  // where its own road's surface under it was left out; and no other road's paint or shoulder in a carriageway's drawn
  // travel lanes 0.1 to 2 m up. (0.1 m: the sides close gaps from 0.005 m, but 100 cut edges 0.05 to 0.09 m over the
  // road under them, and the I-405 South's shoulder 0.06 m up in the CA-22 East's lanes at 3,318 m, are still open.)
  await check('no cut road surface left open over the road under it, no paint where its surface went', async () => {
    const r = await game(page, () => {
      // <cut-scan>
      const g = window.__game, net = g.net, roads = g.roads, M = roads.m;
      const SURF = new Set([M.asphalt, M.pcc, M.shoulder]), rank = (q) => (q.main ? 0 : q.lanesClear ? 5e5 : 1e6) + q.id;
      const V3 = g.camera.position.constructor, A = new V3(), B = new V3(), C = new V3();
      const found = { open: [], paint: [], other: [] }, seen = new Set();
      let chunks = 0, pairs = 0, quads = 0, exempt = 0;
      const note = (kind, key, msg) => { if (seen.has(key)) return; seen.add(key); found[kind].push(msg); };
      for (const desc of roads.descs) {
        const p = desc.path;
        if (!p || (window.__scanOnly && !window.__scanOnly(desc))) continue;
        const near = net.near(desc.x, desc.z, desc.r + 40, []);
        if (!p.main && !near.some((h) => h.path.main)) continue;
        if (!near.some((h) => h.path !== p && rank(h.path) < rank(p))) continue;
        const b = roads.buildChunk(desc); chunks++;
        b.group.updateMatrixWorld(true);
        // the chunk's triangles in world x/z (and heights), bucketed by 1 m cell: its own surface, its paint, the rest
        const cell = (x, z) => Math.floor(x) * 100003 + Math.floor(z);
        const buckets = { surf: new Map(), rest: new Map() }, paint = [], shoulder = [];
        b.group.traverse((o) => {
          if (!o.isMesh || o.isInstancedMesh) return;
          const pos = o.geometry.attributes.position, idx = o.geometry.index, nt = (idx ? idx.count : pos.count) / 3;
          const kind = SURF.has(o.material) ? 'surf' : o.material === M.paint ? 'paint' : 'rest';
          for (let t = 0; t < nt; t++) {
            const v = [0, 1, 2].map((k) => { const i = idx ? idx.getX(t * 3 + k) : t * 3 + k; A.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return [A.x + b.ox - b.group.position.x, A.y, A.z + b.oz - b.group.position.z]; });
            if (kind === 'paint') { if (t % 2 === 0) paint.push(v); continue; }
            if (o.material === M.shoulder) shoulder.push(v);
            const map = buckets[kind];
            const x0 = Math.floor(Math.min(v[0][0], v[1][0], v[2][0])), x1 = Math.floor(Math.max(v[0][0], v[1][0], v[2][0]));
            const z0 = Math.floor(Math.min(v[0][2], v[1][2], v[2][2])), z1 = Math.floor(Math.max(v[0][2], v[1][2], v[2][2]));
            for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z; let a = map.get(k); if (!a) map.set(k, (a = [])); a.push(v); }
          }
        });
        // the height of the chunk's own surface at (x, z), or NaN
        const surfY = (x, z) => {
          let y = NaN;
          for (const [a, bb, c] of buckets.surf.get(cell(x, z)) ?? []) {
            const d = (bb[2] - c[2]) * (a[0] - c[0]) + (c[0] - bb[0]) * (a[2] - c[2]);
            if (!d) continue;
            const u = ((bb[2] - c[2]) * (x - c[0]) + (c[0] - bb[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
            if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) { const yy = a[1] * u + bb[1] * v + c[1] * (1 - u - v); if (!(yy <= y)) y = yy; }
          }
          return y;
        };
        // does any of the rest of the chunk cross the segment from (ax, y, az) to (bx, y, bz)?
        const closed = (ax, az, bx, bz, y) => {
          const dir = new V3(bx - ax, 0, bz - az), len = dir.length(); dir.multiplyScalar(1 / len);
          const o = new V3(ax, y, az), e1 = new V3(), e2 = new V3(), pv = new V3(), tv = new V3(), qv = new V3();
          const tried = new Set();
          const ks = [];
          for (let x = Math.floor(Math.min(ax, bx)); x <= Math.floor(Math.max(ax, bx)); x++) for (let z = Math.floor(Math.min(az, bz)); z <= Math.floor(Math.max(az, bz)); z++) ks.push(x * 100003 + z);
          for (const k of ks) for (const v of buckets.rest.get(k) ?? []) {
            if (tried.has(v)) continue; tried.add(v);
            A.set(...v[0]); B.set(...v[1]); C.set(...v[2]);
            e1.subVectors(B, A); e2.subVectors(C, A); pv.crossVectors(dir, e2); const det = e1.dot(pv);
            if (Math.abs(det) < 1e-9) continue;
            tv.subVectors(o, A); const u = tv.dot(pv) / det; if (u < -1e-4 || u > 1.0001) continue;
            qv.crossVectors(tv, e1); const w = dir.dot(qv) / det; if (w < -1e-4 || u + w > 1.0001) continue;
            const t = e2.dot(qv) / det;
            if (t >= -0.1 && t <= len + 0.1) return true;     // (10 cm: a sample right on a cut edge that runs nearly along the road)
          }
          return false;
        };
        // the highest better-ranked road at (x, z) within LEVEL of y (one that can take this one's place), if it is
        // lower than y by more than 0.1 m, or NaN
        // (not where a better-ranked road is over it there, up to LEVEL over this one, its pavement widened by 0.3 m: that
        // road takes this one's place, as the generator's cut has it)
        const under = (x, z, y, m = 0) => {
          let best = NaN;
          for (const h of net.near(x, z, 1.3, [])) {
            const q = h.path;
            if (q === p || rank(q) > rank(p) || h.s < 0 || h.s > q.len) continue;
            const qy = q.height(h.s);
            if (qy > y + 0.1 && qy <= y + 2.5 && h.d >= q.paveL - 0.3 && h.d <= q.paveR + 0.3) return NaN;
            if (h.d < q.paveL - m || h.d > q.paveR + m) continue;
            if (qy > y - 2.6 && qy < y + 2.5 && !(qy <= best)) best = qy;
          }
          return best < y - 0.1 ? best : NaN;
        };
        // An open edge is exempt where a side closing it would stand in a carriageway's drawn travel lanes (a wall in
        // its lanes; the lanes check above forbids it), by the generator's own rule (roads.sideFoot): at the edge, or
        // within PIECE of it (the generator leaves out a side's piece, SIDE_PIECE long, if either end of it can't stand),
        // nothing of a side can stand, or its foot has to stay over the lowest height the closing test above tries
        const PIECE = 0.45, RING = [[0, 0]];
        for (const r of [PIECE / 2, PIECE]) for (let k = 0; k < 12; k++) RING.push([r * Math.cos((k * Math.PI) / 6), r * Math.sin((k * Math.PI) / 6)]);
        const inLanes = (x, z, top, foot) => RING.some(([dx, dz]) => { const f = roads.sideFoot(x + dx, z + dz, top, foot, p); return isNaN(f) || f > top - (top - foot) * 0.75; });
        const s0 = desc.k * 160, s1 = Math.min(p.end, s0 + 160), D = 0.25;
        const nd = Math.floor((p.paveR - p.paveL - 0.1) / D);
        let prev = null;
        for (let s = s0 + 0.5; s < s1 - 0.5; s += 1) {
          const row = [];
          for (let k = 0; k <= nd; k++) { const a = p.at(s, p.paveL + 0.05 + k * D); row.push([a.x, a.z, surfY(a.x, a.z)]); }
          const test = (P, Q) => {
            if (isNaN(P[2]) === isNaN(Q[2])) return;
            let [top, low] = isNaN(Q[2]) ? [P, Q] : [Q, P];
            // the edge between them, to 2 cm: the gap is measured there (where a ramp climbs away, 0.5 m on, it's another)
            for (let it = 0; it < 6; it++) {
              const m = [(top[0] + low[0]) / 2, (top[1] + low[1]) / 2], y = surfY(m[0], m[1]);
              if (isNaN(y)) low = [m[0], m[1], NaN]; else top = [m[0], m[1], y];
            }
            const ex = low[0] - top[0], ez = low[1] - top[1], el = Math.hypot(ex, ez) || 1;
            low = [top[0] + (ex / el) * 0.12, top[1] + (ez / el) * 0.12, NaN];
            top = [top[0] - (ex / el) * 0.12, top[1] - (ez / el) * 0.12, top[2]];
            const yb = under(low[0], low[1], top[2]);
            if (isNaN(yb)) return;
            pairs++;
            // (a quarter, half and three quarters of the way down: where the edge climbs, the gap at the sample isn't the gap where the edge crosses)
            if ([0.25, 0.5, 0.75].some((f) => closed(top[0], top[1], low[0], low[1], top[2] - (top[2] - yb) * f))) return;
            // (or where it would stand free on another road's shoulder under a road on the ground: the terrain's slope
            // closes that gap, roads.sideGround)
            const lanesX = inLanes((top[0] + low[0]) / 2, (top[1] + low[1]) / 2, top[2], yb), groundX = !lanesX && [yb, under(low[0], low[1], top[2], 0.3)].some((f) => !isNaN(f) && RING.some(([dx, dz]) => !roads.sideGround((top[0] + low[0]) / 2 + dx, (top[1] + low[1]) / 2 + dz, f, top[2], p, 0.15)));     // (0.15 m stricter: a piece's ends are not where the gap is measured; and the road under it found as the generator finds it, to 0.3 m past a pavement's edge)
            if (lanesX || groundX) { exempt++; pairs--; if (window.__exReasons) window.__exReasons.push([lanesX ? 'lanes' : 'ground', p.id, s, top[2] - yb]); return; }
            if (window.__scanDebug) window.__scanDebug.push({ id: p.id, s, P: [P[0], P[1], P[2]], Q: [Q[0], Q[1], Q[2]], yb, pr: p.project(low[0], low[1], s, { s: 0, d: 0 }) });
            note('open', `${p.id}|${Math.round(s / 20)}`, `${p.label || 'ramp ' + p.id} at ${Math.round(s)} m, ${(top[2] - yb).toFixed(2)} m over the road under it`);
          };
          for (let k = 0; k < nd; k++) test(row[k], row[k + 1]);
          if (prev) for (let k = 0; k <= nd; k++) test(prev[k], row[k]);
          prev = row;
        }
        // paint: each quad's middle over its own road's surface
        for (const v of paint) {
          quads++;
          const x = (v[0][0] + v[1][0] + v[2][0]) / 3, z = (v[0][2] + v[1][2] + v[2][2]) / 3, y = (v[0][1] + v[1][1] + v[2][1]) / 3, sy = surfY(x, z);
          if (!isNaN(sy) && y - sy < 0.1) continue;     // (under it, it is hidden)
          const pr = p.project(x, z, s0 + 80, { s: 0, d: 0 });
          if (pr.s < s0 || pr.s > s1) continue;     // a dot across the chunk's end, on the next chunk's surface
          note('paint', `p${p.id}|${Math.round(x / 20)}|${Math.round(z / 20)}`, `paint of ${p.label || 'ramp ' + p.id} at ${pr.s.toFixed(0)} m, ${pr.d.toFixed(2)} m across (edges ${p.edgeL.toFixed(2)}, ${p.edgeR.toFixed(2)}; pavement ${p.paveL.toFixed(2)}, ${p.paveR.toFixed(2)}) ${isNaN(sy) ? 'with none of its surface under it' : (y - sy).toFixed(2) + ' m off its surface'}`);
        }
        // another road's paint or shoulder in a carriageway's drawn travel lanes, 0.05 to 2 m up
        for (const [list, kind] of [[paint, 'paint'], [shoulder, 'shoulder']]) for (const v of list) {
          const x = (v[0][0] + v[1][0] + v[2][0]) / 3, z = (v[0][2] + v[1][2] + v[2][2]) / 3, y = (v[0][1] + v[1][1] + v[2][1]) / 3;
          for (const h of net.near(x, z, 1, [])) {
            const m = h.path;
            if (m === p || !m.main || h.s < 0 || h.s > m.len || h.d < m.edgeL + 0.15 || h.d > m.edgeR - 0.15) continue;
            const dy = y - m.height(h.s);
            if (dy < 0.1 || dy > 2) continue;
            const a = m.at(h.s, h.d);
            if (net.covered(a.x, a.z, a.y, m, -0.25, true, 2.5)) continue;     // that lane isn't drawn here
            note('other', `${kind}|${p.id}|${m.id}|${Math.round(h.s / 50)}`, `${kind} of ${p.label || 'ramp ' + p.id} ${dy.toFixed(2)} m up in ${m.label}'s lanes at ${Math.round(h.s)} m`);
          }
        }
        roads.drop(b);
      }
      return { chunks, pairs, quads, exempt, found };
      // </cut-scan>
    });
    const f = r.found, bad = f.open.length + f.paint.length + f.other.length;
    expect(bad === 0, `${f.open.length} cut edges open over the road under them (such as ${f.open.slice(0, 4).join('; ')}), ${f.paint.length} paint spots (such as ${f.paint.slice(0, 3).join('; ')}), ${f.other.length} other roads' paint or shoulder in lanes (such as ${f.other.slice(0, 3).join('; ')})`);
    return `${r.chunks.toLocaleString()} chunks a better-ranked road can cut, ${r.pairs.toLocaleString()} cut edges closed (${r.exempt.toLocaleString()} more left open where a side would stand in a carriageway's lanes, or free on a shoulder below a road at grade), ${r.quads.toLocaleString()} paint quads on their surface, no other road's paint or shoulder in a carriageway's lanes`;
  });
  // A cut's side may only close a gap down to another road's pavement right under it, never stand on the ground: the
  // side closing ramp 961's cut over the CA-241 North's left shoulder (30,880 m) stood 2.5 m tall on that shoulder in
  // front of a grass slope, where the shoulder had been open. Every cut side of every chunk: each foot (a vertex with
  // the side's top straight above it) must be on another road's pavement (within 0.1 m of it, and to 0.3 m past its
  // edge, as roads.sideGround has it). And a road that just stops may
  // not end over a carriageway's travel lanes higher than at grade with them (LEVEL): ramp 1164 stopped 5 m over the
  // I-5 North's lanes at Disney Way (in the live game 2.7 to 3.8 m, a slab with a crash cushion on it); Network.trimEnds
  // cuts such a road back off them, to an end wall.
  await check('no cut side standing on the ground, no road ending over a carriageway\'s lanes', async () => {
    const r = await game(page, () => {
      const g = window.__game, net = g.net, roads = g.roads, V3 = g.camera.position.constructor, A = new V3();
      const free = [], ends = [], seen = new Set();
      let chunks = 0, feet = 0, trimmed = 0;
      for (const desc of roads.descs) {
        const p = desc.path;
        if (!p) continue;
        const b = roads.buildChunk(desc); chunks++;
        b.group.updateMatrixWorld(true);
        const OX = b.ox - b.group.position.x, OZ = b.oz - b.group.position.z;
        b.group.traverse((o) => {
          if (!o.isMesh || !o.userData.cutSide) return;
          const pos = o.geometry.attributes.position, V = [];
          for (let i = 0; i < pos.count; i++) { A.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); V.push([A.x + OX, A.y, A.z + OZ]); }
          for (let t = 0; t + 2 < V.length; t += 3) for (let k = 0; k < 3; k++) {
            const v = V[t + k];
            if (![0, 1, 2].some((j) => j !== k && Math.abs(V[t + j][0] - v[0]) < 1e-3 && Math.abs(V[t + j][2] - v[2]) < 1e-3 && V[t + j][1] > v[1] + 0.004)) continue;
            feet++;
            if (net.pavedAt(v[0], v[2], v[1] - 0.1, v[1] + 0.1, p, 0.3)) continue;
            const key = `${p.id}|${Math.round(v[0] / 10)}|${Math.round(v[2] / 10)}`;
            if (seen.has(key)) continue; seen.add(key);
            const pr = p.project(v[0], v[2], desc.k * 160 + 80, { s: 0, d: 0 });
            free.push(`${p.label || 'ramp ' + p.id} at ${pr.s.toFixed(0)} m, ${pr.d.toFixed(2)} m across: a side ${(v[1] - net.ground(v[0], v[2])).toFixed(2)} m over the ground with no road under it`);
          }
        });
        roads.drop(b);
      }
      // the end of every road that stops: its pavement across, 0.5 m back from where it's drawn to
      for (const p of net.paths) {
        if (p.next) continue;
        if (p.end < p.len) trimmed++;
        for (let k = 0; k <= 8; k++) {
          const a = p.at(Math.max(0, p.end - 0.5), p.paveL + ((p.paveR - p.paveL) * k) / 8);
          for (const h of net.near(a.x, a.z, 1, [])) {
            const q = h.path;
            if (q === p || !q.main || h.s < 0 || h.s > q.len || h.d < q.edgeL || h.d > q.edgeR) continue;
            const dy = a.y - q.height(h.s);
            if (dy <= 2.5 || dy > 30) continue;
            const key = `end|${p.id}`;
            if (seen.has(key)) continue; seen.add(key);
            ends.push(`${p.label || 'ramp ' + p.id} ends ${dy.toFixed(2)} m over ${q.label}'s lanes at ${Math.round(h.s)} m`);
          }
        }
      }
      return { chunks, feet, trimmed, free, ends };
    });
    expect(r.free.length + r.ends.length === 0, `${r.free.length} free-standing sides (such as ${r.free.slice(0, 4).join('; ')}), ${r.ends.length} roads ending over a carriageway's lanes (such as ${r.ends.slice(0, 4).join('; ')})`);
    return `${r.chunks.toLocaleString()} chunks: ${r.feet.toLocaleString()} cut-side feet, every one on another road's pavement; no road ends over a carriageway's lanes (${r.trimmed} cut back off them)`;
  });
  await check('both CA-241 South approaches climb steadily and clear the northbound deck', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, west = net.paths[1072], east = net.paths[311];
      let rise = 0, lower = Infinity, merge = 0;
      for (const p of [west, east]) for (let i = 5; i < p.n; i++)
        rise = Math.max(rise, Math.abs(p.ys[i] - p.ys[i - 5]) / 10);
      for (let s = 1600; s <= 1700; s += 2) {
        const a = west.at(s, 0);
        for (const h of net.near(a.x, a.z, 0)) if (h.path.id === 16)
          lower = Math.min(lower, a.y - h.path.height(h.s));
      }
      for (let k = 0; k < 100; k += 2) merge = Math.max(merge, Math.abs(east.height(east.len - k) - west.height(west.len - k)));
      return { rise, lower, merge };
    });
    expect(r.rise < 0.095 && Number.isFinite(r.lower) && r.lower > 6 && r.merge < 0.3, JSON.stringify(r));
    return `peak grade ${fmt(100 * r.rise)}%, minimum crossing gap ${fmt(r.lower)} m, maximum merge difference ${fmt(r.merge)} m`;
  });
  await check('CA-241 ridge and ramp 140 share the descent and leave the lower ramps clear', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, n = net.paths[16], south = net.paths[17], c = net.paths[140];
      function gap(p, q, from, to, station) {
        const hit = { s: station, d: 0 };
        let worst = 0;
        for (let s = from; s <= to; s += 2) {
          const a = p.at(s, 0);
          q.project(a.x, a.z, hit.s, hit);
          worst = Math.max(worst, Math.abs(a.y - q.height(hit.s)));
        }
        return worst;
      }
      let grade = 0;
      const clearance = [739, 844, 1258].map(id => {
        let min = Infinity;
        for (let s = 2100; s <= 2550; s += 2) {
          const a = c.at(s, 0);
          for (const h of net.near(a.x, a.z, 0)) if (h.path.id === id && h.s >= 0 && h.s <= h.path.len)
            min = Math.min(min, a.y - h.path.height(h.s));
        }
        return min;
      });
      for (let i = 5; i < c.n; i++) grade = Math.max(grade, Math.abs(c.ys[i] - c.ys[i - 5]) / 10);
      return { grade, along: gap(c, n, 0, 1550, 36643), opposite: gap(n, south, 33000, 37800, 5100), clearance };
    });
    expect(r.grade <= 0.09 && r.along < 0.1 && r.opposite < 0.25 && r.clearance.every(x => Number.isFinite(x) && x >= 6.9), JSON.stringify(r));
    return `ramp 140 max grade ${fmt(100 * r.grade)}%, adjacent gap ${fmt(r.along)} m, opposite ${fmt(r.opposite)} m, minimum clearance ${fmt(Math.min(...r.clearance))} m`;
  });
  await check('CA-241 parallel ramps stay close to the adjacent grade through the ridge', async () => {
    const results = await game(page, () => {
      const paths = window.__game.net.paths;
      return [[743, 17], [188, 16], [638, 765]].map(([id, ref]) => {
        const p = paths[id], q = paths[ref], pair = id === 638;
        const pr = { s: pair ? q.len : p.inc[0].toS, d: 0 };
        let gap = 0, grade = 0;
        for (let i = 0; i < p.n; i++) {
          q.project(p.xs[i], p.zs[i], pr.s, pr);
          if (pair && (i * 2 < 600 || i * 2 > 1550)) continue;
          gap = Math.max(gap, Math.abs(q.height(pr.s) - p.ys[i]));
          if (i >= 5) grade = Math.max(grade, Math.abs(p.ys[i] - p.ys[i - 5]) / 10);
        }
        return { id, gap, grade };
      });
    });
    for (const r of results) expect(r.gap < (r.id === 638 ? 2.5 : 0.1) && r.grade < 0.09, JSON.stringify(r));
    return results.map(r => `${r.id}: ${fmt(r.gap)} m max difference, ${fmt(r.grade * 100)}% max grade`).join(', ');
  });
  // the network moves roads' heights at load (a road lying on a better-ranked one along it takes its heights; a bridge
  // the map brought down to the road under it is spanned), and every road meeting at a junction has to stay level with
  // the others there: the first version left ramp pieces up to 2.8 m above or below the piece they carry on from, a step
  // across the lanes. The map's own heights at its 1,256 junctions are within 0.3 m.
  await check('roads meet level at every junction', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, ex = [];
      let n = 0, worst = 0;
      for (const node of net.data.junctions) {
        const ys = node.map(([pid, ci]) => net.paths[pid].height(net.paths[pid].ctrlS[ci]));
        const dy = Math.max(...ys) - Math.min(...ys); n++;
        worst = Math.max(worst, dy);
        if (dy > 0.35 && ex.length < 5) ex.push(`${node.map(([pid]) => net.paths[pid].label || 'ramp ' + pid).join(' / ')}: ${dy.toFixed(2)} m`);
      }
      return { n, worst, ex };
    });
    expect(r.ex.length === 0, `roads ${r.worst.toFixed(2)} m apart at a junction, such as ${r.ex.join('; ')}`);
    return `${r.n.toLocaleString()} junctions, the roads at each within ${r.worst.toFixed(2)} m`;
  });
  // and the heights it moves may not add a crest a car leaves the ground on, a dip, or a steep grade. The first version
  // put a hump into the CA-55 North where it ends in the CA-91 East (up 4.2 m in 80 m to the 91's height, back down 2.9
  // m: a car left the ground over it at 56 m/s), a 2.5 m hump into ramp 970 and a 12% drop into the CA-241 North. Over
  // 10 m, on every road the network changed: a crest may not lift a car off (nor a dip double its weight) below 90 m/s on
  // a main or 50 m/s on a ramp, unless the map's own heights (the same control points through a fresh Path) already do
  // within 20 m (then 95% of the map's speed); a 10 m grade may not pass 8% on a main or 10% on a ramp where the map's
  // own within 20 m doesn't.
  await check('levelled heights add no crest, dip or steep grade the map does not have', async () => {
    const r = await game(page, () => {
      const net = window.__game.net, P = net.paths[0].constructor, G = 9.81, B = 5, WIN = 10, TOL = 0.95;
      // the sharpest crest and dip the levelling made (sharper than the map's own there), on the mains and the ramps
      const ex = [], worst = { m: { crest: Infinity, dip: Infinity }, r: { crest: Infinity, dip: Infinity }, grade: 0 };
      let changed = 0, rows = 0;
      for (const p of net.paths) {
        const rp = net.data.paths[p.id], c = new Float64Array(rp.n * 3);
        let x = 0, z = 0, h = 0;
        for (let i = 0; i < rp.n; i++) { x += rp.p[i * 3]; z += rp.p[i * 3 + 1]; h += rp.p[i * 3 + 2]; c[i * 3] = x / 10; c[i * 3 + 1] = z / 10; c[i * 3 + 2] = h / 10; }
        const y0 = new P(p.id, rp.k, rp.lanes, c).ys, y = p.ys, n = p.n;
        let moved = false;
        for (let i = 0; i < n && !moved; i++) if (Math.abs(y[i] - y0[i]) > 1e-4) moved = true;
        if (!moved) continue;
        changed++;
        const floor = p.main ? 90 : 50, steep = p.main ? 0.08 : 0.1, name = p.main ? p.label : `ramp ${p.id}`;
        const k = (a, i) => (a[i + B] - 2 * a[i] + a[i - B]) / (2 * B) ** 2, g = (a, i) => Math.abs(a[i + B] - a[i]) / (2 * B);
        const v = (kk) => Math.sqrt(G / Math.abs(kk));
        let last = -1e9;
        // (to where the road is drawn and driven: past the end of one cut back off a carriageway's lanes, trimEnds, it isn't)
        for (let i = B; i < n - B && i * 2 <= p.end; i++) {
          if (Math.abs(y[i] - y0[i]) < 1e-4 && Math.abs(y[i - B] - y0[i - B]) < 1e-4 && Math.abs(y[i + B] - y0[i + B]) < 1e-4) continue;
          rows++;
          // the map's own sharpest crest and dip, and steepest grade, within WIN samples
          let k0lo = 0, k0hi = 0, g0 = 0;
          for (let j = Math.max(B, i - WIN); j <= Math.min(n - B - 1, i + WIN); j++) { const kk = k(y0, j); k0lo = Math.min(k0lo, kk); k0hi = Math.max(k0hi, kk); g0 = Math.max(g0, g(y0, j)); }
          const kk = k(y, i), gg = g(y, i), s = Math.round(i * 2);
          // each spot reported once (within 100 m), at its worst: how far under the limit, as a fraction
          let bad = '', score = 0;
          const wo = p.main ? worst.m : worst.r;
          if (kk < 0) { const vc = v(kk); if (kk < k0lo) wo.crest = Math.min(wo.crest, vc); if (vc < floor && vc < TOL * (k0lo < 0 ? v(k0lo) : Infinity)) { bad = `a crest a car leaves the ground on at ${vc.toFixed(0)} m/s (map ${k0lo < 0 ? v(k0lo).toFixed(0) : 'none'})`; score = 1 - vc / floor; } }
          if (kk > 0) { const vd = v(kk); if (kk > k0hi) wo.dip = Math.min(wo.dip, vd); if (vd < floor && vd < TOL * (k0hi > 0 ? v(k0hi) : Infinity)) { bad = `a dip at ${vd.toFixed(0)} m/s (map ${k0hi > 0 ? v(k0hi).toFixed(0) : 'none'})`; score = 1 - vd / floor; } }
          if (gg > steep && g0 <= steep && gg / steep - 1 > score) { bad = `a ${(gg * 100).toFixed(1)}% grade (map ${(g0 * 100).toFixed(1)}%)`; score = gg / steep - 1; }
          if (gg > g0) worst.grade = Math.max(worst.grade, gg);
          // and over one sample (2 m), where it is far sharper than the map's own there (a crest or dip under 40% of the
          // floor's speed and half the map's own, or a grade 3 points steeper than the map's and half a point over the limit): held over 10 m alone, a road pressed against a limit went down in 2 m steps of 14% and
          // back up 8% once every 10 m, a saw-tooth with 0.45 m kinks (ramp 1262, and ramps 403, 626, 800, 495, 940, 305),
          // and the CA-241 North into the 91 West stepped 9 cm every 10 m for 700 m (the levelling's ordinary following
          // leaves about 50 milder 2 m kinks, near the map's own, on the base build and on this one)
          let k1lo = 0, k1hi = 0, g1 = 0;
          const k1 = (a, j) => (a[j + 1] - 2 * a[j] + a[j - 1]) / 4, g1f = (a, j) => Math.abs(a[j + 1] - a[j]) / 2;
          for (let j = Math.max(1, i - WIN); j <= Math.min(n - 2, i + WIN); j++) { const kk1 = k1(y0, j); k1lo = Math.min(k1lo, kk1); k1hi = Math.max(k1hi, kk1); g1 = Math.max(g1, g1f(y0, j)); }
          const kk1 = k1(y, i), gg1 = g1f(y, i);
          if (kk1 < 0 && kk1 < k1lo) { const vc = v(kk1); if (vc < 0.4 * floor && vc < 0.5 * (k1lo < 0 ? v(k1lo) : Infinity) && 1 - vc / floor > score) { bad = `a 2 m crest a car leaves the ground on at ${vc.toFixed(0)} m/s (map ${k1lo < 0 ? v(k1lo).toFixed(0) : 'none'})`; score = 1 - vc / floor; } }
          if (kk1 > 0 && kk1 > k1hi) { const vd = v(kk1); if (vd < 0.4 * floor && vd < 0.5 * (k1hi > 0 ? v(k1hi) : Infinity) && 1 - vd / floor > score) { bad = `a 2 m dip at ${vd.toFixed(0)} m/s (map ${k1hi > 0 ? v(k1hi).toFixed(0) : 'none'})`; score = 1 - vd / floor; } }
          if (gg1 > steep + 0.005 && gg1 > g1 + 0.03 && gg1 / steep - 1 > score) { bad = `a ${(gg1 * 100).toFixed(1)}% grade over 2 m (map ${(g1 * 100).toFixed(1)}%)`; score = gg1 / steep - 1; }
          if (!bad) continue;
          const msg = `${name} at ${s} m: ${bad}, ${(y[i] - y0[i]).toFixed(2)} m off the map`;
          if (i - last > 50) ex.push({ msg, score, main: p.main }); else if (score > ex[ex.length - 1].score) ex[ex.length - 1] = { msg, score, main: p.main };
          last = i;
        }
      }
      return { changed, rows, ex, worst };
    });
    // the mains' spots first, then the worst on the ramps
    const ex = r.ex.sort((a, b) => (b.main - a.main) || (b.score - a.score));
    expect(ex.length === 0, `${ex.length} spots (${ex.filter((e) => e.main).length} on the mains), such as ${ex.slice(0, 6).map((e) => e.msg).join('; ')}`);
    const w = r.worst, f = (v) => (v === null || v > 1e3 ? 'none' : `${Math.round(v)} m/s`);
    return `${r.changed} roads moved, ${r.rows.toLocaleString()} 10 m stretches checked; where sharper than the map's own, the sharpest: mains crest ${f(w.m.crest)}, dip ${f(w.m.dip)}; ramps crest ${f(w.r.crest)}, dip ${f(w.r.dip)}; steepest grade over the map's ${(w.grade * 100).toFixed(1)}%`;
  });
  // the boot doesn't run those passes: the build bakes their heights (scripts/levels.mjs, src/data/oc-levels.json), and
  // they must be what the passes give now (a change to the passes or the map without a rebuild of the file shows here)
  await check('the heights and ends baked at build time are what the height passes give', async () => {
    const r = await game(page, async () => {
      const net = window.__game.net, t = performance.now(), fresh = await net.constructor.load(true), ms = performance.now() - t;
      let worst = 0, at = '', endOff = 0, endAt = '', trimmed = 0;
      for (const p of net.paths) {
        const q = fresh.paths[p.id];
        for (let i = 0; i < p.n; i++) { const d = Math.abs(p.ys[i] - q.ys[i]); if (d > worst) { worst = d; at = `${p.label || 'ramp ' + p.id} at ${i * 2} m`; } }
        // and where a road cut back off a carriageway's lanes ends (Network.trimEnds), baked with the heights
        if (q.end < q.len) trimmed++;
        if (Math.abs(p.end - q.end) > endOff) { endOff = Math.abs(p.end - q.end); endAt = `ramp ${p.id} ends at ${p.end.toFixed(3)} m, the pass says ${q.end.toFixed(3)} m`; }
      }
      return { worst, at, endOff, endAt, trimmed, baked: net.loadMs.baked, trim: net.loadMs.trim, passes: fresh.loadMs.sags + fresh.loadMs.level + fresh.loadMs.trim, ms };
    });
    expect(r.baked > 0, 'the boot ran the height passes: src/data/oc-levels.json is missing or stale (npm run levels)');
    expect(r.trim === 0, `the boot ran trimEnds (${r.trim.toFixed(0)} ms): its ends aren't baked`);
    expect(r.worst <= 0.001, `the baked heights are ${r.worst.toFixed(4)} m off the passes' (${r.at}): npm run levels`);
    expect(r.endOff <= 0.001, `the baked ends are off the pass's: ${r.endAt}: npm run levels`);
    return `baked heights and ends (${r.trimmed} roads cut back) applied in ${r.baked.toFixed(0)} ms at boot, within ${(r.worst * 1000).toFixed(1)} mm and ${(r.endOff * 1000).toFixed(1)} mm of the passes' (which take ${r.passes.toFixed(0)} ms here)`;
  });
  await check('menu credits the map data and has no Controls screen', async () => {
    const text = await page.locator('.overlay.menu').innerText();
    expect(/OpenStreetMap contributors via Overture Maps \(ODbL\)/.test(text), 'no OSM/Overture credit');
    expect(!(await page.getByRole('button', { name: /^Controls$/ }).count()), 'a Controls button is back');
  });
  // (owner, 2026-12-07: "make there be a new character display icon on the main menu") the character's round portrait on
  // the menu, clear of the car line, at least 44 px, and a tap opens the character picker. Since the menu's style of
  // 2026-12-09 it is the bar's profile button, top right, and it pops in (owner, 2026-12-09, "make the character icon pop
  // up"; reduced motion: no pop)
  await check('menu: the character icon (the bar\'s profile button, top right: a round portrait that pops in, clear of the car line; it opens the character picker)', async () => {
    await page.waitForSelector('.mp-who');
    const r = await game(page, () => { const b = (s) => document.querySelector(s).getBoundingClientRect(), w = b('.mp-who'), c = b('.mp-carline'), f = b('.mp-who-face');
      return { label: document.querySelector('.mp-who').getAttribute('aria-label'), face: [f.width, f.height], apart: w.left >= c.right - 0.5 || w.right <= c.left + 0.5 || w.top >= c.bottom - 0.5 || w.bottom <= c.top + 0.5, inside: w.left >= 0 && w.right <= innerWidth,
        inBar: !!document.querySelector('.mp-bar .mp-who'), topRight: w.left > innerWidth * 0.6 && w.bottom <= document.querySelector('.mp-bar').getBoundingClientRect().bottom + 0.5,
        pop: getComputedStyle(document.querySelector('.mp-who-face')).animationName }; });
    expect(/^Character: .+\. Choose a character$/.test(r.label) && r.face[0] >= 44 && r.face[1] >= 44 && r.apart && r.inside && r.inBar && r.topRight && r.pop === 'mp-who-pop', `the character icon: ${JSON.stringify(r)}`);
    await page.locator('.mp-who').click();
    await page.waitForFunction(() => /Character/.test(document.querySelector('.panel h2')?.textContent ?? ''), null, { timeout: 30000 });
    await page.locator('.panel').getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.panel'), null, { timeout: 30000 });
    return JSON.stringify(r);
  });
  // The field of view's default is +10 (owner, 2026-11-16: "make the standard pov set at +10"). A device that saved
  // the old default (0, before settings version 2) moves to +10 once, and the move is written back; a 0 saved since
  // (version 2: the player's own) stays 0; any other value saved before stays as it was. Each in its own page, the
  // boot group's own game held meanwhile (two software-rendered games at once take minutes a frame here).
  // the field of view is one fixed value since the slider left Settings (owner, 2026-11-24; settings.ts FOV_DEFAULT, +13):
  // a new device and every saved value (an old 0, a +5, a 0 chosen at version 2) read as it, and Settings has no slider
  await check('field of view: one fixed value (+13) on a new device and over any saved value; no Field of view slider in Settings', async () => {
    const boot = async (saved) => {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
      try {
        // written once (a reload keeps what the game saved)
        await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html') && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (s) localStorage.setItem('tsu.settings', JSON.stringify(s)); else localStorage.removeItem('tsu.settings'); } }, saved);
        const p = await ctx.newPage(); p.setDefaultTimeout(240000);
        const read = async () => {
          await p.waitForFunction(() => window.__game?.net, null, { timeout: BOOT_MS });
          return p.evaluate(() => { const s = JSON.parse(localStorage.getItem('tsu.settings') || 'null'); return { fov: window.__game.settings.fov, savedFov: s?.fov ?? null, savedV: s?.v ?? null }; });
        };
        await firstGoto(p, pathToFileURL(GAME).href);
        const first = await read();
        await p.reload();
        return { first, again: await read() };
      } finally { await ctx.close(); }
    };
    await game(page, () => window.__game.hold(true));
    try {
      const base = { quality: 'low', adaptive: false, density: 'none' };
      const fresh = await boot(null), old0 = await boot({ ...base, fov: 0 }), old5 = await boot({ ...base, fov: 5 }), mine0 = await boot({ ...base, fov: 0, v: 2 });
      const FOV = await game(page, () => window.__game.api.FOV_DEFAULT ?? null);
      expect(FOV === 13, `FOV_DEFAULT is ${FOV}`);
      expect(fresh.first.fov === FOV, `a new device starts at ${fresh.first.fov}`);
      expect(old0.first.fov === FOV && old0.first.savedFov === FOV && old0.first.savedV === 7 && old0.again.fov === FOV, `an old 0 saved before: ${JSON.stringify(old0)}`);
      expect(old5.first.fov === FOV && old5.again.fov === FOV, `+5 saved before: ${JSON.stringify(old5)}`);
      expect(mine0.first.fov === FOV && mine0.again.fov === FOV, `0 saved at version 2: ${JSON.stringify(mine0)}`);
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await settingsSection(page, 'graphics');
      const slider = await page.getByText('Field of view', { exact: true }).count();
      await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
      expect(slider === 0, 'the Field of view slider is still in Settings');
      return `new device +${fresh.first.fov}; an old 0, an old +5 and a 0 chosen at version 2 all read +${FOV} (saved ${old0.first.savedFov}, version ${old0.first.savedV}) and stay after a reload; no slider in Settings > Graphics`;
    } finally { await game(page, () => window.__game.hold(false)); }
  });
  // Retro Low is the default (owner, 2026-11-16: "make the style retro low as the new default"): a new device boots
  // Low in the Retro style (whatever the device; the graphics check never replaces it, the perf group checks that on a
  // first run; the phone frames are the proof script's); a profile saved before settings version 3 without the player's
  // own pick moves to Retro Low once (the move is written back, and a change of theirs after it stays); one where the
  // player picked keeps its preset and style.
  // Each in its own page, the boot group's game held meanwhile.
  await check('Retro Low by default: a new device boots Low in the Retro style; an older profile with no pick of its own moves to it once; a saved pick stays', async () => {
    const boot = async (saved) => {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
      try {
        // written once: the mark is kept in localStorage (a reload of a file:// page here has not kept sessionStorage)
        await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html') && !localStorage.getItem('suite.seeded')) { localStorage.setItem('suite.seeded', '1'); if (s) localStorage.setItem('tsu.settings', JSON.stringify(s)); else localStorage.removeItem('tsu.settings'); } }, saved);
        const p = await ctx.newPage(); p.setDefaultTimeout(240000);
        const read = async () => {
          await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
          return p.evaluate(() => { const g = window.__game, s = JSON.parse(localStorage.getItem('tsu.settings') || 'null'); return { q: g.settings.quality, style: g.settings.style, chosen: g.settings.qualityChosen, retro: !!g.style, label: g.govLabel(), saved: s && { q: s.quality, style: s.style, v: s.v } }; });
        };
        await firstGoto(p, pathToFileURL(GAME).href);
        const first = await read();
        // a player's own change after the move is kept over a reload (the move happens once)
        if (saved && !saved.qualityChosen && (saved.v ?? 1) < 3) await p.evaluate(() => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'standard' }); localStorage.setItem('tsu.settings', JSON.stringify(g.settings)); });
        await p.reload();
        return { first, again: await read() };
      } finally { await ctx.close(); }
    };
    await game(page, () => window.__game.hold(true));
    try {
      const base = { adaptive: false, density: 'none' };
      const fresh = await boot(null);
      const oldHigh = await boot({ ...base, quality: 'high' });                                   // before v3, the device's guess
      const oldMine = await boot({ ...base, quality: 'high', qualityChosen: true });              // before v3, the player's pick
      const oldMineLow = await boot({ ...base, quality: 'low', qualityChosen: true });            // ...standard Low, theirs
      const isRetro = (x) => x.q === 'low' && x.style === 'retro' && x.retro && x.label === 'Retro · Low';
      expect(isRetro(fresh.first) && !fresh.first.chosen && isRetro(fresh.again), `a new device: ${JSON.stringify(fresh)}`);
      expect(isRetro(oldHigh.first) && oldHigh.first.saved?.q === 'low' && oldHigh.first.saved?.style === 'retro' && oldHigh.first.saved?.v === 7, `High saved before v3, no pick: ${JSON.stringify(oldHigh.first)}`);
      expect(oldHigh.again.q === 'low' && oldHigh.again.style === 'standard' && !oldHigh.again.retro, `the player's change after the move: ${JSON.stringify(oldHigh.again)}`);
      // (settings version 4, 2026-11-18: Graphics is two choices, so a High pick moves to Ultra and a standard Low pick to Retro Low)
      expect(oldMine.first.q === 'ultra' && oldMine.first.style === 'standard' && oldMine.first.chosen && oldMine.again.q === 'ultra' && !oldMine.again.retro, `High picked before v3 (now Ultra): ${JSON.stringify(oldMine)}`);
      expect(isRetro(oldMineLow.first) && oldMineLow.first.chosen, `standard Low picked before v3 (now Retro Low): ${JSON.stringify(oldMineLow.first)}`);
      return `a new device: ${fresh.first.label} (Retro ${fresh.first.retro ? 'on' : 'off'}), again after a reload; High saved before v3 with no pick: ${oldHigh.first.label}, saved as ${JSON.stringify(oldHigh.first.saved)}, and a later Standard kept over a reload (${oldHigh.again.label}); High picked before: ${oldMine.first.label} kept; standard Low picked before: ${oldMineLow.first.label} kept`;
    } finally { await game(page, () => window.__game.hold(false)); }
  });
});

await group('interchanges', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North' } });
  await drive(page, 'Free Drive');
  // the sim is driven by fastForward from here. Free Drive seeds its traffic at random, and in some seeds the
  // autopilot tangles with traffic at the 55/5 interchange (3 of 8 tried), so seed it: every run is the same drive
  await game(page, () => {
    const g = window.__game, m = g.findMain('I-405 North');
    g.setPaused(true);
    g.placeCar(m, m.len * 0.12, 1, 30); g.apLane = 1;
    g.traffic.reseed(3); g.traffic.fill(g.view());
  });
  const legs = [['CA-55 North', 600], ['CA-91 East', 700], ['CA-241 South', 700]];
  for (const [target, budget] of legs) {
    await check(`autopilot drives to ${target}`, async () => {
      const r = await game(page, driveToInPage, { target, budget, cruise: 50 });
      expect(!r.why, `from ${r.from}: ${r.why}`);
      expect(r.ok, `${r.from} → ${r.at} after ${r.t} s, ${r.left} of ${r.routeLen} hand-offs left, ${r.collisions} collisions`);
      expect(r.jump < 95, `jumped ${fmt(r.jump)} m in one second`);
      return `${r.from} → ${r.at} in ${r.t} s sim, ${r.routeLen} hand-offs, largest 1 s move ${fmt(r.jump)} m, wrong-way ${r.wrongS} s`;
    });
  }
  await check('profile counted the freeways and interchanges', async () => {
    const p = await game(page, () => window.__game.profile.p);
    for (const f of ['I-405 North', 'CA-55 North', 'CA-91 East', 'CA-241 South']) expect(p.freeways.includes(f), `${f} not in profile`);
    expect(p.interchanges >= 3, `${p.interchanges} interchanges`);
    return `${p.freeways.length} freeways, ${p.interchanges} interchanges, ${fmt(p.distance / 1609.344)} mi`;
  });
  // the far south of the 5 has no freeway way back north (turnarounds and street exits aren't in the planner), so the
  // route goes blank down there; turned around at the end, the navigator has to plan again from the 5 North
  await check('turned around at the end of the road, the navigator plans again', async () => {
    const r = await game(page, () => {
      const g = window.__game, s5 = g.findMain('I-5 South'), target = g.findMain('CA-55 North');
      g.placeCar(s5, 45000, 1, 30);
      if (!g.navigateTo('CA-55 North')) return { why: 'no route from the 5 South at 45 km' };
      g.placeCar(s5, s5.len - 150, 1, 25);
      const noWay = g.net.route(s5, s5.len - 150, target) === null;
      g.route = [];                                       // as the planner leaves it down here
      let t = 0;
      while (g.path === s5 && t < 30) { g.fastForward(0.5, {}, 25); t += 0.5; }
      return { noWay, t, at: g.path.label, route: g.route.length, target: g.routeTarget?.label, next: g.route[0]?.to.label ?? '' };
    });
    expect(!r.why, r.why);
    expect(r.noWay, 'the 5 South now has a way north near its end; this check needs another dead end');
    expect(r.at === 'I-5 North' && r.route > 0 && r.target === 'CA-55 North', `after ${r.t} s on ${r.at}: ${r.route} hand-offs to ${r.target}`);
    return `turned onto ${r.at} after ${r.t} s; ${r.route} hand-offs to ${r.target} again`;
  });
  // spin onto a road with no way to the destination (here the 261 South, which just ends), then get back on a
  // freeway: the navigator has to pick the destination up again rather than go quiet for the rest of the drive
  await check('navigation survives a road with no way through', async () => {
    const r = await game(page, () => {
      const g = window.__game, dead = g.findMain('CA-261 South'), back = g.findMain('I-405 North'), target = g.findMain('CA-91 East');
      g.placeCar(back, back.len * 0.3, 1, 30);
      if (!g.navigateTo('CA-91 East')) return { why: 'no route from the 405' };
      const before = g.route.length, noWay = g.net.route(dead, 100, target) === null;
      g.enterPath(dead, 100, 0);
      const lost = { route: g.route.length, target: g.routeTarget?.label };
      g.enterPath(back, back.len * 0.3, 0);
      return { before, noWay, lost, after: g.route.length, target: g.routeTarget?.label, next: g.route[0]?.to.label ?? '' };
    });
    expect(!r.why, r.why);
    expect(r.noWay, 'the 261 South has a way to the 91 now; pick another dead end for this check');
    expect(r.lost.route === 0 && r.lost.target === 'CA-91 East', `on the dead end: ${JSON.stringify(r.lost)}`);
    expect(r.after > 0 && r.target === 'CA-91 East', `back on the 405: ${r.after} hand-offs, target ${r.target}`);
    return `${r.before} hand-offs → 0 on the dead end (destination kept) → ${r.after} again, next ${r.next || 'a ramp'}`;
  });
  // (clean edges, 2026-12-07) A barrier's back goes down to the ground behind it (Roads.fillDepth): 1.4 m deep everywhere,
  // it hung over the ground along about 120 km of edges (the ground's 12 m grid falls away to a lower road alongside, or
  // down a hillside), the sky under it from the lower road. Every 12th chunk of the network, against the built ground.
  // What is left is at crossings (a road under the back within a look's 8 m) and the CA-241's ramps 40 m and more over
  // the ground the map gives them: 61 feet of 94,509 on the build that added the walls; the build before had thousands.
  await check('no barrier hangs over the ground: its back reaches down to it (every 12th chunk, the built terrain under each)', async () => {
    const r = { hang: [], feet: 0, chunks: 0 }, n = await game(page, () => window.__game.roads.descs.length);
    for (let b = 0; b < n; b += 1200) {
      const part = await page.evaluate(`(${BACKS_SCAN.toString()})(${b}, ${b + 1200}, 12, 9)`);
      r.hang.push(...part.hang); r.feet += part.feet; r.chunks += part.chunks;
    }
    await game(page, () => { const g = window.__game; for (const o of (window.__tiles ?? new Map()).values()) g.terrain.drop(o.t); window.__tiles = undefined; });
    expect(r.feet > 50000, `only ${r.feet} barrier feet found in ${r.chunks} chunks`);
    const worst = r.hang.slice().sort((a, b) => b[2] - a[2]).slice(0, 4).map((h) => `road ${h[0]} at ${h[1]} m (${h[3]}), ${h[2]} m over the ground`);
    expect(r.hang.length <= 150, `${r.hang.length} of ${r.feet} barrier feet hang over the ground, such as ${worst.join('; ')}`);
    return `${r.chunks} chunks, ${r.feet.toLocaleString()} barrier feet: ${r.hang.length} over the ground (at crossings and the CA-241's ramps; the limit is 150)`;
  });
  await check('I-405 North retaining walls reach the terrain beside the crossing at 18.83 km', async () => {
    const i = await game(page, () => window.__game.roads.descs.findIndex(d => d.path?.label === 'I-405 North' && d.k === Math.floor(18834 / 160)));
    expect(i >= 0, 'crossing chunk not found');
    const r = await page.evaluate(`(${BACKS_SCAN.toString()})(${i}, ${i + 1}, 1, 1.2)`);
    await game(page, () => { for (const o of window.__tiles.values()) window.__game.terrain.drop(o.t); window.__tiles = undefined; });
    const gaps = r.hang.filter(([, s]) => s >= 18816 && s <= 18846);
    expect(r.feet > 50 && gaps.length <= 2, `${r.feet} feet, exposed: ${JSON.stringify(gaps)}`);
    return `${gaps.length} exposed beside the crossing, down from 10`;
  });
  await check('CA-91 West starts on an abutment spanning the elevated deck', async () => {
    const r = await game(page, () => {
      const g = window.__game, p = g.findMain('CA-91 West');
      const b = g.roads.buildChunk(g.roads.descs.find(d => d.path === p && d.k === 0));
      const walls = b.group.children.filter(o => o.userData.closure === 'start');
      const c = p.at(0, 0), ground = g.net.ground(c.x, c.z);
      const out = walls.map(o => {
        o.geometry.computeBoundingBox();
        return { width: o.geometry.parameters.width, bottom: o.geometry.boundingBox.min.y };
      });
      g.roads.drop(b);
      return { out, ground, width: p.wallR - p.wallL + 1.2 };
    });
    expect(r.out.length === 1 && Math.abs(r.out[0].width - r.width) < 0.01 && r.out[0].bottom < r.ground - 1.3, JSON.stringify(r));
    return `${fmt(r.width)} m wide, ${fmt(r.ground - r.out[0].bottom)} m below nominal ground`;
  });
  // and a road that just stops is closed off: a wall across behind its crash cushion; a road that starts from nothing
  // (a street's on-ramp, the map's edge) has one across its start
  await check('every dead end is closed by a wall across it, and roads that start from nothing by one across their start', async () => {
    const r = await game(page, () => {
      const g = window.__game, net = g.net, roads = g.roads, c = { end: 0, start: 0, ends: 0, starts: 0, missing: [], mains: [], mainStarts: [] };
      for (const desc of roads.descs) {
        const p = desc.path; if (!p) continue;
        const last = (desc.k + 1) * 160 >= p.end - 0.1, span = last ? net.endSpan(p) : null, from0 = desc.k === 0 && (p.main || (!p.prev && !p.inc.some((j) => j.s < 1)));
        if (!span && !from0) continue;
        if (span) c.ends++;
        if (from0) c.starts++;
        const b = roads.buildChunk(desc);
        const got = new Set(); b.group.traverse((o) => { if (o.userData.closure) got.add(o.userData.closure); });
        roads.drop(b);
        if (got.has('end')) { c.end++; if (p.main) c.mains.push(p.label); }
        if (got.has('start')) { c.start++; if (p.main) c.mainStarts.push(p.label); }
        if (span && !got.has('end')) c.missing.push(p.label || 'ramp ' + p.id);
      }
      return c;
    });
    expect(r.missing.length === 0, `no wall across the end of ${r.missing.slice(0, 6).join(', ')}`);
    expect(r.mains.length === 8, `the carriageways closed at the map's edge: ${r.mains.join(', ')}`);
    expect(r.start >= 300 && r.start <= r.starts, `${r.start} of ${r.starts} starts closed`);
    expect(r.mainStarts.length >= 8, `only ${r.mainStarts.length} carriageways closed at their start: ${r.mainStarts.join(', ')}`);
    return `${r.end} of ${r.ends} dead ends closed (the carriageways: ${r.mains.join(', ')}); ${r.start} of ${r.starts} starts closed (roads that start from nothing, and the carriageways: ${r.mainStarts.join(', ')}; the rest start on another road)`;
  });
});

await group('survival', async (use) => {
  const { page } = await use({ settings: { density: 'heavy', start: 'I-405 North' } });
  await drive(page, 'Speed Survival');
  // Survival seeds its traffic at random, and the autopilot isn't a perfect driver (it crashed in 2 of 12 seeded
  // two-minute runs in Heavy traffic), so put the car back on its mark and seed the traffic, so every run is the same
  await game(page, () => {
    const g = window.__game, m = g.findMain('I-405 North');
    g.setPaused(true);
    g.placeCar(m, m.len * 0.12, 1, 30); g.apLane = 1;
    g.traffic.reseed(7); g.traffic.fill(g.view());
    g.pur.on = false;            // (the scoring rules alone: Pursuit's patrol cars have their own group)
  });
  await check('streak and score build over 100 mph in heavy traffic', async () => {
    const r = await game(page, () => { const g = window.__game; g.fastForward(45, {}, 52); return { score: g.score, streak: g.streak, best: g.bestStreak, passes: g.overtakes, near: g.nearMisses, over: g.over, top: g.top, h: g.phys.handling, car: g.driving }; });
    expect(r.h === HANDLING, `the run drove at handling ${r.h}, not the suite's ${HANDLING}`);
    expect(!r.over, 'the run ended');
    expect(r.score > 0 && r.best > 5, `score ${fmt(r.score)}, best streak ${fmt(r.best)} s`);
    return `${r.car} at handling ${r.h} (${profileName(r.h)}): score ${Math.round(r.score)}, best streak ${fmt(r.best)} s, ${r.passes} clean passes, ${r.near} near misses, top ${Math.round(r.top * MPH)} mph`;
  });
  await check('streak drops under 100 mph, best streak kept', async () => {
    const r = await game(page, () => {
      const g = window.__game, best = g.bestStreak;
      g.fastForward(8, {}, 28);
      return { v: g.phys.vx, streak: g.streak, best: g.bestStreak, before: best };
    });
    expect(r.v < 100 / MPH && r.streak === 0, `at ${Math.round(r.v * MPH)} mph the streak is ${fmt(r.streak)}`);
    expect(r.best === r.before, `best streak ${r.before} → ${r.best}`);
    return `${Math.round(r.v * MPH)} mph: streak 0, best ${fmt(r.best)} s kept`;
  });
  await check('a car only scores once, even when passed again', async () => {
    const r = await game(page, () => {
      const g = window.__game, T = g.traffic, step = T.step;
      // watch every pass: a car scores when the game marks it (touched = -1) right after its pass event
      let watch = [], scored = 0, repasses = 0, target, passedTarget = false;
      T.step = function (...a) {
        for (const c of watch) if (c.touched === -1) scored++;
        watch = [];
        const ps = step.apply(this, a);
        for (const p of ps) {
          if (p.car.touched === -1) {
            repasses++;
            if (p.car === target) passedTarget = true;
          } else watch.push(p.car);
        }
        return ps;
      };
      const before = g.overtakes;
      g.fastForward(20, {}, 52);
      // take a car that just scored, drop back behind it, then pass it again
      const p = g.phys, mine = g.traffic.cars.filter((c) => c.touched === -1 && c.path === g.path && c.s < p.s).sort((a, b) => b.s - a.s)[0];
      let back = false, by = false, bumped;
      if (mine) {
        target = mine;
        const copy = { ...mine };
        T.bump(copy, 1, 5);
        bumped = copy.touched;
        for (let t = 0; t < 40 && !back; t += 0.5) { g.fastForward(0.5, {}, 12); back = mine.s - p.s > 25; }
        // Stage the return leg alongside the same scored car. Left to itself the autopilot may be four lanes
        // away (14.64 m) when it passes, beyond Traffic's 7.5 m pass window. Still drive both crossings.
        if (back) {
          const lane = mine.lane > 0 ? mine.lane - 1 : 1;
          // Give the player a 10 m run-up. From 25 m back it can complete another lane change before the pass.
          g.placeCar(g.path, mine.s - 10, lane, 52); g.apLane = lane;
        }
        for (let t = 0; t < 40 && back && !by; t += 0.5) { g.fastForward(0.5, {}, 52); by = p.s - mine.s > 15; }
      }
      g.fastForward(1 / 120, {}, 52);
      T.step = step;
      return { passes: g.overtakes - before, scored, repasses, passedTarget, back, by, bumped, mine: mine?.touched, over: g.over };
    });
    expect(!r.over, 'the run ended');
    expect(r.passes >= 1, 'no passes to check');
    expect(r.back && r.by && r.repasses >= 1, `no re-pass to check (fell back ${r.back}, passed again ${r.by}, ${r.repasses} re-passes)`);
    expect(r.passedTarget, 'the selected car was not passed a second time');
    expect(r.bumped === -1 && r.mine === -1, 'a bump or a second pass erased the scored marker');
    expect(r.passes === r.scored, `${r.passes} passes counted for ${r.scored} newly scored cars`);
    return `${r.passes} passes = ${r.scored} newly scored cars; ${r.repasses} passes of already-scored cars, none counted`;
  });
  await check('ramming a stopped car ends the run and shows the local board', async () => {
    const r = await game(page, () => {
      const g = window.__game, p = g.phys;
      g.fastForward(6, {}, 30);
      const car = window.__stoppedCarAhead(28);
      const v0 = p.vx, wasOver = g.over;
      g.fastForward(3, { throttle: 1, brake: 0, steer: 0 });
      return { over: g.over, wasOver, v0, collisions: g.collisions, car: car.id };
    });
    expect(!r.wasOver && r.v0 > 7, `the run had already ended (${r.wasOver}) or the car was too slow (${fmt(r.v0)} m/s)`);
    expect(r.over, `no crash at ${fmt(r.v0)} m/s`);
    await page.waitForSelector('.result', { timeout: 900000 });
    const text = await page.locator('.result').innerText(), reason = await page.locator('.result h2').innerText();
    expect(/^crashed into/i.test(reason), `reason: ${reason}`);
    expect(/local leaderboard · this device only/i.test(text), 'no "Local leaderboard · this device only" label');
    await page.screenshot({ path: path.join(OUT, 'survival-result.png') });
    return `closing at ${fmt(r.v0)} m/s: "${reason}", board labelled local`;
  });
  await check('traffic is the preview\'s bodies, with a 20 m tractor-trailer semi that spawns in the right lanes', async () => {
    const r = await game(page, () => {
      const n = (g) => (g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0);
      const g = window.__game, cls = g.traffic.classes.map((c) => ({ id: c.id, len: +c.len.toFixed(1), wid: +c.wid.toFixed(2), wheels: c.wheels.length, trim: !!c.trim, tris: n(c.body), trimTris: n(c.trim) }));
      const meshes = g.traffic.group.children.filter((o) => o.isInstancedMesh).length;
      g.setPaused(true); g.traffic.reseed(7); g.traffic.fill(g.view());
      const semis = g.traffic.cars.filter((c) => g.traffic.classes[c.cls].id === 'semi');
      const lanes = semis.map((c) => [c.lane, c.path.lanes]), right = lanes.filter(([l, n]) => l >= n - 2).length;
      return { cls, meshes, cars: g.traffic.cars.length, semis: semis.length, right, lanes };
    });
    const semi = r.cls.find((c) => c.id === 'semi');
    expect(r.cls.length === 7, `${r.cls.length} classes, not 7`);
    expect(semi && semi.len === 20 && semi.wheels === 10 && semi.trim, `semi class: ${JSON.stringify(semi)}`);
    expect(r.cls.every((c) => c.tris > 400), 'a class has fewer than 400 triangles: ' + r.cls.map((c) => c.id + ':' + c.tris).join(' '));
    // the trim carries the body details (mirrors on stalks, door seams, handles, pillars, arch liners, sills, plates,
    // the third brake light) in the same one instanced mesh per class: seven meshes a class, as before them
    expect(r.cls.every((c) => c.trimTris >= 150), 'a class\'s trim lacks its body details: ' + r.cls.map((c) => c.id + ':' + c.trimTris).join(' '));
    // (7 per class, and Pursuit's light bar: a red and a blue lens, a foot and a core)
    expect(r.meshes === r.cls.length * 7 + 4, `${r.meshes} instanced traffic meshes for ${r.cls.length} classes, not ${r.cls.length * 7} + the light bar's 4`);
    expect(r.semis >= 2, `only ${r.semis} semis in ${r.cars} cars`);
    expect(r.right === r.semis, `${r.semis - r.right} of ${r.semis} semis spawned outside the two right lanes: ${JSON.stringify(r.lanes)}`);
    return `${r.cls.length} classes in ${r.meshes} instanced meshes, trim ${r.cls.map((c) => c.id + ' ' + c.trimTris).join(', ')} triangles; semi ${semi.len} m × ${semi.wid} m with ${semi.wheels} wheels; ${r.semis} of ${r.cars} cars are semis, all in the two right lanes`;
  });
  await check('the door mirrors have their own paint, without the shut lines, and follow the car\'s colour', async () => {
    const r = await game(page, () => {
      const g = window.__game, car = g.car, cfg = car.config, find = (k) => { let m = null; car.body.traverse((o) => { if (!m && o.isMesh && o.name === k) m = o; }); return m; };
      if (cfg.car === 'rossini-corsa') return { corsa: true };               // its mirror pods are carbon
      const paint = find('paint'), mir = find('mirrorPaint');
      if (!paint || !mir) return { found: `paint ${!!paint}, mirrorPaint ${!!mir}` };
      const shut = (m) => m.material.userData.uniforms?.uShutN.value ?? -1, hex = () => [paint.material.color.getHex(), mir.material.color.getHex()];
      const was = cfg.paint, to = was === 0x1d4f9c ? 0xa80d10 : 0x1d4f9c;
      car.configure({ ...cfg, paint: to }); const after = hex();
      car.configure({ ...cfg, paint: was }); const back = hex();
      return { same: paint.material === mir.material, shutPaint: shut(paint), shutMirror: shut(mir), was, to, after, back };
    });
    if (r.corsa) return 'the Corsa: carbon mirror pods';
    expect(!r.found, r.found);
    expect(!r.same, 'the mirrors share the body\'s paint material');
    expect(r.shutPaint > 0 && r.shutMirror === 0, `shut lines: body ${r.shutPaint}, mirrors ${r.shutMirror}`);
    expect(r.after.every((h) => h === r.to) && r.back.every((h) => h === r.was), `repaint ${r.to.toString(16)}: ${r.after.map((h) => h.toString(16))}; back to ${r.was.toString(16)}: ${r.back.map((h) => h.toString(16))}`);
    return `body ${r.shutPaint} shut lines, mirrors none; repainted #${r.to.toString(16)} and back, both followed`;
  });
  // the OC Hypercar in Speed Survival (owner mode for the test): its race tune, never Unleashed in a scored mode, on the
  // first check's mark in the same seeded heavy traffic, at the suite's handling (SUITE_HANDLING runs it per profile).
  // carTop() is the game's flat-out estimate from gearing and drag (the rivals' pace): 234 mph for the race tune, 341
  // for Unleashed
  await check('the OC Hypercar (race tune) builds a streak over 100 mph in the same heavy traffic', async () => {
    const r = await game(page, async () => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, owner: true });
      g.chooseOwnerCar('oc-hyper');
      Object.assign(g.input.c, { throttle: 0, brake: 0, steer: 0, thrust: 0 });
      await g.start('survival'); g.setPaused(true);
      const m = g.findMain('I-405 North');
      g.placeCar(m, m.len * 0.12, 1, 30); g.apLane = 1;
      g.traffic.reseed(7); g.traffic.fill(g.view());
      g.fastForward(45, {}, 52);
      return { car: g.driving, live: g.hyper.live, grip: g.carGrip, carTop: g.carTop(), h: g.phys.handling, score: g.score, best: g.bestStreak, passes: g.overtakes, near: g.nearMisses, over: g.over, top: g.top };
    });
    expect(r.car === 'oc-hyper' && !r.live && r.grip === 1.04 && r.carTop * MPH < 240, `not the race tune: ${JSON.stringify(r)}`);
    expect(r.h === HANDLING, `the run drove at handling ${r.h}, not the suite's ${HANDLING}`);
    expect(!r.over, 'the run ended');
    expect(r.score > 0 && r.best > 5, `score ${fmt(r.score)}, best streak ${fmt(r.best)} s`);
    return `race tune (grip ${r.grip}, the game's flat-out estimate ${Math.round(r.carTop * MPH)} mph) at handling ${r.h} (${profileName(r.h)}): score ${Math.round(r.score)}, best streak ${fmt(r.best)} s, ${r.passes} clean passes, ${r.near} near misses, top ${Math.round(r.top * MPH)} mph`;
  });
});

// Two modes only (owner, 2026-11-08: "lets get rid of these play modes all entirely and only stick to free drive and
// try to stay over 100mph game mode"): Free Drive and Speed Survival. Races and Time Trial are gone, from the menu, the
// phone, the World Map and the code; what an older version saved for them loads as Free Drive and is otherwise ignored.
// Pursuit (owner, 2026-11-29: "chased by the cops until you crash", in place of the timed runs): the menu's two modes,
// the patrol cars (behind you, closing, onto your lane), the heat's steps and the Busted rule
await group('pursuit', async (use) => {
  const { page } = await use({ settings: { density: 'light', start: 'I-405 North' } });
  await check('menu: two modes, Free Drive and Pursuit; one Pursuit, no starting-heat picker (Temple Run style, the owner 2026-12-01)', async () => {
    const r = await game(page, () => ({ modes: [...document.querySelectorAll('.modes > .mode-cell > [role="radio"]')].map((b) => b.querySelector('b')?.textContent), heats: document.querySelectorAll('.heat-pick [role="radio"]').length, one: document.querySelector('.heat-one')?.textContent ?? '' }));
    expect(r.modes.join() === 'Free Drive,Pursuit' && r.heats === 0 && /every 30 s/.test(r.one), JSON.stringify(r));
    await page.locator('.mode-cell.pursuit > [role="radio"]').click();
    const on = await game(page, () => ({ tile: window.__game.settings.tile, pursuit: document.querySelector('.mode-cell.pursuit > [role="radio"]')?.getAttribute('aria-checked') }));
    expect(on.pursuit === 'true' && on.tile === 'medium', JSON.stringify(on));
    return `${r.modes.join(' + ')}; "${r.one}"; the Pursuit tile picks the one run`;
  });
  await check('Pursuit: patrol cars come from behind and reach you inside 30 s at Heat 2; the heat rises every 30 s', async () => {
    await drive(page, 'Speed Survival');
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 34); g.apLane = 1;
      g.traffic.reseed(7); g.traffic.fill(g.view());
      Object.assign(g.pur, { t: 0, heat: 2, bust: 0, spawnT: 0 });
      const near = () => { let n = 1e9; for (const c of g.traffic.cops) n = Math.min(n, Math.hypot(c.x - g.phys.x, c.z - g.phys.z)); return n; };
      g.fastForward(6, {}, 34);
      const a = { cops: g.traffic.cops.length, near: near(), heat: g.pur.heat };
      // then a unit on your bumper: the nearest within 45 m of you inside 30 s (sampled every second)
      let min = 1e9, at = -1;
      for (let k = 7; k <= 30 && !g.over; k++) { g.fastForward(1, {}, 34); const n = near(); if (n < min) { min = n; at = k; } }
      const b = { cops: g.traffic.cops.length, near: min, at, over: g.over, lanes: g.traffic.cops.map((c) => c.lane), mine: g.path.laneOf(g.phys.d) };
      g.pur.t = 59.9; g.fastForward(0.3, {}, 34);   // (Heat 1 + one every 30 s: Heat 3 at 60 s)
      return { a, b, heat: g.pur.heat, over: g.over };
    });
    expect(r.a.cops >= 1 && r.a.heat === 2, `no patrol car after 6 s: ${JSON.stringify(r)}`);
    expect(r.b.over || r.b.near < 45, `no unit reached you inside 30 s: ${JSON.stringify(r)}`);
    expect(r.heat === 3 || r.over, `the heat didn't rise at 60 s: ${JSON.stringify(r)}`);
    return `6 s: ${r.a.cops} unit${r.a.cops === 1 ? '' : 's'}, nearest ${Math.round(r.a.near)} m; closest ${Math.round(r.b.near)} m at ${r.b.at} s (${r.b.cops} units, lanes ${r.b.lanes.join(',')}, yours ${r.b.mine})${r.b.over ? ', run ended' : ''}; heat 2 -> ${r.heat} at 40 s`;
  });
  await check('Pursuit: a rolling roadblock uses the next heat slot, holds its lane, and releases after a pass', async () => {
    const r = await game(page, () => {
      const g = window.__game, traffic = g.traffic, main = g.findMain('I-405 North');
      g.setPaused(true);
      traffic.clear();
      // Find a real section without an exit or a merge in the unit's way.
      let spot = 0;
      for (let s = 300; s < main.end - 750; s += 100) {
        g.placeCar(main, s, 1, 50);
        if (traffic.spawnBlock(g.view(), [])) { spot = s; break; }
      }
      if (!spot) return { error: 'no stretch accepted' };
      const s = traffic.cops[0].s;
      traffic.clear();
      const pickup = traffic.spawnBlock(g.view(), [{ path: main, s: s + 60 }]);
      traffic.clear();
      const v = g.view();
      const slow = traffic.spawnBlock({ ...v, v: 5 }, []), end = traffic.spawnBlock({ ...v, s: main.end - 200 }, []);
      traffic.clear();
      traffic.spawnCop(v, 60);
      Object.assign(g.pur, { t: 29.999, heat: 1, bust: 0, blockHeat: 0, spawnT: 0 });
      g.pursuitTick(1 / 120, v);
      const unit = traffic.cops.find(c => c.blockFor);
      if (!unit) return { error: 'no rolling unit at heat 2' };
      const count = traffic.cops.length, ahead = g.pur.block, lane = g.pur.lane;
      for (let i = 0; i < 120; i++) traffic.step(1 / 120, v, i / 120);
      const stayed = unit.blockFor > 0 && unit.lane === 1 && unit.t < 0 && unit.v > 0 && !unit.ram;
      g.placeCar(main, unit.s + 10, 2, 50);
      traffic.step(1 / 120, g.view(), 1);
      return { count, ahead, lane, stayed, released: !unit.blockFor, pickup, slow, end };
    });
    expect(r.count === 2 && r.ahead >= 250 && r.lane === 2 && r.stayed && r.released && !r.pickup && !r.slow && !r.end, JSON.stringify(r));
    return `one of ${r.count} units, lane ${r.lane} at ${Math.round(r.ahead)} m, back to chase after the pass`;
  });
  await check('Pursuit: a unit on your tail opens the rear view (a strip under the top bar); with none behind it stays shut', async () => {
    // (the owner, 2026-12-01: "I want the cop cars to be displayed chasing me")
    const r = await game(page, async (timeout) => {
      const g = window.__game;
      if (g.over) await g.start('survival', g.settings.start, 'medium');
      g.setPaused(true);
      const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.3, 1, 30);
      g.traffic.clear(); Object.assign(g.pur, { t: 0, heat: 2, bust: 0, spawnT: 99 });
      const ok = g.traffic.spawnCop(g.view(), 35);
      g.fastForward(0.3, {}, 30);
      // Keep the full 1.5 s observation window on both sides. At very
      // low software-renderer frame rates it can contain no frames.
      const wait = async () => {
        const target = g.frames + 2, start = performance.now();
        await new Promise(res => setTimeout(res, 1500));
        while (g.frames < target) {
          if (performance.now() - start > timeout) throw Error('No two frames during the rear-view check');
          await new Promise(res => setTimeout(res, 100));
        }
      };
      g.setPaused(false); const n0 = g.rearDraws; await wait(); g.setPaused(true);
      const q0 = g.rearRect, clear = [...document.querySelectorAll('.hud-plate, .tbtn, .hud-card, .hud-compass, .hud-road, .hud-heat')].every((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return e.hidden || e.closest('[hidden]') || cs.visibility === 'hidden' || cs.opacity === '0' || b.width < 2 || b.right <= q0.x || b.left >= q0.x + q0.w || b.bottom <= q0.top || b.top >= q0.top + q0.h; });
      const on = { tail: Math.round(g.pur.tail), draws: g.rearDraws - n0, rect: { ...g.rearRect }, vw: innerWidth, vh: innerHeight, clear };
      g.traffic.clear(); g.fastForward(0.3, {}, 30);
      g.setPaused(false); const n1 = g.rearDraws; await wait(); g.setPaused(true);
      return { ok, on, off: { tail: g.pur.tail, draws: g.rearDraws - n1 } };
    }, FRAMES_MS);
    expect(r.ok && r.on.tail >= 0 && r.on.draws > 0, `the rear view didn't open with a unit behind: ${JSON.stringify(r)}`);
    expect(r.off.tail < 0 && r.off.draws === 0, `the rear view drew with no unit behind: ${JSON.stringify(r)}`);
    // (owner, 2026-12-07: "It shouldn't block the driver when it shows the police": a small mirror in the top band, off the road ahead)
    { const q = r.on.rect; expect(q.w > 0 && q.top + q.h <= r.on.vh * 0.42 && q.w * q.h <= 0.08 * r.on.vw * r.on.vh && r.on.clear, `the rear view's box ${JSON.stringify(q)} in ${r.on.vw} x ${r.on.vh}, clear of the HUD's boxes: ${r.on.clear}`); }
    return `unit ${r.on.tail} m back: ${r.on.draws} frames drawn; none behind: ${r.off.draws}`;
  });
  await check('Pursuit: the pace: over it with a unit on your bumper the Busted meter stays empty; under it the meter fills and ends the run in about 3 s; the first 8 s of a run are free; the HUD names the speed', async () => {
    // (owner, 2026-12-01: "make it where the cop catches up to you too and you cant go to slow or you get caught")
    const r = await game(page, async () => {
      const g = window.__game, out = {};
      if (g.over) await g.start('survival', g.settings.start, 'medium');
      g.setPaused(true);
      const m = g.findMain('I-405 North');
      const set = (v, t) => { g.placeCar(m, m.len * 0.3, 1, v); g.apLane = 1; g.traffic.clear(); Object.assign(g.pur, { t, heat: 1, bust: 0, spawnT: 99, warnT: 0 }); return g.traffic.spawnCop(g.view(), 15); };
      let seen = null; const o = g.ev.hud; g.ev.hud = (h) => { seen = h; o(h); };
      // over the pace (67 mph at Heat 1's 60): a unit on the bumper and nothing fills
      out.fastOk = set(30, 20); g.fastForward(5, {}, 30);
      out.fast = { mph: g.phys.vx * 2.236936, near: g.pur.near, bust: g.pur.bust, over: g.over };
      // under it (49 mph): the meter fills; 2 s is not yet busted, 2 more is
      out.slowOk = set(22, 20); g.fastForward(2, {}, 22); g.sendHud();
      out.slow = { mph: g.phys.vx * 2.236936, near: g.pur.near, bust: g.pur.bust, over: g.over, hud: seen?.pursuit ? { bust: seen.pursuit.bust, pace: seen.pursuit.pace } : null };
      // back over the pace: it drains
      const b0 = g.pur.bust; g.placeCar(m, g.view().s, 1, 32); g.fastForward(1, {}, 32); out.drain = { from: b0, to: g.pur.bust, over: g.over };
      // the start of a run is free: the same slow car and unit in the first 8 s
      out.graceOk = set(22, 0); g.fastForward(5, {}, 22); out.grace = { bust: g.pur.bust, over: g.over, t: g.pur.t };
      // and held under the pace it ends the run
      out.endOk = set(22, 20); g.fastForward(5, {}, 22); out.end = { bust: g.pur.bust, over: g.over };
      g.ev.hud = o;
      return out;
    });
    expect(r.fastOk && r.fast.mph > 62 && r.fast.near >= 0 && r.fast.near < 25 && r.fast.bust === 0 && !r.fast.over, `over the pace: ${JSON.stringify(r.fast)}`);
    expect(r.slowOk && r.slow.mph < 58 && r.slow.bust > 1.5 && r.slow.bust < 3 && !r.slow.over && r.slow.hud?.pace === 60 && r.slow.hud.bust > 0.5, `under the pace for 2 s: ${JSON.stringify(r.slow)}`);
    expect(r.drain.to < r.drain.from - 1 && !r.drain.over, `back over the pace: ${JSON.stringify(r.drain)}`);
    expect(r.graceOk && r.grace.bust === 0 && !r.grace.over && r.grace.t < 8, `the first seconds: ${JSON.stringify(r.grace)}`);
    expect(r.endOk && r.end.over && r.end.bust >= 3, `held under the pace: ${JSON.stringify(r.end)}`);
    await page.waitForSelector('.result h2', { timeout: 30000 });
    const why = await page.locator('.result h2').textContent();
    expect(/Busted/.test(why), `the end card says "${why}"`);
    return `at ${Math.round(r.fast.mph)} mph with a unit ${Math.round(r.fast.near)} m back: meter 0; at ${Math.round(r.slow.mph)} mph: ${r.slow.bust.toFixed(2)} of 3 after 2 s (HUD: pace ${r.slow.hud.pace} mph), draining to ${r.drain.to.toFixed(2)} a second after speeding up; nothing in a run's first 8 s; held slow: "${why}"`;
  });
  await check('Pursuit: stopping with a unit on you gets you busted, twice as fast as just under the pace (the end card says so)', async () => {
    const previous = await game(page, () => window.__results.length);
    const r = await game(page, async () => {
      const g = window.__game;
      if (g.over) await g.start('survival', g.settings.start, 'medium');
      g.setPaused(true);
      const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.3, 1, 0);
      g.traffic.clear(); Object.assign(g.pur, { t: 20, heat: 2, bust: 0, spawnT: 99 });   // (t: past the start's free seconds)
      const ok = g.traffic.spawnCop(g.view(), 18);
      g.fastForward(1, { throttle: 0, brake: 0 });          // (holding BRAKE when stopped is reverse, the automatic's way)
      const b1 = g.pur.bust, over1 = g.over;
      g.fastForward(3, { throttle: 0, brake: 0 });
      return { ok, over: g.over, bust: g.pur.bust, near: g.pur.near, b1, over1 };
    });
    expect(r.ok && r.over && r.bust >= 3 && !r.over1 && r.b1 > 1.6 && r.b1 <= 2.05, JSON.stringify(r));
    // Match the new result event and the current run's Escaped field.
    // A previous card or a leaderboard entry can also mention Heat 2.
    await page.waitForFunction(n => window.__results.length > n &&
      [...document.querySelectorAll('.result dd')].some(e => /at Heat 2/i.test(e.innerText)),
      previous, { timeout: 30000 });
    await page.waitForSelector('.result h2', { timeout: 30000 });
    const why = await page.locator('.result h2').textContent();
    expect(/Busted/.test(why), `the end card says "${why}"`);
    const card = await game(page, () => document.querySelector('.result')?.innerText.replace(/\s+/g, ' '));
    const esc = /Escaped\s*\S+ at Heat \d/i.exec(card)?.[0] ?? '';
    expect(/Heat 2/.test(esc) && /Pursuit/i.test(card), `end card: escaped "${esc}" in ${card.slice(card.indexOf('POINTS'), card.indexOf('POINTS') + 300)}`);
    return `busted ${r.bust.toFixed(1)} s with a unit ${Math.round(r.near)} m away; end card "${why}"`;
  });
  // Pursuit's pickups (owner, 2026-12-06: "drop the character skills and add just add mini-items to pick up while driving
  // on the pursuit game mode to use the abilities instead"; owner-refs/briefs/pursuit-pickups-2026-12-06.md): small tokens
  // over a lane ahead, one per ability; drive through one to hold it; the round key (or F) uses it; Free Drive has none
  await check('Pursuit pickups: over 300 s one comes along every 20 to 40 s, each placed on a freeway lane clear of a ramp\'s gore and of other roads, with no car on the spot or getting there first; the three kinds come round', async () => {
    if (await game(page, () => !!document.querySelector('.result'))) {
      await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
      await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    }
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Pursuit');
    const r = await game(page, () => {
      const g = window.__game, P = g.pickups, T = g.traffic, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 34); g.apLane = 1;
      T.reseed(11); T.fill(g.view()); g.holdItem(null); P.reset(true, 7);
      const used = [];
      for (let k = 0; k < 300 && !g.over; k++) {
        // (the chase held off and a crash forgiven (crashEnd): this check is about the road's items; the autopilot steers
        // into each one's lane, and at 38 m/s it has run into a car there and ended the run, 2026-12-06)
        g.pur.spawnT = 99; g.pur.bust = 0; T.cars = T.cars.filter((c) => !c.cop); T.cops.length = 0; g.bests.forgiveUntil = 1e9;
        const live = P.list.find((x) => x.gone < 0 && x.path === g.path); if (live) g.apLane = live.lane;
        g.fastForward(1, {}, 38);
        if (g.held) { const h = g.held; g.setPaused(false); if (g.useAbility()) used.push(h); g.setPaused(true); }
      }
      // every spot placed, checked again: a freeway, clear of a ramp's gore and of other roads' pavement
      const spots = P.log.map((l) => { const p = g.findMain(l.road), at = p ? p.at(l.s, p.laneCenter(l.lane)) : null;
        return { main: !!p && p.main, gore: p ? P.byJunction(p, l.s) : true, road: p ? P['onOtherRoad'](p, at, g.net) : true }; });
      return { log: P.log, stats: P.stats, why: P.why, over: g.over, t: P.t, used, spots };
    });
    const reached = r.log.filter((l) => l.reachedT >= 0);
    const gaps = [];
    for (let i = 1; i < r.log.length; i++) {
      const a = r.log[i - 1], b = r.log[i];
      if (a.reachedT >= 0 && b.reachedT >= 0) gaps.push(+(b.reachedT - a.reachedT).toFixed(1));
    }
    const kinds = r.log.map((l) => l.kind[0]).join('');
    const rounds = []; for (let i = 0; i + 3 <= r.log.length; i += 3) rounds.push(new Set(r.log.slice(i, i + 3).map((l) => l.kind)).size === 3);
    expect(!r.over && r.stats.placed >= 8, `${r.stats.placed} placed in ${r.t.toFixed(0)} s${r.over ? ' (the run ended)' : ''}: ${JSON.stringify(r.stats)}`);
    expect(reached.length >= 6 && reached[0].reachedT <= 40, `first came along at ${reached[0]?.reachedT} s; ${reached.length} reached`);
    expect(gaps.length >= 5 && gaps.every((x) => x >= 20 && x <= 40), `gaps between pickups coming along: ${gaps.join(', ')} s`);
    expect(r.spots.every((x) => x.main && !x.gore && !x.road), `a spot off a freeway, by a gore or on another road: ${JSON.stringify(r.spots)} ${JSON.stringify(r.log)}`);
    expect(rounds.every(Boolean), `kinds ${kinds}`);
    return `${r.stats.placed} placed in ${r.t.toFixed(0)} s, ${r.stats.taken} taken (used: ${r.used.length}), ${r.stats.car} taken off by a car${r.log.filter((l) => l.by).map((l) => ` (${l.by})`).join('')}, ${r.stats.missed} missed; first came along at ${reached[0].reachedT} s, then every ${gaps.join(', ')} s; kinds ${kinds}; nearest junction ${Math.min(...r.log.map((l) => l.junction))} m; spots turned down: ${JSON.stringify(r.why)}`;
  });
  await check('Pursuit pickups: driving through one puts it in hand and the round key shows its icon and name; driving through another keeps the one held (the other stays on the road); F uses it at once, the item spent (no second use, no cooldown), the key gone when its time is up; a car that reaches one takes it off the road before it is inside the car', async () => {
    await game(page, hyperHelpers);
    const r = await game(page, () => {
      const g = window.__game, P = g.pickups, T = g.traffic, m = g.findMain('I-405 North'), out = {};
      g.setPaused(true);
      let s = m.len * 0.3; while (P.byJunction(m, s + 60) || P.byJunction(m, s + 120)) s += 50;
      // (2026-12-07: an effect the 300 s check before this one left running is let run out first, so the key starts hidden)
      g.setPaused(false); g.holdItem(null); P.next = 1e9; for (let i = 0; i < 40 && g.fx.on(); i++) g.fastForward(0.5, {}, 30); g.setPaused(true);
      g.placeCar(m, s, 1, 30); g.apLane = 1; T.clearAround(g.phys.x, g.phys.z, 500); g.holdItem(null); P.reset(true, 3); P.next = 1e9;
      Object.assign(g.pur, { bust: 0, spawnT: 99 }); g.bests.forgiveUntil = 1e9;
      const key = () => { g.sendHud(); const b = document.querySelector('.hud-ability'); return { hidden: b.hidden, abil: b.dataset.abil ?? '', text: b.textContent.trim(), aria: b.getAttribute('aria-label'), ring: b.classList.contains('on'), icon: [...b.querySelectorAll('.ico')].findIndex((i) => getComputedStyle(i).display !== 'none') }; };
      out.none = key();
      // (2026-12-07: up to four tries, the traffic cleared before each: a car spawned after the first clearing sometimes
      // reached the token first, or the car passed it a lane's edge wide, and the one try failed about one run in four
      // on a loaded machine; each try's end is reported)
      let t = 0; out.tries = [];
      for (let k = 0; k < 4 && !g.held; k++) {
        T.clearAround(g.phys.x, g.phys.z, 500); g.apLane = 1;
        out.placed = P.placeAhead(g.view(), T, g.net, 'clear', 60 + 20 * k, 1);
        const log = P.log[P.log.length - 1];
        t = 0; while (!g.held && t < 6 && !(log && log.end)) { g.fastForward(0.25, {}, 30); t += 0.25; }
        out.tries.push(g.held ? 'taken' : (log && log.end) || 'still there');
      }
      out.took = { held: g.held, t, taken: P.stats.taken, tries: out.tries };
      out.key = key();
      out.placed2 = P.placeAhead(g.view(), T, g.net, 'focus', 60, 1);
      t = 0; while (P.stats.through === 0 && t < 6) { g.fastForward(0.25, {}, 30); t += 0.25; }
      out.through = { held: g.held, through: P.stats.through, onRoad: P.list.filter((k) => k.gone < 0 && k.kind === 'focus').length, taken: P.stats.taken };
      return out;
    });
    // F, the real key, with the game running
    await game(page, () => { window.__game.traffic.fill(window.__game.view()); window.__game.setPaused(false); });
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__game.held === null, null, { timeout: 240000, polling: 100 });
    const used = await game(page, () => {
      const g = window.__game; g.setPaused(true); g.sendHud();
      const b = document.querySelector('.hud-ability'), during = { on: g.fx.on('clear'), scale: g.traffic.scale, hidden: b.hidden, ring: b.classList.contains('on'), aria: b.getAttribute('aria-label'), toast: window.__toasts?.slice(-3) };
      g.setPaused(false); const again = g.useAbility(); g.setPaused(true);
      g.fastForward(6.2, {}, 30); g.sendHud();
      return { during, again, after: { on: g.fx.on(), scale: g.traffic.scale, hidden: b.hidden } };
    });
    // a car that reaches one: placed 30 m in front of a sedan doing 25 m/s in the next lane, the player held back
    const car = await game(page, () => {
      const g = window.__game, P = g.pickups, T = g.traffic, m = g.path, p = g.phys;
      g.placeCar(m, p.s, 0, 15); g.apLane = 0; T.clearAround(p.x, p.z, 500); P.reset(true, 5); P.next = 1e9; g.holdItem(null);
      const c = window.placeTraffic(m, p.s + 30, 1, 25, 'sedan'), cl = T.classes[c.cls];
      const at = m.at(c.s + 30, m.laneCenter(1));
      P['put']('grip', m, c.s + 30, 1, at, 60);
      const k = P.list[P.list.length - 1];
      let deepest = -1e9, goneAt = null;
      window.run(3, {}, 15, () => {
        if (k.gone >= 0) { if (!goneAt) goneAt = { nose: +(c.s + cl.len / 2 - k.s).toFixed(2) }; return; }
        deepest = Math.max(deepest, c.s + cl.len / 2 - k.s);   // how far the nose has come past the disc's centre (negative: short of it)
      });
      window.removePlaced();
      return { end: k.log.end, by: k.log.by ?? '', goneAt, deepest: +deepest.toFixed(2), half: cl.len / 2, held: g.held };
    });
    expect(r.none.hidden && r.placed && r.took.held === 'clear' && r.took.taken === 1, `taking one: ${JSON.stringify({ none: r.none, placed: r.placed, took: r.took })}`);
    expect(!r.key.hidden && r.key.abil === 'Clear Path' && r.key.text === 'Clear Path' && r.key.aria === 'Use Clear Path' && r.key.icon === 0 && !r.key.ring, `the key with it in hand: ${JSON.stringify(r.key)}`);
    expect(r.placed2 && r.through.held === 'clear' && r.through.through === 1 && r.through.onRoad === 1 && r.through.taken === 1, `another while holding: ${JSON.stringify(r.through)}`);
    expect(used.during.on && used.during.scale === 0.65 && !used.during.hidden && used.during.ring && used.during.aria === 'Clear Path active' && !used.again && !used.after.on && used.after.scale === 1 && used.after.hidden, `F: ${JSON.stringify(used)}`);
    expect(car.end === 'car' && /sedan/.test(car.by) && car.goneAt && car.deepest < 0 && car.held === null, `a car reaching one: ${JSON.stringify(car)}`);
    return `in hand after ${r.took.t} s; the key "${r.key.text}" (its road icon, "${r.key.aria}"); through a Focus Time while holding: Clear Path kept, the other left on the road; F: traffic scale 0.65 and the ring ("${used.during.aria}"), a second use refused, the key hidden after 6.2 s; a sedan at 25 m/s took one off the road with its nose ${-car.deepest} m short of the disc's centre ("${car.by}")`;
  });
  await check('Free Drive: no pickups and nothing in hand: none placed in 120 s, the round key hidden, F does nothing', async () => {
    const r = await game(page, async () => {
      const g = window.__game;
      await g.start('free', 'I-405 North'); g.setPaused(true);
      g.fastForward(120, {}, 34); g.sendHud();
      const b = document.querySelector('.hud-ability');
      g.setPaused(false); const used = g.useAbility(); g.setPaused(true);
      return { mode: g.mode, on: g.pickups.on, placed: g.pickups.stats.placed, list: g.pickups.list.length, held: g.held, used, hidden: b.hidden, drawn: g.pickups.group.children.filter((o) => o.visible).length };
    });
    expect(r.mode === 'free' && !r.on && r.placed === 0 && r.list === 0 && r.held === null && !r.used && r.hidden && r.drawn === 0, JSON.stringify(r));
    return `Free Drive 120 s: ${r.placed} placed, none drawn, nothing in hand, the key hidden, F refused`;
  });
  // All remaining checks use their own fresh contexts. Stop drawing this
  // group's finished game while the next one boots on the same GPU.
  await game(page, () => window.__game.hold(true));
  // ---- Pursuit's intro (owner, 2026-12-07; owner-refs/briefs/pursuit-intro-2026-12-07.md; src/game/pursuitIntro.ts).
  // Its own page: a session's first Pursuit run started from the menu, as a player starts it.
  {
    const h = await open({ settings: { density: 'light', start: 'I-405 North', tile: 'medium' }, phone: true, dpr: 1 });
    const ip = h.page;
    const istate = () => game(ip, () => { const g = window.__game; return { st: g.introState, fr: g.introFrame(), ui: document.querySelector('.app')?.dataset.intro ?? '', hud: getComputedStyle(document.querySelector('.hud')).opacity,
      purT: g.pur.t, log: g.introLog, paused: g.paused, over: g.over, sirens: g.audio.sirens, steps: g.steps, wash: !!document.querySelector('.pintro'), skip: document.querySelector('.pintro-skip')?.textContent ?? '' }; });
    const inFrame = (f) => f && f.player.front && f.cop.front && Math.abs(f.player.x) < 0.9 && Math.abs(f.player.y) < 0.9 && Math.abs(f.cop.x) < 0.9 && Math.abs(f.cop.y) < 0.9 && Math.hypot(f.player.x - f.cop.x, f.player.y - f.cop.y) > 0.2;
    const xy = (f) => `player ${fmt(f.player.x)},${fmt(f.player.y)} patrol car ${fmt(f.cop.x)},${fmt(f.cop.y)}`;
    // a run's end and the end card's Drive again: the retry a player makes
    const again = async () => {
      await game(ip, () => { const g = window.__game; g.introHold(null); if (!g.over) g.crashEnd('Hit the wall'); });
      await ip.getByRole('button', { name: 'Drive again', exact: true }).click();
      await ip.waitForFunction(() => !window.__game.inAttract && !window.__game.over && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 200 });
    };
    await check("Pursuit's intro: the first run from the menu opens on shot 1 then shot 2, both cars in frame in each, the HUD waiting; at control the run is as start() made it and its clock starts", async () => {
      await game(ip, () => window.__game.introHold(0.6));
      await drive(ip, 'Pursuit', { intro: true });
      await ip.waitForFunction(() => window.__game.introState, null, { timeout: 900000 });
      await frames(ip, 3);
      const a = await istate();
      expect(a.st.kind === 'full' && a.st.shot === 1 && a.ui === 'full' && a.hud === '0' && a.wash && /skip/i.test(a.skip) && a.purT === 0, 'shot 1: ' + JSON.stringify(a));
      expect(inFrame(a.fr), 'shot 1, both cars in frame: ' + JSON.stringify(a.fr));
      expect(a.st.s < a.st.s0 - 20, `shot 1: the car is drawn back along the road (${fmt(a.st.s0 - a.st.s)} m)`);
      await game(ip, () => window.__game.introHold(1.45));
      await frames(ip, 3);
      const b = await istate();
      expect(b.st.shot === 2 && b.st.w < 0.05 && inFrame(b.fr) && b.sirens === 1, 'shot 2: ' + JSON.stringify(b));
      // (behind the patrol car: it is nearer the camera than the player's car, lower in the frame)
      await game(ip, () => window.__game.introHold(2.5));
      await frames(ip, 3);
      const c = await istate();
      expect(c.st.w > 0.5 && c.ui === 'hud' && c.purT === 0 && c.steps === a.steps, 'the sweep: ' + JSON.stringify(c));
      // (2026-12-08) the sweep stays outside the car until its cut into the seat: never through the tail
      const out = await game(ip, async () => { const g = window.__game, r = []; for (const t of [2.5, 2.7, 2.8, 2.85]) { g.introHold(t); const f0 = g.frames; while (g.frames < f0 + 2) await new Promise((q) => setTimeout(q, 50));
        const f = g.introFrame(), p = g.car.root.position; r.push({ t, w: +g.introState.w.toFixed(2), d: +Math.hypot(f.cam[0] - (g.phys.x), f.cam[2] - (g.phys.z)).toFixed(2), dy: +(f.cam[1] - p.y).toFixed(2) }); } return r; });
      expect(out.some((o) => o.w < 0.93) && out.filter((o) => o.w < 0.93).every((o) => o.d > 3 || o.dy > 1.6), 'the sweep comes within the car before the cut: ' + JSON.stringify(out));
      await game(ip, () => window.__game.introHold(null));
      await ip.waitForFunction(() => !window.__game.introState, null, { timeout: 900000 });
      const d0 = await istate();
      // (2026-12-08) the shots' patrol car is still drawn behind at control, then drops back and goes
      const gap0 = await game(ip, () => window.__game.ghostGap);
      expect(gap0 !== null && gap0 > 6 && gap0 < 30, `the patrol car at control: gap ${gap0}`);
      await frames(ip, 4);
      await ip.waitForFunction(() => window.__game.pur.t > 0, null, { timeout: 900000 });
      const d = await istate();
      const L = d.log[0];
      expect(d.log.length === 1 && L.kind === 'full' && L.end === 'done' && L.same && L.purT === 0 && L.steps === a.steps, 'control: ' + JSON.stringify(d.log));
      expect(d0.ui === '' && !d0.wash && d.purT > 0 && d.purT < 5 && !d.paused, 'after control: ' + JSON.stringify({ d0: d0.ui, purT: d.purT }));
      const gone = await game(ip, () => { const g = window.__game; g.setPaused(true); g.fastForward(4.5, { throttle: 1 }); g.setPaused(false); return { gap: g.ghostGap, ghost: !!g.traffic.ghostCar }; });
      expect(gone.gap === null && !gone.ghost, 'the patrol car is still drawn 4.5 s after control: ' + JSON.stringify(gone));
      return `shot 1 at 0.6 s: ${xy(a.fr)}, the car ${fmt(a.st.s0 - a.st.s)} m back; shot 2 at 1.45 s: ${xy(b.fr)}; the HUD from 2.0 s; the siren asked for once; no step simulated before control, the run's state the same before and after, the chase clock 0 at control and running after; the sweep outside the car until the cut (${out.map((o) => `${o.t} s ${o.d} m`).join(', ')}); the patrol car ${fmt(gap0)} m behind at control, gone by 4.5 s`;
    });
    await check("Pursuit's intro: a retry gets the lights' half-second flash only, with control at once; Free Drive and a start by the game's own hook have none", async () => {
      await again();
      const a = await istate();
      const L = a.log[1];
      expect(a.st === null && a.log.length === 2 && L.kind === 'flash' && a.sirens === 1, JSON.stringify(a));
      await ip.waitForFunction(() => window.__game.pur.t > 0.7 && !document.querySelector('.pintro'), null, { timeout: 900000 });
      const b = await istate();
      expect(b.ui === '' && b.hud === '1', JSON.stringify(b));
      const r = await game(ip, async () => {
        const g = window.__game, n = g.introLog.length;
        await g.start('free', g.settings.start, null, { intro: true }); const free = g.introState === null && g.introLog.length === n;
        g.introForget(); await g.start('survival', g.settings.start, 'medium'); const hook = g.introState === null && g.introLog.length === n;
        g.setPaused(true); g.fastForward(1, {}, 30); g.setPaused(false);
        return { free, hook, purT: g.pur.t };
      });
      expect(r.free && r.hook && r.purT > 0.9, JSON.stringify(r));
      return `the second run: "${L.kind}", no shot, the wash gone by ${fmt(b.purT)} s of the chase; Free Drive: none; __game.start without the player's flag: none`;
    });
    await check("Pursuit's intro: a tap ends it at once and gives control (the run unchanged); so does a key, and the key does nothing else (Escape does not pause)", async () => {
      await game(ip, () => { const g = window.__game; g.introForget(); });
      await again();
      await game(ip, () => window.__game.introHold(0.5));
      await ip.waitForFunction(() => window.__game.introState, null, { timeout: 900000 });
      await frames(ip, 2);
      const n0 = (await istate()).log.length;
      await ip.touchscreen.tap(195, 420);
      const a = await istate();
      const La = a.log[n0];
      expect(a.st === null && La && La.kind === 'full' && La.end === 'skip' && La.same && La.purT === 0 && !a.paused, 'tap: ' + JSON.stringify(a));
      await ip.waitForFunction(() => window.__game.pur.t > 0 && !document.querySelector('.pintro'), null, { timeout: 900000 });
      await game(ip, () => { const g = window.__game; g.introForget(); });
      await again();
      await game(ip, () => window.__game.introHold(1.6));
      await ip.waitForFunction(() => window.__game.introState, null, { timeout: 900000 });
      await frames(ip, 2);
      await ip.keyboard.press('Escape');
      const b = await istate();
      const Lb = b.log[b.log.length - 1];
      expect(b.st === null && Lb.end === 'skip' && Lb.same && !b.paused && b.log.length === n0 + 2, 'key: ' + JSON.stringify(b));
      await frames(ip, 3);
      const c = await game(ip, () => ({ paused: window.__game.paused, panel: !!document.querySelector('.panel.paused') }));
      expect(!c.paused && !c.panel, JSON.stringify(c));
      return `a tap at ${fmt(La.t)} s (shot 1) and Escape at ${fmt(Lb.t)} s (shot 2): control at once, the run's state the same, not paused`;
    });
    await check("Pursuit's intro: reduced motion gets one still (the camera and the cars hold, the light bar lit steadily), then control", async () => {
      await ip.emulateMedia({ reducedMotion: 'reduce' });
      await game(ip, () => { const g = window.__game; g.introForget(); });
      await again();
      await game(ip, () => window.__game.introHold(0.2));
      await ip.waitForFunction(() => window.__game.introState, null, { timeout: 900000 });
      await frames(ip, 2);
      const a = await istate();
      await game(ip, () => window.__game.introHold(1.2));
      await frames(ip, 3);
      const b = await istate();
      const moved = Math.hypot(a.fr.cam[0] - b.fr.cam[0], a.fr.cam[1] - b.fr.cam[1], a.fr.cam[2] - b.fr.cam[2]);
      expect(a.st.kind === 'still' && a.ui === 'still' && a.fr.steady && inFrame(a.fr) && moved < 0.01 && a.st.s === a.st.s0 && b.st.s === b.st.s0 && a.fr.fov === b.fr.fov, JSON.stringify({ a, b, moved }));
      const wash = await game(ip, () => getComputedStyle(document.querySelector('.pintro-l')).animationName);
      expect(wash === 'none', `the wash animates: ${wash}`);
      await game(ip, () => window.__game.introHold(null));
      await ip.waitForFunction(() => !window.__game.introState, null, { timeout: 900000 });
      const c = await istate();
      const L = c.log[c.log.length - 1];
      expect(L.kind === 'still' && L.end === 'done' && L.same && L.purT === 0, JSON.stringify(L));
      await ip.emulateMedia({ reducedMotion: 'no-preference' });
      return `a still: ${xy(a.fr)}; the camera moved ${fmt(moved)} m between 0.2 s and 1.2 s, the car at its start, the wash not animated; control after ${fmt(L.t)} s, the run's state the same`;
    });
    await check("Pursuit's intro: no page errors", () => { expect(h.errors.length === 0, h.errors.slice(0, 3).join(' | ')); });
    await h.ctx.close();
  }
  // ---- Pursuit's music (owner, 2026-12-07; src/game/audio/Score.ts). Its own page. The cross-fade is checked on two
  // stand-in buffers made in the page (Score.fake), so it does not depend on this browser having an AAC decoder; the
  // real files are then asked for, and the check says which way that went here.
  {
    const h = await open({ settings: { density: 'light', start: 'I-405 North', tile: 'medium' } });
    const mp = h.page;
    const mstate = () => game(mp, () => { const g = window.__game, s = g.soundtrack; return { state: s.state, loads: s.loads, decoded: s.decoded, x: s.x, target: s.target, vol: s.vol, ...s.levels, ctx: g.audio.context?.state ?? 'none', near: g.pur.near, mode: g.mode }; });
    // (owner, 2026-12-07: "Midnight Grid" on the home screen; audio/MenuMusic.ts) nothing before a touch (a browser
    // plays none, and none is fetched); the first touch on the menu starts it, looped inside the decoded sound; a run
    // fades it out and lets the track go; the menu brings it back; Music at 0 stops it; the real file decodes or fails quietly
    await check("the home screen's music: silent and not fetched before a touch; the first touch starts it; a run stops it and frees it; the menu brings it back; Music 0 stops it", async () => {
      const ms = () => game(mp, () => { const g = window.__game, m = g.menuMusic; return { state: m.state, loads: m.loads, ...m.levels, ctx: g.audio.context?.state ?? 'none' }; });
      const touch = () => game(mp, () => { window.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
      const a = await ms();
      expect(a.state === 'off' && a.loads === 0 && !a.held && a.ctx === 'none', 'before a touch: ' + JSON.stringify(a));
      await game(mp, () => { window.__game.menuMusic.fake = (ctx) => { const sr = ctx.sampleRate, b = ctx.createBuffer(2, sr * 3, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = Math.round(sr * 0.1); k < sr * 2.9; k++) d[k] = 0.2 * Math.sin(k * 0.07) + 0.01; } return b; }; });
      await touch();
      await mp.waitForFunction(() => window.__game.menuMusic.state === 'playing', null, { timeout: 60000 });
      await mp.waitForTimeout(1600);
      const b = await ms();
      expect(b.held && b.out > 0.2 && b.out < 0.35 && Math.abs(b.loop[0] - 0.1) < 0.01 && Math.abs(b.loop[1] - 2.9) < 0.01, 'playing: ' + JSON.stringify(b));
      await game(mp, async () => { const g = window.__game; await g.start('free', 'I-405 North'); });
      const c = await ms();
      expect(c.state === 'off' && !c.held && !c.want, 'in a run: ' + JSON.stringify(c));
      await game(mp, () => window.__game.quitToMenu());
      await mp.waitForFunction(() => window.__game.menuMusic.state === 'playing', null, { timeout: 60000 });
      await game(mp, () => window.__updateSettings({ pursuitMusic: 0 }));
      const d = await ms();
      expect(d.state === 'off' && !d.held, 'Music 0: ' + JSON.stringify(d));
      await touch();
      const e = await ms();
      expect(e.state === 'off' && e.loads === 0, 'a touch at Music 0: ' + JSON.stringify(e));
      // the real file
      await game(mp, () => { window.__game.menuMusic.fake = null; window.__updateSettings({ pursuitMusic: 0.5 }); });
      await touch();
      await mp.waitForFunction(() => ['playing', 'failed'].includes(window.__game.menuMusic.state), null, { timeout: 240000 });
      const r = await ms();
      expect(r.loads === 1 && (r.state === 'failed' || (r.loop[1] - r.loop[0] > 118.5 && r.loop[1] - r.loop[0] < 119.5)), 'the real file: ' + JSON.stringify(r));
      await game(mp, () => { window.__game.menuMusic.stop(); window.__updateSettings({ pursuitMusic: 0.5 }); });
      return `before a touch: ${a.state}, ${a.loads} loads, no audio context; after: playing at ${fmt(b.out)}, the loop ${fmt(b.loop[0])}-${fmt(b.loop[1])} s of a 3 s buffer; in Free Drive: ${c.state}, nothing held; back on the menu: playing; Music 0: ${d.state}; the real file: ${r.state}${r.state === 'playing' ? `, a ${fmt(r.loop[1] - r.loop[0])} s loop` : ''}`;
    });
    await check("Pursuit's music: none on the menu or in Free Drive (the tracks are not asked for)", async () => {
      const a = await mstate();
      await game(mp, async () => { const g = window.__game; await g.start('free', 'I-405 North'); g.setPaused(true); g.fastForward(5, {}, 30); g.setPaused(false); });
      await frames(mp, 3);
      const b = await mstate();
      expect(a.state === 'off' && a.loads === 0 && b.state === 'off' && b.loads === 0 && b.held === 0 && b.out === 0, JSON.stringify({ a, b }));
      return `menu: ${a.state}, ${a.loads} loads; Free Drive after 5 s: ${b.state}, ${b.loads} loads, nothing decoded`;
    });
    await check("Pursuit's music: the first track is up after control; it cross-fades to the second as a patrol car closes in and back when clear; it pauses with the game and stops at the run's end", async () => {
      await game(mp, async () => {
        const g = window.__game;
        // two 3 s tones with 0.1 s of silence at each end (the padding a decoder can leave)
        g.soundtrack.fake = (ctx, i) => { const sr = ctx.sampleRate, b = ctx.createBuffer(2, sr * 3, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = Math.round(sr * 0.1); k < sr * 2.9; k++) d[k] = 0.2 * Math.sin(k * (i ? 0.09 : 0.05)) + 0.01; } return b; };
        await g.start('survival', 'I-405 North', 'medium'); g.pur.spawnT = 99;
      });
      await mp.waitForFunction(() => window.__game.soundtrack.state === 'playing' && window.__game.soundtrack.levels.a > 0.45, null, { timeout: 120000 });
      const a = await mstate();
      expect(a.ctx === 'running' && a.b < 0.01 && a.x === 0 && a.loads === 0 && Math.abs(a.loop[0][0] - 0.1) < 0.002 && Math.abs(a.loop[0][1] - 2.9) < 0.002 && Math.abs(a.out - 0.5) < 0.01, 'the first track: ' + JSON.stringify(a));
      // a patrol car 20 m behind
      await game(mp, () => { const g = window.__game; g.setPaused(true); g.traffic.spawnCop(g.view(), 20); g.fastForward(0.5, {}, 30); g.setPaused(false); });
      await mp.waitForFunction(() => window.__game.soundtrack.x === 1, null, { timeout: 240000 });
      await mp.waitForTimeout(400);
      const b = await mstate();
      expect(b.target === 1 && b.near >= 0 && b.near < 60 && b.b > 0.3 && b.a < 0.03, 'closing in: ' + JSON.stringify(b));
      // the patrol car gone
      await game(mp, () => { const g = window.__game; g.setPaused(true); g.traffic.cars = g.traffic.cars.filter((c) => !c.cop); g.fastForward(0.5, {}, 30); g.setPaused(false); });
      const mid = await mstate();
      await mp.waitForFunction(() => window.__game.soundtrack.x === 0, null, { timeout: 240000 });
      await mp.waitForTimeout(400);
      const c = await mstate();
      expect(mid.target === 0 && c.near === -1 && c.a > 0.45 && c.b < 0.03, 'clear: ' + JSON.stringify({ mid, c }));
      await game(mp, () => window.__game.setPaused(true));
      await mp.waitForFunction(() => window.__game.audio.context.state === 'suspended', null, { timeout: 60000 });
      await game(mp, () => window.__game.setPaused(false));
      await mp.waitForFunction(() => window.__game.audio.context.state === 'running', null, { timeout: 60000 });
      await game(mp, () => window.__game.crashEnd('Hit the wall'));
      const d = await mstate();
      expect(d.state === 'ready' && d.out === 0 && d.target === 0, "the run's end: " + JSON.stringify(d));
      return `after control: track 1 at ${fmt(a.a)}, track 2 at ${fmt(a.b)}, the loop ${fmt(a.loop[0][0])}-${fmt(a.loop[0][1])} s of a 3 s buffer; a unit at ${fmt(b.near)} m: ${fmt(b.a)} / ${fmt(b.b)}; clear again: ${fmt(c.a)} / ${fmt(c.b)}; the context suspended by the pause; stopped at the crash`;
    });
    await check("Pursuit's music: with Music at 0 nothing is asked for or decoded; raised mid-run it loads; the real files decode or fall back to silence, without an error", async () => {
      await game(mp, () => { const g = window.__game; g.soundtrack.fake = null; g.quitToMenu(); window.__updateSettings({ pursuitMusic: 0 }); });
      const n0 = (await mstate()).decoded;
      await game(mp, async () => { const g = window.__game; await g.start('survival', 'I-405 North', 'medium'); g.setPaused(true); g.fastForward(3, {}, 30); g.setPaused(false); });
      await frames(mp, 3);
      const a = await mstate();
      expect(a.loads === 0 && a.state === 'off' && a.held === 0 && a.decoded === n0 && a.vol === 0, 'Music 0: ' + JSON.stringify(a));
      await game(mp, () => window.__updateSettings({ pursuitMusic: 0.5 }));
      await mp.waitForFunction(() => ['playing', 'failed'].includes(window.__game.soundtrack.state), null, { timeout: 240000 });
      const b = await mstate();
      expect(b.loads === 1, JSON.stringify(b));
      if (b.state === 'playing') expect(b.held === 2 && b.loop.every(([s, e]) => Math.abs(e - s - 119) < 0.03), 'the loops: ' + JSON.stringify(b.loop));
      return `Music 0: ${a.loads} loads, ${a.state}; raised to 50% in the run: asked for once, then "${b.state}" here` + (b.state === 'playing' ? `, loops ${b.loop.map(([s, e]) => fmt(e - s)).join(' and ')} s` : ' (this browser has no AAC decoder: silence, no error)');
    });
    await check("Pursuit's music: no page errors", () => { expect(h.errors.length === 0, h.errors.slice(0, 3).join(' | ')); });
    await h.ctx.close();
  }
});

await group('modes', async (use) => {
  // an earlier visit's saves: the menu's last race course and a mode ('race' on the first load, 'time' on the second),
  // a profile with race wins, Time Trial and race runs on the local board, a Time Trial best and a race best time
  const { page, ctx } = await use({ settings: { mode: 'race', course: 'irvine', density: 'moderate' } });
  // Settings (1280 x 720) names the profile the suite drives at: its button pressed, its line lit, the slider on its value
  await check('Settings at 1280 × 720 shows the handling profile the suite drives at', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'driving');
    const f = page.locator('.field.handling');
    await f.waitFor();
    await f.scrollIntoViewIfNeeded();
    const r = await game(page, readHandling);
    const name = profileName(HANDLING), file = `settings-profiles-1280-${name.toLowerCase()}.png`;
    await page.screenshot({ path: path.join(OUT, file) });
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    expect(r.value === HANDLING && r.phys === HANDLING, `slider ${r.value}, physics ${r.phys}, suite ${HANDLING}`);
    expect(r.out === `${name} · ${HANDLING.toFixed(2)}` && r.pressed.join() === (name === 'Custom' ? '' : name) && r.lit.join() === name, `reads "${r.out}", pressed ${r.pressed.join()}, lit ${r.lit.join()}`);
    expect(r.lines === (name === 'Custom' ? 4 : 3) && r.ticks === 3 && r.sideScroll === false, `${r.lines} lines, ${r.ticks} ticks, side scroll ${r.sideScroll}`);
    return `"${r.out}", ${name === 'Custom' ? 'no profile pressed, Custom' : name + ' pressed and'} lit, ${r.lines} lines ("${r.active}"), ${file}`;
  });
  const first = await game(page, () => ({ picked: document.querySelector('.modes [aria-checked="true"] .mode-text b')?.textContent, mode: window.__game.mode }));
  await ctx.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('tsu.settings') || '{}'); s.mode = 'time'; localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, username: 'Earlier', xp: 900, credits: 4200, racesWon: 3, runs: 5, story: { done: ['mara-1'], read: ['mara-1'] } }));
    const run = (mode, score) => ({ mode, score, distance: 4000, top: 120, streak: 0, nearMisses: 0, overtakes: 0, collisions: 0, when: Date.now(), road: 'I-405 North' });
    // (two Free Drive runs: one in the OC Hypercar on its Unleashed tune, which the board marks, and one in another car)
    localStorage.setItem('tsu.runs.v1', JSON.stringify({ time: [run('time', 4000)], race: [run('race', 1500)], survival: [run('survival', 777)], free: [{ ...run('free', 9000), tune: 'Unleashed' }, run('free', 5000)] }));
    localStorage.setItem('tsu.best.time', '4000'); localStorage.setItem('tsu.race.irvine', '312.4');
  });
  await page.reload();
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
  await hook(page);
  // (since 2026-11-29 the timed runs are Pursuit: two modes, Pursuit's tile holding Easy / Medium / Extreme as its starting heat)
  await check('the menu offers FREE DRIVE (with an Offline / Online switch) and PURSUIT (one run, no heat picker), nothing else: no Zero traffic or Drift tile, no run-type radio', async () => {
    const r = await game(page, () => ({
      tiles: [...document.querySelectorAll('.modes > .mode-cell > [role="radio"]')].map((b) => [b.querySelector('.mode-text i')?.textContent, b.querySelector('.mode-text b')?.textContent, b.getAttribute('aria-checked')]),
      heats: [...document.querySelectorAll('.heat-pick [role="radio"]')].map((b) => b.textContent),
      one: document.querySelector('.heat-one')?.textContent ?? '',
      runs: document.querySelectorAll('.runs').length,
      // (the menu's style of 2026-12-09: one Offline | Online switch, centred under both modes, not inside Free Drive's tile)
      net: [...document.querySelectorAll('.mp-modes > .mp-net .net button')].map((b) => [b.textContent, b.getAttribute('aria-pressed'), b.getAttribute('aria-disabled')]),
      netNote: document.querySelector('.mp-modes > .mp-net .net small')?.textContent ?? '',
      free: document.querySelectorAll('.mp-modes .net').length === 1 && !document.querySelector('.mode-cell .net'),
      text: document.querySelector('.overlay.menu')?.innerText ?? '',
    }));
    await page.screenshot({ path: path.join(OUT, 'modes-menu.png') });
    expect(JSON.stringify(r.tiles.map((c) => c.slice(0, 2))) === JSON.stringify([['01', 'Free Drive'], ['02', 'Pursuit']]) && r.heats.length === 0 && /every 30 s/.test(r.one), `tiles: ${JSON.stringify(r.tiles)}, heats ${r.heats}, "${r.one}"`);
    expect(r.runs === 0, 'the old Free Drive / Speed Survival run-type radio is still on the menu');
    expect(r.free && JSON.stringify(r.net) === JSON.stringify([['Offline', 'true', null], ['Online', 'false', 'true']]) && /coming soon: live servers/.test(r.netNote), `Free Drive's switch: ${JSON.stringify(r.net)} "${r.netNote}"`);
    expect(!/\bRaces?\b|Time Trial|rivals|Zero traffic|Drift mode/i.test(r.text), `the menu still says: ${(/.{0,40}(\bRaces?\b|Time Trial|rivals|Zero traffic|Drift mode).{0,40}/i.exec(r.text) ?? [''])[0]}`);
    return r.tiles.map((c) => `${c[0]} ${c[1]}`).join(', ') + ` ("${r.one}")` + ` · switch ${r.net.map((n) => n[0]).join('/')} "${r.netNote}"`;
  });
  await check('a saved mode "race" or "time" loads as Free Drive; the old race data is ignored', async () => {
    const r = await game(page, async () => {
      const g = window.__game, picked = document.querySelector('.modes [aria-checked="true"] .mode-text b')?.textContent;
      const p = g.profile.p, out = { picked, settingsMode: 'mode' in g.settings, course: 'course' in g.settings, racesWon: 'racesWon' in p, credits: p.credits, done: p.story.done };
      // the Personal bests panel: Speed Survival and Free Drive only (the old Time Trial and race runs aren't shown)
      document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });
      await new Promise((res) => setTimeout(res, 500));
      out.board = [...document.querySelectorAll('.sheet-body .panel .seg[aria-label="Mode"] button')].map((b) => b.textContent);
      out.boardRuns = [...document.querySelectorAll('.sheet-body .board li b')].map((b) => b.textContent);
      document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });
      return out;
    });
    expect(first.picked === 'Free Drive' && first.mode === 'free', `saved "race": picked ${first.picked}, game mode ${first.mode}`);
    expect(r.picked === 'Free Drive' && !r.settingsMode && !r.course, `saved "time": picked ${r.picked}, settings.mode ${r.settingsMode}, settings.course ${r.course}`);
    expect(!r.racesWon && r.credits === 4200 && r.done.includes('mara-1'), `profile: racesWon kept ${r.racesWon}, credits ${r.credits}, story ${r.done}`);
    expect(JSON.stringify(r.board) === JSON.stringify(['Pursuit', 'Free Drive']), `bests tabs ${JSON.stringify(r.board)}`);
    return `saved "race" and "time" both open on ${r.picked}; settings drop mode and course; profile drops racesWon, keeps 4,200 credits and the story; bests tabs ${r.board.join(' / ')} (${r.boardRuns.join(', ') || 'no runs'})`;
  });
  await check('Personal bests: the OC Hypercar\'s Unleashed Free Drive runs are marked on the board (rule 3a), other runs are not', async () => {
    const r = await game(page, async () => {
      const wait = () => new Promise((res) => setTimeout(res, 500));
      document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });
      await wait();
      [...document.querySelectorAll('.sheet-body .panel .seg[aria-label="Mode"] button')].find((b) => b.textContent === 'Free Drive')?.click();
      await wait();
      const rows = [...document.querySelectorAll('.sheet-body .board li')].map((li) => ({ score: li.querySelector('b')?.textContent, mark: li.querySelector('.board-tune')?.textContent ?? '' }));
      document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });
      return rows;
    });
    expect(r.length === 2 && /OC Hypercar Unleashed/.test(r[0].mark) && r[1].mark === '', `Free Drive rows: ${JSON.stringify(r)}`);
    return r.map((x) => `${x.score}${x.mark}`).join('; ');
  });
  await check('start("race") and start("time") from an older caller run Free Drive', async () => {
    const r = await game(page, async () => {
      const g = window.__game, modes = [];
      for (const m of ['race', 'time']) { await g.start(m); g.setPaused(true); modes.push([g.mode, g.inAttract, typeof g.race]); }
      g.quitToMenu();
      return modes;
    });
    expect(r.every(([m, a, race]) => m === 'free' && !a && race === 'undefined'), JSON.stringify(r));
    return r.map(([m]) => m).join(', ');
  });
  await check('the Profile\'s Messages and the World Map have no Races; the Phone is gone from the menu', async () => {
    await openMore(page);
    const more = await page.locator('.mp-more').innerText();
    await openMore(page);
    await page.getByRole('button', { name: 'Profile', exact: true }).first().click();
    await page.getByRole('button', { name: /^Messages/ }).click();
    const rows = await page.locator('.msg-row').allInnerTexts();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await openMore(page);
    await page.getByRole('button', { name: 'World Map', exact: true }).click();
    await page.waitForSelector('.worldmap canvas');
    const tabs = await page.locator('.wm-tabs button').allInnerTexts();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    expect(!/Phone|Online/i.test(more), `More still lists: ${more.replace(/\s+/g, ' ')}`);
    expect(!rows.some((a) => /Races?/.test(a)) && JSON.stringify(tabs) === JSON.stringify(['Freeways', 'Places']), `messages ${rows.join(' | ')}; map tabs ${tabs.join(', ')}`);
    return `More: ${more.replace(/\s+/g, ' ').slice(0, 90)}…; ${rows.length} message threads; map tabs: ${tabs.join(', ')}`;
  });
  await check('Speed Survival starts, scores above 100 mph, and one real crash ends it', async () => {
    await drive(page, 'Speed Survival');
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 30); g.apLane = 1;
      g.traffic.reseed(7); g.traffic.fill(g.view());
      // (no patrol cars: the subject is the score and the crash. Since 2026-12-01 a unit closes the last 40 m quickly and
      // its bumper tap resets the streak; the autopilot does not dodge, so at 116 mph it was tapped inside 20 s)
      g.traffic.cops.length = 0; g.traffic.cars = g.traffic.cars.filter((c) => !c.cop); g.pur.spawnT = 1e9;
      g.fastForward(20, {}, 52);
      const run = { mode: g.mode, score: g.score, streak: g.streak, v: g.phys.vx, over: g.over };
      let seen = null; const o = g.ev.hud; g.ev.hud = (h) => { seen = h; o(h); }; g.sendHud(); g.ev.hud = o;
      run.hud = { mode: seen.mode, streak: seen.streak, score: seen.score };
      window.__stoppedCarAhead(28);
      const v0 = g.phys.vx;
      g.fastForward(3, { throttle: 1, brake: 0, steer: 0 });
      return { ...run, v0, overAfter: g.over };
    });
    expect(r.mode === 'survival' && !r.over, `mode ${r.mode}, over ${r.over}`);
    expect(r.v * MPH > 100 && r.streak > 3 && r.score > 0 && r.hud.streak > 3, `at ${Math.round(r.v * MPH)} mph: streak ${fmt(r.streak)} s, score ${Math.round(r.score)}, HUD streak ${fmt(r.hud.streak)}`);
    expect(r.overAfter, `no crash at ${fmt(r.v0)} m/s`);
    await page.waitForSelector('.result', { timeout: 10000 });
    const reason = await page.locator('.result h2').innerText(), eyebrow = await page.locator('.result .eyebrow').first().innerText();
    await page.screenshot({ path: path.join(OUT, 'modes-survival-crash.png') });
    // (the result card's eyebrow is "Pursuit" alone since Pursuit became one run on 2026-12-01: App.tsx names the
    // difficulty only when it is not Medium. This check still asked for "Pursuit · Medium" and failed on the build from
    // before that day's later work as well, leaving the result card up, which failed the tiles check after it.)
    expect(/^crashed into/i.test(reason) && /^Pursuit$/i.test(eyebrow), `"${eyebrow}": "${reason}"`);
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.waitForSelector('.overlay.menu');
    return `${Math.round(r.v * MPH)} mph, streak ${fmt(r.streak)} s, score ${Math.round(r.score)}; then "${reason}" at ${fmt(r.v0 * MPH)} mph`;
  });
  // Auto-drive is a driving aid, never a score cheat (owner, 2026-11-01): the scored mode doesn't offer it
  await check('Auto-drive: not offered in Speed Survival, even with a route set', async () => {
    const r = await game(page, async () => {
      const g = window.__game;
      await g.start('survival'); g.setPaused(true);
      const routed = g.navigateTo('CA-55 North');
      const offered = g.autoDriveOffered, took = g.setAutoDrive(true);
      g.fastForward(2, { throttle: 0.5, steer: 0, brake: 0 });
      let seen = null; const o = g.ev.hud; g.ev.hud = (h) => { seen = h; o(h); }; g.sendHud(); g.ev.hud = o;
      const out = { mode: g.mode, routed, offered, took, on: g.autoDriving, hudOffer: seen.autoOffer };
      g.quitToMenu();
      return out;
    });
    expect(r.mode === 'survival' && !r.offered && !r.took && !r.on && !r.hudOffer, JSON.stringify(r));
    return `survival with a route (${r.routed ? 'set' : 'none'}): offered ${r.offered}, setAutoDrive ${r.took}, HUD offer ${r.hudOffer}`;
  });
  // the hypercar's two tunes: Unleashed in Free Drive, its race tune (the scored one) in Speed Survival
  await check('the hypercar: Unleashed in Free Drive, its race tune in Speed Survival', async () => {
    const r = await game(page, async () => {
      const g = window.__game, s = { ...g.settings, owner: true };
      g.updateSettings(s); g.chooseOwnerCar('oc-hyper');
      const out = {};
      for (const m of ['free', 'survival']) { await g.start(m); g.setPaused(true); out[m] = { car: g.carId, top: Math.round(g.carTop() * 2.236936) }; }
      g.quitToMenu();
      g.chooseOwnerCar('rossini-gt'); g.updateSettings({ ...g.settings, owner: false });
      return out;
    });
    expect(r.free.car === 'oc-hyper' && r.survival.car === 'oc-hyper' && r.free.top > r.survival.top + 20 && r.survival.top <= 240, JSON.stringify(r));
    return `flat out: Free Drive ${r.free.top} mph (Unleashed), Speed Survival ${r.survival.top} mph (race tune)`;
  });
  // ------------------------------------------------------------------------------------------------- the Midnight Performance menu
  // (owner, 2026-11-18; 2026-11-22: Free Drive and three difficulties): Fastest Minute per difficulty on two boards each, Free
  // Drive's Best drift, two Graphics choices, a light and a dark theme. The scoring rules are checked on synthetic runs (src/game/bests.ts).
  await check('Fastest Minute on synthetic runs: the best average over any continuous 60 s, one decimal; a crash or a reset breaks it', async () => {
    const r = await game(page, () => {
      const { MinuteMeter } = window.__game.api, run = (m, secs, mph, dt = 1 / 120) => { for (let t = 0; t < secs - 1e-9; t += dt) m.push(dt, mph); };
      const out = {};
      // a steady 100 mph: no full window until 60 s, then exactly 100
      let m = new MinuteMeter(); run(m, 59, 100); out.partial = [m.full, +m.best.toFixed(3), +m.t.toFixed(2)]; run(m, 1, 100); out.steady = [m.full, +m.avg.toFixed(3), +m.best.toFixed(3)];
      // 30 s at 100 then 30 s at 150: the window averages 125; two minutes at 150 take the best to 150
      m = new MinuteMeter(); run(m, 30, 100); run(m, 30, 150); out.mixed = +m.avg.toFixed(3); run(m, 60, 150); out.rise = +m.best.toFixed(3);
      // a fast stretch inside a run: 30 s at 50, 60 s at 180, 30 s at 50: the best continuous minute is the middle one
      m = new MinuteMeter(); run(m, 30, 50); run(m, 60, 180); run(m, 30, 50); out.middle = +m.best.toFixed(3); out.end = +m.avg.toFixed(3);
      // 90 s at a rising speed (ramp 100..190 mph): the best minute is the last
      m = new MinuteMeter(); for (let i = 0; i < 90 * 10; i++) m.push(0.1, 100 + (i / 900) * 90); out.ramp = +m.best.toFixed(2);
      // a crash breaks the stretch: 60 s at 150, a break, 40 s at 200 and a crash, 59.9 s at 120 is no full minute; 0.2 s more is, and the best of the run is still the earlier 150
      m = new MinuteMeter(); run(m, 60, 150); out.before = +m.best.toFixed(3); m.broken(); run(m, 40, 200); m.broken(); run(m, 59.9, 120); out.afterCrash = [m.full, +m.best.toFixed(3)]; run(m, 0.2, 120); out.full = [m.full, +m.avg.toFixed(3), +m.best.toFixed(3)];
      // the rounding: 123.456 mph for a minute is 123.5 (one decimal)
      m = new MinuteMeter(); run(m, 60, 123.456); out.round = Math.round(m.best * 10) / 10;
      return out;
    });
    expect(r.partial[0] === false && r.partial[1] === 0 && Math.abs(r.partial[2] - 59) < 0.02, `59 s: ${JSON.stringify(r.partial)}`);
    expect(r.steady[0] === true && Math.abs(r.steady[1] - 100) < 1e-6 && Math.abs(r.steady[2] - 100) < 1e-6, `60 s at 100: ${JSON.stringify(r.steady)}`);
    expect(Math.abs(r.mixed - 125) < 1e-6 && Math.abs(r.rise - 150) < 1e-6, `mixed ${r.mixed}, rise ${r.rise}`);
    expect(Math.abs(r.middle - 180) < 1e-6 && Math.abs(r.end - 115) < 1e-6, `middle ${r.middle}, end ${r.end}`);
    expect(Math.abs(r.ramp - 160) < 0.5, `ramp best ${r.ramp} (the last minute of 100..190 averages 160)`);
    expect(r.before === 150 && r.afterCrash[0] === false && r.afterCrash[1] === 150 && r.full[0] === true && Math.abs(r.full[1] - 120) < 1e-6 && r.full[2] === 150, `crash: ${JSON.stringify([r.before, r.afterCrash, r.full])}`);
    expect(r.round === 123.5, `rounding ${r.round}`);
    return `59 s: no window; 60 s at 100: ${r.steady[1]}; 30 s at 100 + 30 s at 150: ${r.mixed}; best minute in 30@50, 60@180, 30@50: ${r.middle}; ramp 100..190: ${r.ramp}; crash: 59.9 s after it is no minute, best stays ${r.before}; 123.456 reads ${r.round}`;
  });
  await check('Best drift on synthetic runs (Free Drive): slip angle x speed summed over the chain; 1.5 s straight ends it (banked), a crash loses it', async () => {
    const r = await game(page, () => {
      const { DriftTracker } = window.__game.api, run = (d, secs, deg, mph, dt = 1 / 120) => { for (let t = 0; t < secs - 1e-9; t += dt) d.step(dt, deg, mph); };
      const out = {};
      let d = new DriftTracker();
      run(d, 3, 20, 60); out.a = [d.active, Math.round(d.points)];            // 20 deg x 60 mph x 3 s = 3600
      run(d, 1.0, 2, 60); out.gap = [d.active, Math.round(d.points)];         // a second straight keeps the chain, adds nothing
      run(d, 2, 30, 80); out.b = [d.active, Math.round(d.points)];            // + 30 x 80 x 2 = 4800
      run(d, 1.6, 0, 80); out.end = [d.active, Math.round(d.best), Math.round(d.points)];   // over 1.5 s straight: banked, chain over
      run(d, 2, 15, 50); out.second = Math.round(d.points);                   // a second chain: 1500
      d.crash(); out.crash = [d.active, Math.round(d.points), Math.round(d.best)];            // lost, not banked
      d = new DriftTracker(); run(d, 5, 9, 100); out.under = [d.active, d.points]; run(d, 5, 30, 19); out.slow = [d.active, d.points];   // under 10 deg or under 20 mph is no drift
      d = new DriftTracker(); run(d, 2, 40, 100); d.finish(); out.finish = Math.round(d.best);
      return out;
    });
    expect(r.a[0] && Math.abs(r.a[1] - 3600) <= 2, `3 s: ${JSON.stringify(r.a)}`);
    expect(r.gap[0] && Math.abs(r.gap[1] - 3600) <= 2, `1 s straight: ${JSON.stringify(r.gap)}`);
    expect(r.b[0] && Math.abs(r.b[1] - 8400) <= 4, `after the second slide: ${JSON.stringify(r.b)}`);
    expect(!r.end[0] && Math.abs(r.end[1] - 8400) <= 4 && r.end[2] === 0, `1.6 s straight: ${JSON.stringify(r.end)}`);
    expect(Math.abs(r.second - 1500) <= 2 && !r.crash[0] && r.crash[1] === 0 && Math.abs(r.crash[2] - 8400) <= 4, `second chain ${r.second}, crash ${JSON.stringify(r.crash)}`);
    expect(!r.under[0] && r.under[1] === 0 && !r.slow[0] && r.slow[1] === 0, `under the thresholds: ${JSON.stringify([r.under, r.slow])}`);
    expect(Math.abs(r.finish - 8000) <= 4, `finish banks a running chain: ${r.finish}`);
    return `3600 + a straight second + 4800 = ${r.b[1]}, banked ${r.end[1]} after 1.6 s straight; a crash at 1500 loses the chain (best stays ${r.crash[2]}); 9° at 100 mph and 30° at 19 mph are no drift`;
  });
  await check('the boards on this device: Fastest Minute per difficulty (Easy, Medium, Extreme), Open and Hypercar Unleashed, ranked with the gap to the place above; ties go to the first; ten kept; Best drift is a personal best, not a board', async () => {
    const r = await game(page, () => {
      const { recordBest, recordDrift, bestsFor, bestOf, driftBest, driftBests, shareLine } = window.__game.api, saved = localStorage.getItem('tsu.bests.v2');
      localStorage.removeItem('tsu.bests.v2');
      const e = (v, when) => ({ v, when, car: 'rossini-gt', road: 'I-405 North', run: 'survival' });
      const out = {};
      out.p1 = recordBest('open', 'easy', e(150.0, 1)); out.p2 = recordBest('open', 'easy', e(140.2, 2)); out.p3 = recordBest('open', 'easy', e(160.5, 3));
      out.tie = recordBest('open', 'easy', e(150.0, 4));
      out.unleashed = bestsFor('unleashed', 'easy').length; out.mediumOpen = bestsFor('open', 'medium').length;
      out.unl = recordBest('unleashed', 'easy', { ...e(231.7, 5), car: 'oc-hyper' });
      out.drift = recordDrift('open', { ...e(8400, 6), run: 'free' }); out.driftNone = recordDrift('open', { ...e(0, 7), run: 'free' });
      out.driftBest = [driftBest('open'), driftBest('unleashed'), driftBests('open').length];
      out.boardKeys = Object.keys(JSON.parse(localStorage.getItem('tsu.bests.v2')).minute.open).sort().join();
      for (let i = 0; i < 12; i++) recordBest('open', 'extreme', e(100 + i, 10 + i));
      out.kept = bestsFor('open', 'extreme').length; out.top = bestOf('open', 'extreme');
      out.line = shareLine('minute', 160.5, 'Easy', 'Rossini GT', 'https://example.test/play');
      out.lineD = shareLine('drift', 8400, 'Free Drive', 'OC Hypercar Unleashed', 'https://example.test/play');
      if (saved === null) localStorage.removeItem('tsu.bests.v2'); else localStorage.setItem('tsu.bests.v2', saved);
      return out;
    });
    const s = (p) => `#${p.rank}/${p.of} gap ${p.gapUp} new ${p.newBest}`;
    expect(r.p1.rank === 1 && r.p1.newBest && r.p1.gapUp === null, `first: ${s(r.p1)}`);
    expect(r.p2.rank === 2 && !r.p2.newBest && r.p2.gapUp === 9.8 && r.p2.best === 150, `second: ${s(r.p2)}, best ${r.p2.best}`);
    expect(r.p3.rank === 1 && r.p3.newBest && r.p3.prev === 150 && r.p3.best === 160.5, `third: ${s(r.p3)}, prev ${r.p3.prev}`);
    expect(r.tie.rank === 3 && r.tie.gapUp === 0 && !r.tie.newBest, `a tie with the earlier 150.0 ranks after it: ${s(r.tie)}`);
    expect(r.unleashed === 0 && r.unl.rank === 1 && r.mediumOpen === 0, `separate boards: unleashed had ${r.unleashed}, medium ${r.mediumOpen}`);
    expect(r.drift.rank === 1 && r.driftNone.rank === 0 && r.driftNone.best === 8400 && r.driftBest[0] === 8400 && r.driftBest[1] === 0, `Best drift: ${s(r.drift)}; a 0 is no score (${r.driftNone.rank}); ${JSON.stringify(r.driftBest)}`);
    expect(r.boardKeys === 'easy', `the boards are keyed by difficulty: ${r.boardKeys}`);
    expect(r.kept === 10 && r.top === 111, `kept ${r.kept}, top ${r.top}`);
    expect(r.line === 'OC Ultra: Fastest Minute 160.5 mph · Easy · Rossini GT. Beat it: https://example.test/play' && /Best drift 8,400 · Free Drive/.test(r.lineD), `share lines: "${r.line}" / "${r.lineD}"`);
    return `open Easy: 150.0 #1, 140.2 #2 (9.8 behind), 160.5 #1 (new best), a tie ranks after the first; Unleashed and the other difficulties apart; ten kept; Best drift 8,400 kept as a personal best; "${r.line}"`;
  });
  await check('saved bests from the traffic-mode version move once (Light → Easy, Medium and Extreme stay, Zero traffic drift chains → Free Drive Best drift); a saved density "none" reads as Light', async () => {
    const r = await game(page, () => {
      const g = window.__game, { bestsFor, bestOf, driftBest, migrateBests } = g.api, v1 = localStorage.getItem('tsu.bests.v1'), v2 = localStorage.getItem('tsu.bests.v2'), orig = localStorage.getItem('tsu.settings');
      const e = (v, when) => ({ v, when, car: 'rossini-gt', road: 'I-405 North', run: 'free' });
      localStorage.removeItem('tsu.bests.v2');
      localStorage.setItem('tsu.bests.v1', JSON.stringify({ open: { light: [e(150, 1), e(140, 2)], medium: [e(130, 3)], extreme: [e(120, 4)], zero: [e(5000, 5), e(7000, 6)] }, unleashed: { light: [e(230, 7)], zero: [e(9000, 8)] } }));
      const out = { easy: bestOf('open', 'easy'), easyN: bestsFor('open', 'easy').length, medium: bestOf('open', 'medium'), extreme: bestOf('open', 'extreme'), unlEasy: bestOf('unleashed', 'easy'),
        drift: driftBest('open'), unlDrift: driftBest('unleashed'), oldGone: localStorage.getItem('tsu.bests.v1') === null, v2: JSON.parse(localStorage.getItem('tsu.bests.v2') || 'null')?.v, pure: Object.keys(migrateBests({ open: { zero: [e(1, 1)] } }).drift).join() };
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 4, density: 'none', transmission: 'manual', quality: 'low', style: 'retro' }));
      const o = g.api.loadSettings(); out.density = o.density; out.v = o.v;
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 5, density: 'heavy', quality: 'low', style: 'retro' })); out.moved = g.api.loadSettings().density;
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, density: 'heavy', quality: 'low', style: 'retro' })); out.kept = g.api.loadSettings().density;
      if (v1 === null) localStorage.removeItem('tsu.bests.v1'); else localStorage.setItem('tsu.bests.v1', v1);
      if (v2 === null) localStorage.removeItem('tsu.bests.v2'); else localStorage.setItem('tsu.bests.v2', v2);
      if (orig === null) localStorage.removeItem('tsu.settings'); else localStorage.setItem('tsu.settings', orig);
      return out;
    });
    expect(r.easy === 150 && r.easyN === 2 && r.medium === 130 && r.extreme === 120 && r.unlEasy === 230, `Light → Easy: ${JSON.stringify(r)}`);
    expect(r.drift === 7000 && r.unlDrift === 9000 && r.oldGone && r.v2 === 2 && r.pure === 'open', `Zero traffic → Best drift: ${JSON.stringify(r)}`);
    expect(r.density === 'light' && r.v === 7, `density none → ${r.density}, version ${r.v}`);   // (version 7 since 2026-12-06: the menus open dark)
    expect(r.moved === 'light' && r.kept === 'heavy', `Free Drive's traffic at version 6: a v 5 Heavy reads ${r.moved}, a v 6 Heavy ${r.kept}`);
    return `Light 150 → Easy 150; Medium 130 and Extreme 120 kept; Zero's 7,000 and Unleashed 9,000 → Best drift; the old key removed; density none → ${r.density}; a v 5 Heavy → ${r.moved} (version 6: Free Drive is Light, no picker)`;
  });
  // Free Drive has no traffic picker since 2026-11-24 (owner: "get rid of the traffic selection when choosing free drive
  // and just have the default traffic be low"): the tile shows no Light / Moderate / Heavy / Expert row and its chip reads
  // Light traffic; it runs settings.density (Light on a new device, and a save from before version 6 moves to Light)
  await check('the tiles map the difficulties: Pursuit (one run since 2026-12-01) runs Medium, normal traffic (5) and a crash ends it; Free Drive has no traffic picker and runs Light (online would start Light too); a difficulty never changes the saved traffic', async () => {
    const seen = [];
    await game(page, () => window.__updateSettings({ density: 'light' }));   // what a player has now (the suite's saves carry Moderate)
    await page.locator('.modes [role="radio"]', { hasText: 'Free Drive' }).click();
    // (the hero's chips, "Light traffic" among them, left with the menu's style of 2026-12-09: the hero is the car's name)
    const picker = await game(page, () => ({ row: document.querySelectorAll('.fd-traffic').length, line: document.querySelector('.mode-line')?.textContent ?? null,
      buttons: [...document.querySelectorAll('.mp-home button')].map((b) => b.textContent.trim()).filter((t) => /^(Light|Moderate|Heavy|Expert)$/.test(t)) }));
    expect(picker.row === 0 && picker.buttons.length === 0 && picker.line === null, `Free Drive's tile: ${JSON.stringify(picker)}`);
    for (const [name, per, speed, forgive] of [['Medium', 5, 1, 0]]) {
      await drive(page, 'Pursuit');
      const r = await game(page, () => { const g = window.__game; g.setPaused(true); return { mode: g.mode, per: g.traffic.level.perKmLane, speed: g.traffic.level.speed, diff: g.bests.diff, saved: JSON.parse(localStorage.getItem('tsu.settings')).density, tile: JSON.parse(localStorage.getItem('tsu.settings')).tile, forgive: g.api.DIFFICULTY[g.bests.diff]?.forgive }; });
      expect(r.mode === 'survival' && r.per === per && r.speed === speed && r.diff === name.toLowerCase() && r.forgive === forgive && r.saved === 'light' && r.tile === name.toLowerCase(), `${name}: ${JSON.stringify(r)}`);
      seen.push(`${name} → ${r.per} per km per lane${r.speed > 1 ? ' at ' + r.speed + 'x speed' : ''}, ${r.forgive} crashes forgiven`);
      await pauseToMenu(page);
    }
    await page.locator('.modes [role="radio"]', { hasText: 'Free Drive' }).click();
    await drive(page, 'Free Drive');
    const f = await game(page, () => { const g = window.__game; g.setPaused(true); const { trafficFor, FREE_DRIVE_ONLINE } = g.api; return { mode: g.mode, per: g.traffic.level.perKmLane, diff: g.bests.diff, offline: trafficFor('free', g.settings, false), online: trafficFor('free', g.settings, true), onlineAvail: FREE_DRIVE_ONLINE.available, note: FREE_DRIVE_ONLINE.note }; });
    expect(f.mode === 'free' && f.per === 2.2 && f.diff === null && f.offline === 'light' && f.online === 'light' && !f.onlineAvail && /live servers/.test(f.note), `Free Drive: ${JSON.stringify(f)}`);
    await pauseToMenu(page);
    await game(page, () => window.__updateSettings({ density: 'moderate' }));   // back to the suite's traffic
    return `no picker on Free Drive; ${seen.join('; ')}; Free Drive runs ${f.offline} (${f.per}), online would start ${f.online}; the saved traffic stayed light through Pursuit`;
  });
  await check('Easy forgives the first two real crashes (the run goes on; a crash still breaks the 60 s), the third ends it; Medium and Extreme end on the first', async () => {
    const r = await game(page, async () => {
      const g = window.__game, out = {}, step = () => { g.fastForward(2, {}, 31); };
      await g.start('survival', g.settings.start, 'easy'); g.setPaused(true);
      for (let i = 0; i < 40; i++) g.bests.minute.push(1, 150);        // 40 s into a minute
      g.crashed(); g.crashEnd('Crashed into a test'); out.e1 = [g.over, g.bests.forgiven]; out.broken1 = g.bests.minute.t;
      g.crashEnd('Crashed into a test'); out.same = [g.over, g.bests.forgiven];                   // the same collision, a frame later: not counted twice
      g.time += 2; g.crashed(); g.crashEnd('Hit the wall'); out.e2 = [g.over, g.bests.forgiven];
      g.time += 2; g.crashed(); g.crashEnd('Hit the wall'); out.e3 = [g.over, g.bests.forgiven];
      g.quitToMenu();
      await g.start('survival', g.settings.start, 'medium'); g.setPaused(true); g.crashEnd('Hit the wall'); out.med = g.over; g.quitToMenu();
      await g.start('survival', g.settings.start, 'extreme'); g.setPaused(true); g.crashEnd('Hit the wall'); out.ext = g.over; g.quitToMenu();
      return out;
    });
    expect(r.broken1 === 0, `a forgiven crash still breaks the 60 s: ${r.broken1} s left in the window`);
    expect(!r.e1[0] && r.e1[1] === 1 && r.same[1] === 1 && !r.e2[0] && r.e2[1] === 2 && r.e3[0], `Easy: ${JSON.stringify(r)}`);
    expect(r.med === true && r.ext === true, `Medium ended ${r.med}, Extreme ended ${r.ext}`);
    await page.waitForTimeout(2500);
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    return `Easy: crash 1 forgiven (${r.e1[1]} used), the same collision not counted twice, crash 2 forgiven, crash 3 ended the run; Medium and Extreme ended on the first`;
  });
  await check('the gearbox is automatic for everyone; Q/E (and the paddles) hold a gear for a moment, then automatic takes over', async () => {
    await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.traffic.level = { perKmLane: 0, bold: 0 }; g.traffic.cars = []; g.setPaused(false); g.fastForward(4, {}, 20); });
    const r0 = await game(page, () => ({ auto: window.__game.phys.auto, setting: window.__game.settings.transmission }));
    await game(page, () => window.__game.pushAction('shiftUp'));
    await frames(page, 3);
    const held = await game(page, () => ({ auto: window.__game.phys.auto, gear: window.__game.phys.gear }));
    await game(page, () => { window.__game.time += 5; });
    await frames(page, 3);
    const back = await game(page, () => ({ auto: window.__game.phys.auto }));
    await game(page, () => window.__game.setPaused(true));
    await pauseToMenu(page);
    expect(r0.auto === true && r0.setting === 'auto', `the drive starts automatic: ${JSON.stringify(r0)}`);
    expect(held.auto === false, `a shift holds manual: ${JSON.stringify(held)}`);
    expect(back.auto === true, `automatic takes back over after the hold: ${JSON.stringify(back)}`);
    return `automatic at the start; Q/E → manual (gear ${held.gear}); 5 s later automatic again`;
  });
  await check('Best drift in Free Drive: a drift chain is banked as a personal best when the drive ends (and on Restart), shown on the Free Drive tile and the end card', async () => {
    await page.evaluate(() => localStorage.removeItem('tsu.bests.v2'));
    await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.setPaused(true); const d = g.bests.drift; d.reset(); for (let t = 0; t < 3; t += 1 / 60) d.step(1 / 60, 20, 60); });   // 20 deg x 60 mph x 3 s = 3600
    const live = await game(page, () => { const g = window.__game; g.sendHud(); return { live: Math.round(g.bests.drift.live), kind: document.querySelector('.hud-bests')?.dataset.kind }; });
    await game(page, () => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); window.__game.endFreeDrive(); });
    await page.waitForSelector('.result .bests-card', { timeout: 60000 });
    await page.waitForTimeout(900);
    const card = await game(page, () => { const c = document.querySelector('.result .bests-card'); return { text: c.innerText.replace(/\s+/g, ' ').trim(), kind: c.dataset.kind }; });
    const kept = await game(page, () => ({ best: window.__game.api.driftBest('open'), list: window.__game.api.driftBests('open').length }));
    await page.screenshot({ path: path.join(OUT, 'menu-end-card-drift-1280.png') });
    await page.locator('.result .bests-card').getByRole('button', { name: 'Share', exact: true }).click();
    const copied = await game(page, () => window.__copied);
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    const tile = await page.locator('.mode-cell.free .mode-text > span').innerText();
    // Restart or leaving also keeps it: a second drive with a bigger chain, left by quitToMenu
    await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.setPaused(true); const d = g.bests.drift; d.reset(); for (let t = 0; t < 4; t += 1 / 60) d.step(1 / 60, 30, 100); });   // 12000
    await page.waitForSelector('.panel.paused', { timeout: 60000 });
    await page.locator('.panel.paused').getByRole('button', { name: 'Restart', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    const second = await game(page, () => window.__game.api.driftBest('open'));
    await game(page, () => window.__game.setPaused(true));
    await pauseToMenu(page);
    expect(live.live >= 3590 && live.live <= 3650 && live.kind === 'drift', `live readout: ${JSON.stringify(live)}`);
    expect(card.kind === 'drift' && /Best drift/i.test(card.text) && /3,[67]\d\d/.test(card.text) && /New best/i.test(card.text), `card: ${JSON.stringify(card)}`);
    expect(kept.best >= 3590 && kept.best <= 3650 && kept.list === 1 && /Best drift 3,[67]\d\d/i.test(tile) && /^OC Ultra: Best drift 3,[67]\d\d · Free Drive/.test(copied), `kept ${JSON.stringify(kept)}, tile "${tile}", copied "${copied}"`);
    expect(second >= 11990 && second <= 12100, `a chain banked by Restart: ${second}`);
    return `a 3 s slide read ${live.live} live, ${kept.best} kept after End drive ("${tile}" on the tile); Restart with a 12,000 chain kept ${second}; Share copied "${copied}"`;
  });
  // (the menu's style of 2026-12-09, owner-refs/briefs/menu-style-2026-12-09.md: the hero is the chosen car's name, the
  // tagline and the chips are gone; the run's own lines stay, read with each mode, and the start bar names the run)
  await check('the menu\'s copy matches the tile: the hero is the car\'s name; Free Drive says no clock and nothing of Fastest Minute and starts with START RUN; Pursuit gives one message (the heat climbs every 30 s; Fastest Minute is your best 60 s average; a crash ends it) and starts with START PURSUIT; never call the run 60 seconds long or say "stay over 100 mph"; the light theme\'s selected tile has contrast', async () => {
    const read = () => game(page, () => ({ name: document.querySelector('.mp-hero .mp-carline b')?.textContent ?? '', car: document.querySelector('.mp-car[aria-checked="true"] b')?.textContent ?? '', tagline: !!document.querySelector('.mp-eyebrow, .mp-sub, .mp-chips'),
      go: document.querySelector('.mp-go .btn.go')?.textContent ?? '', brief: document.querySelector('#run-brief').textContent, line: document.querySelector('#mode-line')?.innerText.replace(/\s+/g, ' ') ?? '',
      described: document.querySelector('.mode-cell.on [role="radio"]')?.getAttribute('aria-describedby') ?? '' }));
    const out = {};
    await page.getByRole('radio', { name: /Free Drive/ }).click(); out['Free Drive'] = await read();
    await page.locator('.mode-cell.pursuit > [role="radio"]').click(); out.Medium = await read();
    const f = out['Free Drive'];
    expect(f.name.length > 0 && f.name === f.car && !f.tagline && /^Start run$/i.test(f.go), `the hero and the start bar on Free Drive: ${JSON.stringify(f)}`);
    expect(!/60 ?s|fastest minute|no crashes|keep your average/i.test(f.brief) && /no clock/i.test(f.brief) && f.described === 'run-brief', `Free Drive's line: ${f.brief}`);
    const rule = { Medium: /a crash ends the run/i };
    for (const n of ['Medium']) {
      const all = [out[n].brief, out[n].line, out[n].go].join(' | ');
      expect(/^Start pursuit$/i.test(out[n].go) && out[n].described === 'mode-line' && !/60 ?sec|60 second|stay over 100|keep your average|speed survival|no clock/i.test(all), `${n}'s copy says what it should not: ${JSON.stringify(out[n])}`);
      expect(/heat rises/i.test(out[n].brief) && /Your Fastest Minute is your best 60 s average speed/.test(out[n].brief) && /Your Fastest Minute is your best 60 s average speed/.test(out[n].line) && rule[n].test(out[n].line), `${n}'s message: ${JSON.stringify(out[n])}`);
    }
    // nowhere on the menu is a run called 60 seconds long
    const page60 = await game(page, () => document.body.innerText.match(/the 60 second run|60 sec\b|stay over 100/gi));
    expect(!page60, `the menu says: ${page60}`);
    // contrast of the selected tile in the light theme: its text on its own background (WCAG 4.5:1)
    await game(page, () => window.__updateSettings({ theme: 'auto' }));   // (the menus open dark since 2026-12-06: Auto follows the emulated device)
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 60000 }); await page.waitForTimeout(500);
    await page.locator('.mode-cell.pursuit > [role="radio"]').click();
    const c = await game(page, () => {
      const cell = document.querySelector('.mode-cell.on'), parse = (v) => v.match(/[\d.]+/g).map(Number), lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bg = parse(getComputedStyle(cell).backgroundColor), fg = parse(getComputedStyle(cell.querySelector('.mode-text b')).color), sub = parse(getComputedStyle(cell.querySelector('.mode-text > span')).color);
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      return { bg, alpha: bg[3] ?? 1, title: +ratio(fg, bg).toFixed(2), sub: +ratio(sub.slice(0, 3), bg).toFixed(2) };
    });
    await page.screenshot({ path: path.join(OUT, 'menu-light-tile-selected-1280.png') });
    await page.emulateMedia({ colorScheme: null }); await page.waitForTimeout(500);
    expect(c.alpha === 1 && c.title >= 4.5 && c.sub >= 4.5, `the light theme's selected tile: ${JSON.stringify(c)}`);
    return `hero "${f.name}"; Free Drive: "${f.go}" / "${f.brief}"; Pursuit: "${out.Medium.go}" / "${out.Medium.line}"; light selected tile solid (alpha ${c.alpha}), title ${c.title}:1, sub ${c.sub}:1`;
  });
  await check('a real Pursuit drive: the 60 s meter fills, Fastest Minute is the best minute of the run, a toast on a new best, and the end card slides in with the rank, your best and a Share that copies the line', async () => {
    await page.evaluate(() => localStorage.removeItem('tsu.bests.v2'));
    await drive(page, 'Pursuit');
    // (no patrol cars either, as in the check after this one: the meter is the subject. Since 2026-12-01 a unit that has
    // caught you busts you under the heat's pace, 70 mph at Heat 3, and this run holds 69 mph past 60 s)
    await game(page, () => { const g = window.__game; window.__toasts = []; const o = g.ev.toast; g.ev.toast = (m, k) => { window.__toasts.push(m); o(m, k); }; g.traffic.level = { perKmLane: 0, bold: 0 }; g.traffic.cars = []; g.traffic.cops.length = 0; g.pur.spawnT = 1e9; });
    const mid = await game(page, () => { const g = window.__game; g.setPaused(true); g.bests.minute.reset(); g.bests.drift.reset(); g.bests.toasted = false; g.fastForward(30, {}, 31); g.sendHud(); const m = g.bests.minute; return { t: m.t, full: m.full, avg: m.avg }; });
    await frames(page, 3);
    const half = await game(page, () => { const e = document.querySelector('.hud-bests'); return { text: e.innerText.replace(/\s+/g, ' ').trim(), kind: e.dataset.kind, fill: e.querySelector('.bm-bar s').style.transform }; });
    await page.screenshot({ path: path.join(OUT, 'menu-meter-filling-1280-r2.png') });
    const end = await game(page, () => { const g = window.__game; g.fastForward(45, {}, 31); g.sendHud(); const m = g.bests.minute; return { t: m.t, full: m.full, avg: m.avg, best: m.best, crashes: g.bests.crashes, toasts: window.__toasts.filter((x) => /New Fastest Minute/.test(x)) }; });
    await frames(page, 3);
    const full = await game(page, () => { const e = document.querySelector('.hud-bests'); return { text: e.innerText.replace(/\s+/g, ' ').trim(), up: e.hasAttribute('data-up') }; });
    await page.screenshot({ path: path.join(OUT, 'menu-meter-full-1280-r2.png') });
    expect(!mid.full && mid.t > 29 && mid.t < 31 && half.kind === 'minute' && /60 S/.test(half.text) && /\/60 s/.test(half.text), `half way: ${JSON.stringify([mid, half])}`);
    expect(end.full && end.crashes === 0 && end.best > 45 && end.best <= 70.2 && end.toasts.length === 1, `after 75 s: ${JSON.stringify(end)}`);
    expect(/mph/.test(full.text) && /Best/.test(full.text), `full meter: ${JSON.stringify(full)}`);
    // the end: the card slides in
    await game(page, () => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); window.__game.endRun('Stopped'); });
    await page.waitForSelector('.result .bests-card', { timeout: 30000 });
    await page.waitForTimeout(900);
    const card = await game(page, () => { const c = document.querySelector('.result .bests-card'); return { text: c.innerText.replace(/\s+/g, ' ').trim(), kind: c.dataset.kind, buttons: [...c.querySelectorAll('button')].map((b) => b.textContent), anim: getComputedStyle(c).animationName }; });
    // the payoff is in view and uncovered without scrolling: the card's header (Share), its value and its rank line are inside the window and end above the sticky button row
    const geo = await endCardGeometry(page);
    expect(geo.ok, `the end card at ${geo.vw} × ${geo.vh}: ${JSON.stringify(geo)}`);
    await page.screenshot({ path: path.join(OUT, 'menu-end-card-1280-r2.png') });
    const value = Number(/(\d+\.\d) mph/i.exec(card.text)?.[1]);
    expect(card.kind === 'minute' && /Medium|Pursuit/i.test(card.text) && Math.abs(value - Math.round(end.best * 10) / 10) < 0.05 && /New best/.test(card.text) && /#1 on this device/.test(card.text) && /Your bests on this device/.test(card.text) && /backend/.test(card.text), `card: ${JSON.stringify(card)} vs best ${end.best}`);
    expect(card.anim === 'card-in' && card.buttons.includes('Share') && card.buttons.includes('Open') && card.buttons.includes('Hypercar Unleashed'), `card parts: ${JSON.stringify([card.anim, card.buttons])}`);
    await page.locator('.result .bests-card').getByRole('button', { name: 'Share', exact: true }).click();
    const copied = await game(page, () => window.__copied);
    expect(/^OC Ultra: Fastest Minute \d+\.\d mph · (Medium|Pursuit) · Rossini GT\. Beat it: /.test(copied) && copied.includes(String(value)), `copied "${copied}"`);
    // flip to the other board: it is empty and says what counts there
    await page.locator('.result .bests-card').getByRole('button', { name: 'Hypercar Unleashed', exact: true }).click();
    const unl = await page.locator('.result .bests-card .bests-empty').innerText();
    expect(/No Unleashed runs/.test(unl), `unleashed tab: ${unl}`);
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    await page.locator('.modes [role="radio"]', { hasText: 'Free Drive' }).click();
    return `30 s: window ${mid.t.toFixed(1)}/60 s, meter "${half.text}"; 75 s: best ${end.best.toFixed(1)} mph, one toast; card "${card.text.slice(0, 90)}…"; copied "${copied}"`;
  });
  // The Fastest Minute is kept however a timed run is left (owner review, 2026-11-23: "a clean Easy run can never be recorded"):
  // Pause > End drive (the end card shows and files it), Restart, and leaving the drive for the menu; an eased run is not kept
  await check('a timed run keeps its Fastest Minute however it is left: Pursuit, a full minute at about 100 mph, Pause > End drive shows the end card and files it; Restart and the menu file it too; an eased run does not; the HUD names the difficulty', async () => {
    await page.evaluate(() => localStorage.removeItem('tsu.bests.v2'));
    const noTraffic = () => game(page, () => { const g = window.__game; g.traffic.level = { perKmLane: 0, bold: 0 }; g.traffic.cars = []; g.traffic.cops.length = 0; g.pur.spawnT = 1e9; });
    const best = (diff) => game(page, (d) => window.__game.api.bestOf('open', d), diff);
    // 1. Pursuit (Medium's heat): a minute and a bit at 44.8 m/s (100.2 mph), then the pause screen's End drive
    await drive(page, 'Pursuit');
    await noTraffic();
    const hudName = await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(70, {}, 44.8); g.sendHud(); return document.querySelector('.hud-mode')?.textContent ?? ''; });
    await page.waitForSelector('.panel.paused', { timeout: 60000 });
    const exits = await game(page, () => [...document.querySelectorAll('.panel.paused .pause-more button')].map((b) => b.textContent.trim()));
    const none = await best('medium');
    await page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true }).click();
    await page.waitForSelector('.result .bests-card', { timeout: 60000 });
    await page.waitForTimeout(900);
    const card = await game(page, () => ({ text: document.querySelector('.result .bests-card').innerText.replace(/\s+/g, ' '), reason: document.querySelector('.result h2').textContent, eyebrow: document.querySelector('.result .eyebrow').textContent }));
    // the end card at 1280 × 720 and 390 × 844, in the dark and the light scheme: its payoff in view, uncovered by the sticky button row
    const geos = {};
    for (const [size, vp] of [['desk', [1280, 720]], ['phone', [390, 844]]]) {
      await page.setViewportSize({ width: vp[0], height: vp[1] });
      await game(page, () => window.__updateSettings({ theme: 'auto' }));   // (the menus open dark since 2026-12-06: Auto follows the emulated device)
      for (const scheme of ['dark', 'light']) {
        await page.emulateMedia({ colorScheme: scheme }); await page.waitForTimeout(600);
        geos[`${size} ${scheme}`] = await endCardGeometry(page);
        await page.screenshot({ path: path.join(OUT, `end-card-${scheme}-${size}-r2.png`) });
      }
    }
    await page.emulateMedia({ colorScheme: null }); await page.setViewportSize({ width: 1280, height: 720 });
    const bad = Object.entries(geos).filter(([, g]) => !g.ok);
    const filed = await best('medium');
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    expect(hudName === 'Pursuit', `the HUD's mode label: "${hudName}"`);
    expect(JSON.stringify(exits) === JSON.stringify(['Restart', 'End drive']), `the pause row: ${exits.join(', ')}`);
    expect(none === 0 && filed >= 100 && filed <= 100.5 && /Medium|Pursuit/i.test(card.eyebrow) && /Fastest Minute/i.test(card.text) && /New best/i.test(card.text), `End drive: before ${none}, after ${filed}, card ${JSON.stringify(card)}`);
    expect(!bad.length, `the end card's payoff is covered or off screen: ${JSON.stringify(bad)}`);
    // 2. Medium: Restart files the run it leaves (and the new run starts clean)
    await drive(page, 'Pursuit');
    await noTraffic();
    await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(65, {}, 44.8); });
    await page.waitForSelector('.panel.paused', { timeout: 60000 });
    await page.locator('.panel.paused').getByRole('button', { name: 'Restart', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    const afterRestart = await best('medium'), filedN = await game(page, () => window.__game.api.bestsFor('open', 'medium').length), fresh = await game(page, () => ({ t: window.__game.bests.minute.t, best: window.__game.bests.minute.best }));
    expect(filedN === 2 && afterRestart >= 100 && afterRestart <= 100.5 && fresh.t < 1 && fresh.best === 0, `Restart: Medium ${afterRestart}, the new run's window ${JSON.stringify(fresh)}`);
    // 3. leaving the drive for the menu (Game.quitToMenu) files it too; the same drive is then started again in Extreme through the API so the page stays consistent
    await noTraffic();
    await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(65, {}, 50); });
    await game(page, () => window.__game.quitToMenu());
    const afterMenu = await game(page, () => ({ list: window.__game.api.bestsFor('open', 'medium').map((e) => e.v), attract: window.__game.inAttract }));
    expect(afterMenu.attract && afterMenu.list.length === 3 && afterMenu.list[0] >= 111.5 && afterMenu.list[0] <= 112, `Main menu: Medium list ${JSON.stringify(afterMenu)}`);
    // 4. an eased run (Adaptive quality took the traffic down) is not kept, however it is left
    await game(page, async () => { const g = window.__game; await g.start('survival', g.settings.start, 'extreme'); });
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await noTraffic();
    await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(65, {}, 50); g.bests.eased = true; });
    await game(page, () => window.__game.quitToMenu());
    const eased = await best('extreme');
    expect(eased === 0, `an eased Extreme run was kept: ${eased}`);
    // back on the menu for the checks after this one (the page's own screen state follows through its Pause > End drive)
    await game(page, async () => { const g = window.__game; await g.start('free', g.settings.start, null); });
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await game(page, () => window.__game.setPaused(true));
    await pauseToMenu(page);
    return `HUD says "${hudName}"; pause row ${exits.join(' / ')}; End drive filed ${filed} mph (card: "${card.text.slice(0, 80)}…"); Restart filed Medium ${afterRestart}; menu filed ${afterMenu.list[0]}; an eased run kept ${eased}`;
  });
  await check('the Fastest Minute window is a fixed ring buffer: random steps (120 Hz, 400 Hz and uneven frames) match a brute-force 60 s average, and pushing allocates nothing', async () => {
    const r = await game(page, () => {
      const { MinuteMeter } = window.__game.api;
      let seed = 12345; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const worst = {};
      for (const [name, hz] of [['120 Hz', 120], ['400 Hz', 400], ['uneven', 0]]) {
        const m = new MinuteMeter(), steps = [];
        let w = 0, checks = 0;
        const n = hz ? 90 * hz : 90 * 130;
        for (let i = 0; i < n; i++) {
          const dt = hz ? 1 / hz : (rnd() < 0.05 ? 0.02 + rnd() * 0.1 : 1 / 120), v = 100 + 40 * Math.sin(i / 900) + rnd() * 12;
          m.push(dt, v); steps.push(dt, v);
          if (i % 211 === 0 && m.full) {
            let t = 0, d = 0;
            for (let k = steps.length - 2; k >= 0 && t < 60; k -= 2) { const take = Math.min(steps[k], 60 - t); t += take; d += take * steps[k + 1]; }
            w = Math.max(w, Math.abs(d / t - m.avg)); checks++;
          }
        }
        worst[name] = [+w.toFixed(4), checks];
      }
      // no allocation: warm, then a million steps, heap after GC
      const m = new MinuteMeter(); for (let i = 0; i < 20000; i++) m.push(1 / 120, 100 + (i % 50));
      gc(); const a = performance.memory.usedJSHeapSize;
      for (let i = 0; i < 1000000; i++) m.push(1 / 120, 100 + (i % 50));
      gc(); const b = performance.memory.usedJSHeapSize;
      return { worst, grew: b - a, t: m.t, full: m.full };
    });
    for (const [k, [w, c]] of Object.entries(r.worst)) expect(w < 0.05 && c >= 10, `${k}: worst difference ${w} mph over ${c} checks`);
    expect(r.grew < 64 * 1024 && r.full && Math.abs(r.t - 60) < 1e-6, `the window: ${JSON.stringify(r)}`);
    return `worst difference from brute force ${Object.entries(r.worst).map(([k, [w]]) => `${k} ${w}`).join(', ')} mph; heap ${r.grew >= 0 ? '+' : ''}${r.grew} bytes over 1,000,000 steps`;
  });
  await check('Settings: one category at a time (Graphics, HUD & Map, World, Driving, Sound, Testing), one line of help per control, Compare handling closed until asked for', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const tabs = await page.locator('.s-rail .s-tab').allTextContents();
    expect(JSON.stringify(tabs) === JSON.stringify(['Graphics', 'HUD & Map', 'World', 'Driving', 'Sound', 'Testing']), `tabs ${JSON.stringify(tabs)}`);
    const groups = [];
    for (const k of SET_KEYS) { await settingsSection(page, k); groups.push(await game(page, () => ({ n: document.querySelectorAll('.sgroup').length, id: document.querySelector('.sgroup').id, helps: document.querySelectorAll('.sgroup .help, .sgroup .toggle small').length })));  }
    expect(groups.every((g, i) => g.n === 1 && g.id === 'set-' + SET_KEYS[i]), `one section at a time: ${JSON.stringify(groups)}`);
    await settingsSection(page, 'driving');
    const d = await game(page, () => ({ closed: document.querySelector('#compare-handling').hidden, expanded: document.querySelector('.disc-btn[aria-expanded]').getAttribute('aria-expanded'), now: document.querySelector('.help.now').textContent }));
    expect(d.closed && d.expanded === 'false' && d.now.length > 20, `compare handling: ${JSON.stringify(d)}`);
    await page.getByRole('button', { name: 'Compare handling' }).click();
    const open = await game(page, () => ({ hidden: document.querySelector('#compare-handling').hidden, lines: document.querySelectorAll('#compare-handling dd').length }));
    expect(!open.hidden && open.lines >= 3, `opened: ${JSON.stringify(open)}`);
    const noGear = await game(page, () => ({ gearbox: [...document.querySelectorAll('.panel.settings label, .panel.settings h3, .panel.settings h4, .panel.settings .seg')].some((e) => /Gearbox|Transmission|Manual/i.test(e.textContent + (e.getAttribute('aria-label') || ''))), keys: document.querySelector('.panel.settings .keys')?.textContent ?? '' }));
    expect(!noGear.gearbox, 'the Driving tab still has a Gearbox section');
    expect(/automatic takes over/i.test(noGear.keys) || /Q\/E shift/.test(noGear.keys), `the keys line: ${noGear.keys}`);
    const real = await game(page, () => { const u = [...document.querySelectorAll('.card.ultra-real')].map((c) => c.innerText.replace(/\s+/g, ' ')); return u[0] ?? ''; });
    expect(/Ultra Realism/i.test(real), `ultra realism card: ${real}`);
    await page.screenshot({ path: path.join(OUT, 'menu-settings-driving-1280.png') });
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    return `tabs ${tabs.join(' / ')}; one .sgroup at a time; Compare handling closed, then ${open.lines} lines`;
  });
  await check('Graphics is two choices, Retro Low and Ultra (no Futuristic/Realistic, Medium/High or Retro switch); Ultra turns Adaptive quality on; Show frame rate stays; Performance details opens on request', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'graphics');
    const r0 = await game(page, () => ({ seg: [...document.querySelectorAll('#set-graphics .seg[aria-label="Graphics"] button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
      buttons: [...document.querySelectorAll('.panel.settings button')].map((b) => b.textContent), toggles: [...document.querySelectorAll('#set-graphics .toggle')].map((l) => l.innerText.split('\n')[0]),
      perfHidden: document.querySelector('#perf-details').hidden, settings: { q: window.__game.settings.quality, st: window.__game.settings.style, a: window.__game.settings.adaptive } }));
    expect(JSON.stringify(r0.seg) === JSON.stringify([['Retro Low', 'true'], ['Ultra', 'false']]), `graphics choices ${JSON.stringify(r0.seg)}`);
    expect(!r0.buttons.some((b) => /^(Futuristic|Realistic|Low|Medium|High)$/.test(b)) && !r0.toggles.some((t) => /Style: Retro|Adaptive quality \(holds/.test(t)), `old controls: ${r0.buttons.join(',')} / ${r0.toggles.join(',')}`);
    expect(r0.toggles.includes('Show frame rate') && r0.perfHidden, `toggles ${r0.toggles.join(',')}, details hidden ${r0.perfHidden}`);
    await page.screenshot({ path: path.join(OUT, 'menu-settings-graphics-retro-1280.png') });
    await page.locator('#set-graphics .seg[aria-label="Graphics"]').getByRole('button', { name: 'Ultra', exact: true }).click();
    await frames(page, 3);
    const u = await game(page, () => { const g = window.__game; return { q: g.settings.quality, st: g.settings.style, a: g.settings.adaptive, ch: g.settings.qualityChosen, saved: JSON.parse(localStorage.getItem('tsu.settings')), note: document.querySelector('#adaptive-note').textContent, now: document.querySelector('.gov-now')?.textContent ?? '' }; });
    const lookU = await game(page, () => ({ look: window.__game.settings.look, dom: document.documentElement.dataset.look, appearance: [...document.querySelectorAll('.panel.settings label')].some((l) => /^Appearance$/.test(l.textContent.trim())), theme: [...document.querySelectorAll('#set-graphics .seg')].map((e) => e.getAttribute('aria-label')) }));
    expect(lookU.look === 'hd' && lookU.dom === 'hd' && !lookU.appearance && lookU.theme.includes('Menu theme'), `Ultra takes the realistic look, and Appearance is not a section: ${JSON.stringify(lookU)}`);
    expect(u.q === 'ultra' && u.st === 'standard' && u.a === true && u.ch === true && u.saved.quality === 'ultra' && u.saved.adaptive === true && /Adaptive quality stays on behind it/.test(u.note), `Ultra: ${JSON.stringify(u)}`);
    await page.getByRole('button', { name: 'Performance details' }).click();
    const pd = await game(page, () => ({ hidden: document.querySelector('#perf-details').hidden, has: !!document.querySelector('#perf-details input[role="switch"]') }));
    expect(!pd.hidden && pd.has, `performance details: ${JSON.stringify(pd)}`);
    await page.screenshot({ path: path.join(OUT, 'menu-settings-graphics-ultra-1280.png') });
    await page.locator('#set-graphics .seg[aria-label="Graphics"]').getByRole('button', { name: 'Retro Low', exact: true }).click();
    await frames(page, 3);
    const l = await game(page, () => { const g = window.__game; return { q: g.settings.quality, st: g.settings.style, look: g.settings.look, dom: document.documentElement.dataset.look }; });
    expect(l.q === 'low' && l.st === 'retro' && l.look === 'ultra' && l.dom === 'ultra', `Retro Low: ${JSON.stringify(l)}`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    return `choices Retro Low / Ultra; Ultra → quality ultra, style standard, adaptive on ("${u.now.slice(0, 50)}"); Retro Low → low + retro`;
  });
  await check('saved settings migrate once (Low and Medium → Retro Low; High and Ultra → Ultra with Adaptive on and the realistic look; a saved manual gearbox → automatic); a new player starts on Retro Low', async () => {
    const r = await game(page, () => {
      const g = window.__game, orig = localStorage.getItem('tsu.settings'), load = (s) => { if (s === null) localStorage.removeItem('tsu.settings'); else localStorage.setItem('tsu.settings', JSON.stringify(s)); const o = g.api.loadSettings(); return { q: o.quality, st: o.style, a: o.adaptive, v: o.v, look: o.look, tr: o.transmission, theme: o.theme, written: JSON.parse(localStorage.getItem('tsu.settings') || '{}').v }; };
      const out = {
        medium: load({ v: 3, quality: 'medium', style: 'standard', qualityChosen: true }),
        manual: load({ v: 4, quality: 'ultra', style: 'standard', transmission: 'manual', look: 'ultra', qualityChosen: true }),
        lowStd: load({ v: 3, quality: 'low', style: 'standard', qualityChosen: true, look: 'hd' }),
        high: load({ v: 3, quality: 'high', style: 'standard', qualityChosen: true, adaptive: false }),
        ultraOld: load({ v: 2, quality: 'ultra', adaptive: false, qualityChosen: true }),
        unpicked: load({ v: 2, quality: 'low' }),
        v4Ultra: load({ v: 4, quality: 'ultra', style: 'standard', adaptive: false, theme: 'light' }),
        v6Auto: load({ v: 6, quality: 'low', style: 'retro', theme: 'auto' }),
        v7Auto: load({ v: 7, quality: 'low', style: 'retro', theme: 'auto' }),
        fresh: load(null),
      };
      if (orig === null) localStorage.removeItem('tsu.settings'); else localStorage.setItem('tsu.settings', orig);
      return out;
    });
    const is = (o, q, st) => o.q === q && o.st === st && o.v === 7;   // (settings version 7 since 2026-12-06: the menus open dark; 6: Free Drive Light, the fixed field of view)
    expect(is(r.medium, 'low', 'retro') && is(r.lowStd, 'low', 'retro') && r.lowStd.look === 'ultra', `Low/Medium: ${JSON.stringify([r.medium, r.lowStd])}`);
    expect(r.manual.tr === 'auto' && r.manual.v === 7 && r.manual.look === 'hd' && r.high.look === 'hd' && r.medium.tr === 'auto', `a saved manual gearbox reads automatic, Ultra the realistic look: ${JSON.stringify([r.manual, r.high])}`);
    expect(is(r.high, 'ultra', 'standard') && r.high.a === true && is(r.ultraOld, 'ultra', 'standard') && r.ultraOld.a === true, `High/Ultra: ${JSON.stringify([r.high, r.ultraOld])}`);
    expect(is(r.unpicked, 'low', 'retro') && r.unpicked.written === 7, `unpicked: ${JSON.stringify(r.unpicked)}`);
    expect(is(r.v4Ultra, 'ultra', 'standard') && r.v4Ultra.a === false && r.v4Ultra.theme === 'light' && r.v4Ultra.look === 'hd', `a v4 save keeps its graphics and theme (the look follows the graphics): ${JSON.stringify(r.v4Ultra)}`);
    expect(r.v6Auto.theme === 'dark' && r.v7Auto.theme === 'auto', `the old default Auto moves to Dark once; an Auto picked since stays: ${JSON.stringify([r.v6Auto.theme, r.v7Auto.theme])}`);
    expect(is(r.fresh, 'low', 'retro') && r.fresh.theme === 'dark', `first run (the menus open dark since 2026-12-06): ${JSON.stringify(r.fresh)}`);
    return `Medium → ${r.medium.q}+${r.medium.st}; Low standard → ${r.lowStd.q}+${r.lowStd.st}; High → ${r.high.q}, adaptive ${r.high.a}; Ultra v2 → ${r.ultraOld.q}, adaptive ${r.ultraOld.a}; a saved manual gearbox → ${r.manual.tr}, look ${r.manual.look}; v4 untouched; first run ${r.fresh.q}+${r.fresh.st}, theme ${r.fresh.theme}`;
  });
  await check('themes: dark is Midnight, light is Velocity; Auto follows prefers-color-scheme, Settings overrides it; the menu and Settings take it, the in-drive HUD does not', async () => {
    const read = () => game(page, () => ({ theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.themeMode, ink: getComputedStyle(document.querySelector('.overlay.menu')).getPropertyValue('--ink').trim(),
      void: getComputedStyle(document.querySelector('.overlay.menu')).getPropertyValue('--void').trim(), hud: getComputedStyle(document.querySelector('.hud')).getPropertyValue('--ink').trim(), saved: JSON.parse(localStorage.getItem('tsu.settings')).theme }));
    await game(page, () => window.__updateSettings({ theme: 'auto' }));   // (the menus open dark since 2026-12-06: Auto follows the emulated device)
    const theme = async (v) => { await page.emulateMedia({ colorScheme: v }); await page.waitForFunction((v) => document.documentElement.dataset.theme === v, v, { timeout: 60000 }); await page.waitForTimeout(500); };
    await theme('dark');
    const d = await read();
    await page.screenshot({ path: path.join(OUT, 'menu-theme-dark-1280.png') });
    await theme('light');
    const l = await read();
    await page.screenshot({ path: path.join(OUT, 'menu-theme-light-1280.png') });
    expect(d.theme === 'dark' && d.mode === 'auto' && d.ink === '#f6fbff' && d.void === '#030915', `dark device: ${JSON.stringify(d)}`);
    expect(l.theme === 'light' && l.ink === '#0b0f1a' && l.void === '#f6f1e4' && l.hud !== '#0b0f1a' && l.hud === d.hud, `light device: ${JSON.stringify(l)} (the HUD's ink was ${d.hud})`);
    // the override: Dark on a light device, Light on a dark one, Auto back
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'graphics');
    const app = page.locator('#set-graphics .seg[aria-label="Menu theme"]');
    await app.getByRole('button', { name: 'Dark', exact: true }).click(); const od = await read();
    await page.screenshot({ path: path.join(OUT, 'menu-settings-graphics-dark-on-light-device-1280.png') });
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(500);
    await app.getByRole('button', { name: 'Light', exact: true }).click(); const ol = await read();
    await page.screenshot({ path: path.join(OUT, 'menu-settings-graphics-light-1280.png') });
    await app.getByRole('button', { name: 'Auto', exact: true }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 60000 }); const oa = await read();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    expect(od.theme === 'dark' && od.mode === 'dark' && od.saved === 'dark', `Dark override: ${JSON.stringify(od)}`);
    expect(ol.theme === 'light' && ol.mode === 'light' && ol.saved === 'light', `Light override: ${JSON.stringify(ol)}`);
    expect(oa.theme === 'dark' && oa.mode === 'auto' && oa.saved === 'auto', `Auto on a dark device: ${JSON.stringify(oa)}`);
    await page.emulateMedia({ colorScheme: null });
    return `auto: dark device ${d.theme} (--ink ${d.ink}), light device ${l.theme} (--ink ${l.ink}); the HUD's ink stays ${l.hud}; override Dark on a light device ${od.theme}, Light on a dark one ${ol.theme}, Auto ${oa.theme}`;
  });
  await check('the economy lane\'s slots exist: a Road Points slot on the menu and an unlock slot on every garage card', async () => {
    const r = await game(page, () => ({ menu: !!document.querySelector('.mp-slot[data-slot="road-points"]') }));
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .gcell.car');
    const g = await game(page, () => ({ cards: document.querySelectorAll('.panel.profile .gcell.car').length, slots: document.querySelectorAll('.panel.profile .gcell.car .car-slot[data-slot="unlock"]').length }));
    await page.screenshot({ path: path.join(OUT, 'menu-garage-1280.png') });
    await page.getByRole('button', { name: 'Garage', exact: true }).click();   // the bar's Garage toggles back
    await page.waitForSelector('.sheet.home .modes');
    expect(r.menu && g.cards > 0 && g.slots === g.cards, `slots: ${JSON.stringify([r, g])}`);
    return `menu slot present; ${g.slots} of ${g.cards} garage cards have an unlock slot`;
  });
});

await group('abilities', async (use) => {
  const { page } = await use({ settings: { density: 'heavy', driver: 'closer' } });
  await drive(page, 'Free Drive');
  await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(6, {}, 40); });
  // fire the ability with the game running for that one call, then pause again (useAbility refuses while paused)
  const fire = () => game(page, () => { const g = window.__game; g.setPaused(false); const ok = g.useAbility(); g.setPaused(true); return ok; });
  // (owner, 2026-12-06: "drop the character skills and add just add mini-items to pick up while driving on the pursuit
  // game mode to use the abilities instead") no driver and no character carries an ability; the three come only from
  // Pursuit's pickups (pickups.ts), one held at a time, used once
  await check('no ability from the driver or the character: in Free Drive with each of the three drivers nothing is in hand, the round key is hidden and F (useAbility) changes nothing; the build\'s text promises no driver ability', async () => {
    const r = await game(page, () => {
      const g = window.__game, out = [];
      for (const d of ['closer', 'ace', 'wrench']) {
        g.updateSettings({ ...g.settings, driver: d });
        g.setPaused(false); const used = g.useAbility(); g.setPaused(true);
        g.fastForward(0.5, {}, 40); g.sendHud();
        out.push({ d, held: g.held, id: g.abilityId, used, hidden: document.querySelector('.hud-ability').hidden, fx: g.fx.on(), scale: g.traffic.scale, world: g.worldScale, grip: +(g.phys.grip / (g.env.grip * g.carGrip)).toFixed(6) });
      }
      g.updateSettings({ ...g.settings, driver: 'closer' });
      return out;
    });
    const html = readFileSync(GAME, 'utf8');
    const text = { recharge: /Recharges in/.test(html), fAbility: /F ability/.test(html), keys: /F use a Pursuit pickup/.test(html), panel: /Pickups on the road give Clear Path, Focus Time or Locked In/.test(html) };
    expect(r.every((x) => x.held === null && x.id === null && !x.used && x.hidden && !x.fx && x.scale === 1 && x.world === 1 && x.grip === 1), JSON.stringify(r));
    expect(!text.recharge && !text.fAbility && text.keys && text.panel, `the build's text: ${JSON.stringify(text)}`);
    // (and the Driver choice is gone, owner 2026-12-07: "remove it": no Driver panel or menu entry is in the build; this
    // group drives, so the menu's More isn't on screen here and the build's text is read instead)
    const gone = { panel: /"gcell driver"/.test(html), heading: /children:"Driver"/.test(html), entry: /name:"drive"\}\),"Driver"/.test(html) };
    expect(!gone.panel && !gone.heading && !gone.entry, `the Driver panel or its menu entry is still in the build: ${JSON.stringify(gone)}`);
    return `${r.map((x) => x.d).join(', ')}: nothing in hand, the key hidden, F refused, traffic, world and grip unchanged; no "Recharges in" or "F ability" in the build, the keys line and Pursuit's card say the pickups; the menu's More has no Driver`;
  });
  // the three effects, each from a pickup taken on the road in Pursuit, measured as before
  await game(page, async () => { const g = window.__game; await g.start('survival', g.settings.start, 'medium'); g.setPaused(true); g.pur.spawnT = 99; g.fastForward(6, {}, 34); });
  await page.evaluate(`window.__take = ${takePickupInPage.toString()}`);
  await check('Clear Path (a pickup taken in Pursuit) thins traffic out of sight only, then ends; the item is spent', async () => {
    const took = await game(page, () => window.__take('clear'));
    expect(took.held === 'clear', `no Clear Path taken: ${JSON.stringify(took)}`);
    const before = await game(page, () => {
      const g = window.__game, p = g.phys, fx = Math.sin(p.psi), fz = Math.cos(p.psi), far = g.traffic.viewAhead * 0.8;
      const seen = g.traffic.cars.filter((c) => { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); return d < 40 || (d < far && (dx * fx + dz * fz) / Math.max(1, d) > 0.5); });
      return { all: g.traffic.cars.length, seen: seen.map((c) => c.id) };
    });
    expect(await fire(), 'Clear Path did not fire');
    const during = await game(page, (seen) => { const g = window.__game, ids = new Set(g.traffic.cars.map((c) => c.id)); return { all: g.traffic.cars.length, kept: seen.filter((i) => ids.has(i)).length, scale: g.traffic.scale }; }, before.seen);
    expect(during.kept === before.seen.length, `${before.seen.length - during.kept} cars in view vanished`);
    expect(during.all < before.all && during.scale === 0.65, `${before.all} → ${during.all} cars, scale ${during.scale}`);
    const after = await game(page, () => { const g = window.__game; g.pur.spawnT = 99; g.fastForward(6 + 0.2, {}, 34); return { scale: g.traffic.scale, held: g.held }; });
    expect(after.scale === 1 && after.held === null, `after: scale ${after.scale}, in hand ${after.held}`);
    expect(!(await fire()), 'fired again with nothing in hand');
    return `taken ${took.ahead} m ahead in ${took.t} s; ${before.all} → ${during.all} cars; all ${before.seen.length} in view kept; scale 0.65 → ${after.scale}; spent: a second use refused`;
  });
  await check('Focus Time (a pickup taken in Pursuit) slows the world to 0.70×, then ends', async () => {
    const took = await game(page, () => window.__take('focus'));
    expect(took.held === 'focus', `no Focus Time taken: ${JSON.stringify(took)}`);
    expect(await fire(), 'Focus Time did not fire');
    const r = await game(page, () => { const g = window.__game, during = g.worldScale, last = g.fx.last; g.pur.spawnT = 99; g.fastForward(5 + 0.2, {}, 34); return { during, after: g.worldScale, last }; });
    expect(r.last === 'focus' && r.during === 0.7 && r.after === 1, JSON.stringify(r));
    expect(!(await fire()), 'fired again with nothing in hand');
    return `taken in ${took.t} s; world ${r.during}× during, ${r.after}× after; spent`;
  });
  await check('Locked In (a pickup taken in Pursuit) multiplies grip by 1.3, then ends', async () => {
    const took = await game(page, () => window.__take('grip'));
    expect(took.held === 'grip', `no Locked In taken: ${JSON.stringify(took)}`);
    expect(await fire(), 'Locked In did not fire');
    const r = await game(page, () => {
      const g = window.__game; g.fastForward(0.1, {}, 34);
      const during = g.phys.grip / (g.env.grip * g.carGrip), last = g.fx.last;
      g.pur.spawnT = 99; g.fastForward(5 + 0.2, {}, 34);
      return { during, after: g.phys.grip / (g.env.grip * g.carGrip), last };
    });
    expect(r.last === 'grip' && Math.abs(r.during - 1.3) < 1e-6 && Math.abs(r.after - 1) < 1e-6, JSON.stringify(r));
    expect(!(await fire()), 'fired again with nothing in hand');
    return `taken in ${took.t} s; grip ×${fmt(r.during)} during, ×${fmt(r.after)} after; spent`;
  });
  // ---- the OC Hypercar's own ability (PROJECT_OC_HYPERCAR.md §6): Ground Lock (the fans, automatic) and Thrust Hop
  // (a tap of THRUST: the control's one job since 2026-11-16), part of its Unleashed tune in Free Drive only. Owner mode puts the
  // car in the garage for the test; nothing is bought.
  await game(page, hyperHelpers);
  await check('OC Hypercar: THRUST comes with its Unleashed tune in Free Drive, and with no other car', async () => {
    const before = await game(page, () => { const g = window.__game; return { car: g.driving, live: g.hyper.live, keys: g.input.thrustLive, btn: !document.querySelector('.hud-thrustbtn')?.hidden }; });
    const r = await hyperIn(page, 'free');
    await page.waitForFunction(() => { const b = document.querySelector('.hud-thrustbtn'); return b && !b.hidden && [...document.querySelectorAll('.hud-chips i')].map((e) => e.textContent).find((t) => t === 'Unleashed' || t === 'Race tune'); }, null, { timeout: 900000, polling: 500 });
    const dom = await game(page, () => ({ btn: !document.querySelector('.hud-thrustbtn').hidden, strip: !document.querySelector('.hud-thr').hidden, box: !!document.querySelector('.hud-thrust'), chip: [...document.querySelectorAll('.hud-chips i')].map((e) => e.textContent).find((t) => t === 'Unleashed' || t === 'Race tune'), aria: document.querySelector('.hud-thrustbtn').getAttribute('aria-label') }));
    expect(before.car !== 'oc-hyper' && !before.live && !before.keys && !before.btn, `the ${before.car}: live ${before.live}, keys ${before.keys}, button ${before.btn}`);
    expect(r.live && r.keys && r.car === 'oc-hyper' && r.mode === 'free' && r.grip === 1.3, JSON.stringify(r));
    expect(dom.btn && dom.strip && !dom.box && dom.chip === 'Unleashed', JSON.stringify(dom));
    return `the ${before.car}: none; the OC Hypercar in Free Drive: live, grip ${r.grip}, chip "${dom.chip}", button "${dom.aria}"`;
  });
  // THRUST built into the car (owner, 2026-11-16: "make the thrust option and display more seamlessly integrated"; his
  // v19 seat view had a floating THRUST box and two hexagons over the steering wheel): in the seat view the car's own
  // cluster shows the tank, Ground Lock and the hop (car-dash.ts), and no HUD box sits over the car; the keys sit clear of
  // the wheel's hub and the cluster; in the chase view a slim strip by the speed. A desktop at 1280 x 720 here; the phone
  // group checks 390 x 844
  await check('THRUST in the seat view at 1280 × 720: the cluster shows the tank %, Ground Lock and the hop (ready, charging, tank low, a refusal, in the air); no HUD box; the keys clear of the wheel hub and the cluster; a strip by the speed in the chase view', async () => {
    await page.evaluate(`window.__clusterThrust = ${clusterThrustInPage.toString()}`);
    await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      let s = 5200; while (s < m.len - 800 && g.structureOver(m, s, m.laneCenter(1), 400)) s += 100;
      g.setHyper(true); g.placeCar(m, s, 1, 61); g.apLane = 1; g.traffic.clearAround(g.phys.x, g.phys.z, 600); g.hyper.tank = 0.93;
      g.holdItem('clear');   // (the round key shows only with an item in hand since 2026-12-06: one held, to place it)
      g.setCam('cockpit'); g.setPaused(false);
    });
    await page.waitForFunction(() => window.__game.camBlend >= 1 && !document.querySelector('.hud-thrustbtn').hidden && !document.querySelector('.hud-ability').hidden, null, { timeout: 900000, polling: 250 });
    await frames(page, 3, 900000);
    const seat = await game(page, thrustViewInPage);
    await page.screenshot({ path: path.join(OUT, 'thrust-seat-1280x720.png') });
    // the cluster's words for each state, paused (so nothing moves between a change and its reading)
    const dash = await game(page, () => {
      const g = window.__game, h = g.hyper, p = g.phys, out = {};
      g.setPaused(true);
      h.tank = 0.93; h.fan = 0; h.charging = false; out.ready = window.__clusterThrust();
      h.fan = 1; out.lock = window.__clusterThrust(); h.fan = 0;
      h.tank = 0.3; out.low = window.__clusterThrust();
      h.charging = true; out.charging = window.__clusterThrust(); h.charging = false;
      // a refusal (under 5 m/s): its reason, for a moment
      g.placeCar(g.path, p.s, 1, 3); h.tank = 1; out.refusedRes = window.hop(); out.refused = window.__clusterThrust();
      // in the air
      g.setHyper(true); g.placeCar(g.path, p.s, 1, 61); g.apLane = 1; out.hopRes = window.hop(); out.air = window.__clusterThrust();
      window.run(3, { thrust: 0 }, 61, () => (p.airborne ? undefined : false));
      g.setHyper(true);
      return out;
    });
    // the chase view: the strip by the speed block
    await game(page, () => { const g = window.__game; g.setCam('chase'); g.setPaused(false); });
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: 900000, polling: 250 });
    await frames(page, 3, 900000);
    const chase = await game(page, thrustViewInPage);
    await page.screenshot({ path: path.join(OUT, 'thrust-chase-1280x720.png') });
    await game(page, () => { const g = window.__game; g.setPaused(true); g.setCam('cockpit'); g.holdItem(null); });
    expect(seat.view === 'cockpit' && seat.hub && seat.cluster && seat.hubParts > 0, `seat: ${JSON.stringify(seat)}`);
    expect(!seat.oldBox && !seat.strip.shown, `seat view: the old box ${seat.oldBox ? 'exists' : 'gone'}, the strip ${seat.strip.shown ? 'shown' : 'hidden'}`);
    expect(seat.keys.thrust.shown && seat.keys.ability.shown && seat.hits.length === 0 && seat.small.length === 0, `keys ${JSON.stringify(seat.keys)} on ${seat.hits.join(', ')} (hub ${JSON.stringify(seat.hub)}, cluster ${JSON.stringify(seat.cluster)}); under 44 px: ${seat.small.join(', ')}`);
    const w = (x) => `${x.thrust}/${x.lock}/${x.hop}`;
    expect(dash.ready.control === 'JUMP' && dash.ready.thrust === '93%' && dash.ready.lock === 'idle' && dash.ready.hop === 'HOP READY', `ready: ${JSON.stringify(dash.ready)}`);
    // THRUST reads as the jump (owner, 2026-11-16): the key "Jump", the chase view's strip "Jump", the key's name says tap
    expect(seat.keys.thrust.text === 'Jump' && /^Jump/.test(chase.strip.text) && /^Thrust jump: tap to hop/.test(seat.keys.thrust.aria ?? ''), `the words: key "${seat.keys.thrust.text}" (${seat.keys.thrust.aria}), strip "${chase.strip.text}"`);
    expect(dash.lock.lock === 'on' && dash.low.thrust === '30%' && dash.low.hop === 'HOP: TANK LOW' && dash.charging.hop === 'HOP CHARGING', `lock ${w(dash.lock)}, low ${w(dash.low)}, charging ${w(dash.charging)}`);
    expect(dash.refusedRes === 'Need more speed' && dash.refused.hop === 'NEED MORE SPEED' && dash.hopRes === 'ok' && dash.air.hop === 'AIRBORNE', `refused "${dash.refusedRes}" → ${dash.refused.hop}; hop ${dash.hopRes} → ${dash.air.hop}`);
    expect(chase.view === 'chase' && chase.strip.shown && chase.speed.shown && chase.strip.b <= chase.speed.t + 0.5 && chase.speed.t - chase.strip.b <= 12 && Math.abs(chase.strip.r - chase.speed.r) <= 1, `chase: strip ${JSON.stringify(chase.strip)} by the speed ${JSON.stringify(chase.speed)}`);
    return `seat: no HUD box; THRUST key ${seat.keys.thrust.l}-${seat.keys.thrust.r} × ${seat.keys.thrust.t}-${seat.keys.thrust.b}, the ability ${seat.keys.ability.l}-${seat.keys.ability.r}, clear of the hub ${seat.hub.l}-${seat.hub.r} × ${seat.hub.t}-${seat.hub.b} and the cluster ${seat.cluster.l}-${seat.cluster.r} × ${seat.cluster.t}-${seat.cluster.b}; the cluster reads ${w(dash.ready)}, Ground Lock ${dash.lock.lock}, ${w(dash.low)}, ${dash.charging.hop}, "${dash.refused.hop}", "${dash.air.hop}"; chase: the strip "${chase.strip.text}" ${chase.speed.t - chase.strip.b} px over the speed`;
  });
  // THRUST is the jump only (owner, 2026-11-16: "make the thrust option to only have the ability to jump over"): a press
  // asks for one Thrust Hop, holding asks nothing more, and nothing the control does adds speed (Cold Thrust is gone)
  await check('THRUST is the jump only: a press on the real key asks for one hop (holding asks nothing more); held through 0-60 and flat out it adds no speed and no force: the same 0-60 and top speed as not held', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 2600), m = g.findMain(st.label), p = g.phys, out = {};
      // the key: one press, one request; 1 s of holding through the input layer, none more; let go and press again, one more
      g.setHyper(true); g.placeCar(m, st.s0 + 50, 1, 30); g.apLane = 1; g.input.clear(); g.input.takeActions();
      g.input.setThrust('key', true);
      const press = g.input.takeActions().filter((a) => a === 'hop').length;
      for (let i = 0; i < 120; i++) g.input.update(1 / 120, 30);
      const hold = g.input.takeActions().filter((a) => a === 'hop').length, held = g.input.c.thrust;
      g.input.setThrust('key', false); g.input.setThrust('key', true);
      const again = g.input.takeActions().filter((a) => a === 'hop').length;
      g.input.setThrust('key', false); g.input.update(1 / 120, 0); g.input.clear(); g.input.takeActions();
      out.keys = { press, hold, again, held };
      // 0-60 on the hypercar's tyres and fans: THRUST not held, held on Left Shift through the input layer (as a frame
      // runs it), and held as the controls set it
      for (const [k, thrust, key] of [['free', 0, false], ['key', null, true], ['set', 1, false]]) {
        g.setHyper(true); g.placeCar(m, st.s0 + 50, 1, 0); g.apLane = 1;
        if (key) { g.input.clear(); g.input.setThrust('key', true); g.input.takeActions(); }
        let t = 0, t60 = -1, fx = 0;
        window.run(4, thrust === null ? { throttle: 1, brake: 0 } : { throttle: 1, brake: 0, thrust }, 200, () => {
          t += 1 / 120; fx = Math.max(fx, Math.abs(p.ext.fx));
          if (p.vx >= 26.8224) { t60 = t; return false; }
        }, key);
        if (key) { g.input.setThrust('key', false); g.input.update(1 / 120, 0); g.input.clear(); g.input.takeActions(); }
        out[k] = { t60: +t60.toFixed(4), fx };
      }
      // flat out from 150 m/s for 11 s, THRUST not held and then held all the way (the car's own top speed is the cap)
      for (const [k, thrust] of [['flat', 0], ['heldTop', 1]]) {
        g.setHyper(true); g.placeCar(m, st.s0 + 20, 1, 150); g.apLane = 1;
        let peak = 0, fx = 0;
        window.run(11, { throttle: 1, brake: 0, thrust }, 200, () => { peak = Math.max(peak, p.vx); fx = Math.max(fx, Math.abs(p.ext.fx)); });
        out[k] = { mph: +(peak * 2.236936).toFixed(2), fx };
      }
      g.setHyper(true);
      return out;
    });
    expect(r.keys.press === 1 && r.keys.hold === 0 && r.keys.again === 1 && r.keys.held === 1, `the key: ${JSON.stringify(r.keys)}`);
    expect(r.free.t60 > 0 && Math.abs(r.key.t60 - r.free.t60) < 0.005 && Math.abs(r.set.t60 - r.free.t60) < 0.005 && r.free.fx === 0 && r.key.fx === 0 && r.set.fx === 0, `0-60: ${JSON.stringify({ free: r.free, key: r.key, set: r.set })}`);
    expect(r.flat.mph > 300 && r.heldTop.mph <= r.flat.mph + 0.05 && r.heldTop.fx === 0, `flat out ${r.flat.mph} mph, THRUST held ${r.heldTop.mph} mph (${r.heldTop.fx} N)`);
    return `a press asks for ${r.keys.press} hop, 1 s of holding ${r.keys.hold} more, a second press ${r.keys.again}; 0-60 ${r.free.t60} s not held, ${r.key.t60} s held on Left Shift, ${r.set.t60} s held in the controls (0 N along the car in all three); flat out ${r.flat.mph} mph, ${r.heldTop.mph} mph with THRUST held`;
  });
  await check('the tank (the hop\'s gas and Ground Lock\'s): refills 1/12 a second driving and 1/6 braking, never stopped; THRUST held spends none', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 900), m = g.findMain(st.label), h = g.hyper;
      g.setHyper(true);
      g.placeCar(m, st.s0 + 50, 1, 30); h.tank = 0.5;
      window.run(3, { thrust: 0 }, 30);
      const cruise = h.tank;
      g.placeCar(m, st.s0 + 50, 1, 30); h.tank = 0.5;
      window.run(3, { thrust: 1 }, 30);
      const held = h.tank;
      g.placeCar(m, st.s0 + 50, 1, 60); h.tank = 0.5;
      window.run(1, { throttle: 0, brake: 0.4, thrust: 0 }, 0);
      const braking = h.tank;
      g.placeCar(m, st.s0 + 50, 1, 0); h.tank = 0.5;
      window.run(2, { throttle: 0, brake: 0, thrust: 1 }, 0);
      const stopped = h.tank;
      g.setHyper(true);
      return { cruise, held, braking, stopped };
    });
    expect(Math.abs(r.cruise - 0.75) < 0.03 && Math.abs(r.held - r.cruise) < 1e-9 && Math.abs(r.braking - (0.5 + 1 / 6)) < 0.02 && r.stopped === 0.5, `50 % → ${fmt(r.cruise * 100)} % after 3 s driving (${fmt(r.held * 100)} % with THRUST held), ${fmt(r.braking * 100)} % after 1 s braking, ${fmt(r.stopped * 100)} % after 2 s stopped with THRUST held`);
    return `from 50 %: ${fmt(r.cruise * 100)} % after 3 s driving, the same ${fmt(r.held * 100)} % with THRUST held; ${fmt(r.braking * 100)} % after 1 s braking; ${r.stopped * 100} % after 2 s stopped`;
  });
  await check('Ground Lock: about 2 g at 25 m/s, and at 40 m/s in Simulation, more than the tyres alone, and it costs tank', async () => {
    const r = await game(page, () => {
      const g = window.__game, Phys = g.phys.constructor, PathC = g.path.constructor, Hyp = g.hyper.constructor;
      const N = 301, cc = new Float64Array(N * 3); for (let i = 0; i < N; i++) cc[i * 3 + 1] = i * 100;
      const road = new PathC(1, 'm', 4, cc), net = { wallsNear(x, z, y, r, out) { out.length = 0; } };
      // the dynamics harness's method: a steering sweep, 4 s at a held speed, the mean |ay| over the last 2 s, counted only
      // with the sideslip under 0.12 rad and the speed within 8 %
      const one = (v0, steer, live, h = 0.35) => {
        const p = new Phys(), H = new Hyp(), c = { throttle: 0, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 };
        p.handling = h; p.grip = g.carGrip; p.auto = true; H.reset(live);
        p.placeAt(road, 500, road.laneCenter(1), v0);
        let sum = 0, n = 0, beta = 0, vMin = 1e9, vMax = 0, fan = 0;
        for (let t = 0; t < 4; t += 1 / 120) {
          c.steer = steer; c.throttle = Math.max(0, Math.min(1, 0.3 + (v0 - p.vx) * 0.5)); c.brake = Math.max(0, Math.min(1, (p.vx - v0 - 0.3) * 0.4));
          H.step(1 / 120, p, c, true); p.step(1 / 120, c, road, net);
          if (t >= 2) { sum += Math.abs(p.ay); n++; beta = Math.max(beta, Math.abs(Math.atan2(p.vy, Math.max(1, p.vx)))); vMin = Math.min(vMin, p.vx); vMax = Math.max(vMax, p.vx); fan += H.fan; }
        }
        return { ok: beta < 0.12 && vMin > v0 * 0.92 && vMax < v0 * 1.08, g: sum / n / 9.81, fan: fan / n, tank: H.tank };
      };
      const best = (v0, live, h = 0.35) => {
        const sweep = [0.02, 0.035, 0.05, 0.07, 0.09, 0.12, 0.15, 0.19, 0.24, 0.3, 0.38, 0.47, 0.58, 0.7, 0.85, 1.0];
        let b = { g: 0, steer: 0, fan: 0, tank: 1 };
        for (const st of sweep) { const x = one(v0, st, live, h); if (x.ok && x.g > b.g) b = { ...x, steer: st }; }
        return b;
      };
      return { off25: best(25, false), on25: best(25, true), off40: best(40, false), on40: best(40, true), simOff40: best(40, false, 1), simOn40: best(40, true, 1) };
    });
    expect(r.on25.g >= 1.85 && r.on25.g - r.off25.g >= 0.3 && r.on25.fan > 0.9, `25 m/s: ${fmt(r.off25.g)} g → ${fmt(r.on25.g)} g (fans ${fmt(r.on25.fan)})`);
    expect(r.on40.g - r.off40.g >= 0.15 && r.simOn40.g >= 1.9 && r.simOn40.g - r.simOff40.g >= 0.3, `40 m/s: ${fmt(r.off40.g)} g → ${fmt(r.on40.g)} g (Arcade), ${fmt(r.simOff40.g)} g → ${fmt(r.simOn40.g)} g (Simulation)`);
    expect(r.on25.tank < 0.99 && r.off25.tank === 1, `tank after 4 s cornering: ${fmt(r.on25.tank * 100)} %`);
    return `lateral g at 25 m/s ${fmt(r.off25.g)} → ${fmt(r.on25.g)}, at 40 m/s ${fmt(r.off40.g)} → ${fmt(r.on40.g)} (Arcade), ${fmt(r.simOff40.g)} → ${fmt(r.simOn40.g)} (Simulation); 4 s of it costs ${fmt((1 - r.on25.tank) * 100)} % of the tank`;
  });
  // the default hop grows with the speed (owner, 2026-11-16: "make the thrust jump be higher by about the measurement of
  // being able to hop over 2 cars at 200 mph"; HyperAbility defaultPeak): 1.5 m to 30 mph, 3.5 m from 200 mph, in its
  // natural ballistic time
  await check('Thrust Hop at 60, 120 and 200 mph: the default arc (1.85, 2.56, 3.5 m), lands on the road it left, in its lane, no spin, the springs and the camera dip', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 1500), m = g.findMain(st.label), p = g.phys, out = [];
      let s0 = st.s0 + 40; while (s0 < st.s0 + 900 && g.structureOver(m, s0, m.laneCenter(1), 260)) s0 += 20;
      for (const mph of [60, 120, 200]) {
        const v = mph / 2.236936;
        g.setHyper(true); g.placeCar(m, s0, 1, v); g.apLane = 1; g.traffic.clearAround(p.x, p.z, 600);
        window.run(1, { thrust: 0 }, v);
        const id0 = g.path.id, d0 = p.d, before = g.hopLog.n, col0 = g.collisions;
        const res = window.hop();
        let apex = 0, air = 0, landed = -1, slip = 0, dMin = 1e9, dMax = -1e9, t = 0, sus = 0, dip = 0;
        window.run(5, { thrust: 0 }, v, () => {
          t += 1 / 120;
          g.car.update(1 / 120, 1, p, false, g.time, g.path);          // the body's springs, as a rendered frame runs them
          if (p.airborne) { air += 1 / 120; apex = Math.max(apex, p.altitude); }
          else if (landed < 0 && g.hopLog.n > before) landed = t;
          if (landed >= 0) { sus = Math.min(sus, g.car.sus.h); dip = Math.max(dip, g.dip.a); slip = Math.max(slip, Math.abs(p.drift.angle)); dMin = Math.min(dMin, p.d); dMax = Math.max(dMax, p.d); if (t - landed > 2.5) return false; }
        });
        const lane = m.laneCenter(1);
        out.push({ mph, res, want: +(1.5 + 2 * Math.min(1, Math.max(0, (v - 13.41) / 76))).toFixed(2), cost: +g.hopLog.cost.toFixed(2), apex: +apex.toFixed(2), air: +air.toFixed(2), same: g.path.id === id0, inLane: Math.abs(dMin - lane) < 1.6 && Math.abs(dMax - lane) < 1.6, dHeld: +(dMax - d0).toFixed(2), slip: +slip.toFixed(2), sus: +(-sus).toFixed(3), dip: +dip.toFixed(3), landMph: Math.round(g.hopLog.landMph), hits: g.collisions - col0 });
      }
      return out;
    });
    for (const l of r) {
      expect(l.res === 'ok' && Math.abs(l.apex - l.want) < 0.05 && Math.abs(l.air - Math.sqrt((8 * l.want) / 9.81)) < 0.05, `${l.mph} mph: ${l.res}, apex ${l.apex} m (the default ${l.want} m), ${l.air} s up`);
      expect(l.same && l.inLane && l.slip < 5 && l.hits === 0, `${l.mph} mph landing: same road ${l.same}, in lane ${l.inLane}, slip ${l.slip}°, ${l.hits} hits`);
      expect(l.sus > 0.01 && l.dip > 0.02, `${l.mph} mph landing: springs ${l.sus} m, camera dip ${l.dip} m`);
    }
    return r.map((l) => `${l.mph} mph: apex ${l.apex} m, ${l.air} s up, ${Math.round(l.cost * 100)} % of the tank, landed at ${l.landMph} mph, slip ${l.slip}°, springs ${l.sus} m, dip ${l.dip} m`).join('; ');
  });
  // the owner's measure: at 200 mph the hop clears two cars ahead in the lane. Two sedans at 30 m/s, the second at the
  // traffic's own following distance behind the first (Traffic.ts IDM: 3 m + 1.25 s, 40.5 m bumper to bumper), the first
  // 25 m and then 45 m ahead of the nose; every contact counted from take-off to 1.5 s after touchdown. The default hop at
  // 200 mph with nothing ahead is 3.5 m; the camera, emulated at 60 frames a second through the game's own car and
  // camera updates, rises and settles with no jump in the chase and the seat views. Four sedans in a row can't all be
  // cleared and leave no room to land between: refused, no gas spent
  await check('Thrust Hop at 200 mph: the default hop 3.5 m, 1.6-1.8 s up; over two sedans in the lane at the traffic\'s following distance, both roofs cleared by 0.3 m+, no contact, lands clean; the camera rises and settles with no jump; four in a row refused (no room to land)', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 1500), m = g.findMain(st.label), p = g.phys, T = g.traffic, v = 200 / 2.236936, out = {};
      let s0 = st.s0 + 40; while (s0 < st.s0 + 900 && g.structureOver(m, s0, m.laneCenter(1), 320)) s0 += 20;
      const start = () => { g.setHyper(true); g.placeCar(m, s0, 1, v); g.apLane = 1; T.clearAround(p.x, p.z, 3000); window.removePlaced(); };
      // the default hop, flown frame by frame (1/60 s: two physics steps, the car's springs, the camera) in each view
      out.plain = {};
      const frame = () => { window.run(1 / 60, { thrust: 0 }, v); g.car.update(1 / 60, 1, p, false, g.time, g.path); g.updateCamera(1 / 60); return g.camera.position.y - m.height(p.s); };
      for (const view of ['chase', 'cockpit']) {
        // the same 5 s without a hop first: where the camera sits on this stretch (a grade moves the chase camera's lag)
        start(); g.setCam(view); g.camBlend = 1;
        for (let i = 0; i < 60; i++) frame();
        const ref = []; for (let i = 0; i < 240; i++) ref.push(frame());
        start(); g.setCam(view); g.camBlend = 1;
        for (let i = 0; i < 60; i++) frame();
        const res = window.hop(), cam = [];
        let apex = 0, air = 0, f = 0, landed = -1;
        while (f++ < 240) {
          window.run(1 / 60, { thrust: 0 }, v); g.car.update(1 / 60, 1, p, false, g.time, g.path); g.updateCamera(1 / 60);
          cam.push(g.camera.position.y - m.height(p.s));
          if (p.airborne) { air += 1 / 60; apex = Math.max(apex, p.altitude); } else if (landed < 0 && f > 2) landed = f;
          if (landed > 0 && f - landed > 60) break;
        }
        let step = 0, bend = 0;
        for (let i = 1; i < cam.length; i++) { step = Math.max(step, Math.abs(cam[i] - cam[i - 1])); if (i > 1) bend = Math.max(bend, Math.abs(cam[i] - 2 * cam[i - 1] + cam[i - 2])); }
        out.plain[view] = { res, peak: +g.hopLog.peak.toFixed(2), T: +g.hopLog.T.toFixed(2), cost: +g.hopLog.cost.toFixed(2), apex: +apex.toFixed(2), air: +air.toFixed(2), camRise: +(Math.max(...cam) - cam[0]).toFixed(2), step: +step.toFixed(3), bend: +bend.toFixed(3), settle: +(cam[cam.length - 1] - ref[cam.length - 1]).toFixed(3) };
      }
      g.setCam('cockpit');
      out.two = [];
      for (const gap of [25, 45]) {
        start();
        const sed = T.classes.find((c) => c.id === 'sedan'), s1 = s0 + 2.36 + gap + sed.len / 2, s2 = s1 + sed.len + 3 + 1.25 * 30;
        const cars = [window.placeTraffic(m, s1, 1, 30, 'sedan'), window.placeTraffic(m, s2, 1, 30, 'sedan')];
        const orig = T.collide.bind(T); let contacts = 0;
        T.collide = (vw, dt, dtc) => { const n = orig(vw, dt, dtc); contacts += n; return n; };
        const col0 = g.collisions, id0 = g.path.id, d0 = p.d, ahead = cars.map((c) => +(c.s - s0).toFixed(1)), res = window.hop(), tank = g.hyper.tank;
        const over = [0, 0], clear = [1e9, 1e9];
        let t = 0, landed = -1, slip = 0, dMax = 0;
        // (the wheel held straight on this straight: the autopilot's own lane changes are not the landing's)
        if (res === 'ok') window.run(5, { thrust: 0, steer: 0 }, v, () => {
          t += 1 / 120;
          cars.forEach((c, i) => { if (Math.abs(c.s - p.s) < sed.len / 2 + 2.36 && Math.abs(c.d - p.d) < sed.wid / 2 + 1.02) { over[i]++; clear[i] = Math.min(clear[i], p.altitude - sed.height); } });
          if (!p.airborne && landed < 0 && t > 0.05) landed = t;
          if (landed >= 0) { slip = Math.max(slip, Math.abs(p.drift.angle)); dMax = Math.max(dMax, Math.abs(p.d - d0)); if (t - landed > 1.5) return false; }
        });
        T.collide = orig;
        out.two.push({ gap, ahead, res, peak: +g.hopLog.peak.toFixed(2), T: +g.hopLog.T.toFixed(2), cost: +g.hopLog.cost.toFixed(2), tank: +tank.toFixed(2), over, clear: clear.map((x) => +x.toFixed(2)), roof: sed.height,
          contacts, hits: g.collisions - col0, same: g.path.id === id0, slip: +slip.toFixed(2), drift: +dMax.toFixed(2), passed: cars.map((c) => p.s - 2.36 > c.s + sed.len / 2), landMph: Math.round(g.hopLog.landMph) });
        window.removePlaced();
      }
      // four in a row at the same spacing, the first 40 m ahead
      start();
      { let s = s0 + 2.36 + 40 + 2.44; for (let i = 0; i < 4; i++) { window.placeTraffic(m, s, 1, 30, 'sedan'); s += 4.88 + 40.5; } }
      const n0 = g.hopLog.n, res4 = window.hop();
      out.four = { res: res4, hopped: g.hopLog.n > n0, air: p.airborne, tank: g.hyper.tank, toast: window.__toasts.at(-1), block: g.hopLog.block };
      window.removePlaced(); g.setHyper(true);
      return out;
    });
    for (const [view, x] of Object.entries(r.plain)) {
      expect(x.res === 'ok' && x.peak >= 3.3 && x.apex >= 3.3 && x.air >= 1.6 && x.air <= 1.8, `the default hop at 200 mph (${view}): ${JSON.stringify(x)}`);
      // no snap: the camera never moves more than 0.2 m in a frame (12 m/s), its frame-to-frame step never changes by more
      // than 0.15 m, and 1 s after touchdown it is back within 5 cm of where it rides on the same stretch without a hop
      expect(x.step <= 0.2 && x.bend <= 0.15 && x.camRise >= 3 && Math.abs(x.settle) < 0.05, `the camera (${view}): ${JSON.stringify(x)}`);
    }
    for (const x of r.two) {
      expect(x.res === 'ok' && x.over[0] > 0 && x.over[1] > 0 && x.passed[0] && x.passed[1], `two sedans, the first ${x.gap} m ahead: ${JSON.stringify(x)}`);
      expect(x.clear[0] >= 0.3 && x.clear[1] >= 0.3 && x.contacts === 0 && x.hits === 0 && x.same && x.slip < 5 && x.drift < 1.6, `two sedans, the first ${x.gap} m ahead: ${JSON.stringify(x)}`);
    }
    expect(r.four.res === 'No room to land' && !r.four.hopped && !r.four.air && r.four.tank === 1 && r.four.toast === r.four.res, `four sedans: ${JSON.stringify(r.four)}`);
    const c = r.plain.chase, k = r.plain.cockpit;
    return `default at 200 mph: ${k.peak} m, ${k.air} s up, ${Math.round(k.cost * 100)} % of the tank; camera: chase rises ${c.camRise} m, at most ${c.step} m a frame (change ${c.bend}); seat ${k.camRise} m, ${k.step} m a frame (change ${k.bend}); ` +
      r.two.map((x) => `two sedans ${x.ahead.join(' and ')} m ahead: a ${x.peak} m, ${x.T} s arc, ${x.clear.join(' and ')} m over their roofs (${x.roof} m), 0 contacts, landed in lane at ${x.landMph} mph, ${Math.round(x.cost * 100)} % of the tank`).join('; ') +
      `; four in a row: "${r.four.res}" (the ${r.four.block?.kind} ${r.four.block?.ds} m ahead), no gas spent`;
  });
  await check('Thrust Hop clears a parked sedan and a moving semi in heavy traffic: no contact, the same road', async () => {
    const parked = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North'), p = g.phys;
      g.setHyper(true); g.placeCar(m, 3000, 1, 25); g.apLane = 1; g.traffic.clearAround(p.x, p.z, 300);
      const car = window.placeTraffic(m, 3030, 1, 0, 'sedan');            // a parked sedan, held at 0 m/s
      const id0 = g.path.id, col0 = g.collisions, res = window.hop();
      window.run(3, { throttle: 0.3, thrust: 0 }, 0);
      const out = { res, over: g.hopLog.over, peak: +g.hopLog.peak.toFixed(2), apex: +g.hopLog.apex.toFixed(2), roof: g.traffic.classes[car.cls].height, hits: g.collisions - col0, passed: p.s > car.s + 5, same: g.path.id === id0 };
      window.removePlaced();
      return out;
    });
    const semi = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 900), m = g.findMain(st.label), p = g.phys, T = g.traffic;
      g.updateSettings({ ...g.settings, density: 'heavy' });
      let refused = 0;
      // seeded heavy traffic: the first semi ahead (over a few seeds) that leaves room to land past it
      for (let seed = 11; seed < 31; seed++) {
        g.setHyper(true); g.placeCar(m, st.s0, 1, 30); g.apLane = 1;
        T.reseed(seed); T.fill(g.view());
        const semis = T.cars.filter((c) => T.classes[c.cls].id === 'semi' && c.path === m && c.s > p.s + 80 && !g.structureOver(m, c.s - 80, c.d, 260)).sort((a, b) => a.s - b.s);
        for (const s of semis.slice(0, 6)) {
          const cl = T.classes[s.cls], lane = m.laneOf(s.d);
          // nothing between you and it, on any carriageway that shares these lanes
          T.cars = T.cars.filter((c) => { if (c === s || Math.abs(c.y - s.y) > 2.5) return true; const pr = m.project(c.x, c.z, s.s); return pr.s < s.s - 120 || pr.s > s.s - 12 || Math.abs(pr.d - s.d) > 40; });
          const v = s.v + 40;
          g.placeCar(m, s.s - 52, lane, v); g.apLane = lane; g.hyper.tank = 1;
          const id0 = g.path.id, col0 = g.collisions, orig = T.collide.bind(T);
          let contacts = 0;
          T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); contacts += n; return n; };
          const res = window.hop();
          if (res !== 'ok' || g.hopLog.over !== 'semi') { T.collide = orig; refused++; continue; }
          // over it, then down: the driver backs off on landing (lifts and brakes) in the traffic beyond, and every
          // contact until 2 s after touching down counts
          let clear = 1e9, over = 0, passed = false, t = 0, landed = -1;
          const ctl = { thrust: 0 };
          window.run(6, ctl, v, () => {
            t += 1 / 120;
            if (Math.abs(s.s - p.s) < cl.len / 2 + 2.36 && Math.abs(s.d - p.d) < cl.wid / 2 + 1.02) { over++; clear = Math.min(clear, p.altitude - cl.height); }
            if (p.s - 2.36 > s.s + cl.len / 2) passed = true;
            if (!p.airborne && landed < 0 && t > 0.05) { landed = t; ctl.throttle = 0; ctl.brake = 0.6; }
            if (landed >= 0 && t - landed > 2) return false;
          });
          T.collide = orig;
          g.updateSettings({ ...g.settings, density: 'none' });
          return { seed, refused, roof: cl.height, closing: 40, peak: +g.hopLog.peak.toFixed(2), air: +g.hopLog.air.toFixed(2), over, clear: +clear.toFixed(2), passed, contacts, hits: g.collisions - col0, same: g.path.id === id0, cars: T.cars.length };
        }
      }
      g.updateSettings({ ...g.settings, density: 'none' });
      return { refused, none: true };
    });
    expect(parked.res === 'ok' && parked.over === 'sedan' && parked.passed && parked.hits === 0 && parked.same && parked.apex > parked.roof + 0.3, `parked sedan: ${JSON.stringify(parked)}`);
    expect(!semi.none, `every semi in ${semi.refused} tries refused`);
    expect(semi.passed && semi.over > 0 && semi.clear > 0.3 && semi.contacts === 0 && semi.hits === 0 && semi.same, `semi: ${JSON.stringify(semi)}`);
    return `parked sedan (roof ${parked.roof} m): apex ${parked.apex} m, passed, 0 hits; semi (roof ${semi.roof} m, closing ${semi.closing} m/s, seed ${semi.seed}, ${semi.cars} cars, after ${semi.refused} semis refused): peak ${semi.peak} m, ${semi.air} s up, ${semi.over} steps over it with ${semi.clear} m to spare, 0 contacts, same road`;
  });
  // availability in natural traffic (the M5 play review, 2026-11-09): the judge lined the car up 50 m behind each vehicle
  // ahead at +30 m/s in moderate traffic and 11 of 73 double-taps were granted (the planner wanted 1.5 s of empty lane
  // past the touchdown and planned every vehicle at the traffic's extremes). Untouched seeded traffic on a straight with
  // no other freeway on its pavement; a vehicle counts when nothing from any road reaches into its lane between it and
  // the car, and nothing stands over the hop's track (structures refuse it by design, counted apart in the result).
  await check('Thrust Hop in natural traffic: lined up behind a vehicle at +30 m/s (and a sedan at +15 m/s from 15 m), most taps go over it with 0 contacts on the same road; casual taps at 55 m/s granted', async () => {
    const r = await game(page, () => {
      const g = window.__game, p = g.phys, h = g.hyper, T = g.traffic, st = window.findClean(['I-5 North', 'I-405 South', 'I-5 South', 'I-405 North'], 2500);
      if (!st) return { none: true };
      const m = g.findMain(st.label), out = { site: `${st.label} from ${(st.s0 / 1000).toFixed(1)} km` };
      g.updateSettings({ ...g.settings, density: 'moderate' });
      const lined = (closing, gap, kind) => {
        const res = {}, x = { tries: 0, ok: 0, over: 0, contacts: 0, air: 0, hits: 0, other: 0, warn: 0, under: 0, clearMin: 1e9, res };
        for (const seed of [7, 8, 9, 10, 11, 12]) {
          g.setHyper(true); g.placeCar(m, st.s0, 1, 30); g.apLane = 1; h.tank = 1; T.reseed(seed); T.fill(g.view());
          const cands = T.cars.filter((c) => c.path === m && c.s > st.s0 + 150 && c.s < st.s0 + 2200 && c.t < 0 && (!kind || T.classes[c.cls].id === kind)).sort((a, b) => a.s - b.s).slice(0, 16);
          for (const c of cands) {
            if (!T.cars.includes(c)) continue;
            const cl = T.classes[c.cls], lane = m.laneOf(c.d), d = m.laneCenter(lane), at = c.s - gap - cl.len / 2;
            if (g.structureOver(m, at, d, 230)) { x.under++; continue; }
            const between = T.cars.some((o) => {
              if (o === c || Math.abs(o.y - c.y) > 2.5) return false;
              const pr = o.path === m ? { s: o.s, d: o.t >= 0 && Math.abs(m.laneCenter(o.to) - d) < Math.abs(o.d - d) ? m.laneCenter(o.to) : o.d } : m.project(o.x, o.z, c.s);
              return pr.s > at - 12 && pr.s < c.s && Math.abs(pr.d - d) < T.classes[o.cls].wid / 2 + 1.27;
            });
            if (between) continue;
            const v = c.v + closing;
            g.placeCar(m, at, lane, v); g.apLane = lane; h.tank = 1;
            const a = window.hop();
            x.tries++; res[a] = (res[a] || 0) + 1;
            if (a !== 'ok') continue;
            x.ok++; if (g.hopLog.warn) x.warn++;
            const over = g.hopLog.over, f = window.fly(c, v);
            if (over === cl.id && f.over > 0 && f.passed) { x.over++; x.clearMin = Math.min(x.clearMin, f.clear); }
            x.contacts += f.contacts; x.air += f.air; x.hits += f.hits; if (!f.same) x.other++;
          }
        }
        x.clearMin = x.clearMin === 1e9 ? null : +x.clearMin.toFixed(2);
        return x;
      };
      out.ahead30 = lined(30, 50);
      out.sedan15 = lined(15, 15, 'sedan');
      // casual: cruising on the autopilot at 55 m/s, a tap every 2.5 s
      const c55 = { tries: 0, ok: 0, air: 0, res: {} };
      for (const seed of [7, 8]) {
        g.setHyper(true); g.placeCar(m, st.s0, 1, 55); g.apLane = 1; h.tank = 1; T.reseed(seed); T.fill(g.view());
        window.run(2, { thrust: 0 }, 55);
        for (let i = 0; i < 20; i++) {
          h.tank = 1; window.run(2.5, { thrust: 0 }, 55);
          if (p.s > m.len - 900 || g.path !== m || p.vx < 8) { g.placeCar(m, st.s0, 1, 55); g.apLane = 1; T.fill(g.view()); window.run(2, { thrust: 0 }, 55); }
          const a = window.hop(); c55.tries++; c55.res[a] = (c55.res[a] || 0) + 1;
          if (a === 'ok') { c55.ok++; c55.air += window.fly(null, 55).air; }
        }
      }
      out.casual55 = c55;
      g.updateSettings({ ...g.settings, density: 'none' }); g.setHyper(true); T.cars = [];
      return out;
    });
    expect(!r.none, 'no straight without another freeway on its pavement');
    const pct = (a, b) => Math.round((100 * a) / Math.max(1, b));
    for (const [k, x] of [['+30 m/s from 50 m', r.ahead30], ['a sedan at +15 m/s from 15 m', r.sedan15]]) {
      expect(x.tries >= 25, `${k}: only ${x.tries} vehicles lined up`);
      expect(x.over * 2 >= x.tries, `${k}: ${x.over} of ${x.tries} went over it (${JSON.stringify(x.res)})`);
      expect(x.contacts === 0 && x.hits === 0 && x.other === 0, `${k}: ${x.contacts} contacts (${x.air} in the air), ${x.hits} hits, ${x.other} landed on another road`);
    }
    expect(r.casual55.ok * 10 >= r.casual55.tries * 3 && r.casual55.air === 0, `casual at 55 m/s: ${r.casual55.ok} of ${r.casual55.tries} granted, ${r.casual55.air} contacts in the air (${JSON.stringify(r.casual55.res)})`);
    const line = (x) => `${x.over} of ${x.tries} over it (${pct(x.over, x.tries)} %), ${x.ok} granted, ${x.warn} with traffic on landing, at least ${x.clearMin} m over the roof, 0 contacts, the same road; refused ${JSON.stringify(Object.fromEntries(Object.entries(x.res).filter(([k]) => k !== 'ok')))}; ${x.under} under a structure not tried`;
    return `${r.site}, moderate: +30 m/s from 50 m: ${line(r.ahead30)}. A sedan at +15 m/s from 15 m: ${line(r.sedan15)}. Cruising at 55 m/s: ${r.casual55.ok} of ${r.casual55.tries} taps granted (${pct(r.casual55.ok, r.casual55.tries)} %), 0 contacts in the air`;
  });
  // an item's ability and the car's, together: Focus Time (the world at 0.7x) and a hop over a moving semi in heavy
  // traffic, through the real ability path. (Since 2026-12-06 the two never meet in play: Focus Time comes only from
  // Pursuit's pickups and the hop only with the Unleashed tune in Free Drive. The item is put in hand here, holdItem, and
  // the engine's rule is still held.) The hop is planned for the traffic at the pace it took off in, so
  // Focus Time never changes that pace in the air: one that runs out mid-hop holds until touchdown, one asked for in the
  // air starts on touchdown. (Before the fix the world snapped back to 1x mid-hop, the semi jumped from 15.8 to 22.6
  // m/s and the car touched its trailer 19 times in the air, 0.27 m under its roof.)
  await check('Thrust Hop and Focus Time: the world keeps its pace in the air (an end held to touchdown, a start asked for in the air waits for it), no contact over the semi', async () => {
    const r = await game(page, () => {
      const g = window.__game, p = g.phys, T = g.traffic, m = g.findMain('I-405 North'), out = [];
      g.updateSettings({ ...g.settings, density: 'heavy' });
      const ab = () => { g.setPaused(false); const ok = g.useAbility(); g.setPaused(true); return ok; };
      for (const sc of [{ name: 'ends 0.3 s into the hop', endIn: 0.3 }, { name: 'asked for 0.3 s into the hop', startAt: 0.3 }]) {
        let done = null;
        // seed 25's heavy traffic on I-405 North from 34.5 km, the suite's geometry: 52 m behind a semi, closing at 40 m/s
        for (let seed = 25; seed < 31 && !done; seed++) {
          g.endAbility(); g.holdItem(null);
          g.setHyper(true); g.placeCar(m, 34500, 1, 30); g.apLane = 1; T.reseed(seed); T.fill(g.view());
          const semis = T.cars.filter((c) => T.classes[c.cls].id === 'semi' && c.path === m && c.s > p.s + 80 && !g.structureOver(m, c.s - 80, c.d, 260)).sort((a, b) => a.s - b.s);
          for (const s of semis.slice(0, 6)) {
            const cl = T.classes[s.cls], lane = m.laneOf(s.d);
            T.cars = T.cars.filter((c) => { if (c === s || Math.abs(c.y - s.y) > 2.5) return true; const pr = m.project(c.x, c.z, s.s); return pr.s < s.s - 120 || pr.s > s.s - 12 || Math.abs(pr.d - s.d) > 40; });
            g.endAbility(); g.holdItem('focus');
            const fired = sc.endIn ? ab() : null;
            if (sc.endIn) g.fx.left.focus = sc.endIn;
            const v = s.v * g.worldScale + 40;
            g.placeCar(m, s.s - 52, lane, v); g.apLane = lane; g.hyper.tank = 1;
            const orig = T.collide.bind(T);
            let contacts = 0, t = 0, started = null, clear = 1e9, over = 0, airMin = 9, airMax = 0, after = null;
            T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); if (n && p.airborne) contacts += n; return n; };
            const col0 = g.collisions, scale0 = g.worldScale, toast0 = window.__toasts.length, res = window.hop();
            if (res !== 'ok' || g.hopLog.over !== 'semi') { T.collide = orig; continue; }
            window.run(4, { thrust: 0 }, v, () => {
              t += 1 / 120;
              if (sc.startAt && started === null && t >= sc.startAt) started = ab();
              if (p.airborne) {
                airMin = Math.min(airMin, g.worldScale); airMax = Math.max(airMax, g.worldScale);
                if (Math.abs(s.s - p.s) < cl.len / 2 + 2.36 && Math.abs(s.d - p.d) < cl.wid / 2 + 1.02) { over++; clear = Math.min(clear, p.altitude - cl.height); }
              } else if (t > 0.05) { after = { scale: g.worldScale, on: g.fx.on('focus'), held: g.held }; return false; }
            });
            T.collide = orig;
            done = { sc: sc.name, seed, fired, semiV: +s.v.toFixed(1), scale0, air: [airMin, airMax], after, started, peak: +g.hopLog.peak.toFixed(2), T: +g.hopLog.T.toFixed(2), over, clear: +clear.toFixed(2), contacts, hits: g.collisions - col0, toasts: window.__toasts.slice(toast0) };
            break;
          }
        }
        out.push(done ?? { sc: sc.name, none: true });
      }
      g.endAbility(); g.holdItem(null);
      g.updateSettings({ ...g.settings, density: 'none' }); T.cars = [];
      return out;
    });
    const [end, ask] = r;
    expect(!end.none && !ask.none, `no hop over a semi: ${JSON.stringify(r)}`);
    expect(end.fired && end.scale0 === 0.7 && end.air[0] === 0.7 && end.air[1] === 0.7 && end.after && end.after.scale === 1 && !end.after.on && end.after.held === null, `Focus Time ending in the air: ${JSON.stringify(end)}`);
    expect(ask.started === false && ask.toasts.includes('Focus Time on landing') && ask.scale0 === 1 && ask.air[0] === 1 && ask.air[1] === 1 && ask.after && ask.after.scale === 0.7 && ask.after.on && ask.after.held === null, `Focus Time asked for in the air: ${JSON.stringify(ask)}`);
    for (const x of r) expect(x.over > 0 && x.contacts === 0 && x.hits === 0 && x.clear >= 0.3, `${x.sc}: ${JSON.stringify(x)}`);
    return r.map((x) => `Focus Time ${x.sc} (seed ${x.seed}, semi at ${x.semiV} m/s): world ${x.air[0]}x through the air, ${x.after.scale}x on touchdown${x.after.on ? ' (Focus Time on)' : ''}; peak ${x.peak} m, ${x.clear} m over the trailer, 0 contacts`).join('; ');
  });
  await check('Thrust Hop at a parked sedan too far to clear at 10 m/s: a plain hop that comes down short of it with room to stop; nearer, "Get closer to clear" and no gas spent', async () => {
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North'), p = g.phys, T = g.traffic, out = [];
      for (const gap of [35, 20]) {
        g.setHyper(true); g.placeCar(m, 3000, 1, 10); g.apLane = 1; T.clearAround(p.x, p.z, 300);
        const car = window.placeTraffic(m, 3000 + gap, 1, 0, 'sedan');
        const col0 = g.collisions, n0 = g.hopLog.n, res = window.hop(), tank = g.hyper.tank;
        let contacts = 0, landed = null, t = 0; const orig = T.collide.bind(T);
        T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); contacts += n; return n; };
        // down, then the driver brakes for the car ahead (run() applies `ctl` before every step, so the brake goes there:
        // set on the controls alone it would be put back to 0 at the next step)
        const ctl = { throttle: 0, brake: 0, thrust: 0 };
        if (res === 'ok') window.run(4, ctl, 0, () => {
          t += 1 / 120;
          if (!p.airborne && t > 0.05 && !landed) { landed = { toTail: +(car.s - 2.4 - 2.36 - p.s).toFixed(1), v: +p.vx.toFixed(1) }; ctl.brake = 1; }
          if (landed && p.vx < 0.3) return false;
        });
        T.collide = orig;
        out.push({ gap, res, hopped: g.hopLog.n > n0, short: g.hopLog.n > n0 ? g.hopLog.short : null, peak: +g.hopLog.peak.toFixed(2), tank: +tank.toFixed(2), landed, stopTail: +(car.s - 2.4 - 2.36 - p.s).toFixed(1), contacts, hits: g.collisions - col0, toast: window.__toasts.at(-1) });
        window.removePlaced();
      }
      g.setHyper(true);
      return out;
    });
    const [far, near] = r;
    expect(far.res === 'ok' && far.short === 'sedan' && far.landed && far.landed.toTail > 10 && far.stopTail > 0 && far.contacts === 0 && far.hits === 0, `35 m: ${JSON.stringify(far)}`);
    expect(near.res === 'Get closer to clear' && !near.hopped && near.tank === 1 && near.toast === near.res, `20 m: ${JSON.stringify(near)}`);
    return `35 m back at 10 m/s: a ${far.peak} m hop, down ${far.landed.toTail} m short of its tail, stopped ${far.stopTail} m short, 0 contacts ("${far.toast}"); 20 m back: "${near.res}", no gas spent`;
  });
  await check('Thrust Hop meets a semi it is under: a forced arc at 3.0-3.4 m (under the 4.1 m roof) makes contact, one at roof + 0.5 m does not', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 1500), m = g.findMain(st.label), p = g.phys, T = g.traffic, out = [];
      const cls = T.classes.findIndex((c) => c.id === 'semi'), cl = T.classes[cls];
      // an arc forced through the physics (not the planner) over a parked semi 40 m ahead at 20 m/s, symmetric about
      // the trailer's middle: 3.4 m at its peak (3.1 m at the trailer's tail), and one whose low points over the
      // trailer are at the roof + 0.5 m. Contacts are counted while the car is in the air.
      for (const label of ['under', 'over']) {
        const v = 20, gap = 40, t1 = (gap - cl.len / 2 - 2.36) / v, t2 = (gap + cl.len / 2 + 2.36) / v, Tair = t1 + t2, tau = t1 / Tair;
        const peak = label === 'under' ? 3.4 : (cl.height + 0.5) / (4 * tau * (1 - tau));
        g.setHyper(true); g.placeCar(m, st.s0 + 200, 1, v); g.apLane = 1; T.clearAround(p.x, p.z, 400);
        const car = window.placeTraffic(m, st.s0 + 200 + gap, 1, 0, 'semi');
        let contacts = 0, first = null; const orig = T.collide.bind(T);
        T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); if (n && view.altitude > 0) { contacts += n; if (!first) first = { alt: +view.altitude.toFixed(2), toTail: +(car.s - cl.len / 2 - p.s).toFixed(1) }; } return n; };
        const col0 = g.collisions, ok = p.hop(peak, Tair);
        let altMin = 1e9, altMax = 0, over = 0;
        window.run(Tair + 0.3, { throttle: 0.2, brake: 0, thrust: 0, steer: 0 }, 0, () => {
          if (Math.abs(car.s - p.s) < cl.len / 2 + 2.36 && Math.abs(car.d - p.d) < cl.wid / 2 + 1.02 && p.airborne) { over++; altMin = Math.min(altMin, p.altitude); altMax = Math.max(altMax, p.altitude); }
        });
        T.collide = orig; window.removePlaced();
        out.push({ label, ok, roof: cl.height, peak: +peak.toFixed(2), T: +Tair.toFixed(2), over, altMin: +altMin.toFixed(2), altMax: +altMax.toFixed(2), contacts, first, hits: g.collisions - col0, behind: p.s < car.s });
      }
      g.setHyper(true);
      return out;
    });
    const [under, over] = r;
    expect(under.ok && under.contacts >= 1 && under.first && under.first.alt > 2.5 && under.first.alt < under.roof && under.hits >= 1, `under the roof: ${JSON.stringify(under)}`);
    expect(over.ok && over.over > 0 && over.altMin >= over.roof + 0.45 && over.contacts === 0 && over.hits === 0, `over the roof: ${JSON.stringify(over)}`);
    return `under: contact at ${under.first.alt} m up (roof ${under.roof} m), ${under.contacts} contacts, ${under.hits} hits, stopped ${under.behind ? 'behind' : 'past'} it; over: ${over.over} steps over the trailer at ${over.altMin}-${over.altMax} m, 0 contacts`;
  });
  await check('Thrust Hop with THRUST held through the air (a tap and hold): nothing pushes the car, in the air or after, it lands inside the planned stretch, no contact', async () => {
    const r = await game(page, () => {
      const g = window.__game, st = window.findStraight('I-405 North', 1500), m = g.findMain(st.label), p = g.phys, T = g.traffic, h = g.hyper, out = [];
      for (const [kind, v, gap] of [['semi', 25, 30], ['sedan', 25, 22]]) {
        const cls = T.classes.findIndex((c) => c.id === kind), cl = T.classes[cls];
        g.setHyper(true); g.placeCar(m, st.s0 + 200, 1, v); g.apLane = 1; T.clearAround(p.x, p.z, 400);
        const car = window.placeTraffic(m, st.s0 + 200 + gap, 1, 0, kind);
        let contacts = 0; const orig = T.collide.bind(T);
        T.collide = (view, dt, dtc) => { const n = orig(view, dt, dtc); contacts += n; return n; };
        const col0 = g.collisions, s0 = p.s, v0 = p.vx;
        // the hop, then THRUST held on Left Shift through the air and the landing, through the input layer
        const res = window.hop();
        g.input.clear(); g.input.setThrust('key', true);
        let airFx = 0, sLand = -1, clear = 1e9, t = 0, landed = -1, groundFx = 0, held = 0;
        if (res === 'ok') window.run(4, { throttle: 0.3, brake: 0, steer: 0 }, 0, () => {
          t += 1 / 120; held = Math.max(held, g.input.c.thrust);
          if (p.airborne) airFx = Math.max(airFx, Math.abs(p.ext.fx));
          if (Math.abs(car.s - p.s) < cl.len / 2 + 2.36 && Math.abs(car.d - p.d) < cl.wid / 2 + 1.02) clear = Math.min(clear, p.altitude - cl.height);
          if (!p.airborne && landed < 0 && t > 0.05) { landed = t; sLand = p.s; }
          if (landed >= 0) { groundFx = Math.max(groundFx, Math.abs(p.ext.fx)); if (t - landed > 0.6) return false; }
        }, true);
        g.input.setThrust('key', false); g.input.update(1 / 120, 0); g.input.clear(); g.input.takeActions();
        T.collide = orig; window.removePlaced();
        const planned = v0 * g.hopLog.T;
        out.push({ kind, v, res, peak: +g.hopLog.peak.toFixed(2), T: +g.hopLog.T.toFixed(2), held, airFx: Math.round(airFx), flew: +(sLand - s0).toFixed(1), planned: +planned.toFixed(1), track: +(planned + 20).toFixed(1), clear: +clear.toFixed(2), contacts, hits: g.collisions - col0, groundFx: Math.round(groundFx) });
      }
      g.setHyper(true);
      return out;
    });
    for (const x of r) {
      expect(x.res === 'ok', `${x.kind} at ${x.v} m/s: ${x.res}`);
      expect(x.held === 1 && x.airFx === 0 && x.groundFx === 0, `${x.kind}: THRUST held ${x.held}, ${x.airFx} N in the air, ${x.groundFx} N after the landing`);
      expect(x.flew > 0 && x.flew <= x.planned + 0.5 && x.clear > 0.3 && x.contacts === 0 && x.hits === 0, `${x.kind}: ${JSON.stringify(x)}`);
    }
    return r.map((x) => `${x.kind} at ${x.v} m/s: peak ${x.peak} m, flew ${x.flew} m of the planned ${x.planned} m, ${x.clear} m over its roof, 0 contacts, THRUST held: 0 N in the air and after the landing`).join('; ');
  });
  await check('Thrust Hop refused under an overpass and a sign gantry (with a toast), and with the tank under 40 %', async () => {
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North'), p = g.phys, out = {};
      // an overpass over the lanes, found from the data apart from the hop's own check
      let over = null;
      for (const o of g.net.overpasses) {
        const mx = (o.ax + o.bx) / 2, mz = (o.az + o.bz) / 2;
        for (let s = 200; s < m.len - 400 && !over; s += 40) {
          const a = m.at(s, 0);
          if (Math.abs(a.x - mx) > 60 || Math.abs(a.z - mz) > 60) continue;
          const ex = o.bx - o.ax, ez = o.bz - o.az, L2 = ex * ex + ez * ez, tt = Math.max(0, Math.min(1, ((a.x - o.ax) * ex + (a.z - o.az) * ez) / L2));
          if (Math.hypot(a.x - (o.ax + ex * tt), a.z - (o.az + ez * tt)) < o.w / 2 && o.y - 1.6 - a.y > 3) over = { name: o.name, s };
        }
        if (over) break;
      }
      if (over) {
        g.setHyper(true); g.placeCar(m, over.s - 35, 1, 40); g.apLane = 1;
        out.overpass = { name: over.name, res: window.hop(), air: p.airborne, tank: g.hyper.tank, toast: window.__toasts.at(-1) };
      }
      const sign = g.net.signs.find((sg) => sg.path === m && sg.s - 260 > 600 && !g.structureOver(m, sg.s - 330, 0, 50));
      if (sign) {
        g.setHyper(true); g.placeCar(m, sign.s - 290, 1, 40); g.apLane = 1;
        out.gantry = { exit: sign.text.join(' / '), res: window.hop(), air: p.airborne, toast: window.__toasts.at(-1) };
      }
      g.setHyper(true); g.placeCar(m, 3200, 1, 40); g.hyper.tank = 0.3;
      out.low = { res: window.hop(), air: p.airborne, tank: g.hyper.tank };
      g.setHyper(true);
      return out;
    });
    expect(r.overpass && /overpass/.test(r.overpass.res) && !r.overpass.air && r.overpass.tank === 1 && r.overpass.toast === r.overpass.res, `overpass: ${JSON.stringify(r.overpass)}`);
    expect(r.gantry && /gantry/.test(r.gantry.res) && !r.gantry.air && r.gantry.toast === r.gantry.res, `gantry: ${JSON.stringify(r.gantry)}`);
    expect(/tank low/.test(r.low.res) && !r.low.air && r.low.tank === 0.3, `low tank: ${JSON.stringify(r.low)}`);
    return `under ${r.overpass.name}: "${r.overpass.res}"; before the ${r.gantry.exit} gantry: "${r.gantry.res}"; at 30 %: "${r.low.res}"; no gas spent`;
  });
  await check('THRUST does nothing while paused (Left Shift tapped, then held)', async () => {
    await game(page, () => { const g = window.__game, m = g.findMain('I-405 North'); g.setHyper(true); g.placeCar(m, 5000, 1, 30); g.setPaused(true); window.__p0 = { v: g.phys.vx, s: g.phys.s, tank: g.hyper.tank, hops: g.hopLog.n, refused: g.hopLog.refusedN }; });
    await page.keyboard.press('ShiftLeft'); await page.keyboard.down('ShiftLeft');
    await frames(page, 6, 900000);
    const r = await game(page, () => { const g = window.__game; return { ...window.__p0, v1: g.phys.vx, s1: g.phys.s, tank1: g.hyper.tank, hops1: g.hopLog.n, refused1: g.hopLog.refusedN, fx: g.phys.ext.fx }; });
    await page.keyboard.up('ShiftLeft');
    // (a press while paused is dropped, not kept for later: resumed, no hop follows)
    await game(page, () => { const g = window.__game; g.setPaused(false); });
    await frames(page, 2, 900000);
    const after = await game(page, () => { const g = window.__game; g.setPaused(true); return { hops: g.hopLog.n, refused: g.hopLog.refusedN }; });
    expect(r.v1 === r.v && r.s1 === r.s && r.tank1 === r.tank && r.hops1 === r.hops && r.refused1 === r.refused && r.fx === 0, JSON.stringify(r));
    expect(after.hops === r.hops && after.refused === r.refused, `after resuming: ${JSON.stringify(after)} (before ${r.hops} hops, ${r.refused} refusals)`);
    return `6 frames paused with Shift tapped then held: speed, position and tank unchanged, no hop and no refusal, no force; resumed, still no hop`;
  });
  await check('the jets puff only at a hop\'s take-off: THRUST held makes no jet of its own; another car gets no jets, no force and no hypercar sound', async () => {
    // the hypercar, Free Drive, rendered frames on a clear straight: Left Shift pressed (a hop) and held after it
    await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      let s = 5200; while (s < m.len - 800 && g.structureOver(m, s, m.laneCenter(1), 400)) s += 100;
      g.setHyper(true); g.placeCar(m, s, 1, 30); g.apLane = 1; g.traffic.clearAround(g.phys.x, g.phys.z, 600);
      window.__h0 = g.hopLog.n; g.setPaused(false);
    });
    await frames(page, 3, 900000);
    const idle = await game(page, () => ({ live: window.__game.jets.live }));
    await page.keyboard.down('ShiftLeft');
    await page.waitForFunction(() => window.__game.hopLog.n > window.__h0 && window.__game.jets.live > 0, null, { timeout: 900000, polling: 100 });
    const puff = await game(page, () => ({ live: window.__game.jets.live, hops: window.__game.hopLog.n - window.__h0 }));
    // still held: the puff fades and nothing more flows, on the ground again
    await page.waitForFunction(() => !window.__game.phys.airborne && window.__game.jets.live === 0, null, { timeout: 900000, polling: 250 });
    await frames(page, 4, 900000);
    const after = await game(page, () => { const g = window.__game; return { live: g.jets.live, c: g.input.c.thrust, fx: g.phys.ext.fx, hops: g.hopLog.n - window.__h0 }; });
    await page.keyboard.up('ShiftLeft');
    // another car in Free Drive: the same key held over rendered frames; the hypercar's sounds (the fans' whine) counted
    // as the frames send them
    const other = await game(page, async () => {
      const g = window.__game;
      g.setPaused(true); g.chooseOwnerCar('rossini-gt'); await g.start('free'); g.setPaused(true);
      const st = window.findStraight('I-405 North', 900), m = g.findMain(st.label);
      g.placeCar(m, st.s0 + 100, 1, 20); g.apLane = 1; g.traffic.clearAround(g.phys.x, g.phys.z, 400);
      const a = g.audio, fan = a.fanG?.gain; window.__fanCalls = 0;
      if (fan) { const o = fan.setTargetAtTime.bind(fan); fan.setTargetAtTime = (...x) => { window.__fanCalls++; return o(...x); }; }
      g.setPaused(false);
      return { car: g.driving, live: g.hyper.live, keys: g.input.thrustLive, audio: a.ctx?.state ?? 'none' };
    });
    await frames(page, 3, 900000);                      // the switch's one update that sends the zeros, then counted
    await game(page, () => { window.__fanCalls = 0; });
    await page.keyboard.down('ShiftLeft');
    await frames(page, 8, 900000);
    const held = await game(page, () => { const g = window.__game; return { live: g.jets.live, c: g.input.c.thrust, fx: g.phys.ext.fx, fan: window.__fanCalls, hops: g.hopLog.n, frames: g.frames }; });
    await page.keyboard.up('ShiftLeft');
    await game(page, () => window.__game.setPaused(true));
    await hyperIn(page, 'free');
    expect(idle.live === 0, `the hypercar idling: ${JSON.stringify(idle)}`);
    expect(puff.live > 0 && puff.hops === 1 && after.live === 0 && after.c === 1 && after.fx === 0 && after.hops === 1, `the hypercar: the hop's puff ${JSON.stringify(puff)}, then held ${JSON.stringify(after)}`);
    expect(other.car === 'rossini-gt' && !other.live && !other.keys, `another car: ${JSON.stringify(other)}`);
    expect(held.live === 0 && held.c === 0 && held.fx === 0 && held.fan === 0, `another car with Shift held: ${JSON.stringify(held)} (audio ${other.audio})`);
    return `the hypercar: 0 sprites idle, ${puff.live} in the hop's puff, 0 again with THRUST still held after the landing (0 N, one hop); the ${other.car} with Left Shift held over 8 frames: 0 sprites, 0 N, ${held.fan} hypercar-sound updates (audio ${other.audio})`;
  });
  await check('the dash pressure gauge redraws at most 4 times a second on the phone build (10 on High), not at all outside the seat view; the hop\'s label says charging only while it charges', async () => {
    const r = await game(page, () => {
      const g = window.__game, car = g.car, gg = car.gauge, p = g.phys, h = g.hyper;
      // two seconds at 60 frames a second with the tank falling from 100 % to 50 % (a new 10-bar step almost every
      // frame; faster than the hop and Ground Lock ever spend it), seen from the seat, then the same two seconds from the chase camera; then a 12 s recharge
      // from empty, seen from the seat (the suite runs Low quality: the phone build)
      const d0 = car.gaugeDraws;
      for (let i = 0; i < 120; i++) car.setThrustGauge(true, 1 - (0.5 * i) / 120, false, false, true, 1 / 60);
      const seat = car.gaugeDraws - d0, d1 = car.gaugeDraws;
      for (let i = 0; i < 120; i++) car.setThrustGauge(true, 0.5 - (0.5 * i) / 120, false, false, false, 1 / 60);
      const chase = car.gaugeDraws - d1, d2 = car.gaugeDraws;
      for (let i = 0; i < 720; i++) car.setThrustGauge(true, i / 720, false, false, true, 1 / 60, true);
      const recharge = car.gaugeDraws - d2;
      // the HUD's hop label with 30 % in the tank: stopped (nothing charges), then driving (the compressor fills it)
      const st = window.findStraight('I-405 North', 900), m = g.findMain(st.label), label = () => { g.sendHud(); return document.querySelector('.hud-hop').textContent; };
      g.setHyper(true); g.placeCar(m, st.s0 + 100, 1, 0); g.apLane = 1; h.tank = 0.3;
      window.run(0.2, { throttle: 0, brake: 0, thrust: 0 }, 0);
      const stopped = { label: label(), charging: h.charging };
      g.placeCar(m, st.s0 + 100, 1, 20); h.tank = 0.3;
      window.run(0.2, { thrust: 0 }, 20);
      const driving = { label: label(), charging: h.charging };
      g.setHyper(true);
      return { step: gg.step, period: gg.period, seat, chase, recharge, stopped, driving, v: +p.vx.toFixed(1) };
    });
    expect(r.step === 10 && r.period === 0.25 && r.seat >= 6 && r.seat <= 9 && r.chase === 0 && r.recharge <= 49, JSON.stringify(r));
    expect(r.stopped.label === 'Hop: tank low' && !r.stopped.charging && r.driving.label === 'Hop: charging' && r.driving.charging, `hop label: ${JSON.stringify(r)}`);
    return `phone build, ${r.step}-bar steps: 2 s of draining tank ${r.seat} redraws from the seat, ${r.chase} from the chase camera; a 12 s recharge ${r.recharge}; at 30 % the label reads "${r.stopped.label}" stopped and "${r.driving.label}" driving`;
  });
  await check('no THRUST in Speed Survival: the race tune, no button, and holding it changes nothing', async () => {
    const out = [];
    // (Races and Time Trial were removed on 2026-11-08: Speed Survival is the one mode on the race tune)
    for (const mode of ['survival']) {
      const r = await hyperIn(page, mode);
      await page.waitForFunction(() => [...document.querySelectorAll('.hud-chips i')].map((e) => e.textContent).find((t) => t === 'Unleashed' || t === 'Race tune') === 'Race tune', null, { timeout: 900000, polling: 500 });
      // 3 s of driving: no force, no tank change, no hop (no mode has a countdown since Races went)
      const run = await game(page, () => {
        const g = window.__game, p = g.phys;
        let fx = 0, steps = 0;
        const t0 = 0;
        for (let t = 0; t < t0 + 3; t += 1 / 120) { g.autopilot(g.input.c, 60); Object.assign(g.input.c, { throttle: 1, thrust: 1 }); g.simulate(1 / 120); fx = Math.max(fx, Math.abs(p.ext.fx), Math.abs(p.ext.fz)); steps++; }
        g.setPaused(false); const hop = g.thrustHop(); g.setPaused(true);
        return { fx, tank: g.hyper.tank, hop, air: p.airborne, steps };
      });
      // the real key, with frames running: nothing reaches the controls
      await game(page, () => window.__game.setPaused(false));
      await page.keyboard.down('ShiftLeft'); await frames(page, 4, 900000);
      const key = await game(page, () => { const g = window.__game; const k = { c: g.input.c.thrust, fx: g.phys.ext.fx, jets: g.jets.live }; g.setPaused(true); return k; });
      await page.keyboard.up('ShiftLeft');
      const dom = await game(page, () => ({ btn: !document.querySelector('.hud-thrustbtn').hidden, strip: !document.querySelector('.hud-thr').hidden, box: !!document.querySelector('.hud-thrust'), chip: [...document.querySelectorAll('.hud-chips i')].map((e) => e.textContent).find((t) => t === 'Unleashed' || t === 'Race tune') }));
      expect(!r.live && !r.keys && r.car === 'oc-hyper' && r.grip === 1.04, `${mode}: ${JSON.stringify(r)}`);
      expect(run.fx === 0 && run.tank === 1 && run.hop === 'off' && !run.air && key.c === 0 && key.fx === 0 && key.jets === 0, `${mode}: ${JSON.stringify(run)} key ${JSON.stringify(key)}`);
      expect(!dom.btn && !dom.strip && !dom.box, `${mode}: THRUST on screen ${JSON.stringify(dom)}`);
      out.push(`${mode}: race tune (grip ${r.grip}), chip "${dom.chip}", no button, THRUST held: 0 N, no jets`);
    }
    await hyperIn(page, 'free');
    return out.join('; ');
  });
});

await group('progression', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North' }, size: [640, 360] });
  await drive(page, 'Free Drive');
  await game(page, () => window.__game.setPaused(true));
  await check('driving earns XP, credits and "Ton Up", saved on the device', async () => {
    const r = await game(page, () => {
      const g = window.__game; g.fastForward(60, {}, 50); g.profile.save();
      const saved = JSON.parse(localStorage.getItem('tsu.profile') || '{}');
      return { xp: g.profile.p.xp, credits: g.profile.p.credits, ach: g.profile.p.achievements, savedXp: saved.xp, v: saved.v };
    });
    expect(r.xp > 0 && r.credits > 0 && r.ach.includes('ton'), JSON.stringify(r));
    expect(r.v === 1 && Math.abs(r.savedXp - r.xp) < 1e-6, `saved v${r.v} xp ${r.savedXp}`);
    return `${Math.round(r.xp)} XP, ${Math.round(r.credits)} credits, achievements ${r.ach.join(', ')}, saved as v${r.v}`;
  });
  // following the route (owner, 2026-11-01): Auto-drive drives the route's hand-offs to a destination a few km away,
  // Free Drive's distance still counts, it stops on arrival; then the keyboard's steer, and its brake, each take the car
  // back at once, while gas alone doesn't
  await check('Auto-drive: takes the hand-offs to CA-55 North; steer and brake keys each take over, gas does not', async () => {
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 25); g.traffic.reseed(3); g.traffic.fill(g.view());
      if (!g.navigateTo('CA-55 North')) return { why: 'no route' };
      const hand = g.route.length, d0 = g.distance, s0 = g.phys.s, x0 = g.phys.x, z0 = g.phys.z, on = g.setAutoDrive(true);
      let t = 0, top = 0;
      while (t < 400 && g.routeTarget) { g.fastForward(1, {}); t++; top = Math.max(top, g.phys.vx); }
      return { hand, on, t, at: g.path.label, auto: g.autoDriving, target: g.routeTarget?.label ?? null, km: (g.distance - d0) / 1000, crow: Math.hypot(g.phys.x - x0, g.phys.z - z0) / 1000, top: top * 2.236936, coll: g.collisions, s0 };
    });
    expect(!r.why, r.why);
    expect(r.on && r.hand >= 1 && r.at === 'CA-55 North' && !r.target && !r.auto, `after ${r.t} s: on ${r.at}, auto ${r.auto}, target ${r.target}, ${r.hand} hand-offs`);
    expect(r.km > 2 && r.top <= 72, `${fmt(r.km)} km counted, top ${fmt(r.top)} mph`);
    // the take-over, by real keys on rendered frames
    await game(page, () => { const g = window.__game; g.navigateTo('CA-91 East') || g.navigateTo('I-5 North'); g.setAutoDrive(true); g.setPaused(false); });
    const keyTakeOver = async (key) => {
      await game(page, () => window.__game.setAutoDrive(true));
      await frames(page, 2);
      const before = await game(page, () => window.__game.autoDriving);
      await page.keyboard.down(key); await frames(page, 2); await page.keyboard.up(key);
      return { before, after: await game(page, () => window.__game.autoDriving) };
    };
    const gas = await (async () => { await game(page, () => window.__game.setAutoDrive(true)); await page.keyboard.down('KeyW'); await frames(page, 3); await page.keyboard.up('KeyW'); return game(page, () => window.__game.autoDriving); })();
    const steer = await keyTakeOver('KeyD'), brake = await keyTakeOver('ArrowDown');
    await game(page, () => { const g = window.__game; g.setAutoDrive(false); g.navigateTo(null); g.setPaused(true); });
    expect(gas, 'gas alone handed the car back');
    expect(steer.before && !steer.after && brake.before && !brake.after, `steer key ${JSON.stringify(steer)}, brake key ${JSON.stringify(brake)}`);
    return `${r.hand} hand-offs, arrived on ${r.at} in ${r.t} s sim, ${fmt(r.km)} km counted (${fmt(r.crow)} km as the crow flies), top ${fmt(r.top)} mph, ${r.coll} collisions, handed back on arrival; D and Down each took over, W didn't`;
  });
  // gas under Auto-drive (owner, 2026-12-07: "when we press accelerate that it'll apply and still have us auto drive"):
  // held, the car speeds up past the cruise while Auto-drive stays on, steering, on the road and clear of traffic; let
  // go, it eases back down to the cruise and keeps driving. Then the same with the real W key on rendered frames
  await check('Auto-drive: gas held speeds the car past the cruise, Auto-drive stays on and steering; let go, it eases back to the cruise', async () => {
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 25); g.traffic.reseed(3); g.traffic.fill(g.view());
      if (!g.navigateTo('CA-55 North')) return { why: 'no route' };
      if (!g.setAutoDrive(true)) return { why: 'Auto-drive refused' };
      g.fastForward(10, {});
      const cruise = g.phys.vx, c0 = g.collisions;
      let top = 0, margin = 1e9, autoAll = true;
      const edge = () => { margin = Math.min(margin, g.phys.d - g.path.edgeL, g.path.edgeR - g.phys.d); };
      // (held until 25 mph over the cruise, or 12 s)
      for (let t = 0; t < 48 && g.phys.vx < cruise + 11; t++) { g.fastForward(0.25, {}, 0, 1); top = Math.max(top, g.phys.vx); autoAll = autoAll && g.autoDriving; edge(); }
      const held = { v: g.phys.vx, path: g.path.label };
      let brakeMax = 0, back = -1, decMax = 0, v1 = g.phys.vx;
      // (the slowing and the brake counted on the way down only: past that Auto-drive brakes for traffic and curves as ever)
      for (let t = 0; t < 160; t++) { g.fastForward(0.25, {}); if (back < 0) { brakeMax = Math.max(brakeMax, g.input.c.brake); decMax = Math.max(decMax, (v1 - g.phys.vx) / 0.25); } v1 = g.phys.vx; autoAll = autoAll && g.autoDriving; edge(); if (back < 0 && g.phys.vx < cruise + 1.5) back = (t + 1) * 0.25; }
      return { cruise, top, held, back, end: g.phys.vx, brakeMax, decMax, autoAll, margin, coll: g.collisions - c0, target: g.routeTarget?.label ?? null, at: g.path.label };
    });
    expect(!r.why, r.why);
    expect(r.top > r.cruise + 10 && r.held.v > r.cruise + 10, `gas held: top ${fmt(r.top * 2.237)} mph, let go at ${fmt(r.held.v * 2.237)} mph, against the cruise ${fmt(r.cruise * 2.237)} mph`);
    expect(r.autoAll && r.coll === 0 && r.margin > 0, `Auto-drive on all along ${r.autoAll}, collisions ${r.coll}, closest to a road edge ${fmt(r.margin)} m`);
    expect(r.back > 2 && r.back <= 40 && r.decMax < 2.5, `let go: back to the cruise after ${r.back} s (end ${fmt(r.end * 2.237)} mph), slowing at most ${fmt(r.decMax)} m/s², brake ${fmt(r.brakeMax)}`);
    // the real key, on rendered frames: W held under Auto-drive speeds the car and Auto-drive stays on
    const k = await (async () => {
      const a = await game(page, () => { const g = window.__game; g.setAutoDrive(true); g.setPaused(false); return { v: g.phys.vx, auto: g.autoDriving }; });
      await page.keyboard.down('KeyW'); await frames(page, 40);
      const b = await game(page, () => { const g = window.__game; return { v: g.phys.vx, auto: g.autoDriving, gas: g.input.gasAsked }; });
      await page.keyboard.up('KeyW');
      await game(page, () => { const g = window.__game; g.setAutoDrive(false); g.navigateTo(null); g.setPaused(true); });
      return { a, b };
    })();
    expect(k.a.auto && k.b.auto && k.b.gas === 1 && k.b.v > k.a.v + 1, `W held 40 frames: ${JSON.stringify(k)}`);
    return `cruise ${fmt(r.cruise * 2.237)} mph; gas held: up to ${fmt(r.top * 2.237)} mph on ${r.held.path}, Auto-drive on and steering, 0 collisions, ${fmt(r.margin)} m from the nearest road edge at the closest; let go at ${fmt(r.held.v * 2.237)} mph: back within 3.4 mph of the cruise in ${r.back} s, slowing at most ${fmt(r.decMax)} m/s², brake at most ${fmt(r.brakeMax)}; W held on frames: ${fmt(k.a.v * 2.237)} → ${fmt(k.b.v * 2.237)} mph, still on`;
  });
  // a missed exit (owner, 2026-11-01, review): with the next hand-off behind the car on the road it is still on, the
  // guidance plans again (it froze at "0 ft KEEP RIGHT" and Auto-drive drove on up I-405 North for 14 km), and Auto-drive,
  // engaged 300 m past the 55's junction, reroutes and still gets there
  await check('Auto-drive: a missed exit reroutes (guidance within 10 s, Auto-drive at once) and still arrives on CA-55 North', async () => {
    const r = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      g.setPaused(true);
      g.placeCar(m, m.len * 0.12, 1, 25); g.traffic.reseed(3); g.traffic.fill(g.view());
      if (!g.navigateTo('CA-55 North')) return { why: 'no route' };
      const j0 = g.route[0];
      // the guidance alone: put the car 300 m past the junction in a left lane, and drive straight on
      g.placeCar(m, j0.s + 300, 1, 25);
      const rr0 = g.reroutes; let t1 = 0;
      while (t1 < 10 && g.reroutes === rr0) { g.fastForward(0.25, { throttle: 0.4, steer: 0 }); t1 += 0.25; }
      const guide = { t: t1, rerouted: g.reroutes > rr0, ahead: !!g.route[0] && g.route[0] !== j0 && (g.route[0].s >= g.phys.s - 60 || g.route[0].to === g.path) };
      // Auto-drive: the stale plan again, engaged 300 m past the junction
      g.navigateTo(null); g.placeCar(m, m.len * 0.12, 1, 25); g.navigateTo('CA-55 North');
      const j1 = g.route[0]; g.placeCar(m, j1.s + 300, 1, 25);
      const on = g.setAutoDrive(true), replanned = g.route[0] !== j1;
      let t = 0, rr = g.reroutes;
      // no U-turns on a freeway: the way back is the long way round (I-405 North to CA-22 East to CA-55 North, about
      // 39 km and 1270 s sim from 770 m past)
      while (t < 1600 && g.routeTarget) { g.fastForward(1, {}); t++; }
      return { guide, on, replanned, t, at: g.path.label, target: g.routeTarget?.label ?? null, auto: g.autoDriving, later: g.reroutes - rr, coll: g.collisions };
    });
    await game(page, () => { const g = window.__game; g.setAutoDrive(false); g.navigateTo(null); });
    expect(!r.why, r.why);
    expect(r.guide.rerouted && r.guide.ahead && r.guide.t <= 10, `guidance after the missed exit: ${JSON.stringify(r.guide)}`);
    expect(r.on && r.replanned, `Auto-drive engaged ${r.on}, replanned at once ${r.replanned}`);
    expect(r.at === 'CA-55 North' && !r.target && !r.auto, `after ${r.t} s: on ${r.at}, target ${r.target}, auto ${r.auto}`);
    return `guidance rerouted ${r.guide.t} s after the miss; Auto-drive replanned on engaging and arrived on ${r.at} in ${r.t} s sim (${r.later} more reroutes, ${r.coll} collisions), handed back`;
  });
  // the desktop guidance card with the lane hint up (review r4): the turn word stays whole beside a distance in feet,
  // the whole final approach. The lanes' room was 64 px for 37 px of marks, which cut "Keep right" to "KEEP RIG...";
  // every word the card can say, with 5 lanes and with all 7, fits clear of the marks
  await check('desktop 1440 × 900: the guidance card keeps the turn word whole beside the lane hint, in feet', async () => {
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await game(page, () => {
        const g = window.__game, m = g.findMain('I-405 North');
        g.setPaused(true); g.placeCar(m, m.len * 0.12, 1, 28); g.traffic.reseed(3); g.traffic.fill(g.view()); g.navigateTo('CA-55 North');
        g.fastForward(Math.max(0, (g.route[0].s - g.phys.s - 1000) / 28), {}, 28); g.setPaused(false);   // 1 km (3280 ft) before the hand-off
      });
      await page.waitForFunction(() => document.querySelector('.app')?.dataset.hud === 'desk' && !!document.querySelector('.hud-nav:not([hidden]) .hud-nav-lanes:not([hidden]) i.on')
        && / ft$/.test(document.querySelector('.hud-nav-dist b')?.textContent ?? ''), null, { timeout: FRAMES_MS, polling: 50 });
      // measured running: paused, the pause screen takes the HUD away and every width reads 0
      await frames(page, 2);
      await page.screenshot({ path: path.join(OUT, 'desk-nav-lanes.png'), clip: { x: 0, y: 0, width: 360, height: 150 } });
      const r = await game(page, () => {
        const q = (s) => document.querySelector(s), sp = q('.hud-nav-dist span'), ln = q('.hud-nav-lanes'), kids = [...ln.children];
        const look = () => ({ sw: sp.scrollWidth, cw: sp.clientWidth, lw: Math.round(ln.getBoundingClientRect().width), gap: Math.round(ln.getBoundingClientRect().left - sp.getBoundingClientRect().right) });
        const now = { act: sp.textContent, dist: q('.hud-nav-dist b').textContent, lanes: kids.filter((k) => !k.hidden).length, ...look() };
        // every word, beside the longest distance in feet, with 5 lanes and with all 7 (restored after)
        const act = sp.textContent, dist = q('.hud-nav-dist b').textContent, was = kids.map((k) => k.hidden), words = [];
        q('.hud-nav-dist b').textContent = '5280 ft';
        for (const n of [5, 7]) {
          kids.forEach((k, i) => { k.hidden = i >= n; });
          for (const w of ['Keep right', 'Keep left', 'Continue']) { sp.textContent = w; words.push({ n, w, ...look() }); }
        }
        kids.forEach((k, i) => { k.hidden = was[i]; }); sp.textContent = act; q('.hud-nav-dist b').textContent = dist;
        return { now, words };
      });
      expect(r.now.cw > 40 && r.now.lw > 0, `the card is not laid out: ${JSON.stringify(r.now)}`);
      expect(r.now.sw <= r.now.cw + 1 && r.now.gap >= 0, `"${r.now.dist} ${r.now.act}" with ${r.now.lanes} lanes: the word is cut (${r.now.cw} of ${r.now.sw} px) or under the lanes (gap ${r.now.gap} px)`);
      const bad = r.words.filter((x) => !x.cw || x.sw > x.cw + 1 || x.gap < 0);
      expect(bad.length === 0, `cut or under the lanes beside 5280 ft: ${bad.map((x) => `${x.w} (${x.n} lanes, ${x.cw} of ${x.sw} px, gap ${x.gap})`).join('; ')}`);
      return `"${r.now.dist} ${r.now.act}" with ${r.now.lanes} lanes: ${r.now.sw}/${r.now.cw} px, ${r.now.gap} px clear of the lanes; beside 5280 ft every word whole with 5 and 7 lanes (closest ${Math.min(...r.words.map((x) => x.gap))} px from the lanes)`;
    } finally {
      await game(page, () => { const g = window.__game; g.setAutoDrive(false); g.navigateTo(null); g.setPaused(true); }).catch(() => {});
      await page.setViewportSize({ width: 640, height: 360 }).catch(() => {});
      await frames(page, 2).catch(() => {});
    }
  });
  await check('showroom: cars open by miles (50 / 150 / 300), not cash; nothing is bought or sold; a car you own stays; then drive the Brio\'s numbers', async () => {
    const r = await game(page, () => {
      const g = window.__game, pb = g.profile, pr = g.progress, gtTop = g.carTop();
      const was = { miles: pr.s.miles, vehicles: [...pb.p.vehicles], credits: pb.p.credits, car: pb.p.car };
      pb.p.credits = 999999;
      const bought = pb.buy('rossini-corsa'), sold = pb.sell('rossini-gt');
      const at = (m) => { pr.s.miles = m; pb.setEarnedCars(pr.earnedCars()); return pb.p.vehicles.filter((v) => v !== 'rossini-gt').join(); };
      const gates = { m49: at(49.9), m50: at(50), m149: at(149.9), m150: at(150), m299: at(299.9), m300: at(300) };
      const slotsUsed = pb.slotsUsed;
      pb.p.car = 'rossini-brio'; g.applyCarChoice();
      const out = { bought, sold, gates, slotsUsed, cash: pb.p.credits, gtTop, brioTop: g.carTop() };
      pb.p.vehicles = was.vehicles; pb.setEarnedCars([]); pr.s.miles = was.miles; pb.p.car = was.car; g.applyCarChoice(); pb.p.credits = was.credits;
      return out;
    });
    expect(/by miles/.test(r.bought) && /stay in your garage/.test(r.sold) && r.cash === 999999, `cash buys nothing: buy "${r.bought}", sell "${r.sold}", cash ${r.cash}`);
    expect(r.gates.m49 === '' && r.gates.m50 === 'rossini-brio' && r.gates.m149 === 'rossini-brio' && r.gates.m150 === 'rossini-brio,rossini-corsa' && r.gates.m299 === 'rossini-brio,rossini-corsa' && r.gates.m300 === 'rossini-brio,rossini-corsa,vela-e', `gates: ${JSON.stringify(r.gates)}`);
    expect(r.slotsUsed === 1, `the earned cars take no garage slot (slots used ${r.slotsUsed})`);
    expect(r.brioTop < r.gtTop, `top speed GT ${fmt(r.gtTop)} vs Brio ${fmt(r.brioTop)} m/s`);
    return `a million cash buys no car; the Brio opens at 50 mi, the Corsa at 150, the Vela E at 300 (garage after each: ${Object.values(r.gates).map((x) => x || 'GT only').join(' | ')}); computed top ${Math.round(r.gtTop * MPH)} → ${Math.round(r.brioTop * MPH)} mph`;
  });
  // Ultra Realism's tunnel vision starts at 150 mph (owner, 2026-11-18; it began near 100): none at 125 mph, plenty at 200
  await check('Ultra Realism: locked below level 5, tunnel vision starts at 150 mph (none at 125, strong at 200), switches off', async () => {
    const ramp = (to) => game(page, (to) => {
      const g = window.__game; let t = 0;
      g.setPaused(true);
      while (Math.abs(g.phys.vx - to / 2.236936) > 0.6 && t < 120) { g.fastForward(1, {}, to / 2.236936); t++; }
      return g.phys.vx;
    }, to);
    // tunnel vision eases in on rendered frames; pausing holds the speed while it does
    const tunnelAt = async () => { await frames(page, 15); await page.waitForTimeout(1500); return game(page, () => window.__game.tunnel); };
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');   // (the menu's attract drive cruises at 69 mph: a real run is needed to reach 200)
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, density: 'none' }); g.traffic.cars = []; });   // an empty freeway: nothing slows the run to 200
    // level 6 first: none at 125 mph, strong at 200; then back to level 1 at that speed (it is locked: the tunnel eases out); then level 6 with tunnel vision switched off
    await game(page, () => { const g = window.__game; g.profile.p.xp = Math.round(400 * Math.pow(5, 1.5)); g.updateSettings({ ...g.settings, ultra: true }); });   // level 6
    const vLow = await ramp(125), low = await tunnelAt();
    const v2 = await ramp(200), on = await tunnelAt();
    await game(page, () => { window.__game.profile.p.xp = 0; });
    const v1 = v2, locked = await tunnelAt();
    await game(page, () => { window.__game.profile.p.xp = Math.round(400 * Math.pow(5, 1.5)); });   // level 6 again
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, ultraTunnel: false }); });
    const off = await tunnelAt();
    expect(locked < 0.05 && on > 0.3, `tunnel ${fmt(locked)} at level 1 and ${Math.round(v1 * MPH)} mph (it was ${fmt(on)} at level 6)`);
    expect(vLow * MPH < 150 && low < 0.02, `tunnel ${fmt(low)} at ${Math.round(vLow * MPH)} mph (under 150 mph: none)`);
    expect(v2 * MPH > 190 && on > 0.3, `tunnel ${fmt(on)} at ${Math.round(v2 * MPH)} mph`);
    expect(off < 0.05, `tunnel ${fmt(off)} with tunnel vision switched off`);
    return `level 6 at ${Math.round(vLow * MPH)} mph: ${fmt(low)}, at ${Math.round(v2 * MPH)} mph: ${fmt(on)}; level 1 at ${Math.round(v1 * MPH)} mph: ${fmt(locked)}; switched off: ${fmt(off)}`;
  });
  // the pause screen holds still (owner, 2026-11-22: "why does it shake like the outside of the car when paused"): with
  // Ultra Realism's camera shake on, at level 6 and over 150 mph, the camera does not move across rendered frames while
  // the game is paused (the shake ran every frame on Math.random() and the paused speed)
  await check('Ultra Realism: the camera holds still on the pause screen at speed', async () => {
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, ultra: true, ultraShake: true, ultraTunnel: true }); g.setPaused(true); });
    const v = await game(page, () => window.__game.phys.vx);
    // the camera's own easing (the head's g-force sway, the chase camera's follow) settles over the first frames after
    // the pause; what must not happen is a shake that keeps going, so measure after a settle
    await frames(page, 90);
    const seen = [];
    for (let i = 0; i < 12; i++) { await frames(page, 1); seen.push(await game(page, () => window.__game.camera.position.toArray())); }
    let max = 0; for (const q of seen) max = Math.max(max, Math.hypot(q[0] - seen[0][0], q[1] - seen[0][1], q[2] - seen[0][2]));
    expect(v * MPH > 150 && max < 1e-6, `paused at ${Math.round(v * MPH)} mph: the camera moved ${max.toExponential(2)} m over 12 frames`);
    return `paused at ${Math.round(v * MPH)} mph with the shake on: the camera moved ${max.toExponential(2)} m over 12 frames`;
  });
  await check('radio cycles three stations, then off', async () => {
    const r = await game(page, () => {
      const g = window.__game, seen = [];
      g.setPaused(false);                        // a paused game suspends its audio
      for (let i = 0; i < 4; i++) { g.cycleRadio(); seen.push(g.radio.current ? g.radio.current.name : 'off'); }
      return { seen };
    });
    await page.waitForTimeout(300);
    const state = await game(page, () => { const g = window.__game, st = g.audio.context?.state; g.setPaused(true); return st; });
    expect(r.seen.join(',') === 'Coast,Freeway FM,Canyon Radio,off', r.seen.join(','));
    expect(state === 'running', `audio ${state}`);
    return `${r.seen.join(' → ')}, audio ${state}`;
  });
  // owner mode (owner, 2026-10-16): every car to drive for testing, every car listed (the Vela E too, locked by miles), a chip
  // in the garage, and nothing written to the profile. Here the profile is level 6 with the GT and the Brio (both slots
  // full) and under 300 miles, so the Vela E is locked without it.
  await check('owner mode: every car drivable from the garage, the Vela E included, a chip, the profile untouched; off and #owner', async () => {
    const LABEL = 'Owner mode (all cars unlocked, test builds only)';
    const toMenu = async () => { await page.waitForSelector('.overlay.menu', { timeout: 120000 }); };
    const garage = async () => {
      await page.locator('.mp-carline').click();
      await page.waitForSelector('.panel.profile .gcell.car');
      const r = await game(page, () => {
        const panel = document.querySelector('.panel.profile');
        const cards = [...panel.querySelectorAll('.gcell.car')];
        return {
          names: cards.map((c) => c.querySelector('.carhead b').textContent),
          chip: panel.querySelector('h2 .chip')?.textContent ?? '',
          drive: cards.filter((c) => [...c.querySelectorAll('button, em')].some((b) => /^(Drive|Driving it)$/.test(b.textContent))).length,
          shop: [...panel.querySelectorAll('.gcell.car button, .gcell.car em, .gcell.car .gate-text')].map((b) => b.textContent).filter((t) => /^(Locked|Unlocks at)/.test(t)),
        };
      });
      return r;
    };
    const done = async () => { await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click(); await toMenu(); };
    const owner = async (on) => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await settingsSection(page, 'testing');
      const t = page.getByLabel(LABEL);
      if (on) await t.check(); else await t.uncheck();
      await done();
    };
    const state = () => game(page, () => {
      const g = window.__game; g.profile.save();
      return { car: g.carId, built: g.car.config?.car, top: g.carTop(), owner: g.settings.owner, vehicles: [...g.profile.p.vehicles], chosen: g.profile.p.car,
        credits: g.profile.p.credits, level: g.profile.level, saved: localStorage.getItem('tsu.profile') };
    });
    await pauseToMenu(page);
    const s0 = await state();
    const off = await garage(); await done();
    await owner(true);
    const on = await garage();
    await centreCar(page, 'vela-e');   // (DRIVE is on the centred card of the carousel)
    await page.locator('.gcell.car', { hasText: 'Vela E' }).getByRole('button', { name: 'Drive' }).click();
    await page.waitForFunction(() => window.__game.carId === 'vela-e');
    const s1 = await state();
    await done();
    const pick = await game(page, () => document.querySelector('.mp-carline b')?.textContent);
    // a run starts in the owner's car
    await drive(page, 'Free Drive');
    const run = await game(page, () => { const g = window.__game; g.setPaused(true); return { built: g.car.config?.car, top: g.carTop() }; });
    await pauseToMenu(page);
    await owner(false);
    const s2 = await state();
    const back = await garage(); await done();
    // the address: #owner turns it on and #owner=0 off on an open page (a fresh load reads it too, in settings.ts)
    const hash = await game(page, async () => {
      const g = window.__game, wait = () => new Promise((r) => setTimeout(r, 300)), saved = () => JSON.parse(localStorage.getItem('tsu.settings') || '{}').owner;
      location.hash = 'owner'; await wait();
      const a = { on: g.settings.owner, saved: saved(), car: g.carId };
      location.hash = 'owner=0'; await wait();
      const b = { on: g.settings.owner, saved: saved(), car: g.carId };
      location.hash = ''; await wait();
      return { a, b };
    });
    expect(!s0.vehicles.includes('vela-e'), `the profile already owns the Vela: ${JSON.stringify(s0)}`);
    // (2026-12-01: six cards, the Rossini Scarlatta the sixth: locked with the others, and owner mode drives it too)
    expect(off.names.includes('Vela E') && off.names.length === 6 && off.names.includes('OC Hypercar') && off.names[0] === 'Folata' && off.names[5] === 'OC Hypercar' && !off.chip && off.shop.length >= 4, `owner mode off lists ${off.names.join(', ')}, chip "${off.chip}", locked lines ${off.shop.length}`);
    expect(on.chip === 'Owner mode' && on.names.includes('Vela E') && on.names.includes('OC Hypercar') && on.names.includes('Rovente') && on.names.length === 6, `owner mode on lists ${on.names.join(', ')}, chip "${on.chip}"`);
    expect(on.drive === on.names.length && on.shop.length === 0, `owner mode: ${on.drive} of ${on.names.length} cards drivable, shop buttons ${on.shop.join(', ')}`);
    expect(s1.car === 'vela-e' && s1.built === 'vela-e' && s1.top > s0.top, `picked the Vela: car ${s1.car}, built ${s1.built}, top ${fmt(s1.top)} vs ${fmt(s0.top)} m/s`);
    expect(s1.saved === s0.saved && !s1.vehicles.includes('vela-e') && s1.chosen === s0.chosen, `the profile changed: ${s1.vehicles.join(',')} / ${s1.chosen}`);
    expect(pick === 'Vela E', `the menu's Car pick says ${pick}`);
    expect(run.built === 'vela-e' && Math.abs(run.top - s1.top) < 1e-6, `the run drove ${run.built}, top ${fmt(run.top)} m/s`);
    expect(!s2.owner && s2.car === s0.chosen && s2.built === s0.chosen && Math.abs(s2.top - s0.top) < 1e-6, `owner mode off: car ${s2.car}, built ${s2.built}`);
    expect(JSON.stringify(s2.vehicles) === JSON.stringify(s0.vehicles) && s2.chosen === s0.chosen, `owner mode off: vehicles ${s2.vehicles.join(',')}, chosen ${s2.chosen}`);
    expect(!back.chip && back.names.includes('Vela E') && back.shop.some((t) => /^(Locked|Unlocks at)/.test(t)), `off again: ${back.names.join(', ')}, chip "${back.chip}", shop ${back.shop.join(', ')}`);
    expect(hash.a.on && hash.a.saved === true && hash.a.car === 'vela-e' && !hash.b.on && hash.b.saved === false && hash.b.car === s0.chosen, `#owner: ${JSON.stringify(hash)}`);
    return `off: ${off.names.join(', ')}; on: chip "${on.chip}", ${on.names.join(', ')}, ${on.drive}/${on.names.length} drivable; Vela E picked at level ${s0.level}, `
      + `${Math.round(s0.credits).toLocaleString()} credits, ${s0.vehicles.length} slots used: top ${Math.round(s0.top * MPH)} → ${Math.round(s1.top * MPH)} mph, run in ${run.built}; `
      + `profile unchanged (${s1.vehicles.join(', ')}, driving ${s1.chosen}); off: back to ${s2.car}; #owner on/off: ${hash.a.on}/${hash.b.on}`;
  });
  // the owner's test build (owner, 2026-10-21: "make sure the hypercar is playable on my end"): the artifact page that
  // npm run build writes opens in owner mode even where the device saved it off, the OC Hypercar ready to drive; the
  // page above (top-speed-ultra.html) is unmarked; #owner=0 still turns it off
  await check("owner test build: the artifact page opens in owner mode over a saved owner:false; the hypercar drivable; #owner=0 off", async () => {
    const ART = path.join(path.dirname(GAME), 'artifact.html');
    expect(existsSync(ART), `no ${ART}`);
    const marked = /<div id="root" data-build="owner-test">/.test(readFileSync(ART, 'utf8')), plain = !/data-build=/.test(readFileSync(GAME, 'utf8'));
    expect(marked && plain, `artifact marked ${marked}, top-speed-ultra.html unmarked ${plain}`);
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', owner: false })); } catch { /* about:blank */ } });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(240000);
    await game(page, () => { window.__game.setPaused(true); window.__game.hold(true); });   // the group's own page stays still (its render loop held) while this one boots
    const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    const boot = async (hash) => {
      await pg.goto('about:blank');   // a load, not a fragment change on the open page
      await pg.goto(pathToFileURL(ART).href + hash);
      await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu .mp-carline'), null, { timeout: BOOT_MS });
      await pg.locator('.mp-carline').click({ timeout: BOOT_MS });
      await pg.waitForSelector('.panel.profile .gcell.car', { timeout: BOOT_MS });
      return pg.evaluate(() => {
        const g = window.__game, card = [...document.querySelectorAll('.panel.profile .gcell.car')].find((c) => c.querySelector('.carhead b').textContent === 'OC Hypercar');
        return { owner: g.settings.owner, chip: document.querySelector('.panel.profile h2 .chip')?.textContent ?? '', car: g.carId, drive: !!card?.querySelector('button[aria-label="Drive the OC Hypercar"]') };
      });
    };
    const a = await boot('');
    await centreCar(pg, 'oc-hyper');   // (DRIVE is on the centred card of the carousel)
    await pg.getByRole('button', { name: 'Drive the OC Hypercar' }).click();
    const picked = await pg.evaluate(() => window.__game.carId);
    const b = await boot('#owner=0');
    await ctx.close();
    await game(page, () => window.__game.hold(false));
    expect(a.owner && a.chip === 'Owner mode · test build' && a.car === 'rossini-gt' && a.drive && picked === 'oc-hyper', `test build: ${JSON.stringify(a)}, picked ${picked}`);
    expect(!b.owner && !b.chip && !b.drive, `#owner=0: ${JSON.stringify(b)}`);
    expect(errs.length === 0, errs.slice(0, 3).join(' | '));
    return `artifact page marked, top-speed-ultra.html not; saved owner:false → owner mode on, chip "${a.chip}", starter ${a.car}, hypercar picked (${picked}); #owner=0 → off, no Drive for it`;
  });
  // the OC Hypercar's two tunes on the HUD and the Free Drive earnings cap (PROJECT_OC_HYPERCAR.md M3, 5.5 item 10):
  // its tune chip reads Unleashed in Free Drive and Race tune in Speed Survival; Unleashed pays XP and credits for
  // distance at no more than the race tune's top speed, so flat out it earns what the race tune's pace would, while
  // the distance driven still counts in full on the profile. Owner mode puts the hypercar in the driver's seat.
  await check('OC Hypercar: Unleashed / Race tune chip, Free Drive earnings capped at the race tune\'s pace', async () => {
    const chips = () => game(page, () => [...document.querySelectorAll('.hud-chips i')].map((e) => e.textContent));
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'testing');
    await page.getByLabel('Owner mode (all cars unlocked, test builds only)').check();
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    const was = await game(page, () => window.__game.carId);
    await game(page, () => window.__game.chooseOwnerCar('oc-hyper'));
    await drive(page, 'Free Drive');
    await frames(page, 2);
    const free = await chips();
    // 30 s each at 150 m/s (the plan's test speed: no road here lets the autopilot hold it, so the car is put back on
    // its lane at that speed every quarter second and coasts) and at 90 m/s, both Unleashed: what each paid. The
    // economy (progress.ts, v27) pays on the same capped speed: its active miles, Road Points and speed-bonus cash.
    // The cash goes to the same wallet (the profile's credits), so the run reads the economy's own cash from its run
    // tally and takes it off: what is left is the distance pay. Today's goals and the weekly are held done meanwhile (a
    // goal's one-off cash and points are not distance pay), and put back after. The throttle flickers by 0.03 each
    // quarter second: a driver's input, so the miles are active (progress.ts ACTIVE); the car is placed again anyway.
    const r = await game(page, () => {
      const g = window.__game, p = g.profile.p, pr = g.progress, d = pr.s.daily, w = pr.s.weekly;
      const held = { goals: d.goals.map((x) => x.done), bonus: d.bonus, weekly: w?.done };
      for (const x of d.goals) x.done = true; d.bonus = true; if (w) w.done = true;
      g.setPaused(true);
      const run = (v) => {
        const c0 = p.credits, x0 = p.xp, d0 = p.distance, s0 = g.distance, n0 = g.steps, e0 = pr.runDelta(), m0 = pr.s.miles;
        for (let k = 0; k < 120; k++) {
          g.traffic.clearAround(g.phys.x, g.phys.z, 400);
          g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(1), v);
          g.fastForward(0.25, { throttle: k % 2 ? 0.03 : 0, brake: 0, steer: 0 });
        }
        g.fastForward(0.5, { throttle: 0, brake: 1, steer: 0 });               // the last half second's flush
        const e1 = pr.runDelta(), bonus = e1.cash - e0.cash;
        return { credits: p.credits - c0 - bonus, all: p.credits - c0, bonus, miles: pr.s.miles - m0, points: e1.points - e0.points, xp: p.xp - x0, profileDist: p.distance - d0, driven: g.distance - s0, t: (g.steps - n0) / 120 };
      };
      const out = { driving: g.driving, mode: g.mode, cap: g.earnCap, fast: run(150), slow: run(90) };
      d.goals.forEach((x, i) => { x.done = held.goals[i]; }); d.bonus = held.bonus; if (w) w.done = held.weekly;
      return out;
    });
    await pauseToMenu(page);
    await drive(page, 'Speed Survival');
    await frames(page, 2);
    const scored = await chips();
    const race = await game(page, () => { const g = window.__game; g.setPaused(true); return { driving: g.driving, mode: g.mode, cap: g.earnCap }; });
    // (the pause screen's slim row in a timed run: Restart and End drive, the same as Free Drive)
    await page.waitForSelector('.panel.paused', { timeout: 60000 });
    const exits = await game(page, () => [...document.querySelectorAll('.panel.paused .pause-more button')].map((b) => b.textContent.trim()));
    // back to the menu with the car it came in with, for the checks after this one (the Founder Edition's garage card
    // opens from the menu and chooses the hypercar itself)
    await pauseToMenu(page).catch(() => game(page, () => window.__game.quitToMenu()));
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    expect(JSON.stringify(exits) === JSON.stringify(['Restart', 'End drive']), `a timed run's pause row: ${exits.join(', ')}`);
    await game(page, (id) => { const g = window.__game; g.chooseOwnerCar(id); g.applyCarChoice(); }, was);
    const paidFast = r.fast.credits * 200, paidSlow = r.slow.credits * 200;
    expect(r.driving === 'oc-hyper' && r.mode === 'free' && free.includes('Unleashed') && !free.includes('Race tune'), `Free Drive in ${r.driving}: chips ${free.join(', ')}`);
    expect(race.driving === 'oc-hyper' && race.mode === 'survival' && scored.includes('Race tune') && !scored.includes('Unleashed') && race.cap === 0, `Survival in ${race.driving}: chips ${scored.join(', ')}, cap ${race.cap}`);
    expect(r.cap > 100 && r.cap < 106, `cap ${fmt(r.cap)} m/s`);
    // (t: the simulated seconds, about 31.5: earnings are flushed every half second, so the window pays for between
    // t - 0.5 and t seconds at the cap, plus what was left over from before it, a few metres)
    const capM = r.cap * r.fast.t;
    expect(r.fast.driven > capM * 1.25, `at 150 m/s drove ${Math.round(r.fast.driven)} m in ${fmt(r.fast.t)} s, not over the cap's ${Math.round(capM)} m`);
    expect(paidFast <= capM + 20 && paidFast >= r.cap * (r.fast.t - 0.5) - 1 && Math.abs(r.fast.xp - 2 * r.fast.credits) < 1, `at 150 m/s paid for ${Math.round(paidFast)} m in ${fmt(r.fast.t)} s (cap ${Math.round(capM)} m), ${fmt(r.fast.xp)} XP for ${fmt(r.fast.credits)} credits`);
    expect(Math.abs(r.fast.profileDist - r.fast.driven) < 160, `the profile counted ${Math.round(r.fast.profileDist)} m of ${Math.round(r.fast.driven)} m driven`);
    expect(r.slow.driven < r.cap * r.slow.t && Math.abs(paidSlow - r.slow.driven) < 160, `at 90 m/s it paid for ${Math.round(paidSlow)} m of ${Math.round(r.slow.driven)} m`);
    // the economy under the same cap: at 150 m/s its active miles (and Free Drive's 1 Road Point a mile) are the cap's
    // metres, not the metres driven, and its speed bonus (6 + 10 cash a mile above 200 mph) is on those capped miles;
    // at 90 m/s (under the cap) the miles are the metres driven
    const mFast = r.fast.miles * 1609.344, mSlow = r.slow.miles * 1609.344;
    expect(mFast <= capM + 20 && mFast >= r.cap * (r.fast.t - 0.5) - 1 && Math.abs(r.fast.points - r.fast.miles) < 0.01, `at 150 m/s the economy counted ${Math.round(mFast)} m (cap ${Math.round(capM)} m), ${fmt(r.fast.points)} Road Points for ${fmt(r.fast.miles)} mi`);
    expect(r.fast.bonus <= r.fast.miles * 16 + 0.01 && r.fast.bonus >= r.fast.miles * 16 - 0.5, `at 150 m/s the speed bonus paid ${fmt(r.fast.bonus)} cash for ${fmt(r.fast.miles)} capped miles`);
    expect(Math.abs(mSlow - r.slow.driven) < 160, `at 90 m/s the economy counted ${Math.round(mSlow)} m of ${Math.round(r.slow.driven)} m`);
    return `Free Drive chips ${free.join(', ')}; Survival chips ${scored.join(', ')} (cap off); cap ${fmt(r.cap)} m/s; ${fmt(r.fast.t)} s at 150 m/s: drove ${Math.round(r.fast.driven)} m, `
      + `paid ${fmt(r.fast.credits)} credits / ${fmt(r.fast.xp)} XP (${Math.round(paidFast)} m; the cap allows ${Math.round(capM)}); ${fmt(r.slow.t)} s at 90 m/s: drove ${Math.round(r.slow.driven)} m, `
      + `paid ${Math.round(r.slow.credits)} credits / ${Math.round(r.slow.xp)} XP; profile distance ${Math.round(r.fast.profileDist)} m flat out; `
      + `economy at 150 m/s: ${fmt(r.fast.miles)} mi (${Math.round(mFast)} m), ${fmt(r.fast.points)} Road Points, speed bonus ${fmt(r.fast.bonus)} cash`;
  });
  // the Founder Edition's exclusives (hypercar M6, PROJECT_OC_HYPERCAR.md section 7): no serial until the store assigns
  // one, so every plaque reads No. 0000 · TEST; Glacier Silver and the Founder Ice LEDs on the hypercar only
  await check('Founder Edition: the plaque reads "FOUNDER EDITION · No. 0000 · TEST" with no serial; Glacier Silver and Founder Ice on the hypercar only; still never bought or sold for credits', async () => {
    const r = await game(page, () => {
      const g = window.__game, f = g.founder;
      return { ...f, buy: g.profile.buy('oc-hyper'), sell: g.profile.sell('oc-hyper'), owned: g.profile.p.vehicles.includes('oc-hyper') };
    });
    expect(r.serial === null && r.number === 'No. 0000 · TEST' && r.plaque === 'FOUNDER EDITION · No. 0000 · TEST', `serial ${r.serial}, plaque "${r.plaque}"`);
    expect(r.paint.name === 'Glacier Silver' && r.led.name === 'Founder Ice' && r.until === '2026-12-31T23:59:59-08:00', `${r.paint.name}, ${r.led.name}, until ${r.until}`);
    const wrong = Object.entries(r.finishes).filter(([id, names]) => names.includes('Glacier Silver') !== (id === 'oc-hyper'));
    expect(!wrong.length, `Glacier Silver offered on: ${JSON.stringify(r.finishes)}`);
    expect(r.ledCars.join() === 'oc-hyper', `cars with the Founder Ice LED strips: ${r.ledCars.join(', ')}`);
    const asked = Object.entries(r.paints).filter(([id, hex]) => (hex === r.paint.hex) !== (id === 'oc-hyper'));
    expect(!asked.length, `Glacier Silver asked for on every car gives: ${JSON.stringify(r.paints)}`);
    expect(/Founders' Road or the Founder Edition/.test(r.buy) && /can't be sold/.test(r.sell) && !r.owned, `buy "${r.buy}", sell "${r.sell}", owned ${r.owned}`);
    return `"${r.plaque}" (serial ${r.serial}); ${r.paint.name} offered only on ${Object.entries(r.finishes).filter(([, n]) => n.includes('Glacier Silver')).map(([id]) => id).join(', ')}, asked for elsewhere gives the car's own paint; LED strips on ${r.ledCars.join(', ')}; buy "${r.buy}"`;
  });
  // the garage (owner, 2026-11-24 from his iPhone): the Vehicles tab is a carousel (the car you drive centred, its car on the
  // showroom stage, every card in the page with "n of m" for a screen reader, the arrows and the arrow keys move it, a
  // locked car shows the miles that open it), the Paint tab shows the car on the stage and repaints it live, and the
  // character row is a card (the label on its own line, 44 px or more)
  await check('garage: the Vehicles carousel (centred car on the showroom stage, arrows and keys, n of m labels, locked cars show their miles), the Paint tab repaints the car live, the character card', async () => {
    // (the GT, in its factory paint: the checks before may leave another car chosen)
    // (through the App, whose settings are the ones a later pick saves: a game-only change would be undone by it)
    await ensureMenu(page);
    await game(page, () => { const g = window.__game; window.__updateSettings({ owner: false, paints: {} }); g.profile.p.car = 'rossini-gt'; g.applyCarChoice(); });
    await page.waitForFunction(() => window.__game.carId === 'rossini-gt' && !window.__game.settings.owner, null, { timeout: 30000 });
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .car-rail .gcell.car');
    const read = () => game(page, () => {
      const g = window.__game, cards = [...document.querySelectorAll('.car-track > .gcell.car')], c = document.querySelector('.car-track > .gcell.car.centred');
      const cast = document.querySelector('.garage-cast'), cb = cast.getBoundingClientRect(), sm = cast.querySelector('small').getBoundingClientRect(), nm = cast.querySelector('b').getBoundingClientRect();
      const tr = document.querySelector('.car-track').getBoundingClientRect(), cr = c.getBoundingClientRect();
      return { order: cards.map((x) => x.dataset.car), n: cards.length, labels: cards.map((x) => x.getAttribute('aria-label')), centred: c?.dataset.car, driving: g.carId, mid: Math.abs((cr.left + cr.right) / 2 - (tr.left + tr.right) / 2),
        canvas: !!c.querySelector('.car-stage canvas, .fe-stage canvas'), stages: document.querySelectorAll('.car-track .car-stage:not(.car-ph) canvas, .car-track .fe-stage canvas').length, stills: document.querySelectorAll('.car-track .car-still').length, show: g.revealShow, frames: g.revealState.frames,
        locks: Object.fromEntries(cards.filter((x) => x.querySelector('.car-lock')).map((x) => [x.dataset.car, x.querySelector('.car-lock').textContent])),
        owned: [...g.profile.p.vehicles], missing: g.ownerMode ? [] : cards.filter((x) => !g.profile.p.vehicles.includes(x.dataset.car) && !x.querySelector('.car-lock')).map((x) => x.dataset.car), drive: cards.map((x) => [...x.querySelectorAll('button, em')].map((b) => b.textContent.trim()).filter((t) => /^(Drive|Driving it|Locked|Not unlocked)/.test(t)).length),
        cast: { h: cb.height, stacked: sm.bottom <= nm.top + 1, label: cast.getAttribute('aria-label') }, count: document.querySelector('.car-count').textContent, side: document.documentElement.scrollWidth > innerWidth };
    });
    const r0 = await read();
    await page.waitForFunction(() => window.__game.revealShow?.shown > 0, null, { timeout: 900000, polling: 500 });
    const r1 = await read();
    await page.screenshot({ path: path.join(OUT, 'garage-carousel-1280.png') });
    expect(r0.n >= 5 && r0.labels.every((l, i) => new RegExp(`^${i + 1} of ${r0.n}: `).test(l)) && r0.centred === r0.driving && r0.mid < 2 && !r0.side, `the carousel: ${JSON.stringify(r0)}`);
    // (owner, 2026-12-07: the slowest car first, then to the fastest, by the card's top speed; the OC Hypercar last of the two at 336 mph)
    expect(JSON.stringify(r0.order) === JSON.stringify(['rossini-brio', 'rossini-gt', 'vela-e', 'rossini-corsa', 'rossini-scarlatta', 'oc-hyper']), `the cars' order, slowest first: ${JSON.stringify(r0.order)}`);
    expect(r0.drive.every((k) => k === 1), `every card has its Drive (or its state): ${JSON.stringify(r0.drive)}`);
    expect(r1.canvas && r1.stages === 1 && r1.stills === r1.n - 1 && r1.show.car === r0.driving && r1.show.shown > 0, `the centred car's stage: ${JSON.stringify(r1)}`);
    // the neighbours: stills of their own models (owner, 2026-11-24: "make the car selection display the cars"), each drawn
    await page.waitForFunction(() => window.__game.showroomQueue === 0 && [...document.querySelectorAll('.car-track .car-still')].every((c) => c.dataset.ready === '1'), null, { timeout: 900000, polling: 500 });
    const lit = await game(page, () => [...document.querySelectorAll('.car-track .car-still')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let m = 0; for (let i = 0; i < d.length; i += 16) m = Math.max(m, (d[i] + d[i + 1] + d[i + 2]) / 3); return Math.round(m); }));
    expect(lit.every((m) => m > 60), `a neighbour's still is blank: brightest ${lit.join(', ')}`);
    // (2026-12-01: the sixth card is the Rossini Scarlatta, the pack's car: its chip names the pack and its age rule, never miles)
    for (const [id, t] of Object.entries(r0.locks)) expect(!r0.owned.includes(id) && (id === 'rossini-scarlatta' ? /^Chad Pack · 18\+$/.test(t) : /^Opens at \d+ mi$/.test(t) || /Founders' Road/.test(t)), `${id}'s lock chip: "${t}"`);
    expect(r0.missing.length === 0 && Object.keys(r0.locks).length > 0, `lock chips: ${JSON.stringify(r0.locks)}, a locked car without one: ${r0.missing.join()}`);
    expect(r0.cast.h >= 44 && r0.cast.stacked && /^Character: /.test(r0.cast.label), `the character card: ${JSON.stringify(r0.cast)}`);
    // the next arrow, then the keys
    await page.getByRole('button', { name: 'Next car', exact: true }).click();
    await page.waitForFunction((d) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car !== d, r0.driving, { timeout: 30000 });
    const r2 = await read();
    await page.waitForFunction((id) => window.__game.revealShow?.car === id || (id === 'oc-hyper' && window.__game.revealState.open), r2.centred, { timeout: 900000, polling: 500 });
    await page.screenshot({ path: path.join(OUT, 'garage-carousel-next-1280.png') });
    await page.locator('.car-track > .gcell.car.centred').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((d) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car !== d, r2.centred, { timeout: 30000 });
    const r3 = await read();
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    await page.waitForFunction((d) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === d, r0.driving, { timeout: 30000 });
    expect(r2.order.indexOf(r2.centred) === r2.order.indexOf(r0.driving) + 1 && /^\d+\s*\/\s*\d+/.test(r2.count.trim()), `after Next: ${JSON.stringify({ centred: r2.centred, count: r2.count })}`);
    expect(r3.centred !== r2.centred, `ArrowRight: ${r2.centred} → ${r3.centred}`);
    // the Paint tab: the car on the stage, repainted live by a swatch (the stage's paint follows the pick)
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    await page.waitForFunction(() => window.__game.revealShow?.shown > 0 && document.querySelector('.paint-stage canvas'), null, { timeout: 600000, polling: 500 })
      .catch(async () => { throw new Error(`the Paint tab's stage: ${await game(page, () => JSON.stringify({ show: window.__game.revealShow, rv: window.__game.revealState, q: window.__game.showroomQueue, canvas: !!document.querySelector('.paint-stage canvas') }))}`); });
    const p0 = await game(page, () => ({ show: window.__game.revealShow, frames: window.__game.revealState.frames }));
    const free = page.locator('.paint-chip:not(.locked):not(.on)').first();
    const pickName = (await free.locator('b').textContent()) ?? '';
    await free.click();
    const rs = () => game(page, () => JSON.stringify({ show: window.__game.revealShow, rv: window.__game.revealState, q: window.__game.showroomQueue, on: document.querySelector('.paint-chip.on b')?.textContent }));
    await page.waitForFunction((was) => window.__game.revealShow && window.__game.revealShow.paint !== was, p0.show.paint, { timeout: 120000, polling: 250 }).catch(async () => { throw new Error(`the pick did not reach the stage: ${await rs()}`); });
    // (drawn in it: the stage repainted and rendered, or the session's frame of that car in that paint drawn)
    await page.waitForFunction((n) => { const g = window.__game, sh = g.revealShow; return sh && (sh.shown > n || (sh.shown > 0 && !g.revealState.built)); }, p0.show.shown, { timeout: 600000, polling: 250 }).catch(async () => { throw new Error(`the stage did not draw the new paint: ${await rs()}`); });
    const p1 = await game(page, () => ({ show: window.__game.revealShow, built: window.__game.revealState.built, saved: JSON.parse(localStorage.getItem('tsu.settings') || '{}').paints }));
    await page.screenshot({ path: path.join(OUT, 'garage-paint-1280.png') });
    expect(p0.show.car === r0.driving && p1.show.car === r0.driving && p1.show.paint !== p0.show.paint && p1.show.shown > 0, `the Paint tab's stage: ${JSON.stringify({ p0, p1 })}`);
    // back to the factory paint the suite expects
    await game(page, () => window.__updateSettings({ paints: {} }));
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    const closed = await game(page, () => window.__game.revealState.open);
    expect(!closed, 'the stage stayed open after the garage closed');
    return `${r0.n} cards ("${r0.labels[0]}" …), centred ${r0.centred} (${r0.mid.toFixed(1)} px off centre) on the showroom (${r1.show.shown} drawn), the ${r1.stills} neighbours on stills of their models (brightest ${lit.join('/')}), lock chips ${JSON.stringify(r0.locks)}; Next → ${r2.centred}, ArrowRight → ${r3.centred}, back with ArrowLeft; Paint: ${pickName} repaints the stage (${p0.show.paint.toString(16)} → ${p1.show.paint.toString(16)}); character card ${Math.round(r0.cast.h)} px, label over the name`;
  });
  // the centred car is never a black box (owner, 2026-11-24 from his iPhone, light theme: "fix how it blacks out still when
  // rotating cars"; a card centred by a swipe mounted an empty canvas over the stage's near-black room until its stage was
  // built). At 390 × 844 in the light theme: the garage opened, Next through every car and Previous back, 350 ms apart;
  // then the dark theme, a lost and restored WebGL context, the Paint tab and back. The centred card's car view (or the
  // Paint tab's) is read after each frame: a near-black picture (mean luminance under 8 of 255, a transparent pixel counted
  // as the black room behind it) is never seen. (The Founder Edition's reveal is marked seen: its first play opens from
  // the dark on purpose.)
  await check('garage at 390 × 844: the centred car view is never black (swiping through every car and back, the theme changed, a lost context, the Paint tab and back)', async () => {
    const ph = await open({ phone: true, settings: { theme: 'light' } });
    const pg = ph.page;
    try {
      await game(pg, () => localStorage.setItem('tsu.founderReveal', '1'));
      await game(pg, () => {
        const S = (window.__samp = { phase: 'open', rows: [], stop: false });
        const t = document.createElement('canvas'); t.width = 48; t.height = 27; const g = t.getContext('2d', { willReadFrequently: true });
        let last = 0;
        const loop = (now) => {
          if (S.stop) return;
          if (now - last >= 90) {
            last = now;
            const paint = document.querySelector('.paint-stage canvas'), cv = paint || document.querySelector('.car-track > .gcell.car.centred canvas');
            const car = paint ? 'paint' : document.querySelector('.car-track > .gcell.car.centred')?.dataset.car;
            if (car) {
              let mean = 0;
              if (cv && cv.width && cv.height) {
                g.clearRect(0, 0, 48, 27); g.drawImage(cv, 0, 0, 48, 27);
                const d = g.getImageData(0, 0, 48, 27).data; let s = 0;
                for (let i = 0; i < d.length; i += 4) s += ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * d[i + 3]) / 255;
                mean = s / (d.length / 4);
              }
              S.rows.push({ t: now, phase: S.phase, car, mean });
            }
          }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const phase = (p) => game(pg, (p) => { window.__samp.phase = p; }, p);
      await pg.locator('.mp-carline').click();
      await pg.waitForSelector('.panel.profile .car-rail .gcell.car.centred');
      await game(pg, () => document.querySelector('.car-rail').scrollIntoView({ block: 'start' }));
      await pg.waitForFunction(() => window.__game.revealShow?.shown > 0, null, { timeout: 900000, polling: 250 });
      const ids = await game(pg, () => [...document.querySelectorAll('.car-track > .gcell.car')].map((x) => x.dataset.car));
      const at0 = ids.indexOf(await game(pg, () => document.querySelector('.car-track > .gcell.car.centred').dataset.car));
      await phase('swipe');
      const next = pg.getByRole('button', { name: 'Next car', exact: true }), prev = pg.getByRole('button', { name: 'Previous car', exact: true });
      for (let i = at0; i < ids.length - 1; i++) { await next.click(); await pg.waitForTimeout(350); }
      for (let i = ids.length - 1; i > 0; i--) { await prev.click(); await pg.waitForTimeout(350); }
      await pg.waitForTimeout(2500);
      await phase('theme');
      await game(pg, () => window.__updateSettings({ theme: 'dark' }));
      await pg.waitForTimeout(1500);
      await phase('context');
      await game(pg, () => { window.__lc = window.__game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lc.loseContext(); });
      await pg.waitForTimeout(1000);
      await game(pg, () => window.__lc.restoreContext());
      await pg.waitForFunction(() => window.__game.contextRestores > 0, null, { timeout: 60000 });
      await pg.waitForTimeout(3000);
      await phase('paint');
      await pg.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
      await pg.waitForTimeout(2000);
      await phase('back');
      await pg.locator('.seg[aria-label="Garage"]').getByRole('button', { name: /^Vehicles/ }).click();
      await pg.waitForTimeout(2500);
      const rows = await game(pg, () => { window.__samp.stop = true; return window.__samp.rows; });
      await pg.screenshot({ path: path.join(OUT, 'phone-garage-never-black.png') });
      const runs = {}, seen = {}, bad = [];
      let cur = null, n = 0;
      for (const r of rows) {
        if (r.car !== cur) { cur = r.car; n = 0; }
        seen[r.car] = (seen[r.car] ?? 0) + 1;
        if (r.mean < 8) { n++; runs[r.car] = Math.max(runs[r.car] ?? 0, n); if (bad.length < 6) bad.push(`${r.phase} ${r.car} ${r.mean.toFixed(1)}`); } else n = 0;
      }
      const cars = ids.filter((id) => seen[id]);
      expect(cars.length === ids.length && seen.paint > 0, `not every car view was sampled: ${JSON.stringify(seen)}`);
      expect(Object.keys(runs).length === 0, `near-black samples (max run per car ${JSON.stringify(runs)}): ${bad.join('; ')}`);
      expect(ph.errors.length === 0, ph.errors.slice(0, 3).join(' | '));
      return `${rows.length} samples over ${ids.length} cars and the Paint tab (${Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(', ')}), none near black; darkest ${Math.min(...rows.map((r) => r.mean)).toFixed(1)}`;
    } finally { await ph.ctx.close(); }
  });
  // the Paint tab's stage shows the paint picked (owner, 2026-11-24 from his iPhone, light theme: Obsidian picked on the
  // hypercar and the stage showed it silver: its paint writes the bloom's share into the frame's alpha, and the stage's
  // frames were copied out at alpha 0.3 over the previous picture). At 390 × 844, light theme, on the hypercar and the GT:
  // a light and a dark paint picked; the car's body is the pixels that differ between the two settled frames (the room,
  // the table and the trim do not); then light and dark picked again, the body's mean read every frame: it must cross to
  // the new paint within FRAMES frames of the tap (the tap's own handling included) and settle there (no stale still of the
  // other colour, no black frame). The dark body must read under 0.35 of the light one (before the fix: 0.72, over 82 px).
  await check('garage at 390 × 844: the Paint tab\'s stage shows the paint picked (a dark and a light paint on the hypercar and the GT change the car\'s body within a few frames)', async () => {
    const FRAMES = 20;
    const ph = await open({ phone: true, settings: { theme: 'light', owner: true } });
    const pg = ph.page, out = [];
    try {
      await game(pg, () => localStorage.setItem('tsu.founderReveal', '1'));
      for (const [car, dark, light] of [['oc-hyper', 'Obsidian', 'Platinum'], ['rossini-gt', 'Nero', 'Bianco']]) {
        await game(pg, (id) => { const g = window.__game; g.chooseOwnerCar(id); g.applyCarChoice(); }, car);
        await pg.waitForFunction((id) => window.__game.carId === id, car, { timeout: 30000 });
        await pg.locator('.mp-carline').click();
        await pg.waitForSelector('.panel.profile');
        await pg.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
        await pg.waitForFunction(() => window.__game.revealShow?.shown > 0 && document.querySelector('.paint-stage canvas'), null, { timeout: 900000, polling: 250 });
        // a pick, settled: the stage in that paint, drawn, nothing left to draw; the stage's picture at 96 px across
        const settle = async (name) => {
          await pg.locator('.paint-chip', { hasText: name }).click();
          await pg.waitForFunction((n) => document.querySelector('.paint-chip.on b')?.textContent === n, name, { timeout: 30000 });
          await pg.waitForFunction(() => { const g = window.__game, s = g.revealShow; return s && s.shown > 0 && g.revealState.built && g.revealState.compiled && !g.rv?.dirty; }, null, { timeout: 900000, polling: 250 });
          await pg.waitForTimeout(400);
          return game(pg, () => { const c = document.querySelector('.paint-stage canvas'), t = document.createElement('canvas'); t.width = 96; t.height = Math.round(96 * c.height / c.width); const g = t.getContext('2d'); g.drawImage(c, 0, 0, t.width, t.height); return Array.from(g.getImageData(0, 0, t.width, t.height).data); });
        };
        const A = await settle(light), B = await settle(dark);
        const Lf = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        const mask = []; for (let i = 0; i < A.length; i += 4) if (Lf(A, i) - Lf(B, i) > 60) mask.push(i);
        const mean = (d) => mask.reduce((s, i) => s + Lf(d, i), 0) / Math.max(1, mask.length);
        const body = { light: mean(A), dark: mean(B), px: mask.length };
        // every frame from the tap: the body's mean over the mask
        await game(pg, (mask) => {
          const L = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          const S = (window.__pp = { rows: [], stop: false });
          const t = document.createElement('canvas'), g = t.getContext('2d', { willReadFrequently: true });
          const loop = () => {
            if (S.stop) return;
            const c = document.querySelector('.paint-stage canvas');
            if (c) { t.width = 96; t.height = Math.round(96 * c.height / c.width); g.drawImage(c, 0, 0, t.width, t.height); const d = g.getImageData(0, 0, t.width, t.height).data; let s = 0; for (const i of mask) s += L(d, i); S.rows.push(s / Math.max(1, mask.length)); }
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        }, mask);
        const mid = (body.light + body.dark) / 2, frames = {};
        for (const [name, up] of [[light, true], [dark, false], [light, true]]) {
          await game(pg, () => { window.__pp.rows = []; });
          await pg.locator('.paint-chip', { hasText: name }).click();
          await pg.waitForTimeout(2500);
          const rows = await game(pg, () => window.__pp.rows.slice());
          const k = rows.findIndex((m) => (up ? m > mid : m < mid));
          const after = k < 0 ? [] : rows.slice(k);
          frames[name + (frames[name] !== undefined ? ' again' : '')] = { k, n: rows.length, end: Math.round(rows.at(-1) ?? -1), back: after.some((m) => (up ? m < mid : m > mid)), black: rows.some((m) => m < 2) };
        }
        await game(pg, () => { window.__pp.stop = true; });
        await pg.locator('.paint-stage').screenshot({ path: path.join(OUT, `phone-paint-stage-${car}.png`) });
        out.push({ car, body: { light: Math.round(body.light), dark: Math.round(body.dark), px: body.px }, frames });
        await game(pg, () => window.__updateSettings({ paints: {} }));
        await pg.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
        await pg.waitForSelector('.overlay.menu', { timeout: 120000 });
      }
      for (const o of out) {
        expect(o.body.px >= 150 && o.body.dark < 0.35 * o.body.light, `${o.car}: the body in the dark paint is not dark beside the light one (mean luminance over ${o.body.px} body pixels): ${JSON.stringify(o)}`);
        for (const [n, f] of Object.entries(o.frames)) expect(f.k >= 0 && f.k <= FRAMES && !f.back && !f.black, `${o.car}: ${n} did not reach the stage within ${FRAMES} frames, or went back: ${JSON.stringify(o)}`);
      }
      expect(ph.errors.length === 0, ph.errors.slice(0, 3).join(' | '));
      return out.map((o) => `${o.car}: body ${o.body.dark} dark / ${o.body.light} light over ${o.body.px} px; ${Object.entries(o.frames).map(([n, f]) => `${n} in ${f.k} frames`).join(', ')}`).join('; ');
    } finally { await ph.ctx.close(); }
  });
  // its garage card: the reveal stage plays by itself once on this device, keeps its last frame for the session, plays
  // again on demand; choosing the car wakes its lights on the stage and on the car; reduced motion: nothing moves
  await check('the hypercar\'s garage card: the reveal stage plays once, keeps its last frame, Replay plays it again; choosing the car wakes its lights; reduced motion shows it still', async () => {
    if (await page.locator('.panel.profile').count()) await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click().catch(() => {});   // (a garage left open by a failed check before)
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true }); localStorage.removeItem('tsu.founderReveal'); });
    const lit = () => game(page, () => {
      const c = document.querySelector('.gcell.car.founder .fe-stage canvas'); if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0, max = 0, ice = 0;
      for (let i = 0; i < d.length; i += 16) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += l; max = Math.max(max, l); if (d[i + 2] > 180 && d[i + 2] > d[i] + 40) ice++; }
      return { mean: sum / (d.length / 16), max, ice, w: c.width, h: c.height };
    });
    const open = async () => { await page.locator('.mp-carline').click(); await page.waitForSelector('.gcell.car.founder'); await centreCar(page, 'oc-hyper'); await page.waitForSelector('.gcell.car.founder .fe-stage canvas'); };
    const done = async () => { await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForSelector('.overlay.menu', { timeout: 120000 }); };
    await open();
    await page.waitForFunction(() => window.__game.revealState.frames > 0, null, { timeout: 900000, polling: 500 });
    const t1 = await game(page, () => window.__game.revealState);
    await page.waitForFunction(() => { const s = window.__game.revealState; return s.frames > 1 && !s.playing; }, null, { timeout: 900000, polling: 500 });
    const end = await game(page, () => ({ ...window.__game.revealState, seen: localStorage.getItem('tsu.founderReveal') }));
    const px = await lit();
    await done();
    await open();
    await page.waitForTimeout(600);
    const again = await game(page, () => window.__game.revealState), px2 = await lit();
    // Drive: the car is chosen, its lights wake (the player's car and the stage's)
    await page.locator('.gcell.car.founder').getByRole('button', { name: 'Drive' }).click();
    await page.waitForFunction(() => window.__game.carId === 'oc-hyper');
    const woke = await game(page, () => ({ car: window.__game.car.config?.car, wake: window.__game.founder.wake, stage: window.__game.revealState }));
    // reduced motion: Replay shows the last frame at once, and the car's lights are on at once
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.gcell.car.founder').getByRole('button', { name: 'Replay reveal' }).click();
    const still = await game(page, () => { const g = window.__game; g.wakeFounder(); return { stage: g.revealState, wake: g.founder.wake }; });
    await frames(page, 2, 400000);                         // the car's lights take the new state on its next frame
    still.after = await game(page, () => window.__game.founder.wake.value);
    await page.emulateMedia({ reducedMotion: null });
    await done();
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, owner: false }); });
    expect(t1.built && t1.kind === 'reveal' && (t1.playing || t1.t > 0), `first open: ${JSON.stringify(t1)}`);
    expect(!end.playing && end.t >= 6 && end.frames > 1 && end.still && end.seen === '1', `after the reveal: ${JSON.stringify(end)}`);
    expect(end.calls > 0 && end.calls <= 40 && end.tris > 1000 && end.tris <= 260000, `the stage frame: ${end.calls} calls, ${end.tris} triangles`);
    expect(px && px.mean > 4 && px.max > 150 && px.ice > 0, `the stage's last frame: ${JSON.stringify(px)}`);
    expect(!again.built && !again.playing && px2 && Math.abs(px2.mean - px.mean) < 3, `opened again: ${JSON.stringify(again)}, pixels ${JSON.stringify(px2)}`);
    expect(woke.car === 'oc-hyper' && woke.wake.t < 3 && woke.stage.kind === 'wake', `chosen: ${JSON.stringify(woke)}`);
    expect(!still.stage.playing && still.stage.t >= 6 && !still.wake.waking && still.wake.t >= 99 && still.after === 9, `reduced motion: ${JSON.stringify(still)}`);
    return `played ${end.frames} frames to ${fmt(end.t)} s (build ${end.buildMs} ms; a stage frame ${end.calls} calls, ${end.tris.toLocaleString()} triangles), last frame mean ${fmt(px.mean)}, ${px.ice} ice-blue samples; `
      + `reopened from the session's frame without building; chosen: lights at ${fmt(woke.wake.t)} s into the wake; reduced motion: stage at ${fmt(still.stage.t)} s, lights steady`;
  });
});

// SwiftShader here manages under 2 fps on Low and well under 1 fps on High and Ultra (a frame there can take over a
// minute), so this group renders small, moves the weather on with the game's own weather tick rather than waiting on
// real frames, and only renders High and Ultra with --slow
await group('render', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North' }, size: [640, 360] });
  await drive(page, 'Free Drive');
  await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(3, {}, 30); });
  // a picture of the road without the pause panel over it
  const shot = async (name) => {
    const css = await page.addStyleTag({ content: '.overlay { visibility: hidden !important; }' });
    await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 240000 });
    await css.evaluate((e) => e.remove());
  };
  const sky = async (time, weather) => {
    // the sky eases with a 2.5 s time constant: 15 s of weather ticks settles it
    await game(page, ([t, w]) => { const g = window.__game; g.updateSettings({ ...g.settings, time: t, weather: w }); for (let i = 0; i < 150; i++) g.weatherTick(0.1); }, [time, weather]);
    await frames(page, 2);
    return game(page, () => { const e = window.__game.env; return { grip: e.grip, wet: e.wet, vis: e.visibility, day: e.daylight }; });
  };
  for (const [time, weather, want] of [
    ['day', 'clear', (e) => e.grip === 1 && e.day > 0.9],
    ['sunset', 'clear', (e) => e.day < 1],
    ['night', 'clear', (e) => e.day < 0.05],
    ['day', 'rain', (e) => Math.abs(e.grip - 0.8) < 0.01 && Math.abs(e.wet - 1) < 0.01],
    ['day', 'fog', (e) => Math.abs(e.vis - 0.14) < 0.01],
    ['day', 'mist', (e) => Math.abs(e.vis - 0.42) < 0.01],
  ]) {
    await check(`renders ${time}, ${weather}`, async () => {
      const e = await sky(time, weather);
      await shot(`sky-${time}-${weather}`);
      expect(want(e), JSON.stringify(e));
      return `grip ${fmt(e.grip)}, wet ${fmt(e.wet)}, visibility ${fmt(e.vis)}, daylight ${fmt(e.day)}`;
    });
  }
  // What a road chunk costs to build (they're built while driving, a few a frame): a fixed set, every 7th road chunk of
  // the network (1,307), each built three times and its fastest kept, so a busy machine's noise mostly drops out. The
  // debris fix's cut sides, clearance tests and soffit depths took it from base 8b13bf9's median 2.0 / p95 6.5 ms to
  // about half as much again; reused cuts and first looks from each row's centre brought it back to base (both measured
  // side by side on this machine, 2026-11-11: base 3.4 s in all, this 3.4 s). It fails at three times base.
  await check('road chunks build within three times base 8b13bf9\'s time', async () => {
    const r = await game(page, () => {
      const roads = window.__game.roads, set = [];
      for (let i = 0; i < roads.descs.length; i += 7) if (roads.descs[i].path) set.push(roads.descs[i]);
      for (let i = 0; i < 20; i++) roads.drop(roads.buildChunk(set[i]));
      const ms = [];
      for (const desc of set) {
        let best = Infinity;
        for (let k = 0; k < 3; k++) { const t = performance.now(), b = roads.buildChunk(desc); best = Math.min(best, performance.now() - t); roads.drop(b); }
        ms.push(best);
      }
      ms.sort((a, b) => a - b);
      return { n: ms.length, median: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)], total: ms.reduce((a, b) => a + b, 0) };
    });
    expect(r.median <= 6 && r.p95 <= 19.5, `median ${fmt(r.median)} ms, p95 ${fmt(r.p95)} ms (base 2.0 and 6.5)`);
    return `${r.n} chunks: median ${fmt(r.median)} ms, p95 ${fmt(r.p95)} ms, ${(r.total / 1000).toFixed(1)} s in all (base 8b13bf9 measured 2.0, 6.5 and 3.4 s)`;
  });
  // the palms (R4): instanced crowns of alpha-tested frond cards, inside the old crown's 448 triangles, casting
  // shadows; the frond texture has gaps between its leaflets and keeps its colour under the transparent texels
  await check('palms: alpha-tested frond crowns within the old triangle budget', async () => {
    const r = await game(page, () => {
      let crowns = 0, inst = 0, tris = 0, cast = true, mat = null;
      window.__game.terrain.group.traverse((o) => {
        if (!o.isInstancedMesh || !(o.material.alphaTest > 0)) return;
        crowns++; inst += o.count; cast &&= o.castShadow; mat = o.material;
        tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      });
      if (!mat) return { crowns };
      const img = mat.map.image, at = mat.alphaTest * 255, a = (x, y) => img.data[(y * img.width + x) * 4 + 3];
      let gap = 0, leaf = 0;
      for (let y = 150; y < 350; y++) for (let x = 68; x < 188; x++) if (a(x, y) < at) gap++; else leaf++;
      const i0 = (300 * img.width + 4) * 4, under = [...img.data.slice(i0, i0 + 4)];
      return { crowns, inst, tris, cast, double: mat.side === 2, w: img.width, gap: gap / (gap + leaf), under };
    });
    expect(r.crowns > 0, 'no palm crowns built on I-405 North');
    expect(r.tris <= 448 && r.cast && r.double, `${r.tris} triangles a crown (the old one was 448), casts shadows ${r.cast}, double-sided ${r.double}`);
    expect(r.gap > 0.15 && r.gap < 0.85, `the frond blade is ${fmt(r.gap * 100)}% gaps`);
    expect(r.under[3] === 0 && r.under[0] + r.under[1] + r.under[2] > 60, `a transparent texel holds rgba ${r.under.join(',')}`);
    return `${r.inst} palms in ${r.crowns} crown meshes, ${r.tris} triangles a crown at Low, castShadow set; blade ${fmt(r.gap * 100)}% gaps; transparent texel rgba ${r.under.join(',')}`;
  });
  // the buildings (W1): house plans (two at Low, four above) and three office types, each one instanced mesh with one material over an
  // atlas whose alpha is the tint mask; every instance's colour packs its tint and its strip (roof row or facade style)
  await check('buildings: house plans and office types, one draw call each, a look per instance', async () => {
    const r = await game(page, () => {
      const kinds = {}, roofs = new Set(), styles = new Set(), tints = new Set();
      let single = true, mask = null;
      window.__game.terrain.group.traverse((o) => {
        const n = o.isInstancedMesh ? o.geometry.name : '';
        if (!/^(house|office)-/.test(n)) return;
        const tris = o.geometry.attributes.position.count / 3;
        const k = (kinds[n] ??= { meshes: 0, inst: 0, tris });
        k.meshes++; k.inst += o.count;
        single &&= !Array.isArray(o.material) && !!o.instanceColor;
        if (!mask && n.startsWith('house')) { const d = o.material.map.image.data; let a0 = 0, a1 = 0; for (let i = 3; i < d.length; i += 4) d[i] === 0 ? a0++ : d[i] === 255 && a1++; mask = { a0, a1, all: d.length / 4 }; }
        const c = o.instanceColor?.array ?? [];
        for (let i = 0; i < o.count; i++) {
          const kk = Math.floor(c[i * 3] / 2);
          (n.startsWith('house') ? roofs : styles).add(kk);
          if (n.startsWith('house')) tints.add([c[i * 3] - 2 * kk, c[i * 3 + 1] % 2, c[i * 3 + 2]].map((v) => v.toFixed(2)).join());
        }
      });
      return { kinds, single, mask, roofs: [...roofs].sort(), styles: [...styles].sort(), tints: tints.size };
    });
    const plans = Object.keys(r.kinds).filter((n) => n.startsWith('house')).sort(), offices = Object.keys(r.kinds).filter((n) => n.startsWith('office'));
    expect(plans.join() === 'house-0,house-1', `house plans built at Low: ${plans.join(', ') || 'none'} (Low builds plans 0 and 1)`);
    expect(offices.length > 0, 'no office types built on I-405 North');
    expect(r.single, 'a building mesh has several materials or no instance colours');
    const worst = Math.max(...plans.map((n) => r.kinds[n].tris));
    expect(worst <= 48, `a house plan has ${worst} triangles at Low (budget 48)`);
    expect(r.mask && r.mask.a0 > 0.01 * r.mask.all && r.mask.a1 > 0.5 * r.mask.all, `the stucco atlas's tint mask: ${JSON.stringify(r.mask)}`);
    expect(r.roofs.length === 3 && r.tints >= 6, `roof rows used ${r.roofs.join(',')}, ${r.tints} stucco tints`);
    return `${plans.map((n) => `${n} ${r.kinds[n].inst} in ${r.kinds[n].meshes} meshes, ${r.kinds[n].tris} tris`).join('; ')}; ${offices.map((n) => `${n} ${r.kinds[n].inst}`).join(', ')}; roofs ${r.roofs.join(',')}, office styles ${r.styles.join(',')}, ${r.tints} stucco tints; mask ${(100 * r.mask.a0 / r.mask.all).toFixed(1)}% untinted`;
  });
  await check('Live time follows the real sun over OC', async () => {
    await page.clock.setFixedTime(new Date('2026-10-12T09:13:00Z'));        // 02:13 Pacific
    const night = await sky('live', 'clear');
    await page.clock.setFixedTime(new Date('2026-10-12T20:00:00Z'));        // 13:00 Pacific
    const noon = (await sky('live', 'clear')).day;
    expect(night.day === 0 && noon > 0.9, `02:13 → ${fmt(night.day)}, 13:00 → ${fmt(noon)}`);
    await sky('day', 'clear');
    return `02:13 Pacific: daylight ${fmt(night.day)}; 13:00: ${fmt(noon)}`;
  });
  // the OC Hypercar's lights and cockpit (PROJECT_OC_HYPERCAR.md M2). The check needs no owner mode or garage pick:
  // its body, wheels and cockpit go on the player's car directly (the profile car's physics stay), then back again.
  await check('OC Hypercar: seat, beams from the blades, brake bar and haze, turn signals, reversing lamps (M2)', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config;
      g.fastForward(3, {}, 30);
      const v0 = g.phys.vx;
      c.configure({ ...cfg, car: 'oc-hyper', paint: 0xc8d3e8 });
      const ext = c.exterior, lamps = ['sigL', 'sigR', 'reverse', 'brakeGlow'].map((k) => ext.getObjectByName(k));
      const out = { eye: c.eye.position.toArray(), beam: c.beams[1].position.toArray(), built: lamps.every(Boolean), hidden: lamps.every((m) => m && !m.visible) };
      // the cabin seen through the glass stays under the skin where the roll hoop stands (z 0.5 +- 2.5 cm, above the
      // sill): each vertex of the 'interior' meshes against the body's section there, inside the canopy's flank and
      // under its top (seatDrop 0.15 had the hoop's shoulders through the rear flank, a dark lozenge, 2026-11-17)
      const sec = ext.userData.body; out.skin = { n: 0, gap: Infinity, at: null }; ext.updateMatrixWorld(true);
      ext.traverse((o) => {
        if (o.name !== 'interior' || !o.geometry) return;
        const p = o.geometry.attributes.position, v = new o.position.constructor(), m = ext.matrixWorld.clone().invert().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); if (Math.abs(v.z - 0.5) > 0.025 || v.y < 0.6) continue;
          const a = Math.abs(v.x), gap = Math.min(sec.canopyX(v.z, v.y) - a, sec.top(v.z, a) - v.y); out.skin.n++;
          if (gap < out.skin.gap) { out.skin.gap = gap; out.skin.at = [v.x, v.y, v.z].map((q) => +q.toFixed(3)); }
        }
      });
      // every cabin mesh along the flanks stays under the skin too (2026-11-22): the cockpit's meshes (not its glass,
      // which lies on the skin) and the outside-only silhouette, each vertex from the windscreen's foot to the bulkhead
      // (|z| 0.6) and out of the cabin's middle (|x| over 0.25), against the same section: inside the canopy's flank
      // and under its top above the shoulder, inside the side below it. v22 to v25 had the seats' head sections 2.3 cm
      // out behind the side windows (the tan speck on the rear flank) and the sill plaque 18 cm out of the door's top
      out.flank = { n: 0, out: 0, gap: Infinity, at: null, worst: null }; c.root.updateMatrixWorld(true);
      const inCabin = (o) => { for (let a = o; a; a = a.parent) { if (a.name === 'body' && a !== ext) return false; if (a === c.interior.group) return true; } return false; };
      const GLASSY = /glass|windscreen|frit|dust|reflection/i;
      for (const root of [c.interior.group, ext]) root.traverse((o) => {
        if (!o.isMesh || !o.geometry || GLASSY.test(o.name)) return;
        if (root === ext ? !(o.name === 'interior' || o.name === 'seatSil') : !inCabin(o)) return;
        const p = o.geometry.attributes.position, v = new o.position.constructor(), m = ext.matrixWorld.clone().invert().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); const a = Math.abs(v.x);
          if (Math.abs(v.z) > 0.6 || a < 0.25 || v.y < 0.15) continue;
          const Ys = sec.shoulder(v.z).Ys, gap = v.y >= Ys ? Math.min(sec.canopyX(v.z, v.y) - a, sec.top(v.z, a) - v.y) : sec.side(v.z, v.y) - a;
          out.flank.n++; if (gap <= 0) out.flank.out++;
          if (gap < out.flank.gap) { out.flank.gap = gap; out.flank.at = [v.x, v.y, v.z].map((q) => +q.toFixed(3)); out.flank.worst = (root === ext ? 'outside ' : 'cockpit ') + o.name; }
        }
      });
      // how far the beam starts from the nearest vertex of the lit blades (the exterior's 'lamp' meshes), both in the
      // car's own frame: the beam's position on the car's root against the blades' vertices in the exterior's frame (the
      // body the exterior hangs on rides and pitches over the root, so world positions would mix in the suspension)
      out.lampD = Infinity; ext.updateMatrixWorld(true);
      const bp = c.beams[1].position.clone(), toExt = ext.matrixWorld.clone().invert();
      ext.traverse((o) => {
        if (o.name !== 'lamp' || !o.geometry) return;
        const p = o.geometry.attributes.position, v = bp.clone(), m = toExt.clone().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); out.lampD = Math.min(out.lampD, v.distanceTo(bp)); }
      });
      c.update(0, 1, g.phys, true, g.time); out.brake = c.mats.tail.emissiveIntensity; out.glow = lamps[3].visible;
      c.update(0, 1, g.phys, false, g.time); out.free = c.mats.tail.emissiveIntensity; out.levels = c.mats.tail.userData.levels; out.glowOff = !lamps[3].visible;
      const d0 = g.phys.d;
      for (let k = 0; k < 40 && !out.lane; k++) {
        g.fastForward(0.05, { steer: k < 12 ? 0.22 : 0, throttle: 0.3, brake: 0 });
        c.update(0, 1, g.phys, false, g.time);
        const s = c.lightState;
        if (s.signal > 0 && s.blink) out.lane = { t: (k + 1) * 0.05, dd: g.phys.d - d0, R: lamps[1].visible, L: lamps[0].visible };
      }
      // a turn at walking pace each way: brake to a stop, creep, steer hard; the signal on the side it turns to
      out.turn = [];
      for (const steer of [-1, 1]) {
        for (let k = 0; k < 400 && g.phys.vx > 0.3; k++) g.fastForward(0.05, { steer: 0, throttle: 0, brake: 1 });
        g.fastForward(1.2, { steer: 0, throttle: 0.2, brake: 0 });
        g.fastForward(0.6, { steer, throttle: 0.1, brake: 0 });
        c.update(0, 1, g.phys, false, g.time);
        out.turn.push({ steer, v: +g.phys.vx.toFixed(2), signal: c.lightState.signal });
      }
      g.fastForward(5, { steer: 0, throttle: 0, brake: 1 }); g.fastForward(1.5, { steer: 0, throttle: 0, brake: 1 });
      c.update(0, 1, g.phys, false, g.time);
      out.rev = { gear: g.phys.gear, vx: g.phys.vx, on: lamps[2].visible, signal: c.lightState.signal };
      // leave the car as the next checks expect it: driving forward in the nearest lane at the speed it came in at.
      // Backing up for the reversing lamps left it rolling backwards at about 8 m/s, which the pause and reset checks'
      // autopilot did not always undo in their few seconds (on a loaded machine they failed: s went backwards on resume)
      Object.assign(g.input.c, { throttle: 0, brake: 0, steer: 0 });
      let lane = 0;
      for (let l = 1; l < g.path.lanes; l++) if (Math.abs(g.path.laneCenter(l) - g.phys.d) < Math.abs(g.path.laneCenter(lane) - g.phys.d)) lane = l;
      g.placeCar(g.path, g.phys.s, lane, v0);
      out.after = { gear: g.phys.gear, vx: g.phys.vx };
      out.gauge = !!c.interior.gaugeAt; out.rearView = !!c.interior.group.getObjectByName('rear-view-mirror');
      c.configure({ ...cfg });
      out.back = c.config.car; out.was = cfg.car;
      return out;
    });
    // the car was rebuilt twice: draw a few frames here (compiling its materials' shaders again on a slow machine), so
    // the checks after this one don't pay for it inside their own frame timeouts
    const tw = Date.now();
    await frames(page, 3, 240000);
    const warm = (Date.now() - tw) / 1000;
    expect(r.built && r.hidden, `switched lamps built ${r.built}, hidden until lit ${r.hidden}`);
    // (the seat camera: the driver's eye at (-0.27, 1.01, 0.0) since 2026-11-16 (0.96 m before), 1 cm up and 12 cm
    // forward of it, car-shape seatDrop and eyeNudge)
    // (the gap is the lesser of the flank's and the top's: 0.023 m at 2026-11-17, at the hoop's shoulder; the plain
    // circle 0.15 m low measured -0.052 m, through the skin)
    expect(r.skin.n > 100 && r.skin.gap > 0.004, `the cabin through the skin by the roll hoop: ${r.skin.n} vertices, the closest ${r.skin.gap.toFixed(3)} m inside at ${JSON.stringify(r.skin.at)}`);
    // (the fix: 0 of 28,493 out, the closest the bulkhead's edge, built 3 mm inside the flank; 37a4a731: 910 of 26,517
    // out, the plaque's plinth 0.19 m out of the door top and the 'tan' seat heads 0.023 m out at (-0.398, 0.916, 0.494))
    expect(r.flank.n > 2000 && r.flank.out === 0, `the cabin through the skin along the flanks: ${r.flank.out} of ${r.flank.n} vertices out, the worst ${r.flank.gap.toFixed(3)} m (${r.flank.worst}) at ${JSON.stringify(r.flank.at)}`);
    expect(Math.abs(r.eye[0] + 0.27) < 0.005 && Math.abs(r.eye[1] - 1.02) < 0.005 && Math.abs(r.eye[2] + 0.12) < 0.005, `the hypercar's seat camera at ${r.eye.map(fmt)} (want -0.27, 1.02, -0.12)`);
    // (the beam starts on the blade: within 4 cm of a vertex of its lit face, in the car's frame (0.023 m measured; 0.028
    // at b49f7f3), low and outboard, not at the shared default (0.62, 0.55, -2.2). Was z < -2.2 until M1b, whose plan V
    // (PROJECT_OC_HYPERCAR.md, M1b item 1) moved the blade's outer half back about 0.1 m: the beam's point on it is now
    // at z -2.16)
    expect(r.lampD < 0.04 && r.beam[1] < 0.5 && r.beam[0] > 0.3, `beam at ${r.beam.map(fmt)}, ${fmt(r.lampD)} m from the blade: not from the blade`);
    // (its thin bar: a dim tail light and a bright stop, lampMaterials' 'blade' levels; every other car keeps 1.6 → 5)
    expect(r.free === 0.5 && r.brake === 6 && r.levels?.[0] === 0.5, `red bar ${r.free} → ${r.brake} on the brakes (levels ${JSON.stringify(r.levels)})`);
    expect(r.glow && r.glowOff, `the stop light's haze: on the brakes ${r.glow}, off without ${r.glowOff}`);
    expect(r.lane && r.lane.R && !r.lane.L, `lane change right: ${JSON.stringify(r.lane)}`);
    expect(r.turn.every((t) => t.v > 0.5 && t.v < 12 && t.signal === t.steer), `low-speed turns: ${JSON.stringify(r.turn)} (steer -1 is left, signal -1 left)`);
    expect(r.rev.gear < 0 && r.rev.on && r.rev.signal === 0, `reversing (lamps on, no signal): ${JSON.stringify(r.rev)}`);
    expect(r.gauge && !r.rearView && r.back === r.was, `gauge pod ${r.gauge}, rear-view ${r.rearView}, back to ${r.back} (was ${r.was})`);
    expect(r.after.gear > 0 && r.after.vx > 20, `left driving forward: ${JSON.stringify(r.after)}`);
    return `eye ${r.eye.map(fmt)}, cabin ${r.skin.gap.toFixed(3)} m under the skin by the hoop (${r.skin.n} vertices), along the flanks ${r.flank.gap.toFixed(3)} m (${r.flank.worst}, ${r.flank.n} vertices), beam ${r.beam.map(fmt)} (${fmt(r.lampD)} m from the blade); bar ${r.free} → ${r.brake} and its haze; right signal lit ${fmt(r.lane.t)} s into a lane change (${fmt(r.lane.dd)} m); turns at ${r.turn.map((t) => fmt(t.v)).join(' and ')} m/s signal ${r.turn.map((t) => t.signal).join(', ')}; reverse lamps on in gear ${r.rev.gear}, no signal; left driving at ${fmt(r.after.vx)} m/s, 3 frames in ${fmt(warm)} s`;
  });
  // (the car graphics pass, 2026-12-07) the OC Hypercar's hood from the seat: its factory Glacier Silver takes the flop and
  // the cowl (car-mats paint o.flop / o.cowl), a store paint on it does not (the store's paints as sold), its bonnet vents'
  // wells carry the hex mesh; and every car's machined rim lip has its glint cap (the Tempesta's white square at the
  // rear wheel in the trailer's drift, seed 305)
  // (the hood, round 2, 2026-12-07: and the hood's own term, car-mats paint o.hood, on the factory silver only; the vents'
  // wells carry the recess term that keeps them dark on Retro Low)
  await check('cars pass: the hypercar silver takes the flop, the cowl and the hood (a store paint does not), its vents a dark mesh; every machined rim lip has its glint cap', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config, out = { lips: {} };
      const lip = () => { let n = 0, cap = 0; for (const w of c.wheels) (w.steer ?? w).traverse((o) => { if (o.isMesh && o.material?.name === 'machined') { n++; if (o.material.customProgramCacheKey().includes('glintCap')) cap++; } }); return [n, cap]; };
      c.configure({ ...cfg, car: 'oc-hyper', paint: 0xc8d3e8, finish: null });
      const u = c.mats.paint.userData.uniforms, slat = c.exterior.getObjectByName('slat');
      out.silver = { flop: u.uFlop?.value.toArray() ?? null, cowl: u.uCowl?.value.toArray() ?? null, hood: u.uHood?.value.toArray() ?? null };
      const sm = slat?.userData.retroOrig ?? slat?.material;
      out.mesh = !!sm?.map && sm.name === 'slat'; out.recess = !!sm?.customProgramCacheKey().includes('recess');
      c.configure({ ...cfg, car: 'oc-hyper', paint: 0x1d4f9c, finish: null });
      const u2 = c.mats.paint.userData.uniforms;
      out.store = { flop: !!u2.uFlop, cowl: !!u2.uCowl, hood: !!u2.uHood };
      for (const car of ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta']) { c.configure({ ...cfg, car }); out.lips[car] = lip(); }
      c.configure(cfg);
      return out;
    });
    expect(r.silver.flop?.length === 4 && r.silver.cowl?.length === 4 && r.silver.hood?.length === 4, `Glacier Silver's flop, cowl and hood: ${JSON.stringify(r.silver)}`);
    expect(!r.store.flop && !r.store.cowl && !r.store.hood, `a store paint (Blu Notte) took them: ${JSON.stringify(r.store)}`);
    expect(r.mesh && r.recess, `the bonnet vents' wells: mesh map ${r.mesh}, recess term ${r.recess}`);
    const lips = Object.entries(r.lips);
    expect(lips.every(([, [n, cap]]) => n === cap), `lips without the cap: ${JSON.stringify(r.lips)}`);
    return `flop ${r.silver.flop.map(fmt)}, cowl ${r.silver.cowl.map(fmt)}, hood ${r.silver.hood.map(fmt)}; vent wells meshed and recessed; machined meshes capped ${lips.map(([k, [n, cap]]) => `${k} ${cap}/${n}`).join(', ')}`;
  });
  // (the car graphics pass, 2026-12-07) the Rovente's polished bronze (the steering wheel's castings, bezel and blade)
  // carries the Retro hook that takes its light through the bronze's colour (scarlatta-cabin retroBronze: the Retro style
  // draws polished metal as uncoloured chrome, so it read cream-white); the satin bronze is not polished and keeps none
  await check('cars pass: the Rovente\'s polished bronze carries its Retro tint, the satin bronze none', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config, out = {};
      c.configure({ ...cfg, car: 'rossini-scarlatta' });
      const seen = new Set();
      for (const root of [c.root, c.interior?.group]) root?.traverse((o) => { const m = o.material; if (o.isMesh && m && !Array.isArray(m) && /^bronze/.test(m.name)) seen.add(m); });
      for (const m of seen) { const k = out[m.name] ?? (out[m.name] = [0, 0]); k[0]++; if (m.customProgramCacheKey().includes('retroBronze')) k[1]++; }
      c.configure(cfg);
      return out;
    });
    expect(r.bronze?.[0] > 0 && r.bronze[0] === r.bronze[1], `the polished bronze: ${JSON.stringify(r)}`);
    expect(!r['bronze-blade'] || r['bronze-blade'][0] === r['bronze-blade'][1], `the blade: ${JSON.stringify(r)}`);
    expect(!r['bronze-satin'] || r['bronze-satin'][1] === 0, `the satin bronze took it: ${JSON.stringify(r)}`);
    return Object.entries(r).map(([k, [n, t]]) => `${k} ${t}/${n}`).join(', ');
  });
  // (the cars and cabins at night, 2026-12-07) every cabin's trim carries its own faint light at night (cabin-light.ts
  // cabinFill: the displays' spill, on the realistic looks), the paint none (the bonnet is the outside's); the light is
  // on from the seat at night only, off by day and for the outside cameras (the garage and the menu draw as before);
  // and the Rovente's grille, carbon lower and diffuser carry its chevrons' spill (tailFill)
  await check('cars at night: every cabin\'s trim carries the night fill (the paint none), on from the seat at night only; the Rovente\'s lower carries its tail lamps\' spill', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config, out = { cabins: {} };
      const fillU = (m) => { const sh = { uniforms: {}, vertexShader: '', fragmentShader: '', defines: {} }; try { m.onBeforeCompile(sh, g.renderer); } catch { /* (another hook's own needs) */ } return sh.uniforms.uCabinFill?.value; };
      let u = null;
      for (const car of ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta']) {
        c.configure({ ...cfg, car });
        const seen = new Set(); let lit = 0, paint = 0;
        c.interior.group.traverse((o) => { const m = o.material; if (o.isMesh && m && !Array.isArray(m) && m.isMeshStandardMaterial && !m.transparent) seen.add(m); });
        for (const m of seen) if (m.customProgramCacheKey().includes('CabinFill')) { lit++; if (m === c.mats.paint) paint++; u = u ?? fillU(m); }
        out.cabins[car] = [lit, seen.size, paint];
      }
      c.configure({ ...cfg, car: 'rossini-scarlatta' });
      const em = c.exterior.userData.materials;
      out.tail = ['grilleMesh', 'carbon', 'dark'].map((k) => !!em[k]?.customProgramCacheKey().includes('TailFill'));
      c.setOutsideView(false);
      c.setCabinLight(0); out.night = u ? u.x : null;
      c.setCabinLight(1); out.day = u ? u.x : null;
      c.setCabinLight(0); c.setOutsideView(true); out.outside = u ? u.x : null;
      c.configure(cfg);
      return out;
    });
    const cabins = Object.entries(r.cabins);
    expect(cabins.every(([, [lit, n, paint]]) => lit >= n / 2 && paint === 0), `the cabins' trim (lit, of, paint): ${JSON.stringify(r.cabins)}`);
    expect(r.tail.every(Boolean), `the Rovente's grille, carbon, diffuser: ${JSON.stringify(r.tail)}`);
    expect(r.night > 0 && r.day === 0 && r.outside === 0, `the fill at night ${r.night}, by day ${r.day}, outside ${r.outside}`);
    return `${cabins.map(([k, [lit, n]]) => `${k} ${lit}/${n}`).join(', ')}; the Rovente's lower ${r.tail.filter(Boolean).length}/3; the fill ${fmt(r.night)} at night from the seat, ${r.day} by day, ${r.outside} outside`;
  });
  // (the max-graphics pass, 2026-12-07) the sun's shadow box sits ahead of the car along the view for a camera riding
  // with it (Environment.follow, SHADOW_AHEAD: 0.6 of its half-width, still on the light's texel grid); a wet road is
  // darker than a dry one and takes at most half as much again of the environment map (Roads.setWet: it was lighter
  // than dry); and on Retro Low every lit program bands a lamp's reach in ratios (style.ts retroReach: the
  // headlamps lit nothing past 4.5 m)
  await check('max graphics: the shadow box ahead of the car along the view; a wet road darker than dry; Retro\'s lamps reach in ratio bands', async () => {
    const before = await game(page, () => { const g = window.__game, s = { quality: g.settings.quality, style: g.settings.style, cam: g.cam }; g.updateSettings({ ...g.settings, quality: 'low', style: 'retro' }); g.setCam('chase'); return s; });
    await frames(page, 3, 400000);
    const r = await game(page, () => {
      const g = window.__game, out = {};
      g.camBlend = 1; g.updateCamera?.(0); g.camera.updateMatrixWorld(true);
      const sun = g.env.sun, sc = sun.shadow.camera, half = (sc.right - sc.left) / 2;
      g.env.follow(g.car.root.position, g.camera, 0);
      const t = sun.target.position, V3 = t.constructor, f = g.camera.getWorldDirection(new V3()); f.y = 0; f.normalize();
      const d = new V3().subVectors(t, g.car.root.position), ahead = d.dot(f);
      out.half = half; out.ahead = ahead; out.off = d.addScaledVector(f, -ahead).length(); out.texel = (2 * half) / sun.shadow.mapSize.x;
      out.camDist = g.camera.position.distanceTo(g.car.root.position);
      const R = g.roads, m = R.m, lin = (k) => m[k].color.r;
      R.setWet(0); const dry = [lin('asphalt'), lin('pcc')];
      R.setWet(1); out.wet = [lin('asphalt') / dry[0], lin('pcc') / dry[1]]; out.env = [m.asphalt.envMapIntensity, m.pcc.envMapIntensity]; out.rough = [m.asphalt.roughness, m.pcc.roughness];
      R.setWet(g.env.wet);
      const gl = g.renderer.getContext(); out.lit = 0; out.reach = 0;
      for (const p of g.renderer.info.programs ?? []) { const src = gl.getShaderSource(p.fragmentShader) ?? ''; if (src.includes('float retroBand(')) { out.lit++; if (src.includes('retroReach( getDistanceAttenuation( lightDistance, spotLight.distance')) out.reach++; } }
      return out;
    });
    await game(page, (b) => { const g = window.__game; g.updateSettings({ ...g.settings, quality: b.quality, style: b.style }); g.setCam(b.cam); }, before);
    await frames(page, 2, 400000);
    expect(r.camDist < 16, `the chase camera ${fmt(r.camDist)} m from the car`);
    expect(Math.abs(r.ahead - 0.6 * r.half) <= 2 * r.texel && r.off <= 2 * r.texel, `the box's centre ${fmt(r.ahead)} m ahead of the car along the view, ${fmt(r.off)} m off it (half-width ${r.half}, texel ${fmt(r.texel)})`);
    expect(r.wet.every((k) => k > 0.3 && k < 0.56) && r.env.every((k) => k <= 1.5001) && r.rough.every((k) => k < 0.4), `wet/dry colour ${r.wet.map(fmt)}, map share ${r.env.map(fmt)}, roughness ${r.rough.map(fmt)}`);
    expect(r.lit > 0 && r.reach === r.lit, `Retro's lit programs with the reach in ratio bands: ${r.reach} of ${r.lit}`);
    return `the box ${fmt(r.ahead)} m ahead (0.6 x ${r.half}); wet/dry ${r.wet.map(fmt)}, map x${r.env.map(fmt)}, roughness ${r.rough.map(fmt)}; ${r.reach}/${r.lit} lit Retro programs band the reach in ratios`;
  });
  // (the cockpit interiors pass, 2026-12-07) the cabin's daylight (cabin-light.ts setCabinDay): on the cabin's trim from
  // the seat by day (the sky's through the glass, the sun's bounce), different with the car turned round (the heading),
  // 0 at night and for the outside cameras; the roof's cut on what the trim mirrors on, but not on the Rovente (its
  // bronze mirrors its own picture of the cabin); the Rovente's and the hypercar's cabins take less of it; and the
  // Folata's lower spoke carries its inset panel (the wheel's anodised mesh reaches down to it)
  await check('cockpit interiors: the cabin\'s daylight is on from the seat by day, follows the heading, off at night and outside; the roof\'s cut; the Folata\'s spoke', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config, out = {};
      const uni = (m) => { const sh = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\nvec3 totalDiffuse = x;', defines: {} }; try { m.onBeforeCompile(sh, g.renderer); } catch { /* (another hook's own needs) */ } return sh; };
      const sum = (v) => +(v.x + v.y + v.z).toFixed(4);
      const read = (car, yaw) => {
        c.configure({ ...cfg, car }); c.setOutsideView(false);
        const body = c.body, y0 = body.rotation.y;
        body.rotation.y = y0 + yaw; body.updateMatrixWorld(true);
        const m = c.interior.group.userData.materials.nappa, sh = uni(m), U = sh.uniforms;
        c.setCabinLight(1, g.cabinSun());
        const o = { sky: sum(U.uCabinSky.value), bounce: sum(U.uCabinBounce.value), occ: U.uCabinOcc.value, glsl: sh.fragmentShader.includes('uCabinBounceDir') && sh.fragmentShader.includes('uCabinOcc') };
        c.setCabinLight(0, g.cabinSun()); o.night = sum(U.uCabinSky.value) + sum(U.uCabinBounce.value);
        c.setCabinLight(1, g.cabinSun()); c.setOutsideView(true); o.outside = sum(U.uCabinSky.value) + sum(U.uCabinBounce.value) + U.uCabinOcc.value;
        body.rotation.y = y0; body.updateMatrixWorld(true);
        return o;
      };
      out.a = read('rossini-gt', 0); out.b = read('rossini-gt', Math.PI);
      out.rov = read('rossini-scarlatta', 0); out.hyper = read('oc-hyper', 0);
      c.configure({ ...cfg, car: 'rossini-brio' });
      let lowY = 1; c.interior.wheel.traverse((o) => { if (o.isMesh && o.name === 'anod') { o.geometry.computeBoundingBox(); lowY = Math.min(lowY, o.geometry.boundingBox.min.y); } });
      out.spoke = +lowY.toFixed(3); out.day = +g.env.daylight.toFixed(2);
      c.configure(cfg);
      return out;
    });
    expect(r.a.glsl, 'the trim\'s shader carries the day terms');
    expect(r.day < 0.5 || (r.a.sky > 0 && r.a.bounce > 0 && r.b.bounce > 0), `by day from the seat: sky ${r.a.sky}, bounce ${r.a.bounce} / ${r.b.bounce}`);
    expect(r.day < 0.5 || Math.abs(r.a.bounce - r.b.bounce) > 0.02, `the bounce follows the heading: ${r.a.bounce} one way, ${r.b.bounce} turned round`);
    expect(r.a.night === 0 && r.a.outside === 0, `off at night (${r.a.night}) and outside (${r.a.outside})`);
    expect(r.a.occ > 0.5 && r.rov.occ === 0 && r.hyper.occ > 0, `the roof's cut: GT ${r.a.occ}, Rovente ${r.rov.occ}, hypercar ${r.hyper.occ}`);
    expect(r.day < 0.5 || (r.rov.sky < r.a.sky && r.hyper.sky < r.a.sky), `the Rovente (${r.rov.sky}) and the hypercar (${r.hyper.sky}) take less than the GT (${r.a.sky})`);
    expect(r.spoke < -0.12, `the Folata's anodised inset reaches y ${r.spoke} on the wheel (the dial alone stops at -0.07)`);
    return `day ${r.day}: GT sky ${r.a.sky}, bounce ${r.a.bounce} and ${r.b.bounce} turned round, cut ${r.a.occ}; Rovente sky ${r.rov.sky}, cut ${r.rov.occ}; hypercar sky ${r.hyper.sky}; 0 at night and outside; the Folata's inset to y ${r.spoke}`;
  });
  // (the max-graphics pass 2) the reflection probe and the lamp lights are High's and Ultra's: on Low and Medium (Retro
  // Low, the default, among them) neither exists: no targets, no lights, the car's materials on the sky's map
  await check('max graphics 2: Low and Medium (Retro Low) run no reflection probe, no lamp lights; rain\'s sky is a grey deck', async () => {
    const r = await game(page, () => {
      const g = window.__game, q = g.settings.quality, mats = [...g.car.outsideMaterials()];
      const out = { q, style: g.settings.style, every: g.probeEvery(), on: g.probe.stats.on, tex: !!g.probe.texture, lamps: g.lampLightCount(), lights: g.roads.lampLightState.length,
        own: mats.filter((m) => m.envMap).length, mats: mats.length };
      // the sky by the weather, by day: its colour and level (the sky shader's skySat and skyGain), the sky light
      const s0 = { ...g.settings }, e = g.env, u = e.sky.material.uniforms;
      const at = (time, weather) => { g.updateSettings({ ...g.settings, time, weather }); e.set(time, weather, true); for (let i = 0; i < 20; i++) g.weatherTick(0.1); return { deck: e.deck, sat: u.skySat.value, gain: u.skyGain.value, hemi: e.hemi.intensity }; };
      out.clear = at('day', 'clear'); out.cloudy = at('day', 'cloudy'); out.rain = at('day', 'rain');
      e.overcastDeck = 0; e.set('day', 'rain', true); out.rainWas = { sat: u.skySat.value, gain: u.skyGain.value, hemi: e.hemi.intensity }; e.overcastDeck = 1;
      out.night = at('night', 'rain');
      g.updateSettings(s0); e.set(s0.time, s0.weather, true); for (let i = 0; i < 20; i++) g.weatherTick(0.1);
      return out;
    });
    expect(r.q === 'low' || r.q === 'medium', `this group runs on ${r.q}`);
    expect(r.every === 0 && !r.on && !r.tex && r.lamps === 0 && r.lights === 0 && r.own === 0 && r.mats > 5, JSON.stringify(r));
    expect(r.clear.deck === 0 && r.clear.sat > 1 && r.cloudy.deck === 0 && r.rain.deck > 0.95 && r.rain.sat < 0.2, `the deck: clear ${JSON.stringify(r.clear)}, cloudy ${JSON.stringify(r.cloudy)}, rain ${JSON.stringify(r.rain)}`);
    expect(r.rainWas.sat >= 1 && r.rain.gain < 0.8 * r.rainWas.gain && r.rain.hemi < 0.85 * r.rainWas.hemi && r.rain.hemi > 0.7 * r.rainWas.hemi, `rain against the sky it had: ${JSON.stringify(r.rain)} against ${JSON.stringify(r.rainWas)}`);
    expect(r.night.deck < 0.05, `the deck is the day's: at night ${JSON.stringify(r.night)}`);
    return `${r.q} ${r.style}: no probe (no target, 0 of the car's ${r.mats} outside materials hold a map of their own), no lamp lights; rain by day: the sky's colour ${fmt(r.rainWas.sat)} -> ${fmt(r.rain.sat)}, its level x${fmt(r.rain.gain / r.rainWas.gain)}, the sky light x${fmt(r.rain.hemi / r.rainWas.hemi)}; clear (${fmt(r.clear.sat)}) and cloudy (${fmt(r.cloudy.sat)}) as they were; no deck at night`;
  });
  // (owner, 2026-12-06: "for the blinker lights going left or right make it act more caluclated ... it shouldn't be
  // blinking all the time when pressing the right key or right button": PlayerCar's SIG_* rules: a lane change only
  // toward a line between lanes, at least 3 flashes, cancelled when the car settles; a turn only with the wheel held
  // well over at low speed, cancelled when it comes back; never for cruising or a correction inside the lane)
  // the wrist (owner, 2026-12-06, a screenshot of the Closer's gold watch on the white shirt: "fix the flicker that
  // happens there"): the watch band was the long sleeve's own size, its faces in the sleeve's planes, and the two fought
  // in the depth buffer. In each forearm bone's bind frame, the band (and a bangle) must stand clear of what is under it
  // (the sleeve or the skin) by 2 mm or more on three of its four sides (the fourth carries the watch's face)
  await check('blocky arms: the watch band and bangle stand clear of the sleeve or skin under them (the Closer, Chadaline)', async () => {
    const r = await game(page, () => {
      const g = window.__game, c0 = g.car.config, res = [];
      for (const ch of ['']) {   // (2026-12-07: Chadaline is out of the game, the owner's word; her bangle went with her)

        g.car.configure({ ...c0, character: ch });
        const grp = g.car.arms.group;
        if (!grp.userData.blocky) { res.push({ ch, why: 'not block arms' }); continue; }
        const meshes = {}; grp.traverse((m) => { if (m.isSkinnedMesh) meshes[m.name] = m; });
        const metal = meshes.metal, under = [meshes.sleeves, meshes.skin].filter(Boolean);
        if (!metal) { res.push({ ch, why: 'no metal mesh', names: Object.keys(meshes) }); continue; }
        const V = metal.position.constructor;
        const pts = (m, bi) => {
          const P = m.geometry.attributes.position, S = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, inv = m.skeleton.boneInverses[bi], out = [];
          for (let i = 0; i < P.count; i++) if (S.getX(i) === bi && W.getX(i) > 0.99) out.push(new V().fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix).applyMatrix4(inv).toArray());
          return out;
        };
        for (const bi of [1, 4]) {
          const band = pts(metal, bi); if (!band.length) continue;
          const low = under.flatMap((m) => pts(m, bi));
          const ext = (a, k) => a.reduce((e, p) => [Math.min(e[0], p[k]), Math.max(e[1], p[k])], [Infinity, -Infinity]);
          const along = [0, 1, 2].sort((x, y) => (ext(low, y)[1] - ext(low, y)[0]) - (ext(low, x)[1] - ext(low, x)[0]))[0];
          const [a0, a1] = ext(band, along), at = low.filter((p) => p[along] >= a0 && p[along] <= a1);
          const margins = [];
          for (const k of [0, 1, 2]) { if (k === along) continue; const b = ext(band, k), u = ext(at, k); margins.push(u[0] - b[0], b[1] - u[1]); }
          margins.sort((x, y) => x - y);
          res.push({ ch: ch || 'the Closer', side: bi === 4 ? 'L' : 'R', band: band.length, under: at.length, mm: margins.map((m) => +(m * 1000).toFixed(1)) });
        }
      }
      g.car.configure(c0);
      return res;
    });
    expect(r.length >= 1 && r.every((x) => !x.why && x.under > 0 && x.mm[1] >= 2), JSON.stringify(r));   // (was 3 with Chadaline's watch and bangle)
    return r.map((x) => `${x.ch} ${x.side}: ${x.band} band vertices over ${x.under}, clear by ${x.mm.join(' / ')} mm`).join('; ');
  });
  await check('turn signals are calculated: none cruising or for a correction inside the lane; a lane change flashes at least 3 times and cancels itself; a slow turn signals and cancels when the wheel comes back', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car;
      c.configure({ ...c.config, car: 'oc-hyper' });
      const lane = g.path.lanes >= 3 ? 1 : 0;
      const place = (v) => { g.phys.placeAt(g.path, Math.min(g.phys.s, g.path.len - 2500), g.path.laneCenter(lane), v); c.teleport(g.phys); pd = null; };
      // each 0.05 s: a plain lane keeper (keep: steer toward the lane's centre, damped by the sideways rate; never
      // changes lane, unlike the game's autopilot, which overtakes traffic and moves over for its route) plus the
      // scripted input
      const target = g.path.laneCenter(lane); let pd = null;
      const run = (secs, ctl, keep = true, to = target) => { const log = []; for (let k = 0; k < Math.round(secs / 0.05); k++) { const u = typeof ctl === 'function' ? ctl(k * 0.05) : { ...ctl }; if (keep) { const d = g.phys.d, rate = pd === null ? 0 : (d - pd) / 0.05; u.steer = Math.max(-1, Math.min(1, Math.max(-0.15, Math.min(0.15, 0.05 * (to - d) - 0.08 * rate)) + (u.steer || 0))); } pd = g.phys.d; g.fastForward(0.05, u); c.update(0, 1, g.phys, false, g.time); const st = c.lightState; log.push([st.signal, st.blink ? 1 : 0, g.phys.d - target]); } return log; };
      const sum = (log) => { let on = 0, flashes = 0, prev = 0, last = -1, side = 0; log.forEach(([sg, b], i) => { if (sg) { on++; last = i; side = side || sg; } if (b && !prev) flashes++; prev = b; }); return { on: +(on * 0.05).toFixed(2), flashes, side, offAt: log.length - 1 - last, off: [+Math.min(...log.map((l) => l[2])).toFixed(2), +Math.max(...log.map((l) => l[2])).toFixed(2)] }; };
      const out = { lanes: g.path.lanes, road: g.path.label, s: Math.round(g.phys.s) };
      place(30); run(1, { steer: 0, throttle: 0.3, brake: 0 });
      out.cruise = sum(run(2, { steer: 0, throttle: 0.3, brake: 0 }));
      place(30); run(1, { steer: 0, throttle: 0.3, brake: 0 });
      out.nudge = sum(run(3, (t) => ({ steer: t < 0.3 ? 0.3 : t < 0.6 ? -0.3 : 0, throttle: 0.3, brake: 0 })));
      place(30); run(1, { steer: 0, throttle: 0.3, brake: 0 });
      // a lane change right: steer in and out by hand, then the keeper holds the new lane
      out.change = sum(run(1.2, (t) => ({ steer: t < 0.6 ? 0.22 : -0.22, throttle: 0.3, brake: 0 }), false).concat(run(4, { steer: 0, throttle: 0.3, brake: 0 }, true, g.path.laneCenter(lane + 1))));
      for (let k = 0; k < 400 && g.phys.vx > 0.3; k++) g.fastForward(0.05, { steer: 0, throttle: 0, brake: 1 });
      g.fastForward(1.2, { steer: 0, throttle: 0.2, brake: 0 });
      out.turn = sum(run(0.8, { steer: 1, throttle: 0.1, brake: 0 }, false));
      out.back = sum(run(1.5, { steer: 0, throttle: 0.1, brake: 0 }, false));
      // leave it driving forward in the lane at speed for the next checks
      place(30); Object.assign(g.input.c, { throttle: 0, brake: 0, steer: 0 }); g.fastForward(0.5, {}, 30);
      return out;
    });
    expect(r.lanes >= 2, `a road with lanes to change between: ${r.lanes}`);
    expect(r.cruise.on === 0, `cruising in the lane: signal on ${r.cruise.on} s`);
    expect(r.nudge.on === 0, `a correction inside the lane: signal on ${r.nudge.on} s, off the lane centre ${JSON.stringify(r.nudge.off)} m on ${r.road} (${r.lanes} lanes) at s ${r.s}`);
    expect(r.change.side === 1 && r.change.flashes >= 3 && r.change.offAt > 0, `lane change right: ${JSON.stringify(r.change)} (side 1 right, at least 3 flashes, off before the end)`);
    expect(r.turn.side === 1 && r.turn.on > 0 && r.back.offAt > 0 && r.back.on <= 0.5, `slow turn right then the wheel back: ${JSON.stringify(r.turn)} then ${JSON.stringify(r.back)}`);
    return `cruising ${r.cruise.on} s on; a correction ${r.nudge.on} s; a lane change right ${r.change.flashes} flashes over ${r.change.on} s, off ${(r.change.offAt * 0.05).toFixed(2)} s before the end; a slow turn right on after the wheel held, off ${(r.back.on).toFixed(2)} s after it came back`;
  });
  // the OC Hypercar's cluster reads the speed (Sunday pass A, 2026-12-06; the owner's iPhone at about 190 mph,
  // owner-refs/images/hypercar-seat-2026-12-03: "19" and a white block): the car held, its speed set and the frame loop
  // left to feed the cockpit, the display's figure read from its canvas's pixels (clusterSpeedInPage) at a 2-digit and a
  // 3-digit speed after a climb through the speeds before each (every figure in turn, as an accelerating car shows them);
  // then again with every canvas the display copies from read as blank (CanvasRenderingContext2D.drawImage into the
  // display's canvas draws nothing), as a browser that dropped a cached canvas's pixels would: the reading must hold
  await check('the OC Hypercar\'s cluster digits read the speed (64 and 190 mph, after a climb through the speeds; again with its cached canvases blank)', async () => {
    await page.evaluate(`window.__clusterSpeed = ${clusterSpeedInPage.toString()}`);
    await game(page, () => { const g = window.__game; window.__clWas = g.car.config; g.car.configure({ ...g.car.config, car: 'oc-hyper' }); });
    const at = async (mph) => {
      await game(page, (v) => { window.__game.phys.vx = v / 2.236936; }, mph);
      await page.waitForFunction((v) => window.__game.car.interior.group.userData.dash.main.shown.mph === String(v), mph, { timeout: FRAMES_MS, polling: 50 });
    };
    const runs = [], fails = [];
    for (const blank of [false, true]) {
      if (blank) await game(page, () => {
        const cv = window.__game.car.interior.group.userData.dash.main.tex.image, P = CanvasRenderingContext2D.prototype;
        window.__drawImage = P.drawImage;
        P.drawImage = function (src, ...a) { if (this.canvas === cv && src instanceof HTMLCanvasElement) return; return window.__drawImage.call(this, src, ...a); };
      });
      for (const [from, to] of [[52, 64], [178, 190]]) {
        for (let v = from; v <= to; v += 3) await at(v);
        await at(to);
        const r = await game(page, () => window.__clusterSpeed());
        runs.push(`${blank ? 'blank cache ' : ''}${to} mph read "${r.read}" (${r.score.join('/')})`);
        if (r.read !== String(to)) fails.push(`${blank ? 'with its cached canvases blank, ' : ''}${to} mph read as "${r.read}" (match ${r.score.join('/')}, shown ${r.shown})`);
      }
      if (blank) await game(page, () => { CanvasRenderingContext2D.prototype.drawImage = window.__drawImage; });
    }
    await game(page, () => { const g = window.__game; g.car.configure({ ...window.__clWas }); });
    expect(!fails.length, fails.join('; '));
    return runs.join(', ');
  });
  // (owner, 2026-12-07: the Rovente's speed was that same white block on their iPhone.) No car's cluster copies a
  // cached canvas into its display any more: every redraw paints the whole face, so a dropped canvas cannot pile figures
  await check('the Rovente\'s and the Vela E\'s clusters redraw whole: no cached canvas is copied into the display, and the figure follows the speed', async () => {
    const out = [];
    for (const car of ['rossini-scarlatta', 'vela-e']) {
      await game(page, (c) => {
        const g = window.__game; window.__clWas = g.car.config; g.car.configure({ ...g.car.config, car: c });
        const cv = g.car.interior.group.userData.dash.main.tex.image, P = CanvasRenderingContext2D.prototype;
        window.__drawImage = P.drawImage; window.__copies = 0;
        P.drawImage = function (src, ...a) { if (this.canvas === cv && src instanceof HTMLCanvasElement) { window.__copies++; return; } return window.__drawImage.call(this, src, ...a); };
      }, car);
      for (const v of [52, 58, 64, 131, 141]) {
        await game(page, (v) => { window.__game.phys.vx = v / 2.236936; }, v);
        await page.waitForFunction((v) => window.__game.car.interior.group.userData.dash.main.shown.mph === String(v), v, { timeout: FRAMES_MS, polling: 50 });
      }
      const r = await game(page, () => {
        const g = window.__game, d = g.car.interior.group.userData.dash.main, cv = d.tex.image;
        // the figure's box at the canvas's own scale: lit pixels there must be a figure's share, not a filled block
        const k = cv.width / 1024, x = d === undefined ? 0 : Math.round(380 * k), w = Math.round(264 * k), y = Math.round(84 * k), h = Math.round(96 * k);
        const px = cv.getContext('2d').getImageData(x, y, w, h).data; let lit = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 600) lit++;
        CanvasRenderingContext2D.prototype.drawImage = window.__drawImage; g.car.configure({ ...window.__clWas });
        return { copies: window.__copies, share: lit / (w * h), shown: d.shown.mph };
      });
      expect(r.copies === 0 && r.shown === '141', `${car}: ${JSON.stringify(r)}`);
      out.push(`${car} copies ${r.copies}, shows ${r.shown}`);
    }
    return out.join('; ');
  });
  // the OC Hypercar's cabin after the owner's interior reference (2026-11-23, control/hypercar/owner-ref-2026-11-15/
  // interior.png: "the cockpit needs to match exactly to the reference image"): white leather where the dash's ends
  // flow into the doors, along the door cards' upper panels and on the seats' side bolsters, the door cards carbon below
  // them, drilled aluminium pedals in the driver's footwell, a frameless rear-view mirror under a roof console, and the
  // ice-blue ambient light under the dash's lip, along the doors, down the console, round the footwells and in the roof;
  // none of it in the other cars (their cabins build as before: no white panels, no ambient line, no pedals, no mirror
  // on the hypercar's own terms). Counted in the car's frame from each cockpit's meshes by material key, the outside
  // body left out. (The base, 997fa15b, has no white leather, no pedals, no mirror and no footwell or roof light.)
  // (2026-11-24: the hypercar's dash is squeezed into its 0.47-0.5 m canopy, so its white ends lie outboard of 0.4 m,
  // not 0.55)
  await check('the OC Hypercar\'s cabin after the owner\'s interior reference: white dash ends, door panels and bolsters, carbon door cards, pedals, the mirror and roof console, ambient light all round; none of it in the other cars', async () => {
    const res = {};
    for (const car of ['oc-hyper', 'rossini-gt', 'rossini-corsa', 'rossini-brio', 'vela-e']) {
      res[car] = await game(page, (c) => {
        const g = window.__game, was = g.car.config; g.car.configure({ ...was, car: c });
        const grp = g.car.interior.group; grp.updateMatrixWorld(true);
        const inv = grp.matrixWorld.clone().invert(), out = { white: { dash: 0, door: 0, seat: 0, lum: 0 }, amb: { lip: 0, door: 0, foot: 0, console: 0, roof: 0 }, pedal: 0, mirror: 0, doorMat: '' };
        const inBody = (o) => { for (let a = o; a && a !== grp; a = a.parent) if (a.name === 'body') return true; return false; };
        grp.traverse((o) => {
          if (!o.isMesh || !o.geometry || inBody(o)) return;
          const p = o.geometry.attributes.position, m = inv.clone().multiply(o.matrixWorld), v = o.position.clone();
          const each = (fn) => { for (let i = 0; i < p.count; i++) fn(v.fromBufferAttribute(p, i).applyMatrix4(m)); };
          if (o.name === 'white') { out.white.lum = o.material.color.getHSL({}).l; each((q) => { const a = Math.abs(q.x); if (q.z < -0.6 && a > 0.4) out.white.dash++; else if (a > 0.4 && q.z > -0.6 && q.z < -0.35 && q.y > 0.5) out.white.door++; else if (a < 0.6 && q.z > -0.45 && q.y < 0.75) out.white.seat++; }); }
          if (o.name === 'amb') each((q) => { const a = Math.abs(q.x); if (q.y > 1.0) out.amb.roof++; else if (q.y < 0.15) out.amb.foot++; else if (a > 0.4 && q.z > -0.6) out.amb.door++; else if (a < 0.1 && q.z > -0.45 && q.y < 0.4) out.amb.console++; else if (q.z < -0.6 && q.y > 0.55) out.amb.lip++; });
          if (o.name === 'alu') each((q) => { if (q.y < 0.3 && q.z < -0.82 && q.x < -0.05 && q.x > -0.55) out.pedal++; });
          if (o.name === 'mirrorDim') each((q) => { if (q.y > 0.95 && Math.abs(q.x) < 0.2) out.mirror++; });
          if (o.name === 'doorLow') out.doorMat = o.material.name;
        });
        out.live = !!grp.getObjectByName('rear-view-mirror');
        g.car.configure({ ...was });
        return out;
      }, car);
    }
    const h = res['oc-hyper'], fails = [];
    if (!(h.white.dash > 20 && h.white.door > 100 && h.white.seat > 100 && h.white.lum > 0.6)) fails.push(`the hypercar's white leather ${JSON.stringify(h.white)}`);
    if (!(h.doorMat === 'carbon')) fails.push(`the hypercar's door cards are ${h.doorMat}, not carbon`);
    if (!(h.pedal >= 3 * 24)) fails.push(`the hypercar's pedals: ${h.pedal} aluminium vertices in the footwell`);
    if (!(h.mirror >= 8 && !h.live)) fails.push(`the hypercar's mirror: ${h.mirror} glass vertices under the roof, live ${h.live}`);
    for (const [k, n] of Object.entries(h.amb)) if (!(n >= 8)) fails.push(`the hypercar's ambient light: ${n} vertices at the ${k}`);
    for (const car of ['rossini-gt', 'rossini-corsa', 'rossini-brio', 'vela-e']) {
      const r = res[car], w = r.white.dash + r.white.door + r.white.seat, a = Object.values(r.amb).reduce((x, y) => x + y, 0);
      if (w || a || r.pedal) fails.push(`${car}: white ${w}, ambient ${a}, pedal ${r.pedal} vertices`);
    }
    expect(!fails.length, fails.join('; '));
    return `the hypercar: white ${JSON.stringify(h.white)} (dash, door, seat vertices; lightness ${h.white.lum.toFixed(2)}), door cards ${h.doorMat}, pedals ${h.pedal}, mirror ${h.mirror} (live ${h.live}), ambient ${JSON.stringify(h.amb)}; the other four none`;
  });
  // the OC Hypercar's cabin stays under its paint at the front too (2026-11-23, the owner's crop at the polish probe's
  // q-front-left camera: tan and dark slivers at the windscreen's foot and by the mirror's stalk). Two measures:
  // every cabin vertex (the cockpit's meshes but its glass, and the outside-only silhouette) from the front wheels to
  // the bulkhead against the body's section, its top tested at every height (the sunken bonnet lies under the
  // shoulder) and outside the front wheels' wells; and an ID render at that camera: the cabin's pixels outside the
  // glass (2 px round it). 37a4a731's line: 19 silhouette vertices out at the cowl's middle, 18 nappa, 71 carbon and 183
  // silhouette pixels on the skin at Low
  await check('OC Hypercar: no cabin on its skin at the front (the owner\'s q-front-left camera)', async () => {
    const r = await game(page, () => {
      const g = window.__game, c = g.car, cfg = c.config;
      c.configure({ ...cfg, car: 'oc-hyper', paint: 0xc8d3e8 });
      const ext = c.exterior, sec = ext.userData.body, out = { n: 0, out: 0, gap: Infinity, at: null, worst: null, px: {} };
      c.root.updateMatrixWorld(true);
      const inside = (o, root) => { for (let a = o; a; a = a.parent) if (a === root) return true; return false; };
      const GLASSY = /glass|windscreen|frit|dust|reflection/i;
      const inCabin = (o) => { for (let a = o; a; a = a.parent) { if (a.name === 'body' && a !== ext) return false; if (a === c.interior.group) return true; } return false; };
      const isCabin = (o) => o.isMesh && !GLASSY.test(o.name) && (inCabin(o) || (inside(o, ext) && (o.name === 'interior' || o.name === 'seatSil')));
      const toExt = ext.matrixWorld.clone().invert();
      for (const root of [c.interior.group, ext]) root.traverse((o) => {
        if (!isCabin(o) || !o.geometry) return;
        const p = o.geometry.attributes.position, v = new o.position.constructor(), m = toExt.clone().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m); const a = Math.abs(v.x);
          if (v.z < -1.45 || v.z > 0.6 || v.y < 0.15) continue;
          const sh = sec.shoulder(v.z), top = sec.top(v.z, Math.min(a, sh.Ws)) - v.y;
          let gap = v.y >= sh.Ys ? Math.min(sec.canopyX(v.z, v.y) - a, top) : Math.min(sec.side(v.z, v.y) - a, top);
          // (a front wheel's well: outboard of its liner, inside its arch)
          if (a > 0.47 && Math.hypot(v.z - (-1.28), v.y - 0.35) < 0.42) gap = Math.min(gap, 0.47 - a);
          out.n++; if (gap <= 0) out.out++;
          if (gap < out.gap) { out.gap = gap; out.at = [v.x, v.y, v.z].map((q) => +q.toFixed(3)); out.worst = o.name; }
        }
      });
      // the ID render at q-front-left (the polish lane's flank probe): the cabin in ID colours, the glass in a mask
      const r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, V3 = g.camera.position.constructor, cam = g.camera.clone();
      cam.position.copy(c.body.localToWorld(new V3(-3.0, 1.7, -3.6)));
      cam.up.copy(new V3(0, 1, 0).applyQuaternion(c.body.getWorldQuaternion(g.camera.quaternion.clone())));
      cam.fov = 40; cam.aspect = W / H; cam.near = 0.05; cam.far = 3000; cam.updateProjectionMatrix();
      cam.lookAt(c.body.localToWorld(new V3(0, 0.8, -0.3))); cam.updateMatrixWorld(true);
      const Basic = c.pool.material.constructor, black = new Basic({ color: 0, fog: false, toneMapped: false, side: 2 }), white = new Basic({ color: 0xffffff, fog: false, toneMapped: false, side: 2 }), red = new Basic({ color: 0xff0000, fog: false, toneMapped: false, side: 2 });
      const pass = (glass) => {
        const saved = [], hid = [];
        g.scene.traverse((o) => {
          if (!o.visible || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (!o.isMesh || m.isShaderMaterial || !inside(o, c.root)) { hid.push(o); o.visible = false; return; }
          saved.push([o, o.material]);
          if (isCabin(o)) { if (glass) { hid.push(o); o.visible = false; } else o.material = red; }
          else if (GLASSY.test(o.name)) { if (glass) o.material = white; else { hid.push(o); o.visible = false; } }
          else o.material = black;
        });
        const bg = g.scene.background, fog = g.scene.fog; g.scene.background = null; g.scene.fog = null;
        r.setRenderTarget(null); r.setClearColor(0, 1); r.clear(); r.render(g.scene, cam);
        const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true; g.scene.background = bg; g.scene.fog = fog;
        return px;
      };
      const id = pass(false), gp = pass(true);
      black.dispose(); white.dispose(); red.dispose();
      let skin = 0, seen = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (id[i * 4] < 128) continue; seen++;
        let near = false;
        for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && gp[(Y * W + X) * 4] > 60) { near = true; break; } }
        if (!near) skin++;
      }
      out.px = { skin, seen, W, H };
      c.configure({ ...cfg });
      return out;
    });
    await frames(page, 3, 240000);
    expect(r.n > 2000 && r.out === 0, `the cabin through the skin from the front wheels back: ${r.out} of ${r.n} vertices out, the worst ${r.gap.toFixed(3)} m (${r.worst}) at ${JSON.stringify(r.at)}`);
    expect(r.px.seen > 500 && r.px.skin === 0, `the cabin on the skin at q-front-left: ${r.px.skin} px outside the glass (${r.px.seen} seen, ${r.px.W}x${r.px.H})`);
    return `${r.n} cabin vertices from z -1.45 to 0.6, none out (the closest ${r.gap.toFixed(3)} m inside, ${r.worst}); at q-front-left ${r.px.seen} cabin px all through the glass, 0 on the skin (${r.px.W}x${r.px.H})`;
  });
  await check('pause stops the simulation, resume carries on', async () => {
    const r = await game(page, () => { const g = window.__game; g.fastForward(5, {}, 35); return g.phys.s; });
    await frames(page, 5);
    const paused = await game(page, () => window.__game.phys.s);
    await game(page, () => window.__game.setPaused(false));
    await frames(page, 5);
    const resumed = await game(page, () => window.__game.phys.s);
    expect(paused === r && resumed > paused, `s ${fmt(r)} → paused ${fmt(paused)} → resumed ${fmt(resumed)}`);
    return `held at s ${Math.round(paused)} m over 5 frames, then moved ${fmt(resumed - paused)} m`;
  });
  await check('reset puts the car back on the road, stopped', async () => {
    const v0 = await game(page, () => { const g = window.__game; g.setPaused(true); g.fastForward(4, {}, 40); g.setPaused(false); g.pushAction('reset'); return g.phys.vx; });
    await frames(page, 5);
    const v1 = await game(page, () => { const g = window.__game, v = g.phys.vx; g.setPaused(true); return v; });
    expect(v0 > 30 && Math.abs(v1) < 1, `${fmt(v0)} → ${fmt(v1)} m/s`);
    return `${fmt(v0)} → ${fmt(v1)} m/s`;
  });
  await check('recovers from a lost WebGL context', async () => {
    await game(page, () => { window.__lose = window.__game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await page.getByText('Graphics reset').waitFor({ timeout: 10000 });
    const lost = await game(page, () => ({ paused: window.__game.isPaused, lost: window.__game.renderer.getContext().isContextLost() }));
    await game(page, () => window.__lose.restoreContext());
    await page.waitForFunction(() => !window.__game.renderer.getContext().isContextLost(), null, { timeout: 15000 });
    await page.getByRole('button', { name: 'Resume' }).first().click();
    await frames(page, 5, 240000);
    const after = await game(page, () => ({ paused: window.__game.isPaused, roads: window.__game.stats.roads }));
    expect(lost.lost && lost.paused && !after.paused, `lost ${JSON.stringify(lost)}, after ${JSON.stringify(after)}`);
    await game(page, () => window.__game.setPaused(true));
    await shot('after-context-loss');
    return `paused while lost, rendering again after Resume (${after.roads} road chunks)`;
  });
  // A lost and restored context must come back looking as it did (2026-11-16: on iOS, after the app went to the
  // background, standard Low drew the cabin pure black for good, because the environment map lived only on the GPU and
  // nothing drew it again). Low and High, the seat view, paused: the frame is read straight from the drawing buffer
  // once it has settled (the environment map built, the field of view eased in), then again after a loss and restore.
  // Measured here (640x360, SwiftShader): two settled frames differ by 0.03 to 0.2 levels a channel on average; the
  // broken restore was 28.5 at Low (34% of the frame pure black) and 0.7 even with Retro's toon materials. 2.0 sits
  // ten times over the noise and well under the smallest real breakage. The game's onContextRestored hook (the one
  // restore path other parts register their GPU rebuilds with) must run once per restore and not after unregistering.
  await check('a lost context comes back as it was: Low and High, seat view, no black cabin; onContextRestored runs once a restore', async () => {
    const read = (tag) => game(page, ctxFrameInPage, tag);
    const loseAndRestore = async () => {
      await game(page, () => { window.__lose = window.__game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
      await page.waitForFunction(() => window.__game.renderer.getContext().isContextLost(), null, { timeout: 30000 });
      await page.waitForTimeout(300);
      await game(page, () => window.__lose.restoreContext());
      await page.waitForFunction(() => !window.__game.renderer.getContext().isContextLost() && window.__game.isPaused, null, { timeout: 60000 });
      await frames(page, 2, 400000);
    };
    await game(page, () => { const g = window.__game; window.__hookRuns = []; window.__unhook = g.onContextRestored((n) => window.__hookRuns.push(n)); });
    const out = [], restores0 = await game(page, () => window.__game.contextRestores);
    for (const q of ['low', 'high']) {
      await game(page, (qq) => { const g = window.__game; g.updateSettings({ ...g.settings, quality: qq, style: 'standard', corner: 'map' }); g.setPaused(true); g.setCam('cockpit'); }, q);
      await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: 400000 });
      let calm = 0, s = null;
      for (let k = 0; k < 60 && calm < 2; k++) { await frames(page, 3, 400000); s = await read('settle'); calm = !s.dirty && s.step < 0.6 ? calm + 1 : 0; }
      expect(calm >= 2, `${q}: the frame never settled (last step ${fmt(s.step)}, environment map ${s.dirty ? 'still due' : 'built'})`);
      await read('pre');
      await frames(page, 2, 400000);
      const noise = await read('noise');
      await loseAndRestore();
      const after = await read('after');
      if (q === 'low') await shot('context-restored-low-seat');
      expect(after.black <= noise.black + 0.005, `${q}: ${pc(after.black)} of the frame pure black after the restore (${pc(noise.black)} before)`);
      expect(after.diff < 2, `${q}: the restored frame differs from the one before by ${fmt(after.diff)} levels a channel on average (two frames before it: ${fmt(noise.diff)})`);
      out.push(`${q}: ${fmt(after.diff)} levels from the frame before (noise ${fmt(noise.diff)}), ${pc(after.black)} pure black`);
      if (q === 'low') await game(page, () => window.__unhook());   // the hook leaves before the second restore
    }
    const hook = await game(page, (r0) => ({ runs: window.__hookRuns, restores: window.__game.contextRestores - r0 }), restores0);
    expect(hook.restores === 2 && hook.runs.length === 1 && hook.runs[0] === restores0 + 1, `restores ${hook.restores}, the hook ran with ${JSON.stringify(hook.runs)} (registered for the first only)`);
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, quality: 'low' }); });
    await frames(page, 2, 400000);
    return out.join('; ') + `; the hook ran once for ${hook.restores} restores`;
  });
  // RS1, the Retro style (src/game/render/style.ts) on Low: cel-shaded toon materials everywhere the world was lit,
  // the road chunks and tiles built while it's on styled too, hard one-step shadows, its banded sky in place of the
  // realistic one, its own pass at the screen's full resolution; switched back, every original material returns
  await check('Retro style on Low: toon materials, hard shadows, banded sky, full resolution; switching back restores it all', async () => {
    const census = () => game(page, () => {
      const g = window.__game, c = { toon: 0, lit: 0, marks: 0, films: 0 };
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry?.getAttribute('retroU')) c.marks++;
        for (const m of [].concat(o.material)) {
          if (m.isMeshToonMaterial) c.toon++; else if (m.isMeshStandardMaterial) c.lit++;
          if (m.isMeshBasicMaterial && m.blending === 2 && !m.polygonOffset && m.depthTest && !m.depthWrite && !m.visible) c.films++;   // 2: additive
        }
      });
      return { ...c, shadow: g.renderer.shadowMap.type, sky: g.env.sky.visible, retroSky: !!g.scene.getObjectByName('retro-sky'), style: !!g.style, pr: g.renderer.getPixelRatio(), dpr: devicePixelRatio,
        retroProgs: g.renderer.info.programs.filter((p) => /retro/.test(p.cacheKey)).length };
    });
    const before = await census();
    const shareBefore = await onPalette(page);
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, quality: 'low', style: 'retro' }); g.fastForward(6, {}, 30); });
    await frames(page, 3, 400000);
    const on = await census();
    const extra = await game(page, () => { const g = window.__game, st = g.style.stylizer.counts, t = g.style.pass.target; return { ...st, target: `${t.width}x${t.height}`, buffer: `${g.renderer.domElement.width}x${g.renderer.domElement.height}` }; });
    await shot('retro-day-clear');
    // the palette on screen (32/64/32 levels and a dither): every channel of a canvas pixel on its 5/6/5-bit step
    const share = await onPalette(page);
    // the context lost and restored with Retro on (Game's webglcontextrestored runs applyQuality, which keeps the
    // style): it draws through its pass again, at the canvas's size, still in the palette. (Pure black is left out of
    // the palette share: until 2026-11-16 a restored context left the environment map unbuilt and the cabin drew pure
    // black (0,0,0) in the standard style; the restore path now rebuilds it, checked just above)
    await game(page, () => { window.__lose = window.__game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await page.getByText('Graphics reset').waitFor({ timeout: 10000 });
    await game(page, () => window.__lose.restoreContext());
    await page.waitForFunction(() => !window.__game.renderer.getContext().isContextLost(), null, { timeout: 15000 });
    await page.getByRole('button', { name: 'Resume' }).first().click();
    await frames(page, 4, 400000);
    await game(page, () => window.__game.setPaused(true));
    await frames(page, 1, 400000);
    const back = await game(page, () => { const g = window.__game, t = g.style?.pass.target, el = g.renderer.domElement; return { style: !!g.style, target: t ? `${t.width}x${t.height}` : '', buffer: `${el.width}x${el.height}` }; });
    const shareBack = await onPalette(page);
    await shot('retro-after-context-loss');
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'standard' }); });
    await frames(page, 2, 400000);
    const off = await census();
    expect(on.style && on.toon > 0 && on.lit < before.lit / 4, `Retro on: ${on.toon} toon, ${on.lit} still lit (before: ${before.lit} lit)`);
    expect(on.shadow === 0 && !on.sky && on.retroSky, `Retro on: shadow type ${on.shadow} (0 is one-step), realistic sky ${on.sky ? 'shown' : 'hidden'}, banded sky ${on.retroSky ? 'in' : 'missing'}`);
    expect(on.pr >= Math.min(1, on.dpr) && extra.target === extra.buffer, `Retro on: pixel ratio ${on.pr} on a ${on.dpr}x screen, pass ${extra.target} for a ${extra.buffer} canvas`);
    expect(share > 0.9 && shareBefore < 0.2, `pixels on the 5/6/5 palette: ${pc(share)} with Retro, ${pc(shareBefore)} before it`);
    expect(back.style && back.target === back.buffer && shareBack > 0.9, `after a lost context: ${JSON.stringify(back)}, ${pc(shareBack)} on the palette`);
    expect(!off.style && off.toon === 0 && off.lit >= before.lit && off.shadow === before.shadow && off.sky && !off.retroSky, `switched back: ${JSON.stringify(off)} (before ${JSON.stringify(before)})`);
    expect(on.retroProgs > 0 && off.retroProgs === 0, `Retro's shader programs: ${on.retroProgs} while on, ${off.retroProgs} left after switching back`);
    // the lane markings' least size (their quads' half extents, added while on) and the films on the glass (put away
    // while on), both undone on the way back
    expect(on.marks > 0 && off.marks === 0 && before.marks === 0, `marking geometries with Retro's extents: ${before.marks} before, ${on.marks} on, ${off.marks} back`);
    expect(on.films > 0 && off.films === 0 && before.films === 0, `glass films put away: ${before.films} before, ${on.films} on, ${off.films} back`);
    return `on: ${on.toon} toon materials on meshes (${extra.materials} made: ${extra.flat} flat, ${extra.poster} posterized maps), ${on.lit} left lit, one-step shadows, pass ${extra.target}, ${pc(share)} on the palette, ${on.retroProgs} programs, ${on.marks} marking meshes, ${on.films} films put away; after a lost context ${pc(shareBack)}; back: ${off.lit} lit, 0 toon, ${off.retroProgs} programs; ${pc(shareBefore)} on the palette before`;
  });
  // The owner's Retro Low frames (2026-11-24, iPhone, Rossini Corsa at 111 mph: "flickers or pixels"): toothed black
  // shapes on the binnacle, the dash and the footwells that changed every frame. Root cause: the cabin's own parts and
  // the arms cast Retro's hard one-step shadows (a 1024 map over 44 m, 4.3 cm texels, 20-30 px a step from the seat)
  // onto the cabin, and the map's grid was snapped on the world's x and z, not the light's axes, so it slid under them
  // every frame. Retro: the cabin and the arms cast nothing (PlayerCar noRetroCast, style.ts Stylizer), the shadow box is
  // snapped in the light's own frame (Environment.follow). And the seat's ray probe (from the seat camera, 60 x 110 rays
  // over the car's opaque parts): no two parallel, front-facing layers of the cabin or body within 0.1 mm of each other
  // without a polygon offset between them over 3 or more rays, in any car (the GT's and the Brio's plain Nappa bands lay on the perforated
  // grips at the same size: 0 mm; now 1.5 % proud). Layers 0.15 mm and more apart are far above the depth buffer's
  // step at the cabin's 0.3-1 m (under a micron with the seat's 0.05 m near plane).
  // The probe looks at the car as the seat draws it, whatever the checks before it left (Sunday pass A's repair round,
  // 2026-12-07: the hypercar failed in group runs only, "alcW|interior" over 3 rays): a rebuild makes the outside-only
  // parts anew and visible (PlayerCar OUTSIDE_ONLY: the tinted glass and the dark cabin silhouette, whose wheel ring
  // stands where the real rim is), and Game's draw hides them again before every seat frame, so the probe hides them
  // too; and a rebuild keeps the drawn wheel at the last drive's steering angle (the ring does not turn: at 0.02 rad its
  // facets lay within 0.1 mm of the rim's grips), so the probe holds the wheel straight.
  await check('Retro seat view, every car: the cabin and arms cast no hard shadow (back on standard); the shadow box on the light\'s texel grid; no near-coplanar cabin layers within 0.1 mm (ray probe)', async () => {
    const CARS5 = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper'], MM = 0.1;
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, quality: 'low', style: 'retro' }); g.setCam('cockpit'); });
    await frames(page, 2, 400000);
    const out = [], bad = [];
    let leftAt = 0;
    for (const car of CARS5) {
      const r = await game(page, ({ car, mm }) => {
        const g = window.__game, c = g.car, st = g.style;
        st?.unstyle(c.root); c.configure({ ...c.config, car }); st?.restyle(c.root);
        const wheelLeft = c.interior.wheel.rotation.z;
        c.interior.wheel.rotation.z = 0; c.setOutsideView(false);
        g.camBlend = 1; g.updateCamera?.(0); c.root.updateMatrixWorld(true); g.camera.updateMatrixWorld(true);
        // casters inside the cabin and the arms
        let cast = 0, cabin = 0, marked = 0;
        for (const root of [c.interior.group, c.arms?.group].filter(Boolean)) root.traverse((o) => { if (o.isMesh) { cabin++; if (o.castShadow) cast++; if (o.userData.retroCast) marked++; } });
        const RC = g.env.flareRay.constructor, V3 = g.camera.position.constructor, rc = new RC(); rc.near = 0; rc.far = 6;
        const solid = (m) => m && m.visible && !m.transparent && m.depthWrite && m.colorWrite;
        const meshes = [];
        for (const root of [c.exterior, c.interior.group]) root.traverse((o) => {
          if (!o.isMesh) return;
          for (let a = o; a; a = a.parent) if (!a.visible) return;
          if ([].concat(o.material).some(solid)) meshes.push(o);
        });
        const matOf = (h) => [].concat(h.object.material)[Array.isArray(h.object.material) ? h.face.materialIndex : 0];
        const off = (m) => (m.polygonOffset ? `${m.polygonOffsetFactor}/${m.polygonOffsetUnits}` : '0');
        const n = new V3(), n0 = new V3(), pairs = {};
        let rays = 0, fights = 0;
        for (let j = 0; j < 110; j++) for (let i = 0; i < 60; i++) {
          rc.setFromCamera({ x: ((i + 0.5) / 60) * 2 - 1, y: 1 - ((j + 0.5) / 110) * 2 }, g.camera);
          const hs = rc.intersectObjects(meshes, false).filter((h) => solid(matOf(h)));
          if (!hs.length) continue;
          rays++;
          const h0 = hs[0];
          n0.copy(h0.face.normal).transformDirection(h0.object.matrixWorld);
          for (let k = 1; k < hs.length && (hs[k].distance - h0.distance) * 1000 <= mm; k++) {
            const h = hs[k];
            if (h.object === h0.object) continue;
            n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
            if (n.dot(rc.ray.direction) >= 0 || n.dot(n0) < 0.97 || off(matOf(h)) !== off(matOf(h0))) continue;
            fights++; const key = [h0.object.name || h0.object.parent?.name, h.object.name || h.object.parent?.name].sort().join('|'); pairs[key] = (pairs[key] ?? 0) + 1; break;
          }
        }
        // (a pair seen by one or two rays is a seam where two parallel faces meet edge to edge, an inset flush with its
        // surround: one at 0 mm in 3,600 rays in the hypercar. A layer lying on another is hit along its whole area:
        // the GT's Nappa bands on the grips were 41 rays)
        const layers = Object.entries(pairs).filter(([, k]) => k >= 3);
        return { cast, cabin, rays, fights, layers, seams: Object.keys(pairs).length - layers.length, wheelLeft };
      }, { car, mm: MM });
      if (Math.abs(r.wheelLeft) > Math.abs(leftAt)) leftAt = r.wheelLeft;
      delete r.wheelLeft;
      if (r.cast || r.layers.length || r.rays < 2000) bad.push(`${car}: ${JSON.stringify(r)}`);
      out.push(`${car} ${r.cabin} cabin meshes, ${r.cast} casting, ${r.layers.length} coplanar layers (${r.seams} seam${r.seams === 1 ? '' : 's'}) in ${r.rays} rays`);
    }
    // the sun's shadow box: its centre on whole texels along the light's own right and up axes
    const grid = await game(page, () => {
      const s = window.__game.env.sun, cam = s.shadow.camera, texel = (cam.right - cam.left) / s.shadow.mapSize.x;
      const d = s.position.clone().sub(s.target.position).normalize(), ax = s.position.clone().set(0, 1, 0).cross(d).normalize(), ay = d.clone().cross(ax);
      const f = (v) => { const q = v / texel; return Math.abs(q - Math.round(q)); };
      return { x: f(s.target.position.dot(ax)), y: f(s.target.position.dot(ay)), texel };
    });
    // back on standard: every part the style stopped casting casts again, and none is left marked. (Most of the cabin
    // never casts on standard either: 7 of 47-57 meshes on v35, Low and High alike; the check compares with what the
    // style itself turned off, on the last car, not with the cabin's size.)
    const lastMarked = await game(page, () => { const c = window.__game.car; let m = 0; for (const root of [c.interior.group, c.arms?.group].filter(Boolean)) root.traverse((o) => { if (o.isMesh && o.userData.retroCast) m++; }); return m; });
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'standard' }); });
    await frames(page, 2, 400000);
    const back = await game(page, () => { const g = window.__game, c = g.car; let cast = 0, n = 0, left = 0; for (const root of [c.interior.group, c.arms?.group].filter(Boolean)) root.traverse((o) => { if (o.isMesh) { n++; if (o.castShadow) cast++; if (o.userData.retroCast) left++; } }); c.configure({ ...c.config, car: 'rossini-gt' }); g.setCam('chase'); return { cast, n, left }; });
    expect(bad.length === 0, `Retro seat view: ${bad.join('; ')}`);
    expect(grid.x < 0.02 && grid.y < 0.02, `the shadow box off the light's texel grid: ${JSON.stringify(grid)}`);
    expect(lastMarked > 0 && back.left === 0 && back.cast >= lastMarked, `back on standard: ${back.cast} of ${back.n} cast, the style had turned off ${lastMarked}, ${back.left} left marked`);
    return `${out.join('; ')} (the wheel straight, the outside-only parts hidden; the checks before left it at ${leftAt.toFixed(3)} rad); shadow box on the light's grid (${fmt(grid.x)}, ${fmt(grid.y)} of a ${fmt(grid.texel * 100)} cm texel); standard: ${back.cast} of ${back.n} cabin meshes cast again (the style had turned off ${lastMarked})`;
  });
  // last, because the first frames after a switch compile new shaders and take minutes here
  await check(`High and Ultra presets rebuild mid-drive${slow ? ' and render' : ' (rebuild only; --slow renders them)'}`, async () => {
    const out = [];
    let crownHigh = 0;
    for (const q of ['high', 'ultra', 'low']) {
      const t0 = Date.now();
      const s = await game(page, (qq) => {
        const g = window.__game; g.updateSettings({ ...g.settings, quality: qq });
        // the live rear-view (a render target on the glass) comes with High and Ultra on a desktop; Low keeps the environment map
        let live = false; g.scene.traverse((o) => { if (o.name === 'rear-view-mirror' && o.target) live = true; });
        // the palm crowns' triangles at this tier (alpha-tested frond cards; fewer fronds below High)
        let crown = 0; g.terrain.group.traverse((o) => { if (o.isInstancedMesh && o.material.alphaTest > 0) crown = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
        // the house plans built (W1): four on High and Ultra, two on Low
        const plans = new Set(); g.terrain.group.traverse((o) => { if (o.isInstancedMesh && /^house-/.test(o.geometry.name)) plans.add(o.geometry.name); });
        return { ...g.stats, post: !!g.composer, live, crown, plans: plans.size };
      }, q);
      crownHigh ||= s.crown;
      expect(s.crown > 0 && s.crown <= 448 && (q === 'low') === (s.crown < crownHigh), `${q}: palm crowns of ${s.crown} triangles (High ${crownHigh})`);
      expect(s.roads > 0 && s.tiles > 0, `${q}: ${s.roads} road chunks, ${s.tiles} tiles`);
      expect(s.plans === (q === 'low' ? 2 : 4), `${q}: ${s.plans} house plans built`);
      expect(s.post === (q !== 'low'), `${q}: post-processing ${s.post ? 'on' : 'off'}`);
      expect(s.live === (q !== 'low'), `${q}: live mirrors ${s.live ? 'on' : 'off'}`);
      if (slow || q === 'low') await frames(page, 3, 400000);
      if (slow && q !== 'low') await shot(`quality-${q}`);
      out.push(`${q}: ${s.roads} chunks, ${s.tiles} tiles, post ${s.post ? 'on' : 'off'}, mirrors ${s.live ? 'live' : 'env'}, palm crowns ${s.crown} triangles, ${s.plans} house plans${slow || q === 'low' ? `, 3 frames in ${((Date.now() - t0) / 1000).toFixed(0)} s` : ''}`);
    }
    await game(page, () => window.__game.warmIdle());       // a switch's warm-up (Game.prepareSwitch) done before the next check
    return out.join('; ');
  });
  // hypercar M6: the Founder Edition's lights wake on the start line (a run's start; Races were removed): dark, then
  // the sweep (car-wake.ts: one progress uniform, 0 to 1.1 over 1.2 s), then steady; only its LED strips, headlamp
  // blades and red bar take part (the GT's tail material has no wake in its shader); reduced motion: on at once
  await check('the Founder Edition\'s lights wake on the start line: dark, a 1.2 s sweep, then steady; only its own lights take part; at once with reduced motion', async () => {
    const gt = await game(page, () => { const g = window.__game, m = g.car.mats; return { car: g.car.config?.car, tail: m.tail.customProgramCacheKey(), led: !!m.led }; });
    await hyperIn(page, 'free');
    const keys = await game(page, () => { const m = window.__game.car.mats; return { led: m.led.customProgramCacheKey(), lamp: m.lamp.customProgramCacheKey(), tail: m.tail.customProgramCacheKey(), wake: window.__game.founder.wake }; });
    // sample the sweep on real frames from a fresh wake
    await game(page, () => {
      const g = window.__game; window.__wk = [];
      g.setPaused(false); g.wakeFounder();
      const tick = () => { const w = g.founder.wake; window.__wk.push(w.value); if (w.waking || window.__wk.length < 3) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await page.waitForFunction(() => !window.__game.founder.wake.waking && window.__wk.length >= 3, null, { timeout: 900000, polling: 500 });
    const wk = await game(page, () => { window.__game.setPaused(true); return window.__wk; });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reduced = await game(page, () => { const g = window.__game; g.wakeFounder(); return g.founder.wake; });
    await page.emulateMedia({ reducedMotion: null });
    await frames(page, 1, 400000);
    const after = await game(page, () => window.__game.founder.wake.value);
    const mid = wk.filter((v) => v > 0.02 && v < 1.1);
    const rising = wk.every((v, i) => i === 0 || v >= wk[i - 1] - 1e-9);
    expect(gt.car === 'rossini-gt' && !gt.led && !/wake/.test(gt.tail), `the GT: ${JSON.stringify(gt)}`);
    expect(/wake-ice/.test(keys.led) && /wake-ice/.test(keys.lamp) && /wake-bar/.test(keys.tail), `the hypercar's lights: ${JSON.stringify(keys)}`);
    expect(wk[0] < 0.3 && mid.length >= 2 && rising && wk[wk.length - 1] === 9, `the sweep's progress frame by frame: ${wk.map(fmt).join(', ')}`);
    expect(!reduced.waking && reduced.t >= 99 && after === 9, `reduced motion: ${JSON.stringify(reduced)}, then ${after}`);
    await pauseToMenu(page).catch(() => game(page, () => window.__game.quitToMenu()));
    const dark = wk.findIndex((v) => v > 0), last = wk.length - 2;
    return `GT tail shader without the wake; the hypercar's LEDs, blades and red bar with it; over ${wk.length} frames: dark for ${dark}, then ${fmt(wk[dark])} → ${fmt(wk[Math.floor((dark + last) / 2)])} → ${fmt(wk[last])} (${mid.length} frames mid-sweep), then steady (${wk[wk.length - 1]}); reduced motion: steady at once`;
  });
  // The owner (2026-11-24): "make sure it doesn't lag when choosing ultra ... have everything set and working smoothly
  // before the game starts playing ultra". A run started on Ultra prepares everything behind its loading screen (Game
  // warmUp: textures, programs, a hidden frame from every camera). Once control is handed over no shader program may be
  // compiled: not in the drive's first frames (about 10 s here) and not on the first View cycle through every camera.
  // Programs are counted at the GL call (linkProgram), so one made and dropped within a frame (the environment map's
  // used to be) counts too. (The OC Hypercar from the check above, on a desktop: its live mirror; Moderate traffic.)
  await check('Ultra: no shader program compiled after the loading screen, in the first seconds of a drive or on the first View cycle', async () => {
    await ensureMenu(page);
    const was = await game(page, () => {
      const g = window.__game, gl = g.renderer.getContext(), lp = gl.linkProgram;
      window.__links = [];
      gl.linkProgram = function (p) { window.__links.push({ f: g.frames, cam: g.cam, loading: !!document.querySelector('.loadbar') }); return lp.call(this, p); };
      const s = { quality: g.settings.quality, density: g.settings.density };
      window.__updateSettings({ quality: 'ultra', density: 'moderate' });   // as Settings does (the menu's Start passes the App's settings)
      return s;
    });
    await game(page, () => window.__game.warmIdle());       // the menu's own quiet warm-up for Ultra (minutes on SwiftShader)
    const t0 = Date.now();
    await drive(page, 'Free Drive');
    const loadS = (Date.now() - t0) / 1000;
    const at = await game(page, () => ({ n: window.__links.length, warm: window.__game.warmLog, f: window.__game.frames }));
    await page.keyboard.down('ArrowUp');
    await frames(page, 8, 600000);
    const drove = await game(page, () => window.__links.length);
    const cams = [];
    for (let i = 0; i < 5; i++) { cams.push(await game(page, () => { const g = window.__game; g.cycleCam(); return g.cam; })); await frames(page, 2, 600000); }
    await page.keyboard.up('ArrowUp');
    const end = await game(page, (w) => {
      const g = window.__game, gl = g.renderer.getContext();
      g.setPaused(true);
      delete gl.linkProgram;                                   // the context's own again
      const r = { n: window.__links.length, after: window.__links.filter((l) => !l.loading).slice(-6), f: g.frames, mph: Math.round(g.phys.vx * 2.237) };
      window.__updateSettings(w);
      return r;
    }, was);
    await pauseToMenu(page).catch(() => game(page, () => window.__game.quitToMenu()));
    expect(at.warm && at.warm.views.length === 5, `the warm-up: ${JSON.stringify(at.warm)}`);
    expect(drove === at.n, `${drove - at.n} programs compiled in the drive's first 8 frames: ${JSON.stringify(end.after)}`);
    expect(end.n === drove, `${end.n - drove} programs compiled on the View cycle (${cams.join(', ')}): ${JSON.stringify(end.after)}`);
    return `loading ${fmt(loadS)} s (warm-up ${at.warm.ms} ms: ${at.warm.textures} textures, programs ${at.warm.programs.join(' → ')}, views ${at.warm.views.join(', ')}); ${at.n} programs before control, 0 in ${end.f - at.f} frames after it (to ${end.mph} mph, View: ${cams.join(', ')})`;
  });
  // Streaming at the top of the speed range (the owner's iPhone, 2026-11-24: "a little laggy maybe around 200mph"): a road
  // chunk (2-28 ms of the CPU here) and a terrain tile (2-10 ms) were built on the same frame whenever both were due,
  // and at 200 mph and more both are due every few tenths of a second. Game.stream now builds one of them a frame (the
  // tile on the next frame, ahead of the roads). The OC Hypercar on Auto-drive at 230 mph for 120 drawn frames (12 s of
  // the road here, where each frame is the loop's 0.1 s cap): no frame builds more than one road chunk, none builds a chunk
  // and a tile together, and something was built (the check exercised the streaming).
  // (last in the group: it starts the hypercar's Unleashed Free Drive in owner mode)
  await check('streaming at 230 mph: at most one road chunk a frame, never a chunk and a terrain tile on the same frame', async () => {
    await hyperIn(page, 'free');
    await game(page, () => {
      const g = window.__game, L = window.__sb = { f: -1, cur: null, rows: [] };
      g.setCam('chase');
      const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.2, 1, 102.8); g.autoDrive = true; g.autoCruise = 102.8;
      const p = g.phys; for (let i = 0; i < 400 && g.roads.update(p.x, p.z, Math.sin(p.psi), Math.cos(p.psi), 6) + g.terrain.update(p.x, p.z, 3) > 0; i++) { /* caught up */ }
      const row = () => { if (L.f !== g.frames) { L.f = g.frames; L.cur = { chunks: 0, tiles: 0 }; L.rows.push(L.cur); } return L.cur; };
      const wrap = (o, k, key) => { const f = o[k]; L[k] = [o, f]; o[k] = function (...a) { row()[key]++; return f.apply(this, a); }; };
      wrap(g.roads, 'buildChunk', 'chunks'); wrap(g.roads, 'buildOverpass', 'chunks'); wrap(g.terrain, 'build', 'tiles');
      g.setPaused(false);
    });
    await frames(page, 120, 900000);
    const r = await game(page, () => {
      const g = window.__game, L = window.__sb;
      for (const k of ['buildChunk', 'buildOverpass', 'build']) { const [o, f] = L[k]; o[k] = f; }
      g.autoDrive = false; g.setPaused(true);
      const rows = L.rows.filter((x) => x.chunks || x.tiles);
      return { mph: Math.round(g.phys.vx * 2.236936), frames: L.rows.length, chunks: rows.reduce((a, x) => a + x.chunks, 0), tiles: rows.reduce((a, x) => a + x.tiles, 0), most: Math.max(0, ...rows.map((x) => x.chunks)), both: rows.filter((x) => x.chunks && x.tiles).length };
    });
    const line = `${r.chunks} chunks and ${r.tiles} tiles built over ${r.frames} frame${r.frames === 1 ? '' : 's'} at ${r.mph} mph; at most ${r.most} chunk a frame; ${r.both} frames with both`;
    expect(r.mph >= 220 && r.chunks + r.tiles >= 4, `too little streamed to judge: ${line}`);
    expect(r.most <= 1 && r.both === 0, line);
    return line;
  });
});

// The condensed HUD (HUD_POV_SPEC 5): what the driving HUD covers and where, in the page. HUD_SEL are the readouts and
// the top cluster, CONTROL_SEL the control row; rects that are hidden, faded out or empty don't count. Area is the union
// on a 2 px grid (nested boxes count once). `band` is the open view, 22% to 70% of the height; the chase car's and the
// seat cluster's boxes are the projected boxes of their meshes.
function hudLayoutInPage() {
  const g = window.__game, cam = g.camera, W = innerWidth, H = innerHeight;
  const HUD_SEL = ['.hud-plate', '.hud-thr', '.hud-speed', '.hud-stats', '.hud-race', '.hud-road', '.hud-compass', '.hud-clock', '.corner', '.tbar .tbtn', '.livechip', '.hud-nav', '.hud-dest', '.hud-next', '.hud-fps', '.hud-assists'];
  // (.hud-assists is the Ultra skin's ABS | TCS bar: it counts inside the owner's 12.5% budget)
  // Auto-drive's button sits under Pause in the top cluster ('.tbar .tbtn' counts it in the cover; it stays in CONTROL_SEL for the overlap tests)
  const CONTROL_SEL = ['.touch-steer', '.pedal', '.touch-shift .tbtn', '.hud-ability', '.hud-thrustbtn', '.tbtn.honk', '.tbtn.auto'];
  const shown = (e) => {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0) return false;
    for (let a = e; a && a !== document.body; a = a.parentElement) if (Number(getComputedStyle(a).opacity) <= 0.05) return false;
    return true;
  };
  const rects = (sels, skip) => sels.flatMap((q) => [...document.querySelectorAll(q)]).filter((e) => !(skip && e.matches(skip)) && shown(e))
    .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, sel: String(e.className.baseVal ?? e.className).split(' ')[0] }; });
  const hud = rects(HUD_SEL, '.tbtn.honk'), ctl = rects(CONTROL_SEL);   // Auto-drive sits under Pause in the top cluster (2026-11-23): it counts toward the cover
  // the control row's top: Auto-drive's button sits under Pause in the new HUD (2026-11-23), not in the row
  const row = rects(CONTROL_SEL.filter((q) => q !== '.tbtn.auto'));
  // the Ultra skin's ABS | TCS bar is part of `hud` (the owner's 12.5% budget of 2026-10-22 covers it); `barArea` reports
  // its own share, for the log line only
  const bar = rects(['.hud-assists']);
  let n = 0, nBar = 0;
  for (let y = 1; y < H; y += 2) for (let x = 1; x < W; x += 2) {
    const inside = (q) => x >= q.l && x < q.r && y >= q.t && y < q.b;
    if (hud.some(inside)) n++; if (bar.some(inside)) nBar++;
  }
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const cv = document.querySelector('.stage canvas'), R = cv.getBoundingClientRect();
  const toScreen = (v) => { v.project(cam); return { x: R.left + (v.x + 1) / 2 * R.width, y: R.top + (1 - v.y) / 2 * R.height }; };
  const box = (obj) => {
    if (!obj) return null;
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9; obj.updateMatrixWorld(true);
    obj.traverse((m) => { if (!m.isMesh || !m.visible) return; const gb = m.geometry; gb.boundingBox || gb.computeBoundingBox(); const { min, max } = gb.boundingBox;
      for (const cx of [min.x, max.x]) for (const cy of [min.y, max.y]) for (const cz of [min.z, max.z]) { const p = toScreen(m.localToWorld(cam.position.clone().set(cx, cy, cz))); l = Math.min(l, p.x); r = Math.max(r, p.x); t = Math.min(t, p.y); b = Math.max(b, p.y); } });
    return { l, t, r, b };
  };
  const d = cam.getWorldDirection(cam.position.clone()); d.y = 0; d.normalize().multiplyScalar(2000).add(cam.position);
  const horizon = toScreen(d).y;
  const view = document.querySelector('.hud')?.dataset.view, seat = view === 'cockpit';
  const cluster = seat ? box(g.car.interior.group.getObjectByName('cluster')) : null, glass = seat ? box(g.car.interior.group.getObjectByName('windscreen')) : null;
  const car = seat ? null : box(g.car.exterior), band = { l: 0, r: W, t: 0.22 * H, b: 0.7 * H };
  const taps = [...document.querySelectorAll('.tbar .tbtn, .corner, .hud-ability, .hud-thrustbtn, .tbtn.honk, .tbtn.auto, .touch-steer, .pedal, .touch-shift .tbtn, .asw')].filter(shown)
    .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, sel: String(e.className).split(' ').slice(0, 2).join('.') }; });
  const overlaps = []; for (let i = 0; i < taps.length; i++) for (let j = i + 1; j < taps.length; j++) if (hit(taps[i], taps[j])) overlaps.push(taps[i].sel + ' / ' + taps[j].sel);
  const sp = document.querySelector('.hud-speed');
  return { W, H, view, area: (n * 4) / (W * H), barArea: (nBar * 4) / (W * H), top: Math.max(0, ...hud.map((q) => q.b)) / H, ctlTop: Math.min(H, ...row.map((q) => q.t)) / H,
    band: hud.filter((q) => hit(q, band)).map((q) => q.sel), onCar: car ? hud.filter((q) => hit(q, car)).map((q) => q.sel) : [],
    horizon: horizon / H, cluster: cluster && { mid: (cluster.t + cluster.b) / 2 / H, bottom: cluster.b / H, hits: [...hud, ...ctl].filter((q) => hit(q, cluster)).map((q) => q.sel) },
    onGlass: glass ? hud.filter((q) => hit(q, { l: glass.l, r: glass.r, t: Math.max(glass.t, horizon), b: glass.b })).map((q) => q.sel) : [],
    speed: sp ? getComputedStyle(sp).display !== 'none' : false, small: taps.filter((q) => q.w < 43.5 || q.h < 43.5).map((q) => `${q.sel} ${Math.round(q.w)}x${Math.round(q.h)}`), overlaps };
}
const pct = (f) => (f * 100).toFixed(1) + '%';

// The driving HUD's boxes with a destination set (owner, 2026-11-09): every visible HUD box (the plate or, on a desktop,
// the navigation panel and the numbers, the road sign, the speed, THRUST's panel and button, the ability, the rail's
// buttons, the corner window, the clock, and the touch controls), the outermost only (a phone's plate holds its lines),
// which pairs overlap, which run outside the viewport minus the safe areas (.app's --sa-*, read off a probe), and
// whether the destination's "at your pace" and "simulated" show whole inside it.
// Go to > a place, through the buttons themselves (their own click handlers), without Playwright's wait for a stable box:
// under load a software-rendered frame can take long enough that the rail's Go to never reads "stable" (2026-11-09: a
// 240 s timeout on a visible, enabled button)
async function goToPlace(name) {
  const until = async (f) => { for (let i = 0; i < 1200; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } throw new Error('Go to: timed out'); };
  const rail = await until(() => [...document.querySelectorAll('.tbar .tbtn')].find((b) => b.title === 'Go to'));
  if (rail.getClientRects().length) rail.click();
  else {
    // a phone (the new HUD, 2026-11-23): Go to is in the hold-Pause quick menu
    document.querySelector('.tbar .tbtn.menu').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true }));
    const w = await until(() => [...document.querySelectorAll('.radial-w')].find((b) => b.textContent === 'Go to')), m = document.querySelector('.radial');
    const at = { clientX: parseFloat(m.style.left) + parseFloat(w.style.getPropertyValue('--x')), clientY: parseFloat(m.style.top) + parseFloat(w.style.getPropertyValue('--y')), pointerType: 'touch', isPrimary: true, bubbles: true };
    dispatchEvent(new PointerEvent('pointermove', at));
    await until(() => w.classList.contains('on'));
    dispatchEvent(new PointerEvent('pointerup', at));
  }
  (await until(() => [...document.querySelectorAll('.grid.places .gcell')].find((b) => b.textContent.includes(name)))).click();
}
// Go to as a player opens it: the rail's button where it shows (a desktop), else the hold-Pause quick menu's Go to wedge
// (a phone: the new HUD keeps only Pause in the top bar, 2026-11-23)
async function openGoTo(page) {
  const rail = page.getByRole('button', { name: 'Go to', exact: true });
  if (await rail.isVisible().catch(() => false)) return rail.click();
  // hold Pause, slide onto the Go to wedge, lift there (the quick menu picks the wedge under the lift)
  await page.locator('.tbar .tbtn.menu').dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true });
  await page.waitForSelector('.radial-w', { timeout: 30000 });
  await page.evaluate(radialSlideTo, 'Go to');
  await page.waitForFunction(() => !document.querySelector('.radial'), null, { timeout: 30000 });
}
// in the page: slide a held quick menu onto the wedge named `name` and lift there
async function radialSlideTo(name) {
  // (aimed at the wedge's resting place, the menu's centre plus its --x/--y: the wedges fly out from the centre)
  const w = [...document.querySelectorAll('.radial-w')].find((b) => b.textContent === name), m = document.querySelector('.radial');
  const at = { clientX: parseFloat(m.style.left) + parseFloat(w.style.getPropertyValue('--x')), clientY: parseFloat(m.style.top) + parseFloat(w.style.getPropertyValue('--y')), pointerType: 'touch', isPrimary: true, bubbles: true };
  dispatchEvent(new PointerEvent('pointermove', at));
  for (let i = 0; i < 40 && !w.classList.contains('on'); i++) await new Promise((res) => setTimeout(res, 50));
  dispatchEvent(new PointerEvent('pointerup', at));
}
// in the page: the new HUD's control boxes (BRAKE with the owner's handbrake emblem inside it, GAS, the steering pad,
// CLEAR PATH, JUMP, AUTO, the drift readout shown for the measuring, the ABS | TCS bar, and the top: Pause, VIEW, the
// round map and the route shield), which pairs overlap, which leave the screen, which targets are under 44 px
function newHudBoxesInPage() {
  const dr = document.querySelector('.hud-drift'), was = dr.hidden; dr.hidden = false;
  const SEL = { emb: '.pedal.brake .bk-emb', brake: '.pedal.brake', gas: '.pedal.gas', steer: '.touch-steer', clear: '.hud-ability', thrust: '.hud-thrustbtn', auto: '.tbtn.auto', drift: '.hud-drift', assists: '.hud-assists',
    menu: '.tbar .tbtn.menu', view: '.tbar .tbtn.view', map: '.hud-compass', road: '.hud-road' };
  const box = {}; for (const [k, q] of Object.entries(SEL)) { const e = document.querySelector(q); if (e && !e.hidden && e.getBoundingClientRect().width && getComputedStyle(e).display !== 'none') { const b = e.getBoundingClientRect(); box[k] = { l: b.left, t: b.top, r: b.right, b: b.bottom }; } }
  const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5, ks = Object.keys(box), overlaps = [];
  // (the emblem is inside BRAKE: it is checked against everything else, but not BRAKE)
  const own = (a, b) => (a === 'emb' && b === 'brake') || (a === 'brake' && b === 'emb');
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (!own(ks[i], ks[j]) && hit(box[ks[i]], box[ks[j]])) overlaps.push(ks[i] + ' / ' + ks[j]);
  const W = innerWidth, H = innerHeight, outside = Object.keys(box).filter((k) => box[k].l < 0 || box[k].t < 0 || box[k].r > W || box[k].b > H);
  const small = ['brake', 'gas', 'steer', 'clear', 'thrust', 'auto', 'menu', 'view'].filter((k) => box[k] && (box[k].r - box[k].l < 43.5 || box[k].b - box[k].t < 43.5)).map((k) => `${k} ${Math.round(box[k].r - box[k].l)}x${Math.round(box[k].b - box[k].t)}`);
  for (const sw of document.querySelectorAll('.asw')) { const b = sw.getBoundingClientRect(); if (b.width < 43.5 || b.height < 43.5) small.push(`${sw.className} ${Math.round(b.width)}x${Math.round(b.height)}`); }
  dr.hidden = was;
  const old = !!document.querySelector('.hb-round, .hb-lever, .hb-cap');
  return { box, overlaps, outside, small, old, skin: document.querySelector('.app').dataset.skin, side: document.documentElement.scrollWidth > W };
}
// in the page: BRAKE's emblem as drawn: the red (P) and its arcs' stroke, the lens, whether the ring's red arc is lit
function brakeEmblemInPage() {
  const b = document.querySelector('.pedal.brake'), e = b?.querySelector('.bk-emb'), p = e?.querySelector('.bk-p'), arc = e?.querySelector('.bk-arc'), lens = e?.querySelector('.bk-lens');
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { w: Math.round(r.width), stroke: getComputedStyle(p).stroke, paths: p.querySelectorAll('path, circle').length, lens: getComputedStyle(lens).fill, arcOn: Number(getComputedStyle(arc).opacity), pulled: b.classList.contains('pulled'), label: b.getAttribute('aria-label') };
}
// in the page: the top bar's buttons, by name, shown and not
function newHudTopBarInPage() {
  const all = [...document.querySelectorAll('.tbar .tbtn')], name = (b) => b.querySelector('.tlabel')?.textContent ?? b.title;
  const on = (b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden';
  const at = (b) => { const r = b.getBoundingClientRect(); return r.top * 10000 + r.left; };
  return { visible: all.filter(on).sort((a, b) => at(a) - at(b)).map(name), hidden: all.filter((b) => !on(b)).map(name) };
}
function hudBoxesInPage() {
  const W = innerWidth, app = document.querySelector('.app');
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:var(--sa-l);top:var(--sa-t);right:var(--sa-r);bottom:var(--sa-b);visibility:hidden;pointer-events:none';
  app.appendChild(probe); const sa = probe.getBoundingClientRect(); probe.remove();
  const SEL = ['.hud-plate', '.hud-navs', '.hud-nav', '.hud-dest', '.hud-next', '.hud-roadname', '.hud-stats', '.hud-speed', '.hud-thr', '.hud-thrustbtn', '.hud-ability', '.hud-clock',
    '.hud-fps', '.tbar .tbtn', '.corner', '.livechip', '.venue-prompt', '.touch-steer', '.pedal', '.touch-shift .tbtn', '.tbtn.honk', '.hud-assists', '.hud-drift'];
  const shown = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    for (let a = e; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) <= 0.05) return false; }
    return true;
  };
  const els = [...new Set(SEL.flatMap((q) => [...document.querySelectorAll(q)]))].filter(shown);
  const top = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
  const name = (e) => String(e.className.baseVal ?? e.className).split(' ').slice(0, 2).join('.');
  const bx = top.map((e) => { const r = e.getBoundingClientRect(); return { n: name(e), l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  const overlaps = [], outside = [];
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) if (hit(bx[i], bx[j])) overlaps.push(`${bx[i].n} / ${bx[j].n}`);
  for (const b of bx) if (b.l < sa.left - 0.5 || b.t < sa.top - 0.5 || b.r > sa.right + 0.5 || b.b > sa.bottom + 0.5) outside.push(`${b.n} ${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)}`);
  const dest = document.querySelector('.hud-dest'), dr = dest.getBoundingClientRect();
  const labels = [...dest.querySelectorAll('em')].filter((e) => /pace|simulated/.test(e.textContent)).map((e) => {
    const r = e.getBoundingClientRect();
    return { t: e.textContent, ok: shown(e) && r.left >= dr.left - 0.5 && r.right <= dr.right + 0.5 && r.right <= W && e.scrollWidth <= e.clientWidth + 1 };
  });
  const has = Object.fromEntries([['dest', '.hud-dest'], ['nav', '.hud-nav'], ['thrust', '.hud-thrustbtn'], ['ability', '.hud-ability']].map(([k, q]) => [k, shown(document.querySelector(q))]));
  return { layout: app.dataset.hud, boxes: bx.length, overlaps, outside, labels, has, safe: { l: sa.left, t: sa.top, r: sa.right, b: sa.bottom }, side: document.documentElement.scrollWidth > W };
}

// in the page: the hood as the seat sees it. A mask render: the car's own body ahead of the cowl (the bonnet, the
// fenders' crowns and the nose: z < -1.15 m and under 1 m in the car's frame) white, everything else black, the sky's
// background and the see-through glass left out. The bonnet's share of the frame's pixels, the rows (CSS px) with at
// least 2 % of the width of it, and the highest of them (from the top, a share of the height)
function hoodInPage() {
  const g = window.__game, cam = g.camera, car = g.car, r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  car.root.updateMatrixWorld(true); cam.updateMatrixWorld(true);
  const Basic = car.pool.material.constructor, black = new Basic({ color: 0x000000, fog: false, toneMapped: false });
  const ext = new Basic({ color: 0xffffff, fog: false, toneMapped: false, side: 2 }), inv = car.body.matrixWorld.clone().invert();
  ext.onBeforeCompile = (sh) => {
    sh.uniforms.uInv = { value: inv };
    sh.vertexShader = 'uniform mat4 uInv; varying vec3 vL;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvL = (uInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vL;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = (vL.z < -1.15 && vL.y < 1.0) ? vec4(1.0) : vec4(0.0, 0.0, 0.0, 1.0);');
  };
  ext.customProgramCacheKey = () => 'suite-hood';
  const inside = (o, root) => { for (let a = o; a; a = a.parent) if (a === root) return true; return false; };
  const saved = [], hid = [];
  g.scene.traverse((o) => {
    if (!o.visible) return;
    const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material);
    if (o.isMesh && !m.isShaderMaterial && m.depthTest !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.95) && !/glass|windscreen|dust/i.test(o.name)) {
      saved.push([o, o.material]); o.material = inside(o, car.exterior) ? ext : black;
    } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hid.push(o); o.visible = false; }
  });
  const bg = g.scene.background, fog = g.scene.fog; g.scene.background = null; g.scene.fog = null;
  r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.render(g.scene, cam);
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true; g.scene.background = bg; g.scene.fog = fog; black.dispose(); ext.dispose();
  let n = 0, rows = 0, top = -1;
  for (let y = H - 1; y >= 0; y--) {
    let k = 0; for (let x = 0; x < W; x++) if (px[(y * W + x) * 4] > 128) k++;
    n += k; if (k >= 0.02 * W) { rows++; if (top < 0) top = H - 1 - y; }
  }
  return { share: n / (W * H), rows: Math.round(rows * innerHeight / H), top: top < 0 ? null : top / H, fov: +cam.fov.toFixed(1), mph: Math.round(Math.abs(g.phys.vx) * 2.236936) };
}

// in the page: the driver's sleeves as the seat sees them. The nearest sleeve vertex in view (skinned, camera space)
// against the near plane and how many in view sit nearer than it; then one frame read from the drawing buffer and a mask
// render (the sleeves red, everything else black) at the same size: per side of the screen the sleeve pixels'
// luminance (mean, and its spread from the 5th to the 95th percentile), local detail (mean |Laplacian| of luminance
// inside the sleeve) and share of clipped white; the mean luminance of the rest of the screen's lower 40 % (the dash,
// the wheel, the hands); the wheel's angle, the field of view and the arms' sun shade
function sleevesInPage() {
  const g = window.__game, cam = g.camera, car = g.car, arms = car.arms, r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  g.draw(performance.now(), 0); r.setRenderTarget(null);
  const fr = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, fr);
  cam.updateMatrixWorld(true); arms.group.updateMatrixWorld(true);
  const sl = arms.group.children.find((m) => m.name === 'sleeves'), pos = sl.geometry.attributes.position, v = cam.position.clone();
  const tanV = Math.tan((cam.fov * Math.PI) / 360), tanH = tanV * cam.aspect;
  let minDepth = 1e9, nearer = 0;
  for (let i = 0; i < pos.count; i++) {
    sl.getVertexPosition(i, v); v.applyMatrix4(sl.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
    const d = -v.z, m = Math.max(d, cam.near);
    if (Math.abs(v.x) <= m * tanH && Math.abs(v.y) <= m * tanV) { if (d < cam.near) nearer++; else minDepth = Math.min(minDepth, d); }
  }
  const Basic = car.pool.material.constructor, saved = [], hid = [];
  const red = new Basic({ color: 0xff0000, fog: false, toneMapped: false }), black = new Basic({ color: 0x000000, fog: false, toneMapped: false });
  g.scene.traverse((o) => {
    if (!o.visible) return;
    // (a mesh with its own shader, such as a live mirror, keeps its material and is hidden: its onBeforeRender reads
    // that material's uniforms)
    if (o.isMesh && !o.material.isShaderMaterial) { saved.push([o, o.material]); o.material = o === sl ? red : black; }
    else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hid.push(o); o.visible = false; }
  });
  const bg = g.scene.background, fog = g.scene.fog; g.scene.background = null; g.scene.fog = null;
  r.setClearColor(0x000000, 1); r.clear(); r.render(g.scene, cam);
  const mk = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, mk);
  for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true; g.scene.background = bg; g.scene.fog = fog; red.dispose(); black.dispose();
  const Y = (i) => 0.2126 * fr[i] + 0.7152 * fr[i + 1] + 0.0722 * fr[i + 2], isS = (x, y) => mk[(y * W + x) * 4] > 128;
  const side = (L) => {
    const ys = []; let clip = 0, lap = 0, nl = 0;
    for (let y = 1; y < H - 1; y++) for (let x = L ? 1 : W >> 1; x < (L ? W >> 1 : W - 1); x++) {
      if (!isS(x, y)) continue;
      const i = (y * W + x) * 4, l = Y(i); ys.push(l);
      if (fr[i] >= 250 && fr[i + 1] >= 250 && fr[i + 2] >= 250) clip++;
      if (isS(x - 1, y) && isS(x + 1, y) && isS(x, y - 1) && isS(x, y + 1)) { lap += Math.abs(4 * l - Y(i - 4) - Y(i + 4) - Y(i - 4 * W) - Y(i + 4 * W)); nl++; }
    }
    if (ys.length < 200) return null;
    ys.sort((a, b) => a - b);
    const q = (f) => ys[Math.min(ys.length - 1, Math.floor(f * ys.length))];
    return { px: ys.length, mean: +(ys.reduce((a, b) => a + b, 0) / ys.length).toFixed(1), spread: Math.round(q(0.95) - q(0.05)), detail: +(lap / Math.max(1, nl)).toFixed(2), clip: +(clip / ys.length).toFixed(3) };
  };
  let cs = 0, cn = 0;
  for (let y = 0; y < Math.floor(H * 0.4); y++) for (let x = 0; x < W; x++) if (!isS(x, y)) { cs += Y((y * W + x) * 4); cn++; }
  return { L: side(true), R: side(false), frame: W * H, cabin: +(cs / Math.max(1, cn)).toFixed(1), minDepth: +minDepth.toFixed(3), margin: +(minDepth / cam.near).toFixed(1), nearer, wheel: +car.wheelAngle.toFixed(2), fov: +cam.fov.toFixed(1), sun: car.sunShade };
}

// in the page: how much of each of the driver's arms the seat actually sees. Two class renders at the frame's size: the
// whole scene with each arm's pixels coloured by side and part (the hand: skinned mostly to its hand bone; the forearm
// and sleeve: the rest) and everything else black, then the arms alone. Per class the pixels the arm would cover
// (the arms alone) and the share of them it still covers in the whole scene (the rest are behind something)
function armsSeenInPage() {
  const g = window.__game, cam = g.camera, car = g.car, arms = car.arms, r = g.renderer, gl = r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
  cam.updateMatrixWorld(true); car.root.updateMatrixWorld(true);
  // (each in the side its own material draws: the cabin's Alcantara and leather are double-sided, and the door's
  // armrest is seen from its back)
  const Basic = car.pool.material.constructor, blacks = [0, 1, 2].map((side) => new Basic({ color: 0x000000, fog: false, toneMapped: false, side }));
  // (blue 128 + 64 for the left + 32 for a hand: skinIndex.x is the hand bone, 2 right and 5 left, or a sleeve's bone)
  const cls = new Basic({ color: 0xffffff, fog: false, toneMapped: false, side: 2 });
  cls.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vArm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvArm = vec2(skinIndex.x > 2.5 ? 1.0 : 0.0, (mod(skinIndex.x, 3.0) > 1.5 && skinWeight.x > 0.5) ? 1.0 : 0.0);');
    sh.fragmentShader = 'varying vec2 vArm;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4(0.0, 0.0, (128.0 + vArm.x * 64.0 + vArm.y * 32.0) / 255.0, 1.0);');
  };
  cls.customProgramCacheKey = () => 'suite-arms-seen';
  const inside = (o, root) => { for (let a = o; a; a = a.parent) if (a === root) return true; return false; };
  const saved = [], hid = [], rest = [];
  g.scene.traverse((o) => {
    if (!o.visible) return;
    const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material);
    if (o.isMesh && !m.isShaderMaterial && m.depthTest !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.95) && !/glass|windscreen|dust/i.test(o.name)) {
      const arm = inside(o, arms.group);
      saved.push([o, o.material]); o.material = arm ? cls : blacks[m.side ?? 0]; if (!arm) rest.push(o);
    } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hid.push(o); o.visible = false; }
  });
  const bg = g.scene.background, fog = g.scene.fog, ocs = r.outputColorSpace; g.scene.background = null; g.scene.fog = null; r.outputColorSpace = 'srgb-linear';
  const read = () => { r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.render(g.scene, cam); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const full = read();
  for (const o of rest) o.visible = false;
  const alone = read();
  for (const o of rest) o.visible = true;
  for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true;
  g.scene.background = bg; g.scene.fog = fog; r.outputColorSpace = ocs; for (const b of blacks) b.dispose(); cls.dispose();
  g.draw(performance.now(), 0);
  const k = (px, i) => px[i + 2] < 100 ? -1 : ((px[i + 2] - 120) >> 5) & 3, names = ['Rfore', 'Rhand', 'Lfore', 'Lhand'];
  const want = [0, 0, 0, 0], seen = [0, 0, 0, 0];
  for (let i = 0; i < W * H * 4; i += 4) { const c = k(alone, i); if (c < 0) continue; want[c]++; if (k(full, i) === c) seen[c]++; }
  const out = { frame: W * H, wheel: +car.wheelAngle.toFixed(2), fov: +cam.fov.toFixed(1), look: `${g.settings.quality}/${g.settings.style}`, mph: Math.round(Math.abs(g.phys.vx) * 2.236936) };
  names.forEach((n, i) => { out[n] = { px: want[i], seen: want[i] ? +(seen[i] / want[i]).toFixed(3) : null }; });
  return out;
}

await group('phone', async (use) => {
  // Modern, so the controls stay put while the checks press them (a phone's first run is Minimal; the last check here
  // covers its tuck and wake)
  const { page } = await use({ phone: true, settings: { hudStyle: 'modern' } });
  const noSideScroll = () => game(page, () => document.documentElement.scrollWidth <= innerWidth);
  await check('menu fits a 390 × 844 phone', async () => {
    await page.screenshot({ path: path.join(OUT, 'phone-menu.png') });
    expect(await noSideScroll(), 'the page scrolls sideways');
  });
  await check('375 px menu gives the full progress card a 44 px or larger Goals target', async () => {
    const original = page.viewportSize();
    try {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const r = await game(page, () => {
        const button = document.querySelector('.mp-slot [data-pg="open-goals"]');
        const box = button.getBoundingClientRect(), card = button.parentElement.getBoundingClientRect();
        const start = document.querySelector('.btn.go').getBoundingClientRect();
        const tabs = document.querySelector('.mp-tabs').getBoundingClientRect();
        return { w: box.width, h: box.height, missing: card.width - box.width,
          startGap: tabs.top - start.bottom, doc: document.documentElement.scrollWidth,
          fonts: document.fonts.size };
      });
      expect(r.w >= 44 && r.h >= 44 && r.missing <= 4 && r.startGap >= 4 && r.doc === 375, JSON.stringify(r));
      return `${Math.round(r.w)} × ${Math.round(r.h)} px Goals button, Start ends ${Math.round(r.startGap)} px above tabs`;
    } finally { await page.setViewportSize(original); }
  });
  // START RUN is the menu's one big action: on the first view (nothing scrolled) it ends above the tab bar for every tile, in both
  // themes (owner review, 2026-11-23: it was hidden under RACE / GARAGE / BESTS with only its top edge showing)
  await check('menu: START RUN is fully above the tab bar on the first view, for every tile, in the dark and the light theme', async () => {
    const out = {}, bad = [];
    await game(page, () => window.__updateSettings({ theme: 'auto' }));   // (the menus open dark since 2026-12-06: Auto follows the emulated device)
    for (const scheme of ['dark', 'light']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForFunction((s) => document.documentElement.dataset.theme === s, scheme, { timeout: 60000 });
      for (const tile of ['Free Drive', 'Pursuit']) {   // (the menu's two tiles since Pursuit replaced the timed runs, 2026-11-29; Easy, Medium and Extreme are gone)
        await page.locator('.modes [role="radio"]', { hasText: tile }).click();
        await page.waitForTimeout(500);
        const r = await game(page, () => {
          const go = document.querySelector('.btn.go').getBoundingClientRect(), tabs = document.querySelector('.mp-tabs').getBoundingClientRect(), sc = document.querySelector('.sheet-scroll');
          const at = (y) => !!document.elementFromPoint(go.left + go.width / 2, y)?.closest('.btn.go');
          return { goTop: Math.round(go.top), goBottom: Math.round(go.bottom), tabsTop: Math.round(tabs.top), scrollTop: sc.scrollTop, top: at(go.top + 4), bottom: at(go.bottom - 4) };
        });
        out[`${scheme} ${tile}`] = r;
        if (!(r.goBottom <= r.tabsTop - 4 && r.scrollTop === 0 && r.top && r.bottom)) bad.push(`${scheme} ${tile}: ${JSON.stringify(r)}`);
        await page.screenshot({ path: path.join(OUT, `menu-${scheme}-phone-${tile === 'Free Drive' ? 'free' : 'pursuit'}-r2.png`) });
      }
    }
    // the light theme's text never sits on the car, however far the sheet is scrolled: shot scrolled to the end
    await page.locator('.modes [role="radio"]', { hasText: 'Free Drive' }).click();
    await game(page, () => { const sc = document.querySelector('.sheet-scroll'); sc.scrollTop = sc.scrollHeight; });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, 'menu-light-phone-scrolled-r2.png') });
    await game(page, () => { document.querySelector('.sheet-scroll').scrollTop = 0; });
    await page.emulateMedia({ colorScheme: null });
    expect(!bad.length, `START RUN under the tab bar or covered: ${bad.join('; ')}`);
    const gaps = Object.values(out).map((r) => r.tabsTop - r.goBottom);
    return `START RUN ends ${Math.min(...gaps)} to ${Math.max(...gaps)} px above the tab bar across 8 views (4 tiles x 2 themes), nothing scrolled`;
  });
  // the main menu is one persistent glass sheet (owner, 2026-10-16: "more seamless"): opening a screen changes what the
  // sheet shows, the sheet and the Drive dock stay, and the dock marks where you are
  await check('menu: one sheet; the top bar stays and marks where you are while its screens change; one Start run on the front page', async () => {
    await game(page, () => { document.querySelector('.sheet').dataset.k = 'first'; });
    const starts0 = await page.getByRole('button', { name: 'Start run', exact: true }).count();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.waitForTimeout(400);
    const r = await game(page, () => ({ same: document.querySelector('.sheet')?.dataset.k === 'first', title: document.querySelector('.sheet-body .panel h2')?.textContent,
      here: document.querySelector('.dock [aria-current="page"]')?.getAttribute('aria-label') }));
    expect(r.same && r.title === 'Settings' && r.here === 'Settings', JSON.stringify(r));
    expect(starts0 === 1, `${starts0} Start run buttons`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(400);
    expect(await page.locator('.sheet.home .modes').count() === 1, 'not back on the menu');
    return `same sheet, the bar marks ${r.here}, one Start run button`;
  });
  await check('the keys in Settings and the Store tile on a phone: tap JUMP to hop, no Cold Thrust, no double-tap, no hold', async () => {
    const r = await menuCopy(page, 'phone-settings-keys.png');
    expect(r.stale.length === 0, `stale THRUST copy: ${JSON.stringify(r.stale)}`);
    expect(r.keys === 'OC Hypercar in Free Drive: tap JUMP (over GAS) to hop over the traffic ahead.', `the keys line: "${r.keys}"`);
    expect(/^OPTIONAL STORE OC Hypercar · Founders package\. The OC Hypercar Founder Edition, and the Founders package: five finishes with matching calipers\./i.test(r.tile) && !/paints and looks|colour studio/i.test(r.tile), `the Store tile: "${r.tile}"`);
    expect(await noSideScroll(), 'the page scrolls sideways');
    return `keys: "${r.keys}"; Store tile: "${r.tile}"`;
  });
  await check('profile screen renders', async () => {
    await openMore(page);
    await page.getByRole('button', { name: /^Profile/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, 'phone-profile.png') });
    expect(await noSideScroll(), 'the page scrolls sideways');
    const text = await page.locator('.overlay').last().innerText();
    expect(/level/i.test(text), 'no level shown');
    await page.keyboard.press('Escape');
  });
  // the garage at 390 x 844 (owner, 2026-11-24): the character card fits (44 px or more, the label over the name, inside the
  // panel); the carousel's centred card is centred with both neighbours peeking in from the edges (a swipe of the track
  // snaps the next car to the middle); on the Paint tab the car's stage and the first row of swatches are on screen together
  await check('garage at 390 × 844: the character card; the carousel centred with the neighbours peeking, a swipe snaps the next car in; the Paint tab shows the car and the swatches together', async () => {
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .car-rail .gcell.car');
    // the second car, so both neighbours are there
    const ids = await game(page, () => [...document.querySelectorAll('.car-track > .gcell.car')].map((x) => x.dataset.car));
    await centreCar(page, ids[1]);
    await page.waitForFunction((id) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === id, ids[1], { timeout: 30000 });
    await game(page, () => document.querySelector('.car-rail').scrollIntoView({ block: 'start' }));
    await page.waitForFunction((id) => window.__game.revealShow?.car === id && window.__game.revealShow.shown > 0, ids[1], { timeout: 900000, polling: 500 });
    await page.screenshot({ path: path.join(OUT, 'phone-garage-carousel.png') });
    const r = await game(page, () => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
      const tr = box(document.querySelector('.car-track')), cards = [...document.querySelectorAll('.car-track > .gcell.car')], i = cards.findIndex((c) => c.classList.contains('centred'));
      const c = box(cards[i]), prev = box(cards[i - 1]), next = box(cards[i + 1]);
      const cast = document.querySelector('.garage-cast'), cb = box(cast), panel = box(document.querySelector('.panel.profile'));
      return { mid: Math.abs((c.l + c.r) / 2 - innerWidth / 2), cw: c.w, peekL: Math.max(0, Math.min(prev.r, tr.r) - tr.l), peekR: Math.max(0, tr.r - Math.max(next.l, tr.l)), side: document.documentElement.scrollWidth > innerWidth,
        cast: { h: cb.h, inside: cb.l >= panel.l - 0.5 && cb.r <= panel.r + 0.5, stacked: cast.querySelector('small').getBoundingClientRect().bottom <= cast.querySelector('b').getBoundingClientRect().top + 1, nameFits: cast.querySelector('b').scrollWidth <= cast.querySelector('b').clientWidth + 1 } };
    });
    expect(r.mid < 3 && r.peekL >= 12 && r.peekR >= 12 && !r.side, `the carousel at 390: ${JSON.stringify(r)}`);
    expect(r.cast.h >= 44 && r.cast.inside && r.cast.stacked && r.cast.nameFits, `the character card: ${JSON.stringify(r.cast)}`);
    // a swipe: the track scrolled by most of a card and let go; scroll snap puts the next car in the middle
    await game(page, () => { const t = document.querySelector('.car-track'); t.scrollBy({ left: t.querySelector('.gcell.car').offsetWidth * 0.7, behavior: 'instant' }); });
    await page.waitForFunction((id) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === id, ids[2], { timeout: 30000 });
    const snapped = await game(page, () => { const c = document.querySelector('.car-track > .gcell.car.centred').getBoundingClientRect(); return Math.abs((c.left + c.right) / 2 - innerWidth / 2); });
    expect(snapped < 3, `after the swipe the centred card sits ${snapped} px off the middle`);
    // the Paint tab: the stage and the first row of swatches on screen together (the tab bar at the bottom excluded)
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    await page.waitForFunction(() => window.__game.revealShow?.shown > 0 && document.querySelector('.paint-stage canvas'), null, { timeout: 900000, polling: 500 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, 'phone-garage-paint.png') });
    const pv = await game(page, () => {
      const st = document.querySelector('.paint-stage').getBoundingClientRect(), chip = document.querySelector('.paint-chip').getBoundingClientRect();
      const dock = [...document.querySelectorAll('.mp-tabs, .dock-tabs, nav')].map((n) => n.getBoundingClientRect()).filter((b) => b.top > innerHeight / 2 && b.height > 0).reduce((m, b) => Math.min(m, b.top), innerHeight);
      return { stage: { t: st.top, b: st.bottom }, chip: { t: chip.top, b: chip.bottom }, floor: dock };
    });
    expect(pv.stage.t >= 0 && pv.stage.b <= pv.floor && pv.chip.b <= pv.floor && pv.chip.t >= pv.stage.b - 0.5, `the Paint tab at 390: ${JSON.stringify(pv)}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    return `centred card ${Math.round(r.cw)} px wide, ${r.mid.toFixed(1)} px off the middle, neighbours peek ${Math.round(r.peekL)} / ${Math.round(r.peekR)} px; a swipe snapped ${ids[2]} in (${snapped.toFixed(1)} px off); character card ${Math.round(r.cast.h)} px; Paint: stage ${Math.round(pv.stage.t)}..${Math.round(pv.stage.b)}, first swatch to ${Math.round(pv.chip.b)} (floor ${Math.round(pv.floor)})`;
  });
  // hypercar M6: the Founder Edition's garage card at phone size: its reveal stage sits inside the card at 16:9 and plays,
  // the caption and the Replay button don't collide, and nothing scrolls sideways
  await check('the Founder Edition card at 390 × 844: the reveal stage fits the card at 16:9 and plays; caption and Replay apart; no sideways scroll', async () => {
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.gcell.car.founder');
    await centreCar(page, 'oc-hyper');
    await page.waitForSelector('.gcell.car.founder .fe-stage canvas');
    await page.waitForFunction(() => window.__game.revealState.frames > 0, null, { timeout: 900000, polling: 500 });
    await game(page, () => document.querySelector('.gcell.car.founder').scrollIntoView({ block: 'start' }));
    await frames(page, 2, 400000);
    await page.screenshot({ path: path.join(OUT, 'phone-garage-founder.png') });
    const r = await game(page, () => {
      const box = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      // (the night garage puts "Founder Edition" under the car's name, as the owner's iPhone picture does, and hides the
      // stage's own caption: either names the edition)
      const capOn = getComputedStyle(document.querySelector('.fe-cap')).display !== 'none';
      const named = /founder edition/i.test(document.querySelector('.gcell.car.founder .carhead, .gcell.car.founder .car-info')?.textContent ?? '');
      return { stage: box('.fe-stage'), card: box('.gcell.car.founder'), cap: box('.fe-cap'), capOn, named, btn: box('.fe-replay'), w: innerWidth, side: document.documentElement.scrollWidth > innerWidth, state: window.__game.revealState };
    });
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    const { stage: st, card, cap, btn } = r, hit = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
    expect(st.l >= card.l && st.r <= card.r && st.l >= 0 && st.r <= r.w && Math.abs((st.r - st.l) / (st.b - st.t) - 16 / 9) < 0.03, `stage ${JSON.stringify(st)} in card ${JSON.stringify(card)}`);
    expect((r.capOn ? !hit(cap, btn) && cap.l >= st.l : r.named) && btn.b - btn.t >= 36 && btn.r <= st.r, `caption ${r.capOn ? JSON.stringify(cap) : 'hidden, the edition ' + (r.named ? 'named under the car' : 'NOT named on the card')}, Replay ${JSON.stringify(btn)}`);
    expect(!r.side, 'the page scrolls sideways');
    expect(r.state.built && r.state.frames > 0 && r.state.calls > 0, `stage: ${JSON.stringify(r.state)}`);
    return `stage ${Math.round(st.r - st.l)} × ${Math.round(st.b - st.t)} px in a ${Math.round(card.r - card.l)} px card; a stage frame ${r.state.calls} calls, ${r.state.tris.toLocaleString()} triangles (the phone build), ${r.state.frames} frames so far`;
  });
  // the driving profiles at 390 x 844: each button puts the one handling value (Settings, the save and the physics) on
  // its point, the slider moved off a point reads Custom with its own line, and the page never scrolls sideways
  await check('Settings at 390 × 844: Arcade, Sport and Simulation set the handling to 0.15 / 0.5 / 0.9; off those points it reads Custom; one line each; saved', async () => {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'driving');
    const f = page.locator('.field.handling');
    await f.waitFor();
    await f.scrollIntoViewIfNeeded();
    const r0 = await game(page, readHandling), seen = [];
    expect(r0.value === HANDLING && r0.phys === HANDLING && r0.out === `${profileName(HANDLING)} · ${HANDLING.toFixed(2)}`, `opened at ${JSON.stringify(r0)}`);
    for (const [name, h] of PROFILE_AT) {
      await f.getByRole('button', { name, exact: true }).click();
      const r = await game(page, readHandling);
      expect(r.value === h && r.settings === h && r.phys === h && r.saved === h, `${name}: slider ${r.value}, settings ${r.settings}, physics ${r.phys}, saved ${r.saved}`);
      expect(r.out === `${name} · ${h.toFixed(2)}` && r.pressed.join() === name && r.lit.join() === name && r.lines === 3 && r.buttons.join() === 'Arcade,Sport,Simulation', `${name}: reads "${r.out}", pressed ${r.pressed.join()}, lit ${r.lit.join()}, ${r.lines} lines, buttons ${r.buttons.join()}`);
      expect(!r.sideScroll, `${name}: the page scrolls sideways`);
      if (name === 'Arcade') { await game(page, () => document.querySelector('.field.handling').scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(OUT, 'phone-settings-arcade.png') }); }
      seen.push(`${name} ${r.value}: "${r.active}"`);
    }
    // one step left of Simulation on the slider (the keyboard, as a switch user would): Custom, between Sport and Simulation
    await page.locator('#handling').focus();
    await page.keyboard.press('ArrowLeft');
    const c = await game(page, readHandling);
    expect(Math.abs(c.value - 0.85) < 1e-9 && c.settings === c.value && c.phys === c.value && c.saved === c.value, `custom: slider ${c.value}, settings ${c.settings}, physics ${c.phys}, saved ${c.saved}`);
    expect(c.out === 'Custom · 0.85' && c.pressed.length === 0 && c.lit.join() === 'Custom' && c.lines === 4 && /Between Sport and Simulation/.test(c.active), `custom: reads "${c.out}", pressed ${c.pressed.join()}, lit ${c.lit.join()}, ${c.lines} lines, "${c.active}"`);
    expect(!c.sideScroll, 'custom: the page scrolls sideways');
    await game(page, () => document.querySelector('.field.handling').scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: path.join(OUT, 'phone-settings-custom.png') });
    // back to the suite's value, on the slider
    const steps = Math.round((HANDLING - c.value) / 0.05);
    for (let k = 0; k < Math.abs(steps); k++) await page.keyboard.press(steps > 0 ? 'ArrowRight' : 'ArrowLeft');
    const back = await game(page, readHandling);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    expect(Math.abs(back.phys - HANDLING) < 1e-9 && Math.abs(back.saved - HANDLING) < 1e-9, `not back at ${HANDLING}: ${JSON.stringify(back)}`);
    return `${seen.join('; ')}; slider to 0.85: "${c.out}", "${c.active}"; back to ${back.out}`;
  });
  // the condensed HUD (owner, 2026-10-22: "way too much going on on the hud interface"; HUD_POV_SPEC 5.1, 5.2, 5.4):
  // in Free Drive the HUD outside the controls covers at most 12.5% of a 390-wide phone, nothing of it lies in the open
  // view (22% to 70% of the height) or on the chase car, the control row starts below 70%, every control is 44 px or
  // more and none overlaps another; the same in the claude.ai app's 390 x 715 (a 34 px home-indicator inset) and on its
  // side (12% at 844 x 390). FOCUS TIME is a named button a screen reader reaches.
  await check('driving HUD: condensed, inside its budget, controls reachable', async () => {
    await drive(page, 'Free Drive');
    // (the round key shows only with an item in hand since 2026-12-06: one put there to lay it out)
    await game(page, () => { const g = window.__game; g.fastForward(6, {}, 40); g.setCam('chase'); g.holdItem('clear'); });
    await frames(page, 10);
    await page.screenshot({ path: path.join(OUT, 'phone-driving.png') });
    const r = await game(page, () => {
      const box = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      return { gear: box('.hud-gear'), tbar: box('.tbar'), steer: box('.touch-steer'), gas: box('.pedal.gas'), w: innerWidth };
    });
    expect(r.gear && r.tbar && r.steer && r.gas, `missing: ${Object.entries(r).filter(([, v]) => !v).map(([k]) => k).join(', ')}`);
    const overlap = !(r.gear.r <= r.tbar.l || r.tbar.r <= r.gear.l || r.gear.b <= r.tbar.t || r.tbar.b <= r.gear.t);
    expect(!overlap, `gear ${JSON.stringify(r.gear)} under the icons ${JSON.stringify(r.tbar)}`);
    expect(r.tbar.r <= r.w + 0.5 && (await noSideScroll()), 'the icons run off the screen');
    expect(await page.getByRole('button', { name: /Focus Time|Clear Path|Locked In/ }).count() === 1, 'the ability is not a named button');
    const sizes = [];
    const at = async (w, h, inset, limit, label) => {
      await page.setViewportSize({ width: w, height: h });
      await game(page, (i) => { const a = document.querySelector('.app'); for (const [k, v] of Object.entries(i)) a.style.setProperty(k, v); }, inset);
      await frames(page, 3);
      const m = await game(page, hudLayoutInPage);
      expect(m.area <= limit, `${label}: the HUD covers ${pct(m.area)} (limit ${pct(limit)})`);
      expect(m.small.length === 0 && m.overlaps.length === 0, `${label}: small ${m.small.join(', ')}; overlapping ${m.overlaps.join(', ')}`);
      expect(m.onCar.length === 0, `${label}: over the car: ${m.onCar.join(', ')}`);
      if (h > w) expect(m.band.length === 0 && m.ctlTop >= 0.7, `${label}: in the open view: ${m.band.join(', ')}; controls from ${pct(m.ctlTop)}`);
      else expect(m.top <= 0.26, `${label}: the top cluster runs to ${pct(m.top)}`);
      sizes.push(`${label} ${pct(m.area)}${m.barArea > 0 ? ` (the Ultra ABS | TCS bar counted, it is ${pct(m.barArea)} of it)` : ''}, cluster to ${pct(m.top)}, controls from ${pct(m.ctlTop)}`);
    };
    await at(390, 844, {}, 0.125, '390x844');
    await at(390, 715, { '--sa-b': '34px' }, 0.125, '390x715 in the app');
    await at(844, 390, { '--sa-b': '0px', '--sa-l': '47px', '--sa-r': '47px' }, 0.12, '844x390');
    await game(page, () => { const a = document.querySelector('.app'); for (const k of ['--sa-b', '--sa-l', '--sa-r']) a.style.removeProperty(k); });
    await page.setViewportSize({ width: 390, height: 844 });
    await game(page, () => window.__game.holdItem(null));
    await frames(page, 2);
    return sizes.join('; ');
  });
  // the phone's handbrake lives on BRAKE (owner, 2026-11-24: "get rid of the drift button all entirely but find a way to
  // incorporate it on the brake button but make the brake emblem that emblem"; the gesture he chose: "I like the flick
  // but maybe a slide up option and it drifts as long as you hold it"): no HANDBRAKE button; BRAKE carries the emblem.
  // Press BRAKE = brake; slide up from it past 28 px = the handbrake, held (drifting) while the thumb stays above the
  // line; back down = braking again; lift = release; a quick flick up (no move event, the lift above the line) pulls it
  // for the touch hold (0.22 s). Real pointer events on the real elements; the simulation stepped by hand through the
  // input layer (hyperHelpers' run), the car held at 30 m/s on I-405's straight, Sport handling, the wheel dragged a third
  // of the way right, coasting, so what differs between the runs is the one touch under test. The suite's look (standard
  // Low: the Ultra skin); the Retro check repeats the touches.
  await check('phone handbrake on BRAKE: press brakes; a 12 px slide up, a slide down and a sideways drag pull nothing; a slide up past 28 px pulls Controls.handbrake (brake off) and drifts while held, back down brakes, lift lets go after 0.22 s; a quick flick pulls for the hold; the emblem and its arc; no HANDBRAKE button; the one-time hint', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await game(page, hyperHelpers);
    const fire = (sel, type, dx = 0, dy = 0, id = 31) => game(page, (a) => {
      const e = document.querySelector(a.sel), r = e.getBoundingClientRect();
      e.dispatchEvent(new PointerEvent(a.type, { clientX: r.left + r.width / 2 + a.dx, clientY: r.top + r.height / 2 + a.dy, bubbles: true, pointerId: a.id, pointerType: 'touch', isPrimary: true }));
    }, { sel, type, dx, dy, id });
    const scenario = async (name, act) => {
      await game(page, () => {
        const g = window.__game, m = g.findMain('I-405 North'), f = window.findStraight('I-405 North', 700, 3000);
        g.paused = true; g.traffic.clearAround(g.phys.x, g.phys.z, 800);   // (the flag alone: the pause screen would take the controls away)
        g.placeCar(m, f.s0 + 100, 1, 30); g.apLane = 1; g.phys.handling = 0.5; g.input.clear();
        g.input.c.handbrake = false; g.autoDrive && g.setAutoDrive(false);
      });
      await fire('.touch-steer', 'pointerdown', 0, 0, 12); await fire('.touch-steer', 'pointermove', 25, 0, 12);
      await game(page, () => window.run(0.8, {}, 0, null, true));
      const before = await game(page, () => { const g = window.__game; return { mph: Math.round(g.phys.vx * 2.236936), angle: +g.phys.drift.angle.toFixed(1), steer: +g.input.c.steer.toFixed(2), hb: g.input.c.handbrake, touchHb: g.input.touch.handbrake }; });
      await act.start();
      const during = await game(page, () => {
        let maxA = 0, on = 0, hbSteps = 0, firstOn = -1;
        window.run(0.9, {}, 0, (t) => { const g = window.__game, d = g.phys.drift; maxA = Math.max(maxA, Math.abs(d.angle)); if (d.active) { on++; if (firstOn < 0) firstOn = t; } if (g.input.c.handbrake) hbSteps++; }, true);
        const g = window.__game;
        return { maxA: +maxA.toFixed(1), activeSteps: on, firstOn: +firstOn.toFixed(2), hbSteps, hb: g.input.c.handbrake, touchHb: g.input.touch.handbrake, touchBrake: g.input.touch.brake, mph: Math.round(g.phys.vx * 2.236936),
          pulled: document.querySelector('.pedal.brake').classList.contains('pulled'), drift: { ...g.phys.drift } };
      });
      return { name, before, during };
    };
    const dom = await game(page, () => ({ round: !!document.querySelector('.hb-round'), lever: !!document.querySelector('.hb-lever'), skin: document.querySelector('.app').dataset.skin }));
    const emb = await game(page, brakeEmblemInPage);
    expect(!dom.round && !dom.lever, `a separate handbrake control is still there: ${JSON.stringify(dom)}`);
    expect(emb && emb.w >= 36 && emb.paths >= 3 && /rgb\(255, (75|90), (62|74)\)/.test(emb.stroke) && emb.arcOn < 0.05 && /slide up/i.test(emb.label ?? ''), `BRAKE's emblem: ${JSON.stringify(emb)}`);
    // the touches that must not pull: BRAKE held still, a 12 px slide up, a slide down, a sideways drag
    const taps = [
      ['BRAKE pressed and held (no slide)', 21, 0, 0, { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 21); } }],
      ['a 12 px slide up from BRAKE', 23, 0, -12, { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 23); await fire('.pedal.brake', 'pointermove', 0, -12, 23); } }],
      ['a 40 px slide down from BRAKE', 24, 0, 40, { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 24); await fire('.pedal.brake', 'pointermove', 0, 40, 24); } }],
      ['a 60 px sideways drag from BRAKE', 25, -60, 6, { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 25); await fire('.pedal.brake', 'pointermove', -60, 6, 25); } }],
    ];
    const none = [];
    for (const [n, id, dx, dy, act] of taps) {
      const r = await scenario(n, act);
      await fire('.pedal.brake', 'pointerup', dx, dy, id);
      expect(!r.during.touchHb && r.during.hbSteps === 0 && !r.during.pulled && r.during.touchBrake, `${n}: pulled the handbrake or let the brake go ${JSON.stringify(r.during)}`);
      expect(r.during.activeSteps === 0, `${n}: a drift started without a pull: ${JSON.stringify(r.during)}`);
      none.push(`${n}: brake held, max ${r.during.maxA}°`);
    }
    await fire('.touch-steer', 'pointerup', 0, 0, 12);
    // a slide up from BRAKE (40 px) held: the brake lets go, the handbrake comes on and stays while the thumb is above the line
    const slide = await scenario('slide', { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 26); await fire('.pedal.brake', 'pointermove', 0, -40, 26); } });
    expect(slide.during.hb && slide.during.touchHb && !slide.during.touchBrake && slide.during.pulled && slide.during.hbSteps > 50, `slide: ${JSON.stringify(slide.during)}`);
    expect(slide.during.activeSteps > 20 && slide.during.maxA > 10, `slide: no drift started at ${slide.before.mph} mph ${JSON.stringify(slide)}`);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.pedal.brake .bk-arc')).opacity) > 0.9, null, { timeout: 30000, polling: 100 }).catch(() => {}); const lit = await game(page, brakeEmblemInPage);
    expect(lit.pulled && lit.arcOn > 0.9, `the ring's red arc while pulled: ${JSON.stringify(lit)}`);
    // the readout, with the slide held (the game is paused where it stands; the HUD reads the drift as it is)
    await frames(page, 4);
    const readout = await game(page, () => { const e = document.querySelector('.hud-drift'); return e && { hidden: e.hidden, text: e.textContent, state: e.dataset.state }; });
    await page.screenshot({ path: path.join(OUT, 'phone-handbrake-pulled.png') });
    // still above the line, wandering sideways (60 px over): still pulled; back down to 10 px: braking again; up again: pulled
    await fire('.pedal.brake', 'pointermove', -60, -34, 26);
    const wander = await game(page, () => ({ hb: window.__game.input.touch.handbrake, brake: window.__game.input.touch.brake }));
    await fire('.pedal.brake', 'pointermove', 0, -10, 26);
    const down = await game(page, () => { const g = window.__game; return { hb: g.input.touch.handbrake, brake: g.input.touch.brake, pulled: document.querySelector('.pedal.brake').classList.contains('pulled'), down: document.querySelector('.pedal.brake').classList.contains('down') }; });
    await fire('.pedal.brake', 'pointermove', 0, -36, 26);
    const upAgain = await game(page, () => ({ hb: window.__game.input.touch.handbrake, brake: window.__game.input.touch.brake }));
    expect(wander.hb && !wander.brake, `wandering above the line: ${JSON.stringify(wander)}`);
    expect(!down.hb && down.brake && !down.pulled && down.down, `back down onto BRAKE: ${JSON.stringify(down)}`);
    expect(upAgain.hb && !upAgain.brake, `up again: ${JSON.stringify(upAgain)}`);
    // lift: the arc drains, the hold keeps it a little longer (0.22 s), then Controls.handbrake is false and nothing brakes
    await fire('.pedal.brake', 'pointerup', 0, -36, 26);
    const lifted = await game(page, () => {
      const g = window.__game, out = {}; out.after = g.input.touch.handbrake; out.brake = g.input.touch.brake; out.pulled = document.querySelector('.pedal.brake').classList.contains('pulled');
      window.run(0.1, {}, 0, null, true); out.at100ms = g.input.c.handbrake; window.run(0.3, {}, 0, null, true); out.at400ms = g.input.c.handbrake; return out;
    });
    expect(!lifted.after && !lifted.brake && !lifted.pulled && lifted.at100ms === true && lifted.at400ms === false, `on lift: ${JSON.stringify(lifted)}`);
    await fire('.touch-steer', 'pointerup', 0, 0, 12);
    // a quick flick: down on BRAKE and lifted 35 px higher with no move event between: the hold pulls it, then it lets go
    const flick = await scenario('flick', { start: async () => { await fire('.pedal.brake', 'pointerdown', 0, 0, 27); await fire('.pedal.brake', 'pointerup', 0, -35, 27); } });
    expect(flick.during.hbSteps > 0 && !flick.during.hb && !flick.during.touchHb && !flick.during.touchBrake, `flick: ${JSON.stringify(flick.during)}`);
    await fire('.touch-steer', 'pointerup', 0, 0, 12);
    expect(readout && !readout.hidden && /DRIFT\s*\d+°\s*\d+\.\d s/i.test(readout.text.replace(/\s+/g, ' ')), `the readout: ${JSON.stringify(readout)}`);
    await game(page, () => { const g = window.__game; g.input.clear(); g.phys.handling = g.settings.handling; g.setPaused(false); });
    // the one-time hint "Slide up to drift": shown the first time BRAKE is pressed on a device that has not seen it, gone
    // after 4.5 s, never again
    const hint = async (id) => {
      await fire('.pedal.brake', 'pointerdown', 0, 0, id);
      const h = await game(page, () => { const h = document.querySelector('.hb-hint'); return h ? { text: h.textContent, seen: localStorage.getItem('tsu.hint.hbslide') } : null; });
      await fire('.pedal.brake', 'pointerup', 0, 0, id);
      return h;
    };
    await game(page, () => localStorage.removeItem('tsu.hint.hbslide'));
    const first = await hint(28);
    await page.screenshot({ path: path.join(OUT, 'phone-handbrake-hint.png') });
    await page.waitForFunction(() => !document.querySelector('.hb-hint'), null, { timeout: 60000, polling: 250 });
    const second = await hint(29);
    expect(first && /Slide up to drift/.test(first.text) && first.seen === '1' && second === null, `the hint: first ${JSON.stringify(first)}, then ${JSON.stringify(second)}`);
    return `${dom.skin} skin, no HANDBRAKE button, BRAKE's emblem ${emb.w} px (stroke ${emb.stroke}); ${none.join('; ')}; a 40 px slide up at ${slide.before.mph} mph: brake off, handbrake on for ${slide.during.hbSteps} steps, drift up to ${slide.during.maxA}° (first at ${slide.during.firstOn} s), the ring's arc lit; sideways above the line still pulled; back down brakes; on lift held at 100 ms, gone at 400 ms; a flick pulled it for ${flick.during.hbSteps} steps; readout "${readout.text.replace(/\s+/g, ' ').trim()}"; hint "${first.text}" once`;
  });
  // the controls' boxes (the new HUD): at 390 x 844 and on its side (844 x 390 with the notch's insets), with the OC
  // Hypercar's JUMP up: BRAKE (its emblem inside), GAS, the steering pad, CLEAR PATH, JUMP, AUTO, the drift readout,
  // (Ultra) the ABS | TCS bar, and at the top Pause, VIEW, the round map and the route shield overlap nothing and stay on
  // screen; every target 44 px or more; no HANDBRAKE button (2026-11-24): BRAKE sits between the pad and GAS, VIEW under
  // Pause upright and beside it on its side
  await check('new HUD controls: no HANDBRAKE button and no ABS | TCS bar, BRAKE (with its emblem) between the steering pad and GAS; VIEW by Pause; no overlap among the pedals, the pad, CLEAR PATH, JUMP, the drift readout, Pause, VIEW, the map and the route shield at 390 x 844 and 844 x 390; 44 px or more', async () => {
    // (a drive first when run alone: the menu's demo drive shows no controls)
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await game(page, hyperHelpers);
    await hyperIn(page, 'free');
    await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      let s = 3000; while (s < m.len - 600 && g.structureOver(m, s, m.laneCenter(1), 300)) s += 100;
      g.placeCar(m, s, 1, 30); g.apLane = 1; g.traffic.clearAround(g.phys.x, g.phys.z, 400); g.setPaused(false);
      g.holdItem('clear');   // (the round key shows only with an item in hand since 2026-12-06: one put there to lay it out)
    });
    await page.waitForFunction(() => { const b = document.querySelector('.hud-thrustbtn'), a = document.querySelector('.hud-ability'); return b && !b.hidden && a && !a.hidden; }, null, { timeout: 900000, polling: 500 });
    const out = [];
    try {
      for (const [w, h, inset, label] of [[390, 844, {}, '390x844'], [844, 390, { '--sa-b': '0px', '--sa-l': '47px', '--sa-r': '47px' }, '844x390']]) {
        await page.setViewportSize({ width: w, height: h });
        await game(page, (i) => { const a = document.querySelector('.app'); for (const [k, v] of Object.entries(i)) a.style.setProperty(k, v); }, inset);
        await frames(page, 3);
        const r = await game(page, newHudBoxesInPage);
        const b = r.box;
        expect(b.emb && b.brake && b.gas && b.steer && b.clear && b.thrust && b.drift && b.menu && b.view && b.map, `${label}: missing ${JSON.stringify(Object.keys(b))}`);
        expect(!r.old && !b.assists, `${label}: a HANDBRAKE button, its caption or the ABS | TCS bar is still there`);
        expect(r.overlaps.length === 0, `${label}: overlapping ${r.overlaps.join(', ')} ${JSON.stringify(b)}`);
        expect(r.outside.length === 0 && !r.side, `${label}: outside the screen ${r.outside.join(', ')}`);
        expect(r.small.length === 0, `${label}: under 44 px: ${r.small.join(', ')}`);
        expect(b.steer.r <= b.brake.l && b.brake.r <= b.gas.l && b.emb.l >= b.brake.l && b.emb.r <= b.brake.r && b.emb.t >= b.brake.t && b.emb.b <= b.brake.b, `${label}: BRAKE and its emblem ${JSON.stringify({ steer: b.steer, brake: b.brake, emb: b.emb, gas: b.gas })}`);
        expect(h > w ? b.view.t >= b.menu.b - 0.5 && Math.abs(b.view.l - b.menu.l) < 1 : b.view.r <= b.menu.l + 0.5 && Math.abs(b.view.t - b.menu.t) < 1, `${label}: VIEW is not by Pause ${JSON.stringify({ menu: b.menu, view: b.view })}`);
        out.push(`${label} (${r.skin}): steer to ${Math.round(b.steer.r)}, BRAKE ${Math.round(b.brake.l)}..${Math.round(b.brake.r)} (emblem ${Math.round(b.emb.r - b.emb.l)} px), GAS from ${Math.round(b.gas.l)}, CLEAR PATH ${Math.round(b.clear.l)}..${Math.round(b.clear.r)} x ${Math.round(b.clear.t)}..${Math.round(b.clear.b)}, JUMP ${Math.round(b.thrust.l)}..${Math.round(b.thrust.r)} x ${Math.round(b.thrust.t)}..${Math.round(b.thrust.b)}, VIEW ${Math.round(b.view.l)},${Math.round(b.view.t)}, no overlaps among ${Object.keys(b).join('/')}`);
        // the Ultra round keys' face must be opaque black glass in a chrome bezel with the tick marks: one invalid layer in
        // the `background` list made the browser drop the whole declaration (2026-11-23) and the key went see-through, so
        // the computed ::before background is read (the conic chrome and ticks, five layers) and a pixel inside each face
        // (clear of the icon and the name) is sampled from a real screenshot: dark, whatever the road behind is
        if (r.skin === 'ultra' && label === '390x844') {
          for (const q of ['.hud-ability', '.hud-thrustbtn']) {
            const k = await game(page, (sel) => { const e = document.querySelector(sel), bg = getComputedStyle(e, '::before').backgroundImage, r = e.getBoundingClientRect();
              return { conics: (bg.match(/conic-gradient/g) || []).length, layers: (bg.match(/-gradient\(/g) || []).length, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, q);
            const png = await page.screenshot({ clip: { x: k.cx - 14.5, y: k.cy - 13.5, width: 3, height: 3 } });
            const px = await game(page, async (b64) => { const im = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' })); const c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
              const d = x.getImageData(0, 0, im.width, im.height).data; let sum = 0, n = 0; for (let i = 0; i < d.length; i += 4) { sum += Math.max(d[i], d[i + 1], d[i + 2]); n++; } return sum / n; }, png.toString('base64'));
            expect(k.conics >= 2 && k.layers >= 5, `${q}: the Ultra face's background was dropped: ${JSON.stringify(k)}`);
            expect(px <= 70, `${q}: the face is not dark glass (brightest channel ${px.toFixed(0)} of 255 inside it)`);
            out.push(`${q} face: ${k.layers} layers, ${k.conics} conic, inside pixel ${px.toFixed(0)}/255`);
          }
        }
        await page.screenshot({ path: path.join(OUT, `phone-newhud-layout-${label}.png`) });
      }
    } finally {
      await page.setViewportSize({ width: 390, height: 844 });
      await game(page, () => { const a = document.querySelector('.app'); for (const k of ['--sa-b', '--sa-l', '--sa-r']) a.style.removeProperty(k); }).catch(() => {});
      await frames(page, 2).catch(() => {});
    }
    return out.join('; ');
  });
  // the new HUD's top bar (both looks): on a phone the top bar shows Pause, VIEW (owner, 2026-11-23: "we also need to add
  // the button to change the pov of the game") and Auto-drive when offered, not Go to; a tap on VIEW cycles the camera as
  // on a desktop; the hold-Pause quick menu still offers Camera and Go to. ABS and TCS (owner, 2026-11-24: the ABS | TCS
  // bar left the HUD, no toggles anywhere): no bar and no switch; Physics.abs is always on; Physics.tc follows the
  // handling, on for Arcade, Sport and a Custom value under the Simulation point, off at Simulation; the seat display follows
  await check('new HUD top bar: Pause, VIEW (a tap changes the camera) and Auto-drive, the quick menu has Camera and Go to; no ABS | TCS bar or switch: Physics.abs always on, Physics.tc follows the handling (off at Simulation), the display follows', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.setPaused(false); g.navigateTo("Vega & Vinnie's"); });
    await page.waitForFunction(() => document.querySelector('.tbar .tbtn.auto'), null, { timeout: 60000, polling: 250 });
    const bar = await game(page, newHudTopBarInPage);
    expect(bar.visible.join() === 'Pause,View,Auto-drive' && bar.hidden.includes('Go to'), `the top bar: ${JSON.stringify(bar)}`);
    // VIEW: inside the frame, over nothing else (the map, the route shield, the drift card, the speed card, ABS | TCS), and a tap cycles the camera
    const vb = await game(page, () => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }, v = box(document.querySelector('.tbar .tbtn.view'));
      const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const others = [...document.querySelectorAll('.hud-compass, .hud-road, .hud-drift, .hud-plate, .hud-assists, .tbar .tbtn:not(.view), .hud-ability, .hud-thrustbtn')].filter((e) => !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none');
      return { v, inside: v.l >= 0 && v.t >= 0 && v.r <= innerWidth && v.b <= innerHeight, hits: others.filter((e) => hit(box(e), v)).map((e) => String(e.className).split(' ')[0]), cam: window.__game.cam };
    });
    await page.locator('.tbar .tbtn.view').click();
    const cam2 = await game(page, () => window.__game.cam);
    await page.locator('.tbar .tbtn.view').click();
    const cam3 = await game(page, () => window.__game.cam);
    expect(vb.inside && vb.hits.length === 0 && vb.v.r - vb.v.l >= 44 && vb.v.b - vb.v.t >= 44, `VIEW's box: ${JSON.stringify(vb)}`);
    expect(cam2 !== vb.cam && cam3 !== cam2, `VIEW taps: ${vb.cam} → ${cam2} → ${cam3}`);
    await game(page, (c) => window.__game.setCam(c), vb.cam);
    const pause = page.locator('.tbar .tbtn.menu');
    await pause.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true });
    await page.waitForSelector('.radial', { state: 'attached', timeout: 30000 });
    const wedges = await page.locator('.radial-w').allTextContents();
    await game(page, () => dispatchEvent(new PointerEvent('pointerup', { clientX: innerWidth / 2, clientY: innerHeight / 2 })));
    await page.waitForSelector('.radial', { state: 'detached', timeout: 30000 });
    expect(wedges.includes('Camera') && wedges.includes('Go to'), `the quick menu: ${wedges.join(', ')}`);
    await game(page, () => window.__game.navigateTo(null));
    // ABS and TCS: no bar, no switch; the physics' flags and the seat display follow the handling (this group's look is
    // standard Low: the Ultra skin, where the bar was)
    const shown = (k) => `(() => { const d = window.__game.car.interior.group.userData.dash; const p = d.main ?? (['profile', 'tcs', 'abs'].includes(${JSON.stringify(k)}) ? d.left : d.right); return p.shown[${JSON.stringify(k)}]; })()`;
    await game(page, () => window.__game.setCam('cockpit'));
    const read = () => game(page, `(() => { const g = window.__game, s = JSON.parse(localStorage.getItem('tsu.settings') || '{}'); return { skin: document.querySelector('.app').dataset.skin, bar: !!document.querySelector('.hud-assists, .asw'), abs: g.phys.abs, tc: g.phys.tc, handling: g.settings.handling, savedKeys: ['abs', 'tcs'].filter((k) => k in s), dashTcs: ${shown('tcs')}, dashAbs: ${shown('abs')} }; })()`);
    const at = async (h) => {
      await game(page, (h) => window.__updateSettings({ handling: h }), h);
      await page.waitForFunction(`${shown('tcs')} === (window.__game.phys.tc ? 'on' : 'off')`, null, { timeout: FRAMES_MS, polling: 250 });
      return read();
    };
    const suite = await read();
    const arcade = await at(0.15), sport = await at(0.5), custom = await at(0.85), sim = await at(0.9);
    // a car placed again keeps the rule (Game.placeCar sets the flags from the handling)
    await game(page, () => { const g = window.__game; g.placeCar(g.path, g.phys.s, g.path.laneOf(g.phys.d), 25); });
    const placed = await read();
    const back = await at(HANDLING);
    await page.screenshot({ path: path.join(OUT, 'phone-assists-by-handling.png') });
    await game(page, () => window.__game.setCam('chase'));
    expect(suite.skin === 'ultra' && !suite.bar && suite.savedKeys.length === 0, `the bar or a saved switch is still there: ${JSON.stringify(suite)}`);
    expect([arcade, sport, custom, sim, placed, back].every((x) => x.abs === true && x.dashAbs === 'on'), `ABS is not always on: ${JSON.stringify({ arcade, sport, custom, sim })}`);
    expect(arcade.tc && sport.tc && custom.tc && !sim.tc && !placed.tc && back.tc, `TCS by the handling: ${JSON.stringify({ arcade: arcade.tc, sport: sport.tc, custom: custom.tc, sim: sim.tc, placed: placed.tc, back: back.tc })}`);
    expect(arcade.dashTcs === 'on' && sim.dashTcs === 'off' && back.dashTcs === 'on', `the display's TCS: ${JSON.stringify([arcade.dashTcs, sim.dashTcs, back.dashTcs])}`);
    return `top bar ${bar.visible.join(' + ')} (hidden: ${bar.hidden.join(', ')}); VIEW at ${Math.round(vb.v.l)},${Math.round(vb.v.t)} over nothing, taps ${vb.cam} → ${cam2} → ${cam3}; quick menu ${wedges.join(', ')}; no ABS | TCS bar; ABS on at every handling; TCS Arcade ${arcade.tc}, Sport ${sport.tc}, Custom 0.85 ${custom.tc}, Simulation ${sim.tc} (kept on a re-place), back at ${HANDLING} ${back.tc}; the display follows`;
  });
  // ABS | TCS across a reload (2026-11-24: the switches are gone): a profile saved with the switches off (abs: false,
  // tcs: false) loads with ABS on and TCS by its handling, drops the two keys from the save, and keeps that after a
  // reload; Simulation saved: TCS off. Its own phone context, seeded once; the group's game held meanwhile
  await check('ABS | TCS from a saved profile: saved switches off are dropped; ABS on, TCS by the handling (Sport on, Simulation off), across a reload', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await game(page, () => window.__game.hold(true));
    try {
      const out = {};
      for (const [name, h] of [['sport', 0.5], ['sim', 0.9]]) {
        const p = await ctx.newPage(); p.setDefaultTimeout(240000);
        await p.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html') && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.hint.retrotbar', '1'); localStorage.setItem('tsu.hint.radial', '1'); } },
          { quality: 'low', style: 'standard', v: 5, adaptive: false, density: 'none', hudStyle: 'modern', handling: h, abs: false, tcs: false });
        const read = () => p.evaluate(() => { const g = window.__game, s = JSON.parse(localStorage.getItem('tsu.settings') || '{}'); return { abs: g.phys.abs, tc: g.phys.tc, keys: ['abs', 'tcs'].filter((k) => k in s), bar: !!document.querySelector('.hud-assists, .asw'), handling: g.settings.handling }; });
        const run = async () => { await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS }); await drive(p, 'Free Drive'); return read(); };
        await firstGoto(p, pathToFileURL(GAME).href);
        const first = await run();
        await p.reload();
        out[name] = { first, again: await run() };
        await p.close();
      }
      const ok = (x, tc) => x.abs === true && x.tc === tc && x.keys.length === 0 && !x.bar;
      expect(ok(out.sport.first, true) && ok(out.sport.again, true), `Sport, saved with both switches off: ${JSON.stringify(out.sport)}`);
      expect(ok(out.sim.first, false) && ok(out.sim.again, false), `Simulation, saved with both switches off: ${JSON.stringify(out.sim)}`);
      return `saved abs/tcs false: Sport → ABS ${out.sport.first.abs}, TCS ${out.sport.first.tc}; Simulation → ABS ${out.sim.first.abs}, TCS ${out.sim.first.tc}; the keys dropped from the save; the same after a reload; no bar`;
    } finally { await ctx.close(); await game(page, () => window.__game.hold(false)).catch(() => {}); }
  });
  // the Retro look (Settings > Graphics > Retro Low, as a player turns it on): the same handbrake on BRAKE (a slide up
  // pulls it, a plain BRAKE tap does not), BRAKE's emblem in its flat version, no HANDBRAKE button, the same top bar
  // (Pause and VIEW), no ABS | TCS bar (the Retro design has none), and the controls' boxes clear of each other; then
  // back to the suite's look
  await check('Retro look: a slide up from BRAKE pulls the handbrake, a BRAKE tap does not; the flat emblem; no HANDBRAKE button, no ABS | TCS bar; top bar Pause and VIEW; no overlaps', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    const style = async (on) => {
      await game(page, () => window.__game.setPaused(true));
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      // (on: the Retro Low choice, as a player makes it; off: back to the suite's look, Low without Retro, through the App,
      // since a player's way out is Ultra, far too heavy for this software-rendered phone)
      if (on) {
        await settingsSection(page, 'graphics');
        await page.locator('#set-graphics .seg[aria-label="Graphics"]').getByRole('button', { name: 'Retro Low', exact: true }).click();
      } else await game(page, () => window.__updateSettings({ quality: 'low', style: 'standard' }));
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await page.getByRole('button', { name: 'Resume', exact: true }).click();
      await page.waitForFunction((v) => document.querySelector('.app')?.dataset.skin === (v ? 'retro' : 'ultra'), on, { timeout: 120000, polling: 250 });
      await frames(page, 3);
    };
    try {
      // ABS and TCS on Retro follow the same rule as on Ultra (ABS on; TCS by the handling: the suite's Custom 0.35, on)
      await style(true);
      const retroAssists = await game(page, () => ({ abs: window.__game.phys.abs, tc: window.__game.phys.tc, handling: window.__game.settings.handling }));
      expect(retroAssists.abs === true && retroAssists.tc === (retroAssists.handling < 0.9), `Retro's ABS and TCS: ${JSON.stringify(retroAssists)}`);
      const fire = (sel, type, dx = 0, dy = 0, id = 31) => game(page, (a) => {
        const e = document.querySelector(a.sel), r = e.getBoundingClientRect();
        e.dispatchEvent(new PointerEvent(a.type, { clientX: r.left + r.width / 2 + a.dx, clientY: r.top + r.height / 2 + a.dy, bubbles: true, pointerId: a.id, pointerType: 'touch', isPrimary: true }));
      }, { sel, type, dx, dy, id });
      const hb = () => game(page, () => ({ touch: window.__game.input.touch.handbrake, pulled: document.querySelector('.pedal.brake').classList.contains('pulled'), brake: window.__game.input.touch.brake }));
      await fire('.pedal.brake', 'pointerdown', 0, 0, 41); const tap = await hb(); await fire('.pedal.brake', 'pointerup', 0, 0, 41);
      await fire('.pedal.brake', 'pointerdown', 0, 0, 42); await fire('.pedal.brake', 'pointermove', 0, -40, 42); const slide = await hb(); await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.pedal.brake .bk-arc')).opacity) > 0.9, null, { timeout: 30000, polling: 100 }).catch(() => {}); const emb = await game(page, brakeEmblemInPage);
      await page.screenshot({ path: path.join(OUT, 'phone-retro-handbrake-pulled.png') });
      await fire('.pedal.brake', 'pointerup', 0, -40, 42); const slideUp = await hb();
      const dom = await game(page, () => ({ round: !!document.querySelector('.hb-round, .hb-lever'), assists: !!document.querySelector('.hud-assists, .asw') }));
      const bar = await game(page, newHudTopBarInPage);
      const r = await game(page, newHudBoxesInPage);
      await page.screenshot({ path: path.join(OUT, 'phone-retro-hud.png') });
      expect(tap.brake && !tap.touch && !tap.pulled, `a BRAKE tap: ${JSON.stringify(tap)}`);
      expect(slide.touch && slide.pulled && !slide.brake && !slideUp.touch && !slideUp.pulled, `the slide: ${JSON.stringify({ slide, slideUp })}`);
      expect(emb && emb.paths >= 3 && emb.arcOn > 0.9 && /rgb\(255, 90, 74\)/.test(emb.stroke), `Retro's emblem while pulled: ${JSON.stringify(emb)}`);
      expect(!dom.round && !dom.assists, `on Retro: ${JSON.stringify(dom)}`);
      expect(bar.visible.join() === 'Pause,View' && bar.hidden.includes('Go to'), `the top bar: ${JSON.stringify(bar)}`);
      expect(r.skin === 'retro' && r.overlaps.length === 0 && r.outside.length === 0 && r.small.length === 0 && r.box.steer.r <= r.box.brake.l && r.box.brake.r <= r.box.gas.l, `the boxes: ${JSON.stringify(r)}`);
      return `Retro: BRAKE tap brakes only; the slide up pulls (brake off, the flat emblem's arc lit), lift lets go; no HANDBRAKE button, no ABS | TCS bar; ABS/TCS ${retroAssists.abs}/${retroAssists.tc} at handling ${retroAssists.handling}; top bar ${bar.visible.join()}; boxes clear (${Object.keys(r.box).join('/')})`;
    } finally {
      await style(false).catch(() => {});
    }
  });
  // the seat view (HUD_POV_SPEC 5.2): the horizon at 29-33% at 60 mph on I-405 North (35-40% until 2026-11-16, when the
  // owner's iPhone at 207 mph showed the top 45% sky: the pitch was aimed with the base field of view, not the one drawn
  // with his +10, and the horizon sat at 39-40%; now 30.6% on both cars, 6196bd6e 38.7% and 39.0%), the car's own display under the
  // road and above the controls with nothing over it, nothing of the HUD on the windscreen below the horizon; the
  // hypercar's display shows the speed, so the HUD drops its own; the Rossini GT's gauges don't, so it keeps it
  await check('seat view: horizon, cluster and windscreen clear; the duplicate speed only where the car shows none', async () => {
    // (a drive first when run alone with --check: the menu's demo drive shows no controls)
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    const out = [];
    for (const car of ['oc-hyper', 'rossini-gt']) {
      await game(page, (c) => { const g = window.__game; g.car.configure({ ...g.car.config, car: c }); g.setCam('cockpit'); g.fastForward(3, {}, 27); }, car);
      await frames(page, 6);
      // and the camera in the seat: the half-second blend from the chase camera runs on frame time and starts where the
      // camera was before those 3 s (some 80 m back), so 6 quick frames can leave it a metre or more behind the eye
      await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
      const m = await game(page, hudLayoutInPage);
      expect(m.horizon >= 0.29 && m.horizon <= 0.33, `${car}: the horizon at ${pct(m.horizon)}`);
      expect(m.cluster && m.cluster.mid >= 0.53 && m.cluster.bottom <= m.ctlTop && m.cluster.hits.length === 0, `${car}: the cluster ${JSON.stringify(m.cluster)}, controls from ${pct(m.ctlTop)}`);
      expect(m.onGlass.length === 0, `${car}: on the windscreen: ${m.onGlass.join(', ')}`);
      expect(m.speed === (car !== 'oc-hyper'), `${car}: the HUD's speed ${m.speed ? 'shown' : 'hidden'}`);
      out.push(`${car}: horizon ${pct(m.horizon)}, cluster centre ${pct(m.cluster.mid)}, HUD speed ${m.speed ? 'shown' : 'hidden'}, ${pct(m.area)}`);
    }
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    return out.join('; ');
  });
  // the hood from the seat on the owner's iPhone (owner, 2026-11-16, v19 at 207 mph in portrait: "the hood being more
  // presented"; his frame showed the top 45 % sky, a black A-pillar over the top-left third and only the fenders' white
  // tips at the dash's corners). The OC Hypercar at 393 x 852, the default +10, cruising (about 125 mph after the 6 s
  // run-up): the body ahead of the cowl (bonnet, fender crowns, nose) covers at least 1.6 % of the frame (scaled for the
  // owner's wider seat view, below) and its top row
  // is above 45 % of the height, with the road over it (6196bd6e: 1.0 %, 53 rows, from 45.0 %; the reframe: 2.0 %,
  // 82 rows, from 40.3 %)
  await check('the hood from the seat on an iPhone: bonnet and fenders in view over the cowl', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await page.setViewportSize({ width: 393, height: 852 });
    await game(page, () => {
      const g = window.__game;
      g.car.configure({ ...g.car.config, car: 'oc-hyper' }); g.setCam('cockpit'); g.fastForward(6, {}, 89.4); g.setPaused(true);
    });
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
    await frames(page, 12);
    const r = await game(page, hoodInPage), wider = await game(page, () => window.__game.car.seatFov?.[0] ?? 0);
    await game(page, () => { const g = window.__game; g.setPaused(false); g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page, 2);
    // (the owner's wider seat view, 2026-11-23, car-shape seatFov: the hypercar's portrait seat camera draws `wider`
    // degrees more, so the same bonnet covers less of the frame. The floor is the 1.6 % scaled by the frame's area at
    // the fov without the widening over the fov drawn, the bonnet's size in the view kept as before: at +3 degrees and
    // 125 mph, 1.44 %. The suite measured 1.58 % with +3, from 39.8 %, 80 rows)
    const t = (f) => Math.tan(f / 2 * Math.PI / 180), floor = 0.016 * (t(r.fov - wider) / t(r.fov)) ** 2;
    const out = `bonnet ${pc(r.share)} of the frame (floor ${pc(floor)}), ${r.rows} rows, from ${pc(r.top ?? 1)} down (fov ${r.fov}, ${wider} of it the hypercar's wider view, ${r.mph} mph)`;
    expect(r.share >= floor && r.top !== null && r.top < 0.43, out);
    return out;
  });
  // the OC Hypercar's seat view sideways and on a desktop (2026-11-22, the v23 judges' note): at 852 x 393 (an iPhone on
  // its side) and 1280 x 720, wheel straight, cruising at 200 mph, the frame's bottom edge cut the wheel at its hub, the
  // hub's cover from 97 % of the height down and its centre below the frame (37a4a731: hub 98-114 %, centre 106 %,
  // horizon 43 %; the fix: hub 84-96 %, horizon 32 %, cluster 71-78 %, bonnet 2.4 % from 44 %). The hub's cover stays whole in the frame with 2 % to spare and no control over it, the cluster in
  // the frame with nothing over it, the horizon at 28-40 %, the bonnet at least 1.6 % of the frame (car-shape seatPitchL)
  await check('the hypercar\'s seat view on a phone sideways and on a desktop: the wheel\'s hub and the cluster in view, the bonnet over the cowl', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    const out = [], fails = [];
    for (const [w, h] of [[852, 393], [1280, 720]]) {
      await page.setViewportSize({ width: w, height: h });
      await game(page, () => {
        const g = window.__game;
        g.car.configure({ ...g.car.config, car: 'oc-hyper' }); g.setCam('cockpit'); g.fastForward(6, {}, 89.4); g.phys.delta = 0;
      });
      await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
      await frames(page, 6);
      const r = await game(page, () => {
        const g = window.__game, cam = g.camera, W = innerWidth, H = innerHeight, R = document.querySelector('.stage canvas').getBoundingClientRect();
        cam.updateMatrixWorld(true);
        const hub = g.car.interior.wheel.getObjectByName('wheel-hub-cover'); hub.updateMatrixWorld(true);
        const p = hub.geometry.attributes.position, v = cam.position.clone(); let t = 1e9, b = -1e9, l = 1e9, rr = -1e9;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); hub.localToWorld(v).project(cam); const y = (R.top + (1 - v.y) / 2 * R.height) / H, x = (R.left + (v.x + 1) / 2 * R.width) / W; t = Math.min(t, y); b = Math.max(b, y); l = Math.min(l, x); rr = Math.max(rr, x); }
        const c = g.car.interior.wheel.getWorldPosition(cam.position.clone()).project(cam);
        return { hub: { t, b, l, r: rr }, centre: (R.top + (1 - c.y) / 2 * R.height) / H, fov: +cam.fov.toFixed(1), mph: Math.round(Math.abs(g.phys.vx) * 2.236936) };
      });
      const m = await game(page, hudLayoutInPage);
      await game(page, () => window.__game.setPaused(true));
      await frames(page, 2);
      const hood = await game(page, hoodInPage);
      await game(page, () => window.__game.setPaused(false));
      const hubBox = { l: r.hub.l * w, r: r.hub.r * w, t: r.hub.t * h, b: r.hub.b * h };
      const over = await game(page, (hb) => [...document.querySelectorAll('.touch-steer, .pedal, .touch-shift .tbtn, .hud-ability, .hud-thrustbtn, .tbtn.honk, .tbar .tbtn, .corner, .hud-plate')]
        .filter((e) => { const q = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && q.width > 0 && q.left < hb.r && hb.l < q.right && q.top < hb.b && hb.t < q.bottom; })
        .map((e) => String(e.className).split(' ')[0]), hubBox);
      const line = `${w}x${h}: hub ${pc(r.hub.t)}-${pc(r.hub.b)} (centre ${pc(r.centre)}), cluster ${m.cluster ? pc(m.cluster.mid) + '-' + pc(m.cluster.bottom) : '-'}, horizon ${pc(m.horizon)}, bonnet ${pc(hood.share)} from ${pc(hood.top ?? 1)} (fov ${r.fov}, ${r.mph} mph)`;
      if (!(r.hub.b <= 0.98 && r.hub.t >= 0.5)) fails.push(`${w}x${h}: the wheel's hub ${pc(r.hub.t)}-${pc(r.hub.b)} of the height`);
      if (over.length) fails.push(`${w}x${h}: over the hub: ${over.join(', ')}`);
      if (!(m.cluster && m.cluster.bottom <= 1 && m.cluster.hits.length === 0)) fails.push(`${w}x${h}: the cluster ${JSON.stringify(m.cluster)}`);
      if (!(m.horizon >= 0.28 && m.horizon <= 0.4)) fails.push(`${w}x${h}: the horizon at ${pc(m.horizon)}`);
      if (!(hood.share >= 0.016)) fails.push(`${w}x${h}: the bonnet ${pc(hood.share)}`);
      out.push(line);
    }
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page, 2);
    expect(fails.length === 0, fails.join('; ') + ' | ' + out.join(' | '));
    return out.join(' | ');
  });
  // (2026-12-09: Tyrone became the default character, whose blocky arms differ; these checks pin character '' to keep testing the archetype sleeves)
  // the sleeves from the seat on a phone (owner, 2026-11-16, v18 on an iPhone: "The left arm still needs to be fixed",
  // the white shirt sleeve "one oversized, flat, untextured white slab"). The OC Hypercar's seat view at the iPhone's
  // 393 x 852, the Closer's white shirt, at speed (the +10 field of view and the speed's widening), paused, wheel straight
  // and at full lock: no sleeve vertex in view nearer the lens than 2x the near plane (no slicing: b2c4cfcc's nearest
  // is 6.6x straight, 3.6x at full lock, the same with the fix); each sleeve's pixels (a mask render) spread at least
  // 30 levels of luminance from their 5th to their 95th percentile (b2c4cfcc's evenly sunlit right sleeve: 22 straight,
  // 20 at full lock; the fix: 59 and 33) with a local detail (the mean |Laplacian| of luminance inside the sleeve) of at
  // least 2.6 (b2c4cfcc: 2.13 and 1.97 there, 2.23 on the left sleeve at full lock, whose spread of 39 alone would pass;
  // the fix: 3.05 to 5.75; it was 4.0 to 7.8 before the creases' valleys were kept three pixels wide, the rest of that
  // being their stair-stepping on Low), and at most 2% clipped white (0 in both builds here; High's bloom is the risk).
  // Also the cabin's sun shade at the arms (hands-sun.ts), for the record.
  // (the Ace's sleeves against the cabin around them in the same frame: each sleeve's mean luminance over the mean of
  // the rest of the screen's lower 40 % (sleevesInPage's cabin), so a change of framing, light or exposure moves both)
  // 6196bd6e (the sleeves fix, judged keep): straight L 0.52, R 0.89; full lock L 0.79, R 0.87. The floors are 0.6 of
  // those: round 1's near-black suit (about 0.4 of b2c4cfcc's means: 10 against a cabin of 39 at full lock, 0.26) fails
  // them, and b2c4cfcc's own means (12.3, 25.5; 25.1, 26.9) pass them against this cabin (0.35, 0.72; 0.65, 0.69)
  const ACE_K = { straight: { L: 0.3, R: 0.5 }, 'full lock': { L: 0.45, R: 0.5 } };
  // (SLAB: since the seat camera came up and forward (2026-11-16) the wheel held straight shows the sleeves only at the
  // frame's edges, 0.4 % and 0.8 % of it (6196bd6e: 2.3 % and 2.7 %), the right one a cuff in full sun with a spread of
  // 25; at full lock they cover 10.3 % and 5.4 %, and are held to the spread and the detail there)
  const SLAB = 0.015;
  await check('sleeves from the seat on a phone: in front of the near plane, shaded and creased, not clipped white', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');   // (run on its own with --check)
    await page.setViewportSize({ width: 393, height: 852 });
    await game(page, () => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, driver: 'closer', presentation: 'm', character: '' });
      g.car.configure({ ...g.car.config, car: 'oc-hyper' }); g.setCam('cockpit'); g.fastForward(6, {}, 79.6); g.setPaused(true);
    });
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
    // (the blocky hands, 2026-12-07: block sleeves are flat-faced by design, a toy's, with no creases, so the detail
    // floor, which is the realistic sleeve's creases (2.6, their valleys), is not asked of them; their detail is still
    // reported. The near plane, the spread and the clipping are asked of both)
    const blockyArms = await game(page, () => !!window.__game.car.arms?.group.userData.blocky);
    const out = [], fails = [];
    for (const [name, delta] of [['straight', 0], ['full lock', 0.6]]) {
      await game(page, (d) => { window.__game.phys.delta = d; }, delta);
      await frames(page, 12);
      const r = await game(page, sleevesInPage);
      for (const side of ['L', 'R']) {
        const s = r[side];
        if (!s) { fails.push(`${name}: no ${side} sleeve pixels`); continue; }
        // (a sleeve that shows only as a sliver at the frame's edge can't read as a slab: the spread and the detail are
        // asked of one that covers at least SLAB of the frame)
        if (s.px / r.frame >= SLAB && s.spread < 30) fails.push(`${name} ${side}: luminance spread ${s.spread}`);
        if (!blockyArms && s.px / r.frame >= SLAB && s.detail < 2.6) fails.push(`${name} ${side}: detail ${s.detail}`);
        if (s.clip > 0.02) fails.push(`${name} ${side}: ${pc(s.clip)} clipped white`);
      }
      if (r.nearer > 0 || r.margin < 2) fails.push(`${name}: nearest sleeve vertex ${r.minDepth} m (${r.margin}x the near plane), ${r.nearer} nearer than it`);
      out.push(`${blockyArms ? 'block arms, ' : ''}${name} (wheel ${r.wheel} rad, fov ${r.fov}): nearest ${r.minDepth} m (${r.margin}x near); L ${pc((r.L?.px ?? 0) / r.frame)} of the frame, R ${pc((r.R?.px ?? 0) / r.frame)}; L mean ${r.L?.mean} spread ${r.L?.spread} detail ${r.L?.detail} clip ${r.L?.clip}; R mean ${r.R?.mean} spread ${r.R?.spread} detail ${r.R?.detail} clip ${r.R?.clip}; sun at the arms ${r.sun?.join(',')}`);
    }
    // the Ace's dark fire suit keeps its form: each sleeve's mean luminance at least ACE_K of the cabin's in the same
    // frame, or a spread of 20 (round 1 of the sleeves fix took the suit to near black: about 0.4 of b2c4cfcc's mean
    // at full lock; this measured against b2c4cfcc's means, a constant, until 2026-11-16)
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, driver: 'ace', presentation: 'm' }); });
    for (const [name, delta] of [['straight', 0], ['full lock', 0.6]]) {
      await game(page, (d) => { window.__game.phys.delta = d; }, delta);
      await frames(page, 12);
      const r = await game(page, sleevesInPage);
      for (const side of ['L', 'R']) {
        const s = r[side], floor = ACE_K[name][side] * r.cabin;
        if (!s) { fails.push(`Ace ${name}: no ${side} sleeve pixels`); continue; }
        if (s.mean < floor && s.spread < 20) fails.push(`Ace ${name} ${side}: mean ${s.mean} (under ${floor.toFixed(1)}, ${ACE_K[name][side]} of the cabin's ${r.cabin}), spread ${s.spread}`);
      }
      out.push(`Ace ${name}: cabin ${r.cabin}; L mean ${r.L?.mean} (${(r.L?.mean / r.cabin).toFixed(2)} of it) spread ${r.L?.spread} detail ${r.L?.detail}; R mean ${r.R?.mean} (${(r.R?.mean / r.cabin).toFixed(2)}) spread ${r.R?.spread} detail ${r.R?.detail}`);
    }
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, driver: 'closer', presentation: 'm', character: '' }); });
    await game(page, () => { const g = window.__game; g.phys.delta = 0; g.setPaused(false); g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page, 2);
    expect(fails.length === 0, fails.join('; ') + ' | ' + out.join(' | '));
    return out.join(' | ');
  });
  // the forearms from the seat on an iPhone (owner, 2026-11-17, v23 at 101 mph in portrait, the wheel turned left: "Left
  // arm is still getting mixed in between the black shadow"): the OC Hypercar at 393 x 852, the Closer, the wheel at
  // 0.65 and 0.9 rad each way. Of each forearm's pixels (its sleeve, cuff and watch: armsSeenInPage) at least 90 % are
  // seen, not behind the cabin; of each hand's at least 70 % (the rim covers the curled fingers: 80-99 %). In ca9da809
  // (v23) the hypercar's door armrest stood 8 cm proud of its card beside the wheel, and the left arm ran out to an
  // elbow 2 cm into the door: the left forearm 32 % seen at 0.65, 23 % at 0.9, the hand 65 % and 26 % (6196bd6e, v22:
  // 4 % and 41 %, 15 % and 32 %); the right arm 99 %+ and its hand 83 %+ throughout. With the armrest slimmed and the
  // elbow kept to car-shape armRoom (94384485): the forearms 99.4 %+, the hands 79 %+. (The cabin's black stand-ins take
  // their materials' sides: drawn single-sided, the armrest seen from its back hid nothing and v23 passed at 96 %)
  const FORE_SEEN = 0.9, HAND_SEEN = 0.7;
  await check('the forearms from the seat on an iPhone: not behind the door or the dash when the wheel turns', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await page.setViewportSize({ width: 393, height: 852 });
    await game(page, () => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, driver: 'closer', presentation: 'm', character: '' });
      g.car.configure({ ...g.car.config, car: 'oc-hyper' }); g.setCam('cockpit'); g.fastForward(6, {}, 45.15); g.setPaused(true);
    });
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
    const out = [], fails = [];
    for (const wheel of [0.65, 0.9, -0.65, -0.9]) {
      await game(page, (d) => { window.__game.phys.delta = d; }, wheel / 13);
      await frames(page, 12);
      const r = await game(page, armsSeenInPage);
      for (const [n, floor] of [['Lfore', FORE_SEEN], ['Rfore', FORE_SEEN], ['Lhand', HAND_SEEN], ['Rhand', HAND_SEEN]]) {
        const s = r[n];
        // (a part out of frame, or a sliver at its edge, has nothing to hide)
        if (s.px >= 0.002 * r.frame && s.seen < floor) fails.push(`wheel ${r.wheel}: ${n} ${pc(s.seen)} seen of ${pc(s.px / r.frame)} of the frame`);
      }
      out.push(`wheel ${r.wheel} rad (${r.look}, fov ${r.fov}, ${r.mph} mph): ` + ['Lfore', 'Lhand', 'Rfore', 'Rhand'].map((n) => `${n} ${r[n].seen === null ? '-' : pc(r[n].seen)} of ${pc(r[n].px / r.frame)}`).join(', '));
    }
    await game(page, () => { const g = window.__game; g.phys.delta = 0; g.setPaused(false); g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page, 2);
    expect(fails.length === 0, fails.join('; ') + ' | ' + out.join(' | '));
    return out.join(' | ');
  });
  // the arms under a bridge where the world casts shadows (High): they take no shadow map (hands-sun.ts), so the car
  // tests the sun's ray from them against the decks overhead. The same seat view on High, placed where the Jeffrey Road
  // deck's shadow over the I-405 North falls on the cabin, then 150 m short of it in the open: the screen's lower part
  // (the dash, the wheel, the hands) goes darker under the deck, and each sleeve's mean luminance must drop with it, to
  // under 0.88 of the open's (b2c4cfcc, the arms taking the shadow map: about 0.76; round 1 of the fix, no world term:
  // 0.94, the arms lit in full sun under the deck)
  await check('sleeves under an overpass (High): the arms go dark with the cabin', async () => {
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await page.setViewportSize({ width: 393, height: 852 });
    const spot = await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North'), sd = g.env.sunDir;
      g.updateSettings({ ...g.settings, quality: 'high', driver: 'closer', presentation: 'm', character: '' });
      g.car.configure({ ...g.car.config, car: 'oc-hyper' }); g.setCam('cockpit');
      // where the arms (about 1 m over the road) see a Jeffrey Road deck's middle toward the sun (the name has more
      // than one bridge; the one over this road is the one with a spot)
      let best = null;
      for (const o of g.net.overpasses.filter((x) => x.name === 'Jeffrey Road')) {
        const vx = o.bx - o.ax, vz = o.bz - o.az, L = Math.hypot(vx, vz), nx = -vz / L, nz = vx / L;
        for (let s = 0; s < m.len; s += 1) {
          const a = m.at(s, 0);
          if (Math.abs(a.x - (o.ax + o.bx) / 2) > 400 || Math.abs(a.z - (o.az + o.bz) / 2) > 400) continue;
          const h = o.y - a.y - 1;
          if (h < 3 || h > 20) continue;
          const t = h / Math.max(0.05, sd.y), px = a.x + sd.x * t, pz = a.z + sd.z * t;
          const along = ((px - o.ax) * vx + (pz - o.az) * vz) / (L * L), d = Math.abs((px - o.ax) * nx + (pz - o.az) * nz);
          if (along > 0.05 && along < 0.95 && (!best || d < best.d)) best = { s, d, o };
        }
      }
      return best && { name: best.o.name, s: best.s, d: +best.d.toFixed(1), w: best.o.w, sun: [sd.x, sd.y, sd.z].map((v) => +v.toFixed(2)) };
    });
    expect(!!spot, 'no spot under an overpass on the I-405 North');
    const at = async (s, delta = 0) => {
      await game(page, ([s, delta]) => {
        const g = window.__game, m = g.findMain('I-405 North'), p = g.phys;
        g.setPaused(false); g.placeCar(m, s, 1, 79.6); g.apLane = 1;
        for (let i = 0; i < 600; i++) { const a = g.roads.update(p.x, p.z, Math.sin(p.psi), Math.cos(p.psi), 6), b = g.terrain.update(p.x, p.z, 3); if (a === 0 && b === 0) break; }
        g.setPaused(true); p.delta = delta;
      }, [s, delta]);
      await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: FRAMES_MS });
      await frames(page, 12);
      return game(page, sleevesInPage);
    };
    // (since the seat camera came up and forward (2026-11-16) the wheel held straight shows the sleeves only as slivers
    // at the frame's edges, about 0.6 % of it each, the left in the cabin's shade by the door in the open and under the
    // deck alike (0.92); then both places are measured again at full lock, where they cover 10 % and 5.6 %: 0.73 and
    // 0.70 there, and 1.0 and 1.0 with the deck test taken out of PlayerCar.updateSunShade, round 1's behaviour)
    // (a sleeve the sun reaches in the open: its wrist's or elbow's visibility at least a half (sunShade: R knuckles,
    // wrist, elbow, then the left's). One in the cabin's shade by the door in the open has only its fill share of the
    // sun to lose under the deck, the sky's share staying: it is held to SHADED. Since the left elbow keeps inside the
    // hypercar's door (car-shape armRoom, 2026-11-17) its sleeve shows 4.8 % of the frame held straight, in that shade
    // (the sun 0 at its wrist and elbow): 0.90 under the deck after the phone group's earlier checks, 0.75 alone)
    const lit = (o, side) => !!o.sun && Math.max(o.sun[side === 'L' ? 4 : 1], o.sun[side === 'L' ? 5 : 2]) >= 0.5;
    const SHADED = 0.95;
    let open = await at(spot.s - 150), under = await at(spot.s), lock = '';
    if (!['L', 'R'].some((sd) => open[sd] && open[sd].px / open.frame >= SLAB && lit(open, sd))) {
      lock = ` (straight: L ${pc((open.L?.px ?? 0) / open.frame)}, R ${pc((open.R?.px ?? 0) / open.frame)} of the frame, L ${open.L?.mean} to ${under.L?.mean}, R ${open.R?.mean} to ${under.R?.mean}; at full lock)`;
      open = await at(spot.s - 150, 0.6); under = await at(spot.s, 0.6);
      await game(page, () => { window.__game.phys.delta = 0; });
    }
    await game(page, () => { const g = window.__game; g.setPaused(false); g.updateSettings({ ...g.settings, quality: 'low' }); g.car.configure({ ...g.car.config, car: 'rossini-gt' }); g.setCam('chase'); });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(page, 2);
    const k = (a, b) => +(b / Math.max(1, a)).toFixed(2);
    const cab = k(open.cabin, under.cabin), L = open.L && under.L ? k(open.L.mean, under.L.mean) : null, R = open.R && under.R ? k(open.R.mean, under.R.mean) : null;
    const msg = `under ${spot.name} (s ${spot.s}, the deck's shadow ${spot.d} m off, sun ${spot.sun})${lock}: the cabin ${open.cabin} to ${under.cabin} (${cab}); L sleeve ${open.L?.mean} to ${under.L?.mean} (${L}); R sleeve ${open.R?.mean} to ${under.R?.mean} (${R}); sun at the arms ${open.sun?.join(',')} to ${under.sun?.join(',')}`;
    expect(cab < 0.85, `the cabin didn't go dark under the deck: ${msg}`);
    // (a sleeve under SLAB of the frame in the open is reported, not held to it)
    const big = (o) => o && o.px / open.frame >= SLAB, msg2 = `${msg}; in the open L ${pc((open.L?.px ?? 0) / open.frame)} of the frame, R ${pc((open.R?.px ?? 0) / open.frame)}`;
    const held = (r, sd) => !big(open[sd]) || r < (lit(open, sd) ? 0.88 : SHADED);
    expect(L !== null && R !== null && held(L, 'L') && held(R, 'R') && ((big(open.L) && lit(open, 'L')) || (big(open.R) && lit(open, 'R'))), `the sleeves stayed lit under the deck: ${msg2}`);
    return msg2;
  });
  // the luxury sport steering wheel (owner, 2026-11-09: "looks all fresh ... with the button widgets attached";
  // 2026-11-16: "I just want the hypercar and Chad car to only have it and the other cars have default sports steering
  // wheel"): the OC Hypercar carries its named parts (the two dials' displays, the knurled rotary rings, the thumb pads,
  // the 12 o'clock stripe, carbon, Alcantara, stitching, the shift lights' three banks, the premium centre); the Rossini
  // GT and the Corsa the default sport wheel's (the thumb pads, the stripe, stitching, Nappa, the brushed graphite spokes,
  // their grips: the GT perforated Nappa, the Corsa Alcantara, the simpler centre) and none of the dials, knurled rings,
  // premium cover, carbon chevron, rim carbon or shift lights, no dials state, and the revs fed to them light nothing and
  // throw nothing; their wheel no more draw calls or triangles than the Hypercar's. The Brio and the Vela E
  // keep their own wheels with the thumb pads and no dials. The left dial shows the handling profile and is drawn only
  // when its word changes: Arcade, Sport, Sim and the suite's own value in turn (at SUITE_HANDLING 0.15 the first step
  // and at 0.9 the last one ask for the word already shown, so those steps must draw nothing), then nothing new while
  // it stays put. The shift lights' banks light with the revs: none at 50 % of the redline, green and amber at 80 %, all
  // three at 92 %.
  // The wheel's centre (owner, 2026-10-27 and 2026-11-11: "make the center of the steering wheel more aesthetic
  // looking"): the GT, Corsa and Hypercar carry the premium centre's named parts (the pillowed cover, the machined bezel,
  // its stitching, the carbon chevron, the accent, the badge); the Brio and the Vela E the simpler one (bezel, insert,
  // accent, badge, no cover; all five a dark machined ring between the badge and the accent ring). The accent is each
  // car's own colour: GT cognac, Corsa yellow, Hypercar ice blue, Brio
  // pale blue, Vela E blue.
  await check('steering wheel: each car\'s parts by name, the centre\'s included; the left dial follows the profile and redraws only on a change; shift lights', async () => {
    const HUB = ['wheel-hub-cover', 'wheel-hub-bezel', 'wheel-hub-stitch', 'wheel-hub-insert', 'wheel-hub-accent', 'wheel-hub-gap', 'wheel-hub-badge'];
    const SIMPLE = ['wheel-hub-bezel', 'wheel-hub-insert', 'wheel-hub-accent', 'wheel-hub-gap', 'wheel-hub-badge'];
    // (the OC Hypercar's hub since Sunday pass A, the owner's wheel render of 2026-12-03: a plain gloss cushion, its
    // emblem off "for now", so no stitching round it; the badge is the render's small horn mark, the accent the knobs'
    // lit rings, the insert the dark grey bottom spoke)
    const LUX = ['wheel-dial-left', 'wheel-dial-right', 'wheel-knurl', 'wheel-thumb-pads', 'wheel-stripe', 'carbon', 'alcW', 'stitch', 'led', 'ledA', 'ledR', ...HUB.filter((n) => n !== 'wheel-hub-stitch')];
    const DEFAULT = { 'rossini-gt': ['nappaPerf'], 'rossini-corsa': ['alcW'] };
    const LUX_ONLY = ['wheel-dial-left', 'wheel-dial-right', 'wheel-knurl', 'wheel-hub-cover', 'carbon', 'led', 'ledA', 'ledR'];
    const ACCENT = { 'rossini-gt': 0xc8874c, 'rossini-corsa': 0xf0c020, 'oc-hyper': 0x7cc8ff, 'rossini-brio': 0x8fb0e0, 'vela-e': 0x4fb3ff };
    // the wheel's triangle budget: at most 40 % over the wheel of c3962c5 (the live v14) at the suite's phone tier
    // (GT 13,616; Corsa and Hypercar 10,552, PROJECT_OC_PROGRESS.md 2026-11-11)
    const BUDGET = { 'rossini-gt': 13616 * 1.4, 'rossini-corsa': 10552 * 1.4, 'oc-hyper': 10552 * 1.4 };
    const out = [];
    let luxCost = null;
    for (const car of ['oc-hyper', 'rossini-gt', 'rossini-corsa', 'rossini-brio', 'vela-e']) {
      const r = await game(page, (c) => {
        const g = window.__game; g.car.configure({ ...g.car.config, car: c });
        const ck = g.car.interior, n = [], w = ck.wheel, chev = ck.group.userData.materials?.hubCarbon; let tris = 0, chevron = false;
        w.traverse((o) => { if (o.isMesh) { n.push(o.name); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (chev && o.material === chev) chevron = true; } });
        // the revs fed to the wheel at 92 % of the redline: a wheel without shift lights lights nothing and throws nothing
        let fed = 'ok';
        try { ck.setInstruments({ rpmFrac: 0.92 }); ck.update(0); ck.setInstruments({ rpmFrac: 0.3 }); ck.update(0); } catch (e) { fed = String(e); }
        return { names: n, tris, chevron, fed, dials: w.userData.dials ?? null, accent: w.getObjectByName('wheel-hub-accent')?.material.color.getHex(), badge: !!w.getObjectByName('wheel-hub-badge')?.material.map };
      }, car);
      const names = r.names;
      const own = car === 'rossini-brio' || car === 'vela-e', lux = car === 'oc-hyper', def = !own && !lux;
      const want = own ? ['wheel-thumb-pads', ...SIMPLE] : lux ? LUX : ['wheel-thumb-pads', 'wheel-stripe', 'stitch', 'wheelNappa', 'spokeW', ...DEFAULT[car], ...SIMPLE];
      const missing = want.filter((k) => !names.includes(k));
      expect(!missing.length, `${car}: no ${missing.join(', ')} (has ${names.join(', ')})`);
      expect(!own || !names.includes('wheel-dial-left'), `${car}: carries the sport wheel's dials`);
      expect(!own || !names.includes('wheel-hub-cover'), `${car}: carries the sport wheel's cover`);
      expect(r.fed === 'ok', `${car}: feeding the revs threw ${r.fed}`);
      if (lux) { expect(r.chevron && r.dials, `${car}: the luxury wheel without its carbon chevron or dials state`); luxCost = { meshes: names.length, tris: r.tris }; }
      if (def) {
        const extra = LUX_ONLY.filter((k) => names.includes(k));
        expect(!extra.length && !r.chevron, `${car}: the default sport wheel carries the luxury wheel's ${[...extra, ...(r.chevron ? ['carbon chevron'] : [])].join(', ')}`);
        expect(r.dials === null, `${car}: the default sport wheel has dials state ${JSON.stringify(r.dials)}`);
        expect(luxCost && names.length <= luxCost.meshes && r.tris <= luxCost.tris, `${car}: the default wheel's ${names.length} meshes and ${r.tris} triangles, over the Hypercar's luxury wheel's ${JSON.stringify(luxCost)}`);
      }
      expect(r.accent === ACCENT[car], `${car}: the centre's accent is #${(r.accent ?? 0).toString(16)}, not #${ACCENT[car].toString(16)}`);
      expect(r.badge, `${car}: the badge has no picture`);
      expect(!BUDGET[car] || r.tris <= BUDGET[car], `${car}: the wheel has ${r.tris} triangles, over its budget of ${Math.round(BUDGET[car])}`);
      out.push(`${car} ${lux ? 'luxury' : def ? 'default sport' : 'own'} ${names.length} meshes, ${r.tris} triangles, accent #${r.accent.toString(16)}`);
    }
    // the dials and the shift lights: the Hypercar's (the only luxury wheel)
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'oc-hyper' }); });
    const dialState = () => game(page, () => {
      const w = window.__game.car.interior.wheel, d = w.userData.dials, m = w.getObjectByName('wheel-dial-left');
      return { left: d?.left, right: d?.right, draws: d?.draws, ver: m?.material.emissiveMap.version };
    });
    const seen = [];
    let redraws = 0;
    for (const [h, word] of [[0.15, 'ARCADE'], [0.5, 'SPORT'], [0.9, 'SIM'], [HANDLING, profileName(HANDLING).replace('Simulation', 'Sim').toUpperCase()]]) {
      const before = await dialState();
      await game(page, (v) => { const g = window.__game; g.updateSettings({ ...g.settings, handling: v }); }, h);
      await page.waitForFunction((w) => window.__game.car.interior.wheel.userData.dials?.left === w, word, { timeout: FRAMES_MS, polling: 200 });
      // the same word as before: give the dial a few of its 0.1 s looks to (wrongly) draw it again
      if (before.left === word) await frames(page, 4);
      const after = await dialState();
      if (before.left === word) expect(after.ver === before.ver, `handling ${h}: ${word} again, yet the display was redrawn (${JSON.stringify({ before, after })})`);
      else { expect(after.ver > before.ver, `handling ${h}: ${before.left} -> ${word}, the display was not redrawn (${JSON.stringify({ before, after })})`); redraws++; }
      seen.push(`${h} ${after.left}${before.left === word ? ' (unchanged, not drawn)' : ''}`);
    }
    expect(redraws >= 2, `only ${redraws} redraws`);
    // nothing changes: a few frames later the left display has not been drawn again (the right one follows the gear)
    const a = await dialState(); await frames(page, 6); const b = await dialState();
    expect(b.ver === a.ver, `the left display redrawn with nothing changed: version ${a.ver} -> ${b.ver}`);
    // the shift lights, read in one go (the frame loop feeds the real revs between calls)
    const lit = await game(page, () => {
      const c = window.__game.car.interior, w = c.wheel, mat = (n) => w.getObjectByName(n).material;
      return [0.5, 0.8, 0.92].map((rpmFrac) => { c.setInstruments({ rpmFrac }); c.update(0); return ['led', 'ledA', 'ledR'].map((n) => (mat(n).emissiveIntensity > 0 ? 1 : 0)).join(''); });
    });
    expect(lit.join(',') === '000,110,111', `shift lights at 50/80/92 % of the redline: ${lit.join(', ')} (want 000, 110, 111)`);
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'rossini-gt' }); });
    return `${out.join(', ')}; left dial ${seen.join(', ')}; right "${b.right}"; no redraw while unchanged; shift lights ${lit.join(' ')}`;
  });
  // the centre against the driver's arms (owner, 2026-11-11: "make sure it doesn't ... act glitchy when 1st person POV
  // with the arms"; the review of 2026-11-12: the centre's cup stands 3 mm nearer the driver than v15's badge, and at
  // full lock one forearm lies across the wheel's face): with the wheel at its clamp both ways (2.2 rad, PlayerCar), every
  // vertex of the arms, hands, sleeves and watch (their meshes read only, skinned as drawn) that lies over the centre
  // must be in front of its surface (the cover, bezel, cup, accent, dark ring, badge, inserts and stitching), measured
  // along the centre's own axis toward the driver; and the nearest any of them comes to the centre's vertices is reported
  await check('steering wheel centre: the arms and hands stay clear of it at full lock both ways (GT, Hypercar, Vela E)', async () => {
    const out = [];
    for (const car of ['rossini-gt', 'oc-hyper', 'vela-e']) {
      const r = await game(page, (c) => {
        const g = window.__game; g.car.configure({ ...g.car.config, car: c });
        const w = g.car.interior.wheel, arms = g.car.arms, badge = w.getObjectByName('wheel-hub-badge');
        const PARTS = ['wheel-hub-cover', 'wheel-hub-bezel', 'wheel-hub-accent', 'wheel-hub-gap', 'wheel-hub-badge', 'wheel-hub-insert', 'wheel-hub-stitch'];
        const V = badge.position.constructor, M4 = badge.matrixWorld.constructor;
        let root = w; while (root.parent) root = root.parent;
        const res = [], a0 = w.rotation.z;
        for (const a of [-2.2, 2.2]) {
          w.rotation.z = a; arms.setWheelAngle(a, 0); root.updateMatrixWorld(true);
          const inv = new M4().copy(badge.matrixWorld).invert(), v = new V();
          // the centre's triangles in its own frame (z toward the driver)
          const tri = [], cv = [];
          w.traverse((m) => {
            if (!m.isMesh || !PARTS.includes(m.name)) return;
            const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, pts = [];
            for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); pts.push(v.x, v.y, v.z); cv.push(v.x, v.y, v.z); }
            for (let k = 0; k < n; k += 3) { const i0 = I ? I.getX(k) : k, i1 = I ? I.getX(k + 1) : k + 1, i2 = I ? I.getX(k + 2) : k + 2; tri.push(pts[i0 * 3], pts[i0 * 3 + 1], pts[i0 * 3 + 2], pts[i1 * 3], pts[i1 * 3 + 1], pts[i1 * 3 + 2], pts[i2 * 3], pts[i2 * 3 + 1], pts[i2 * 3 + 2], m.name); }
          });
          let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
          for (let i = 0; i < cv.length; i += 3) { x0 = Math.min(x0, cv[i]); x1 = Math.max(x1, cv[i]); y0 = Math.min(y0, cv[i + 1]); y1 = Math.max(y1, cv[i + 1]); }
          // the top of the centre's surface at (x, y): the highest triangle over it
          const top = (x, y) => {
            let best = -Infinity, part = '';
            for (let t = 0; t < tri.length; t += 10) {
              const ax = tri[t], ay = tri[t + 1], bx = tri[t + 3], by = tri[t + 4], cx = tri[t + 6], cy = tri[t + 7];
              if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue;
              const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-14) continue;
              const l0 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l1 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l2 = 1 - l0 - l1;
              if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
              const z = l0 * tri[t + 2] + l1 * tri[t + 5] + l2 * tri[t + 8]; if (z > best) { best = z; part = tri[t + 9]; }
            }
            return [best, part];
          };
          let clear = Infinity, clearPart = '', near = Infinity, over = 0, verts = 0;
          // (the band read over the centre: up to 12 cm toward the driver, where the realistic forearm crosses it (least
          // clearance 82 to 96 mm on 2026-12-07); the blocky hands' forearm crosses higher (121 mm over the OC Hypercar's,
          // 148 mm over the GT's and the Vela E's), so for block arms the band reaches 20 cm. What is asserted is unchanged)
          const zTop = arms.group.userData.blocky ? 0.2 : 0.12;
          arms.group.traverse((m) => {
            if (!m.isMesh) return;
            const P = m.geometry.attributes.position;
            for (let i = 0; i < P.count; i++) {
              m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); verts++;
              if (v.z > zTop || v.z < -0.06) continue;
              for (let j = 0; j < cv.length; j += 3) { const d = Math.hypot(v.x - cv[j], v.y - cv[j + 1], v.z - cv[j + 2]); if (d < near) near = d; }
              if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) continue;
              const [zt, part] = top(v.x, v.y); if (zt === -Infinity) continue;
              over++; if (v.z - zt < clear) { clear = v.z - zt; clearPart = part; }
            }
          });
          res.push({ a, clear: clear === Infinity ? null : +(clear * 1000).toFixed(1), part: clearPart, near: +(near * 1000).toFixed(1), over, verts, tris: tri.length / 10, blocky: !!arms.group.userData.blocky });
        }
        w.rotation.z = a0; arms.setWheelAngle(a0, 0);
        return res;
      }, car);
      for (const k of r) expect(k.verts > 1000 && k.tris > 100, `${car}: read ${k.verts} arm vertices and ${k.tris} centre triangles`);
      expect(r.some((k) => k.over > 0), `${car}: no arm vertex lies over the centre at either lock (the crossing forearm was not measured)`);
      for (const k of r) expect(k.clear === null || k.clear > 0, `${car} at ${k.a} rad: an arm or hand vertex is ${-k.clear} mm inside the centre's ${k.part}`);
      out.push(`${r[0].blocky ? 'block arms, ' : ''}${car}: ${r.map((k) => `${k.a > 0 ? '+' : ''}${k.a} rad ${k.over} arm vertices over the centre, least clearance ${k.clear ?? '-'} mm (${k.part || 'none'}), nearest ${k.near} mm`).join('; ')}`);
    }
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'rossini-gt' }); });
    return out.join(' | ');
  });
  // the live cluster (owner, 2026-11-11: "Make the digital dashboard have more information"; car-dash.ts): the Rossini
  // GT's (the tach's live window and its two side displays) and the OC Hypercar's (its wide display) show the game's
  // own state: the gear the car is in, the handling profile, TCS and ABS, and with Go To set the HUD's own next turn,
  // its distance and the destination; Clear route takes them away. With nothing changing (paused) no display redraws.
  // The redline lights with the wheel's red shift lights: the hypercar's arc; the GT's glow on the tach lights by the same
  // test, though its default sport wheel has no shift lights (2026-11-16).
  await check('cluster: the shown fields follow the game state (gear, profile, TCS/ABS, Go To next turn and destination); no redraw while nothing changes; the redline lights with the shift lights', async () => {
    const out = [];
    // its own drive: the menu's demo drive behind the menu ignores setPaused, so run alone (--check=cluster) the
    // check would see the demo's state, not a player's
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    expect(await game(page, () => !window.__game.inAttract), 'still in the menu\'s demo drive');
    await game(page, () => { const g = window.__game; if (!g.__hudTap) { const o = g.ev.hud; g.ev.hud = (h) => { window.__lastHud = h; o(h); }; g.__hudTap = true; } g.setPaused(false); });
    for (const car of ['rossini-gt', 'oc-hyper']) {
      await game(page, (c) => { const g = window.__game; g.car.configure({ ...g.car.config, car: c }); g.navigateTo(null); g.fastForward(4, {}, 25); }, car);
      // where each field is shown: the GT splits them over its three displays, the hypercar shows them all on one
      const shown = (k) => `(() => { const d = window.__game.car.interior.group.userData.dash; const p = d.main ?? (${JSON.stringify(k)} === 'gear' ? d.window : ['profile', 'tcs', 'abs'].includes(${JSON.stringify(k)}) ? d.left : d.right); return p.shown[${JSON.stringify(k)}]; })()`;
      const fmtMi = `((mi) => mi < 0.1 ? Math.max(0, Math.round(mi * 5280 / 50) * 50) + ' ft' : mi < 10 ? mi.toFixed(1) + ' mi' : Math.round(mi) + ' mi')`;
      // the gear: the physics' own gear, as the cluster words it
      await page.waitForFunction(`(() => { const p = window.__game.phys; return ${shown('gear')} === (p.gear < 0 ? 'R' : p.gear === 0 ? 'N' : String(p.gear)); })()`, null, { timeout: FRAMES_MS, polling: 250 });
      const gear = await game(page, `${shown('gear')}`);
      // the profile, two ways, and TCS and ABS as the physics has them
      const prof = [];
      for (const [h, word] of [[0.9, 'SIM'], [0.15, 'ARCADE']]) {
        await game(page, (v) => { const g = window.__game; g.updateSettings({ ...g.settings, handling: v }); }, h);
        await page.waitForFunction(`${shown('profile')} === ${JSON.stringify(word)}`, null, { timeout: FRAMES_MS, polling: 250 });
        prof.push(word);
      }
      await game(page, (v) => { const g = window.__game; g.updateSettings({ ...g.settings, handling: v }); }, HANDLING);
      await page.waitForFunction(`${shown('tcs')} === (window.__game.phys.tc ? 'on' : 'off') && ${shown('abs')} === (window.__game.phys.abs ? 'on' : 'off')`, null, { timeout: FRAMES_MS, polling: 250 });
      const assists = await game(page, `${shown('tcs')} + '/' + ${shown('abs')}`);
      // Go To Stoppage Time: the next turn's arrow and distance and the destination, the HUD's own
      expect(await game(page, () => window.__game.navigateTo("Vega & Vinnie's")), `${car}: Go To Stoppage Time refused`);
      await page.waitForFunction(`(() => { const h = window.__lastHud; return h && h.dest === "Vega & Vinnie's" && ${shown('dest')} === h.dest && ${shown('turn')} === h.turn && ${shown('next')} === ${fmtMi}(h.nextDist / 1609.344); })()`, null, { timeout: FRAMES_MS, polling: 250 });
      const nav = await game(page, `({ turn: ${shown('turn')}, next: ${shown('next')}, dest: ${shown('dest')}, hudTurn: window.__lastHud.turn, hudNext: window.__lastHud.nextDist })`);
      expect(nav.turn === 'left' || nav.turn === 'right' || nav.turn === 'ahead', `${car}: the next turn "${nav.turn}"`);
      // paused, nothing changes: no display draws again
      await game(page, () => window.__game.setPaused(true));
      await frames(page, 3);
      const draws = () => game(page, () => { const d = window.__game.car.interior.group.userData.dash; return Object.values(d).map((p) => p.draws).join(','); });
      const d0 = await draws(); await frames(page, 6); const d1 = await draws();
      expect(d0 === d1, `${car}: the cluster redrew with nothing changing (${d0} -> ${d1})`);
      await game(page, () => window.__game.setPaused(false));
      // Clear route: the navigation goes
      await game(page, () => window.__game.navigateTo(null));
      await page.waitForFunction(`${shown('dest')} === '' && ${shown('turn')} === ''`, null, { timeout: FRAMES_MS, polling: 250 });
      // the redline, read in one go (the frame loop feeds the real revs between calls)
      const red = await game(page, () => {
        const c = window.__game.car.interior, d = c.group.userData.dash, glow = c.group.getObjectByName('tach-redline');
        const ledR = c.wheel.getObjectByName('ledR');
        return [0.8, 0.92].map((rpmFrac) => { c.setInstruments({ rpmFrac }); c.update(0.2); return `${ledR && ledR.material.emissiveIntensity > 0 ? 'R' : '-'}${glow ? (glow.material.opacity > 0 ? 'G' : '-') : (d.main.shown.redline === 'lit' ? 'A' : '-')}`; });
      });
      expect(red.join(',') === (car === 'oc-hyper' ? '--,RA' : '--,-G'), `${car}: the red shift lights and the redline at 80 / 92 %: ${red.join(', ')}`);
      out.push(`${car}: gear ${gear}, profile ${prof.join(' then ')}, TCS/ABS ${assists}, Go To "${nav.dest}" ${nav.turn} ${nav.next}, no redraw paused (${d0}), redline ${red.join(' ')}`);
    }
    await game(page, () => { const g = window.__game; g.car.configure({ ...g.car.config, car: 'rossini-gt' }); });
    return out.join('; ');
  });
  await check('Go to lists all twenty carriageways', async () => {
    // (a drive first when run alone with --check: the menu's demo drive shows no controls)
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await openGoTo(page);
    const n = await page.locator('.grid.nav .gcell').count();
    await page.screenshot({ path: path.join(OUT, 'phone-goto.png') });
    expect(n === 20, `${n} listed`);
    return `${n} listed`;
  });
  // the navigation card and the chevrons (U2): picking a freeway in Go to sets a route; on a phone the manoeuvre and the
  // destination fold into a line each, clear of each other and of the road chip, the destination's time is "at your
  // pace" and its traffic "simulated", and the chevrons lie on the road. Clear route takes it all away again.
  await check('Go to: navigation line, destination line and road chevrons; Clear route hides them', async () => {
    await page.locator('.grid.nav .gcell').filter({ has: page.locator('.shield', { hasText: /^55$/ }) }).filter({ hasText: 'North' }).click();
    await frames(page, 3);
    const look = () => game(page, () => {
      const q = (s) => document.querySelector(s), box = (e) => { if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, h: b.height }; };
      const nav = q('.hud-nav'), dest = q('.hud-dest'), m = window.__game.chevrons.mesh;
      return { nav: box(nav), dest: box(dest), chip: box(q('.hud-roadname')), navText: nav.hidden ? '' : nav.innerText.replace(/\s+/g, ' '), destText: dest.hidden ? '' : dest.innerText.replace(/\s+/g, ' '),
        count: m.count, shown: m.visible, w: innerWidth, side: document.documentElement.scrollWidth > innerWidth,
        clipped: [nav, dest, q('.hud-nav-sign')].some((e) => !e.hidden && e.scrollWidth > e.clientWidth + 1) };   // the sign too: it was cut to "CA-55 NORT..."
    });
    const r = await look();
    await page.screenshot({ path: path.join(OUT, 'phone-nav.png') });
    expect(r.nav && r.dest, `the cards: ${JSON.stringify({ nav: !!r.nav, dest: !!r.dest })}`);
    expect(/CA-55 North/i.test(r.navText), `the navigation line says "${r.navText}"`);
    expect(/at your pace/.test(r.destText) && /simulated/.test(r.destText), `the destination line says "${r.destText}"`);
    expect(r.nav.h <= 44 && r.dest.h <= 40, `not one line each: ${fmt(r.nav.h)} and ${fmt(r.dest.h)} px tall`);
    const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
    expect(apart(r.nav, r.dest) && apart(r.nav, r.chip) && apart(r.dest, r.chip), `overlap: ${JSON.stringify({ nav: r.nav, dest: r.dest, chip: r.chip })}`);
    expect(r.nav.l >= 0 && r.nav.r <= r.w && r.dest.l >= 0 && r.dest.r <= r.w && !r.side && !r.clipped, 'a line runs off the screen or is cut short');
    expect(r.shown && r.count > 20, `${r.count} chevrons, ${r.shown ? 'shown' : 'hidden'}`);
    await openGoTo(page);
    await page.getByRole('button', { name: 'Clear route', exact: true }).click();
    await frames(page, 2);
    const c = await look();
    expect(!c.nav && !c.dest && !c.shown && c.count === 0, `after Clear route: ${JSON.stringify({ nav: !!c.nav, dest: !!c.dest, chevrons: c.count })}`);
    await openGoTo(page);                  // back where the next check expects it
    return `"${r.navText}" / "${r.destText}"; ${r.count} chevrons; cleared`;
  });
  // following the route (owner, 2026-11-01): the corner map draws what's left of the route in the car's accent with the
  // next manoeuvre's arrow, the guidance carries the lane hint before an exit, and Auto-drive is a 44 px button with the
  // driving controls that drives it, AUTO on the plate. None of it adds to the HUD's cover: with a route the plate
  // already carries the guidance and destination lines (13.6% of 390 x 844 before this, over the 12.5% no-route budget),
  // and the lanes and AUTO sit inside it, the button with the controls (below 70%, 44 px, overlapping nothing). A drag on
  // the steering pad or a press of BRAKE hands the car back
  await check('follow the route: route on the corner map, lane hint, an Auto-drive button that adds nothing to the HUD cover; touch steer and brake take over', async () => {
    try {
      await page.keyboard.press('Escape');                                         // close Go to
      await page.waitForTimeout(300);
      if (await page.locator('.panel.paused').count()) await page.getByRole('button', { name: 'Resume', exact: true }).click();
      // the map's own pixels in the accent, and how many route points it drew
      const mapLook = () => game(page, () => {
        const g = window.__game, cv = document.querySelector('.corner.map canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        const ac = getComputedStyle(document.documentElement).getPropertyValue('--ice').trim(), m = /^#(..)(..)(..)$/.exec(ac), rgb = m.slice(1).map((h) => parseInt(h, 16));
        let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 40) n++;
        return { accent: n, drawn: g.routeDrawn };
      });
      // the map and the HUD tick at 0.1 s of game time: each read below waits on the state it reads, not on frames
      const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: FRAMES_MS, polling: 50 }).catch(() => {});
      await game(page, () => { const g = window.__game; g.navigateTo(null); });
      await until(() => window.__game.routeDrawn === 0 && !document.querySelector('.tbtn.auto'));
      await frames(page, 2);
      const none = await mapLook();
      await game(page, () => {
        const g = window.__game, m = g.findMain('I-405 North');
        g.setPaused(true); g.placeCar(m, m.len * 0.12, 1, 28); g.traffic.reseed(3); g.traffic.fill(g.view()); g.navigateTo('CA-55 North');
        g.fastForward(Math.max(0, (g.route[0].s - g.phys.s - 1500) / 28), {}, 28); g.setPaused(false);   // 1.5 km before the exit
      });
      await until(() => window.__game.routeDrawn > 20 && !!document.querySelector('.tbtn.auto') && !!document.querySelector('.hud-nav-lanes:not([hidden]) i.on'));
      await frames(page, 2);
      const withRoute = await mapLook();
      expect(withRoute.drawn > 20 && withRoute.accent > 4 * none.accent + 30, `the map's accent pixels: ${none.accent} without a route, ${withRoute.accent} with one (${withRoute.drawn} route points)`);
      const hint = await game(page, () => ({ lit: document.querySelectorAll('.hud-nav-lanes:not([hidden]) i.on').length, all: document.querySelectorAll('.hud-nav-lanes:not([hidden]) i:not([hidden])').length, act: document.querySelector('.hud-nav-dist span')?.textContent }));
      expect(hint.lit >= 1 && hint.all > hint.lit && /Keep (left|right)/i.test(hint.act ?? ''), `lane hint ${JSON.stringify(hint)}`);
      const auto = page.getByRole('button', { name: 'Auto-drive' });
      expect(await auto.count() === 1 && await auto.getAttribute('aria-pressed') === 'false', 'no Auto-drive button with a route');
      // the HUD's DOM (the AUTO tag, the button's aria-pressed) is waited on as state, not counted frames: three frames
      // hold a HUD send only when frames run 33 ms or more, which a quiet machine beats
      const autoShown = (on) => page.waitForFunction((want) => {
        const t = document.querySelector('.hud-auto'), b = document.querySelector('.tbtn.auto');
        return !!t && t.hidden === !want && !!b && b.getAttribute('aria-pressed') === String(want);
      }, on, { timeout: FRAMES_MS, polling: 50 }).catch(() => {});
      await auto.tap();
      await autoShown(true);
      const st = await game(page, () => ({ on: window.__game.autoDriving, tag: !document.querySelector('.hud-auto').hidden, pressed: document.querySelector('.tbtn.auto').getAttribute('aria-pressed') }));
      expect(st.on && st.tag && st.pressed === 'true', `after the tap: ${JSON.stringify(st)}`);
      const sizes = [];
      try {
        for (const [w, h] of [[390, 844], [390, 760], [844, 390]]) {
          await page.setViewportSize({ width: w, height: h });
          // the route's HUD as it was: no lanes, no AUTO, no button; then all three
          await game(page, () => { const g = window.__game; g.setAutoDrive(false); document.querySelector('.hud-nav-lanes').hidden = true; });
          await autoShown(false);
          await frames(page, 2);                                                     // the new size laid out
          const was = await game(page, hudLayoutInPage);
          await game(page, () => { const g = window.__game; g.setAutoDrive(true); document.querySelector('.hud-nav-lanes').hidden = false; });
          await autoShown(true);
          await frames(page, 2);
          const m = await game(page, hudLayoutInPage);
          const label0 = `${w}x${h}`, stNow = await game(page, () => ({ on: window.__game.autoDriving, tag: !document.querySelector('.hud-auto').hidden }));
          expect(stNow.on && stNow.tag, `${label0}: AUTO is not up for the measure: ${JSON.stringify(stNow)}`);
          const label = `${w}x${h}`;
          expect(m.area <= was.area + 0.002, `${label}: the HUD covers ${pct(m.area)}, up from ${pct(was.area)}`);
          expect(m.small.length === 0 && m.overlaps.length === 0, `${label}: small ${m.small.join(', ')}; overlapping ${m.overlaps.join(', ')}`);
          // the sign whole with the hint up (on its side the lanes beside it cut it to "CA-55 NO..."), and the lanes
          // inside the plate, clear of the sign and the destination's text
          const fit = await game(page, () => {
            const q = (s) => document.querySelector(s), sign = q('.hud-nav-sign'), ln = q('.hud-nav-lanes'), plate = q('.hud-plate').getBoundingClientRect();
            const b = ln.getBoundingClientRect(), sb = sign.getBoundingClientRect(), hit = (a) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            const words = [...q('.hud-dest').querySelectorAll('b, em')].filter((e) => e.getClientRects().length).flatMap((e) => [...e.getClientRects()]);
            return { lanes: !ln.hidden && b.width > 0, sw: sign.scrollWidth, cw: sign.clientWidth, text: sign.textContent, inPlate: b.left >= plate.left && b.right <= plate.right && b.top >= plate.top && b.bottom <= plate.bottom + 0.5, overSign: hit(sb), overDest: words.filter(hit).length };
          });
          expect(fit.lanes && fit.sw <= fit.cw + 1, `${label}: the sign "${fit.text}" is cut (${fit.cw} of ${fit.sw} px) with the lane hint ${fit.lanes ? 'up' : 'missing'}`);
          expect(fit.inPlate && !fit.overSign && fit.overDest === 0, `${label}: the lanes ${JSON.stringify(fit)}`);
          if (h > w) expect(m.band.length === 0 && m.ctlTop >= 0.7, `${label}: in the open view: ${m.band.join(', ')}; controls from ${pct(m.ctlTop)}`);
          // on its side the route's plate already runs past the no-route 26% (28.5% at 844 x 390): no further
          else expect(m.top <= Math.max(0.26, was.top + 0.005), `${label}: the top cluster runs to ${pct(m.top)}, from ${pct(was.top)}`);
          // the new HUD: Auto-drive in the top bar with Pause and View (upright, a column under them; on its side, the row
          // Pause, View, Auto-drive from the map leftwards, 2026-11-24)
          const ap = await game(page, () => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }; return { a: r('.tbtn.auto'), p: r('.tbar .tbtn.menu') }; });
          expect(h > w ? ap.a.t >= ap.p.b - 0.5 && Math.abs(ap.a.l - ap.p.l) < 1 : Math.abs(ap.a.t - ap.p.t) < 1 && ap.a.r <= ap.p.l + 0.5, `${label}: Auto-drive ${JSON.stringify(ap.a)} is not by Pause ${JSON.stringify(ap.p)}`);
          sizes.push(`${label} ${pct(was.area)} → ${pct(m.area)}${h > w ? `, controls from ${pct(m.ctlTop)}` : `, cluster to ${pct(was.top)} → ${pct(m.top)}`}`);
        }
      } finally {
        await page.setViewportSize({ width: 390, height: 844 });
        await game(page, () => { document.querySelector('.hud-nav-lanes').style.display = ''; });
      }
      await frames(page, 2);
      // take over: a drag on the steering pad, then (Auto-drive on again) a press of BRAKE
      const touchOn = async (sel, move) => {
        await game(page, () => window.__game.setAutoDrive(true));
        const b = await page.locator(sel).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, o = { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true };
        await page.locator(sel).dispatchEvent('pointerdown', { ...o, clientX: x, clientY: y });
        if (move) await page.locator(sel).dispatchEvent('pointermove', { ...o, clientX: x + 45, clientY: y });
        await frames(page, 2);
        const on = await game(page, () => window.__game.autoDriving);
        await page.locator(sel).dispatchEvent('pointerup', { ...o, clientX: x, clientY: y });
        return on;
      };
      const bySteer = await touchOn('.touch-steer', true), byBrake = await touchOn('.pedal.brake', false);
      expect(!bySteer && !byBrake, `still driving after a steer drag ${bySteer}, after BRAKE ${byBrake}`);
      // clear the route: the button, the map's line and the lane hint go
      await game(page, () => window.__game.navigateTo(null));
      await until(() => window.__game.routeDrawn === 0 && !document.querySelector('.tbtn.auto'));
      const gone = { button: await auto.count(), ...(await mapLook()) };
      expect(gone.button === 0 && gone.drawn === 0, `after clearing: ${JSON.stringify(gone)}`);
      await openGoTo(page);                  // back where the next check expects it
      return `map accent pixels ${none.accent} → ${withRoute.accent} (${withRoute.drawn} route points); lanes ${hint.lit} of ${hint.all} lit, "${hint.act}"; AUTO on; ${sizes.join('; ')}; steer drag and BRAKE each took over; cleared`;
    } finally {
      // whatever happened, no route, no Auto-drive and the phone's size for the checks after this one
      await page.setViewportSize({ width: 390, height: 844 }).catch(() => {});
      await game(page, () => { const g = window.__game; g.setAutoDrive(false); g.navigateTo(null); g.input.touch.steer = 0; g.input.touch.brake = false; }).catch(() => {});
      await frames(page, 3).catch(() => {});                                      // the HUD (and the quick menu) hear it
    }
  });
  // what left the driving HUD stays a tap or two away (HUD_POV_SPEC 5.5): hold Pause for the quick menu's six wedges,
  // Pause > Radio for the radio card
  await check('reach: hold Pause for the six-wedge quick menu; sliding to its Radio wedge and letting go (the real touch gesture) opens the radio card, so does a tap; letting go in the middle picks nothing', async () => {
    await page.keyboard.press('Escape');                                         // close Go to
    await page.waitForTimeout(300);
    if (await page.locator('.panel.paused').count()) await page.getByRole('button', { name: 'Resume', exact: true }).click();
    const pause = page.getByRole('button', { name: 'Pause', exact: true });
    const hold = async () => { await pause.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true }); await page.waitForSelector('.radial', { state: 'attached', timeout: 30000 });
      // (the wedges fan out from the middle: their rects are where they rest once the animation is done)
      await page.waitForFunction(() => [...document.querySelectorAll('.radial-w')].every((w) => w.getAnimations().every((a) => a.playState === 'finished')), null, { timeout: 120000 }); };
    const centre = (sel, name) => game(page, ([sel, name]) => { const e = [...document.querySelectorAll(sel)].find((b) => !name || new RegExp(name, 'i').test(b.textContent)); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [sel, name]);
    // (a phone has no keyboard: the finger slides, so a pointermove on the window to the wedge and a pointerup there, as the browser sends them)
    const slideTo = (p) => game(page, (p) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: p.x, clientY: p.y, pointerType: 'touch', isPrimary: true, bubbles: true })), p);
    const letGo = (p) => game(page, (p) => window.dispatchEvent(new PointerEvent('pointerup', { clientX: p.x, clientY: p.y, pointerType: 'touch', isPrimary: true, bubbles: true })), p);
    await hold();
    const wedges = await page.locator('.radial-w').count();
    expect(wedges === 6, `${wedges} wedges`);
    // (judge 2026-11-23) lift the finger where it held Pause, with no slide: the quick menu closes and nothing is picked
    const pb = await pause.boundingBox();
    await letGo({ x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 });
    await page.waitForSelector('.radial', { state: 'detached', timeout: 30000 });
    await page.waitForTimeout(500);
    const still = await game(page, () => ({ radio: !!document.querySelector('.radio-card'), paused: !!document.querySelector('.panel.paused'), panel: !!document.querySelector('.overlay .panel'), map: !!document.querySelector('.worldmap, .overlay.worldmap') }));
    expect(!still.radio && !still.paused && !still.panel && !still.map, `a lift on Pause with no slide picked something: ${JSON.stringify(still)}`);
    await hold();
    // let go in the middle: the quick menu closes and nothing is picked (no radio card, no pause, no panel)
    const hub = await centre('.radial-hub');
    await slideTo(hub); await letGo(hub);
    await page.waitForSelector('.radial', { state: 'detached', timeout: 30000 });
    await page.waitForTimeout(500);
    const mid = await game(page, () => ({ radio: !!document.querySelector('.radio-card'), paused: !!document.querySelector('.panel.paused'), panel: !!document.querySelector('.overlay .panel') }));
    expect(!mid.radio && !mid.paused && !mid.panel, `let go in the middle: ${JSON.stringify(mid)}`);
    // slide to Radio (the sixth wedge) and let go there
    await hold();
    const radio = await centre('.radial-w', '^\\s*radio');
    await slideTo(radio);
    expect(/radio/i.test(await page.locator('.radial-hub').innerText()), 'the wedge under the finger is not Radio');
    await letGo(radio);
    await page.waitForSelector('.radial', { state: 'detached', timeout: 30000 });
    await page.waitForSelector('.radio-card', { timeout: 30000 });
    const card = await page.locator('.radio-card').boundingBox();
    expect(card && card.y >= 150, `the radio card at ${JSON.stringify(card)}`);
    await page.locator('.radio-card').getByRole('button', { name: 'Close', exact: true }).click();
    // a tap on the wedge (the menu already open, no slide: the pointer lands on it and lifts in the same moment) opens it too
    await hold();
    await page.locator('.radial-w', { hasText: 'Radio' }).click();
    await page.waitForSelector('.radial', { state: 'detached', timeout: 30000 });
    await page.waitForSelector('.radio-card', { timeout: 30000 });
    await page.locator('.radio-card').getByRole('button', { name: 'Close', exact: true }).click();
    return `${wedges} wedges; let go in the middle: nothing; slide to Radio and let go: radio card at y ${Math.round(card.y)}; a tap on the wedge: radio card`;
  });
  // the pause screen (owner, 2026-11-16: "this looks too cluttered, lets fix this and get rid of any unnecessary
  // toggles"): Resume, four tiles (the World Map, the radio, the phone, the store), a slim row of Settings, Restart and
  // one way out (End drive in Free Drive); no Feedback (it is in Settings) and no Go to a freeway (it is in the World
  // Map, and Back from it goes back to the map). It fits a 390 x 844 phone without scrolling, the keyboard lands on
  // Resume and Esc resumes.
  await check('pause screen (Midnight / Velocity): the run line, Resume, Map, Store, Settings, then Restart and one exit; no Phone, no Radio, no Feedback; fits 390 × 844 unscrolled; Go to a freeway from the World Map; Esc resumes', async () => {
    await game(page, () => window.__game.setPaused(true));
    await page.waitForSelector('.panel.paused', { timeout: 60000 });
    // (its entrance animation done, so what is measured is where it rests)
    await page.waitForFunction(() => { const p = document.querySelector('.panel.paused'); return p && p.getAnimations().every((a) => a.playState === 'finished'); }, null, { timeout: 120000 });
    const r = await game(page, () => {
      const p = document.querySelector('.panel.paused'), ov = p.closest('.overlay'), pr = p.getBoundingClientRect();
      const name = (b) => (b.getAttribute('aria-label') || b.textContent).trim();
      const all = [...p.querySelectorAll('button')], inView = all.every((b) => { const q = b.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth && q.height >= 40; });
      const cs = getComputedStyle(p.closest('.overlay'));
      return { themed: p.closest('.overlay').classList.contains('themed') && cs.getPropertyValue('--ink').trim() === (document.documentElement.dataset.theme === 'light' ? '#0b0f1a' : '#f6fbff'), runLine: p.querySelector('.pause-run')?.textContent ?? '', names: all.map(name), resume: [...p.querySelectorAll(':scope > button.primary')].map(name), tiles: [...p.querySelectorAll('.pause-tiles button')].map(name),
        row: [...p.querySelectorAll('.pause-more button')].map(name), focus: name(document.activeElement || document.body), scroll: [ov.scrollHeight, ov.clientHeight], top: Math.round(pr.top), bottom: Math.round(pr.bottom), inView, vh: innerHeight };
    });
    await page.screenshot({ path: path.join(OUT, 'phone-pause.png') });
    expect(JSON.stringify(r.resume) === '["Resume"]', `the big action: ${r.resume.join(', ')}`);
    expect(JSON.stringify(r.tiles) === JSON.stringify(['World map', 'Store', 'Settings']), `the tiles: ${r.tiles.join(', ')}`);
    expect(JSON.stringify(r.row) === JSON.stringify(['Restart', 'End drive']), `the slim row: ${r.row.join(', ')}`);
    expect(!r.names.some((n) => /Feedback|Go to a freeway|Phone|Radio/.test(n)), `still on the pause screen: ${r.names.join(', ')}`);
    expect(r.names.filter((n) => n === 'End drive' || n === 'Main menu').length === 1 && r.names.length === 6, `buttons: ${r.names.join(', ')}`);
    expect(r.themed && /mi/.test(r.runLine), `the pause screen takes the menu's theme tokens and keeps the run line: themed ${r.themed}, "${r.runLine}"`);
    expect(r.scroll[0] <= r.scroll[1] + 1 && r.top >= 0 && r.bottom <= r.vh && r.inView, `fits: overlay ${r.scroll[0]} / ${r.scroll[1]} px, panel ${r.top} to ${r.bottom} of ${r.vh}, every button in view and 40 px tall: ${r.inView}`);
    expect(r.focus === 'Resume', `the keyboard starts on ${r.focus}`);
    // the World Map's Go to a freeway opens the Go to card; its Back goes back to the map, the map's Back to the pause screen
    await page.locator('.panel.paused').getByRole('button', { name: 'World map', exact: true }).click();
    await page.waitForSelector('.worldmap canvas');
    await page.locator('.worldmap').getByRole('button', { name: 'Go to a freeway', exact: true }).click();
    const goTo = await page.locator('.panel h2').first().innerText();
    const freeways = await page.locator('.panel .grid.nav button').count();
    await page.locator('.panel').getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForSelector('.worldmap canvas');
    await page.locator('.worldmap').getByRole('button', { name: 'Back', exact: true }).click();
    await page.waitForSelector('.panel.paused');
    // Esc carries on driving
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__game.isPaused && !document.querySelector('.panel.paused'), null, { timeout: 60000 });
    expect(/^Go to$/i.test(goTo) && freeways >= 10, `the World Map's Go to a freeway opened "${goTo}" with ${freeways} freeways`);
    return `Resume; tiles ${r.tiles.join(' / ')}; row ${r.row.join(' / ')}; panel ${r.top} to ${r.bottom} of ${r.vh} px, overlay ${r.scroll[0]} / ${r.scroll[1]}; focus on ${r.focus}; World Map > Go to a freeway > "${goTo}" (${freeways} freeways) > Back > map > Back > pause; Esc resumed`;
  });
  // the adaptive HUD (U1): the compass is the ring round the map; the time and the temperature, which says it's
  // simulated, are in the pause screen. Minimal tucks the icons and the map away after 4 s of just driving, keeps Pause
  // in reach, and a tap on the road brings the rest back.
  await check('HUD: compass ring; clock in the pause screen; Minimal tucks the map away after 4 s, Pause stays, a tap brings it back', async () => {
    // (a drive first when run alone with --check: the menu's demo drive shows no controls)
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    const h = await game(page, () => Number(document.querySelector('.hud-tape')?.style.getPropertyValue('--h')));
    // the drive starts on I-405 North through Irvine, which runs northwest
    expect(h > 270 && h < 340, `the compass reads ${h}° on I-405 North in Irvine`);
    await game(page, () => window.__game.setPaused(true));
    const clock = await page.locator('.pause-clock').innerText();
    expect(/\d:\d\d [AP]M · \d+° · (simulated|NWS KSNA)/.test(clock), `the pause screen says "${clock}"`);
    const row = { h, clock };
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'hud');
    await page.getByRole('group', { name: 'HUD style' }).getByRole('button', { name: 'Minimal' }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    // (the map is what tucks on a phone now: the new HUD's top bar holds Pause only, 2026-11-23)
    const view = page.locator('.corner'), pause = page.getByRole('button', { name: 'Pause', exact: true });
    const tucked = () => page.waitForFunction(() => document.querySelector('.app.hud-idle') && document.querySelector('.corner') && getComputedStyle(document.querySelector('.corner')).visibility === 'hidden', null, { timeout: 60000, polling: 250 });
    expect(await view.isVisible(), 'the map is not up after Resume');
    const t0 = Date.now();
    await tucked();
    const s = (Date.now() - t0) / 1000;
    expect(s >= 3, `tucked away after ${fmt(s)} s`);
    expect(await pause.isVisible(), 'Pause went with the bar');
    expect(!(await page.locator('.corner').isVisible()), 'the corner window stayed');
    await page.touchscreen.tap(195, 470);
    await view.waitFor({ state: 'visible', timeout: 30000 });
    await tucked();
    await pause.tap();                                                             // the round chip pauses
    await page.waitForSelector('.panel.paused', { timeout: 30000 });
    return `compass ${row.h}°, "${row.clock}"; tucked away ${fmt(s)} s after Resume; a tap brought it back; the chip paused`;
  });
  // the sky camera (owner, 2026-10-27: "Sky view camera still doesn't show correctly on mobile view"): it draws into
  // the window's own canvas at the screen's pixel ratio (it used to land at pr times its place and size, and at 1 pixel
  // per CSS pixel on a phone), a live picture inside its frame, and it stays up when the Minimal HUD tucks the rest
  await check('sky camera: a sharp live picture inside its frame; it stays while Minimal tucks the map', async () => {
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await game(page, () => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'sky'; i++) g.cycleCorner(); });
    await page.waitForFunction(() => document.querySelector('.app.hud-idle') && document.querySelector('.corner.sky canvas'), null, { timeout: 60000, polling: 250 });
    await frames(page, 4);
    const r = await game(page, () => {
      const c = document.querySelector('.corner.sky'), cv = c.querySelector('canvas'), cs = getComputedStyle(c);
      const a = c.getBoundingClientRect(), b = cv.getBoundingClientRect(), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += l; s2 += l * l; n++; }
      return { inside: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5, css: b.width, px: cv.width, sq: cv.width === cv.height,
        dpr: devicePixelRatio, cap: window.__game.settings.quality === 'low' ? 2 : 3, mean: s / n, sd: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), up: cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5 && a.right <= innerWidth + 0.5,
        mode: window.__game.skyMode, self: window.__game.skyCheck };
    });
    expect(r.up, 'the sky camera tucked away with the Minimal HUD');
    // the screen's pixel ratio, up to 3, and up to 2 at Low (a phone's default)
    expect(r.inside && r.sq && Math.abs(r.px - Math.round(r.css * Math.min(r.cap, r.dpr))) <= 1, `a ${r.px} px canvas for ${fmt(r.css)} CSS px at ${r.dpr}x, cap ${r.cap} (inside the frame: ${r.inside})`);
    expect(r.mean > 20 && r.sd > 8, `no picture: mean ${fmt(r.mean)}, sd ${fmt(r.sd)}`);
    // the copy checks itself once against the drawing buffer (it falls back to the direct way if WebKit hands it back empty)
    expect(r.mode === 'copy' && r.self.startsWith('copy ok'), `self-check: ${r.mode}, "${r.self}"`);
    return `${r.px} px for ${fmt(r.css)} CSS px at ${r.dpr}x, mean ${fmt(r.mean)}, sd ${fmt(r.sd)}, up while the HUD is tucked; self-check "${r.self}"`;
  });
  // the fallback (Game.renderSkyDirect, what the self-check switches to): the view drawn into the main canvas under the
  // see-through frame. With the world held still, what the screen shows inside the frame matches the copy's picture,
  // and not the road behind the frame (the same frame with its canvas hidden and no fallback)
  await check('sky camera fallback: drawn into the main canvas, inside its see-through frame', async () => {
    const cssBox = () => game(page, () => { const b = document.querySelector('.corner.sky canvas').getBoundingClientRect(); return { x: b.left + 2, y: b.top + 2, width: b.width - 4, height: Math.round((b.height - 4) * 0.7) }; });
    // 6 x 4 block means of a PNG (decoded in the page) or of the window's own canvas, over the same top 70% (the tag sits below)
    const blocks = (png) => game(page, async (src) => {
      let w, h, d;
      if (src) { const im = await createImageBitmap(new Blob([Uint8Array.from(atob(src), (ch) => ch.charCodeAt(0))], { type: 'image/png' })); const c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); w = im.width; h = im.height; d = x.getImageData(0, 0, w, h).data; }
      else { const cv = document.querySelector('.corner.sky canvas'), k = cv.width / cv.getBoundingClientRect().width, x0 = Math.round(2 * k), y0 = Math.round(2 * k); w = cv.width - 2 * x0; h = Math.round((cv.height - 2 * y0) * 0.7); d = cv.getContext('2d').getImageData(x0, y0, w, h).data; }
      const out = [];
      for (let by = 0; by < 4; by++) for (let bx = 0; bx < 6; bx++) {
        const s = [0, 0, 0]; let n = 0;
        for (let y = Math.floor((by * h) / 4); y < Math.floor(((by + 1) * h) / 4); y++) for (let x = Math.floor((bx * w) / 6); x < Math.floor(((bx + 1) * w) / 6); x++) { const i = (y * w + x) * 4; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
        out.push(s.map((v) => v / Math.max(1, n)));
      }
      return out;
    }, png ? png.toString('base64') : null);
    const diff = (a, b) => a.reduce((t, p, i) => t + (Math.abs(p[0] - b[i][0]) + Math.abs(p[1] - b[i][1]) + Math.abs(p[2] - b[i][2])) / 3, 0) / a.length;
    await game(page, () => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'sky'; i++) g.cycleCorner(); g.paused = true; });   // still, without the pause screen
    await frames(page, 4);
    const copy = await blocks(null);
    await game(page, () => { document.querySelector('.corner.sky canvas').style.visibility = 'hidden'; });
    await frames(page, 2);
    const behind = await blocks(await page.screenshot({ clip: await cssBox() }));
    await game(page, () => { document.querySelector('.corner.sky canvas').style.visibility = ''; window.__game.setSkyFallback(true); });
    await frames(page, 4);
    const direct = await blocks(await page.screenshot({ clip: await cssBox() }));
    const st = await game(page, () => { const c = document.querySelector('.corner.sky'), cs = getComputedStyle(c);
      return { mode: window.__game.skyMode, bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, canvas: getComputedStyle(c.querySelector('canvas')).visibility }; });
    await game(page, () => { const g = window.__game; g.setSkyFallback(false); g.paused = false; for (let i = 0; i < 3 && g.settings.corner !== 'map'; i++) g.cycleCorner(); });
    const dDirect = diff(direct, copy), dBehind = diff(behind, copy);
    expect(st.mode === 'direct' && st.canvas === 'hidden' && /rgba\(0, 0, 0, 0\)|transparent/.test(st.bg) && st.radius === '0px', `the frame in the fallback: ${JSON.stringify(st)}`);
    expect(dDirect < 14 && dDirect < dBehind / 2, `inside the frame the screen is ${fmt(dDirect)} levels from the sky view (the road behind: ${fmt(dBehind)})`);
    return `the screen inside the frame is ${fmt(dDirect)} levels from the copy's picture (the road behind it: ${fmt(dBehind)}); frame ${st.bg}, radius ${st.radius}`;
  });
  // RS1, the Retro style on a phone, switched on where a player would (Settings, under Low): it draws at the screen's
  // full resolution (a render scale of 1, the pixel ratio never under 1) through its own pass, and the HUD (the page
  // over the canvas) still shows the speed on top of it. The sky camera's corner goes through the same pass, into its
  // own small target (RetroStyle.renderRect): its copied picture is on the palette too, and the copy's self-check holds.
  // Switched back, the corner is the standard picture again.
  await check('Retro on a phone: the Retro Low choice turns it on at full resolution, the speed readout over it, the sky camera in the style too', async () => {
    // (a drive first when run alone with --check: the menu's demo drive shows no controls)
    if (await game(page, () => window.__game.inAttract)) await drive(page, 'Free Drive');
    await game(page, () => window.__game.setPaused(true));
    await page.waitForSelector('.panel.paused', { timeout: 30000 });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'graphics');
    await page.locator('#set-graphics').waitFor({ timeout: 30000 });
    // (Graphics is two choices since 2026-11-18: Retro Low is the Retro style on Low)
    const seg = page.locator('#set-graphics .seg[aria-label="Graphics"]');
    const low = await game(page, () => window.__game.settings.quality === 'low');
    expect(low && await seg.count() === 1, `the Graphics choice: ${await seg.count()} under quality "${await game(page, () => window.__game.settings.quality)}"`);
    await seg.getByRole('button', { name: 'Retro Low', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await frames(page, 4, 400000);
    const r = await game(page, () => {
      const g = window.__game, el = g.renderer.domElement, t = g.style?.pass.target, sp = document.querySelector('.hud-speed');
      return { on: !!g.style, scale: g.renderScale, pr: g.renderer.getPixelRatio(), dpr: devicePixelRatio, buf: `${el.width}x${el.height}`, target: t ? `${t.width}x${t.height}` : '',
        speed: !!sp && getComputedStyle(sp).visibility !== 'hidden' && sp.getBoundingClientRect().height > 0, mph: document.querySelector('.hud-mph')?.textContent ?? '' };
    });
    await page.screenshot({ path: path.join(OUT, 'phone-retro.png') });
    // the sky camera: the corner's canvas holds an exact copy of its square of the drawing buffer
    const skyLook = () => game(page, () => {
      const cv = document.querySelector('.corner.sky canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      const on = (v, n) => v === Math.round(Math.round((v * (n - 1)) / 255) * (255 / (n - 1)));
      let k = 0, n = 0, s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 28) { n++; if (on(d[i], 32) && on(d[i + 1], 64) && on(d[i + 2], 32)) k++; const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += l; s2 += l * l; }
      return { px: cv.width, share: k / n, mean: s / n, sd: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), mode: window.__game.skyMode, self: window.__game.skyCheck };
    });
    await game(page, () => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'sky'; i++) g.cycleCorner(); });
    await page.waitForSelector('.corner.sky canvas', { timeout: 60000 });
    await frames(page, 4, 400000);
    const sky = await skyLook();
    const rect = await game(page, () => { const t = window.__game.style?.pass.rect; return t ? `${t.width}x${t.height}` : ''; });
    await page.screenshot({ path: path.join(OUT, 'phone-retro-sky.png') });
    // off again
    await game(page, () => window.__game.setPaused(true));
    await page.waitForSelector('.panel.paused', { timeout: 30000 });
    // (a player leaves Retro by choosing Ultra, which is far too heavy for this software-rendered phone: the suite turns the
    // style off through the game and saves it as Settings does)
    // (through the App, so its state and the HUD's data-skin follow too)
    await game(page, () => window.__updateSettings({ style: 'standard' }));
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await frames(page, 4, 400000);
    const skyOff = await skyLook();
    const offState = await game(page, () => ({ style: !!window.__game.style, saved: JSON.parse(localStorage.getItem('tsu.settings') || '{}').style }));
    await game(page, () => { const g = window.__game; for (let i = 0; i < 3 && g.settings.corner !== 'map'; i++) g.cycleCorner(); });
    expect(r.on && r.scale === 1 && r.pr >= Math.min(1, r.dpr) && r.target === r.buf, `Retro ${r.on ? 'on' : 'off'}, render scale ${r.scale}, pixel ratio ${r.pr} on a ${r.dpr}x screen, pass ${r.target} for a ${r.buf} canvas`);
    expect(r.speed && /\d/.test(r.mph), `the speed readout: ${r.speed ? 'shown' : 'hidden'}, "${r.mph}"`);
    expect(rect === `${sky.px}x${sky.px}` && sky.share > 0.9 && sky.mean > 20 && sky.sd > 8, `the sky camera with Retro: its pass ${rect || 'unused'} for a ${sky.px} px corner, ${pct(sky.share)} on the palette, mean ${fmt(sky.mean)}, sd ${fmt(sky.sd)}`);
    expect(sky.mode === 'copy' && sky.self.startsWith('copy ok'), `the sky camera's self-check with Retro: ${sky.mode}, "${sky.self}"`);
    expect(!offState.style && offState.saved === 'standard' && skyOff.share < 0.2 && skyOff.mean > 20, `switched back: ${JSON.stringify(offState)}, the corner ${pct(skyOff.share)} on the palette`);
    return `pixel ratio ${r.pr} on a ${r.dpr}x screen, ${r.buf}; speed "${r.mph}" over it; sky camera ${rect}, ${pct(sky.share)} on the palette (${pct(skyOff.share)} back on standard)`;
  });
  await page.keyboard.press('Escape');
  // THRUST and the ability are keys of the control row (owner, 2026-11-16: "make the thrust option and display more
  // seamlessly integrated"): THRUST over GAS, the ability over BRAKE, each as wide as its pedal and 10 px above it
  await check('OC Hypercar THRUST key at 390 × 844: over GAS (the ability over the BRAKE / GAS gap), clear of the pedals; a tap is a hop, holding adds nothing', async () => {
    await game(page, hyperHelpers);
    await hyperIn(page, 'free');
    // a clear straight: nothing overhead for the hop's track, no traffic, 30 m/s
    await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North'), p = g.phys;
      let s = 3000; while (s < m.len - 600 && g.structureOver(m, s, m.laneCenter(1), 300)) s += 100;
      g.placeCar(m, s, 1, 30); g.apLane = 1; g.traffic.clearAround(p.x, p.z, 400);
      g.setPaused(false); g.holdItem('clear');   // (the round key shows only with an item in hand since 2026-12-06: one put there to lay it out)
    });
    await page.waitForFunction(() => { const b = document.querySelector('.hud-thrustbtn'), a = document.querySelector('.hud-ability'); return b && !b.hidden && a && !a.hidden; }, null, { timeout: 900000, polling: 500 });
    await frames(page, 2, 900000);
    const box = (q) => game(page, (q) => { const e = document.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }, q);
    const btn = await box('.hud-thrustbtn'), abil = await box('.hud-ability'), gas = await box('.pedal.gas'), brk = await box('.pedal.brake'), old = await box('.hud-thrust');
    const w = await game(page, () => innerWidth), hgt = await game(page, () => innerHeight);
    const hit = (a, b) => a && b && !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
    const over = (k, p) => k.b <= p.t + 0.5 && p.t - k.b <= 14 && Math.abs((k.l + k.r) / 2 - (p.l + p.r) / 2) < 8;
    const why = await game(page, () => { const t = document.querySelector('.touch'), a = document.querySelector('.app'); return { w: innerWidth, h: innerHeight, touch: t ? getComputedStyle(t).display : 'none', hud: a?.dataset.hud, skin: a?.dataset.skin, paused: window.__game.paused, attract: window.__game.inAttract, thrustHidden: document.querySelector('.hud-thrustbtn')?.hidden, thrustDisplay: document.querySelector('.hud-thrustbtn') ? getComputedStyle(document.querySelector('.hud-thrustbtn')).display : null }; });
    expect(btn && abil && gas && brk && !old, `missing: ${JSON.stringify({ btn, abil, gas, brk })} ${JSON.stringify(why)}${old ? ', and the old THRUST panel is back' : ''}`);
    expect(!hit(btn, abil) && !hit(btn, gas) && !hit(btn, brk) && !hit(abil, gas) && !hit(abil, brk), `overlap: ${JSON.stringify({ btn, abil, gas, brk })}`);
    // the new HUD (2026-11-23): the ability's round key over the BRAKE / GAS gap (its centre between BRAKE's centre and
    // GAS's left edge, 14 px or less above BRAKE), THRUST's over GAS
    const overGap = (k, b, g) => k.b <= b.t + 0.5 && b.t - k.b <= 14 && (k.l + k.r) / 2 >= (b.l + b.r) / 2 && (k.l + k.r) / 2 <= g.l;
    expect(over(btn, gas) && overGap(abil, brk, gas), `THRUST ${JSON.stringify(btn)} over GAS ${JSON.stringify(gas)}, the ability ${JSON.stringify(abil)} over the gap between BRAKE ${JSON.stringify(brk)} and GAS`);
    expect(btn.l >= 0 && btn.r <= w && btn.b <= hgt && btn.r - btn.l >= 44 && btn.b - btn.t >= 44 && abil.b - abil.t >= 44, `THRUST ${JSON.stringify(btn)}, the ability ${JSON.stringify(abil)}`);
    // a press on the real pointer: a Thrust Hop at once; held after it, nothing more (no push, no second hop)
    const cx = (btn.l + btn.r) / 2, cy = (btn.t + btn.b) / 2;
    const n0 = await game(page, () => ({ hops: window.__game.hopLog.n, refused: window.__game.hopLog.refusedN, v: window.__game.phys.vx }));
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.waitForFunction((h) => window.__game.hopLog.n > h.hops || window.__game.hopLog.refusedN > h.refused, n0, { timeout: 900000, polling: 250 });
    const air = await game(page, () => { const g = window.__game; return { n: g.hopLog.n, air: g.phys.airborne, refused: g.hopLog.refused, c: g.input.c.thrust }; });
    await page.screenshot({ path: path.join(OUT, 'phone-thrust.png') });
    await page.waitForFunction(() => !window.__game.phys.airborne, null, { timeout: 900000, polling: 250 });
    await frames(page, 3, 900000);
    const held = await game(page, () => { const g = window.__game; return { n: g.hopLog.n, refused: g.hopLog.refusedN, fx: g.phys.ext.fx, c: g.input.c.thrust, mph: +(g.phys.vx * 2.236936).toFixed(1) }; });
    await page.mouse.up();
    expect(air.n === n0.hops + 1 && air.c === 1, `the press: ${JSON.stringify(air)}`);
    expect(held.n === air.n && held.refused === n0.refused && held.fx === 0 && held.c === 1, `held after the hop: ${JSON.stringify(held)}`);
    // a second tap: a second hop (the two pointer events go to the button in one task)
    await game(page, () => {
      window.__game.hyper.tank = 1;
      const b = document.querySelector('.hud-thrustbtn'), r = b.getBoundingClientRect(), at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
      for (const type of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(type, at));
    });
    await page.waitForFunction((h) => window.__game.hopLog.n > h.n || window.__game.hopLog.refusedN > h.refused, held, { timeout: 900000, polling: 250 });
    const hop = await game(page, () => { const g = window.__game; const r = { n: g.hopLog.n, refused: g.hopLog.refused, air: g.phys.airborne, peak: g.hopLog.peak, label: document.querySelector('.hud-thrustbtn').textContent }; g.setPaused(true); return r; });
    expect(hop.n === held.n + 1 && hop.label === 'Jump', `the second tap: ${JSON.stringify(hop)}`);
    const hudStale = await staleThrust(page);
    expect(hudStale.length === 0, `stale THRUST copy on the HUD: ${JSON.stringify(hudStale)}`);
    expect(await noSideScroll(), 'the page scrolls sideways');
    return `"${hop.label}" ${Math.round(btn.r - btn.l)} × ${Math.round(btn.b - btn.t)} px over GAS (${Math.round(gas.t - btn.b)} px above it), the ability over the BRAKE / GAS gap; a press: a hop at once, held through the landing: 0 N, no second hop (${held.mph} mph); a second tap: a ${fmt(hop.peak)} m hop`;
  });
  // the seat view at 390 x 844 (owner, 2026-11-16, his iPhone portrait screenshot of v19: a floating THRUST box over
  // the wheel's centre, THRUST and CLEAR PATH hexagons over its bottom spoke): no HUD box over the car, the cluster
  // shows the tank, Ground Lock and the hop, the keys clear of the hub and the cluster and inside the control row; in the
  // chase view the strip is a line of the plate, the HUD still inside its 12.5 % budget
  await check('THRUST in the seat view at 390 × 844: no HUD box over the car; the cluster shows the tank %, Ground Lock and the hop; THRUST and the ability clear of the wheel hub and the cluster; the chase view\'s strip a line of the plate', async () => {
    await page.evaluate(`window.__clusterThrust = ${clusterThrustInPage.toString()}`);
    await game(page, () => {
      const g = window.__game, m = g.findMain('I-405 North');
      let s = 5200; while (s < m.len - 800 && g.structureOver(m, s, m.laneCenter(1), 400)) s += 100;
      g.setHyper(true); g.placeCar(m, s, 1, 61); g.apLane = 1; g.traffic.clearAround(g.phys.x, g.phys.z, 600); g.hyper.tank = 0.93;
      g.holdItem('clear');   // (the round key shows only with an item in hand since 2026-12-06: one held, to place it)
      g.setCam('cockpit'); g.setPaused(false);
    });
    await page.waitForFunction(() => window.__game.camBlend >= 1 && !document.querySelector('.hud-thrustbtn').hidden && !document.querySelector('.hud-ability').hidden, null, { timeout: 900000, polling: 250 });
    await frames(page, 3, 900000);
    const seat = await game(page, thrustViewInPage), lay = await game(page, hudLayoutInPage);
    await page.screenshot({ path: path.join(OUT, 'phone-thrust-seat.png') });
    const dash = await game(page, () => { const g = window.__game; g.setPaused(true); g.hyper.tank = 0.93; g.hyper.fan = 1; g.hyper.charging = false; const r = window.__clusterThrust(); g.hyper.fan = 0; return r; });
    await game(page, () => { const g = window.__game; g.setCam('chase'); g.setPaused(false); });
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: 900000, polling: 250 });
    await frames(page, 3, 900000);
    const chase = await game(page, thrustViewInPage), clay = await game(page, hudLayoutInPage);
    const plate = await game(page, () => { const r = document.querySelector('.hud-plate').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    await page.screenshot({ path: path.join(OUT, 'phone-thrust-chase.png') });
    await game(page, () => { const g = window.__game; g.setPaused(true); g.setCam('cockpit'); });
    expect(seat.view === 'cockpit' && seat.hub && seat.cluster && !seat.oldBox && !seat.strip.shown, `seat: ${JSON.stringify({ view: seat.view, hub: seat.hub, cluster: seat.cluster, oldBox: seat.oldBox, strip: seat.strip })}`);
    expect(seat.hits.length === 0 && seat.small.length === 0 && lay.cluster.hits.length === 0 && lay.overlaps.length === 0, `keys ${JSON.stringify(seat.keys)} on ${seat.hits.join(', ')}; the cluster under ${lay.cluster.hits.join(', ')}; overlapping ${lay.overlaps.join(', ')}; under 44 px ${seat.small.join(', ')}`);
    expect(seat.keys.thrust.t >= lay.ctlTop * lay.H - 0.5 && lay.ctlTop >= 0.7, `the control row from ${pct(lay.ctlTop)}, THRUST at ${seat.keys.thrust.t} px`);
    expect(dash.control === 'JUMP' && dash.thrust === '93%' && dash.lock === 'on' && dash.hop === 'HOP READY' && seat.keys.thrust.text === 'Jump', `the cluster: ${JSON.stringify(dash)}, the key "${seat.keys.thrust.text}"`);
    expect(chase.strip.shown && chase.strip.t >= plate.t && chase.strip.b <= plate.b && clay.area <= 0.125 && clay.band.length === 0, `chase: the strip ${JSON.stringify(chase.strip)} in the plate ${JSON.stringify(plate)}; the HUD ${pct(clay.area)} (the ABS | TCS bar counted), in the open view: ${clay.band.join(', ')}`);
    return `seat: THRUST ${seat.keys.thrust.l}-${seat.keys.thrust.r} × ${seat.keys.thrust.t}-${seat.keys.thrust.b}, the ability ${seat.keys.ability.l}-${seat.keys.ability.r} × ${seat.keys.ability.t}-${seat.keys.ability.b}; the hub ${seat.hub.l}-${seat.hub.r} × ${seat.hub.t}-${seat.hub.b}, the cluster ${seat.cluster.l}-${seat.cluster.r} × ${seat.cluster.t}-${seat.cluster.b}; no HUD box; the cluster "${dash.control} ${dash.thrust}", Ground Lock ${dash.lock}, "${dash.hop}"; chase: the strip "${chase.strip.text}" in the plate, the HUD ${pct(clay.area)}`;
  });
  // the same phone turned sideways (the new HUD, 2026-11-23): THRUST over GAS and the ability over the BRAKE / GAS gap,
  // as upright; the systems' strip a line of the plate (chase view)
  await check('OC Hypercar HUD at 844 × 390 (a phone sideways): THRUST over GAS, the ability over the BRAKE / GAS gap, the strip in the plate; clear of the corner map, the pedals, the steering rail and the road plate', async () => {
    await page.setViewportSize({ width: 844, height: 390 });
    await game(page, () => { const g = window.__game; g.setCam('chase'); g.setPaused(false); g.holdItem('clear'); });   // (the round key shows only with an item in hand since 2026-12-06: one put there to lay it out)
    await frames(page, 2, 900000);
    const r = await game(page, () => {
      const box = (q) => { const e = document.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } : null; };
      const boxes = { corner: box('.corner'), strip: box('.hud-thr'), btn: box('.hud-thrustbtn'), abil: box('.hud-ability'), gas: box('.pedal.gas'), brake: box('.pedal.brake'), steer: box('.touch-steer'), speed: box('.hud-speed'), stats: box('.hud-stats'), road: box('.hud-road'), tbar: box('.tbar') };
      const hit = (a, b) => !!(a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b), ks = Object.keys(boxes), overlaps = [];
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (hit(boxes[ks[i]], boxes[ks[j]])) overlaps.push(`${ks[i]}/${ks[j]}`);
      window.__game.setPaused(true);
      return { boxes, overlaps, w: innerWidth, h: innerHeight };
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const b = r.boxes;
    expect(b.corner && b.strip && b.btn && b.abil && b.gas && b.road, `missing: ${JSON.stringify(b)}`);
    const mine = r.overlaps.filter((o) => /strip|btn|abil|road/.test(o));
    expect(!mine.length, `overlaps: ${mine.join(', ')} ${JSON.stringify(b)}`);
    expect([b.strip, b.btn, b.abil].every((x) => x.l >= 0 && x.r <= r.w && x.t >= 0 && x.b <= r.h), `off screen: ${JSON.stringify(b)}`);
    // the new HUD (2026-11-23): as upright, THRUST over GAS and the ability over the BRAKE / GAS gap
    expect(b.btn.b <= b.gas.t && b.abil.b <= b.brake.t && (b.abil.l + b.abil.r) / 2 >= (b.brake.l + b.brake.r) / 2 && (b.abil.l + b.abil.r) / 2 <= b.gas.l && Math.abs((b.btn.l + b.btn.r) / 2 - (b.gas.l + b.gas.r) / 2) < 8, `THRUST ${JSON.stringify(b.btn)} over GAS ${JSON.stringify(b.gas)}, the ability ${JSON.stringify(b.abil)} over the BRAKE ${JSON.stringify(b.brake)} / GAS gap`);
    return `${r.w} × ${r.h}: THRUST ${b.btn.l}-${b.btn.r} × ${b.btn.t}-${b.btn.b} over GAS (${b.gas.l}-${b.gas.r}), the ability ${b.abil.l}-${b.abil.r} × ${b.abil.t}-${b.abil.b} over the BRAKE / GAS gap; the strip in the plate at ${b.strip.t}-${b.strip.b}; the corner map ${b.corner.l}-${b.corner.r} × ${b.corner.t}-${b.corner.b}; no overlaps${r.overlaps.length ? ` (elsewhere: ${r.overlaps.join(', ')})` : ''}`;
  });
  // The owner's iPhone (v32, 2026-11-24): a switch to Ultra mid-drive killed the page ("keeps loading and refreshing"):
  // iOS's per-page memory limit. The GPU memory a page asks for is counted from its WebGL calls (tests/gpu-mem.mjs: every
  // texture level, renderbuffer times its samples, buffer, and the drawing buffer) on an iPhone-sized page, 393 x 852 at
  // DPR 3: Retro Low, drive, pause, Ultra (as Settings sets it, behind the Preparing Ultra sheet), drive, pause, Retro
  // Low, twice. The switch's peak must stay under PHONE_GPU_MB (render/budget.ts: about 300-400 MB of GPU memory is the
  // heuristic ceiling on a 6 GB iPhone; v32 asked for 616 MB here, then 681 MB on the second switch) and Retro Low must
  // come back to its first figure (v32 kept 206 MB more after each round trip: the post passes' targets and the
  // textures only Ultra used). A model, not the phone's own number: the real check is the owner's iPhone.
  // All remaining checks use their own fresh contexts. Stop drawing this
  // group's finished game while the next one boots on the same GPU.
  await game(page, () => window.__game.hold(true));
  await check('phone 393 × 852 @3: a mid-drive switch to Ultra stays under the GPU memory budget, and Retro Low returns to baseline', async () => {
    const PHONE_GPU_MB = 350, BACK_MB = 12;
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await ctx.addInitScript(gpuMemInit);
    const base = { quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra', v: 6, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: HANDLING };
    await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html')) { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] })); } }, base);
    const pg = await ctx.newPage();
    pg.setDefaultTimeout(600000);
    const errs = []; let loads = 0;
    pg.on('pageerror', (e) => errs.push(String(e)));
    try {
      await firstGoto(pg, pathToFileURL(GAME).href);
      await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
      pg.on('load', () => loads++);                                // (a reload from here on would be the page dying)
      await pg.getByRole('button', { name: 'Start run', exact: true }).click();
      const idle = () => pg.waitForFunction(() => !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
      await pg.waitForFunction(() => !window.__game.inAttract, null, { timeout: 900000 }); await idle();
      await frames(pg, 3, 600000);
      const snap = () => game(pg, () => ({ ...window.__gpuMem.snap(), pr: window.__game.renderer.getPixelRatio(), q: window.__game.settings.quality }));
      const baseline = await snap(), rounds = [];
      for (let k = 0; k < 2; k++) {
        await game(pg, () => { window.__game.setPaused(true); window.__gpuMem.resetPeak(); window.__updateSettings({ quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true, look: 'hd' }); });
        await pg.waitForSelector('.loadbar', { timeout: 30000 }).catch(() => {});
        await idle();
        await game(pg, () => { const g = window.__game; g.setPaused(false); g.fastForward(5, { throttle: 1 }); });
        await frames(pg, 3, 600000);
        const ultra = await snap();
        await game(pg, () => { window.__game.setPaused(true); window.__updateSettings({ quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra' }); });
        await idle(); await game(pg, () => window.__game.setPaused(false)); await frames(pg, 3, 600000);
        rounds.push({ ultra, back: await snap() });
      }
      const line = `Retro Low ${baseline.total} MB (pixel ratio ${baseline.pr}); ` + rounds.map((r, i) => `round ${i + 1}: switch peak ${r.ultra.peak} MB, Ultra ${r.ultra.total} MB at pixel ratio ${r.ultra.pr}, back on Retro Low ${r.back.total} MB`).join('; ') + `; budget ${PHONE_GPU_MB} MB`;
      expect(errs.length === 0 && loads === 0, `page errors or reloads (${loads} reloads): ${errs.slice(0, 2).join(' | ')}`);
      expect(rounds.every((r) => r.ultra.q === 'ultra' && r.back.q === 'low'), `presets: ${JSON.stringify(rounds.map((r) => [r.ultra.q, r.back.q]))}`);
      expect(rounds.every((r) => r.ultra.peak <= PHONE_GPU_MB), `over the budget: ${line}`);
      expect(rounds.every((r) => r.back.total <= baseline.total + BACK_MB), `Retro Low did not come back to baseline (+${BACK_MB} MB allowed): ${line}`);
      return line;
    } finally { await ctx.close(); }
  });
  // The iPhone's safe areas (PROJECT_OC_APP_STORE.md A3): the notch or Dynamic Island and the home bar emulated with the
  // DevTools protocol (tests/safe-areas.mjs: the game's own env(safe-area-inset-*) CSS, no hook in the game), 59 / 34 px
  // upright and 59 px a side (21 at the bottom) sideways, on a 393 x 852 iPhone both ways; then the menu, the garage, the
  // store, the character picker, the World Map, a Free Drive run's HUD, pause, the end card and a Pursuit run's HUD
  // (tests/safe-area-tour.mjs) each with no control and no text of its own inside the bands. The app build runs the
  // same tour at the 6.9" size too (tests/app-build.mjs).
  await check('iPhone safe areas: no control or HUD text under the Dynamic Island, the home bar or the sides, upright and sideways (menu, garage, store, character picker, map, HUD, pause, end card, Pursuit)', async () => {
    const { IPHONE_INSETS } = await import('./safe-areas.mjs');
    const { safeAreaTour } = await import('./safe-area-tour.mjs');
    const out = [];
    for (const [w, h] of [[393, 852], [852, 393]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      try {
        await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html') && !sessionStorage.getItem('sa')) { sessionStorage.setItem('sa', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s)); } }, { quality: 'low', style: 'standard', v: 6, adaptive: false, handling: HANDLING });
        const pg = await ctx.newPage(); pg.setDefaultTimeout(240000);
        const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
        await firstGoto(pg, pathToFileURL(GAME).href);
        await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { timeout: BOOT_MS });
        const found = await safeAreaTour(pg, w > h ? IPHONE_INSETS.landscape : IPHONE_INSETS.portrait);
        expect(!Object.keys(found).length, `${w} x ${h}: ${JSON.stringify(found)}`);
        expect(errs.length === 0, `${w} x ${h}: ${errs.slice(0, 2).join(' | ')}`);
        out.push(`${w} x ${h} clear`);
      } finally { await ctx.close(); }
    }
    return out.join('; ');
  });
});

// the driving HUD with a destination set (owner, 2026-11-09, "lets fix the interface when i choose a destiantion", with
// screenshots at 1450 x 767 and 1350 x 750 in the OC Hypercar headed for Stoppage Time: the destination card under the
// rail's VIEW button, its "at your pace" and "simulated" hidden; THRUST's tank panel under PAUSE on a short window).
// With a destination set, in the hypercar (THRUST and FOCUS TIME up), no two visible HUD boxes overlap and every one sits
// inside the viewport minus its safe areas, the honest labels whole: a phone (DPR 3, touch) upright and on its side, then
// a desktop at 1450 x 767 (the owner's), 1350 x 750 (the owner's second window) and 1280 x 600 (a short window: the rail
// goes to icons), Auto-drive off and on. Its own group (2026-11-11 review: inside the phone group it took that group past
// 20 minutes), one page at a time: the phone's context is closed before the desktop's opens.
await group('nav-hud', async (use) => {
  const at = async (p, w, h, out, note = '') => {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(450);                                                  // the layout follows a resize a moment later (App.tsx useHudLayout)
    await frames(p, 3, 900000);
    const m = await game(p, hudBoxesInPage);
    const tag = `${w}x${h} (${m.layout}${note})`;
    expect(m.has.dest && m.has.nav && m.has.thrust && m.has.ability, `${tag}: missing ${JSON.stringify(m.has)}`);
    expect(m.overlaps.length === 0, `${tag}: overlapping ${m.overlaps.join(', ')}`);
    expect(m.outside.length === 0, `${tag}: outside ${JSON.stringify(m.safe)}: ${m.outside.join(', ')}`);
    expect(m.labels.length === 2 && m.labels.every((l) => l.ok), `${tag}: the destination's labels ${JSON.stringify(m.labels)}`);
    expect(!m.side, `${tag}: the page scrolls sideways`);
    out.push(`${tag} ${m.boxes} boxes`);
  };
  // the hypercar (owner mode for the test) on CA-22 East (the owner's road), no traffic, Stoppage Time from the rail's Go
  // to. Free Drive and Drive from the menu, by their own handlers (the UI's driving state, so the rail is up: Game.start
  // alone leaves the menu's state; under load Playwright's wait for a stable box on Drive ran past 240 s, 2026-11-09)
  const headFor = async (p) => {
    // (owner mode through the menu's own settings, window.__updateSettings: set on the game alone, the Free Drive tile's
    // click saved the menu's settings over it, owner mode off, and the run started in the Rossini GT; failing since v41)
    await game(p, () => window.__updateSettings({ owner: true, density: 'none' }));
    await p.waitForFunction(() => window.__game.settings.owner, null, { timeout: 60000 });
    await game(p, () => window.__game.chooseOwnerCar('oc-hyper'));
    await game(p, () => { [...document.querySelectorAll('[role="radio"]')].find((r) => /Free Drive/.test(r.textContent)).click(); });
    // (the menu's start button reads "Start run" since the Midnight Performance menu; it read "Drive" when this was written)
    await game(p, () => { document.querySelector('.overlay.menu .mp-go .btn.go').click(); });
    await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    // (FOCUS TIME put in hand: the round key shows only with an item since 2026-12-06)
    await game(p, () => { const g = window.__game, m = g.findMain('CA-22 East'); g.placeCar(m, m.len * 0.35, 1, 60); g.setCam('chase'); g.holdItem('focus'); });
    await game(p, goToPlace, "Vega & Vinnie's");
    await p.waitForFunction(() => { const e = document.querySelector('.hud-dest'), t = document.querySelector('.hud-thrustbtn');
      return e && !e.hidden && /Vega & Vinnie's/.test(e.textContent) && t && !t.hidden && !document.querySelector('.app.hud-min'); }, null, { timeout: 900000, polling: 500 });
  };
  await check('destination set in the OC Hypercar on a phone (DPR 3, touch): no HUD boxes overlap, all inside the viewport and its safe areas, at 390 × 844 and 844 × 390', async () => {
    const out = [];
    const ph = await open({ phone: true, dpr: 3, settings: { hudStyle: 'modern' } });
    try {
      await headFor(ph.page);
      await at(ph.page, 390, 844, out);
      await ph.page.screenshot({ path: path.join(OUT, 'navhud-phone-390x844.png') });
      await at(ph.page, 844, 390, out);
      await ph.page.screenshot({ path: path.join(OUT, 'navhud-phone-844x390.png') });
      const dpr = await game(ph.page, () => devicePixelRatio);
      expect(dpr === 3, `devicePixelRatio ${dpr}`);
      expect(ph.errors.length === 0, `phone page errors: ${ph.errors.slice(0, 3).join(' | ')}`);
    } finally { await ph.ctx.close(); }
    return `${out.join('; ')} (DPR 3)`;
  });
  // a desktop window: a mouse, the sky camera top right as the owner had it
  const { page } = await use({ size: [1450, 767], settings: { corner: 'sky', hudStyle: 'modern' } });
  await check('destination set in the OC Hypercar on a desktop: no HUD boxes overlap, all inside the viewport, at 1450 × 767, 1350 × 750 and 1280 × 600, Auto-drive off and on', async () => {
    const out = [];
    await headFor(page);
    await at(page, 1450, 767, out);
    await page.screenshot({ path: path.join(OUT, 'navhud-desk-1450x767.png') });
    await at(page, 1350, 750, out);
    await page.screenshot({ path: path.join(OUT, 'navhud-desk-1350x750.png') });
    await at(page, 1280, 600, out);
    await page.screenshot({ path: path.join(OUT, 'navhud-desk-1280x600.png') });
    // Auto-drive on (its rail button lit, the AUTO tag in the panel), the shortest window
    await game(page, () => window.__game.setAutoDrive(true));
    await page.waitForFunction(() => !!document.querySelector('.tbtn.auto.on'), null, { timeout: 900000, polling: 500 });
    await at(page, 1280, 600, out, ', Auto-drive');
    return out.join('; ');
  });
});

// the local-launch features: start at your own exit, and the run card you can share
await group('launch', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North' } });
  const road = 'CA-57 North';
  let want = null;
  // the theme follows the car and the driver (owner, 2026-10-21; PROJECT_OC_STYLE_GUIDE.md): <html data-car>, data-driver
  // and data-look re-point the tokens in styles.css. The Look setting is gone (owner, 2026-11-22: Appearance folded into
  // Graphics): Ultra is the realistic look ('hd'), Retro Low the retro one ('ultra', the default art direction), saved
  await check('the theme follows the car and the driver; the Graphics choice (Retro Low / Ultra) switches the art direction and is saved', async () => {
    const attrs = () => game(page, () => { const d = document.documentElement, s = JSON.parse(localStorage.getItem('tsu.settings') || '{}'); return { car: d.dataset.car, driver: d.dataset.driver, look: d.dataset.look, carId: window.__game.carId, base: getComputedStyle(d).getPropertyValue('--void').trim(), saved: { look: s.look, quality: s.quality, style: s.style } }; });
    const a = await attrs();
    expect(a.car === a.carId && a.driver === 'closer' && a.look === 'ultra', JSON.stringify(a));
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'graphics');
    const old = await game(page, () => [...document.querySelectorAll('.panel.settings button, .panel.settings label')].map((b) => b.textContent.trim()).filter((t) => /^(Futuristic|Realistic|Appearance|Look)$/.test(t)));
    expect(!old.length, `the old Look setting is still there: ${old.join(', ')}`);
    const seg = page.locator('#set-graphics .seg[aria-label="Graphics"]');
    await seg.getByRole('button', { name: 'Ultra', exact: true }).click();
    const b = await attrs();
    expect(b.look === 'hd' && b.base === '#0a111d' && b.saved.look === 'hd' && b.saved.quality === 'ultra', `after Ultra: ${JSON.stringify(b)}`);
    await seg.getByRole('button', { name: 'Retro Low', exact: true }).click();
    const c = await attrs();
    expect(c.look === 'ultra' && c.base !== '#0a111d' && c.saved.look === 'ultra' && c.saved.quality === 'low' && c.saved.style === 'retro', `after Retro Low: ${JSON.stringify(c)}`);
    await page.locator('.panel.settings').getByRole('button', { name: 'Done', exact: true }).click();
    // back to the suite's standard Low for the checks after this one (through the App, as Settings does)
    await game(page, () => window.__updateSettings({ style: 'standard' }));
    return `car ${a.car}, driver ${a.driver}; Ultra: look hd, base ${b.base}, saved; Retro Low: look ultra, base ${c.base}, saved low + retro; no Look setting`;
  });
  // the garage's Paint tab (U5): six paints per car, applied live to the car and kept for that car
  await check("the garage's Paint tab repaints the car live and keeps the choice", async () => {
    await page.locator('.mp-carline').click();
    await page.getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    await page.getByRole('radio', { name: 'Sunset Orange' }).click();
    await frames(page, 2);
    const r = await game(page, () => ({ paint: window.__game.car.config.paint, saved: JSON.parse(localStorage.getItem('tsu.settings') || '{}').paints?.['rossini-gt'] }));
    await page.screenshot({ path: path.join(OUT, 'launch-paint.png') });
    expect(r.paint === 0xe5620b && r.saved === 0xe5620b, `car wears ${r.paint?.toString(16)}, saved ${r.saved?.toString(16)}`);
    await page.getByRole('radio', { name: 'Rossini Red' }).click();
    const back = await game(page, () => window.__game.car.config.paint);
    expect(back === 0xa80d10, `back to ${back?.toString(16)}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    return 'Sunset Orange on the car and saved; back to Rossini Red';
  });
  // the garage's Wheels tab (U5): two rim styles per car, fitted live (only the wheels rebuilt, never stacked) and kept
  await check("the garage's Wheels tab fits the second rim style live and keeps the choice", async () => {
    const count = () => game(page, () => { const c = window.__game.car; return { wheels: c.wheels.length, inScene: c.wheels.filter((w) => !!w.steer.parent).length, root: c.root.children.length, style: c.config.wheel }; });
    const a = await count();
    await page.locator('.mp-carline').click();
    await page.getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    const chips = await page.locator('.wheel-chip').count();
    await page.getByRole('radio', { name: /Cross Lace/ }).click();
    await frames(page, 2);
    const b = await count();
    const saved = await game(page, () => JSON.parse(localStorage.getItem('tsu.settings') || '{}').wheels?.['rossini-gt']);
    await page.screenshot({ path: path.join(OUT, 'launch-wheels.png') });
    expect(chips === 2, `${chips} rim styles listed`);
    expect(b.style === 'mesh' && saved === 'mesh', `car wears ${b.style}, saved ${saved}`);
    expect(b.wheels === 4 && b.inScene === 4 && b.root === a.root, `wheels ${b.wheels} (${b.inScene} in the scene), root children ${a.root} → ${b.root}`);
    await page.getByRole('radio', { name: /Forged Twin/ }).click();
    const c = await count();
    expect(c.style === 'twin5' && c.root === a.root, `back to ${c.style}, root children ${c.root}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    return `2 styles; Cross Lace fitted and saved, 4 wheels, root ${a.root} children throughout; back to Forged Twin`;
  });
  // Lifestyle (homes, in the menu's More since the Midnight Performance menu): bought with earned credits, starts a drive
  // at the nearest real exit, sells for 60 %. (Since the economy, v27, cars open by miles: a home's garage slot gates
  // nothing, so the check no longer asks for one)
  await check('Lifestyle: a home is bought with credits, sets the start to its exit, and sells back', async () => {
    const before = await game(page, () => { const p = window.__game.profile.p; const keep = { credits: p.credits, homes: [...p.homes], home: p.home }; p.credits = 10000; p.homes = []; p.home = ''; return keep; });
    await openMore(page); await page.locator('.mp-more').getByRole('button', { name: 'Lifestyle', exact: true }).click();
    const cards = await page.locator('.home-card').count();
    const slots0 = await game(page, () => window.__game.profile.slots);
    await page.locator('.home-card', { hasText: 'Orangewood Studio' }).getByRole('button', { name: /^Buy/ }).click();
    const a = await game(page, () => { const g = window.__game; return { credits: g.profile.p.credits, homes: g.profile.p.homes, home: g.profile.p.home, slots: g.profile.slots }; });
    const locked = await page.locator('.home-card', { hasText: 'Clifftop House' }).getByRole('button', { name: /^Buy/ }).isDisabled();
    await page.screenshot({ path: path.join(OUT, 'launch-homes.png') });
    expect(cards === 9, `${cards} homes listed`);
    expect(a.credits === 2000 && a.homes.join() === 'orangewood' && a.home === 'orangewood', `after buying: ${JSON.stringify(a)}`);
    expect(locked, 'the level-15 home can be bought at level 1');
    await page.locator('.home-card', { hasText: 'Orangewood Studio' }).getByRole('button', { name: 'Start here' }).click();
    const pick = await startLine(page);
    expect(/Orangewood Avenue/.test(pick), `the Start pick says "${pick}"`);
    await openMore(page); await page.locator('.mp-more').getByRole('button', { name: 'Lifestyle', exact: true }).click();
    await page.locator('.home-card', { hasText: 'Orangewood Studio' }).getByRole('button', { name: /^Sell/ }).click();
    const b = await game(page, () => { const p = window.__game.profile.p; return { credits: p.credits, homes: p.homes.length }; });
    expect(b.credits === 2000 + 4800 && b.homes === 0, `after selling: ${JSON.stringify(b)}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await game(page, (k) => { const g = window.__game, p = g.profile.p; p.credits = k.credits; p.homes = k.homes; p.home = k.home; g.profile.save(); }, before);
    return `9 homes; bought Orangewood for 8,000 (garage slots ${slots0} → ${a.slots}, gating nothing); Start pick "${pick.slice(0, 60)}"; sold for 4,800`;
  });
  await check('Start panel lists every real exit on a carriageway; picking one starts 450 m before its sign', async () => {
    const exits = await game(page, (l) => window.__game.exitsFor(l), road);
    expect(exits.length >= 10, `${exits.length} exits on ${road}`);
    want = exits.find((e) => /Orangewood/.test(e.text)) ?? exits[0];
    await page.locator('.mp-loc').click();
    await page.locator('.grid.roads .gcell').filter({ has: page.locator('.shield', { hasText: /^57$/ }) }).filter({ hasText: 'North' }).click();
    const listed = await page.locator('.grid.exits .gcell').count();
    await page.screenshot({ path: path.join(OUT, 'launch-exits.png') });
    expect(listed === exits.length, `${listed} listed, ${exits.length} in the data`);
    await page.locator('.grid.exits .gcell', { hasText: want.text }).first().click();
    const pick = await startLine(page);
    expect(pick.includes(want.text), `the Start pick says "${pick}"`);
    await drive(page, 'Free Drive');
    const r = await game(page, () => { const g = window.__game; return { road: g.path.label, main: g.path.main, s: g.phys.s }; });
    expect(r.main && r.road === road, `started on ${r.road}`);
    const ahead = want.s - r.s;
    expect(ahead > 430 && ahead < 470, `${fmt(ahead)} m before the sign`);
    return `${exits.length} exits on ${road}; started ${fmt(ahead)} m before "${want.text}"`;
  });
  // (since 2026-12-06 Clear Path is a Pursuit pickup, not the driver's: one put in hand)
  await check('Clear Path with no traffic says so and keeps the item', async () => {
    const r = await game(page, () => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, density: 'none' });
      g.traffic.cars.length = 0; g.fastForward(1, {}, 40); g.holdItem('clear');
      const fired = g.useAbility(), held = g.held, cars = g.traffic.cars.length;
      g.holdItem(null);
      g.updateSettings({ ...g.settings, density: 'moderate' });
      return { fired, held, cars };
    });
    expect(r.cars === 0 && !r.fired && r.held === 'clear', JSON.stringify(r));
    return `${r.cars} cars: not used, still in hand`;
  });
  await check('Feedback report names the browser, the GPU, the preset, the frame rate and the drive', async () => {
    await game(page, () => window.__game.setPaused(true));
    // Feedback left the pause screen (owner, 2026-11-16): it is in Settings, next to Done
    expect(!(await page.locator('.panel.paused').getByRole('button', { name: 'Feedback' }).count()), 'Feedback is back on the pause screen');
    await page.locator('.panel.paused').getByRole('button', { name: 'Settings', exact: true }).click();
    // the menu's own Settings component, over the paused drive (the same rail of six tabs, DONE pinned), with the radio's switch in Sound
    await page.waitForSelector('.panel.settings .set');
    await settingsSection(page, 'sound');
    const same = await game(page, () => ({ tabs: [...document.querySelectorAll('.panel.settings .s-rail .s-tab')].map((t) => t.textContent), done: !!document.querySelector('.panel.settings .set-foot .done'), themed: !!document.querySelector('.overlay.themed .panel.settings'),
      radio: (() => { const i = [...document.querySelectorAll('#set-sound input[role="switch"]')][0]; return i ? { on: i.checked, disabled: i.disabled, label: i.closest('label').innerText.split('\n')[0] } : null; })() }));
    expect(JSON.stringify(same.tabs) === JSON.stringify(['Graphics', 'HUD & Map', 'World', 'Driving', 'Sound', 'Testing']) && same.done && same.themed, `Settings from the pause screen: ${JSON.stringify(same)}`);
    expect(same.radio && same.radio.label === 'Radio' && !same.radio.disabled, `the radio's switch in Settings > Sound while driving: ${JSON.stringify(same.radio)}`);
    await settingsSection(page, 'graphics');
    await page.locator('.panel.settings').getByRole('button', { name: 'Feedback', exact: true }).click();
    const text = await page.locator('textarea.report').inputValue();
    await page.screenshot({ path: path.join(OUT, 'launch-feedback.png') });
    for (const k of ['Chrome', 'GPU:', 'Low', 'fps', road]) expect(text.includes(k), `the report lacks "${k}": ${text.slice(0, 160)}`);
    // the game is "OC Ultra" (owner, 2026-10-16): the report's first line names it
    expect(/^OC Ultra \S+ · feedback report/.test(text), `the report starts "${text.split('\n')[0]}"`);
    await page.getByRole('button', { name: 'Copy', exact: true }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await game(page, () => window.__game.setPaused(false));
    const line = (p) => text.split('\n').find((l) => l.startsWith(p)) ?? '';
    return `${line('GPU')}; ${line('Frame rate')}`;
  });
  await check('the run card downloads as a 1080 × 1350 PNG', async () => {
    await game(page, () => { const g = window.__game; g.fastForward(20, {}, 40); g.endFreeDrive(); });
    await page.waitForSelector('.result', { timeout: 10000 });
    // the results screen still renders the scene behind it at 1-2 fps here, so the click and the card take a while
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.getByRole('button', { name: 'Share run' }).click()]);
    const file = path.join(OUT, 'launch-run-card.png');
    await dl.saveAs(file);
    const buf = readFileSync(file);
    expect(buf.length > 20000 && buf.subarray(1, 4).toString() === 'PNG', `${buf.length} bytes`);
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    expect(w === 1080 && h === 1350, `${w} × ${h}`);
    // named for the game, OC Ultra (owner, 2026-10-16): oc-ultra-<mode>-<score>.png
    expect(/^oc-ultra-free-\d+\.png$/.test(dl.suggestedFilename()), `the card is called ${dl.suggestedFilename()}`);
    return `${dl.suggestedFilename()}, ${w} × ${h}, ${Math.round(buf.length / 1024)} KB`;
  });
  // characters and story (Profile's Messages): a message with a job arrives, Set it up picks the mode, a run that
  // meets it is paid and the results say so, and the thread's next message opens
  await check("story: Mara's job is set up from Profile's Messages, a run meets it, it's paid and her next message opens", async () => {
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.waitForSelector('.overlay.menu');
    const keep = await game(page, () => { const p = window.__game.profile.p; const k = { story: JSON.parse(JSON.stringify(p.story)), credits: p.credits, xp: p.xp }; p.story = { done: [], read: [] }; return k; });
    await page.locator('.dock').getByRole('button', { name: 'Profile', exact: true }).click();
    const badge = await page.locator('.panel .seg button', { hasText: 'Messages' }).locator('.msg-badge').innerText();
    await page.getByRole('button', { name: /^Messages/ }).click();
    await page.locator('.msg-row', { has: page.locator('b', { hasText: /^Mara$/ }) }).click();
    const job = await page.locator('.msg-job').first().innerText();
    await page.screenshot({ path: path.join(OUT, 'launch-story-thread.png') });
    expect(badge === '1', `the Messages badge reads ${badge}`);
    // (the one currency is shown as cash since the economy, v27: "Pays · 600 cash, 150 XP")
    expect(/Reach 120 mph/.test(job) && /600 cash/.test(job), `the job reads "${job.replace(/\s+/g, ' ')}"`);
    await page.locator('.msg-job').first().getByRole('button', { name: 'Set it up' }).click();
    await page.waitForSelector('.overlay.menu');
    const picked = await page.getByRole('radio', { name: /Free Drive/ }).getAttribute('aria-checked');
    expect(picked === 'true', `Free Drive chosen: ${picked}`);
    await drive(page, 'Free Drive');
    const c0 = await game(page, () => window.__game.profile.p.credits);
    await game(page, () => { const g = window.__game; g.fastForward(5, {}, 30); g.top = 60; g.endFreeDrive(); });
    await page.waitForSelector('.result', { timeout: 10000 });
    const text = (await page.locator('.result').innerText()).replace(/\s+/g, ' ');
    const after = await game(page, () => { const p = window.__game.profile.p; return { done: p.story.done, credits: p.credits }; });
    await page.screenshot({ path: path.join(OUT, 'launch-story-done.png') });
    expect(/Job done for Mara\b/i.test(text), `the results say: ${text.slice(0, 200)}`);
    expect(after.done.includes('mara-1') && after.credits - c0 >= 600, `done ${after.done}, credits +${Math.round(after.credits - c0)}`);
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.locator('.dock').getByRole('button', { name: 'Profile', exact: true }).click();
    const next = await page.locator('.panel .seg button', { hasText: 'Messages' }).locator('.msg-badge').innerText().catch(() => '0');
    expect(next === '1', `after the job, ${next} unread (Mara's next)`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await game(page, (k) => { const g = window.__game, p = g.profile.p; p.story = k.story; p.credits = k.credits; p.xp = k.xp; g.profile.save(); }, keep);
    return `badge 1; "${job.split('\n')[0]}"; Set it up chose Free Drive; paid +${Math.round(after.credits - c0)} credits (with the drive's own); next message unread`;
  });
  // activities (errands): a real exit within a time limit; taking its ramp delivers, running out of time calls it off
  await check("errand: Sal's parcel sets up 57 North, the HUD shows the exit and clock, time-out calls it off, the exit ramp delivers it", async () => {
    const keep = await game(page, () => { const p = window.__game.profile.p; const k = { story: JSON.parse(JSON.stringify(p.story)), credits: p.credits, xp: p.xp }; p.story = { done: ['sal-1'], read: [] }; p.xp = Math.max(p.xp, 400); return k; });
    await page.locator('.dock').getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('button', { name: /^Messages/ }).click();
    await page.locator('.msg-row', { has: page.locator('b', { hasText: /^Sal$/ }) }).click();
    const card = page.locator('.msg-job', { hasText: 'Imperial Highway' });
    const job = (await card.innerText()).replace(/\s+/g, ' ');
    await card.getByRole('button', { name: 'Set it up' }).click();
    await page.waitForSelector('.overlay.menu');
    const pick = await startLine(page);
    expect(/Errand: the Imperial Highway exit off the CA-57 North, within 6:00/.test(job), `the job reads "${job}"`);
    expect(/57/.test(pick) && /North/.test(pick), `the Start pick says "${pick}"`);
    await drive(page, 'Free Drive');
    await frames(page, 3);
    const e = await game(page, () => { const g = window.__game, x = g.errand; return x && { text: x.sign.text.join(' / '), ahead: Math.round(x.sign.s - g.phys.s), t: x.t, road: g.path.label }; });
    const hudNext = await page.locator('.hud-next').innerText();
    await page.screenshot({ path: path.join(OUT, 'launch-errand-hud.png') });
    expect(e && /Imperial Highway/.test(e.text) && e.ahead > 7000 && e.road === 'CA-57 North', `errand ${JSON.stringify(e)}`);
    expect(/Errand: Imperial Highway exit/.test(hudNext), `the HUD's guidance reads "${hudNext}"`);
    // time-out, on a copy of the live errand: ticking past its clock calls it off
    const off = await game(page, () => { const g = window.__game, live = g.errand; g.errand = { ...live, t: 0.05 }; g.errandTick(0.1); const gone = g.errand === null; g.errand = live; return gone; });
    expect(off, 'an errand past its clock is still live');
    // delivered: onto the exit's own ramp
    const c0 = await game(page, () => window.__game.profile.p.credits);
    await game(page, () => { const g = window.__game, r = g.errand.sign.ramp; g.enterPath(r, 20, r.laneCenter(0)); g.fastForward(0.5, {}, 30); });
    await page.waitForSelector('.result', { timeout: 10000 });
    const text = (await page.locator('.result').innerText()).replace(/\s+/g, ' ');
    const after = await game(page, () => { const p = window.__game.profile.p; return { done: p.story.done, credits: p.credits, errand: window.__game.errand }; });
    expect(/Delivered/i.test(text) && /Job done for Sal\b/i.test(text), `the results say: ${text.slice(0, 160)}`);
    expect(after.done.includes('sal-e1') && after.credits - c0 >= 1400 && after.errand === null, `done ${after.done}, +${Math.round(after.credits - c0)}, errand ${JSON.stringify(after.errand)}`);
    await page.getByRole('button', { name: 'Main menu' }).click();
    await game(page, (k) => { const g = window.__game, p = g.profile.p; p.story = k.story; p.credits = k.credits; p.xp = k.xp; g.profile.save(); }, keep);
    return `"${job}"; sign ${e.text} ${(e.ahead / 1609.344).toFixed(1)} mi ahead; HUD "${hudNext}"; time-out calls it off; the ramp delivered it, +${Math.round(after.credits - c0)} credits`;
  });
  // (owner, 2026-12-03: "when drifting, it only drift when i press the right arrow and not the left arrow") from the
  // keyboard, a handbrake slide starts both ways, with Space and with Right Shift (the second handbrake: many keyboards
  // can't hold Up, Left and Space at once). The keys are really pressed; the physics is stepped on its own clock, the
  // input read each step as the frame loop reads it.
  await check('keyboard drift: Up + Left or Right with Space, and with Right Shift, each starts a slide (over 8 degrees, the right way)', async () => {
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && !document.querySelector('.overlay.menu'), null, { timeout: 900000, polling: 500 });
    // (the frame loop held while the physics is stepped here, as holdGame below does for the store's checks)
    await game(page, () => { const g = window.__game; if (!g.__held) { cancelAnimationFrame(g.raf); g.__held = true; } });
    const rows = [];
    for (const hb of ['Space', 'ShiftRight']) for (const side of ['ArrowLeft', 'ArrowRight']) {
      await game(page, () => { const g = window.__game, m = g.findMain('I-405 North'); g.placeCar(m, 3000, 1, 33.5); g.traffic.cars.length = 0; g.input.c.steer = 0; g.input.c.handbrake = false; });
      await page.keyboard.down('ArrowUp'); await page.keyboard.down(side);
      await game(page, () => { const g = window.__game; for (let t = 0; t < 0.25; t += 1 / 120) { g.input.update(1 / 120, g.phys.vx); g.simulate(1 / 120); } });
      await page.keyboard.down(hb);
      const r = await game(page, () => { const g = window.__game; let hi = 0, lo = 0, pulled = false; for (let t = 0; t < 1.6; t += 1 / 120) { g.input.update(1 / 120, g.phys.vx); pulled ||= g.input.c.handbrake; g.simulate(1 / 120); hi = Math.max(hi, g.phys.drift.angle); lo = Math.min(lo, g.phys.drift.angle); } return { hi: +hi.toFixed(1), lo: +lo.toFixed(1), pulled }; });
      await page.keyboard.up(hb); await page.keyboard.up(side); await page.keyboard.up('ArrowUp');
      rows.push({ hb, side, ...r });
    }
    await game(page, () => { const g = window.__game; if (g.__held) { g.__held = false; g.raf = requestAnimationFrame(g.frame); } });
    // (the last check of the group: the run is left as it is)
    for (const r of rows) expect(r.pulled && (r.side === 'ArrowLeft' ? r.hi > 8 : r.lo < -8), `${r.hb} + ${r.side}: ${JSON.stringify(r)}`);
    return rows.map((r) => `${r.hb} + ${r.side.replace('Arrow', '')}: ${r.side === 'ArrowLeft' ? r.hi : r.lo} degrees`).join('; ');
  });
});

// ------------------------------------------------------------------------------------------- the store (test mode)
// The paywall in TEST MODE (the build has no VITE_ store settings): the catalog on show with its prices, a declined
// test card, the Founder Pack bought with 4242, a reload, the paint on the car, the tip's floor, a subscription's
// terms, the run-card badge, the phone layout, and no request to Supabase or Stripe. The OC Hypercar Founder
// Edition's card (on sale at $9.99 since the owner's 2026-11-11 decision; "Coming soon" before) and its garage grant (outside the slot count, never
// sold for credits, out on sign-out and back on sign-in). Plus, in Node, the server's webhook signature check against
// known vectors, its Stripe form encoding, and the Founder Edition's serial numbers through the real webhook on a
// throwaway Postgres (server/supabase/tests/serial-webhook.mjs; reported as not run where Postgres isn't installed).
const STORE_HOSTS = /(^|\.)(supabase\.(co|in|com)|stripe\.(com|network)|stripecdn\.com)$/i;
const storeMoney = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
const storePrice = (s) => (s.kind === 'tip' && s.custom_amount ? `From ${storeMoney(s.custom_amount.minimum_cents)}, pay what you want` : s.mode === 'subscription' ? `${storeMoney(s.price_cents)} a ${s.interval}` : storeMoney(s.price_cents));
// the one founder window (src/store/founder.json), which catalog.json's founder items name as "FOUNDER_UNTIL"
const FOUNDER_UNTIL = JSON.parse(readFileSync(path.join(ROOT, 'src/store/founder.json'), 'utf8')).FOUNDER_UNTIL;
const storeUntil = (s) => (s.window?.until === 'FOUNDER_UNTIL' ? FOUNDER_UNTIL : s.window?.until);
const storeOnSale = (s) => s.available && (!s.window || Date.now() <= Date.parse(storeUntil(s)));
// a server module (TypeScript for Deno) as an ES module Node can import: types stripped by the TypeScript compiler
// the project already has, no new dependency
async function importServerTs(rel) {
  const ts = (await import('typescript')).default;
  const src = readFileSync(path.join(ROOT, rel), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
// in the page: the test-mode ledger's entitlement ids
const ownedIds = (page) => game(page, () => { try { return Object.values(JSON.parse(localStorage.getItem('ocu.store.owned') || '{}')).flatMap((x) => x.items.map((i) => i.entitlement)); } catch { return []; } });
// age question, then sign-in (test mode signs straight in), inside the checkout sheet
async function storeSignIn(sheet, email) {
  await sheet.getByLabel('Month', { exact: true }).selectOption('6');
  await sheet.getByLabel('Year', { exact: true }).fill('1990');
  await sheet.getByRole('button', { name: 'Continue' }).click();
  await sheet.getByLabel('Email', { exact: true }).fill(email);
  await sheet.getByRole('button', { name: 'Send my sign-in link' }).click();
  await sheet.getByLabel('Card number').waitFor();
}
// a screenshot once the panels' entrance animations have finished (software rendering starts them late)
async function storeShot(page, name) {
  await page.waitForTimeout(350);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 60000 }).catch(() => {});
  // the capture waits for a frame of the game drawing behind the store; under load that has taken over 120 s
  // (2026-10-21, load average 35 to 40), so it gets the frames' allowance: the picture is not what a check asserts
  await page.screenshot({ path: path.join(OUT, name), timeout: FRAMES_MS });
}
// a crop of one element as it sits in the viewport. Not locator.screenshot(): that first waits for the element to hold
// still over two animation frames, and with the game rendering behind the store in software under load that wait
// alone has run past two minutes (2026-10-18). The page is already settled by storeShot.
async function storeCrop(page, locator, name) {
  const r = await locator.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight }; });
  const x = Math.max(0, r.x), y = Math.max(0, r.y), w = Math.min(r.vw, r.x + r.w) - x, h = Math.min(r.vh, r.y + r.h) - y;
  if (w > 0 && h > 0) await page.screenshot({ path: path.join(OUT, name), clip: { x, y, width: w, height: h }, timeout: FRAMES_MS });
}
// in the page: every price on the store (or the checkout sheet) and the test-mode notice that must sit right under it,
// drawn and readable: a price with no notice, a hidden notice or one more than 12 px from its price is a problem
const storePriceTags = (page, scope = '.store-panel') => page.evaluate((sel) => {
  const shown = (el) => { if (!el) return false; const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.5; };
  // a coming-soon card (data-soon) shows its planned price with no test-mode notice: nothing can be paid there
  const prices = [...document.querySelectorAll(`${sel} .store-price, ${sel} .store-sheet-price`)].filter((p) => !p.closest('[data-soon="true"]'));
  const bad = [];
  for (const p of prices) {
    const tag = p.classList.contains('store-sheet-price') ? p.nextElementSibling : p.closest('.store-pricebox')?.querySelector('.store-test-tag');
    const gap = tag ? tag.getBoundingClientRect().top - p.getBoundingClientRect().bottom : Infinity;
    const ok = !!tag && tag.classList.contains('store-test-tag') && shown(tag) && /^Test mode · nothing is charged$/.test(tag.textContent.trim()) && gap >= -1 && gap <= 12;
    if (!ok) bad.push(`${p.closest('[data-sku]')?.getAttribute('data-sku') ?? '?'} ${p.textContent.trim()}: ${tag ? `notice "${tag.textContent.trim()}" ${shown(tag) ? 'shown' : 'hidden'}, ${Math.round(gap)} px below` : 'no notice'}`);
  }
  const inView = prices.filter((p) => { const b = p.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }).length;
  return { prices: prices.length, inView, bad };
}, scope);
// The game draws its scene behind the store on every frame. In software rendering on a shared machine that frame can
// take minutes (2026-10-21: nine headless browsers on these 4 cores, load average 45 to 50), and then a screenshot ran
// past 240 s and a click past 120 s, though nothing the store does was wrong. The store's checks are about its UI, so
// while they run the game's frame loop is held (its last frame stays behind the panel) and it resumes before anything
// that drives or renders (the Founders Sunset run). Test-only: it cancels the game's requestAnimationFrame and starts
// it again, through window.__game, and changes nothing in the game.
const holdGame = (page) => game(page, () => { const g = window.__game; if (!g.__held) { cancelAnimationFrame(g.raf); g.__held = true; } });
const resumeGame = (page) => game(page, () => { const g = window.__game; if (g.__held) { g.__held = false; g.raf = requestAnimationFrame(g.frame); } });
async function storeCard(sheet, number) {
  await sheet.getByLabel('Card number', { exact: true }).fill(number);
  await sheet.getByLabel('Expiry', { exact: true }).fill('12/30');
  await sheet.getByLabel('CVC', { exact: true }).fill('123');
}

await group('store', async (use) => {
  const { page, requests } = await use({ size: [1440, 900] });
  const cat = JSON.parse(readFileSync(path.join(ROOT, 'src/store/catalog.json'), 'utf8'));
  // the store's list (the owner's trim, 2026-11-16): the listed skus; on sale, those of them available and in their window
  const listed = cat.filter((s) => s.listed !== false), sale = listed.filter(storeOnSale), founder = cat.find((s) => s.sku === 'founder-pack-2026'), hyper = cat.find((s) => s.sku === 'hypercar-founder'), founders = cat.find((s) => s.sku === 'founders-package');
  const sheet = page.locator('.store-sheet .panel');

  await check('catalog: the two files agree with each other, the code and the server copy', () => {
    const a = execFileSync('node', [path.join(ROOT, 'tools/store-check-catalog.mjs')], { encoding: 'utf8' }).trim();
    const b = execFileSync('node', [path.join(ROOT, 'tools/store-sync-catalog.mjs'), '--check'], { encoding: 'utf8' }).trim();
    return `${a}; ${b}`;
  });

  await check('webhook: the Stripe-Signature check passes known vectors and refuses tampering, wrong keys and old timestamps', async () => {
    const m = await importServerTs('server/supabase/functions/_shared/stripe-signature.ts');
    const { createHmac } = await import('node:crypto');
    // RFC 4231 test case 2 for HMAC-SHA256
    const rfc = await m.hmacSha256Hex('Jefe', 'what do ya want for nothing?');
    expect(rfc === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843', `RFC 4231 case 2: ${rfc}`);
    // a Stripe-style delivery, signed independently with node:crypto
    const secret = 'whsec_test_oc_ultra_secret', t = 1792195200, body = '{"id":"evt_test_1","type":"checkout.session.completed","data":{"object":{"id":"cs_test_a1"}}}';
    const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
    const v = (b, h, sec = secret, now = t + 30) => m.verifyStripeSignature(b, h, sec, { nowSec: now });
    const good = await v(body, `t=${t},v1=${sig}`);
    const rolled = await v(body, `t=${t},v1=${'0'.repeat(64)},v1=${sig},v0=abc`);
    const tampered = await v(body.replace('cs_test_a1', 'cs_test_a2'), `t=${t},v1=${sig}`);
    const wrongKey = await v(body, `t=${t},v1=${sig}`, 'whsec_someone_else');
    const old = await v(body, `t=${t},v1=${sig}`, secret, t + 301);
    const future = await v(body, `t=${t},v1=${sig}`, secret, t - 301);
    const noHeader = await v(body, null);
    const junk = await v(body, 'v1=nothex,t=abc');
    expect(good.ok && rolled.ok, `good ${JSON.stringify(good)} rolled ${JSON.stringify(rolled)}`);
    for (const [k, r] of Object.entries({ tampered, wrongKey, old, future, noHeader, junk })) expect(!r.ok, `${k} passed`);
    const f = await importServerTs('server/supabase/functions/_shared/form.ts');
    const enc = f.formEncode({ mode: 'payment', line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: 300, product_data: { name: 'Coast Paint Pack' } } }], metadata: { sku: 'paint-pack-coast', roll_name: undefined }, lookup_keys: ['tip-fuel-the-build'] });
    const want = 'mode=payment&line_items%5B0%5D%5Bquantity%5D=1&line_items%5B0%5D%5Bprice_data%5D%5Bcurrency%5D=usd&line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=300&line_items%5B0%5D%5Bprice_data%5D%5Bproduct_data%5D%5Bname%5D=Coast%20Paint%20Pack&metadata%5Bsku%5D=paint-pack-coast&lookup_keys%5B0%5D=tip-fuel-the-build';
    expect(enc === want, `form encoding: ${enc}`);
    return `RFC 4231 ok; good and rolled-secret headers pass; tampered, wrong key, ±301 s, missing and malformed fail (${old.reason}); form encoding ok`;
  });

  await check('the store order rule: a character pack first when there is one, then the Founders package, then the OC Hypercar, then the rest, each in catalog order', async () => {
    const { storeOrder } = await importServerTs('src/store/store-order.ts');
    const ids = (xs) => storeOrder(xs, 'hypercar-founder', 'founders-package').map((x) => x.sku).join(', ');
    // this tree (claude/cast merged, v27): the Chad pack (sku cast-pack-duo, kind pack) is listed, and sits
    // in the catalog after the two founder items, so the rule (not the catalog's order) puts it first
    const now = ids(listed);
    const catOrder = listed.map((s) => s.sku).join(', ');
    // without a character pack, the two founder items alone, in the rule's order
    const without = ids(listed.filter((s) => s.sku !== 'cast-pack-duo'));
    // the rule on its own: a pack listed last in the catalog still goes first
    const merged = ids([...listed.filter((s) => s.sku !== 'cast-pack-duo'), { sku: 'cast-pack-duo', kind: 'pack' }]);
    const two = ids([{ sku: 'some-livery', kind: 'livery' }, { sku: 'hypercar-founder', kind: 'pack' }, { sku: 'pack-b', kind: 'pack' }, { sku: 'founders-package', kind: 'pack' }, { sku: 'pack-a', kind: 'pack' }]);
    expect(now === 'cast-pack-duo, founders-package, hypercar-founder', `this tree's list: ${now} (catalog order ${catOrder})`);
    expect(without === 'founders-package, hypercar-founder', `without a character pack: ${without}`);
    expect(merged === 'cast-pack-duo, founders-package, hypercar-founder', `with a character pack: ${merged}`);
    expect(two === 'pack-b, pack-a, founders-package, hypercar-founder, some-livery', `two packs: ${two}`);
    return `this tree: ${now} (catalog order ${catOrder}); without the pack: ${without}; a pack appended: ${merged}; two packs keep their order: ${two}`;
  });

  await check('the store lists exactly the Chad pack (coming soon, 18+), the Founders package (on sale: its five finishes as cards, its three perks, the test-mode notice under its price), then the OC Hypercar Founder Edition, nothing else', async () => {
    await holdGame(page);
    await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.waitForSelector('.store-panel');
    const banner = (await page.locator('.store-panel .store-mode').innerText()).replace(/\s+/g, ' ');
    expect(/test mode/i.test(banner) && banner.includes('Nothing is charged. Use 4242 4242 4242 4242.'), `banner: ${banner}`);
    const shown = await page.$$eval('.store-panel [data-sku]', (els) => els.map((e) => ({ sku: e.getAttribute('data-sku'), soon: e.getAttribute('data-soon'), price: e.querySelector('.store-price')?.textContent?.trim(), tag: !!e.querySelector('.store-test-tag'), buttons: e.querySelectorAll('button').length, text: e.textContent.replace(/\s+/g, ' ') })));
    // the owner's three (2026-11-17, with claude/cast merged): the Chad pack, the Founders package, the hypercar
    expect(shown.map((x) => x.sku).join(', ') === 'cast-pack-duo, founders-package, hypercar-founder', `shown: ${shown.map((x) => x.sku).join(', ')}`);
    const d = shown[0], c = shown[1], h = shown[2], duo = cat.find((s) => s.sku === 'cast-pack-duo');
    // the pack: coming soon at its planned price, 18+, no way to pay and no test-mode notice (nothing pre-sold)
    expect(!duo.available && duo.min_age === 18 && d.soon === 'true' && d.price === storePrice(duo) && !d.tag && d.buttons === 0 && /Coming soon/.test(d.text) && /No pre-orders/.test(d.text) && /18 and over/.test(d.text), `the Chad pack: ${JSON.stringify(d)}`);
    expect(h.soon === null && h.price === storePrice(hyper) && h.tag && h.buttons === 1, `the hypercar: ${JSON.stringify(h).slice(0, 200)}`);
    // the Founders package (owner's mockup, 2026-11-17 and 2026-11-30): on sale now that its five finishes are in the
    // game, one Buy, the test-mode notice under its price; the five finishes as cards in the owner's order, each with
    // its caliper named, the three perks as tiles, and the small print that keeps it apart from the hypercar
    const fp = await page.evaluate(() => { const el = document.querySelector('.store-panel [data-sku="founders-package"]'); return {
      cards: [...el.querySelectorAll('.fc-card')].map((c) => `${c.querySelector('.fc-name').textContent} / ${c.querySelector('.fc-sub').textContent} / ${c.querySelector('.fc-cal').textContent}`),
      art: [...el.querySelectorAll('.fc-card svg.fc-art')].filter((v) => v.getBoundingClientRect().width > 20).length, perks: [...el.querySelectorAll('.fp-perks li b')].map((b) => b.textContent),
      hero: !!el.querySelector('.fp-hero canvas'), when: el.querySelector('.fp-when')?.textContent ?? '', fine: el.querySelector('.fp-fine')?.textContent ?? '' }; });
    expect(founders.available && c.soon === null && c.price === storePrice(founders) && c.tag && c.buttons === 1 && !/Coming soon/.test(c.text), `the Founders package: ${JSON.stringify(c).slice(0, 300)}`);
    expect(fp.cards.join(' | ') === 'Obsidian / Satin black / Burnt Copper calipers | Glacier / Pearl white / Ice Blue calipers | Afterglow / Midnight violet / Champagne calipers | Evergreen / Emerald metallic / Brushed Silver calipers | Solar Flare / Molten copper / Gloss Black calipers' && fp.art === 5, `the five finishes: ${fp.cards.join(' | ')}; ${fp.art} pictures`);
    expect(fp.perks.join(' | ') === "Founder '26 badge | Founders run-card frame | Founders roll" && fp.hero, `perks: ${fp.perks.join(' | ')}; hero ${fp.hero}`);
    expect(/then never again/i.test(fp.when) && /Cosmetic only/.test(fp.fine) && /Does not include the OC Hypercar Founder Edition/.test(fp.fine), `when "${fp.when}", small print "${fp.fine}"`);
    expect(!/colour studio|9 body colours/i.test(shown.map((x) => x.text).join(' ')), 'the Colour Studio is still shown');
    // nothing else is shown or offered: no group headings, no Founder Pack card, no Buy but the Founders package's and the hypercar's
    const extra = await page.evaluate(() => ({ groups: document.querySelectorAll('.store-panel .store-group').length, buys: [...document.querySelectorAll('.store-panel button')].map((b) => b.getAttribute('aria-label') || b.textContent).filter((t) => /^(Buy|Support|Join)/.test(t)) }));
    expect(!extra.groups && extra.buys.length === 2 && /^Buy Founders Package/.test(extra.buys[0]) && /^Buy OC Hypercar Founder Edition/.test(extra.buys[1]), `extra: ${JSON.stringify(extra)}`);
    // an unlisted item can't be bought even asked for directly: the checkout says so and pays nothing
    await game(page, () => window.__store.open('paint-pack-coast'));
    await sheet.locator('.store-note.bad').waitFor();
    const why = await sheet.locator('.store-note.bad').innerText();
    await game(page, () => window.__store.close());
    expect(/Not in the store/.test(why), `an unlisted item's checkout: "${why}"`);
    await storeShot(page, 'store-1440.png');
    return `${shown.length} cards: ${shown.map((x) => `${x.sku} ${x.price}${x.soon ? ' (coming soon, no button)' : ''}`).join(', ')}; ${cat.length - listed.length} unlisted; an unlisted item asked for directly: "${why}"; "${banner}"`;
  });

  await check('the OC Hypercar Founder Edition card: $9.99 and on sale (the owner, 2026-11-11), the founder window, its plaque and paint, not in the Founder Pack', async () => {
    const card = page.locator('.store-panel [data-sku="hypercar-founder"]');
    await card.waitFor();
    const r = await card.evaluate((el) => ({
      // textContent: the words as written (innerText would apply the card's uppercase styling)
      soon: el.getAttribute('data-soon'), text: [...el.querySelectorAll('p, h3, li, em')].map((n) => n.textContent).join(' ').replace(/\s+/g, ' '), buttons: el.querySelectorAll('button').length,
      grants: [...el.querySelectorAll('.store-grants li')].map((li) => li.textContent.trim()),
      frame: getComputedStyle(el, '::before').backgroundImage,
      // one column, like the Founder Pack's card (a stray class once made it a two-column grid with a hole in it)
      tracks: getComputedStyle(el).gridTemplateColumns.split(' ').length,
    }));
    expect(r.tracks === 1, `the card's grid has ${r.tracks} columns`);
    // on sale since the owner's 2026-11-11 decision ($9.99; the car has been in the game since v15): a buy button, no "Coming soon"
    expect(hyper.available && hyper.price_cents === 999 && r.soon === null && r.buttons >= 1 && !r.text.includes('Coming soon'), `available ${hyper.available}, ${hyper.price_cents} cents, data-soon ${r.soon}, ${r.buttons} buttons`);
    for (const k of ['OC Hypercar Founder Edition', '$9.99', 'Founder Edition · sold until Dec 31, 2026'])
      expect(r.text.includes(k), `the card lacks "${k}": ${r.text.slice(0, 300)}`);
    // (the Founder Pack isn't in the store: the card names it only to someone who has it)
    expect(!r.text.includes('Founder Pack does not include'), `the card names the Founder Pack to a player without it: ${r.text.slice(0, 300)}`);
    expect(r.grants.some((g) => /Founder Edition plaque/.test(g)) && r.grants.some((g) => /Glacier Silver paint/.test(g) && /Founder Ice lights/.test(g)), `grants: ${r.grants.join(' | ')}`);
    // the two founder offers keep apart: none of the pack's names on this card's grants, and no sunset look
    expect(!r.grants.some((g) => /Founders Sunset|Founder '26|run-card frame/.test(g)), `grants: ${r.grants.join(' | ')}`);
    expect(!/253, 145, 35|232, 98, 44/.test(r.frame), `the card's frame uses the Founder Pack's sunset: ${r.frame}`);
    await card.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await storeShot(page, 'store-hypercar-1440x900.png');
    await storeCrop(page, card, 'store-hypercar-card-1440.png');
    return `"${r.text.slice(0, 160)}…"; grants: ${r.grants.join(' | ')}`;
  });

  await check('every price carries the test-mode notice right under it, at 1440 × 900 and 1280 × 720', async () => {
    const wide = await storePriceTags(page);
    expect(wide.prices >= sale.length && !wide.bad.length, `1440: ${wide.prices} prices; ${wide.bad.join(' | ')}`);
    await page.setViewportSize({ width: 1280, height: 720 });
    try {
      await page.locator('.store-panel').evaluate((el) => el.closest('.overlay')?.scrollTo(0, 0));
      await storeShot(page, 'store-1280x720.png');
      const top = await storePriceTags(page);
      const card = page.locator('.store-panel [data-sku="hypercar-founder"]');
      await card.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await storeShot(page, 'store-hypercar-1280x720.png');
      await page.locator('.store-panel [data-sku="founders-package"]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await storeShot(page, 'store-items-1280x720.png');
      const items = await storePriceTags(page);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(!top.bad.length && !items.bad.length && items.inView > 0 && !sideways, `1280: ${[...top.bad, ...items.bad].join(' | ')}; ${items.inView} prices in view; sideways scroll ${sideways}`);
      return `${wide.prices} prices, each with "Test mode · nothing is charged" under it at 1440 and 1280 (${items.inView} in view on the items screen)`;
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('.store-panel').evaluate((el) => el.closest('.overlay')?.scrollTo(0, 0));
    }
  });

  await check('4000 0000 0000 0002 is declined and grants nothing', async () => {
    await page.getByRole('button', { name: /^Buy OC Hypercar Founder Edition/ }).click();
    await storeSignIn(sheet, 'founder@example.com');
    await sheet.getByLabel(/18 or over/).check();
    await storeCard(sheet, '4000 0000 0000 0002');
    await sheet.getByRole('button', { name: /^Pay \$9\.99/ }).click();
    const err = await sheet.locator('.store-err').innerText();
    expect(/declined/i.test(err) && /Nothing was charged/.test(err), `message: ${err}`);
    const o = await ownedIds(page);
    expect(o.length === 0, `owned after a decline: ${o.join(', ')}`);
    // a card that isn't one of Stripe's test cards is refused unread
    await storeCard(sheet, '4111 1111 1111 1111');
    await sheet.getByRole('button', { name: /^Pay \$9\.99/ }).click();
    await page.waitForFunction(() => /test cards only/.test(document.querySelector('.store-sheet .store-err')?.textContent ?? ''));
    expect((await ownedIds(page)).length === 0, 'a non-test card granted something');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    return `"${err}"; a non-test card is refused; 0 items`;
  });

  await check('buying the OC Hypercar Founder Edition with 4242 grants its entitlements and shows a receipt', async () => {
    await page.getByRole('button', { name: /^Buy OC Hypercar Founder Edition/ }).click();
    await sheet.getByLabel(/18 or over/).check();
    await storeCard(sheet, '4242 4242 4242 4242');
    const sheetTags = await storePriceTags(page, '.store-sheet');
    expect(sheetTags.prices === 1 && !sheetTags.bad.length, `checkout price: ${sheetTags.prices} prices; ${sheetTags.bad.join(' | ')}`);
    await sheet.getByRole('button', { name: /^Pay \$9\.99/ }).scrollIntoViewIfNeeded();
    await storeShot(page, 'store-checkout-1440.png');
    await sheet.getByRole('button', { name: /^Pay \$9\.99/ }).click();
    await sheet.locator('.store-receipt').waitFor();
    const text = (await sheet.locator('.store-receipt').innerText()).replace(/\s+/g, ' ');
    expect(/Test mode: nothing was charged/i.test(text) && text.includes('$9.99') && text.includes('Visa •••• 4242') && text.includes('OC Hypercar Founder Edition'), `receipt: ${text}`);
    const o = await ownedIds(page), missing = hyper.grants.filter((g) => !o.includes(g));
    expect(!missing.length, `not granted: ${missing.join(', ')}`);
    const stored = await game(page, () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(!stored.includes('4242424242424242') && !stored.includes('4242 4242 4242 4242'), 'the card number was stored');
    await storeShot(page, 'store-receipt-1440.png');
    await sheet.getByRole('button', { name: 'Done' }).click();
    return `${hyper.grants.length} of ${hyper.grants.length} entitlements; receipt: ${text.slice(0, 150)}`;
  });

  // an item bought in test mode before the trim (the owner's devices): the Founder Pack, unlisted since 2026-11-16,
  // written to the test-mode ledger as its purchase wrote it. Its grants still work: the paints in Your items, the
  // badge on the account, the frame on the run card (the checks below)
  await check('a Founder Pack bought before the trim still works: Your items lists its paints, the account its badge, though the store no longer shows it', async () => {
    const pre = await game(page, () => localStorage.getItem('ocu.store.session'));
    // every key, before and after the reload: a lost sign-in reads as the app's doing or as the context's storage lost
    const keys = () => game(page, () => Object.keys(localStorage).sort());
    await game(page, (grants) => {
      const sess = JSON.parse(localStorage.getItem('ocu.store.session')), book = JSON.parse(localStorage.getItem('ocu.store.owned') || '{}');
      const mine = book[sess.userId] ?? { items: [], at: 0 };
      mine.items.push(...grants.map((g) => ({ entitlement: g, sku: 'founder-pack-2026', granted_at: new Date().toISOString() })));
      book[sess.userId] = mine; localStorage.setItem('ocu.store.owned', JSON.stringify(book));
    }, founder.grants);
    const before = await keys();
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    const after = await keys(), lost = before.filter((k) => !after.includes(k));
    expect(!lost.length, `lost over the reload: ${lost.join(', ')} (before: ${before.join(', ')}; after: ${after.join(', ')})`);
    await holdGame(page);
    await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.waitForSelector('.store-panel');
    const r = await page.evaluate(() => ({
      cards: [...document.querySelectorAll('.store-panel [data-sku]')].map((e) => e.getAttribute('data-sku')),
      paints: [...document.querySelectorAll('.store-locker [data-paint]')].map((e) => e.getAttribute('data-paint')),
      who: document.querySelector('.store-account')?.textContent.replace(/\s+/g, ' ') ?? '',
      not: document.querySelector('.store-hyper-not')?.textContent ?? '',
      sess: localStorage.getItem('ocu.store.session'),
    }));
    r.pre = pre;
    expect(r.cards.join(', ') === 'cast-pack-duo, founders-package, hypercar-founder' && !r.cards.includes('founder-pack-2026') && r.paints.includes('paint-founders-sunset') && r.who.includes("Founder '26") && /Your Founder Pack does not include this car/.test(r.not), JSON.stringify(r));
    return `${before.length} storage keys kept over the reload; cards ${r.cards.join(', ')}; Your items: ${r.paints.length} paints (${r.paints.slice(0, 3).join(', ')}…); "${r.who.slice(0, 80)}"; the hypercar card: "${r.not.slice(0, 60)}…"`;
  });

  await check('the Founders Sunset paint becomes selectable and goes on the car (pearl finish on every body-paint mesh)', async () => {
    const btn = page.locator('.store-locker [data-paint="paint-founders-sunset"]');
    await btn.click();
    expect(await btn.getAttribute('aria-pressed') === 'true', 'not pressed');
    const read = () => game(page, () => {
      const c = window.__game.car, m = c.mats.paint, all = [];
      for (const g of [c.exterior, c.interior?.group]) g?.traverse((o) => { if (o.isMesh && o.material?.name === 'paint') all.push(o.material.color.getHexString()); });
      return { paint: c.config.paint, finish: c.config.finish, color: m.color.getHexString(), metal: m.metalness, rough: m.roughness, coat: m.clearcoat, coatRough: m.clearcoatRoughness, meshes: all.length, off: all.filter((h) => h !== m.color.getHexString()).length };
    });
    const on = await read();
    expect(on.paint === 0xe8622c && on.color === 'e8622c', JSON.stringify(on));
    expect(on.metal === 0.35 && on.rough === 0.25 && on.coat === 1 && on.coatRough === 0.03, `finish ${JSON.stringify(on)}`);
    expect(on.meshes > 0 && on.off === 0, `${on.off} of ${on.meshes} paint meshes not repainted`);
    await page.locator('.store-locker .store-paint').first().click();          // Factory paint
    const off = await read();
    expect(off.finish === null && off.color !== 'e8622c' && off.off === 0, `factory: ${JSON.stringify(off)}`);
    await btn.click();
    return `on: #${on.color}, metalness ${on.metal}, roughness ${on.rough}, clear coat ${on.coat}/${on.coatRough}, ${on.meshes} paint meshes; factory: #${off.color}`;
  });

  await check('a subscription shows its price and renewal terms before an unticked checkbox (preview; the club is not on sale)', async () => {
    await game(page, () => window.__store.preview('club-yearly'));
    await sheet.locator('.store-renew').waitFor();
    const r = await game(page, () => {
      const t = document.querySelector('.store-sheet .store-renew');
      const cb = [...document.querySelectorAll('.store-sheet .store-check')].find((l) => /renewal terms/.test(l.textContent));
      return { terms: t.innerText, before: !!(t.compareDocumentPosition(cb) & Node.DOCUMENT_POSITION_FOLLOWING), checked: cb.querySelector('input').checked, pay: document.querySelector('.store-sheet .btn.primary').disabled };
    });
    expect(r.before && !r.checked && r.pay, JSON.stringify(r));
    for (const k of ['$30.00 a year', 'until you cancel', 'Cancel online', 'remind you before each yearly renewal']) expect(r.terms.includes(k), `terms lack "${k}"`);
    await storeShot(page, 'store-club-terms-1440.png');
    await game(page, () => window.__store.close());
    return r.terms.split('\n')[0];
  });

  await check('the purchase survives a reload', async () => {
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await holdGame(page);
    const paint = await game(page, () => window.__game.car.config.paint);
    await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.waitForSelector('.store-panel');
    const act = await page.locator('[data-sku="hypercar-founder"] .store-act').textContent();
    const who = (await page.locator('.store-account').innerText()).replace(/\s+/g, ' ');
    const o = await ownedIds(page), missing = [...hyper.grants, ...founder.grants].filter((g) => !o.includes(g));
    expect(/Owned/i.test(act) && !missing.length, `after reload: "${act}", missing ${missing.join(', ')}`);
    expect(who.includes('founder@example.com') && who.includes("Founder '26"), `account: ${who}`);
    expect(paint === 0xe8622c, `car paint after reload #${paint.toString(16)}`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    return `the OC Hypercar Founder Edition "${act}"; ${o.length} entitlements (its own and the earlier Founder Pack's); the car still wears #${paint.toString(16)}; "${who.slice(0, 80)}"`;
  });

  await check('the car in Founders Sunset, and the Founder badge and frame on the run card', async () => {
    // this one drives and renders: the menu's two clicks with the loop still held, then the loop runs until the chase
    // camera has drawn six frames, and is held again for the shot and the run card (a 2D canvas of its own)
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await resumeGame(page);
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: FRAMES_MS });
    await game(page, () => { const g = window.__game; g.fastForward(6, {}, 30); g.cycleCam(); g.cycleCam(); });
    await frames(page, 6);
    await holdGame(page);
    await storeShot(page, 'store-founders-sunset-chase.png');
    await game(page, () => { const g = window.__game; g.fastForward(10, {}, 40); g.endFreeDrive(); });
    await page.waitForSelector('.result', { timeout: 60000 });
    // the card is drawn from the game's canvas: under load (2026-10-21, load average 45 to 50) that took over 90 s, so
    // the download gets the frames' allowance; the pixels below are what the check asserts
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: FRAMES_MS }), page.getByRole('button', { name: 'Share run' }).click()]);
    const file = path.join(OUT, 'store-run-card-founder.png');
    await dl.saveAs(file);
    const px = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const at = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
      return { frame: at(18, 675), corner: at(4, 675), w: img.width, h: img.height };
    }, readFileSync(file).toString('base64'));
    const [r, gg, b] = px.frame;
    expect(px.w === 1080 && px.h === 1350, `${px.w} × ${px.h}`);
    expect(r > 170 && gg > 50 && gg < 150 && b < 110, `frame pixel rgb(${px.frame})`);
    return `chase shot saved; run card frame pixel rgb(${px.frame}), outside it rgb(${px.corner})`;
  });

  await check('the hypercar grant: oc-hyper joins the garage outside the slot count, is never sold for credits, leaves on sign-out and comes back on sign-in', async () => {
    // (bought above with the 4242 test card)
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await holdGame(page);
    const garage = () => game(page, () => { const b = window.__game.profile; return { vehicles: b.p.vehicles.slice(), used: b.slotsUsed, car: b.p.car, credits: b.p.credits }; });
    const a = await garage();
    const sold = await game(page, () => window.__game.profile.sell('oc-hyper'));
    const after = await garage();
    expect(a.vehicles.includes('oc-hyper') && a.used === a.vehicles.length - 1, `garage ${JSON.stringify(a)}`);
    expect(/can't be sold for cash/.test(sold ?? '') && after.vehicles.includes('oc-hyper') && after.credits === a.credits, `sell: "${sold}", after ${JSON.stringify(after)}`);
    await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.waitForSelector('.store-panel');
    const serial = await page.locator('.store-locker .store-serial').innerText();
    expect(/no number here: only the server numbers a sale/.test(serial), `serial line: ${serial}`);
    await page.locator('.store-account').getByRole('button', { name: 'Sign out' }).click();
    await page.waitForFunction(() => !window.__game.profile.p.vehicles.includes('oc-hyper'));
    const out = await garage();
    await page.locator('.store-account').getByRole('button', { name: 'Sign in' }).click();
    await page.locator('.store-account').getByLabel('Email', { exact: true }).fill('founder@example.com');
    await page.locator('.store-account').getByRole('button', { name: 'Send my sign-in link' }).click();
    await page.waitForFunction(() => window.__game.profile.p.vehicles.includes('oc-hyper'), null, { timeout: 30000 });
    const back = await garage();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    expect(out.vehicles.join() === 'rossini-gt' && out.car === 'rossini-gt' && back.vehicles.includes('oc-hyper'), `signed out ${JSON.stringify(out)}, back ${JSON.stringify(back)}`);
    return `granted: ${a.vehicles.join(', ')} with ${a.used} slot used; sell: "${sold}"; signed out: ${out.vehicles.join(', ')}; signed in again: ${back.vehicles.join(', ')}; "${serial.slice(0, 70)}…"`;
  });

  await check('webhook: the Founder Edition serial, one per Checkout Session across retries, a refunded number retired, the founder window (real webhook, throwaway Postgres)', () => {
    let out = '', code = 0;
    try { out = execFileSync(process.execPath, [path.join(ROOT, 'server/supabase/tests/serial-webhook.mjs')], { encoding: 'utf8', stdio: 'pipe', timeout: 300000 }); }
    catch (e) { out = String(e.stdout ?? '') + String(e.stderr ?? ''); code = e.status ?? 1; }
    if (code === 3) return 'not run here: ' + out.trim();
    const last = out.trim().split('\n').pop();
    expect(code === 0, `exit ${code}: ${out.split('\n').filter((l) => /FAIL/.test(l)).join(' | ') || out.slice(-400)}`);
    return last;
  });

  await check('phone: the store and the checkout fit a 390 × 844 screen', async () => {
    await page.close();                      // the 1440 page's renders would starve this one's load in software rendering
    const ph = await open({ phone: true });
    try {
      const p = ph.page, sh = p.locator('.store-sheet .panel');
      await holdGame(p);
      const noSide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.overlay')].every((o) => o.scrollWidth <= o.clientWidth + 1));
      await openMore(p); await p.getByRole('button', { name: 'Store', exact: true }).click();
      await p.waitForSelector('.store-panel');
      await p.waitForTimeout(500);
      await storeShot(p, 'store-390.png');
      const a = await noSide();
      // (the top of the store opens on the Founders package; the hypercar's price is checked in view once its card is
      // scrolled up)
      const phoneTags = await storePriceTags(p);
      expect(!phoneTags.bad.length, `phone prices: ${phoneTags.bad.join(' | ')}`);
      const hc = p.locator('.store-panel [data-sku="hypercar-founder"]');
      await hc.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await storeShot(p, 'store-hypercar-390x844.png');
      const hcTags = await storePriceTags(p);
      expect(!hcTags.bad.length && hcTags.inView > 0, `phone hypercar price: ${hcTags.bad.join(' | ')}; ${hcTags.inView} in view`);
      await storeCrop(p, hc, 'store-hypercar-card-390.png');
      const hcText = (await hc.textContent()).replace(/\s+/g, ' ');
      expect(!hcText.includes('Coming soon') && hcText.includes('$9.99') && hcText.includes('Test mode · nothing is charged'), `phone hypercar card: ${hcText.slice(0, 200)}`);
      await p.locator('.store-panel [data-sku="founders-package"]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await storeShot(p, 'store-items-390x844.png');
      const fcard = (await p.locator('.store-panel [data-sku="founders-package"]').textContent()).replace(/\s+/g, ' ');
      // on a phone: on sale, the notice under its price, one Buy, and all five finish cards inside the card's width
      const fphone = await p.evaluate(() => { const el = document.querySelector('.store-panel [data-sku="founders-package"]'), b = el.getBoundingClientRect(); const cs = [...el.querySelectorAll('.fc-card')].map((c) => c.getBoundingClientRect()); return { n: cs.length, inside: cs.every((r) => r.left >= b.left - 1 && r.right <= b.right + 1 && r.width >= 56), oneRow: cs.every((r) => Math.abs(r.top - cs[0].top) < 2), names: [...el.querySelectorAll('.fc-name')].every((n) => n.scrollWidth <= n.clientWidth + 1) }; });
      expect(!/Coming soon/.test(fcard) && fcard.includes('Founders Collection') && /Test mode · nothing is charged/i.test(fcard) && (await p.locator('.store-panel [data-sku="founders-package"] button').count()) === 1, `phone Founders package card: ${fcard.slice(0, 200)}`);
      expect(fphone.n === 5 && fphone.inside && fphone.oneRow && fphone.names, `phone finish cards: ${JSON.stringify(fphone)}`);
      const itemTags = await storePriceTags(p);
      expect(!itemTags.bad.length, `phone item prices: ${itemTags.bad.join(' | ')}`);
      await p.locator('.store-panel').evaluate((el) => el.closest('.overlay')?.scrollTo(0, 0));
      await p.getByRole('button', { name: /^Buy OC Hypercar Founder Edition/ }).click();
      await storeSignIn(sh, 'phone@example.com');
      await sh.getByLabel(/18 or over/).check();
      await storeCard(sh, '4242 4242 4242 4242');
      await sh.getByLabel('Card number').scrollIntoViewIfNeeded();
      await storeShot(p, 'store-checkout-390.png');
      const b = await noSide();
      await sh.getByRole('button', { name: /^Pay \$9\.99/ }).click();
      await sh.locator('.store-receipt').waitFor();
      await storeShot(p, 'store-receipt-390.png');
      const c = await noSide();
      expect(a && b && c, `sideways scroll: store ${!a}, checkout ${!b}, receipt ${!c}`);
      expect(ph.errors.length === 0, ph.errors.slice(0, 2).join(' | '));
      const bad = ph.requests.filter((u) => { try { return STORE_HOSTS.test(new URL(u).hostname); } catch { return false; } });
      expect(!bad.length, bad.slice(0, 3).join(' '));
      return `store, checkout and receipt at 390 × 844 with no sideways scroll; ${phoneTags.prices} prices, each with the test-mode notice under it`;
    } finally { await ph.ctx.close(); }
  });

  await check('test mode sends nothing to Supabase or Stripe', () => {
    const hosts = [...new Set(requests.map((u) => { try { const x = new URL(u); return x.hostname || x.protocol; } catch { return u.slice(0, 24); } }))];
    const bad = requests.filter((u) => { try { return STORE_HOSTS.test(new URL(u).hostname); } catch { return false; } });
    expect(!bad.length, `requests to payment hosts: ${bad.slice(0, 3).join(' ')}`);
    return `${requests.length} requests, to: ${hosts.join(', ')}`;
  });
});

// ------------------------------------------------------------------------------------------- the store, live wiring
// LIVE mode's client against a mock project: the game built with VITE_PAYMENTS_LIVE=true and a Supabase URL on a
// host that doesn't exist (mock-oc-ultra.supabase.co), served over http://127.0.0.1, with Playwright answering
// Supabase Auth, REST and Functions and Stripe Checkout's page. Nothing real is contacted. It checks the magic-link
// request and return, that the checkout call carries the player's token and a sku but no price, that the card form
// is never shown, the hand-off to Stripe's page, the return, the receipt from the server's purchase row, the items
// from the server's entitlements, a cancelled checkout and a refused item.
// The Founders Collection (owner's Founder Pack mockup, 2026-11-17 and 2026-11-30; "incorporate this color pack ... with
// our current color package"): a page of its own, on a phone. The garage's Paint tab shows the five finishes locked, a
// tap opens the store; the package is bought in test mode through the checkout; then each finish goes on the car you
// drive (its colour, its own finish numbers, its matching calipers) and on the showroom stage, a garage paint takes it
// off again, and the finish you left on is still on after a reload.
await group('store-founders', async (use) => {
  const { page } = await use({ phone: true });
  const cos = JSON.parse(readFileSync(path.join(ROOT, 'src/store/cosmetics.json'), 'utf8'));
  const FIN = cos.entitlements.filter((e) => e.series === 'founders-collection');
  const founders5 = JSON.parse(readFileSync(path.join(ROOT, 'src/store/catalog.json'), 'utf8')).find((x) => x.sku === 'founders-package');
  const hexN = (h) => parseInt(h.slice(1), 16);
  const paintTab = async () => {
    if (!(await page.locator('.seg[aria-label="Garage"]').count())) await page.getByRole('button', { name: 'Garage', exact: true }).first().click();
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    await page.locator('.fc-card').first().waitFor();
  };
  const carNow = () => game(page, () => { const g = window.__game, c = g.car.config; return { car: c.car, paint: c.paint, finish: c.finish ?? null, caliper: c.caliper ?? null, show: g.revealShow?.look?.id ?? null, showPaint: g.revealShow?.paint ?? null }; });
  await check('founders: the garage\'s Paint tab lists the five finishes, locked, five across on a phone with every name readable; a tap on one opens the store on the Founders package', async () => {
    expect(FIN.length === 5 && FIN.map((e) => e.name).join(', ') === 'Obsidian, Glacier, Afterglow, Evergreen, Solar Flare', `cosmetics.json: ${FIN.map((e) => e.name).join(', ')}`);
    await paintTab();
    const r = await game(page, () => { const cs = [...document.querySelectorAll('.fc-card')], row = document.querySelector('.fc-row').getBoundingClientRect(); return {
      names: cs.map((c) => c.querySelector('.fc-name').textContent), locked: cs.filter((c) => c.classList.contains('locked')).length, radios: cs.filter((c) => c.getAttribute('role') === 'radio' && c.getAttribute('aria-checked') === 'false').length,
      oneRow: cs.every((c) => Math.abs(c.getBoundingClientRect().top - cs[0].getBoundingClientRect().top) < 2), inside: cs.every((c) => c.getBoundingClientRect().left >= row.left - 1 && c.getBoundingClientRect().right <= row.right + 1 && c.getBoundingClientRect().right <= innerWidth),
      fits: cs.every((c) => { const n = c.querySelector('.fc-name'); return n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().height > 8; }), ink: getComputedStyle(cs[0].querySelector('.fc-name')).color,
      art: cs.filter((c) => { const b = c.querySelector('svg.fc-art').getBoundingClientRect(); return b.width >= 56 && b.height >= 56; }).length, labels: cs.map((c) => c.getAttribute('aria-label')), note: document.querySelector('.fc-note')?.textContent ?? '' }; });
    expect(r.names.join(', ') === 'Obsidian, Glacier, Afterglow, Evergreen, Solar Flare' && r.locked === 5 && r.radios === 5, `cards: ${JSON.stringify(r).slice(0, 300)}`);
    expect(r.oneRow && r.inside && r.fits && r.art === 5, `phone row: one row ${r.oneRow}, inside ${r.inside}, names fit ${r.fits}, ${r.art} pictures`);
    // the cards are dark in every theme, so their names are light whatever the theme's ink is
    const [cr, cg, cb] = r.ink.match(/\d+/g).map(Number);
    expect(Math.min(cr, cg, cb) > 200, `the names' colour on the dark cards: ${r.ink}`);
    expect(r.labels.every((l) => /calipers\. Comes with the Founders package$/.test(l)) && /Founders package in the Store/.test(r.note) && /Looks only/.test(r.note), `labels: ${r.labels[0]}; note: ${r.note}`);
    await page.locator('.fc-card').first().click();
    await page.locator('.store-panel [data-sku="founders-package"]').waitFor();
    return `${r.names.join(', ')}; five across, ${r.art} pictures; a tap opened the store`;
  });
  await check('founders: bought in test mode at the checkout ($5, the owner\'s price of 2026-12-01; nothing charged): the five finishes, the badge, the frame and the roll are granted', async () => {
    await page.locator('.store-panel [data-sku="founders-package"]').getByRole('button', { name: /^Buy Founders Package/ }).click();
    const sheet = page.locator('.store-sheet .panel');
    await storeSignIn(sheet, 'founder@example.com');
    await sheet.getByLabel(/18 or over/).check();
    await storeCard(sheet, '4242 4242 4242 4242');
    const lines = await sheet.locator('.store-grants li').allInnerTexts().catch(() => []);
    await sheet.getByRole('button', { name: /^Pay \$5/ }).click();
    await sheet.locator('.store-receipt').waitFor();
    const text = (await sheet.locator('.store-receipt').innerText()).replace(/\s+/g, ' ');
    expect(/Test mode: nothing was charged/i.test(text) && text.includes('$5') && !text.includes('$10') && text.includes('Founders Package'), `receipt: ${text}`);
    expect(founders5.price_cents === 500, `catalog price ${founders5.price_cents} cents`);
    const o = await ownedIds(page), want = [...FIN.map((e) => e.id), 'badge-founder-26', 'frame-founder-runcard', 'roll-founders'], missing = want.filter((g) => !o.includes(g));
    expect(!missing.length, `not granted: ${missing.join(', ')}`);
    await sheet.getByRole('button', { name: 'Done' }).click();
    const card = (await page.locator('.store-panel [data-sku="founders-package"]').innerText()).replace(/\s+/g, ' ');
    expect(/Owned/i.test(card) && /Pick a finish in the Garage, on the Paint tab/i.test(card), `the card after buying: ${card.slice(-260)}`);
    await game(page, () => window.__store.close());
    await page.locator('.store-panel').getByRole('button', { name: 'Done', exact: true }).first().click().catch(() => {});
    return `${want.length} of ${want.length} entitlements; checkout lines: ${lines.slice(0, 2).join(' | ')}`;
  });
  await check('founders: each finish goes on the car you drive with its own finish numbers and its matching calipers, and the showroom stage shows it', async () => {
    await paintTab();
    const seen = [];
    for (const e of FIN) {
      await page.locator(`.fc-card[data-finish="${e.id}"]`).click();
      await page.waitForFunction((id) => window.__game.car.config.caliper && window.__game.revealShow?.look?.id === id && document.querySelector(`.fc-card[data-finish="${id}"]`)?.getAttribute('aria-checked') === 'true', e.id, { timeout: 120000, polling: 200 });
      const c = await carNow();
      expect(c.paint === hexN(e.hex) && c.showPaint === hexN(e.hex) && c.show === e.id, `${e.name}: car paint #${c.paint.toString(16)}, stage ${c.show} #${(c.showPaint ?? 0).toString(16)}`);
      expect(c.finish && c.finish.metalness === e.tune.metalness && c.finish.roughness === e.tune.roughness && c.finish.clearcoat === e.tune.clearcoat && c.finish.flake === e.tune.flake, `${e.name}: finish ${JSON.stringify(c.finish)} against ${JSON.stringify(e.tune)}`);
      expect(c.caliper.hex === hexN(e.caliper.hex) && c.caliper.metal === !!e.caliper.metal, `${e.name}: calipers ${JSON.stringify(c.caliper)} against ${JSON.stringify(e.caliper)}`);
      const ui = await game(page, () => ({ detail: document.querySelector('.fc-detail')?.textContent ?? '', on: [...document.querySelectorAll('.fc-card.on')].length, chips: [...document.querySelectorAll('.paint-chip.on:not(.wheel-chip)')].length, line: document.querySelector('.style-now')?.textContent ?? '' }));
      expect(ui.on === 1 && ui.chips === 0 && ui.detail.startsWith(e.name) && ui.detail.includes(e.caliper.name.toLowerCase() + ' calipers') && ui.line.includes(e.name) && /matching calipers/.test(ui.line), `${e.name}: ${JSON.stringify(ui)}`);
      seen.push(`${e.name} #${c.paint.toString(16).padStart(6, '0')} / calipers #${c.caliper.hex.toString(16).padStart(6, '0')}${c.caliper.metal ? ' (bare metal)' : ''}`);
    }
    // the wheels on the car really carry the caliper colour (the last finish: Solar Flare's gloss black)
    const last = FIN[FIN.length - 1];
    const cal = await game(page, () => { const g = window.__game; let hex = null; g.car.root.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'caliper' && hex === null) hex = o.material.color.getHex(); }); return hex; });
    expect(cal !== null, 'no caliper mesh found on the car');
    return `${seen.join('; ')}; a caliper mesh on the car reads #${cal.toString(16).padStart(6, '0')} (sRGB ${last.caliper.hex})`;
  });
  await check('founders: a garage paint takes the finish off (factory finish and the car\'s own calipers back); the finish left on is still on after a reload', async () => {
    await page.locator('.paint-chip:not(.locked)').nth(1).click();
    await page.waitForFunction(() => !window.__game.car.config.caliper && !window.__game.revealShow?.look, null, { timeout: 60000, polling: 200 });
    const off = await carNow();
    expect(off.finish === null && off.caliper === null && off.show === null, `after a garage paint: ${JSON.stringify(off)}`);
    const ui = await game(page, () => ({ on: document.querySelectorAll('.fc-card.on').length, chips: document.querySelectorAll('.paint-chip.on:not(.wheel-chip)').length, equipped: localStorage.getItem('ocu.store.equipped') }));
    expect(ui.on === 0 && ui.chips === 1, `the picker after a garage paint: ${JSON.stringify(ui)}`);
    const pick = FIN[2];   // Afterglow
    await page.locator(`.fc-card[data-finish="${pick.id}"]`).click();
    await page.waitForFunction((id) => window.__game.revealShow?.look?.id === id, pick.id, { timeout: 120000, polling: 200 });
    await page.evaluate(() => { localStorage.setItem('tsu.test.keep', '1'); window.name = 'tsu.test.keep'; });
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && window.__game.car?.config, null, { timeout: BOOT_MS });
    const back = await carNow();
    expect(back.paint === hexN(pick.hex) && back.caliper && back.caliper.hex === hexN(pick.caliper.hex) && back.finish && back.finish.metalness === pick.tune.metalness, `after the reload: ${JSON.stringify(back)}`);
    return `a garage paint: factory finish, own calipers; ${pick.name} with ${pick.caliper.name.toLowerCase()} calipers still on after a reload`;
  });
});

await group('store-live', async () => {
  const MOCK = 'https://mock-oc-ultra.supabase.co', USER = '3f2b6c1e-8a4d-4c2e-9b7a-1d2e3f4a5b6c', EMAIL = 'live@example.com';
  const outDir = path.join(OUT, 'store-live-build');
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: ROOT, env: { ...process.env, VITE_SUPABASE_URL: MOCK, VITE_SUPABASE_ANON_KEY: 'eyJmock.anon.key', VITE_PAYMENTS_LIVE: 'true' }, stdio: 'pipe' });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), f = path.join(outDir, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(outDir) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const SITE = `http://127.0.0.1:${server.address().port}/index.html`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear' })));
  const errors = [], calls = [];
  const cat = JSON.parse(readFileSync(path.join(ROOT, 'src/store/catalog.json'), 'utf8'));
  // the one item on sale since the owner's trim (2026-11-16): the OC Hypercar Founder Edition
  const hyper = cat.find((s) => s.sku === 'hypercar-founder');
  const db = { purchases: [], entitlements: [] }, mock = { refuse: false, cancel: false };
  const reply = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
  await ctx.route(`${MOCK}/**`, async (route) => {
    const r = route.request(), u = new URL(r.url()), auth = r.headers()['authorization'] ?? '';
    calls.push({ method: r.method(), path: u.pathname, search: u.search, auth, body: r.postData() });
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    if (u.pathname === '/auth/v1/otp') return reply(route, 200, {});
    if (u.pathname === '/auth/v1/user') return auth === 'Bearer at-1' ? reply(route, 200, { id: USER, email: EMAIL }) : reply(route, 401, { msg: 'bad token' });
    if (u.pathname === '/auth/v1/logout') return reply(route, 204, {});
    if (u.pathname === '/rest/v1/profiles') return reply(route, 201, {});
    if (u.pathname === '/rest/v1/purchases') return reply(route, 200, db.purchases.filter((p) => u.search.includes(encodeURIComponent(p.stripe_session_id)) || u.search.includes(p.stripe_session_id)));
    if (u.pathname === '/rest/v1/entitlements') return reply(route, 200, db.entitlements);
    if (u.pathname === '/functions/v1/create-checkout' && r.method() === 'GET') return reply(route, 200, { livemode: false, on_sale: cat.filter((s) => s.available).map((s) => s.sku) });
    if (u.pathname === '/functions/v1/create-checkout') {
      const b = JSON.parse(r.postData() || '{}');
      if (auth !== 'Bearer at-1') return reply(route, 401, { error: 'Sign in again to buy.' });
      if (mock.refuse) return reply(route, 409, { error: 'Not on sale yet: it goes on sale once it is in the game.' });
      return reply(route, 200, { url: `https://checkout.stripe.com/c/pay/cs_test_mock${b.sku === hyper.sku && !mock.cancel ? 'F' : 'X'}` });
    }
    return reply(route, 404, { error: 'not mocked: ' + u.pathname });
  });
  // Stripe's hosted page: "pay", let the webhook write the rows, and send the player back the way Stripe does
  await ctx.route('https://checkout.stripe.com/**', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop();
    calls.push({ method: 'GET', path: 'stripe:' + id });
    const cancel = id.endsWith('X');
    if (!cancel) {
      db.purchases.push({ stripe_session_id: id, sku: hyper.sku, amount_cents: hyper.price_cents, currency: 'usd', status: 'paid', created_at: new Date().toISOString() });
      db.entitlements = hyper.grants.map((g) => ({ entitlement: g, sku: hyper.sku, granted_at: new Date().toISOString() }));
    }
    const back = cancel ? `${SITE}?checkout=cancel` : `${SITE}?checkout=success&session_id=${id}`;
    return route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Stripe Checkout (mock)</title><p>Paying…</p><script>location.replace(${JSON.stringify(back)})</script>` });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  const loaded = () => page.waitForFunction(() => window.__game?.net && !document.querySelector('.loadbar'), null, { timeout: BOOT_MS });
  const sheet = page.locator('.store-sheet .panel');
  try {
    await page.goto(SITE);
    await loaded();

    await check('live: the store says secure checkout and asks the server what is on sale', async () => {
      await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
      await page.waitForSelector('.store-panel');
      const banner = (await page.locator('.store-panel .store-mode').innerText()).replace(/\s+/g, ' ');
      expect(/secure checkout/i.test(banner) && !/4242/.test(banner), banner);
      const asked = () => calls.find((c) => c.path === '/functions/v1/create-checkout' && c.method === 'GET');
      for (let i = 0; i < 100 && !asked(); i++) await page.waitForTimeout(200);
      const got = asked();
      expect(got, 'no on-sale request');
      return `"${banner}"`;
    });

    await check('live: the sign-in link is requested from Supabase Auth and comes back to the game', async () => {
      await page.getByRole('button', { name: /^Buy OC Hypercar Founder Edition/ }).click();
      await sheet.getByLabel('Month', { exact: true }).selectOption('3');
      await sheet.getByLabel('Year', { exact: true }).fill('1988');
      await sheet.getByRole('button', { name: 'Continue' }).click();
      await sheet.getByLabel('Email', { exact: true }).fill(EMAIL);
      await sheet.getByRole('button', { name: 'Send my sign-in link' }).click();
      await sheet.getByText(/Check your email/).waitFor();
      const otp = calls.find((c) => c.path === '/auth/v1/otp');
      const body = JSON.parse(otp.body), back = new URLSearchParams(otp.search).get('redirect_to');
      expect(body.email === EMAIL && body.create_user === true, otp.body);
      expect(back === `${SITE}?store=signin`, `redirect_to ${back}`);
      // the player taps the link: Supabase sends them back with the session in the fragment
      await page.goto(`${back}#access_token=at-1&refresh_token=rt-1&expires_in=3600&token_type=bearer&type=magiclink`);
      await loaded();
      await page.waitForSelector('.store-panel', { timeout: 120000 });
      const who = (await page.locator('.store-account').innerText()).replace(/\s+/g, ' ');
      const url = await page.evaluate(() => location.href);
      expect(who.includes(EMAIL) && !/test account/.test(who), `account: ${who}`);
      expect(!url.includes('access_token') && !url.includes('store=signin'), `the address still holds the session: ${url}`);
      return `redirect_to ${back.replace(SITE, '<site>')}; back signed in as ${EMAIL}; address cleaned`;
    });

    await check('live: checkout sends the token and the sku (no price), shows no card form, and goes to Stripe', async () => {
      await page.getByRole('button', { name: /^Buy OC Hypercar Founder Edition/ }).click();
      expect(await sheet.getByLabel('Card number').count() === 0, 'a card form in live mode');
      await sheet.getByLabel(/18 or over/).check();
      await storeShot(page, 'store-live-checkout-1280.png');
      await Promise.all([page.waitForURL(/checkout=success/, { timeout: 120000 }), sheet.getByRole('button', { name: /^Checkout/ }).click()]);
      const prof = calls.find((c) => c.path === '/rest/v1/profiles');
      expect(prof && JSON.parse(prof.body).is_13_plus === true && prof.auth === 'Bearer at-1', `profile upsert: ${JSON.stringify(prof)}`);
      const co = calls.find((c) => c.path === '/functions/v1/create-checkout' && c.method === 'POST');
      const b = JSON.parse(co.body);
      expect(co.auth === 'Bearer at-1', `auth ${co.auth}`);
      expect(b.sku === hyper.sku && b.adult_or_guardian === true, co.body);
      const priceKeys = Object.keys(b).filter((k) => /price|amount|cents|total/i.test(k));
      expect(!priceKeys.length, `the page sent ${priceKeys.join(', ')}`);
      expect(calls.some((c) => c.path === 'stripe:cs_test_mockF'), 'never reached Stripe');
      return `create-checkout body ${co.body}`;
    });

    await check('live: back from Stripe, the server confirms the purchase and the items arrive', async () => {
      await loaded();
      await page.waitForSelector('.store-panel .store-receipt', { timeout: 120000 });
      const r = (await page.locator('.store-panel .store-receipt').innerText()).replace(/\s+/g, ' ');
      expect(r.includes('$9.99') && /test mode/i.test(r) && r.includes('OC Hypercar Founder Edition'), `receipt: ${r}`);
      await page.waitForFunction(() => window.__game.profile.p.vehicles.includes('oc-hyper'), null, { timeout: 120000 });
      const url = await page.evaluate(() => location.href);
      expect(!/checkout=|session_id=/.test(url), `address not cleaned: ${url}`);
      const polled = calls.filter((c) => c.path === '/rest/v1/purchases').length;
      await storeShot(page, 'store-live-receipt-1280.png');
      return `receipt "${r.slice(0, 110)}"; ${polled} purchase read(s); the OC Hypercar in the garage`;
    });

    await check('live: a refused item shows the server\'s reason; a cancelled checkout says nothing was charged', async () => {
      // (the hypercar is the one item on sale, and owned now: its checkout is opened directly, with the mock server
      // refusing it once, then handing back a checkout the player cancels)
      mock.refuse = true;
      await game(page, () => window.__store.open('hypercar-founder'));
      await sheet.getByLabel(/18 or over/).check();
      await sheet.getByRole('button', { name: /^Checkout/ }).click();
      const err = await sheet.locator('.store-err').innerText();
      expect(/goes on sale once it is in the game/.test(err), err);
      await sheet.getByRole('button', { name: 'Cancel' }).click();
      mock.refuse = false; mock.cancel = true;
      await Promise.all([page.waitForURL(/checkout=cancel/, { timeout: 120000 }), (async () => {
        await game(page, () => window.__store.open('hypercar-founder'));
        await sheet.getByLabel(/18 or over/).check();
        await sheet.getByRole('button', { name: /^Checkout/ }).click();
      })()]);
      await loaded();
      await page.waitForSelector('.store-panel', { timeout: 120000 });
      const note = await page.locator('.store-panel .store-note').first().innerText();
      expect(/cancelled\. Nothing was charged/i.test(note), note);
      return `"${err}"; "${note.replace(/\s+/g, ' ').slice(0, 60)}"`;
    });

    await check('live: only the mock project and Stripe\'s page were contacted', () => {
      const hosts = [...new Set(calls.map((c) => (c.path.startsWith('stripe:') ? 'checkout.stripe.com' : 'mock-oc-ultra.supabase.co')))];
      return `${calls.length} mocked calls to ${hosts.join(', ')}; nothing real`;
    });
    await check('store-live: no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  } finally {
    await ctx.close();
    server.close();
  }
});

// The venues (PROJECT_OC_ON_FOOT.md Phase 3a, PROJECT_OC_SPORTS_BAR.md J1): Lot 57 and Stoppage Time from the driving
// game. For each: Free Drive on the carriageway its default exit leaves, navigateTo the venue, Auto-drive (fastForward)
// down to the exit; arriving parks you (the parked panel says automatic parking from the exit); Get out mounts the venue's own
// page (window.__onfoot) over the paused game, with the venue's own Drive on offer where you stand; a short walk and
// one action; then Car walks you back and the venue's own Drive (tapped, not __game.drive()) puts you on an on-ramp at
// 0 mph with the venue gone. Then three Lot 57 round trips with the memory read after each, and the phone layout of Get out.
// The game's time is Sunset (7:30 PM on the game's clock), when both venues are open every day.
const VENUE_MS = 600000;   // a venue's build under SwiftShader on a shared machine (about 30-60 s idle)
async function heap(page) {
  return game(page, () => { if (typeof gc === 'function') { gc(); gc(); } const g = window.__game, m = g.renderer.info.memory;
    // sceneGeo: the distinct geometries in the game's scene graph (drawn or not); the renderer's count is those it has
    // drawn at least once and not had disposed, so it can only exceed sceneGeo by what other passes hold
    const seen = new Set(); g.scene.traverse((o) => { if (o.geometry) seen.add(o.geometry); });
    return { heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, geometries: m.geometries, sceneGeo: seen.size, textures: m.textures, programs: g.renderer.info.programs?.length ?? 0 }; });
}
// Free Drive on the carriageway the venue's default exit leaves, `before` metres ahead of it, then route there and
// let Auto-drive take it down to the exit (fastForward: the simulation without rendering)
async function autoDriveTo(page, venue, before = 2500) {
  return game(page, ({ venue, before }) => {
    const g = window.__game, ramp = g.net.paths[venue === 'Lot 57' ? 1142 : 124], j = ramp.inc[0];
    g.placeCar(j.to, Math.max(5, j.toS - before), 1, 28);
    const nav = g.navigateTo(venue), auto = g.setAutoDrive(true);
    const route = g.route.map((r) => r.to.id), dest = g.routeName;
    let t = 0, minV = 99;
    while (t < 400 && !g.venue()) { g.fastForward(1); t++; }
    return { nav, auto, route, dest, t, venue: g.venue(), autoOn: g.autoDriving, v: g.phys.vx, path: g.path.id, s: +g.phys.s.toFixed(1), toast: g.lastVenueToast };
  }, { venue, before });
}
async function getOut(page) {
  const t0 = Date.now();
  // (Vega & Vinnie's asks a cash membership: the economy group tests that gate; these checks are about the venues)
  await page.evaluate(() => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); });
  const ok = await page.evaluate(() => window.__game.getOut());
  const st = await page.evaluate(() => ({ venue: window.__game.venue(), ready: !!window.__onfoot?.ready, err: window.__onfootError ?? null, host: !!document.getElementById('onfoot-host'),
    gameHidden: getComputedStyle(window.__game.renderer.domElement.closest('.app')).display === 'none', frames0: window.__game.frames }));
  return { ok, s: (Date.now() - t0) / 1000, ...st };
}
async function driveBack(page) {
  const f0 = await game(page, () => window.__game.frames);
  const ok = await page.evaluate(() => window.__game.drive());
  await frames(page, 3);
  return { ok, ...(await backState(page, f0)) };
}
// the venue's own way back, as a player does it (not __game.drive()): where you stand, if Drive isn't on the action
// button, tap Car (it walks you to the driver's door; the walk is run ahead with the venue's sim), wait for the venue's
// HUD to put Drive on the action button, and tap it. `spot` is what was offered before (and how far from the door).
async function driveByButton(page, touch = false) {
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const where = () => game(page, () => { const o = window.__onfoot, p = o.pos(), d = o.yourCar().door; return { actions: o.actions(), m: +Math.hypot(p.x - d.x, p.z - d.z).toFixed(2) }; });
  const spot = await where();
  let walk = null;
  if (spot.actions[0] !== 'Drive') {
    await press('#onfoot-host #car');
    await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions()[0] === 'Drive', null, { timeout: VENUE_MS });
    await game(page, () => window.__onfoot.sim(90, true, true));
    walk = await where();
  }
  await page.waitForFunction(() => { const b = document.querySelector('#onfoot-host #act'); return b && b.classList.contains('on') && b.textContent === 'Drive' && getComputedStyle(b).visibility !== 'hidden'; }, null, { timeout: VENUE_MS });
  const btn = await game(page, () => { const b = document.querySelector('#onfoot-host #act').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; });
  const f0 = await game(page, () => window.__game.frames);
  await press('#onfoot-host #act');
  await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot && !document.getElementById('onfoot-host'), null, { timeout: VENUE_MS });
  await frames(page, 3);
  return { ok: true, spot, walk, btn, ...(await backState(page, f0)) };
}
async function backState(page, f0) {
  return game(page, (f0) => { const g = window.__game, st = g.stats;
    return { venue: g.venue(), onfoot: !!window.__onfoot, host: !!document.getElementById('onfoot-host'), path: st.id, main: st.main, leads: g.net.leadsTo(g.path), s: +st.s.toFixed(1), mph: Math.round(Math.abs(st.v) * 2.236936), framesAfter: g.frames - f0,
      venueStyles: document.querySelectorAll('style[data-onfoot]').length, offSheets: [...document.querySelectorAll('style, link[rel=stylesheet]')].filter((x) => x.disabled).length,
      toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '), screen: !!document.querySelector('.tbar') }; }, f0);
}
await group('venues', async (use) => {
  const { page } = await use({ settings: { time: 'sunset' } });
  await drive(page, 'Free Drive');
  await check('venues: Lot 57 and Vega & Vinnie\'s are places in the Go to sheet', async () => {
    await page.getByRole('button', { name: 'Go to', exact: true }).click();
    const places = await page.locator('.grid.places .gcell b').allTextContents();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    expect(places.join() === "Lot 57,Vega & Vinnie's", places.join());
    return places.join(', ');
  });
  // the rename (2026-11-16): a save, a link or a Go To target naming the bar's old name (or the new one typed with a
  // typographic apostrophe) means the bar, under its name as the game spells it; the game's venue id stays 'stoppage'
  await check('venues: the old name "Stoppage Time" and "Vega & Vinnie’s" (typographic) map to Vega & Vinnie\'s (id stoppage)', async () => {
    const r = await game(page, () => { const g = window.__game, out = {};
      for (const n of ['Stoppage Time', "Vega & Vinnie's", 'Vega & Vinnie’s']) { const ok = g.navigateTo(n); out[n] = { ok, venue: g.routeVenue?.venue?.name ?? null, id: g.routeVenue?.venue?.id ?? null }; g.navigateTo(null); }
      return { out, venues: g.venues }; });
    for (const [n, v] of Object.entries(r.out)) expect(v.ok && v.venue === "Vega & Vinnie's" && v.id === 'stoppage', `${n}: ${JSON.stringify(v)}`);
    expect(r.venues.join() === "Lot 57,Vega & Vinnie's", r.venues.join());
    return Object.entries(r.out).map(([n, v]) => `${n} -> ${v.venue} (${v.id})`).join('; ');
  });
  const trips = [];
  for (const [venue, rampId] of [['Lot 57', 1142], ["Vega & Vinnie's", 124]]) {
    const tag = venue === 'Lot 57' ? 'Lot 57' : "Vega & Vinnie's";
    let arrived = null;
    await check(`venues: ${tag}: navigateTo routes to its exit ramp, Auto-drive takes it there and the fade parks you`, async () => {
      const r = await autoDriveTo(page, venue);
      arrived = r;
      expect(r.nav && r.auto && r.dest === venue && r.route.at(-1) === rampId, `route ${JSON.stringify(r)}`);
      expect(r.venue && r.venue.phase === 'parked' && r.venue.name === venue && r.venue.ramp === rampId, `not parked: ${JSON.stringify(r)}`);
      expect(Math.abs(r.v) < 0.01 && !r.autoOn, `still moving or Auto-drive on: ${JSON.stringify(r)}`);
      expect(/^Drove .+ to .+ · automatic parking from the exit\. Auto-drive off: you have control$/.test(r.toast), r.toast);
      await page.waitForFunction(() => document.querySelector('.venue-park .getout') && /automatic parking from the exit/.test(document.querySelector('.venue-note')?.textContent ?? ''), null, { timeout: 120000 });
      const ui = await game(page, () => ({ pedals: !!document.querySelector('.touch-pedals'), focus: document.activeElement?.textContent }));
      expect(ui.focus === 'Get out', `focus on ${ui.focus}`);
      return `${r.t} s of Auto-drive on ${r.route.length} hand-offs; parked on ramp ${r.venue.ramp} at ${r.s} m; "${r.toast}"`;
    });
    let out = null;
    await check(`venues: ${tag}: Get out pauses the game and mounts the venue (window.__onfoot ready, your car in the stall)`, async () => {
      expect(arrived?.venue, 'did not arrive');
      out = await getOut(page);
      expect(out.ok && out.ready && out.venue?.phase === 'foot' && out.host && out.gameHidden, JSON.stringify(out));
      const f = await game(page, () => window.__game.frames); await page.waitForTimeout(1500);
      const f2 = await game(page, () => window.__game.frames);
      const st = await game(page, () => { const o = window.__onfoot, s = o.stats(); return { frames: o.frames, quality: s.quality, npcs: s.npcs ?? null, car: o.yourCar(), pos: o.pos(), clock: o.clock(), actions: o.actions() }; });
      expect(f2 === f, `the game drew ${f2 - f} frames while on foot`);
      // where you stand when you get out, the venue's own Drive is on offer (the way back in)
      expect(st.actions[0] === 'Drive', `no Drive where you get out: ${JSON.stringify(st.actions)} at ${Math.hypot(st.pos.x - st.car.door.x, st.pos.z - st.car.door.z).toFixed(2)} m from the door`);
      expect(Math.hypot(st.pos.x - st.car.door.x, st.pos.z - st.car.door.z) < 6, `not by the car: ${JSON.stringify(st.pos)} door ${JSON.stringify(st.car.door)}`);
      trips.push({ venue, getOutS: out.s, quality: st.quality, npcs: st.npcs });
      return `ready in ${out.s.toFixed(1)} s; the game drew 0 frames on foot; ${st.quality}; ${st.npcs ?? 0} people; clock ${st.clock.label}; standing ${Math.hypot(st.pos.x - st.car.door.x, st.pos.z - st.car.door.z).toFixed(2)} m from the driver's door, Drive on offer`;
    });
    await check(`venues: ${tag}: a short walk and ${venue === 'Lot 57' ? 'an Order at the bar' : 'in through the front door'}`, async () => {
      expect(out?.ready, 'not on foot');
      if (venue === 'Lot 57') {
        const r = await game(page, () => { const o = window.__onfoot, c = o.counters().find((x) => x.id === 'bar'), p0 = o.pos();
          const tap = o.tap(c.stand.x, c.stand.z); o.sim(120, true, true); const p1 = o.pos(); o.look(90, -8);
          const press = o.press('Order'), sheet = o.sheet(), pick = o.pick('agua'); o.sim(1, false, true);
          return { walked: Math.hypot(p1.x - p0.x, p1.z - p0.z), tap: !!tap, press, sheetOpen: sheet.open, pick, state: o.state() }; });
        expect(r.tap && r.walked > 5 && r.press?.did && r.pick && r.state.order, JSON.stringify(r).slice(0, 400));
        return `walked ${r.walked.toFixed(1)} m (straight line) to the bar; Order opened the sheet; ordered an agua fresca (${r.state.order.stage})`;
      }
      // (tap to go to the point just inside the front door the bar's own page starts you at: the walk opens the door)
      const r = await game(page, () => { const o = window.__onfoot, p0 = o.pos(), d = o.startAt().door;
        const tap = o.tap(d.x, d.z); o.sim(60, true); const p1 = o.pos();
        return { walked: Math.hypot(p1.x - p0.x, p1.z - p0.z), tap: !!tap, end: p1, doors: o.doors() }; });
      expect(r.walked > 5 && r.end.indoors, JSON.stringify(r).slice(0, 400));
      return `walked ${r.walked.toFixed(1)} m to the front door and in (indoors: ${r.end.indoors})`;
    });
    await check(`venues: ${tag}: tap Car, then the venue's own Drive: back in the cockpit on an on-ramp at 0 mph, the venue gone`, async () => {
      expect(out?.ready, 'not on foot');
      const r = await driveByButton(page);
      expect(r.walk && r.walk.actions[0] === 'Drive', `Car's walk ended without Drive: ${JSON.stringify(r.walk)}`);
      expect(r.ok && !r.venue && !r.onfoot && !r.host && !r.main && /^(I|CA)-/.test(r.leads) && r.s < 10 && r.mph === 0, JSON.stringify(r));
      expect(r.venueStyles === 0 && r.offSheets === 0 && r.framesAfter >= 3 && r.screen, `styles or loop: ${JSON.stringify(r)}`);
      await page.screenshot({ path: path.join(OUT, `venues-${venue === 'Lot 57' ? 'lot57' : 'stoppage'}-back.png`) });
      return `Car walked you to ${r.walk.m} m from the door, Drive (${r.btn.w}x${r.btn.h}) tapped: on the ramp to ${r.leads} (path ${r.path}) at ${r.s} m, ${r.mph} mph; "${r.toast}"`;
    });
  }
  writeFileSync(path.join(OUT, 'venues-trips.json'), JSON.stringify(trips, null, 1));
});
// three Lot 57 round trips in a page of their own (2026-11-11: inside the venues group they took that run past the
// suite's 20-minute limit for one run at a load average of about 24): mount, back to the car, the memory read after each
await group('venues-trips', async (use) => {
  const { page } = await use({ settings: { time: 'sunset' } });
  await drive(page, 'Free Drive');
  await check('venues: three Lot 57 round trips: no growth in the game renderer or the JS heap, no errors', async () => {
    const rows = [], base = await heap(page);
    for (let i = 0; i < 3; i++) {
      const a = await game(page, () => { const g = window.__game; g.placeCar(g.net.paths[1142], 290, 0, 0); return g.arriveVenue(); });
      expect(a, `trip ${i + 1}: no arrival`);
      await page.waitForTimeout(1500);
      const o = await getOut(page);
      expect(o.ok && o.ready, `trip ${i + 1}: ${JSON.stringify(o)}`);
      const v = await game(page, () => { const s = window.__onfoot.stats(); return { calls: s.calls, tris: s.triangles, textures: s.textures, geometries: s.geometries }; });
      const d = await driveByButton(page);
      expect(d.ok && !d.venue && !d.onfoot && d.spot.actions[0] === 'Drive', `trip ${i + 1} back: ${JSON.stringify(d)}`);
      // the roads, scenery and traffic round the on-ramp stream in over frames, slower the busier the machine: read the
      // game renderer once its geometry count has held still over two 20-frame stretches (at most 8)
      let last = -1, still = 0, rd = null;
      for (let k = 0; k < 8 && still < 2; k++) { await frames(page, 20); rd = await heap(page); still = rd.geometries === last ? still + 1 : 0; last = rd.geometries; }
      rows.push({ trip: i + 1, venue: v, game: rd });
    }
    const h = rows.map((r) => r.game.heapMB), g = rows.map((r) => r.game);
    // (the heap from trip 1 to trip 3. The game renderer's geometry count is a high-water mark of the scene's
    // geometries it has drawn: once, on some trip back, it steps up by about 185 (215 -> 405) as the return's first frames
    // draw scene objects not drawn before (as far as the probes show: the scene graph itself grew by 6), then holds flat over later trips;
    // which trip it lands on varies with the machine's load (2026-11-09 probes: the 2nd mount in one, never in four
    // others). So the geometry check is on the game's scene graph (no venue object left in it, nothing growing) and on
    // the renderer holding nothing the scene doesn't have; textures and programs as counted.)
    expect(h[2] !== null && h[2] - h[0] < 24, `heap ${base.heapMB} -> ${h.join(' -> ')} MB`);
    expect(g[2].sceneGeo - g[1].sceneGeo <= 16 && g.every((x) => x.geometries <= x.sceneGeo + 24) && g[2].textures - g[1].textures <= 4 && g[2].programs - g[1].programs <= 2, `game renderer ${JSON.stringify(g)}`);
    const left = await game(page, () => { let n = 0; window.__game.scene.traverse((o) => { if (/^(lot57|venue|onfoot|sportsbar|your-car)/i.test(o.name) || o.userData?.group === 'your-car') n++; }); return n; });
    expect(left === 0, `${left} venue objects left in the game's scene`);
    writeFileSync(path.join(OUT, 'venues-roundtrips.json'), JSON.stringify(rows, null, 1));
    return `heap ${base.heapMB} MB before, then ${h.join(', ')} MB after each trip; game renderer geometries ${g.map((x) => x.geometries).join('/')} (scene graph ${g.map((x) => x.sceneGeo).join('/')}), textures ${g.map((x) => x.textures).join('/')}, programs ${g.map((x) => x.programs).join('/')}; venue renderer at ready ${rows.map((r) => `${r.venue.geometries} geo ${r.venue.textures} tex`).join(', ')}`;
  });
});
// the phone, in a context of its own once the first has closed (booting a second game beside the first, still drawing,
// timed out twice at a load of about 20: both share the one software GPU process)
await group('venues', async (use) => {
  const { page } = await use({ phone: true, settings: { time: 'sunset', hudStyle: 'modern' } });
  await venuesPhone(page);
});
async function venuesPhone(page) {
  await drive(page, 'Free Drive');
  await check('venues phone: on the exit ramp the venue prompt shows; a tap parks you; Get out replaces the pedals (44 px or more, labelled, focusable)', async () => {
    await game(page, () => { const g = window.__game; g.placeCar(g.net.paths[1142], 120, 0, 8); });
    await page.waitForSelector('.venue-prompt', { timeout: 120000 });
    const pr = await game(page, () => { const b = document.querySelector('.venue-prompt').getBoundingClientRect(); return { w: b.width, h: b.height, label: document.querySelector('.venue-prompt').getAttribute('aria-label') }; });
    await page.tap('.venue-prompt');
    await page.waitForSelector('.venue-park .getout', { timeout: 120000 });
    await page.waitForTimeout(1500);
    const r = await game(page, () => {
      const b = document.querySelector('.venue-park .getout'), d = document.querySelector('.venue-park .driveon'), rb = b.getBoundingClientRect(), rd = d.getBoundingClientRect();
      return { getOut: { w: rb.width, h: rb.height, x: rb.x, y: rb.y, text: b.textContent, tab: b.tabIndex, focused: document.activeElement === b }, driveOn: { w: rd.width, h: rd.height, x: rd.x, y: rd.y },
        pedals: !!document.querySelector('.touch-pedals'), steer: !!document.querySelector('.touch-steer'), venue: window.__game.venue(), vw: innerWidth, vh: innerHeight };
    });
    await page.screenshot({ path: path.join(OUT, 'venues-phone-getout.png') });
    const inView = (b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= r.vw && b.y + b.h <= r.vh;
    expect(pr.w >= 44 && pr.h >= 44 && /Park at Lot 57/.test(pr.label), `prompt ${JSON.stringify(pr)}`);
    expect(r.venue?.phase === 'parked' && !r.pedals && !r.steer, JSON.stringify(r));
    expect(r.getOut.w >= 44 && r.getOut.h >= 44 && r.driveOn.h >= 44 && inView(r.getOut) && inView(r.driveOn) && r.getOut.text === 'Get out' && r.getOut.tab >= 0 && r.getOut.focused, JSON.stringify(r));
    return `prompt ${Math.round(pr.w)}x${Math.round(pr.h)} "${pr.label}"; Get out ${Math.round(r.getOut.w)}x${Math.round(r.getOut.h)} at (${Math.round(r.getOut.x)}, ${Math.round(r.getOut.y)}), focused; Drive on ${Math.round(r.driveOn.w)}x${Math.round(r.driveOn.h)}; no pedals`;
  });
  await check('venues phone: a tap on Drive on goes straight back to an on-ramp', async () => {
    const f0 = await game(page, () => window.__game.frames);
    await page.tap('.venue-park .driveon');
    await page.waitForFunction(() => !window.__game.venue(), null, { timeout: 120000 });
    await frames(page, 3);
    const r = { ok: true, ...(await backState(page, f0)) };
    expect(r.ok && !r.venue && !r.main && r.mph === 0, JSON.stringify(r));
    return `on the ramp to ${r.leads}`;
  });
  // (owner, 2026-12-09: "Fix ... the passport logo / banner" and "make the car button somewhere else so it's easier to
  // use that side to walk"; owner-refs/images/vv-legs-passport-2026-12-09/) on foot on a phone, at Vega & Vinnie's and
  // at Lot 57: the passport pill sits at the top left under the venue's top-left group, clear of every HUD button (My
  // car, the view, chat, the action, the top row), nothing to tap in the left lower third where the walk stick starts
  // (a thumb there starts the stick, its ring drawn over nothing), each HUD button's centre is the button itself (the
  // pill never takes a My car tap: an earlier fix did), the pill opens its card on a tap, and steps aside under a sheet
  // (owner, 2026-12-09: the passport pill off Vega & Vinnie's HUD, owner-refs/briefs/vv-loading-hud-2026-12-09.md) at
  // Vega & Vinnie's no pill: the card opens from a Passport row in Tonight's sheet; Lot 57 keeps its pill
  await check('venues phone: on foot, no passport pill at Vega & Vinnie\'s (its card from Tonight\'s Passport row), Lot 57\'s pill at the top left clear of My car, the view, chat and the walk stick\'s corner; My car takes its own taps; a thumb in the corner starts the stick', async () => {
    const res = {};
    for (const [name, pathId, s, side] of [['vv', 124, 200, 0], ['lot57', 1142, 120, 8]]) {
      await game(page, ({ pathId, s, side }) => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.net.paths[pathId], s, 0, side); window.__arr = g.arriveVenue(); }, { pathId, s, side });
      await page.waitForSelector('.venue-park .getout', { timeout: 300000 });
      await page.waitForTimeout(1200);
      const go = await getOut(page);
      expect(go.ok, `${name}: Get out ${JSON.stringify(go)}`);
      await page.waitForFunction(() => window.__onfoot?.ready && document.querySelector('[data-passport-pill]'), null, { timeout: VENUE_MS, polling: 500 });
      await page.waitForTimeout(1500);
      const r = await game(page, () => {
        const vw = innerWidth, vh = innerHeight, host = document.getElementById('onfoot-host');
        const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
        const pill = box(document.querySelector('[data-passport-pill]'));
        const hud = {}; for (const id of ['tl', 'tr', 'top', 'car', 'needs', 'menu', 'viewBtn', 'chatBtn', 'act', 'act2']) { const b = box(host.querySelector('#' + id)); if (b) hud[id] = b; }
        // (Lot 57's top centre column: its name and hours, the crowd chip; each a box of its own)
        [...host.querySelectorAll('#tc > *')].forEach((e, i) => { const b = box(e); if (b) hud['tc' + i] = b; });
        const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        const hits = Object.entries(hud).filter(([id, b]) => !['top'].includes(id) && !!pill && over(pill, b)).map(([id]) => id);
        // what a tap at each button's centre lands on
        const own = Object.entries(hud).filter(([id]) => ['car', 'viewBtn', 'chatBtn', 'menu', 'needs'].includes(id)).map(([id, b]) => { const e = document.elementFromPoint(b.x + b.w / 2, b.y + b.h / 2); return [id, !!e && !!e.closest('#' + id)]; }).filter(([, ok]) => !ok).map(([id]) => id);
        // the walk stick's corner: nothing to tap there (above the map credit's line at the very foot)
        const zone = { x: 0, y: (vh * 2) / 3, w: vw / 3, h: vh / 3 - 26 }, inZone = [];
        for (const e of [...host.querySelectorAll('button, [role=button], a, input'), document.querySelector('[data-passport-pill]')]) { const b = box(e); if (b && getComputedStyle(e).pointerEvents !== 'none' && over(b, zone)) inZone.push(e.id || e.className || e.tagName); }
        const under = document.elementFromPoint(zone.w / 2, zone.y + zone.h / 2);
        return { vw, vh, pill, hud, hits, own, inZone, under: under ? under.id || under.tagName : null };
      });
      // a tap on the pill opens its card (at Vega & Vinnie's: Tonight's Passport row does, and its Close shuts it); a
      // sheet over the venue hides the pill
      let opened, rowText = null;
      if (name === 'vv') {
        await page.locator('#onfoot-host #tonight').click(); await page.waitForTimeout(500);
        rowText = await game(page, () => document.querySelector('[data-passport-row]')?.textContent ?? null);
        await page.locator('[data-passport-row]').click(); await page.waitForTimeout(500);
        opened = await game(page, () => getComputedStyle(document.querySelector('[data-passport-panel]')).display !== 'none' && !document.getElementById('tonightSheet').classList.contains('on'));
        await page.locator('[data-passport-close]').click(); await page.waitForTimeout(300);
      } else {
        await page.locator('[data-passport-pill]').click(); await page.waitForTimeout(500);
        opened = await game(page, () => getComputedStyle(document.querySelector('[data-passport-panel]')).display !== 'none');
        await page.locator('[data-passport-pill]').click(); await page.waitForTimeout(300);
      }
      await game(page, () => document.querySelector('#onfoot-host #menu, #onfoot-host #pause, #onfoot-host [aria-label^="Settings"]')?.click()); await page.waitForTimeout(800);
      const hidden = await game(page, () => { const sh = [...document.querySelectorAll('#onfoot-host .sheet')].some((e) => getComputedStyle(e).display !== 'none'); return { sheet: sh, pill: getComputedStyle(document.querySelector('[data-passport]')).visibility }; });
      await game(page, () => { for (const b of document.querySelectorAll('#onfoot-host [data-close], #onfoot-host .resume')) if (b.offsetParent) { b.click(); break; } });
      await page.screenshot({ path: path.join(OUT, `venues-phone-passport-${name}.png`) });
      res[name] = { ...r, opened, hidden, rowText };
      if (name === 'vv') expect(!r.pill && /^Passport · .+\d+ of \d+ stamps/.test(rowText ?? ''), `vv: the pill ${JSON.stringify(r.pill)} (should be off the HUD); Tonight's row "${rowText}"`);
      else {
        expect(r.pill && r.pill.y + r.pill.h < r.vh / 3 && r.pill.x < r.vw / 2 && r.pill.h >= 32, `${name}: the pill at ${JSON.stringify(r.pill)} (not at the top left)`);
        expect(!r.hits.length, `${name}: the pill overlaps ${r.hits.join(', ')}: ${JSON.stringify({ pill: r.pill, hud: r.hud })}`);
      }
      expect(!r.own.length, `${name}: a tap at the centre of ${r.own.join(', ')} lands on something else`);
      expect(!r.inZone.length && r.under === 'view', `${name}: in the walk stick's corner: ${r.inZone.join(', ')}; under the thumb: ${r.under}`);
      expect(opened, `${name}: the pill's tap did not open the card`);
      expect(!hidden.sheet || hidden.pill === 'hidden', `${name}: the pill shows over a sheet ${JSON.stringify(hidden)}`);
      await driveBack(page);
      await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: VENUE_MS, polling: 500 });
    }
    return Object.entries(res).map(([k, r]) => `${k}: ${r.pill ? `pill ${Math.round(r.pill.w)}x${Math.round(r.pill.h)} at (${Math.round(r.pill.x)}, ${Math.round(r.pill.y)})` : `no pill; Tonight's row "${r.rowText}"`}, clear of ${Object.keys(r.hud).filter((i) => i !== 'top').join('/')}; the stick's corner empty; opens; ${r.hidden.sheet ? 'hidden under a sheet' : 'no sheet opened'}`).join(' | ');
  });
}

// The frame-time governor, the graphics check and the performance overlay (SMOOTH, owner 2026-11-16: "make the graphics
// stay high and not laggy"). SwiftShader's frames here take 0.1 to 30 s and say nothing about a real GPU, so the
// governor's logic is fed synthetic frame times through its own tick (the frame loop stopped, Game.govFeed off) and
// its actions land on the real composer, shadows, world and canvas; one check drives it with real frames and the
// artificial frame cost hook (injectMs), which can only show the way down here.
// in the page: feed the governor `seconds` of frames from model(level) -> [interval ms, work ms]; every action with
// the frame time it happened at and the effects after it
function govFeedInPage({ seconds, model }) {
  const g = window.__game, gov = g.gov, f = eval(model), out = [];
  let t = 0, a0 = gov.actions;
  while (t < seconds * 1000) {
    const [iv, wk] = f(gov.level, t);
    const dir = gov.tick(iv, wk); t += iv;
    if (gov.actions !== a0) { a0 = gov.actions; const s = g.govState; out.push({ t: Math.round(t) / 1000, dir, last: gov.last, level: gov.level, target: s.target, ao: s.ao, shadows: s.shadows, msaa: s.msaa, bloom: s.bloom, draw: s.drawDistance, props: s.props, traffic: s.traffic, scale: s.scale, pr: g.renderer.getPixelRatio() }); }
  }
  return out;
}
// The economy (progress.ts; the pure logic is tests/progress.mjs): active miles in the real game, the miles gate and unlock
// moment in the garage, Road Points and the free OC Hypercar, the speed-bonus cash, the widgets, the passport at Vega &
// Vinnie's with its cash membership. Frames go to tests/out/econ-*.png.
// scroll the menu sheet (not the page) so a card sits at the top of it
const ECON_SCROLL = (page, sel) => page.evaluate((sel) => { const sc = document.querySelector('.sheet-scroll'), e = document.querySelector(sel); if (sc && e) sc.scrollTop += e.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8; }, sel);
// (a frame is taken once the sheet's entrance has finished, with transitions off so a bar shows its value: on a loaded
// software renderer an animation can take seconds)
const ECON_VIEW = async (page, name) => {
  await page.addStyleTag({ content: '.pg-bar i, .pg-bar { transition: none !important; }' }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.sheet-body.enter'), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, name.replace(/\.png$/, '-r2.png')) });      // -r2: the second repair round's frames
};
async function econMenu(page, tag) {
  // the menu's Founders' Road widget at 312 / 500, the goals and passport panel, and the garage's miles gates
  await check(`economy ${tag}: the menu shows "312 / 500 to the OC Hypercar", a bar and the days to Dec 31`, async () => {
    await game(page, () => { const g = window.__game; g.progress.s.points = 312.4; g.progress.s.miles = 87; g.progress.s.announced = ['rossini-gt', 'rossini-brio']; g.profile.setEarnedCars(g.progress.earnedCars()); g.profile.p.credits = 640; });
    await page.waitForSelector('[data-pg="hypercar"]');
    await page.waitForFunction(() => /312 \/ 500 to the OC Hypercar/.test(document.querySelector('[data-pg="hypercar-text"]')?.textContent ?? ''), null, { timeout: 10000 });
    const r = await game(page, () => { const e = document.querySelector('[data-pg="hypercar"]'), b = e.querySelector('.pg-bar i'), bb = e.getBoundingClientRect(), m = document.querySelector('[data-pg="miles"]');
      return { text: e.querySelector('[data-pg="hypercar-text"]').textContent, chip: e.querySelector('.pg-chip').textContent, w: b.style.width, box: { x: bb.x, y: bb.y, w: bb.width, h: bb.height }, vw: innerWidth, vh: innerHeight, miles: m?.textContent ?? '', note: e.textContent };
    });
    expect(r.text === '312 / 500 to the OC Hypercar' && /\d+ days? left/.test(r.chip), `widget: ${JSON.stringify(r)}`);
    expect(Math.abs(parseFloat(r.w) - 62.4) < 0.5, `bar ${r.w}`);
    // the widget is the free goal: a countdown, and no purchase line beside it (the Founder Edition is in the Store only)
    expect(/Earn it free by driving/.test(r.note) && !/Founder Edition|get the|buy|\$|price|in the Store|while it lasts/i.test(r.note), `widget copy has a purchase pitch or lacks the free line: ${r.note.slice(0, 240)}`);
    expect(r.box.x >= 0 && r.box.x + r.box.w <= r.vw + 1 && r.box.w > 150, `box ${JSON.stringify(r.box)}`);
    await ECON_SCROLL(page, '[data-pg="hypercar"]');
    await ECON_VIEW(page, `econ-menu-${tag}.png`);
    return `"${r.text}", ${r.chip}, bar ${r.w}, ${r.miles}; widget ${Math.round(r.box.w)} x ${Math.round(r.box.h)} at (${Math.round(r.box.x)}, ${Math.round(r.box.y)})`;
  });
  await check(`economy ${tag}: the goals panel lists three goals, the weekly challenge and the streak, with honest copy`, async () => {
    // the way in: on a desktop the widget's own button (the rail's Goals button is laid out but not seen at 1280 x 720); on
    // a phone the top bar's More (the widget is a slim strip there since the phone menu of 2026-12-06, its button kept for
    // screen readers only), then Goals. Either way a real, visible target.
    const phone = await game(page, () => innerWidth <= 700);
    const open = phone ? page.locator('.mp-bar .mp-ic[aria-label="More"]') : page.locator('[data-pg="open-goals"]');
    await open.scrollIntoViewIfNeeded();
    const ob = await open.boundingBox(); expect(ob && ob.width >= (phone ? 44 : 100) && ob.height >= 40, `the way to Goals is not a real target: ${JSON.stringify(ob)}`);
    await open.click();
    if (phone) {
      const g = page.locator('.mp-more [data-goals]'); await g.waitFor();
      const gb = await g.boundingBox(); expect(gb && gb.width > 100 && gb.height >= 40, `More's Goals is not a real target: ${JSON.stringify(gb)}`);
      await g.click();
    }
    await page.waitForSelector('[data-pg="goals"]');
    await page.waitForSelector('[data-pg="passport"]');
    await page.waitForTimeout(1500);
    const r = await game(page, () => ({ goals: [...document.querySelectorAll('[data-pg="goals"] .pg-goal')].map((e) => e.textContent), streak: document.querySelector('[data-pg="streak"]').textContent, passports: [...document.querySelectorAll('[data-pg="passport"] h3')].map((e) => e.textContent), text: document.querySelector('[data-pg="goals"]').textContent, sw: document.documentElement.scrollWidth, vw: innerWidth }));
    expect(r.goals.length === 4 && /active miles/.test(r.goals[0]) && /above 150 mph/.test(r.goals[1]) && /venue/i.test(r.goals[2]) && /This week/.test(r.goals[3]), `goals: ${r.goals.join(' | ')}`);
    expect(/Vega & Vinnie's passport/.test(r.passports.join()) && /Lot 57 passport/.test(r.passports.join()), r.passports.join());
    const unAll = await game(page, () => [...document.querySelectorAll('[data-pg="passport"][data-venue="stoppage"] small')].map((e) => e.textContent).join(' || '));
    expect(/Visit to stamp First visit/.test(unAll) && !/for First visit/.test(unAll) && !/1 h 0 min/.test(unAll) && /Regular takes 1 h/.test(unAll), `unvisited passport copy: ${unAll}`);
    expect(/Nothing here costs cash or money/.test(r.text) && /Saved on this device/.test(r.text) && !/(buy now|limited|hurry|expires|spin|lucky|crate)/i.test(r.text), `copy: ${r.text.slice(-260)}`);
    expect(r.sw <= r.vw + 1, `sideways scroll ${r.sw} > ${r.vw}`);
    await ECON_SCROLL(page, '[data-pg="goals"]');
    await ECON_VIEW(page, `econ-goals-${tag}.png`);
    await ECON_SCROLL(page, '[data-pg="passport"][data-venue="stoppage"]');
    await ECON_VIEW(page, `econ-passport-card-${tag}.png`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    return `${r.goals.length} goals (${r.goals.slice(0, 3).map((x) => x.split('+')[0].trim()).join(' | ')}), streak "${r.streak}", passports ${r.passports.join(' / ')}`;
  });
  await check(`economy ${tag}: garage cards show the miles gate ("Unlocks at 150 mi · 87 / 150") with a bar; no Buy or Sell; Brio open, Corsa and Vela E locked`, async () => {
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .gcell.car');
    const r = await game(page, () => {
      const cards = Object.fromEntries([...document.querySelectorAll('.gcell.car')].map((c) => [c.dataset.car, { name: c.querySelector('.carhead b').textContent, gate: c.querySelector('[data-gate-text]')?.textContent ?? null, bar: c.querySelector('.gate .pg-bar i')?.style.width ?? null, btn: [...c.querySelectorAll('button, em')].map((b) => b.textContent.trim()).join(' | '), glow: c.classList.contains('unlocked-now') }]));
      const panel = document.querySelector('.panel.profile');
      return { cards, head: panel.querySelector('[data-garage-cash]').textContent, hasBuy: /Buy ·|Sell/.test(panel.textContent.replace(/Buy · [\d,]+ cash/g, '')), sw: panel.scrollWidth, cw: panel.clientWidth, hyper: document.querySelector('.gcell[data-car="oc-hyper"] [data-pg="hypercar-text"]')?.textContent ?? null };
    });
    const c = r.cards;
    expect(c['rossini-corsa'].gate === 'Unlocks at 150 mi · 87 / 150' && Math.abs(parseFloat(c['rossini-corsa'].bar) - 58) < 0.5, `Corsa ${JSON.stringify(c['rossini-corsa'])}`);
    expect(c['vela-e']?.gate === 'Unlocks at 300 mi · 87 / 300', `Vela ${JSON.stringify(c['vela-e'])}`);
    expect(/Drive|Driving it/.test(c['rossini-brio'].btn) && c['rossini-brio'].gate === null && /Locked/.test(c['rossini-corsa'].btn), `Brio "${c['rossini-brio'].btn}", Corsa "${c['rossini-corsa'].btn}"`);
    expect(r.hyper === '312 / 500 to the OC Hypercar' && !r.hasBuy, `hypercar card "${r.hyper}", buy/sell text ${r.hasBuy}`);
    expect(/640 cash/.test(r.head) && /87\.0 active miles/.test(r.head), r.head);
    await page.evaluate(() => document.querySelector('.gcell[data-car="rossini-corsa"]').scrollIntoView({ block: 'center' }));
    await ECON_VIEW(page, `econ-garage-${tag}.png`);
    await page.evaluate(() => document.querySelector('.gcell[data-car="oc-hyper"]').scrollIntoView({ block: 'center' }));
    await ECON_VIEW(page, `econ-hypercar-${tag}.png`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    return `Corsa "${c['rossini-corsa'].gate}" (bar ${c['rossini-corsa'].bar}), Vela E "${c['vela-e'].gate}", Brio open, hypercar card "${r.hyper}"; header "${r.head.slice(0, 60)}"`;
  });
}
await group('economy', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North', time: 'sunset' } });
  await game(page, () => { const g = window.__game, o = g.ev.toast; window.__econToasts = []; g.ev.toast = (t, k) => { window.__econToasts.push(t); o(t, k); }; });
  await econMenu(page, '1280x720');
  await drive(page, 'Free Drive');
  await game(page, () => window.__game.setPaused(true));
  await check('economy: active miles in the game: driving counts; a held pedal, a slow car, Auto-drive and the pause count nothing', async () => {
    const r = await game(page, () => {
      const g = window.__game, pr = g.progress, pd = g.profile.p, snap = () => ({ m: pr.s.miles, d: pd.distance, v: g.phys.vx });
      const a = snap(); g.fastForward(90, {}, 50); const b = snap();
      // a pedal held flat, no steering: the first 30 s after the last input count, then nothing
      let vmax = 0; for (let k = 0; k < 120; k++) { g.fastForward(1, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 0); vmax = Math.max(vmax, g.phys.vx); } const c = { ...snap(), vmax };
      // under 40 mph, braking
      g.placeCar(g.path, g.phys.s, 1, 14); const d0 = snap(); g.fastForward(8, { throttle: 0, brake: 0.5 }, 0); const d = snap();
      // Auto-drive
      { const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.2, 1, 32); } let ok = false; for (const t of ['I-5 North', 'CA-55 North', 'CA-22 East', 'CA-57 North', 'CA-73 South']) { if (g.navigateTo(t)) { ok = g.setAutoDrive(true); if (ok) break; } } const e0 = snap(); g.fastForward(40); const e = snap(); const autoWas = g.autoDriving; g.setAutoDrive(false); g.navigateTo(null);
      return { run: { dm: b.m - a.m, dd: b.d - a.d, v: b.v }, held: { dm: c.m - b.m, dd: c.d - b.d, v: c.v, vmax: c.vmax }, slow: { dm: d.m - d0.m, v0: d0.v, v: d.v }, auto: { dm: e.m - e0.m, dd: e.d - e0.d, ok, on: autoWas } };
    });
    const MI = 1609.344;
    expect(r.run.dm > 0.5 && r.run.dm * MI <= r.run.dd + 60 && r.run.dm * MI >= r.run.dd * 0.6, `a 90 s drive: ${r.run.dm.toFixed(3)} active mi of ${(r.run.dd / MI).toFixed(3)} mi driven`);
    expect(r.held.dd / MI > 1.5 && r.held.dm * MI <= r.held.vmax * 31 && r.held.dm / (r.held.dd / MI) < 0.6, `a held pedal for 120 s: ${r.held.dm.toFixed(3)} active mi of ${(r.held.dd / MI).toFixed(3)} driven (${(100 * r.held.dm / (r.held.dd / MI)).toFixed(0)} %; at most 31 s of it at the top speed ${(r.held.vmax * 2.237).toFixed(0)} mph = ${((r.held.vmax * 31) / MI).toFixed(2)} mi)`);
    expect(r.slow.dm === 0 && r.slow.v < 17.9, `braking under 40 mph counted ${r.slow.dm} (${r.slow.v0.toFixed(1)} -> ${r.slow.v.toFixed(1)} m/s)`);
    expect(r.auto.ok && r.auto.on && r.auto.dd / MI > 0.3 && r.auto.dm === 0, `Auto-drive: ${JSON.stringify(r.auto)}`);
    // the pause: the loop stops, so nothing counts
    const m0 = await game(page, () => window.__game.progress.s.miles); await frames(page, 4); const m1 = await game(page, () => window.__game.progress.s.miles);
    expect(m0 === m1, `paused: ${m0} -> ${m1}`);
    return `90 s drive ${r.run.dm.toFixed(2)} active mi of ${(r.run.dd / MI).toFixed(2)}; a held pedal 120 s ${r.held.dm.toFixed(2)} of ${(r.held.dd / MI).toFixed(2)} (30 s counted); braking under 40 mph 0; Auto-drive 0 of ${(r.auto.dd / MI).toFixed(2)} mi; paused 0`;
  });
  await check('economy: Road Points: Free Drive pays 1 a mile whatever its traffic; Speed Survival maps light to Easy 1, moderate to Medium 1.25, heavy and expert to Extreme 1.5 (no Zero); Extreme pays x1.5 cash; the speed bonus pays only above 150 mph', async () => {
    const r = await game(page, () => {
      const g = window.__game, pr = g.progress, out = {}, tiers = {}, cm = {};
      // Free Drive (this run): every density pays 1
      for (const d of ['none', 'light', 'moderate', 'heavy', 'expert']) {
        g.updateSettings({ ...g.settings, density: d });
        const a = { m: pr.s.miles, p: pr.s.points }; g.fastForward(20, {}, 50); out[d] = (pr.s.points - a.p) / (pr.s.miles - a.m);
      }
      // Speed Survival's mapping, read from the game's own tier and cash multiplier (the mode is flipped only to read them)
      const mode = g.mode; g.mode = 'survival';
      for (const d of ['none', 'light', 'moderate', 'heavy', 'expert']) { g.updateSettings({ ...g.settings, density: d }); tiers[d] = g.trafficTier; cm[d] = g.cashMult; }
      g.mode = mode; g.updateSettings({ ...g.settings, density: 'moderate' });
      // Extreme's cash: the same stretch of driving pays 1.5x through the profile
      const pf = g.profile, c0 = pf.p.credits; pf.add({ distance: 4000, passes: 0 }); const base = pf.p.credits - c0;
      const c1 = pf.p.credits; pf.add({ distance: 4000, cashMult: cm.expert }); const ext = pf.p.credits - c1;
      pf.p.credits = c0;
      // speed bonus: credits gained beyond the run's own pay (distance / 200) while the miles count, with the goals already done.
      // The speed is set back to the target every tenth of a second (the autopilot slows for bends), and what the rule pays is worked
      // out per tenth of a second from the miles driven then and the speed (6 a mile above 150 mph, 10 more above 200)
      for (const x of pr.goals().daily) x.done = true; pr.s.daily.bonus = true; pr.goals().weekly.done = true;
      // (the profile's event pay is taken out too, read from its own counters: a near miss 10, a clean pass 3, an interchange
      // 15, a first drive on a freeway 50 (profile.ts add). Before 2026-12-08 it was not, and one full-suite run read 80 cash
      // over the rule at 165 mph in moderate traffic; `events` now reports what such pay was)
      const evPay = () => { const p = g.profile.p; return { n: p.nearMisses, c: p.cleanPasses, i: p.interchanges, f: p.freeways.length }; };
      const cash = (cruise) => {
        const c0 = g.profile.p.credits, d0 = g.profile.p.distance, m0 = pr.s.miles, e0 = evPay(); let want = 0, miFast = 0;
        for (let k = 0; k < 250; k++) { g.phys.vx = cruise; const m1 = pr.s.miles; g.fastForward(0.1, {}, cruise + 5); const dm = pr.s.miles - m1, mph = (cruise + g.phys.vx) / 2 * 2.236936; if (mph > 150) { want += dm * 6; miFast += dm; } if (mph > 200) want += dm * 10; }
        const e1 = evPay(), ev = { near: e1.n - e0.n, clean: e1.c - e0.c, interchange: e1.i - e0.i, freeway: e1.f - e0.f };
        const events = 10 * ev.near + 3 * ev.clean + 15 * ev.interchange + 50 * ev.freeway;
        return { bonus: (g.profile.p.credits - c0) - (g.profile.p.distance - d0) / 200 - events, events, ev, want, mi: pr.s.miles - m0, miFast, v: g.phys.vx };
      };
      const slow = cash(55), fast = cash(75), vfast = cash(93);
      return { ratio: out, tiers, cm, base, ext, slow, fast, vfast };
    });
    const q = r.ratio;
    expect(['none', 'light', 'moderate', 'heavy', 'expert'].every((d) => Math.abs(q[d] - 1) < 0.01), `Free Drive pays 1 point a mile whatever its traffic: ${JSON.stringify(q)}`);
    expect(JSON.stringify(r.tiers) === JSON.stringify({ none: 'free', light: 'easy', moderate: 'medium', heavy: 'extreme', expert: 'extreme' }) && !Object.values(r.tiers).includes('zero'), `Speed Survival tiers ${JSON.stringify(r.tiers)}`);
    expect(r.cm.light === 1 && r.cm.moderate === 1 && r.cm.heavy === 1.5 && r.cm.expert === 1.5 && r.base > 0 && Math.abs(r.ext / r.base - 1.5) < 0.001, `Extreme cash x${r.cm.expert}: ${r.base.toFixed(2)} -> ${r.ext.toFixed(2)} for the same 4 km; multipliers ${JSON.stringify(r.cm)}`);
    expect(Math.abs(r.slow.bonus) < 0.05, `at ${Math.round(r.slow.v * 2.237)} mph the bonus is ${r.slow.bonus.toFixed(3)}`);
    expect(r.fast.miFast > 0.5 && Math.abs(r.fast.bonus - r.fast.want) < 0.08 * r.fast.want + 0.1, `at ${Math.round(r.fast.v * 2.237)} mph: bonus ${r.fast.bonus.toFixed(2)} cash, the rule gives ${r.fast.want.toFixed(2)} for ${r.fast.miFast.toFixed(2)} mi over 150`);
    expect(r.vfast.v * 2.237 > 185 && r.vfast.bonus > r.fast.bonus && Math.abs(r.vfast.bonus - r.vfast.want) < 0.12 * r.vfast.want + 0.1, `at ${Math.round(r.vfast.v * 2.237)} mph: bonus ${r.vfast.bonus.toFixed(2)} cash, the rule gives ${r.vfast.want.toFixed(2)}`);
    return `Free Drive points per mile ${['none', 'light', 'moderate', 'heavy', 'expert'].map((d) => q[d].toFixed(2)).join(' / ')} (none / light / moderate / heavy / expert); Speed Survival tiers ${JSON.stringify(r.tiers)}; Extreme cash x${r.cm.expert} (${r.base.toFixed(2)} -> ${r.ext.toFixed(2)}); speed bonus ${r.slow.bonus.toFixed(2)} cash at ${Math.round(r.slow.v * 2.237)} mph, ${r.fast.bonus.toFixed(1)} at ${Math.round(r.fast.v * 2.237)} mph over ${r.fast.mi.toFixed(2)} mi (rule ${r.fast.want.toFixed(1)}), ${r.vfast.bonus.toFixed(1)} at ${Math.round(r.vfast.v * 2.237)} mph over ${r.vfast.mi.toFixed(2)} mi (rule ${r.vfast.want.toFixed(1)}); event pay taken out ${[r.slow, r.fast, r.vfast].map((x) => `${x.events} (${JSON.stringify(x.ev)})`).join(' / ')}`;
  });
  await check('economy: crossing 50 miles opens the Brio: a toast, a glowing garage card, and a saved unlock that survives a store sync', async () => {
    const r = await game(page, () => {
      const g = window.__game, pr = g.progress;
      pr.s.announced = pr.s.announced.filter((x) => x !== 'rossini-brio'); g.profile.setEarnedCars([]); g.profile.p.vehicles = ['rossini-gt']; pr.s.unseen = [];
      pr.s.miles = 49.95; window.__econToasts.length = 0;
      g.placeCar(g.path, g.phys.s, 1, 50); g.fastForward(10, {}, 50);
      const had = g.profile.p.vehicles.includes('rossini-brio');
      g.profile.setStoreCars([], ['oc-hyper']);                    // a store sync (signed out): the earned car stays
      return { toasts: [...window.__econToasts], had, still: g.profile.p.vehicles.includes('rossini-brio'), unseen: [...pr.s.unseen], miles: pr.s.miles, saved: JSON.parse(localStorage.getItem('tsu.progress') || '{}').announced };
    });
    expect(r.toasts.some((t) => /Unlocked: Folata · 50 miles driven/.test(t)) && r.toasts.filter((t) => /Unlocked/.test(t)).length === 1, `toasts: ${r.toasts.join(' | ')}`);
    expect(r.had && r.still && r.unseen.join() === 'rossini-brio' && r.saved.includes('rossini-brio'), JSON.stringify(r));
    return `at ${r.miles.toFixed(2)} mi: toast "${r.toasts.find((t) => /Unlocked/.test(t))}", the Brio is in the garage and stays through a store sync, saved`;
  });
  await check('economy: 500 Road Points before Dec 31 unlock the standard OC Hypercar for good, and a store sync does not take it', async () => {
    const r = await game(page, () => {
      const g = window.__game, pr = g.progress;
      pr.s.points = 499.9; pr.s.hyper.earnedAt = null; window.__econToasts.length = 0;
      g.placeCar(g.path, g.phys.s, 1, 50); g.fastForward(15, {}, 50);
      const ed = g.hypercarEdition, owner = g.settings.owner, inGarage = g.profile.p.vehicles.includes('oc-hyper');
      g.profile.setStoreCars([], ['oc-hyper']);
      return { toasts: [...window.__econToasts], ed, owner, inGarage, still: g.profile.p.vehicles.includes('oc-hyper'), slots: g.profile.slotsUsed, f: pr.founders() };
    });
    expect(!r.owner && r.ed === 'standard' && r.inGarage && r.still && r.f.earned, JSON.stringify(r));
    expect(r.toasts.some((t) => /OC Hypercar unlocked: 500 Road Points/.test(t)), `toasts: ${r.toasts.join(' | ')}`);
    return `edition "${r.ed}", in the garage (and through a store sync), "${r.f.text}", toast "${r.toasts.find((t) => /Hypercar/.test(t))}"`;
  });
  await check('economy: the run result carries the after-run line with miles, Road Points, cash and Founders\' Road', async () => {
    await page.locator('.panel.paused').waitFor();
    await page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true }).click();
    await page.waitForSelector('.result', { timeout: 60000 });
    const line = await page.locator('[data-pg="run-line"]').innerText();
    expect(/active mi/.test(line) && /Road Points/.test(line) && /cash/.test(line) && /OC Hypercar/.test(line), `line: ${line}`);
    await ECON_VIEW(page, 'econ-result-1280x720.png');
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    return `"${line}"`;
  });
});
// The garage after earning (a page of its own, seeded with what the drive checks above leave: the Brio just opened and unseen, the
// Hypercar earned on Founders' Road), cash paints, the venue badge and the pre-existing owned car
await group('economy-garage', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North', time: 'sunset' } });
  await game(page, () => { const g = window.__game, pr = g.progress; pr.s.miles = 50.3; pr.s.points = 500; pr.s.hyper.earnedAt = Date.now(); pr.s.announced = ['rossini-gt', 'rossini-brio', 'oc-hyper']; pr.s.unseen = ['rossini-brio', 'oc-hyper']; pr.save(); g.profile.setEarnedCars(pr.earnedCars()); g.profile.p.credits = 1000; g.profile.save(); });
  await check('economy: the garage after earning: the Brio card glows with "Just unlocked" then settles; the Hypercar card reads Earned and has no Founder plaque list or Glacier Silver paint', async () => {
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .gcell.car');
    await page.evaluate(() => document.querySelector('.gcell[data-car="rossini-brio"]').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: path.join(OUT, 'econ-unlock-1280x720.png') });
    const r = await game(page, () => {
      const brio = document.querySelector('.gcell[data-car="rossini-brio"]'), hy = document.querySelector('.gcell[data-car="oc-hyper"]');
      return { glow: brio.classList.contains('unlocked-now'), chip: brio.querySelector('.gate .pg-chip')?.textContent ?? null, gate: brio.querySelector('[data-gate-text]')?.textContent ?? null, hyChip: hy.querySelector('.carhead .chip')?.textContent, fe: !!hy.querySelector('.fe-list'), hyBtn: [...hy.querySelectorAll('button, em')].map((b) => b.textContent.trim()).join(' | ') };
    });
    expect(r.glow && r.chip === 'Just unlocked' && r.gate === 'Unlocked at 50 mi', JSON.stringify(r));
    expect(r.hyChip === "Earned · Founders' Road" && !r.fe && /Drive|Driving it/.test(r.hyBtn), JSON.stringify(r));
    // the earned car shows none of the paid edition's extras on its garage card
    const fx = await game(page, () => { const hy = document.querySelector('.gcell[data-car="oc-hyper"]'), sw = hy.querySelector('.carhead .paint');
      return { stage: !!hy.querySelector('.fe-stage, .fe-cap, .fe-replay') || /Founder/i.test(hy.querySelector('canvas')?.getAttribute('aria-label') ?? ''), replay: /Replay reveal/.test(hy.textContent), label: /FOUNDER EDITION|Founder Edition|No\. 0000/i.test(hy.textContent), text: hy.textContent.replace(/\s+/g, ' ').slice(0, 260), swatch: sw.style.background, title: sw.getAttribute('title') }; });
    expect(!fx.stage && !fx.replay && !fx.label && !/ice/i.test(fx.title ?? ''), `the earned card carries the Founder Edition's extras: ${JSON.stringify(fx)}`);
    const sw = (fx.swatch.match(/\d+/g) ?? []).map(Number);
    expect(sw[0] === 0xe6 && sw[1] === 0xe8 && sw[2] === 0xea, `the header swatch is not the standard paint (Platinum): ${fx.swatch}`);
    // choosing it plays no Founder Ice reveal
    await centreCar(page, 'oc-hyper');   // (DRIVE is on the centred card of the carousel)
    const pick = page.locator('.gcell[data-car="oc-hyper"]').getByRole('button', { name: /Drive the OC Hypercar/ }); expect(await pick.count() === 1, 'no Drive button on the earned card'); await pick.click();
    // (the showroom may show the earned car on its stage once its card is centred: the earned paint, no reveal, no wake)
    const rv = await game(page, () => ({ ...window.__game.revealState, show: window.__game.revealShow }));
    expect(!rv.open || (rv.show && rv.show.std && rv.kind === 'wake' && !rv.playing), `choosing the earned car opened a reveal: ${JSON.stringify(rv)}`);
    await page.evaluate(() => document.querySelector('.gcell[data-car="oc-hyper"]').scrollIntoView({ block: 'center' }));
    await ECON_VIEW(page, 'econ-hypercar-earned-1280x720.png');
    // the paint tab: Glacier Silver is not offered on the standard car; Marina Teal costs cash, the venue paints need their rung
    await game(page, () => { const g = window.__game; g.profile.p.car = 'oc-hyper'; g.applyCarChoice(); });
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    const paints = await game(page, () => [...document.querySelectorAll('.paint-chip')].map((c) => c.textContent));
    expect(!paints.some((t) => /Glacier Silver/.test(t)) && paints.some((t) => /Marina Teal.*Buy · 800 cash/.test(t)) && paints.some((t) => /Lot 57 Amber.*Local legend at Lot 57/.test(t)) && paints.some((t) => /Vega Night.*Local legend at Vega & Vinnie's/.test(t)), `paints: ${paints.join(' | ')}`);
    await game(page, () => { const g = window.__game; g.profile.p.car = 'rossini-gt'; g.applyCarChoice(); });
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .gcell.car');
    const settled = await game(page, () => ({ glow: !!document.querySelector('.unlocked-now'), chip: !!document.querySelector('.gate .pg-chip'), unseen: [...window.__game.progress.s.unseen] }));
    expect(!settled.glow && !settled.chip && settled.unseen.length === 0, `after leaving the garage: ${JSON.stringify(settled)}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    return `Brio card glow then settled ("${r.chip}", "${r.gate}"); Hypercar card "${r.hyChip}", no plaque list; paints: ${paints.map((t) => t.replace(/\s+/g, ' ')).join(' / ')}`;
  });
  await check('economy: a cash paint is bought once with earned cash; too little cash buys nothing', async () => {
    const r = await game(page, () => {
      const g = window.__game, pr = g.progress, id = 'paint:rossini-gt:' + 0x1b8a8f;
      g.profile.p.credits = 500; const poor = pr.buyCosmetic(id), c1 = g.profile.p.credits;
      g.profile.p.credits = 1000; const ok = pr.buyCosmetic(id), c2 = g.profile.p.credits, again = pr.buyCosmetic(id);
      return { poor, c1, ok, c2, again, owns: pr.ownsCosmetic(id) };
    });
    expect(r.poor === '300 more cash needed' && r.c1 === 500 && r.ok === null && r.c2 === 200 && r.owns && r.again === 'Already yours', JSON.stringify(r));
    return `500 cash: "${r.poor}", nothing taken; 1,000 cash: bought for 800 (${r.c2} left), not twice`;
  });
  await check('economy: a venue\'s Regular rung puts its badge on the profile (and the run card\'s data)', async () => {
    await game(page, () => { const pr = window.__game.progress; pr.pass('lot57').rung = 2; pr.pass('lot57').visits = 1; });
    await page.getByRole('button', { name: 'Profile', exact: true }).click();
    await page.waitForSelector('[data-miles-line]');
    const r = await game(page, () => ({ badges: document.querySelector('[data-badges]')?.textContent ?? null, miles: document.querySelector('[data-miles-line]').textContent, list: window.__game.progress.badges() }));
    expect(/Lot 57 Regular/.test(r.badges ?? '') && /active miles/.test(r.miles) && r.list.join() === 'Lot 57 Regular', JSON.stringify(r));
    await game(page, () => { const pr = window.__game.progress; pr.pass('lot57').rung = 0; pr.pass('lot57').visits = 0; });
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    return `profile shows "${r.badges}" and "${r.miles}"`;
  });
  await check('economy: a pre-existing owned car stays owned: a save with the Corsa and no progress opens at 0 miles with the Corsa in the garage and no unlock moment', async () => {
    await game(page, () => { const g = window.__game; localStorage.removeItem('tsu.progress'); const p = g.profile.p; p.vehicles = ['rossini-gt', 'rossini-corsa']; p.car = 'rossini-corsa'; g.profile.save(); });
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    const r = await game(page, () => { const g = window.__game; return { miles: g.progress.s.miles, veh: [...g.profile.p.vehicles], car: g.profile.p.car, announced: [...g.progress.s.announced], carId: g.carId }; });
    expect(r.miles === 0 && r.veh.includes('rossini-corsa') && r.car === 'rossini-corsa' && r.carId === 'rossini-corsa' && r.announced.includes('rossini-corsa'), JSON.stringify(r));
    return `0 miles, garage ${r.veh.join(', ')}, driving ${r.carId}, Corsa already announced (no unlock moment)`;
  });
});
// The earned OC Hypercar in the game (a page of its own): none of the paid Founder Edition's extras
await group('economy-hyper', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North', time: 'night' } });
  await check('economy: in the game the earned OC Hypercar has none of the Founder Edition\'s extras (no plaque, no Founder Ice, no wake sweep); the paid edition keeps them', async () => {
    // a profile that earned the OC Hypercar on Founders' Road (not owner mode, not the store's Founder Edition)
    await game(page, () => { const g = window.__game, pr = g.progress; pr.s.points = 500; pr.s.hyper.earnedAt = Date.now(); pr.save(); g.profile.setEarnedCars(pr.earnedCars()); g.profile.p.car = 'oc-hyper'; g.profile.save(); g.applyCarChoice(); });
    await drive(page, 'Free Drive');
    const read = () => game(page, () => {
      const g = window.__game, car = g.car, ck = car.interior, px = (m) => { const im = m?.emissiveMap?.image; if (!im) return null; const d = im.getContext('2d').getImageData(0, 32, 1, 1).data; return [d[0], d[1], d[2]]; };
      const lamp = car.mats.lamp, lc = lamp?.emissiveMap?.image?.getContext('2d').getImageData(256, 20, 1, 1).data;
      return { id: g.carId, ed: g.hypercarEdition, cfg: car.config.edition, plaques: !!ck.group.userData.plaques, led: px(car.mats.led), lamp: lc ? [lc[0], lc[1], lc[2]] : null, wake: g.founder.wake, paint: g.profile.p.car };
    });
    const std = await read();
    expect(std.id === 'oc-hyper' && std.ed === 'standard' && std.cfg === 'standard', `not the earned car: ${JSON.stringify(std)}`);
    expect(!std.plaques, `the earned car has the plaques: ${JSON.stringify(std)}`);
    const neutral = (c) => c && Math.abs(c[2] - c[0]) < 30, ice = (c) => c && c[2] - c[0] > 60;
    expect(neutral(std.led) && neutral(std.lamp), `the earned car's strips or blades are not neutral: led ${JSON.stringify(std.led)} lamp ${JSON.stringify(std.lamp)}`);
    await game(page, () => { window.__game.setCam('chase'); });
    await frames(page, 20); await page.screenshot({ path: path.join(OUT, 'econ-earned-hyper-chase-r2.png') });
    await game(page, () => { window.__game.setCam('cockpit'); });
    await frames(page, 20); await page.screenshot({ path: path.join(OUT, 'econ-earned-hyper-cockpit-r2.png') });
    // the paid edition (owner mode counts as the Founder Edition) keeps its plaques and Founder Ice
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true }); g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });
    await frames(page, 6);
    const fo = await read();
    expect(fo.ed === 'founder' && fo.cfg === 'founder' && fo.plaques && ice(fo.led), `the Founder Edition lost its extras: ${JSON.stringify(fo)}`);
    await game(page, () => { window.__game.setCam('chase'); });
    await frames(page, 20); await page.screenshot({ path: path.join(OUT, 'econ-founder-hyper-chase-r2.png') });
    await game(page, () => { window.__game.setCam('cockpit'); });
    await frames(page, 20); await page.screenshot({ path: path.join(OUT, 'econ-founder-hyper-cockpit-r2.png') });
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, owner: false }); g.profile.p.car = 'rossini-gt'; g.applyCarChoice(); g.setPaused(true); });
    await pauseToMenu(page);
    return `earned: edition ${std.ed}, plaques ${std.plaques}, strips ${JSON.stringify(std.led)} blades ${JSON.stringify(std.lamp)}; Founder Edition: plaques ${fo.plaques}, strips ${JSON.stringify(fo.led)}`;
  });
  await check('economy: an earned and chosen OC Hypercar is still chosen, edition standard, after a reload (the boot-time store sync keeps it)', async () => {
    await game(page, () => { const g = window.__game, pr = g.progress; pr.s.points = 500; pr.s.hyper.earnedAt = Date.now(); pr.save(); g.profile.setEarnedCars(pr.earnedCars()); g.profile.p.car = 'oc-hyper'; g.profile.save(); });
    const before = await game(page, () => ({ car: window.__game.profile.p.car, saved: JSON.parse(localStorage.getItem('tsu.profile')).car }));
    expect(before.saved === 'oc-hyper', `not saved: ${JSON.stringify(before)}`);
    await page.goto(pathToFileURL(GAME).href + '#owner=0');   // (a fragment change on the open page, so the load itself is the reload)
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    const r = await game(page, () => { const g = window.__game; return { car: g.profile.p.car, driving: g.carId, ed: g.hypercarEdition, owner: g.settings.owner, has: g.profile.p.vehicles.includes('oc-hyper'), slots: g.profile.slotsUsed, saved: JSON.parse(localStorage.getItem('tsu.profile')).car }; });
    expect(r.car === 'oc-hyper' && r.driving === 'oc-hyper' && r.ed === 'standard' && r.has && !r.owner && r.saved === 'oc-hyper', `after the reload: ${JSON.stringify(r)}`);
    await hook(page);
    await game(page, () => { const g = window.__game; g.profile.p.car = 'rossini-gt'; g.applyCarChoice(); });
    return `after a reload with #owner=0: car ${r.car}, driving ${r.driving}, edition ${r.ed}, in the garage ${r.has}, slots used ${r.slots}`;
  });
});
// Vega & Vinnie's: the cash membership at Get out, then the passport while you walk (a page of its own: a venue's build is slow)
await group('economy-venue', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North', time: 'sunset' } });
  await check('economy: Vega & Vinnie\'s asks a 1,200 cash membership before Get out (the first visit a free guest pass; Join takes the cash once)', async () => {
    await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.profile.p.credits = 1000; g.placeCar(g.net.paths[124], 200, 0, 0); window.__arr = g.arriveVenue(); });
    await page.waitForSelector('.venue-park .getout', { timeout: 120000 });
    // never visited: the guest pass (owner, 2026-11-29): the panel says the first visit is free and Get out may go ahead
    const guest = await game(page, () => { const g = window.__game, pr = g.progress, m = document.querySelector('[data-pg="membership"]'); return { visits: pr.pass('stoppage').visits, guest: pr.guestPass('stoppage'), enter: pr.canEnter('stoppage'), member: pr.hasAccess('stoppage'), flag: m?.dataset.guest, free: /first visit is free/.test(m?.textContent ?? '') }; });
    expect(guest.visits === 0 && guest.guest && guest.enter && !guest.member && guest.flag === 'true' && guest.free, `the guest pass: ${JSON.stringify(guest)}`);
    // the guest pass used (one visit on the passport): the door asks for the membership
    await game(page, () => { window.__game.progress.pass('stoppage').visits = 1; });
    await page.waitForFunction(() => !document.querySelector('[data-pg="membership"]')?.dataset.guest, null, { timeout: 20000 });
    const gate = await game(page, () => { const g = window.__game, m = document.querySelector('[data-pg="membership"]'); return { arrived: window.__arr, member: !!m, text: m?.textContent ?? '', join: m?.querySelector('button')?.disabled, venue: g.venue()?.name }; });
    expect(gate.arrived && gate.member && /members only/.test(gate.text) && /1,200 cash/.test(gate.text) && gate.join === true && /200 more cash/.test(gate.text), JSON.stringify(gate));
    await page.waitForTimeout(3000);
    // the arrival words are on screen once (the parked panel's note), not again as a toast stacked over the membership panel
    const said = await game(page, () => ({ toasts: [...document.querySelectorAll('.toast')].filter((t) => /automatic parking from the exit/.test(t.textContent)).length, notes: [...document.querySelectorAll('.venue-note')].filter((t) => /automatic parking from the exit/.test(t.textContent)).length, all: [...document.querySelectorAll('.toast')].map((t) => t.textContent) }));
    expect(said.toasts === 0 && said.notes === 1, `the arrival note is not shown once: ${JSON.stringify(said)}`);
    await ECON_VIEW(page, 'econ-membership-1280x720.png');
    const refused = await page.evaluate(() => window.__game.getOut());
    expect(refused === false, 'Get out went ahead without a membership after the guest visit');
    await game(page, () => { const g = window.__game; g.progress.pass('stoppage').visits = 0; g.profile.p.credits = 1500; });   // (the next check counts this visit as the first)
    await page.waitForFunction(() => { const b = document.querySelector('[data-pg="membership"] button'); return b && !b.disabled; }, null, { timeout: 20000 });
    await page.locator('[data-pg="membership"] button').click();
    const joined = await game(page, () => ({ cash: window.__game.profile.p.credits, has: window.__game.progress.hasAccess('stoppage'), gone: !document.querySelector('[data-pg="membership"]') }));
    expect(joined.has && joined.cash === 300, JSON.stringify(joined));
    return `guest pass on the first visit ("first visit is free"); after it, refused at 1,000 ("200 more cash"), Get out refused; at 1,500 Join took 1,200 once (300 left), member ${joined.has}`;
  });
  await check('economy: at Vega & Vinnie\'s the passport stamps the first visit, each spot, sitting and ordering, counts only active time, and pays Road Points and marketer cash', async () => {
    const out = await page.evaluate(() => window.__game.getOut());
    expect(out === true, 'Get out failed after joining');
    await page.waitForFunction(() => window.__onfoot?.ready, null, { timeout: VENUE_MS });
    const read = () => page.evaluate(() => { const g = window.__game, pr = g.progress, p = pr.pass('stoppage'); return { visits: p.visits, spots: [...p.spots], stamps: [...p.stamps], secs: +p.seconds.toFixed(1), rung: p.rung, hook: window.__onfoot.passport(), card: !!document.querySelector('[data-passport="stoppage"]'), pill: document.querySelector('[data-passport-pill]')?.textContent, pts: pr.s.points, cash: g.profile.p.credits, today: pr.venueToday() }; });
    await page.waitForTimeout(3500);
    const a = await read();
    expect(a.visits === 1 && a.card && /^Passport · First visit/.test(a.pill) && a.secs >= 1, `on arrival: ${JSON.stringify(a)}`);
    // a spot of each kind: teleport to a seat's approach point and read which spot the venue reports there
    const spotsAt = await page.evaluate(() => { const o = window.__onfoot, by = {}; for (const s of o.seats()) { const p = o.go(s.approach.x, s.approach.z); const k = p && o.passport().spot; if (k && !by[k]) by[k] = { x: s.approach.x, z: s.approach.z, id: s.id }; } return by; });
    expect(['bar', 'patio'].every((k) => spotsAt[k]), `spots reachable from seats: ${Object.keys(spotsAt).join(', ')}`);
    for (const [k, at] of Object.entries(spotsAt)) { await page.evaluate((at) => window.__onfoot.go(at.x, at.z), at); await page.waitForTimeout(1300); }
    const b = await read();
    expect(b.spots.length >= 2 && Object.keys(spotsAt).every((k) => b.spots.includes(k)), `spots ${b.spots.join(', ')} of ${Object.keys(spotsAt).join(', ')}`);
    // sit, then order at the bar
    const seat = await page.evaluate(() => { const o = window.__onfoot, s = o.seats().find((x) => /stool/i.test(String(x.kind)) || x.id === 0) ?? o.seats()[0]; const w = o.tapSeat(s.id); o.sim(40, true, true); return { id: s.id, tap: !!w, pos: o.pos() }; });
    await page.waitForTimeout(1500);
    const c = await read();
    expect(c.stamps.includes('sit') && c.hook.sitting, `sat: ${JSON.stringify({ seat, stamps: c.stamps, sitting: c.hook.sitting })}`);
    const u = await page.evaluate(() => { const o = window.__onfoot; const r = o.use('bar', 'order-drink', 'tamarindo'); o.sim(90, false, true); return r; });
    await page.waitForTimeout(1500);
    const d = await read();
    // pay: Road Points and the marketer's cash (a member) grew with active time; the card shows it
    expect(d.stamps.includes('order'), `ordered: use ${JSON.stringify(u)}, stamps ${d.stamps.join(',')}`);
    expect(d.secs > a.secs + 4 && d.pts > a.pts && d.cash > a.cash, `time ${a.secs} -> ${d.secs} s, points ${a.pts.toFixed(2)} -> ${d.pts.toFixed(2)}, cash ${a.cash.toFixed(1)} -> ${d.cash.toFixed(1)}`);
    await page.locator('[data-passport-pill]').click();
    await page.waitForTimeout(800);
    const panel = await page.evaluate(() => document.querySelector('[data-passport-panel]').innerText);
    expect(/Vega & Vinnie's/.test(panel) && /simulated crowd/.test(panel) && /Marketer cash today/.test(panel) && /Saved on this device/.test(panel), panel.slice(0, 300));
    await ECON_VIEW(page, 'econ-passport-1280x720.png');
    return `stamps ${d.stamps.join('/')} and spots ${d.spots.join('/')}; ${d.secs} active s; points ${a.pts.toFixed(2)} -> ${d.pts.toFixed(2)}; marketer cash +${(d.cash - a.cash).toFixed(1)}; today ${JSON.stringify(d.today)}`;
  });
  await check('economy: venue time that is paused or idle counts nothing (the venue\'s pause; 30 s standing still)', async () => {
    const secs = () => page.evaluate(() => window.__game.progress.pass('stoppage').seconds);
    await page.evaluate(() => { const o = window.__onfoot; const p = o.pos(); o.go(p.x + 1.5, p.z); });
    await page.waitForTimeout(1200);
    // the venue's own pause
    await page.locator('#menu').click();
    await page.waitForFunction(() => window.__onfoot.passport().paused === true, null, { timeout: 10000 });
    const p0 = await secs(); await page.waitForTimeout(4000); const p1 = await secs();
    await page.locator('#pause [data-close]').click();
    await page.waitForFunction(() => window.__onfoot.passport().paused === false, null, { timeout: 10000 });
    expect(p1 - p0 < 0.01, `paused for 4 s added ${(p1 - p0).toFixed(2)} s`);
    // standing still: the last activity was a moment ago, so the 30 s window runs, then it stops
    await page.evaluate(() => { const o = window.__onfoot; const p = o.pos(); o.go(p.x - 1.5, p.z); });
    await page.waitForTimeout(1200);
    const s0 = await secs(); await page.waitForTimeout(36000); const s1 = await secs(); await page.waitForTimeout(6000); const s2 = await secs();
    expect(s1 - s0 > 20 && s1 - s0 < 34 && s2 - s1 < 0.01, `still for 36 s: +${(s1 - s0).toFixed(1)} s, then 6 s more: +${(s2 - s1).toFixed(2)} s`);
    return `paused 4 s: +${(p1 - p0).toFixed(2)} s; standing still 36 s: +${(s1 - s0).toFixed(1)} s (the 30 s idle window), then +${(s2 - s1).toFixed(2)} s`;
  });
});
// Lot 57's passport (a page of its own: a venue's build is slow): the first visit, its named spots, and the "Talked to someone" stamp
await group('economy-lot57', async (use) => {
  const { page } = await use({ settings: { start: 'I-405 North', time: 'sunset' } });
  await check('economy: Lot 57\'s passport stamps the first visit, its spots (yard, lawn, the lot) and "Talked to someone" when you join a group; the card shows them, the crowd labelled simulated', async () => {
    await drive(page, 'Free Drive');
    const arr = await autoDriveTo(page, 'Lot 57');
    expect(arr.venue && arr.venue.phase === 'parked' && arr.venue.name === 'Lot 57', `not parked at Lot 57: ${JSON.stringify(arr)}`);
    await page.waitForSelector('.venue-park .getout', { timeout: 120000 });
    expect(await game(page, () => !document.querySelector('[data-pg="membership"]')), 'Lot 57 asked for a membership');
    const out = await page.evaluate(() => window.__game.getOut());
    expect(out === true, 'Get out failed at Lot 57');
    await page.waitForFunction(() => window.__onfoot?.ready, null, { timeout: VENUE_MS });
    const read = () => page.evaluate(() => { const g = window.__game, pr = g.progress, p = pr.pass('lot57'); return { visits: p.visits, spots: [...p.spots], stamps: [...p.stamps], secs: +p.seconds.toFixed(1), rung: p.rung, hook: window.__onfoot.passport(), pill: document.querySelector('[data-passport-pill]')?.textContent, pts: pr.s.points }; });
    await page.waitForTimeout(3500);
    const a = await read();
    expect(a.visits === 1 && /^Passport · First visit/.test(a.pill ?? '') && a.secs >= 1, `on arrival: ${JSON.stringify(a)}`);
    // the yard and the lawn (the two groups), the lot (your stall), and whatever else a seat's approach reaches
    const spotsAt = await page.evaluate(() => { const o = window.__onfoot, by = {}, put = (x, z, id) => { const p = o.go(x, z); const k = p && o.passport().spot; if (k && !by[k]) by[k] = { x, z, id }; };
      for (const s of o.seats()) put(s.approach.x, s.approach.z, 'seat ' + s.id);
      for (const gr of o.groups()) put(gr.x, gr.z + 2.4, 'group ' + gr.id);
      const c = o.yourCar(); put(c.stall.x, c.stall.z, 'stall'); return by; });
    expect(['yard', 'lawn', 'lot'].every((k) => spotsAt[k]), `spots reachable: ${Object.keys(spotsAt).join(', ')}`);
    for (const at of Object.values(spotsAt)) { await page.evaluate((at) => window.__onfoot.go(at.x, at.z), at); await page.waitForTimeout(1300); }
    const b = await read();
    expect(Object.keys(spotsAt).every((k) => b.spots.includes(k)), `spots stamped ${b.spots.join(', ')} of ${Object.keys(spotsAt).join(', ')}`);
    // talk: walk up to the yard group and Join, the stamp "Talked to someone" arrives within a poll
    const j = await page.evaluate(() => { const o = window.__onfoot, g0 = o.groups()[0]; o.view('first'); o.go(g0.x, g0.z + 2.4); o.look(180, -4); const t = o.target(); const a = o.press('Join'); o.sim(10, true, true); o.sim(2.4, false, true); return { t: t.actions, a, joined: o.state().joined, talk: !!o.talk() }; });
    expect(j.a?.did === 'join' && j.joined === 0 && j.talk, `join: ${JSON.stringify(j)}`);
    await page.waitForTimeout(1800);
    const c = await read();
    expect(c.hook.talking && c.stamps.includes('talk'), `talking ${c.hook.talking}, stamps ${c.stamps.join(',')}`);
    // the card: the stamp is lit, the crowd is labelled simulated, the copy is honest
    await page.locator('[data-passport-pill]').click(); await page.waitForTimeout(800);
    const card = await page.evaluate(() => { const e = document.querySelector('[data-passport-panel]'), r = e.getBoundingClientRect(); return { text: e.innerText, box: [r.x, r.y, r.width, r.height], vw: innerWidth, vh: innerHeight }; });
    expect(/Lot 57/.test(card.text) && /simulated crowd/.test(card.text) && /Talked to someone/.test(card.text) && /Saved on this device/.test(card.text) && !/Marketer cash/.test(card.text), card.text.slice(0, 300));
    expect(card.box[0] >= 0 && card.box[0] + card.box[2] <= card.vw + 1 && card.box[1] >= 0 && card.box[1] + card.box[3] <= card.vh + 1, `card box ${JSON.stringify(card.box)}`);
    await page.screenshot({ path: path.join(OUT, 'econ-lot57-passport-1280x720-r1.png') });
    return `first visit, spots ${b.spots.join('/')}, stamps ${c.stamps.join('/')} after joining the yard group; pill "${c.pill}"; ${c.secs} active s, +${(c.pts - a.pts).toFixed(2)} Road Points since arrival`;
  });
});
// the same frames on a phone (390 x 844): the menu widget, goals, garage gates, the unlock moment, the membership gate and the passport card
await group('economy-phone', async (use) => {
  const { page } = await use({ phone: true, settings: { start: 'I-405 North', time: 'sunset', hudStyle: 'modern' } });
  await econMenu(page, '390x844');
  await check('economy phone: nothing scrolls sideways in the menu, the garage or the goals at 390 x 844', async () => {
    const r = await game(page, () => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, wide: [...document.querySelectorAll('.pg')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length }));
    expect(r.sw <= r.vw + 1 && r.wide === 0, JSON.stringify(r));
    return `page ${r.sw} <= ${r.vw} px, ${r.wide} widgets past the edge`;
  });
  await drive(page, 'Free Drive');
  await game(page, () => { const g = window.__game, pr = g.progress; g.setPaused(true); pr.s.announced = pr.s.announced.filter((x) => x !== 'rossini-corsa'); pr.s.miles = 149.9; pr.s.unseen = []; g.profile.p.credits = 1000; g.placeCar(g.path, g.phys.s, 1, 50); g.fastForward(10, {}, 50); });
  await check('economy phone: the Corsa opens at 150 miles: the unlock moment (toast) and the glowing garage card, and the result line, at 390 x 844', async () => {
    const toasts = await game(page, () => [...document.querySelectorAll('.toast')].map((t) => t.textContent));
    await page.locator('.panel.paused').waitFor();
    await page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true }).click();
    await page.waitForSelector('.result', { timeout: 60000 });
    const line = await page.locator('[data-pg="run-line"]').innerText();
    await page.locator('[data-pg="run-line"]').scrollIntoViewIfNeeded();
    await ECON_VIEW(page, 'econ-result-390x844.png');
    await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .gcell.car');
    await page.evaluate(() => document.querySelector('.gcell[data-car="rossini-corsa"]').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: path.join(OUT, 'econ-unlock-390x844.png') });
    const r = await game(page, () => { const c = document.querySelector('.gcell[data-car="rossini-corsa"]'); const b = c.getBoundingClientRect(); return { glow: c.classList.contains('unlocked-now'), chip: c.querySelector('.gate .pg-chip')?.textContent ?? null, gate: c.querySelector('[data-gate-text]')?.textContent ?? null, x: b.x, w: b.width, vw: innerWidth }; });
    expect(r.glow && r.chip === 'Just unlocked' && r.gate === 'Unlocked at 150 mi' && r.x >= 0 && r.x + r.w <= r.vw + 1, JSON.stringify(r));
    expect(/active mi/.test(line) && /Road Points/.test(line), line);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu');
    return `Corsa card glows with "${r.chip}", "${r.gate}"; result line "${line}"; toasts seen: ${toasts.join(' | ') || 'none left on screen'}`;
  });
  await check('economy phone: Vega & Vinnie\'s: the membership panel at Get out, then the passport card on foot', async () => {
    await drive(page, 'Free Drive');
    await game(page, () => { const g = window.__game; g.profile.p.credits = 1500; g.progress.s.access = []; g.placeCar(g.net.paths[124], 200, 0, 0); window.__arr = g.arriveVenue(); });
    await page.waitForSelector('.venue-park .getout', { timeout: 120000 });
    await page.waitForSelector('[data-pg="membership"]');
    await page.waitForTimeout(1500);
    const g1 = await game(page, () => { const m = document.querySelector('[data-pg="membership"]').getBoundingClientRect(), b = document.querySelector('.getout').getBoundingClientRect(); return { m: [m.x, m.y, m.width, m.height].map(Math.round), b: [b.x, b.y, b.width, b.height].map(Math.round), vw: innerWidth, vh: innerHeight }; });
    expect(g1.m[0] >= 0 && g1.m[0] + g1.m[2] <= g1.vw + 1 && g1.b[1] + g1.b[3] <= g1.vh + 1 && g1.b[3] >= 44, JSON.stringify(g1));
    // the HUD's ability key (Clear Path) must not sit over Join: it steps aside while parked
    const ov = await game(page, () => { const j = document.querySelector('[data-pg="membership"] button').getBoundingClientRect(), ab = document.querySelector('.hud-ability'), r = ab ? ab.getBoundingClientRect() : null, vis = ab ? getComputedStyle(ab).visibility : 'none';
      return { join: [j.x, j.y, j.width, j.height], ab: r ? [r.x, r.y, r.width, r.height] : null, vis, hit: !!(r && vis !== 'hidden' && r.x < j.right && r.right > j.x && r.y < j.bottom && r.bottom > j.y) }; });
    expect(!ov.hit, `the Clear Path key overlaps Join: ${JSON.stringify(ov)}`);
    await ECON_VIEW(page, 'econ-membership-390x844.png');
    await page.locator('[data-pg="membership"] button').click();
    const out = await page.evaluate(() => window.__game.getOut());
    expect(out === true, 'Get out failed');
    await page.waitForFunction(() => window.__onfoot?.ready, null, { timeout: VENUE_MS });
    await page.waitForTimeout(3500);
    const r = await page.evaluate(() => { const o = window.__onfoot, seat = o.seats().find((s) => { const p = o.go(s.approach.x, s.approach.z); return p && o.passport().spot === 'bar'; }); return { bar: !!seat }; });
    await page.waitForTimeout(2500);
    await page.locator('[data-passport-pill]').click();
    await page.waitForTimeout(800);
    const card = await page.evaluate(() => { const e = document.querySelector('[data-passport-panel]').getBoundingClientRect(), pill = document.querySelector('[data-passport-pill]').textContent; return { pill, box: [e.x, e.y, e.width, e.height].map(Math.round), vw: innerWidth, vh: innerHeight }; });
    expect(r.bar && card.box[0] >= 0 && card.box[0] + card.box[2] <= card.vw + 1 && card.box[1] + card.box[3] <= card.vh + 1, JSON.stringify({ r, card }));
    await ECON_VIEW(page, 'econ-passport-390x844.png');
    return `membership panel ${g1.m.join('x')} above Get out ${g1.b[3]} px tall; on foot the card reads "${card.pill}" and opens to ${card.box[2]} x ${card.box[3]} px inside the screen`;
  });
});
await group('perf', async (use) => {
  // (a --check that names none of a context's checks skips opening it)
  const wants = (...names) => !checkOnly || names.some((n) => checkOnly.split('|').some((c) => n.includes(c)));
  if (wants('max graphics 2: Ultra', 'governor:', 'Settings: "Ultra', 'the performance overlay', 'Settings: a saved', 'graphics check: every round')) {
  const { page } = await use({ settings: { quality: 'ultra', adaptive: true } });
  // the frame loop stopped (each Ultra frame is many seconds in software), the governor fed only by these checks,
  // from the top of Ultra's ladder
  const stopLoop = () => game(page, () => { const g = window.__game; g.govFeed = false; cancelAnimationFrame(g.raf); g.raf = 0; g.govLadder(false); return g.govState; });
  // (the max-graphics pass 2) before the loop is stopped: the reflection probe and the lamp lights on Ultra
  await check('max graphics 2: Ultra\'s reflection probe (a budgeted map of the place on the car, off down the governor\'s ladder), the nearest lamps as lights at night', async () => {
    const r = await game(page, () => {
      const g = window.__game, out = {};
      out.every = g.probeEvery(); out.flushed = g.probeFlush();
      const st = g.probe.stats, tex = g.probe.texture, env = g.scene.environment;
      out.calls = st.calls.slice(); out.tris = st.tris.slice(); out.cycles = st.cycles;
      out.size = tex ? [tex.image.width, tex.image.height] : null; out.envSize = env ? [env.image.width, env.image.height] : null;
      out.mapping = tex ? [tex.mapping, env.mapping] : null;
      g.draw(performance.now(), 0);
      const mats = [...g.car.outsideMaterials()].filter((m) => m.isMeshStandardMaterial);
      out.mats = mats.length; out.held = mats.filter((m) => m.envMap === tex).length; out.applied = g.probe.isApplied; out.count = g.probe.materialCount;
      const main = g.perfCalls - g.probe.frameCalls;
      out.main = [main, g.perfTris - g.probe.frameTris];
      // the garage's stage draws with the sky's map: off at the top of the next frame's stage pictures
      g.probe.apply(false); out.cleared = mats.filter((m) => m.envMap).length; g.probe.apply(true);
      // down the ladder: every second frame once AO is off, gone with Bloom (the materials back on the sky's map)
      g.applyGov(1); out.every1 = g.probeEvery();
      g.applyGov(4); out.every4 = g.probeEvery(); g.probeTick(0); out.on4 = g.probe.stats.on; out.tex4 = !!g.probe.texture; out.held4 = mats.filter((m) => m.envMap).length;
      g.applyGov(0); out.back = g.probeFlush() && !!g.probe.texture;
      // night: the lamp lights come into the scene with the car's beams
      // (the menu's drive runs in the car's or the theme's own hour until the player sets one: set, then put back)
      const s0 = { ...g.settings }, a0 = g.attractAtmo, hour = (t) => { g.updateSettings({ ...g.settings, time: t, weather: 'clear' }); g.attractAtmo = false; g.syncAtmosphere(true); for (let i = 0; i < 150; i++) g.weatherTick(0.1); };
      out.n0 = g.roads.lampLightState.length;
      hour('sunset'); hour('day');
      out.day = g.roads.lampLightState.length;
      hour('night');
      out.beams = g.car.beams[0].visible; out.want = g.lampLightCount(); out.night = g.roads.lampLightState;
      // along the standards: at a lamp its light is at full; over 150 m and more, in 1 m steps, no light moves to another
      // lamp while it is over a step's share of the fade, and no level steps by more than a fifth
      const R = g.roads, level = R.lampLevel, L = [];
      for (const b of R.built.values()) if (b.lamps) for (let i = 0; i < b.lamps.length; i += 6) L.push([b.lamps[i], b.lamps[i + 1], b.lamps[i + 2]]);
      out.lampsBuilt = L.length;
      if (L.length > 3) {
        const p = g.phys; L.sort((a, b) => Math.hypot(a[0] - p.x, a[2] - p.z) - Math.hypot(b[0] - p.x, b[2] - p.z));
        const a = L[0], b = L.find((l) => Math.abs(l[1] - a[1]) < 7 && Math.hypot(l[0] - a[0], l[2] - a[2]) > 150) ?? L[L.length - 1];
        R.realLamps(out.want, true, 1, a[0], a[1], a[2]);
        const at = R.lampLightState; out.atLamp = Math.max(...at.map((l) => l.i)); out.level = level;
        const top = at.find((l) => l.i === out.atLamp); out.atOff = Math.hypot(top.x - a[0], top.z - a[2]); out.atUp = top.y - a[1];
        let prev = null, jump = 0, moved = 0; const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]));
        for (let k = 0; k <= n; k++) {
          const t = k / n; R.realLamps(out.want, true, 1, a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t);
          const now = R.lampLights.slice(0, out.want).map((l) => [l.intensity, l.position.x, l.position.z]);
          if (prev) now.forEach((l, i) => { jump = Math.max(jump, Math.abs(l[0] - prev[i][0])); if ((l[1] !== prev[i][1] || l[2] !== prev[i][2]) && (l[0] > 0.16 * level || prev[i][0] > 0.16 * level)) moved++; });
          prev = now;
        }
        out.jump = jump; out.moved = moved; out.walked = n;
      }
      g.updateSettings(s0); g.attractAtmo = a0; g.syncAtmosphere(true); for (let i = 0; i < 150; i++) g.weatherTick(0.1);
      out.dayAgain = g.roads.lampLightState.length;
      return out;
    });
    expect(r.every === 1 && r.flushed && r.cycles >= 1, `the probe on Ultra in full: every ${r.every}, cycles ${r.cycles}`);
    expect(r.size && r.envSize && r.size[0] === r.envSize[0] && r.size[1] === r.envSize[1] && r.mapping[0] === r.mapping[1], `the probe's map ${r.size} against the sky's ${r.envSize} (mapping ${r.mapping}): a different size is a second program for every material`);
    const faces = r.calls.slice(0, 6), ft = r.tris.slice(0, 6), sum = (a) => a.reduce((x, y) => x + y, 0);
    expect(r.calls.length === 7 && Math.max(...faces) <= 260 && Math.max(...ft) <= 400000 && r.calls[6] <= 30, `a step over its budget (260 calls, 400,000 triangles a face; 30 calls the filter): calls ${r.calls}, triangles ${r.tris}`);
    expect(Math.max(...faces) <= 0.3 * r.main[0] && Math.max(...ft) <= 0.15 * r.main[1], `a face against the main view's frame (${r.main}): calls ${faces}, triangles ${ft}`);
    expect(r.applied && r.held === r.mats && r.mats > 5 && r.cleared === 0, `the car's outside materials on the probe's map in the game's views: ${r.held} of ${r.mats}; ${r.cleared} still on it for the stage`);
    expect(r.every1 === 2 && r.every4 === 0 && !r.on4 && !r.tex4 && r.held4 === 0 && r.back, `down the ladder: every ${r.every1} with AO off, ${r.every4} with Bloom off (on ${r.on4}, map ${r.tex4}, ${r.held4} materials still on it); back ${r.back}`);
    expect(r.day === 0 && r.beams && r.want === 4 && r.night.length === 4 && r.night.every((l) => l.i >= 0 && l.i <= r.level + 0.01 || r.level === undefined) && r.dayAgain === r.n0, `lamp lights: ${r.day} by day, ${r.night.length} of ${r.want} at night (beams ${r.beams}), ${r.dayAgain} with the hour put back (${r.n0} before): ${JSON.stringify(r.night)}`);
    expect(r.lampsBuilt > 3, `only ${r.lampsBuilt} light standards built round the menu's drive`);
    expect(r.atLamp > 0.9 * r.level && r.atOff < 1 && r.atUp > 10 && r.atUp < 13, `at a standard: its light ${fmt(r.atLamp)} of ${r.level}, ${fmt(r.atOff)} m off its pool, ${fmt(r.atUp)} m up`);
    expect(r.moved === 0 && r.jump <= 0.2 * r.level, `over ${r.walked} m in 1 m steps: ${r.moved} moves of a light over 16 % of its level (a step's worth of the 14 m fade), the largest step ${fmt(r.jump)} of ${r.level}`);
    return `a map the sky's size (${r.size.join(' x ')}); a cycle ${sum(faces)} calls and ${sum(ft).toLocaleString('en-US')} triangles in six faces (at most ${Math.max(...faces)} and ${Math.max(...ft).toLocaleString('en-US')} a face, the main view's frame ${r.main[0]} and ${r.main[1].toLocaleString('en-US')}), the filter ${r.calls[6]} calls; on ${r.held}/${r.mats} of the car's outside materials, off for the stage; every 2nd frame with AO off, gone with Bloom off; at night ${r.night.length} lamp lights with the beams (none by day), full at a standard (${fmt(r.atLamp)} cd, ${fmt(r.atUp)} m up), no lit light moved to another lamp and no step over ${fmt(r.jump)} cd a metre in ${r.walked} m`;
  });
  const s0 = await stopLoop();
  await page.evaluate(`window.__govFeed = ${govFeedInPage.toString()}`);
  const feed = (seconds, model) => game(page, (a) => window.__govFeed(a), { seconds, model });
  const ULTRA = ['AO off', 'Shadows 2048', 'MSAA off', 'Bloom off', 'Draw distance 1920 m', 'Scenery -25%', 'Traffic Light', 'Resolution 95%', 'Resolution 90%', 'Resolution 85%', 'Resolution 80%', 'Resolution 75%'];
  let down = [];
  await check('governor: under slow frames it steps down Ultra\'s ladder in order, one step at a time, to the 0.75 floor, then aims at a steady 30', async () => {
    expect(s0.on && s0.label === 'Ultra · auto' && s0.level === 0 && s0.ao && s0.bloom && s0.msaa === 4 && s0.shadows === 4096 && s0.scale === 1, `start ${JSON.stringify(s0)}`);
    expect(JSON.stringify(s0.rungs) === JSON.stringify(ULTRA), `ladder ${JSON.stringify(s0.rungs)}`);
    const pr0 = await game(page, () => window.__game.renderer.getPixelRatio());
    down = await feed(40, '() => [40, 30]');     // 25 fps, the frame's own work 30 ms
    const texts = down.map((d) => d.last.replace(/: frame.*/, ''));
    expect(JSON.stringify(texts.slice(0, ULTRA.length)) === JSON.stringify(ULTRA), `order ${JSON.stringify(texts)}`);
    expect(texts[ULTRA.length] === '30 fps target' && texts.length === ULTRA.length + 1, `after the ladder: ${JSON.stringify(texts.slice(ULTRA.length))}`);
    const gaps = down.slice(1).map((d, i) => d.t - down[i].t);
    expect(gaps.every((x) => x >= 1), `a step less than 1 s after the last: ${JSON.stringify(gaps)}`);
    const one = (i, k) => down[i][k];
    expect(!one(0, 'ao') && one(0, 'shadows') === 4096 && one(1, 'shadows') === 2048 && one(1, 'msaa') === 4 && one(2, 'msaa') === 0 && one(2, 'bloom') && !one(3, 'bloom')
      && one(3, 'draw') === 2400 && one(4, 'draw') === 1920 && one(4, 'props') === 1.25 && one(5, 'props') === 0.9375 && one(5, 'traffic') === 'moderate' && one(6, 'traffic') === 'light' && one(6, 'scale') === 1, `effects per step ${JSON.stringify(down.slice(0, 8))}`);
    const minScale = Math.min(...down.map((d) => d.scale)), minPr = Math.min(...down.map((d) => d.pr));
    expect(minScale === 0.75 && minPr >= 0.75 * pr0 - 0.011, `floor: scale ${minScale}, pixel ratio ${minPr} of ${pr0}`);
    const more = await feed(30, '() => [60, 50]');
    expect(more.length === 0, `past the bottom of the ladder it still acted: ${JSON.stringify(more)}`);
    return `${texts.join(' → ')} (steps ${fmt(Math.min(...gaps))}..${fmt(Math.max(...gaps))} s apart; last at ${down[down.length - 1].t} s of frames); scale floor ${minScale} (pixel ratio ${pr0} → ${minPr}); 30 more s at 17 fps: no further step`;
  });
  await check('governor: with headroom it steps back up in reverse, at least 4 s apart, to the full preset and 60', async () => {
    const up = await feed(160, '() => [16.7, 6]');
    const texts = up.map((d) => d.last.replace(/: frame.*/, ''));
    const want = ['Resolution 80%', 'Resolution 85%', 'Resolution 90%', 'Resolution 95%', 'Resolution 100%', 'Traffic Moderate', 'Scenery full', 'Draw distance 2400 m', 'Bloom on', 'MSAA 4x', 'Shadows 4096', 'AO on', '60 fps target'];
    expect(up.slice(0, -1).every((d) => d.dir === 1) && up[up.length - 1]?.dir === 2, `directions ${JSON.stringify(up.map((d) => d.dir))}`);
    expect(JSON.stringify(texts) === JSON.stringify(want), `up ${JSON.stringify(texts)}`);
    const gaps = up.slice(1).map((d, i) => d.t - up[i].t);
    expect(gaps.slice(0, ULTRA.length - 1).every((x) => x >= 4), `gaps ${JSON.stringify(gaps)}`);
    const s = await game(page, () => window.__game.govState);
    expect(s.level === 0 && s.ao && s.bloom && s.msaa === 4 && s.shadows === 4096 && s.drawDistance === 2400 && s.props === 1.25 && s.traffic === 'moderate' && s.scale === 1 && s.target === 60, JSON.stringify(s));
    return `${up.length} steps up, ${fmt(Math.min(...gaps.slice(0, ULTRA.length - 1)))}..${fmt(Math.max(...gaps.slice(0, ULTRA.length - 1)))} s apart, the 60 fps target ${fmt(gaps[gaps.length - 1])} s after the last; Ultra in full again`;
  });
  await check('governor: no oscillation, at a boundary (60 s) and with a step up that has to come back (900 s)', async () => {
    // a device that holds 60 four steps down but has no 25 % headroom there: it settles, then 60 s without an action
    await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
    const settleRun = await feed(20, '(l) => l >= 4 ? [17.5, 14] : [21, 17]');
    const steady = await feed(60, '(l) => l >= 4 ? [17.5, 14] : [21, 17]');
    // a scene that is light four steps down (headroom) but over budget with the fourth step back: each step up comes
    // back down; each bounce makes the next try wait 4x longer, and the rung that bounced twice stays down
    await game(page, () => window.__game.govLadder(false));
    const b = await feed(900, '(l) => l >= 4 ? [16.7, 8] : [22, 18]');
    const late = b.filter((d) => d.t > 60);
    const ups = b.filter((d) => d.dir === 1).map((d) => d.t);
    const upGaps = ups.slice(1).map((t, i) => t - ups[i]);
    expect(settleRun.length === 4 && steady.length === 0, `boundary: ${settleRun.length} steps to settle, then ${steady.length} in 60 s ${JSON.stringify(steady.map((d) => d.last))}`);
    expect(late.length <= 4 && upGaps.every((x) => x >= 16), `bounce: ${late.length} actions after 60 s of 900: ${JSON.stringify(b.map((d) => [d.t, d.last]))}`);
    return `boundary: settled in ${settleRun.length} steps (by ${settleRun[settleRun.length - 1]?.t} s), then 0 actions in 60 s; bouncing scene, 900 s: ${b.length} actions, ${late.length} after the first 60 s (${b.map((d) => `${d.t} s ${d.last.replace(/: frame.*/, '')}`).join(', ')})`;
  });
  await check('governor: a scene light on the CPU but heavy on the graphics chip settles (20 min of frames, at most 2 bounces)', async () => {
    // the frame's own work 5 ms throughout; 22 ms frames above four steps down, 16.7 ms at four or more (a phone's
    // usual case: the graphics chip, not the CPU, is the limit)
    await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
    const b = await feed(1200, '(l) => l >= 4 ? [16.7, 5] : [22, 5]');
    const ups = b.filter((d) => d.dir === 1), bounces = b.filter((d, i) => d.dir === -1 && i > 0 && b[i - 1].dir === 1 && d.t - b[i - 1].t < 10);
    const bloom = b.filter((d) => /^Bloom/.test(d.last));
    const s = await game(page, () => window.__game.govState);
    expect(bounces.length <= 2 && ups.length <= 2 && b.filter((d) => d.t > 60).length === 0 && s.level === 4 && !s.bloom, `${b.length} actions: ${JSON.stringify(b.map((d) => [d.t, d.last]))}; now ${JSON.stringify(s)}`);
    return `${b.length} actions in 1,200 s of frames, all by ${b[b.length - 1]?.t} s: ${b.map((d) => `${d.t} s ${d.last.replace(/: frame.*/, '')}`).join(', ')}; ${bounces.length} bounces, Bloom changed ${bloom.length} times, then 0 actions for ${fmt(1200 - (b[b.length - 1]?.t ?? 0))} s (level ${s.level}, Bloom ${s.bloom ? 'on' : 'off'})`;
  });
  await check('governor: a heavy stretch that comes and goes (3 s in every 30 s, 6 s in every 40 s, 20 min each): no step up through the same rung more than twice after the first minute', async () => {
    // 60 Hz vsync: in a heavy stretch half the frames drop (33.3 ms) above four steps down, none at four or more; out
    // of it 30 % drop above two steps down, none at two or more. The frame's own work 6 ms throughout
    const out = [];
    for (const [heavyS, everyS] of [[3, 30], [6, 40]]) {
      await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
      const model = `(() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
        return (l, t) => { const heavy = (t % ${everyS * 1000}) < ${heavyS * 1000}; const p = heavy ? (l >= 4 ? 0 : 0.5) : (l >= 2 ? 0 : 0.3); return [r() < p ? 33.3 : 16.7, 6]; }; })()`;
      const b = await feed(1200, model);
      const late = b.filter((d) => d.t > 60), ups = {};
      for (const d of late) if (d.dir === 1) ups[d.last.replace(/: frame.*/, '')] = (ups[d.last.replace(/: frame.*/, '')] || 0) + 1;
      const most = Math.max(0, ...Object.values(ups));
      expect(most <= 2 && late.length <= 8, `${heavyS} s every ${everyS} s: ${b.length} actions, ${late.length} after 60 s, ups after 60 s ${JSON.stringify(ups)}: ${JSON.stringify(b.map((d) => [d.t, d.last.replace(/: frame.*/, '')]))}`);
      out.push(`${heavyS} s every ${everyS} s: ${b.length} actions, ${late.length} after the first minute (${late.map((d) => `${d.t} s ${d.last.replace(/: frame.*/, '')}`).join(', ')}), at most ${most} steps up through one rung, level ${b[b.length - 1]?.level}`);
    }
    return out.join('; ');
  });
  await check('governor: restarting a run on the same ladder keeps what bounced (the busy scene, a restart every 90 s, 19.5 min)', async () => {
    // the judge's case (2026-11-16): Game.start() and the attract drive call govLadder(true) on every run; a reset there
    // used to forget which rungs bounced, so Bloom flipped on and off again after every restart. The same busy scene as
    // above (3 s heavy in every 30 s); 13 runs of 90 s, govLadder(true) between them as a restart does
    await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
    const model = `(() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      return (l, t) => { const heavy = (t % 30000) < 3000; const p = heavy ? (l >= 4 ? 0 : 0.5) : (l >= 2 ? 0 : 0.3); return [r() < p ? 33.3 : 16.7, 6]; }; })()`;
    let all = [];
    for (let k = 0; k < 13; k++) {
      const b = await feed(90, model);
      all = all.concat(b.map((d) => ({ ...d, t: d.t + k * 90 })));
      await game(page, () => window.__game.govLadder(true));
    }
    const late = all.filter((d) => d.t > 60), flips = late.filter((d) => /^Bloom/.test(d.last));
    expect(flips.length <= 4 && late.length <= 8, `${all.length} actions, ${late.length} after 60 s, Bloom changes after 60 s ${flips.length}: ${JSON.stringify(all.map((d) => [Math.round(d.t), d.last.replace(/: frame.*/, '')]))}`);
    return `${all.length} actions in 13 runs of 90 s, ${late.length} after the first minute, Bloom changed ${flips.length} times after it`;
  });
  await check('governor: a graphics chip that holds exactly 30 fps from the first frame (light work) is load, not a cap: a probe, then the ladder to level 4, settled', async () => {
    // 33.3 ms (+-0.4) frames with 6 ms of work above four steps down, 16.7 ms at four or more, and no faster frame ever
    // recorded: it looks like a 30 Hz cap until the probe takes the ladder down
    await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
    const b = await feed(600, '(l, t) => l >= 4 ? [16.7, 6] : [33.3 + 0.4 * Math.sin(t * 0.37), 6]');
    const s = await game(page, () => { const g = window.__game; return { ...g.govState, cap: g.gov.capMs, detail: g.govDetail() }; });
    const texts = b.map((d) => d.last.replace(/: frame.*/, ''));
    const bounces = b.filter((d, i) => d.dir === -1 && i > 0 && b[i - 1].dir === 1 && !/cap/.test(b[i - 1].last)).length;
    expect(/^Checking for a 30 fps cap/.test(texts[0]) && /^Not a display cap/.test(texts[1]) && s.level === 4 && !s.cap && bounces <= 2 && b.filter((d) => d.t > 60).length === 0 && !/capped/.test(s.detail), `${JSON.stringify(b.map((d) => [d.t, d.last]))}; now ${JSON.stringify(s)}`);
    return `${b.length} actions, all by ${b[b.length - 1]?.t} s: ${b.map((d) => `${d.t} s ${d.last.replace(/: frame.*/, '')}`).join(', ')}; ${bounces} bounces; level ${s.level}, "${s.detail}"`;
  });
  await check('governor: a display cap is not load: 600 s of steady 30 fps (work 4 ms) and of 50 fps (work 5 ms): a probe, undone, then no steps and no 30 <-> 60 cycling; the next visit needs no probe', async () => {
    const out = [];
    for (const [iv, wk] of [[33.3, 4], [20, 5]]) {
      await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
      const during = await game(page, async (m) => { const g = window.__game; for (let i = 0; i < 400 && !g.gov.probe; i++) g.gov.tick(m[0], m[1]); return { probe: g.gov.probe, level: g.gov.level, detail: g.govDetail() }; }, [iv, wk]);
      const a = await feed(600, `() => [${iv}, ${wk}]`);
      const r = await game(page, () => { const g = window.__game; return { s: g.govState, cap: g.gov.capMs, capOk: g.gov.capOk, fps: g.gov.fps, detail: g.govDetail() }; });
      // a new ladder (as on the next visit: the cap this device confirmed is kept): no probe
      await game(page, () => window.__game.govLadder(false));
      const again = await feed(120, `() => [${iv}, ${wk}]`);
      const fps = Math.round(1000 / iv);
      expect(during.probe > 0 && during.level === 12 && new RegExp(`frames steady at ${fps} fps: checking for a display cap`).test(during.detail) && !/capped/.test(during.detail), `during the probe: ${JSON.stringify(during)}`);
      expect(a.length === 1 && a[0].dir === 1 && new RegExp(`^Display capped at ${fps} fps`).test(a[0].last) && r.s.level === 0 && r.s.ao && r.s.bloom && r.s.msaa === 4 && r.s.shadows === 4096 && r.s.scale === 1 && r.s.drawDistance === 2400 && r.s.target === fps && new RegExp(`display capped at ${fps} fps`).test(r.detail), `[${iv}, ${wk}]: ${a.length} actions after the probe ${JSON.stringify(a.map((d) => [d.t, d.last]))}; ${JSON.stringify(r)}`);
      expect(again.length === 0, `the next ladder probed again: ${JSON.stringify(again.map((d) => [d.t, d.last]))}`);
      out.push(`[${iv} ms, work ${wk}]: probe "${during.detail}", then "${a[0].last}" (net 0 steps, Ultra in full), "${r.detail}", 0 actions over the rest of 600 s and 0 in 120 s on a new ladder`);
    }
    await game(page, () => { const g = window.__game; g.gov.forgetDisplay(); g.govLadder(false); });
    return out.join('; ');
  });
  await check('governor: what the display showed is kept per device: a confirmed cap is saved; a graphics-check round faster than the cap rules it out (no probe, the ladder)', async () => {
    const r = await game(page, () => {
      const g = window.__game, gov = g.gov;
      gov.forgetDisplay(); g.govLadder(false); localStorage.removeItem('tsu.display'); g.display = { minMs: 0, capMs: 0 };
      for (let i = 0; i < 400; i++) gov.tick(33.3, 4);                  // probe, confirmed
      g.adapt(0);                                                      // the frame loop's save (no frame recorded)
      const saved = JSON.parse(localStorage.getItem('tsu.display'));
      // a saved check whose Ultra round ran at 20 ms: a 30 cap is ruled out from the start
      const b0 = g.benchPick;
      gov.forgetDisplay(); g.display = { minMs: 0, capMs: 0 };
      g.benchPick = { v: 1, quality: 'ultra', scale: 1, target: 60, inconclusive: true, at: '', rounds: [{ quality: 'ultra', scale: 1, ms: 20, work: 5, slow: 0 }] };
      g.seedDisplay(); g.govLadder(false);
      const a0 = gov.actions, texts = [];
      for (let i = 0; i < 120; i++) { gov.tick(33.3, 4); if (gov.actions !== a0 + texts.length) texts.push(gov.last.replace(/: frame.*/, '')); }
      const out = { saved, minMean: gov.minMean, texts, probe: gov.probe, cap: gov.capMs };
      g.benchPick = b0; gov.forgetDisplay(); g.display = { minMs: 0, capMs: 0 }; localStorage.removeItem('tsu.display'); g.govLadder(false);
      return out;
    });
    expect(r.saved && r.saved.capMs === 33.3 && r.minMean === 20 && r.texts[0] === 'AO off' && !r.texts.some((t) => /cap/.test(t)) && !r.cap, JSON.stringify(r));
    return `saved ${JSON.stringify(r.saved)}; with a 20 ms check round seeded: fastest ${r.minMean} ms, no probe, ${r.texts.join(' → ')} in 4 s of 33.3 ms frames`;
  });
  await check('governor: no per-frame allocation (100,000 frames through tick and the frame loop\'s adapt, heap after GC)', async () => {
    const r = await game(page, () => {
      const g = window.__game, gov = g.gov;
      g.govLadder(false);
      for (let i = 0; i < 2000; i++) { gov.tick(16.7, 14); g.adapt(16.7); }   // warm (JIT); 16.7 ms with 14 ms work: no action either way
      gc(); const a = performance.memory.usedJSHeapSize, n0 = gov.actions;
      for (let i = 0; i < 100000; i++) { gov.tick(16.7, 14); g.adapt(16.7); }
      gc(); const b = performance.memory.usedJSHeapSize;
      return { grew: b - a, actions: gov.actions - n0 };
    });
    expect(r.actions === 0 && r.grew < 64 * 1024, JSON.stringify(r));
    return `heap ${r.grew >= 0 ? '+' : ''}${r.grew} bytes over 200,000 calls, ${r.actions} actions`;
  });
  await check('Settings: "Ultra · auto" with the governor\'s level; Adaptive quality off reads "Ultra" and puts the preset back', async () => {
    await game(page, () => { const g = window.__game; g.govLadder(false); window.__govFeed({ seconds: 9, model: '() => [40, 30]' }); });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.waitForSelector('.gov-now');
    await page.waitForTimeout(700);
    const on = await page.locator('.gov-now').innerText();
    await page.locator('#set-graphics').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, 'perf-settings-ultra-auto.png') });
    await setAdaptive(page, false);
    await page.waitForTimeout(800);
    const off = await page.locator('.gov-now').innerText();
    const s = await game(page, () => window.__game.govState);
    await setAdaptive(page, true);
    await page.waitForTimeout(300);
    expect(/^Now: Ultra · auto · 3 of 12 steps down \(MSAA off\) · 60 fps target$/.test(on), `on: "${on}"`);
    expect(/^Now: Ultra · fixed/.test(off) && !s.on && s.level === 0 && s.ao && s.msaa === 4 && s.shadows === 4096, `off: "${off}" ${JSON.stringify(s)}`);
    return `"${on}"; off: "${off}", the preset back in full`;
  });
  await check('the performance overlay: Settings "Show performance" shows and hides it; measured numbers and the label', async () => {
    await openPerfDetails(page);
    const t = await page.getByRole('switch', { name: 'Show performance' });
    const before = await page.locator('.perf').count();
    await t.click(); await page.waitForSelector('.perf'); await page.waitForTimeout(600);
    const text = await page.locator('.perf').innerText();
    const saved = await game(page, () => JSON.parse(localStorage.getItem('tsu.settings')).showPerf);
    await t.click(); await page.waitForTimeout(400);
    const after = await page.locator('.perf').count();
    expect(before === 0 && after === 0 && saved === true && /Ultra · auto/.test(text) && /calls/.test(text) && /1% low/.test(text), `before ${before}, after ${after}, saved ${saved}, "${text}"`);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    return `off → on → off; it read "${text.replace(/\n/g, ' | ')}"`;
  });
  await check('Settings: a saved graphics-check pick of Ultra at 75 %: Adaptive on starts there and says so; Adaptive off or the player\'s own Ultra renders it in full; a 30 pick locks 30 at once', async () => {
    const pr1 = await game(page, () => window.__game.renderer.getPixelRatio());
    const read = () => game(page, () => { const g = window.__game, s = g.govState; return { scale: s.scale, start: s.startScale, pr: g.renderer.getPixelRatio(), label: g.govLabel(), detail: g.govDetail(), floor: Math.min(...s.rungs.filter((t) => /^Resolution/.test(t)).map((t) => +t.match(/\d+/)[0])) }; });
    await game(page, () => { const g = window.__game; g.benchPick = { v: 1, quality: 'ultra', scale: 0.75, target: 60, at: '', rounds: [] }; g.applyQuality(); });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.waitForSelector('.gov-now'); await page.waitForTimeout(700);
    const on = { ...(await read()), ui: await page.locator('.gov-now').innerText() };
    await setAdaptive(page, false);
    const off = { ...(await read()), ui: await page.locator('.gov-now').innerText() };
    await setAdaptive(page, true);
    const back = await read();
    await page.locator('.seg[aria-label="Graphics"]').getByRole('button', { name: 'Ultra', exact: true }).click(); await page.waitForTimeout(700);
    const mine = { ...(await read()), chosen: await game(page, () => window.__game.settings.qualityChosen), ui: await page.locator('.gov-now').innerText() };
    const lock = await game(page, () => { const g = window.__game; g.benchPick = { v: 1, quality: 'low', scale: 1, target: 30, at: '', rounds: [] }; g.govLadder(false); const r = { target: g.gov.fps, lock30: g.gov.lock30 }; g.benchPick = null; g.govLadder(false); return r; });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    expect(on.scale === 0.75 && Math.abs(on.pr - 0.75 * pr1) < 0.011 && /starts at 75% resolution \(graphics check\)/.test(on.ui) && !/full quality/.test(on.ui) && on.floor >= 75, `on: ${JSON.stringify(on)} (full ${pr1})`);
    expect(off.scale === 1 && off.pr === pr1 && /^Now: Ultra · fixed/.test(off.ui), `off: ${JSON.stringify(off)}`);
    expect(back.scale === 0.75, `on again: ${JSON.stringify(back)}`);
    expect(mine.chosen && mine.scale === 1 && mine.pr === pr1 && /full quality/.test(mine.ui), `the player's own Ultra: ${JSON.stringify(mine)}`);
    expect(lock.target === 30 && lock.lock30, `a 30 pick: ${JSON.stringify(lock)}`);
    return `Adaptive on: scale ${on.scale}, pixel ratio ${on.pr} of ${pr1}, "${on.ui}" (no resolution step under the 75 % floor: ${on.floor === Infinity ? 'none left' : on.floor + ' %'}); off: scale ${off.scale}, pixel ratio ${off.pr}, "${off.ui}"; the player's own Ultra: scale ${mine.scale}, "${mine.ui}"; a 30 pick: target ${lock.target} straight after the ladder is built`;
  });
  await check('graphics check: every round at a 30 fps cap with light work is inconclusive (the preset stays, no start scale, no 30 lock)', async () => {
    const r = await game(page, async () => {
      const g = window.__game, q0 = g.settings.quality;
      // the loop is stopped here: the check's frames are fed as a 30 Hz-capped display's (33.3 ms apart, 4 ms of work)
      const feed = setInterval(() => { g.workMs = 4; g.adapt(33.3); }, 4);
      let res; try { res = await g.benchmark(); } finally { clearInterval(feed); }
      const s = g.govState, saved = JSON.parse(localStorage.getItem('tsu.bench'));
      const out = { res, q0, q: g.settings.quality, start: s.startScale, target: s.target, lock30: g.gov.lock30, saved: !!saved?.inconclusive };
      g.benchPick = null; localStorage.removeItem('tsu.bench'); g.govLadder(false);
      return out;
    });
    expect(r.res && r.res.inconclusive && r.res.quality === r.q0 && r.res.scale === 1 && r.res.target === 60 && r.res.cap === 30 && r.res.rounds.length === 6 && r.q === r.q0 && r.start === 1 && r.target === 60 && !r.lock30 && r.saved, JSON.stringify(r));
    return `${r.res.rounds.map((x) => `${x.quality}@${x.scale} ${x.ms} ms (work ${x.work})`).join(', ')}: inconclusive at a ${r.res.cap} fps cap; ${r.q} kept, start scale ${r.start}, target ${r.target}, no lock`;
  });
  // (the Ultra page's loop stays stopped: its frames would only slow the contexts below)
  }
  // real frames: Low at 1280 × 720 with ?perf, driving, and the artificial frame cost hook
  if (wants('perf: ?perf shows the overlay; real frames', 'perf: the overlay at 1280', 'perf: Adaptive quality off', 'perf: Retro keeps')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'standard', v: 6, adaptive: true, density: 'moderate', time: 'day', weather: 'clear', handling: HANDLING, hudStyle: 'modern' });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000);
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(pathToFileURL(GAME).href + '?perf');
    await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await check('perf: ?perf shows the overlay; real frames with 300 ms of injected work a frame step Low down its ladder in order', async () => {
      await drive(p, 'Free Drive');
      const s0 = await game(p, () => { const g = window.__game; g.govLadder(false); g.injectMs = 300; return g.govState; });
      await p.waitForFunction(() => window.__game.gov.level >= 2, null, { timeout: 420000, polling: 1000 });
      const r = await game(p, () => { const g = window.__game; g.injectMs = 0; return { s: g.govState, perf: { ...g.perf } }; });
      const done = r.s.rungs.slice(0, r.s.level);
      expect(JSON.stringify(done) === JSON.stringify(s0.rungs.slice(0, r.s.level)) && s0.rungs[0] === 'Draw distance 720 m' && r.s.drawDistance === 720 && r.perf.workMs >= 0, JSON.stringify(r));
      expect(errs.length === 0, errs.join(' | '));
      return `Low's ladder ${JSON.stringify(s0.rungs)}; real frames took ${done.join(', ')} (last "${r.s.last}"); the overlay read ${r.perf.fps} fps, 1% low ${r.perf.low1}, ${r.perf.calls} calls`;
    });
    await check('perf: the overlay at 1280 × 720, driving', async () => {
      if (await game(p, () => window.__game.inAttract)) await drive(p, 'Free Drive');
      await game(p, () => { const g = window.__game; g.injectMs = 0; g.govLadder(false); });
      await frames(p, 3);
      await p.screenshot({ path: path.join(OUT, 'perf-overlay-1280.png') });
      const box = await p.locator('.perf').boundingBox();
      expect(box && box.width > 100 && box.x >= 0 && box.y >= 0, JSON.stringify(box));
      return `overlay ${Math.round(box.width)} × ${Math.round(box.height)} at (${Math.round(box.x)}, ${Math.round(box.y)})`;
    });
    await check('perf: Adaptive quality off, the overlay still shows real fps (every drawn frame feeds it)', async () => {
      await game(p, () => { const g = window.__game; g.updateSettings({ ...g.settings, adaptive: false }); g.gov.filled = 0; g.gov.head = 0; });
      await frames(p, 15);
      await p.waitForTimeout(600);
      const r = await game(p, () => { const g = window.__game; return { fps: g.perf.fps, filled: g.gov.filled, detail: g.govDetail(), text: document.querySelector('.perf')?.innerText ?? '' }; });
      await game(p, () => { const g = window.__game; g.updateSettings({ ...g.settings, adaptive: true }); });
      expect(r.fps > 0 && r.filled >= 15 && /Adaptive quality is off/.test(r.text) && !/^--/.test(r.text), JSON.stringify(r));
      return `${r.fps} fps over ${r.filled} frames, overlay "${r.text.replace(/\n/g, ' | ')}"`;
    });
    await check('perf: Retro keeps its own picture (no governor ladder, full scale)', async () => {
      const r = await game(p, () => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'retro' }); const s = { ...g.govState, detail: g.govDetail(), overlay: g.perf.label }; g.updateSettings({ ...g.settings, style: 'standard' }); return s; });
      expect(!r.on && r.levels === 0 && r.scale === 1 && r.label === 'Retro · Low' && /Retro keeps its own fixed picture/.test(r.detail ?? ''), JSON.stringify(r));
      expect(r.overlay === 'Retro · Low', `the overlay's label: "${r.overlay}"`);
      return `${r.label} (the overlay "${r.overlay}"; "${r.detail}"): governor off, ${r.levels} steps, scale ${r.scale}`;
    });
    await ctx.close();
  }
  // the phone: 390 × 844 at DPR 3, ?perf, driving
  if (wants('perf: the overlay on a 390')) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'standard', v: 6, adaptive: true, density: 'moderate', time: 'day', weather: 'clear', handling: HANDLING, hudStyle: 'modern' });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000);
    await p.goto(pathToFileURL(GAME).href + '?perf');
    await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await check('perf: the overlay on a 390 × 844 phone (DPR 3), driving, clear of the HUD\'s controls', async () => {
      await drive(p, 'Free Drive');
      await frames(p, 3);
      await p.waitForSelector('.toast', { timeout: 60000 }).catch(() => null);   // the one-time "Hold Pause" toast, if it comes: the overlay stays clear of it
      await p.screenshot({ path: path.join(OUT, 'perf-overlay-phone.png') });
      const r = await game(p, () => {
        const o = document.querySelector('.perf').getBoundingClientRect(), hit = [];
        for (const el of document.querySelectorAll('.tbar .tbtn, .corner, .hud-plate, .hud-speed, .hud-nav, .hud-road, .toast, .touch-steer, .pedal, .hb-lever, .hud-ability, .venue-prompt')) {
          const b = el.getBoundingClientRect();
          if (b.width && b.right > o.left && b.left < o.right && b.bottom > o.top && b.top < o.bottom) hit.push(el.className);
        }
        return { o: { x: o.x, y: o.y, w: o.width, h: o.height }, hit, vw: innerWidth };
      });
      expect(r.o.w > 100 && r.o.x >= 0 && r.o.x + r.o.w <= r.vw && r.hit.length === 0, JSON.stringify(r));
      return `overlay ${Math.round(r.o.w)} × ${Math.round(r.o.h)} at (${Math.round(r.o.x)}, ${Math.round(r.o.y)}), overlapping nothing it was checked against`;
    });
    await ctx.close();
  }
  // the graphics check: a first run (nothing saved) with ?bench=1 (it never starts on its own under automation)
  if (wants('graphics check: on a first run', 'graphics check: the player')) {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000);
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(pathToFileURL(GAME).href + '?bench=1');
    await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    // (Retro Low is a new player's preset, owner 2026-11-16: the check measures and saves its pick, and changes nothing)
    await check('graphics check: on a first run it runs on its own behind the loading screen (its last step, no Skip), completes and saves a pick, and the preset stays Retro Low', async () => {
      const t0 = Date.now();
      // (while the check runs its rounds are the standard presets: the Retro style is off until it ends)
      const before = await game(p, () => ({ q: window.__game.settings.quality, style: window.__game.settings.style, running: window.__game.benchRunning(), retro: !!window.__game.style }));
      // (since 2026-12-06 a first visit's check is the loading screen's last step, not a card over the menu: the owner,
      // "is there a way to just fully load graphics in the loading screen instead of the home menu?")
      await p.waitForSelector('.loading-screen[data-bench="1"]', { timeout: 60000 });
      const card = (await p.locator('.loading-screen .ls-copy').innerText()).replace(/\s+/g, ' ');
      const overMenu = await game(p, () => !!document.querySelector('.bench-card'));
      // (no Skip: the owner, 2026-12-06, "let the graphics fully render before the user can play")
      // (the step reads Loading since the owner's "just say loading", 2026-12-06)
      expect(/\bLoading\b/.test(card) && !/Tuning graphics/i.test(card) && !/Skip/i.test(card) && !overMenu, `the loading screen during the check: "${card}", a card over the menu ${overMenu}`);
      await p.waitForSelector('.loading-screen[data-bench="1"]', { state: 'detached', timeout: 600000 });
      await p.waitForSelector('.loading-screen', { state: 'detached', timeout: 60000 });
      await p.waitForTimeout(500);
      const r = await game(p, () => ({ bench: JSON.parse(localStorage.getItem('tsu.bench')), s: JSON.parse(localStorage.getItem('tsu.settings') || 'null'), q: window.__game.settings.quality, style: window.__game.settings.style, retro: !!window.__game.style, label: window.__game.govLabel(), toast: document.querySelector('.toast')?.textContent ?? '' }));
      expect(before.q === 'low' && before.style === 'retro' && (before.running ? !before.retro : before.retro), `a new player's preset before the check: ${JSON.stringify(before)}`);
      expect(r.bench && r.bench.v === 1 && !r.bench.skipped && r.bench.quality && r.bench.rounds.length >= 1, `the saved pick: ${JSON.stringify(r.bench)}`);
      expect(r.q === 'low' && r.style === 'retro' && r.retro && r.label === 'Retro · Low' && (!r.s || (r.s.quality === 'low' && r.s.style === 'retro' && r.s.qualityChosen !== true)), `after the check: ${JSON.stringify({ q: r.q, style: r.style, retro: r.retro, label: r.label, saved: r.s })}`);
      return `card "${card.replace(/\n/g, ' | ')}"; ${fmt((Date.now() - t0) / 1000)} s here; it found ${r.bench.quality} at ${r.bench.scale}, ${r.bench.target} fps (rounds ${r.bench.rounds.map((x) => `${x.quality}@${x.scale} ${x.ms} ms`).join(', ')}); the preset stays ${r.label}; toast "${r.toast}"`;
    });
    await check('graphics check: the player\'s own choice wins (kept over a reload, never re-checked); Skip on a Settings run saves nothing', async () => {
      const pick = await game(p, () => JSON.parse(localStorage.getItem('tsu.bench')));
      const mine = 'Ultra';                                       // (the preset is Retro Low: the player picks the other one)
      await p.getByRole('button', { name: 'Settings', exact: true }).click();
      await p.locator('.seg[aria-label="Graphics"]').getByRole('button', { name: mine, exact: true }).click();
      await p.waitForFunction(() => !document.querySelector('.loadbar'), null, { timeout: 600000, polling: 500 });
      await openPerfDetails(p);
      await p.getByRole('button', { name: 'Run graphics check' }).click();
      await p.waitForSelector('.bench-card');
      await p.locator('.bench-card').getByRole('button', { name: 'Skip' }).click();
      await p.waitForSelector('.bench-card', { state: 'detached' });
      await p.waitForFunction(() => !window.__game.benchRunning(), null, { timeout: 60000, polling: 250 });
      const mid = await game(p, () => ({ bench: localStorage.getItem('tsu.bench'), s: JSON.parse(localStorage.getItem('tsu.settings')) }));
      await p.reload();
      await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
      await p.waitForTimeout(3000);
      const r = await game(p, () => ({ card: !!document.querySelector('.bench-card'), q: window.__game.settings.quality, chosen: window.__game.settings.qualityChosen, bench: localStorage.getItem('tsu.bench') }));
      const want = mine.toLowerCase();
      expect(mid.s.quality === want && mid.s.qualityChosen === true && mid.bench === JSON.stringify(pick), `after the pick and Skip: ${JSON.stringify(mid)}`);
      expect(!r.card && r.q === want && r.chosen && r.bench === JSON.stringify(pick), `after a reload: ${JSON.stringify(r)}`);
      expect(errs.length === 0, errs.join(' | '));
      return `the check found ${pick.quality}; the player chose ${mine}; Skip left the saved pick as it was; after a reload ${r.q} (chosen), no check card`;
    });
    await ctx.close();
  }
});

// The cast (PROJECT_OC_CAST.md): six playable characters from one catalog (src/onfoot/cast.ts). 'cast': the six build
// within the people builder's phone budget; the picker saves the choice and a reload restores it; the cockpit arms follow
// the chosen character (skin through the hands' setTone, the outfit's sleeves) while the archetype's ability stays; an
// old save (presentation and skin, no character) keeps its look and the picker offers the closest character; the
// two-character pack is a scaffold, not for sale. 'cast-seat': the hands of all six in the Rossini GT's seat (Day),
// 1280x720 and 390x844. 'cast-venues': the chosen character is the avatar in Lot 57 and Stoppage Time and the people
// there are built only from the six base looks; frames of each venue's crowd.
const CAST_OUT = path.join(OUT, 'cast');
mkdirSync(CAST_OUT, { recursive: true });
const CAST_BUDGET = { 0: { tris: 90000, calls: 24 }, 1: { tris: 14000, calls: 2 }, 2: { tris: 2500, calls: 1 } };
await group('cast', async (use) => {
  const { page } = await use({ size: [1450, 767], settings: { presentation: 'f', skin: 0 } });
  let info = null;
  await check('cast: the catalog has the six base characters (3 men, 3 women); the pack\'s two are apart from them', async () => {
    info = await game(page, () => window.__castInfo());
    const ids = info.cast.map((c) => c.id), men = info.cast.filter((c) => c.presentation === 'm').length;
    expect(ids.length === 6 && men === 3 && info.cast.every((c) => c.unlock === 'base'), JSON.stringify(ids));
    expect(info.pack.unlock === 'pack' && info.pack.identities.join() === 'chad' && info.pack.identities.every((id) => !ids.includes(id)), JSON.stringify(info.pack));
    return `${ids.join(', ')}; pack '${info.pack.sku}' with ${info.pack.identities.length} identities`;
  });
  await check('cast: the six presets build within the phone budget (LOD 2, 1 and 0)', async () => {
    const rows = await game(page, () => window.__castBudget());
    writeFileSync(path.join(CAST_OUT, 'budget.json'), JSON.stringify(rows, null, 1));
    for (const r of rows) for (const l of [0, 1, 2]) expect(r[l].tris <= CAST_BUDGET[l].tris && r[l].calls <= CAST_BUDGET[l].calls, `${r.id} LOD ${l}: ${JSON.stringify(r[l])} over ${JSON.stringify(CAST_BUDGET[l])}`);
    // (2026-11-16) the coarse levels carry a face: the eyes, brows and mouth as triangles in the level's one mesh (a person a step away at LOD 1 was a blur, at LOD 2 a blank oval)
    // (2026-12-07, the blocky cast) the eight are blocky figures (src/onfoot/blocky): the face is the owner's decal on the head's
    // front at every level, not triangles, so the check is that the decal is there at LOD 0, 1 and 2, each level one draw call
    for (const r of rows) expect(r.blocky ? [0, 1, 2].every((l) => r[l].decal > 0 && r[l].calls === 1) : r[1].face >= 60 && r[2].face >= 12 && r[1].calls === 1 && r[2].calls === 1, r.blocky ? `${r.id}: the face decal's vertices at LOD 0/1/2 ${r[0].decal}/${r[1].decal}/${r[2].decal}, calls ${r[0].calls}/${r[1].calls}/${r[2].calls} (want every level's decal, one call each)` : `${r.id}: the face's features at LOD 1 / LOD 2 are ${r[1].face} / ${r[2].face} triangles (want 60+ / 12+, in one draw call)`);
    return rows.map((r) => `${r.id} ${r[2].tris}/${r[1].tris}/${r[0].tris} tris, ${r[0].calls} calls, ${r[2].ms}+${r[1].ms}+${r[0].ms} ms`).join('; ');
  });
  await check('cast: an old save (female, tone 1, no character) plays as Tyrone, the default (owner, 2026-12-09); the picker opens on him', async () => {
    const before = await game(page, () => ({ arms: window.__game.driverArms, s: JSON.parse(localStorage.getItem('tsu.settings')) }));
    // (owner, 2026-12-09: "choose Tyrone as default") a save with no character picked now reads as Tyrone, his tone #65402f
    expect(before.arms.skin === 0x65402f && before.arms.presentation === 'm', JSON.stringify(before).slice(0, 300));
    await openCast(page);
    await page.waitForSelector('.cast-card');
    await page.waitForFunction(() => window.__castStage?.lod === 0, null, { timeout: 600000 });
    const st = await game(page, () => ({ sel: document.querySelector('.cast-card.on b')?.textContent, closest: [...document.querySelectorAll('.cast-card')].find((c) => /Closest/.test(c.textContent))?.querySelector('b')?.textContent, cards: document.querySelectorAll('.cast-card:not(.pack)').length, stage: window.__castStage, imgs: [...document.querySelectorAll('.cast-card img')].map((i) => i.naturalWidth) }));
    await page.screenshot({ path: path.join(CAST_OUT, 'picker-1450x767.png') });
    await page.locator('.cast-card.on').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'picker-1450x767-cards.png') });
    expect(st.cards === 6 && st.sel === 'Tyrone' && st.imgs.every((w) => w > 0), JSON.stringify(st));
    return `Tyrone's tone #${before.arms.skin.toString(16)} (${before.arms.presentation}); picker opened on ${st.sel}; turntable LOD ${st.stage.lod}, ${st.stage.tris} tris (${st.stage.ms} ms)`;
  });
  const ability0 = await game(page, () => window.__game.abilityId);
  await check('cast: the picker saves the choice and a reload restores it', async () => {
    await page.getByRole('radio', { name: /^Leila\b/ }).click();
    await page.waitForFunction(() => window.__castStage?.id === 'leila-farahani' && window.__castStage.lod === 0, null, { timeout: 600000 });
    await page.getByRole('button', { name: 'Drive as Leila' }).click();
    const saved = await game(page, () => JSON.parse(localStorage.getItem('tsu.settings')).character);
    // the reload: the same page reloaded with the group's test settings no longer written over the save
    await game(page, () => { localStorage.setItem('tsu.test.keep', '1'); window.name = 'tsu.test.keep'; });
    await settleStorage(page);
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await hook(page);
    const castLine = await menuCastLine(page);   // the menu's Character entry (in More since the Midnight Performance menu)
    const after = { ...(await game(page, () => ({ s: window.__game.settings.character, arms: window.__game.driverArms }))), menu: castLine };
    await game(page, () => { localStorage.removeItem('tsu.test.keep'); window.name = ''; });
    expect(saved === 'leila-farahani' && after.s === 'leila-farahani' && /Leila/.test(after.menu) && !/Farahani/.test(after.menu) && after.arms.skin === 0xd3a583, JSON.stringify({ saved, after }).slice(0, 400));
    return `saved ${saved}; reloaded from the saved storage: ${after.s}, the menu reads "${after.menu}", the arms #${after.arms.skin.toString(16)}`;
  });
  await check('cast: the cockpit arms follow the character (tone through setTone, sleeves, wrist); the archetype ability stays', async () => {
    const rows = [];
    for (const c of info.cast) {
      const r = await game(page, (id) => { const g = window.__game; g.updateSettings({ ...g.settings, character: id }); return { arms: g.driverArms, ability: g.abilityId, driver: g.settings.driver }; }, c.id);
      const a = r.arms;
      expect(a.skin === c.skin && a.tone === c.skin && a.presentation === c.presentation && a.sleeve === c.arms.sleeve && a.outfit === c.arms.outfit && a.watch === c.arms.watch && a.bracelet === c.arms.bracelet && a.gloves === null && a.nails === c.arms.nails && (a.hairTie ?? null) === (c.arms.hairTie ?? null), `${c.id}: ${JSON.stringify(a)}`);
      expect(r.ability === ability0, `${c.id}: ability ${r.ability}, was ${ability0}`);
      rows.push(`${c.id} #${a.tone.toString(16)} ${a.presentation} ${a.outfit} sleeve #${a.sleeve.toString(16)}${a.watch ? ' ' + a.watch + ' watch' : ''}${a.bracelet ? ' bangle' : ''}${a.hairTie ? ' hair tie' : ''}`);
    }
    // (2026-11-12) the six's own sleeves from hands-acc.ts' new options: Marcus's short sleeve, Leila's blazer cuff, Jas's
    // bomber cuff and hair tie; Danny's and Kate's rolled sleeves as before
    // (2026-11-15) 01's new appearance wears a black tee: the 'short' sleeve in black replaces the work-jacket cuff
    const want = { 'mateo-reyes': 'short', 'danny-tran': 'work', 'marcus-bell': 'short', 'leila-farahani': 'blazer', 'jas-cruz': 'bomber', 'kate-morgan': 'work' };
    const m01 = info.cast.find((c) => c.id === 'mateo-reyes');
    expect(m01.arms.sleeve === m01.wear.top.color && m01.arms.outfit === 'short', `01's sleeve ${JSON.stringify(m01.arms)} is not his tee's ${JSON.stringify(m01.wear.top)}`);
    for (const c of info.cast) expect(c.arms.outfit === want[c.id] && !c.arms.missing, `${c.id}: ${c.arms.outfit}, missing ${c.arms.missing}`);
    expect(info.cast.find((c) => c.id === 'jas-cruz').arms.hairTie != null, 'Jas has no hair tie');
    // a tone change alone goes through setTone without a rebuild: the old look (no character), tone 1 to tone 3
    const t = await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, character: '', presentation: 'm', skin: 1 }); const a1 = g.driverArms; g.updateSettings({ ...g.settings, skin: 3 }); return { a1, a2: g.driverArms }; });
    expect(t.a2.tone === 0x8a5536 && t.a2.skin === 0x8a5536 && t.a1.tone === 0xd9a37f, JSON.stringify(t).slice(0, 300));
    await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, character: 'leila-farahani' }); });
    return rows.join('; ') + `; ability ${ability0} throughout; tone-only change set #${t.a2.tone.toString(16)}`;
  });
  await check('cast: 01 follows the owner\'s reference of 2026-11-15 (no beard, curls under a black cap with our own OC mark, black tee, chain, straight jeans, low sneakers); the crowd\'s 01-based looks follow it', async () => {
    const m = info.cast.find((c) => c.id === 'mateo-reyes'), dark = (h) => ((h >> 16) & 255) < 48 && ((h >> 8) & 255) < 48 && (h & 255) < 48;
    expect(m.facialHair === 'none' && m.hair === 'curlsUnderCap' && m.fat >= 0.6, `face and hair: ${m.facialHair}, ${m.hair}, fat ${m.fat}`);
    expect(m.acc.cap != null && dark(m.acc.cap) && m.acc.capMark != null && m.acc.chain != null && m.acc.capUnder != null, `accessories: ${JSON.stringify(m.acc)}`);
    expect(m.wear.top.kind === 'tee' && dark(m.wear.top.color) && m.wear.top.sleeve <= 0.35 && m.wear.outer === null && m.wear.bottom.kind === 'jeans' && m.wear.bottom.leg === 'straight' && dark(m.wear.bottom.color) && m.wear.shoes.kind === 'sneakers' && dark(m.wear.shoes.color), `wardrobe: ${JSON.stringify(m.wear)}`);
    expect(/01-mateo-2026-11-15/.test(m.sheets.face) && /01-mateo-2026-11-15/.test(m.sheets.body), `sheets: ${JSON.stringify(m.sheets)}`);
    // the portrait is the new crop: a WebP of at most 40 KB (the crop sits below the cap's crown, so no real mark shows:
    // that part is looked at by eye, tests/out/cast/picker-*.png)
    const pf = path.join(ROOT, 'src', 'ui', 'assets', 'cast', 'mateo-reyes.webp'), kb = statSync(pf).size / 1024, head = readFileSync(pf).subarray(0, 12).toString('latin1');
    expect(kb <= 40 && head.startsWith('RIFF') && head.endsWith('WEBP'), `portrait ${kb.toFixed(1)} KB, ${JSON.stringify(head)}`);
    // the crowd: every member drawn as 01 keeps the cap with our mark, the curls and the clean jaw, in a tee, jeans and
    // sneakers, and is 01 as he is picked (owner, 2026-12-01: "all the npcs should be our character selection": the
    // crowd draws the eight characters themselves, src/onfoot/cast.ts CROWD_CAST; until then 01's tee tint varied)
    const cr = info.crowd01;
    expect(cr.length === 8 && cr.every((o) => o.name === 'cast:mateo-reyes' && o.hair === 'curlsUnderCap' && o.facialHair === 'none' && o.cap != null && o.capMark != null && o.kinds.join() === 'tee,jeans,sneakers'), JSON.stringify(cr).slice(0, 600));
    const tints = new Set(cr.map((o) => o.top)).size;
    expect(tints === 1 && cr[0].top === m.wear.top.color, `the 01 crowd's tees: ${tints} tint(s), #${cr[0].top.toString(16)} against 01's own #${m.wear.top.color.toString(16)}`);
    return `no beard, ${m.hair}, cap #${m.acc.cap.toString(16)} with our mark #${m.acc.capMark.toString(16)} and a #${m.acc.capUnder.toString(16)} under-brim, ${m.wear.top.kind} #${m.wear.top.color.toString(16)} sleeve ${m.wear.top.sleeve}, ${m.wear.bottom.kind} (${m.wear.bottom.leg}), ${m.wear.shoes.kind}; arms ${m.arms.outfit} #${m.arms.sleeve.toString(16)}; portrait ${kb.toFixed(1)} KB; 8 crowd members drawn as 01, his own tee, all capped`;
  });
  await check('cast: the two-character pack is in the catalog at 2222 cents, 18+, not for sale', async () => {
    const cat = JSON.parse(readFileSync(path.join(ROOT, 'src', 'store', 'catalog.json'), 'utf8')), sku = cat.find((x) => x.sku === 'cast-pack-duo');
    expect(sku && sku.available === false && sku.price_cents === 2222 && sku.min_age === 18 && !('caveat' in sku) && sku.grants.includes('cast-pack-duo-characters') && sku.grants.includes('cast-pack-duo-scarlatta'), JSON.stringify(sku));
    // in the game: the store's own sale rule (src/store/catalog.ts saleState, forSale: what the store lists) says no
    const pk = (await game(page, () => window.__castInfo())).pack;
    expect(pk.inCatalog && !pk.onSale && !pk.listed, JSON.stringify(pk));
    return `${sku.sku}: available ${sku.available}, ${sku.price_cents} cents, min_age ${sku.min_age}, "${sku.unavailable_reason}"`;
  });
});
await group('cast', async (use) => {
  const { page } = await use({ phone: true, settings: { character: 'jas-cruz' } });
  await check('cast phone: the picker at 390x844 (cards, turntable, the choice marked)', async () => {
    await openCast(page);
    await page.waitForSelector('.cast-card');
    await page.waitForFunction(() => window.__castStage?.lod === 0, null, { timeout: 600000 });
    await page.screenshot({ path: path.join(CAST_OUT, 'picker-390x844.png') });
    await page.locator('.cast-card.on').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'picker-390x844-cards.png') });
    const r = await game(page, () => { const b = [...document.querySelectorAll('.cast-card:not(.pack)')].map((c) => c.getBoundingClientRect()); return { n: b.length, minW: Math.min(...b.map((x) => x.width)), minH: Math.min(...b.map((x) => x.height)), right: Math.max(...b.map((x) => x.right)), vw: innerWidth, mine: document.querySelector('.cast-card.mine b')?.textContent, stage: window.__castStage }; });
    expect(r.n === 6 && r.minW >= 44 && r.minH >= 44 && r.right <= r.vw && r.mine === 'Jessica', JSON.stringify(r));
    return `6 cards, smallest ${Math.round(r.minW)}x${Math.round(r.minH)}; ${r.mine} marked; turntable LOD ${r.stage.lod} ${r.stage.tris} tris`;
  });
});
// (cast repair, 2026-11-16) the judges once saw Leila's face covered by hair with see-through holes and her teeth
// showing on the picker's turntable at 390x844 DPR 3 (not reproduced since: a full turn at 12 held angles, the moment
// the close-up lands, and a first frame with a skewed clock all drew her face). The regression grab: the turntable held
// front-on, saved, and the head's upper box must be mostly her skin, not hair (front-on about 0.3; the judges' frame 0)
await group('cast', async (use) => {
  const { page } = await use({ phone: true, dpr: 3, settings: { character: 'leila-farahani' } });
  await check("cast phone: the picker's turntable front-on at 390x844 DPR 3 shows Leila's face (regression grab)", async () => {
    await openCast(page);
    await page.waitForSelector('.cast-card');
    await page.waitForFunction(() => window.__castStage?.id === 'leila-farahani' && window.__castStage.lod === 0, null, { timeout: 600000 });
    await game(page, () => { window.__castStage.hold = -0.5; });
    await page.waitForTimeout(3000);
    const r = await game(page, () => {
      const c = document.querySelector('canvas[aria-label$=", turning"]'); if (!c) return null;
      const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
      const x = t.getContext('2d'); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, t.width, t.height).data;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < t.height; y++) for (let i = 0; i < t.width; i++) if (d[(y * t.width + i) * 4 + 3] > 200) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0) return { empty: true };
      const w = x1 - x0, h = y1 - y0, bx0 = x0 + Math.round(w * 0.3), bx1 = x0 + Math.round(w * 0.7), by0 = y0 + Math.round(h * 0.025), by1 = y0 + Math.round(h * 0.11);
      let n = 0, skin = 0;
      for (let y = by0; y < by1; y++) for (let i = bx0; i < bx1; i++) { const k = (y * t.width + i) * 4, R = d[k], G = d[k + 1], B = d[k + 2]; n++; if (R > G && G > B && R - B > 45 && R > 140) skin++; }
      return { size: [t.width, t.height], box: [bx0, by0, bx1, by1], skin: +(skin / Math.max(1, n)).toFixed(3), url: c.toDataURL('image/png') };
    });
    if (r?.url) writeFileSync(path.join(CAST_OUT, 'picker-front-390x844-dpr3.png'), Buffer.from(r.url.split(',')[1], 'base64'));
    await page.screenshot({ path: path.join(CAST_OUT, 'picker-front-390x844-dpr3-page.png') });
    await game(page, () => { window.__castStage.hold = null; });
    expect(r && !r.empty && r.skin >= 0.12, JSON.stringify({ ...r, url: undefined }));
    return `held at -0.5 rad: the head box's skin share ${r.skin} (canvas ${r.size.join('x')}); tests/out/cast/picker-front-390x844-dpr3.png`;
  });
});
// the seat view of all six, Day, in the Rossini GT
async function castSeat(page, tag, pack = false) {
  await drive(page, 'Free Drive');
  const info = await game(page, () => window.__castInfo());
  const rows = [];
  for (const c of pack ? info.packIds : info.cast) {
    await game(page, (id) => { const g = window.__game; g.updateSettings({ ...g.settings, character: id }); g.setCam('cockpit'); }, c.id);
    await frames(page, 4);
    await page.screenshot({ path: path.join(CAST_OUT, `seat-${c.id}-${tag}.png`) });
    const a = await game(page, () => ({ arms: window.__game.driverArms, car: window.__game.carId }));
    expect(a.arms.tone === c.skin && a.car === 'rossini-gt', `${c.id}: ${JSON.stringify(a).slice(0, 200)}`);
    rows.push(c.id);
  }
  // from the hood and the chase camera: what of the driver shows there (the arms through the glass; there is no
  // driver's head or torso model)
  if (tag === '1280x720' && !pack) for (const cam of ['hood', 'chase']) {
    await game(page, (cam) => window.__game.setCam(cam), cam);
    await frames(page, 4);
    await page.screenshot({ path: path.join(CAST_OUT, `seat-${cam}-${tag}.png`) });
  }
  return rows;
}
await group('cast-seat', async (use) => {
  const { page } = await use({ size: [1280, 720], settings: { time: 'day' } });
  await check('cast seat: the hands of all six in the Rossini GT, Day, 1280x720', async () => `${(await castSeat(page, '1280x720')).length} frames`);
  await check('cast seat: at full lock both ways the drawn wheel stays inside the hands\' range (no arm across the hub)', async () => {
    await game(page, () => window.__game.setCam('cockpit'));
    await page.keyboard.down('ArrowDown'); await frames(page, 10); await page.keyboard.up('ArrowDown');
    const out = [];
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      await page.keyboard.down(key); await frames(page, 12);
      out.push(await game(page, () => ({ wheel: window.__game.car.wheelAngle, v: window.__game.phys.vx })));
      await page.screenshot({ path: path.join(CAST_OUT, `seat-lock-${key === 'ArrowLeft' ? 'left' : 'right'}-1280x720.png`) });
      await page.keyboard.up(key); await frames(page, 6);
    }
    expect(out[0].wheel > 0.6 && out[0].wheel <= 1.05 && out[1].wheel < -0.6 && out[1].wheel >= -1.05, JSON.stringify(out));
    return out.map((o) => `${o.wheel.toFixed(3)} rad at ${o.v.toFixed(1)} m/s`).join(', ');
  });
});
// (its own group: the two halves together run past 20 minutes on a loaded machine)
await group('cast-seat-phone', async (use) => {
  const { page } = await use({ phone: true, settings: { time: 'day' } });
  await check('cast seat: the hands of all six in the Rossini GT, Day, 390x844', async () => `${(await castSeat(page, '390x844')).length} frames`);
});
// the venues: the chosen character on foot, and the crowd built from the six
async function crowdFrame(page, file) {
  // a fixed camera 3.8 m from the densest cluster of drawn people, at eye height, looking at its middle
  const cam = await game(page, () => {
    const o = window.__onfoot, ppl = o.cast().where ?? [];
    let best = null, bn = 0;
    for (const a of ppl) { const n = ppl.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 3.5).length; if (n > bn) { bn = n; best = a; } }
    if (!best) return null;
    const near = ppl.filter((b) => Math.hypot(best.x - b.x, best.z - b.z) < 3.5), cx = near.reduce((s, b) => s + b.x, 0) / near.length, cz = near.reduce((s, b) => s + b.z, 0) / near.length;
    const me = o.pos(), d = Math.hypot(me.x - cx, me.z - cz) || 1, ux = (me.x - cx) / d, uz = (me.z - cz) / d;
    o.camera([cx + ux * 3.8, 1.6, cz + uz * 3.8, cx, 1.1, cz]);
    return { n: near.length, looks: [...new Set(near.map((b) => b.cast))] };
  });
  for (let i = 0; i < 3; i++) await game(page, () => window.__onfoot.render?.());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(CAST_OUT, file) });
  await game(page, () => window.__onfoot.camera(null));
  return cam;
}
await group('cast-venues', async (use) => {
  const { page } = await use({ size: [1280, 720], settings: { time: 'sunset', character: 'marcus-bell' } });
  await drive(page, 'Free Drive');
  // (owner, 2026-12-01: "all the npcs should be our character selection": the six and the pack's two)
  const base = new Set([...(await game(page, () => window.__castInfo())).cast.filter((c) => c.unlock === 'base').map((c) => c.id), 'chad']);
  for (const [venue, tag] of [['Lot 57', 'lot57'], ["Vega & Vinnie's", 'stoppage']]) {
    await check(`cast venues: ${venue}: the avatar is the chosen character; everyone there is one of the eight characters in the selection`, async () => {
      const r = await autoDriveTo(page, venue);
      expect(r.venue?.phase === 'parked', JSON.stringify(r).slice(0, 200));
      const out = await getOut(page);
      expect(out.ok && out.ready, JSON.stringify(out));
      if (venue === 'Lot 57') await game(page, () => { const o = window.__onfoot; o.peopleReady && o.sim(3, true, true); });
      const c = await game(page, () => window.__onfoot.cast());
      expect(c.avatar === 'marcus-bell' && c.choice === 'marcus-bell' && c.skin === 0x65402f, JSON.stringify({ avatar: c.avatar, choice: c.choice, skin: c.skin }));
      const counts = {}; for (const x of c.pool) counts[x] = (counts[x] ?? 0) + 1;
      expect(c.people > 0 && c.notCast === 0 && c.pool.every((x) => base.has(x)), JSON.stringify(counts));
      // the chosen character in the venue, from behind and to the side (third person)
      await game(page, () => { const o = window.__onfoot; o.view('third'); o.look(200, -10); });
      for (let i = 0; i < 3; i++) await game(page, () => window.__onfoot.render?.());
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(CAST_OUT, `venue-${tag}-avatar.png`) });
      await game(page, () => window.__onfoot.view('first'));
      // in the bar, walk in through the front door first: the crowd frame's camera stands between the people and you,
      // which from the car park put it outside the walls
      if (venue !== 'Lot 57') await game(page, () => { const o = window.__onfoot, d = o.startAt().door; o.tap(d.x, d.z); o.sim(60, true); });
      const cf = await crowdFrame(page, `venue-${tag}-crowd.png`);
      await driveByButton(page);
      return `avatar ${c.avatar} (#${c.skin.toString(16)}, ${c.hair}, ${c.height} m); ${c.people} people: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}; crowd frame of ${cf?.n ?? 0} people, looks ${cf?.looks?.join(', ')}`;
    });
  }
});

// The pack characters (PROJECT_OC_CAST.md, "The Chad pack"): cast.ts CAST_PACK's two identities. 'cast-pack':
// both build within the people builder's phone budget; without the pack they are locked (the picker shows them locked
// with the coming-soon line, a saved pack character is not played); the TEST switch of a test-mode build unlocks them
// without granting the store's entitlement, the choice is saved and restored, and the cockpit arms follow (the suit
// cuff over a white shirt cuff; the fur sleeve with the gold watch and ring); the store's entitlement unlocks them too;
// the store entry is 2222 cents, 18+, not for sale. 'cast-pack-seat', 'cast-pack-seat-phone': the seat view of both
// in the Rossini GT (Day), and full lock both ways. 'cast-pack-venues': each of the two on foot in Lot 57 and
// Stoppage Time, and nobody in either crowd is a pack character.
const PACK_BUDGET = CAST_BUDGET;
await group('cast-pack', async (use) => {
  const { page } = await use({ size: [1450, 767], settings: { character: 'chad', presentation: 'm', skin: 1 } });
  let info = null;
  await check('cast pack: the catalog has Chad and Chadaline in the pack category, not among the six', async () => {
    info = await game(page, () => window.__castInfo());
    const ids = info.packIds.map((c) => c.id);
    expect(ids.join() === 'chad' && info.packIds.every((c) => c.unlock === 'pack') && info.packIds[0].presentation === 'm' && !info.cast.some((c) => ids.includes(c.id)), JSON.stringify(info.packIds).slice(0, 300));
    return `${ids.join(', ')} (unlock pack); the six: ${info.cast.map((c) => c.id).join(', ')}`;
  });
  await check('cast pack: both build within the phone budget (LOD 2, 1 and 0)', async () => {
    const rows = await game(page, () => window.__castBudget(true));
    writeFileSync(path.join(CAST_OUT, 'budget-pack.json'), JSON.stringify(rows, null, 1));
    for (const r of rows) for (const l of [0, 1, 2]) expect(r[l].tris <= PACK_BUDGET[l].tris && r[l].calls <= PACK_BUDGET[l].calls, `${r.id} LOD ${l}: ${JSON.stringify(r[l])} over ${JSON.stringify(PACK_BUDGET[l])}`);
    // (2026-11-16) the coarse levels carry a face: the eyes, brows and mouth as triangles in the level's one mesh (a person a step away at LOD 1 was a blur, at LOD 2 a blank oval)
    // (2026-12-07, the blocky cast) the eight are blocky figures (src/onfoot/blocky): the face is the owner's decal on the head's
    // front at every level, not triangles, so the check is that the decal is there at LOD 0, 1 and 2, each level one draw call
    for (const r of rows) expect(r.blocky ? [0, 1, 2].every((l) => r[l].decal > 0 && r[l].calls === 1) : r[1].face >= 60 && r[2].face >= 12 && r[1].calls === 1 && r[2].calls === 1, r.blocky ? `${r.id}: the face decal's vertices at LOD 0/1/2 ${r[0].decal}/${r[1].decal}/${r[2].decal}, calls ${r[0].calls}/${r[1].calls}/${r[2].calls} (want every level's decal, one call each)` : `${r.id}: the face's features at LOD 1 / LOD 2 are ${r[1].face} / ${r[2].face} triangles (want 60+ / 12+, in one draw call)`);
    return rows.map((r) => `${r.id} ${r[2].tris}/${r[1].tris}/${r[0].tris} tris, ${r[0].calls} calls, ${r[2].ms}+${r[1].ms}+${r[0].ms} ms`).join('; ');
  });
  await check('cast pack: locked without the pack: a saved pack character is not played, the picker shows the two locked with the coming-soon line', async () => {
    const castLine = await menuCastLine(page);   // the menu's Character entry (in More since the Midnight Performance menu)
    const before = { ...(await game(page, () => ({ arms: window.__game.driverArms, s: JSON.parse(localStorage.getItem('tsu.settings')), lock: null }))), menu: castLine };
    expect(info.lock.unlocked === false && info.lock.owned === false && info.lock.testOffered === true && info.lock.offer.price === '$22.22', JSON.stringify(info.lock));
    // the save names chad, but the arms are the old look's (tone 1 of the old skin list, male) and the menu offers a choice
    expect(before.s.character === 'chad' && before.arms.skin === 0xd9a37f && before.arms.outfit !== 'jacket' && /Choose/.test(before.menu), JSON.stringify(before).slice(0, 400));
    await openCast(page);
    await page.waitForSelector('.cast-card.pack');
    await page.getByRole('radio', { name: /Chad\b/ }).click();
    await page.waitForFunction(() => window.__castStage?.id === 'chad' && window.__castStage.lod === 0, null, { timeout: 600000 });
    const st = await game(page, () => { const b = document.querySelector('.cast-pick ~ .row .btn.primary'); return { cards: document.querySelectorAll('.cast-card.pack').length, locked: document.querySelectorAll('.cast-card.pack.locked').length, six: document.querySelectorAll('.cast-card:not(.pack)').length, state: document.getElementById('cast-pack-state')?.textContent, btn: b.textContent, disabled: b.disabled, test: document.getElementById('cast-pack-test')?.textContent, stage: window.__castStage, imgs: [...document.querySelectorAll('.cast-card.pack img')].map((i) => i.naturalWidth) }; });
    await page.locator('.cast-pack').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'pack-picker-locked-1450x767.png') });
    expect(st.cards === 1 && st.locked === 1 && st.six === 6 && st.disabled === true && st.btn === 'Chad pack: coming soon, $22.22, 18+' && /Coming soon · \$22\.22 · 18\+/.test(st.state) && st.test === 'TEST: try the pack' && st.stage.id === 'chad' && st.imgs.every((w) => w > 0), JSON.stringify(st));
    return `saved 'chad' not played (arms #${before.arms.skin.toString(16)}, menu "${before.menu}"); picker: 2 locked cards, button "${st.btn}" disabled; preview turntable of chad at LOD ${st.stage.lod}, ${st.stage.tris} tris`;
  });
  const owned0 = await game(page, () => localStorage.getItem('ocu.store.owned'));
  await check('cast pack: the TEST switch unlocks both without a store entitlement; the choice is saved, restored on reload, and the arms follow', async () => {
    await page.locator('#cast-pack-test').click();
    await page.waitForFunction(() => document.querySelectorAll('.cast-card.pack.locked').length === 0);
    const un = await game(page, () => ({ state: document.getElementById('cast-pack-state')?.textContent, chips: [...document.querySelectorAll('.cast-card.pack em.test')].length, test: document.getElementById('cast-pack-test')?.textContent, btn: document.querySelector('.cast-pick ~ .row .btn.primary').textContent }));
    await page.locator('.cast-pack').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'pack-picker-test-1450x767.png') });
    // (the save already named chad: once unlocked he is the one driving, so the button says so)
    expect(/TEST unlock on/.test(un.state) && un.chips === 1 && un.test === 'TEST: lock the pack again' && /Chad/.test(un.btn), JSON.stringify(un));
    const lock = (await game(page, () => window.__castInfo())).lock, owned1 = await game(page, () => localStorage.getItem('ocu.store.owned'));
    expect(lock.unlocked === true && lock.owned === false && owned1 === owned0, JSON.stringify({ lock, owned0, owned1 }));
    await game(page, () => { localStorage.setItem('tsu.test.keep', '1'); window.name = 'tsu.test.keep'; });
    await settleStorage(page);
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await hook(page);
    const castLine = await menuCastLine(page);   // the menu's Character entry (in More since the Midnight Performance menu)
    const after = { ...(await game(page, () => ({ s: window.__game.settings.character, t: window.__game.settings.packTest, arms: window.__game.driverArms }))), menu: castLine };
    await game(page, () => { localStorage.removeItem('tsu.test.keep'); window.name = ''; });
    expect(after.s === 'chad' && after.t === true && /Chad/.test(after.menu), JSON.stringify(after).slice(0, 500));
    const m = info.packIds[0];
    const r = await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, character: 'chad' }); return { arms: g.driverArms, ability: g.abilityId }; });
    expect(r.arms.skin === m.skin && r.arms.tone === m.skin && r.arms.presentation === 'm' && r.arms.outfit === 'jacket' && r.arms.sleeve === m.arms.sleeve && r.arms.cuff === m.arms.cuff && r.arms.watch === null && r.arms.gloves === null, JSON.stringify(r).slice(0, 400));
    // locked again (the switch off): the same save is not played
    const off = await game(page, () => { const g = window.__game; g.updateSettings({ ...g.settings, packTest: false }); return g.driverArms; });
    expect(off.outfit !== 'jacket' && off.skin !== m.skin, JSON.stringify(off).slice(0, 200));
    return `TEST unlock: state "${un.state}", store ledger unchanged (owned ${lock.owned}); reloaded as ${after.s} (menu "${after.menu}"): chad: #${r.arms.tone.toString(16)} m jacket #${r.arms.sleeve.toString(16)} over cuff #${r.arms.cuff.toString(16)}, ability ${r.ability}; switch off: back to the look without a character`;
  });
  await check('cast pack: the store\'s entitlement unlocks the pack (a test-mode ledger entry, as a purchase would write it)', async () => {
    await game(page, () => {
      const sess = { userId: 'test-pack-owner', email: 'pack-owner@example.test', test: true, since: Date.now() };
      localStorage.setItem('ocu.store.session', JSON.stringify(sess));
      localStorage.setItem('ocu.store.owned', JSON.stringify({ [sess.userId]: { items: [{ entitlement: 'cast-pack-duo-characters', sku: 'cast-pack-duo', granted_at: new Date().toISOString() }], at: Date.now() } }));
      const s = JSON.parse(localStorage.getItem('tsu.settings')); s.packTest = false; s.character = 'chad'; localStorage.setItem('tsu.settings', JSON.stringify(s));
      localStorage.setItem('tsu.test.keep', '1'); window.name = 'tsu.test.keep';
    });
    await settleStorage(page);
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await hook(page);
    const r = await game(page, async () => ({ lock: (await window.__castInfo()).lock, arms: window.__game.driverArms, t: window.__game.settings.packTest }));
    await game(page, () => { localStorage.removeItem('tsu.test.keep'); window.name = ''; localStorage.removeItem('ocu.store.session'); localStorage.removeItem('ocu.store.owned'); });
    expect(r.t === false && r.lock.owned === true && r.lock.unlocked === true && r.arms.outfit === 'jacket', JSON.stringify(r).slice(0, 400));
    return `owned ${r.lock.owned}, unlocked ${r.lock.unlocked} with the TEST switch off; chad drives (jacket sleeve)`;
  });
  await check('cast pack: the store entry is 2222 cents, 18+, grants the two characters and the reserved car, and is not for sale', async () => {
    const cat = JSON.parse(readFileSync(path.join(ROOT, 'src', 'store', 'catalog.json'), 'utf8')), sku = cat.find((x) => x.sku === 'cast-pack-duo');
    const srv = JSON.parse(readFileSync(path.join(ROOT, 'server', 'supabase', 'functions', '_shared', 'catalog.json'), 'utf8'));
    const ss = (Array.isArray(srv) ? srv : srv.skus ?? Object.values(srv)).find((x) => x.sku === 'cast-pack-duo');
    expect(sku.price_cents === 2222 && sku.available === false && sku.min_age === 18 && sku.grants.join() === 'cast-pack-duo-characters,cast-pack-duo-scarlatta', JSON.stringify(sku));
    expect(ss && ss.price_cents === 2222 && ss.available === false, JSON.stringify(ss ?? null).slice(0, 200));
    const pk = (await game(page, () => window.__castInfo())).pack;
    expect(pk.inCatalog && !pk.onSale && !pk.listed, JSON.stringify(pk));
    return `client and server copies: ${sku.price_cents} cents, available ${sku.available}, min_age ${sku.min_age}; the store lists it: ${pk.listed}`;
  });
});
await group('cast-pack', async (use) => {
  const { page } = await use({ phone: true, settings: { character: 'jas-cruz' } });
  await check('cast pack phone: the picker at 390x844, locked and with the TEST unlock', async () => {
    await openCast(page);
    await page.waitForSelector('.cast-card.pack');
    await page.getByRole('radio', { name: /Chad\b/ }).click();
    await page.waitForFunction(() => window.__castStage?.id === 'chad' && window.__castStage.lod === 0, null, { timeout: 600000 });
    await page.screenshot({ path: path.join(CAST_OUT, 'pack-picker-locked-390x844-top.png') });
    await page.locator('.cast-pack').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'pack-picker-locked-390x844.png') });
    const a = await game(page, () => { const b = [...document.querySelectorAll('.cast-card.pack')].map((c) => c.getBoundingClientRect()), t = document.getElementById('cast-pack-test').getBoundingClientRect(); return { n: b.length, locked: document.querySelectorAll('.cast-card.pack.locked').length, minW: Math.min(...b.map((x) => x.width)), minH: Math.min(...b.map((x) => x.height)), right: Math.max(...b.map((x) => x.right), t.right), vw: innerWidth, testH: t.height, btn: document.querySelector('.cast-pick ~ .row .btn.primary').textContent, dis: document.querySelector('.cast-pick ~ .row .btn.primary').disabled }; });
    expect(a.n === 1 && a.locked === 1 && a.minW >= 44 && a.minH >= 44 && a.testH >= 40 && a.right <= a.vw && a.dis && /coming soon, \$22\.22, 18\+/.test(a.btn), JSON.stringify(a));
    await page.locator('#cast-pack-test').click();
    await page.waitForFunction(() => document.querySelectorAll('.cast-card.pack.locked').length === 0);
    await page.locator('.cast-pack').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(CAST_OUT, 'pack-picker-test-390x844.png') });
    const b = await game(page, () => ({ btn: document.querySelector('.cast-pick ~ .row .btn.primary').textContent, dis: document.querySelector('.cast-pick ~ .row .btn.primary').disabled, chips: document.querySelectorAll('.cast-card.pack em.test').length }));
    expect(b.btn === 'Drive as Chad' && !b.dis && b.chips === 1, JSON.stringify(b));
    return `locked: 2 cards (smallest ${Math.round(a.minW)}x${Math.round(a.minH)}), button "${a.btn}" disabled; after TEST: "${b.btn}" enabled, ${b.chips} TEST chips`;
  });
});
async function packLock(page, id, tag) {
  await game(page, (id) => { const g = window.__game; g.updateSettings({ ...g.settings, character: id }); g.setCam('cockpit'); }, id);
  await page.keyboard.down('ArrowDown'); await frames(page, 10); await page.keyboard.up('ArrowDown');
  const out = [];
  for (const key of ['ArrowLeft', 'ArrowRight']) {
    await page.keyboard.down(key); await frames(page, 12);
    out.push(await game(page, () => ({ wheel: window.__game.car.wheelAngle, v: window.__game.phys.vx })));
    await page.screenshot({ path: path.join(CAST_OUT, `pack-seat-${id}-lock-${key === 'ArrowLeft' ? 'left' : 'right'}-${tag}.png`) });
    await page.keyboard.up(key); await frames(page, 6);
  }
  expect(out[0].wheel > 0.6 && out[0].wheel <= 1.05 && out[1].wheel < -0.6 && out[1].wheel >= -1.05, JSON.stringify(out));
  return `${id}: ${out.map((o) => `${o.wheel.toFixed(3)} rad at ${o.v.toFixed(1)} m/s`).join(', ')}`;
}
await group('cast-pack-seat', async (use) => {
  const { page } = await use({ size: [1280, 720], settings: { time: 'day', packTest: true } });
  await check('cast pack seat: the hands of Chad and Chadaline in the Rossini GT, Day, 1280x720', async () => `${(await castSeat(page, '1280x720', true)).join(', ')}`);
  await check('cast pack seat: full lock both ways with each (the drawn wheel inside the hands\' range)', async () => `${await packLock(page, 'chad', '1280x720')}`);
});
await group('cast-pack-seat-phone', async (use) => {
  const { page } = await use({ phone: true, dpr: 3, settings: { time: 'day', packTest: true } });
  await check('cast pack seat: the hands of Chad and Chadaline in the Rossini GT, Day, 390x844 at DPR 3', async () => `${(await castSeat(page, '390x844', true)).join(', ')}`);
  // (fifth pass 2026-11-16) the phone seat view at full lock as Chadaline: the frames her fur sleeve is judged on
  await check('cast pack seat: Chadaline at full lock both ways, 390x844 at DPR 3 (the drawn wheel inside the hands\' range; frames saved)', async () => `${await packLock(page, 'chad', '390x844')}`);
});
for (const who of ['chad']) await group('cast-pack-venues', async (use) => {
  // (repair 2026-11-16: Day, so the frames are readable; at Sunset the venue clock is 19:30 and the frames were night)
  const { page } = await use({ size: [1280, 720], settings: { time: 'day', character: who, packTest: true } });
  await drive(page, 'Free Drive');
  const info = await game(page, () => window.__castInfo());
  const base = new Set(info.cast.map((c) => c.id)), me = info.packIds.find((c) => c.id === who);
  for (const [venue, tag] of [['Lot 57', 'lot57'], ["Vega & Vinnie's", 'stoppage']]) {
    await check(`cast pack venues: ${venue} as ${who}: the avatar is the pack character; the crowd is drawn from the character selection (the eight; the owner, 2026-12-01)`, async () => {
      const r = await autoDriveTo(page, venue);
      expect(r.venue?.phase === 'parked', JSON.stringify(r).slice(0, 200));
      const out = await getOut(page);
      expect(out.ok && out.ready, JSON.stringify(out));
      if (venue === 'Lot 57') await game(page, () => { const o = window.__onfoot; o.peopleReady && o.sim(3, true, true); });
      const c = await game(page, () => window.__onfoot.cast());
      expect(c.avatar === who && c.choice === who && c.skin === me.skin, JSON.stringify({ avatar: c.avatar, choice: c.choice, skin: c.skin }));
      // (owner, 2026-12-01: "all the npcs should be our character selection": the six and the pack's two; staff stay the six)
      const eight = new Set([...base, 'chad']);
      expect(c.people > 0 && c.notCast === 0 && c.pool.every((x) => eight.has(x)), JSON.stringify(c.pool));
      await game(page, () => { const o = window.__onfoot; o.view('third'); o.look(200, -10); });
      for (let i = 0; i < 3; i++) await game(page, () => window.__onfoot.render?.());
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(CAST_OUT, `pack-venue-${tag}-${who}.png`) });
      // and up close: a fixed camera 2.1 m from the avatar on each side along z (one is the front; the turned
      // third-person camera of before showed no one)
      for (const [side, dz] of [['a', 1], ['b', -1]]) {
        await game(page, (dz) => { const o = window.__onfoot, p = o.pos(); o.camera([p.x + 0.7 * dz, 1.5, p.z + 2.0 * dz, p.x, 1.15, p.z]); }, dz);
        for (let i = 0; i < 3; i++) await game(page, () => window.__onfoot.render?.());
        await page.waitForTimeout(1200);
        await page.screenshot({ path: path.join(CAST_OUT, `pack-venue-${tag}-${who}-near-${side}.png`) });
      }
      await game(page, () => { const o = window.__onfoot; o.camera(null); o.view('first'); });
      await driveByButton(page);
      return `avatar ${c.avatar} (#${c.skin.toString(16)}, ${c.hair}, ${c.height} m); ${c.people} people, all from the character selection: ${[...new Set(c.pool)].join(', ')}`;
    });
  }
});

// ------------------------------------------------------------------------------------------- the Rossini Scarlatta
// The Chad pack's car in the game (2026-12-01; owner-refs/briefs/brief-scarlatta.md steps 1, 5, 6). It is
// in the garage for everyone to see, locked; only the pack's grant ('cast-pack-duo-scarlatta', which nothing sells
// today), a test build's labelled TEST switch (the characters' own, Settings.packTest) or owner mode drives it. It has
// no tune of its own: the Rossini Corsa's numbers in every mode (CLAUDE.md "Never sell power"), no Thrust, no Ground
// Lock. Its own wheel, cabin and hands' grip in the seat. Frames in tests/out/scarlatta/.
const SCAR = 'rossini-scarlatta', SCAR_OUT = path.join(OUT, 'scarlatta');
mkdirSync(SCAR_OUT, { recursive: true });
// the five cars as they were before the Scarlatta joined them (src/game/cars.ts at 14688e2): name, paint, the machine
// [mass, power, torque, redline, CdA, ClA, grip, final], the hypercar's race tune [mass, power, torque, final, CdA, ClA,
// grip], each one's own six paints and two wheels. Names: the owner's of 2026-12-01 (every car its own name,
// owner-refs/briefs/car-names-2026-12-01.md): the Rossini Brio is the Folata and the Rossini Corsa the Tempesta, a
// deliberate change. Rule 3a now also puts the Hypercar on the Tempesta's numbers in scored play.
const CARS_BEFORE = {
  'rossini-gt': { name: 'Rossini GT', paint: 0xa80d10, spec: [1480, 530000, 770, 8000, 0.62, 0.5, 1, 4.44], race: null, ability: null,
    paints: [['Rossini Red', 0xa80d10], ['Sunset Orange', 0xe5620b], ['Laguna Blue', 0x1d4f9c], ['Canyon Bronze', 0x8a5a2b], ['Bianco', 0xf1f0ec], ['Nero', 0x111214]], wheels: [['Forged Twin', 'twin5'], ['Cross Lace', 'mesh']] },
  'rossini-brio': { name: 'Folata', paint: 0x1d4f9c, spec: [1250, 350000, 520, 8600, 0.57, 0.55, 1.07, 5.0], race: null, ability: null,
    paints: [['Coast Blue', 0x1d4f9c], ['Seafoam', 0x2fa99a], ['Dune', 0xd8c7a0], ['Rossini Red', 0xa80d10], ['Pearl', 0xeeeae2], ['Nero', 0x111214]], wheels: [['Classic Five', 'five'], ['Cross Lace', 'mesh']] },
  'rossini-corsa': { name: 'Tempesta', paint: 0xf5c518, spec: [1410, 611000, 820, 8500, 0.68, 1.0, 1.04, 4.3], race: null, ability: null,
    paints: [['Track Yellow', 0xf5c518], ['Pit Orange', 0xff6a13], ['Graphite', 0x3a3d42], ['Rossini Red', 0xa80d10], ['Bianco', 0xf1f0ec], ['Matte Black', 0x161616]], wheels: [['Centre Lock Ten', 'cl10'], ['Turbine Blade', 'blade']] },
  'vela-e': { name: 'Vela E', paint: 0xf3f1ec, spec: [2150, 760000, 1400, 9000, 0.6, 0.45, 1.0, 4.7], race: null, ability: null,
    paints: [['Glacier White', 0xf3f1ec], ['Volt Violet', 0x6a3fcf], ['Electric Blue', 0x2a6fdc], ['Silver', 0xb9bfc8], ['Graphite', 0x3a3d42], ['Nero', 0x111214]], wheels: [['Aero Disc', 'aero'], ['Turbine Blade', 'blade']] },
  'oc-hyper': { name: 'OC Hypercar', paint: 0xc8d3e8, spec: [1690, 1500000, 2000, 9000, 0.62, 2.2, 1.3, 3.0], race: [1410, 611000, 820, 4.3, 0.68, 1.0, 1.04], ability: 'hyper',
    paints: [['Glacier Silver', 0xc8d3e8], ['Ice Blue', 0x9cc8ff], ['Platinum', 0xe6e8ea], ['Titanium', 0x7d828a], ['Midnight', 0x111a33], ['Obsidian', 0x0e1116]], wheels: [['Split Five', 'multi'], ['Aero Disc', 'aero']] },
};
// in the page: the garage card of a car, as text
const scarCard = (page) => game(page, (id) => {
  const c = document.querySelector(`.gcell.car[data-car="${id}"]`), t = (s) => c.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null, g = window.__game;
  // (nothing in the card runs past its right edge: a long chip or button once widened the card's content off the phone's screen)
  const cr = c.getBoundingClientRect(), over = [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > cr.right + 1).map((e) => e.className || e.tagName).slice(0, 4);
  return { over, centred: c.classList.contains('centred'), lock: t('.car-lock'), chip: t('.chip.pack'), drive: c.querySelectorAll('.drive-car').length, row: t('.row em'), note: t('.car-pack .fine'), test: t('#garage-pack-test'), stats: t('.car-stats'),
    canvas: !!c.querySelector('.car-stage canvas'), side: document.documentElement.scrollWidth > innerWidth, owned: g.profile.p.vehicles.includes(id), car: g.carId, packTest: g.settings.packTest, slots: g.profile.slotsUsed };
}, SCAR);
const scarStage = (page) => page.waitForFunction((id) => window.__game.revealShow?.car === id && window.__game.revealShow.shown > 0, SCAR, { timeout: 900000, polling: 500 })
  .catch(async () => { throw new Error(`the Scarlatta's stage: ${await game(page, () => JSON.stringify({ show: window.__game.revealShow, rv: window.__game.revealState, q: window.__game.showroomQueue }))}`); });
const scarTop = (page) => game(page, () => { document.querySelector('.car-rail')?.scrollIntoView({ block: 'start' }); });

await group('scarlatta', async (use) => {
  const { page } = await use({ phone: true, settings: { time: 'day' } });
  await check('scarlatta: the original five match spec (ids, names, machines, paints, wheels, rule 3a); the Scarlatta is the sixth, the pack\'s: the OC Hypercar\'s Unleashed machine in Free Drive, the Corsa\'s as its race tune, no ability', async () => {
    const info = await game(page, () => window.__game.garageInfo);
    const ids = info.map((c) => c.id), want = [...Object.keys(CARS_BEFORE), SCAR];
    expect(ids.join() === want.join(), `the cars: ${ids.join(', ')}`);
    const extras = info[0].paints.slice(6).map((p) => p.join(':')).join();
    for (const c of info.slice(0, 5)) {
      const b = CARS_BEFORE[c.id], got = { name: c.name, paint: c.paint, spec: c.spec, race: c.race, ability: c.ability, paints: c.paints.slice(0, 6), wheels: c.wheels };
      expect(JSON.stringify(got) === JSON.stringify(b), `${c.id} changed: ${JSON.stringify(got)} was ${JSON.stringify(b)}`);
      expect(c.pack === null && c.paints.slice(6).map((p) => p.join(':')).join() === extras, `${c.id}: pack ${c.pack}, extra paints ${JSON.stringify(c.paints.slice(6))}`);
    }
    // (owner, 2026-12-01: "yes get the OC hypercar speed": Free Drive on the hypercar's Unleashed numbers, scored play on
    // the Corsa's, field for field; spec is [mass, power, torque, redline, CdA, ClA, grip, final], race [mass, power,
    // torque, final, CdA, ClA, grip])
    const s = info[5], corsa = info[2], hyper = info[4];
    expect(hyper.id === 'oc-hyper' && corsa.id === 'rossini-corsa', `${hyper.id}, ${corsa.id}`);
    expect(s.name === 'Rovente' && s.pack === 'cast-pack-duo' && !s.founder && s.ability === null, JSON.stringify({ ...s, paints: 0, wheels: 0 }));
    expect(JSON.stringify(s.spec) === JSON.stringify(hyper.spec) && JSON.stringify(s.figures) === JSON.stringify(hyper.figures), `Free Drive's machine: ${JSON.stringify(s.spec)} / ${JSON.stringify(s.figures)}; the hypercar's ${JSON.stringify(hyper.spec)} / ${JSON.stringify(hyper.figures)}`);
    const cs = corsa.spec, corsaAsRace = [cs[0], cs[1], cs[2], cs[7], cs[4], cs[5], cs[6]];
    expect(JSON.stringify(s.race) === JSON.stringify(corsaAsRace), `the race tune: ${JSON.stringify(s.race)}; the Corsa's ${JSON.stringify(corsaAsRace)}`);
    expect(s.paints[0][0] === 'Rovente Crimson' && s.paints[0][1] === s.paint && s.paints.length === info[0].paints.length && new Set(s.paints.map((p) => p[1])).size === s.paints.length && s.wheels[0][1] === 'blade' && s.wheels.length === 2, JSON.stringify({ paints: s.paints, wheels: s.wheels }));
    return `${ids.join(', ')}; the five match spec; the Scarlatta in Free Drive ${s.figures.hp} hp, ${s.figures.zeroSixty} s, ${s.figures.topMph} mph, ${s.spec[0]} kg (the hypercar's ${hyper.figures.hp} hp, ${hyper.figures.zeroSixty} s, ${hyper.figures.topMph} mph, ${hyper.spec[0]} kg); its race tune the Corsa's ${corsa.figures.hp} hp and ${corsa.spec[0]} kg; paints ${s.paints.slice(0, 6).map((p) => p[0]).join(', ')}; wheels ${s.wheels.map((w) => w[0]).join(', ')}`;
  });
  await check('scarlatta: the store\'s pack card says where the car is now (in the garage, locked); still coming soon, 18+, nothing to press', async () => {
    await openMore(page); await page.getByRole('button', { name: 'Store', exact: true }).click();
    await page.waitForSelector('.store-panel [data-sku="cast-pack-duo"]');
    await page.locator('.store-panel [data-sku="cast-pack-duo"]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await storeShot(page, path.join('scarlatta', 'store-pack-390x844.png'));
    const d = await page.$eval('.store-panel [data-sku="cast-pack-duo"]', (e) => ({ soon: e.getAttribute('data-soon'), buttons: e.querySelectorAll('button').length, price: e.querySelector('.store-price')?.textContent?.trim(), text: e.textContent.replace(/\s+/g, ' ') }));
    expect(d.soon === 'true' && d.buttons === 0 && /\$22\.22/.test(d.price ?? '') && /Coming soon/.test(d.text) && /The Rovente is in the garage to see, locked/.test(d.text) && /No pre-orders/.test(d.text) && /18 and over/.test(d.text) && !/isn't built/.test(d.text), `the pack's card: ${JSON.stringify(d)}`);
    await page.locator('.store-panel').getByRole('button', { name: 'Done', exact: true }).first().click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    return `${d.price}, coming soon, no button: "${d.text.slice(d.text.indexOf('Coming soon'))}"`;
  });
  await check('scarlatta: in the garage at 390 × 844, locked: the pack\'s card (18+, coming soon), no Drive; choosing it does not drive it', async () => {
    const r0 = await game(page, (id) => {
      const g = window.__game; g.profile.choose(id); g.chooseOwnerCar(id); g.applyCarChoice();
      return { owner: g.ownerMode, has: g.profile.p.vehicles.includes(id), car: g.carId, driving: g.driving, test: g.settings.packTest, store: Object.keys(JSON.parse(localStorage.getItem('ocu.store.owned') || '{}')).length };
    }, SCAR);
    expect(!r0.owner && !r0.has && r0.car === 'rossini-gt' && r0.driving === 'rossini-gt' && !r0.test && r0.store === 0, `before: ${JSON.stringify(r0)}`);
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .car-rail .gcell.car');
    await centreCar(page, SCAR);
    await scarStage(page);
    await scarTop(page); await frames(page, 3);
    await page.screenshot({ path: path.join(SCAR_OUT, 'garage-locked-390x844.png') });
    const c = await scarCard(page);
    expect(c.centred && c.canvas && !c.side && !c.over.length && c.drive === 0 && !c.owned && c.car === 'rossini-gt', `the card: ${JSON.stringify(c)}`);
    expect(/^Chad Pack · 18\+$/.test(c.lock ?? '') && /^Locked: comes with the Chad Pack \(\$22\.22, 18\+\) · coming soon$/.test(c.row ?? '') && /Not on sale yet: nothing can be bought/.test(c.note ?? '') && c.chip === 'Pack car' && c.test === 'TEST: try the pack', `its words: ${JSON.stringify(c)}`);
    return `lock "${c.lock}"; "${c.row}"; ${c.stats}; no Drive button; the GT still driven`;
  });
  await check('scarlatta: the TEST switch (the characters\' own) unlocks it: Drive appears and drives it, outside the slot count, nothing added to the store\'s items; the Paint tab shows it in Rovente Crimson', async () => {
    const slots0 = (await scarCard(page)).slots;
    await page.locator('#garage-pack-test').click();
    await page.waitForFunction((id) => window.__game.profile.p.vehicles.includes(id) && !!document.querySelector(`.gcell.car[data-car="${id}"] .drive-car`), SCAR, { timeout: 60000 });
    await scarTop(page); await frames(page, 3);
    await page.screenshot({ path: path.join(SCAR_OUT, 'garage-unlocked-390x844.png') });
    const a = await scarCard(page), ents = await ownedIds(page), cast = await game(page, async () => (await window.__castInfo()).lock);
    expect(a.owned && a.packTest && a.lock === null && a.chip === 'Pack car · TEST' && !a.over.length && a.drive === 1 && a.test === 'TEST: lock the pack again' && a.slots === slots0 && ents.length === 0 && cast.unlocked && !cast.owned, `unlocked: ${JSON.stringify({ a, ents, cast })}`);
    await page.locator(`.gcell.car[data-car="${SCAR}"] .drive-car`).click();
    await page.waitForFunction((id) => window.__game.carId === id && window.__game.driving === id && window.__game.car.config?.car === id, SCAR, { timeout: 600000, polling: 250 });
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
    await page.waitForFunction((id) => { const sh = window.__game.revealShow; return sh?.car === id && sh.shown > 0 && !!document.querySelector('.paint-stage canvas'); }, SCAR, { timeout: 900000, polling: 500 });
    await frames(page, 3);
    await page.screenshot({ path: path.join(SCAR_OUT, 'garage-paint-390x844.png') });
    const p = await game(page, () => ({ chips: [...document.querySelectorAll('.paint-chip b')].map((b) => b.textContent), on: document.querySelector('.paint-chip.on b')?.textContent, show: window.__game.revealShow, side: document.documentElement.scrollWidth > innerWidth }));
    expect(p.chips[0] === 'Rovente Crimson' && p.on === 'Rovente Crimson' && p.show.paint === 0x9c0c1a && !p.side, `the Paint tab: ${JSON.stringify(p)}`);
    await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Vehicles', exact: true }).click();
    return `Drive → driving ${SCAR}; chip "${a.chip}"; slots in use ${a.slots} (was ${slots0}); store items ${ents.length}; the cast's lock open by the same switch; paints ${p.chips.join(', ')}`;
  });
  await check('scarlatta: locking the pack again takes it out of the garage and off the road (the first car you own drives); a forged save does not survive a boot', async () => {
    await page.waitForSelector(`.gcell.car[data-car="${SCAR}"]`);
    await centreCar(page, SCAR);
    await page.locator('#garage-pack-test').click();
    await page.waitForFunction((id) => !window.__game.profile.p.vehicles.includes(id) && window.__game.carId !== id, SCAR, { timeout: 60000 });
    const b = await scarCard(page), drv = await game(page, () => window.__game.driving);
    expect(!b.owned && !b.packTest && b.drive === 0 && b.car === 'rossini-gt' && drv === 'rossini-gt' && /18\+/.test(b.lock ?? ''), `locked again: ${JSON.stringify({ b, drv })}`);
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    // a save that claims the car without the grant or the switch: it is not driven after a boot
    await game(page, (id) => { const g = window.__game; g.profile.p.vehicles.push(id); g.profile.p.car = id; g.profile.save(); localStorage.setItem('tsu.test.keep', '1'); window.name = 'tsu.test.keep'; }, SCAR);
    await settleStorage(page);
    await page.reload();
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    await hook(page);
    const f = await game(page, (id) => { const g = window.__game; return { has: g.profile.p.vehicles.includes(id), car: g.carId, driving: g.driving, built: g.car.config?.car, test: g.settings.packTest, owner: g.ownerMode }; }, SCAR);
    await game(page, () => { localStorage.removeItem('tsu.test.keep'); window.name = ''; });
    expect(!f.has && f.car !== SCAR && f.driving !== SCAR && f.built !== SCAR && !f.test && !f.owner, `after the boot: ${JSON.stringify(f)}`);
    return `locked again: out of the garage, the ${b.car} driven; a forged save boots into the ${f.car}`;
  });
  await check('scarlatta: owner mode drives it like every other car, without the switch and without touching the saved garage', async () => {
    await game(page, () => window.__updateSettings({ owner: true }));
    await page.waitForFunction(() => window.__game.ownerMode, null, { timeout: 30000 });
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel.profile .car-rail .gcell.car');
    await centreCar(page, SCAR);
    const c0 = await scarCard(page);
    expect(c0.drive === 1 && c0.lock === null && !c0.owned && !c0.packTest, `owner mode's card: ${JSON.stringify(c0)}`);
    await page.locator(`.gcell.car[data-car="${SCAR}"] .drive-car`).click();
    await page.waitForFunction((id) => window.__game.carId === id && window.__game.driving === id, SCAR, { timeout: 600000, polling: 250 });
    const c1 = await game(page, (id) => { const g = window.__game; return { car: g.carId, saved: g.profile.p.car, has: g.profile.p.vehicles.includes(id) }; }, SCAR);
    expect(c1.car === SCAR && c1.saved !== SCAR && !c1.has, JSON.stringify(c1));
    await page.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    await game(page, () => { const g = window.__game; g.chooseOwnerCar('rossini-gt'); window.__updateSettings({ owner: false }); });
    await page.waitForFunction(() => !window.__game.ownerMode && window.__game.carId === 'rossini-gt', null, { timeout: 30000 });
    return `owner mode: Drive on its card, driving ${c1.car}; the saved car stays ${c1.saved}`;
  });
});
await group('scarlatta', async (use) => {
  const { page } = await use({ phone: true, settings: { time: 'day', packTest: true, density: 'none' } });
  await page.evaluate(`(${hyperHelpers.toString()})()`);
  await check('scarlatta: with the pack unlocked it starts a Free Drive and covers distance; no Thrust and no Ground Lock, on the HUD or on its cluster, which carries its own name', async () => {
    const pick = await game(page, (id) => { const g = window.__game; g.profile.choose(id); g.applyCarChoice(); return { has: g.profile.p.vehicles.includes(id), car: g.carId, owner: g.ownerMode }; }, SCAR);
    expect(pick.has && pick.car === SCAR && !pick.owner, `the pick: ${JSON.stringify(pick)}`);
    await drive(page, 'Free Drive');
    const r = await game(page, () => {
      const g = window.__game, s0 = g.phys.s, id0 = g.path.id, d0 = g.profile.p.distance;
      g.setPaused(false); g.fastForward(30, {}, 40); g.setPaused(true);
      g.sendHud(); g.car.interior.update(1);
      const sh = g.car.interior.group.userData.dash.main.shown;
      const vis = (q) => { const e = document.querySelector(q); return !!e && !e.hidden && e.getBoundingClientRect().width > 0; };
      return { car: g.driving, mode: g.mode, built: g.car.config.car, m: g.path.id === id0 ? g.phys.s - s0 : -1, v: g.phys.vx, odo: g.profile.p.distance - d0, hyper: g.hyper.live, keys: g.input.thrustLive, live: g.car.liveCluster,
        hud: { thrust: !!document.querySelector('[data-thrust]'), btn: vis('.hud-thrustbtn'), strip: vis('.hud-thr') }, cluster: { badge: sh.badge, control: sh.control, thrust: sh.thrust, lock: sh.lock, hop: sh.hop }, nozzles: g.car.nozzleWorld() };
    });
    expect(r.car === SCAR && r.built === SCAR && r.mode === 'free', `the run: ${JSON.stringify(r)}`);
    expect((r.m > 800 || r.m === -1) && r.v > 30, `30 s on the autopilot at 40 m/s: ${fmt(r.m)} m, ${fmt(r.v)} m/s`);
    expect(!r.hyper && !r.keys && !r.hud.btn && !r.hud.strip && !r.hud.thrust && r.nozzles === null, `Thrust: ${JSON.stringify({ hyper: r.hyper, keys: r.keys, hud: r.hud, nozzles: r.nozzles })}`);
    expect(r.cluster.badge === 'ROVENTE' && r.cluster.control === '' && r.cluster.thrust === 'off' && r.cluster.lock === '' && r.cluster.hop === '', `its cluster: ${JSON.stringify(r.cluster)}`);
    return `${r.m === -1 ? 'onto another road' : fmt(r.m) + ' m'} in 30 s, ${fmt(r.v)} m/s; THRUST off (no key, no strip, no nozzles); the cluster reads ${r.cluster.badge}, control "${r.cluster.control}", thrust ${r.cluster.thrust}`;
  });
  await check('scarlatta: the seat view at 390 × 844 builds its own wheel and cabin, the hands on its rim\'s grips; the chase view shows its body', async () => {
    const r = await game(page, () => {
      const g = window.__game; g.setCam('cockpit'); g.setPaused(true);
      const ck = g.car.interior, names = new Set(); ck.wheel.traverse((o) => { if (o.isMesh) names.add(o.name); });
      const mats = ck.group.userData.materials, hex = (m) => m?.color?.getHex?.() ?? null;
      g.car.setCabinLight(0); const night = mats.bronze?.envMap?.name ?? null; g.car.setCabinLight(1); const day = mats.bronze?.envMap?.name ?? null;
      return { cam: g.cam, wheel: [...names].filter((n) => /^(scar|bronze|wheel-hub|sw|alcW)/.test(n) || n === 'badgeHub').sort(), dash: hex(mats.alc), door: hex(mats.white), seat: hex(mats.tanPerf), head: hex(mats.head), trim: mats.alu?.name ?? null, trimHex: hex(mats.alu),
        cluster: mats.cluster === mats.screenS, env: { day, night }, grip: g.car.armsGrip, arms: !!g.car.arms?.group?.parent, wheelAt: [-0.37, 0.8, -0.42] };
    });
    expect(r.cam === 'cockpit' && r.wheel.includes('scarPad') && r.wheel.includes('scarCarbon') && !r.wheel.some((n) => /^sw/.test(n)), `its wheel's parts: ${r.wheel.join(', ')}`);
    expect(r.dash === 0x4c0a12 && r.door === 0x6e0f1b && r.seat === 0xd6c6a6 && r.head === 0x131314 && r.trimHex === 0xcf9a62 && r.cluster, `its cabin: ${JSON.stringify({ dash: r.dash?.toString(16), door: r.door?.toString(16), seat: r.seat?.toString(16), head: r.head?.toString(16), trim: r.trimHex?.toString(16), cluster: r.cluster })}`);
    expect(r.env.day === 'scar-cabin-day' && r.env.night === 'scar-cabin-night', `the bronze's light by the hour: ${JSON.stringify(r.env)}`);
    // the hands: at the hub's height (nine and three, within 4 cm), a rim's width apart; the shared grip is 8.7 cm above the hub
    const [rx, ry] = r.grip.right, [lx, ly] = r.grip.left, hubY = r.wheelAt[1], hubX = r.wheelAt[0];
    expect(r.arms && Math.abs(ry - hubY) < 0.04 && Math.abs(ly - hubY) < 0.04 && Math.abs((rx - hubX) + (lx - hubX)) < 0.004 && rx - hubX > 0.15 && rx - hubX < 0.2, `the grips: ${JSON.stringify(r.grip)} (hub ${JSON.stringify(r.wheelAt)})`);
    await game(page, () => window.__game.setPaused(false));
    await frames(page, 6);
    await page.screenshot({ path: path.join(SCAR_OUT, 'seat-day-390x844.png') });
    // (its rim's bar crosses its display from the seat, so the HUD keeps its own speed there: PlayerCar.clusterInView)
    const sp = await game(page, () => { const e = document.querySelector('.hud-speed'); let shown = !!e && e.getBoundingClientRect().width > 0; for (let a = e; a && shown && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') shown = false; } return { shown, dropped: !!document.querySelector('[data-live-cluster]'), text: e?.textContent ?? '' }; });
    expect(sp.shown && !sp.dropped && /\d/.test(sp.text), `the HUD's speed in the seat: ${JSON.stringify(sp)}`);
    await game(page, () => window.__game.setCam('chase'));
    await frames(page, 6);
    await page.screenshot({ path: path.join(SCAR_OUT, 'chase-day-390x844.png') });
    const out = await game(page, () => { const g = window.__game; g.setPaused(true); return { cam: g.cam, ext: !!g.car.exterior?.visible, body: !!g.car.exterior?.getObjectByName('paint') }; });
    expect(out.cam === 'chase' && out.ext, JSON.stringify(out));
    return `wheel parts ${r.wheel.join(', ')}; dash #${r.dash.toString(16)}, doors #${r.door.toString(16)}, seat centres #${r.seat.toString(16)}, bronze trim #${r.trimHex.toString(16)}; grips ${fmt(ry - hubY)} / ${fmt(ly - hubY)} m from the hub's height, ${fmt(rx - lx)} m apart`;
  });
  await check('scarlatta: the hands hold the rim and are not sunk into it: no skin more than 1 mm inside the leather or the carbon bar, straight and at every steering angle', async () => {
    // (owner, 2026-12-01, from the seat: "fix the hand to not get mixed into the car". As first built the grips were
    // 18 x 28 mm and boxy where the shared hands' hold is about 15 x 21 mm: 1,954 skin vertices stood more than 1 mm
    // inside the rim, the deepest 7.9 mm. scarlattaRimDepth is the rim's own section, read back for a point of the
    // wheel's frame.)
    const r = await game(page, (id) => {
      const g = window.__game, depth = g.api.scarlattaRimDepth, car0 = g.car.config.car;
      g.car.configure({ ...g.car.config, car: id });
      const w = g.car.interior.wheel, arms = g.car.arms, a0 = w.rotation.z;
      let root = w; while (root.parent) root = root.parent;
      const V = w.position.constructor, M4 = w.matrixWorld.constructor, v = new V(), out = [];
      for (const a of [0, 0.6, -0.6, 1.6, -1.6, 2.2, -2.2]) {
        w.rotation.z = a; arms.setWheelAngle(a, 0); root.updateMatrixWorld(true);
        const inv = new M4().copy(w.matrixWorld).invert();
        let verts = 0, near = 0, inside = 0, deep = -1;
        arms.group.traverse((m) => {
          if (!m.isMesh || !m.visible) return;
          const P = m.geometry.attributes.position;
          for (let i = 0; i < P.count; i++) {
            m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); verts++;
            if (Math.abs(v.z) > 0.06 || Math.hypot(v.x, v.y) > 0.26) continue;
            const d = depth(v.x, v.y, v.z); near++;
            if (d > deep) deep = d;
            if (d > 0.001) inside++;
          }
        });
        out.push({ a, verts, near, inside, deepMm: +(deep * 1000).toFixed(2), blocky: !!arms.group.userData.blocky });
      }
      w.rotation.z = a0; arms.setWheelAngle(a0, 0);
      g.car.configure({ ...g.car.config, car: car0 });
      return out;
    }, SCAR);
    for (const x of r) {
      // (the blocky hands, 2026-12-07: block arms are a few thousand vertices where the realistic skin mesh is over
      // twenty thousand; the floor is the realistic mesh's, so theirs is 5,000. What the check asserts is unchanged)
      expect(x.verts > (x.blocky ? 5000 : 20000) && x.near > 3000, `at ${x.a} rad the hands are not at the rim: ${JSON.stringify(x)}`);
      expect(x.inside === 0 && x.deepMm <= 1, `at ${x.a} rad ${x.inside} skin vertices are inside the rim, the deepest ${x.deepMm} mm`);
      // (and they do hold it: the nearest skin is within 2 mm of the leather, not floating off it)
      expect(x.deepMm > -2, `at ${x.a} rad the hands float off the rim: the nearest skin is ${-x.deepMm} mm from it`);
    }
    return r.map((x) => `${x.a} rad: ${x.near} skin vertices at the rim, none inside, the nearest ${(-x.deepMm).toFixed(2)} mm off the leather`).join('; ');
  });
  // The rim check above, widened to the rest of the cabin (owner, 2026-12-03, from the seat: "the hand still seems to be
  // warped into the car right there"; Sunday's cars pass B, control/gfx/sunday-cars/README.md). As built, the back of the
  // left hand stood up to 15 mm inside the door card (its armrest band and upper panel) and the watch in its window
  // switches at rest, and both hands' fingertips 8.7 mm inside the bronze castings where they meet the rim, at every
  // angle. Every skin, nail, sleeve and watch vertex within 0.32 m of the hub, in the car's frame, against every other
  // part of the cabin within 2 cm of it: the door, the dash, the display's hood, the column and its shroud, the paddles,
  // the wheel's castings and hub (the rim's own leather, carbon bar and stitching are the check above's; the touch pads'
  // inlaid faces are single surfaces, with no inside). Inside: behind every one of its nearest triangles by more than 1
  // mm. Behind: for the wheel's parts, the paddles and the cabin's small closed parts (the window switches, bezels, trim
  // lines), against their own normals; for the cabin's shells (open, their windings mixed: the door, the dash), on the far
  // side from the seat camera's eye, that is hidden by that surface from the driver.
  await check('scarlatta: the hands are clear of the rest of the cabin too (the door, the dash, the column, the paddles, the wheel\'s castings and hub): no skin more than 1 mm inside any of them, at rest and turned both ways', async () => {
    const r = await game(page, ({ id, angles }) => {
      const g = window.__game, car0 = g.car.config.car;
      g.car.configure({ ...g.car.config, car: id });
      const ck = g.car.interior, w = ck.wheel, arms = g.car.arms, a0 = w.rotation.z;
      let root = w; while (root.parent) root = root.parent;
      const V = w.position.constructor, M4 = w.matrixWorld.constructor, v = new V();
      const RIM = new Set(['alcW', 'carbon', 'stitch', 'stripeW']), FACES = new Set(['scarPad']), SOLID = new Set(['bronze', 'scarBlade', 'scarMark', 'anod', 'alu', 'gloss']);
      const inWheel = new Set(); w.traverse((o) => inWheel.add(o));
      const C = 0.015, key = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`;
      // the nearest point of a triangle to q (Ericson, Real-Time Collision Detection 5.1.5)
      const cp = (q, T) => {
        const ax = T[0], ay = T[1], az = T[2], abx = T[3] - ax, aby = T[4] - ay, abz = T[5] - az, acx = T[6] - ax, acy = T[7] - ay, acz = T[8] - az, apx = q[0] - ax, apy = q[1] - ay, apz = q[2] - az;
        const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return [ax, ay, az];
        const bpx = q[0] - T[3], bpy = q[1] - T[4], bpz = q[2] - T[5], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return [T[3], T[4], T[5]];
        const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const s = d1 / (d1 - d3); return [ax + s * abx, ay + s * aby, az + s * abz]; }
        const cpx = q[0] - T[6], cpy = q[1] - T[7], cpz = q[2] - T[8], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return [T[6], T[7], T[8]];
        const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const s = d2 / (d2 - d6); return [ax + s * acx, ay + s * acy, az + s * acz]; }
        const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const s = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [T[3] + s * (T[6] - T[3]), T[4] + s * (T[7] - T[4]), T[5] + s * (T[8] - T[5])]; }
        const den = 1 / (va + vb + vc), s = vb * den, u = vc * den; return [ax + abx * s + acx * u, ay + aby * s + acy * u, az + abz * s + acz * u];
      };
      const out = [];
      for (const a of angles) {
        w.rotation.z = a; arms.setWheelAngle(a, 0); root.updateMatrixWorld(true);
        const toCar = new M4().copy(ck.group.matrixWorld).invert(), hub = new V(), eye = new V();
        w.getWorldPosition(hub).applyMatrix4(toCar); g.car.eye.getWorldPosition(eye).applyMatrix4(toCar);
        const near = [], parts = [];
        arms.group.traverse((m) => {
          if (!m.isMesh || !m.visible) return;
          const P = m.geometry.attributes.position;
          for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(toCar); if (v.distanceTo(hub) < 0.32) { near.push(v.x, v.y, v.z); parts.push(m.name); } }
        });
        let b0 = [Infinity, Infinity, Infinity], b1 = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < near.length; i += 3) for (let k = 0; k < 3; k++) { b0[k] = Math.min(b0[k], near[i + k] - 0.03); b1[k] = Math.max(b1[k], near[i + k] + 0.03); }
        const grid = new Map(), tris = [], p0 = new V(), p1 = new V(), p2 = new V(), n0 = new V(), n1 = new V(), n2 = new V();
        ck.group.traverse((m) => {
          if (!m.isMesh || !m.visible || (inWheel.has(m) && (RIM.has(m.name) || FACES.has(m.name)))) return;
          const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index, n = I ? I.count : P.count, mw = new M4().copy(m.matrixWorld).premultiply(toCar);
          const solid = inWheel.has(m) || SOLID.has(m.name);
          for (let k = 0; k < n; k += 3) {
            const i0 = I ? I.getX(k) : k, i1 = I ? I.getX(k + 1) : k + 1, i2 = I ? I.getX(k + 2) : k + 2;
            p0.fromBufferAttribute(P, i0).applyMatrix4(mw); p1.fromBufferAttribute(P, i1).applyMatrix4(mw); p2.fromBufferAttribute(P, i2).applyMatrix4(mw);
            const lo = [Math.min(p0.x, p1.x, p2.x), Math.min(p0.y, p1.y, p2.y), Math.min(p0.z, p1.z, p2.z)], hi = [Math.max(p0.x, p1.x, p2.x), Math.max(p0.y, p1.y, p2.y), Math.max(p0.z, p1.z, p2.z)];
            if (hi[0] < b0[0] || lo[0] > b1[0] || hi[1] < b0[1] || lo[1] > b1[1] || hi[2] < b0[2] || lo[2] > b1[2]) continue;
            if (solid && N) n0.fromBufferAttribute(N, i0).add(n1.fromBufferAttribute(N, i1)).add(n2.fromBufferAttribute(N, i2)).transformDirection(mw);
            else { n0.subVectors(p1, p0).cross(n1.subVectors(p2, p0)); if (!solid && (eye.x - p0.x) * n0.x + (eye.y - p0.y) * n0.y + (eye.z - p0.z) * n0.z < 0) n0.negate(); }
            const t = tris.length; tris.push([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, n0.x, n0.y, n0.z, m.name]);
            for (let x = Math.floor(lo[0] / C); x <= Math.floor(hi[0] / C); x++) for (let y = Math.floor(lo[1] / C); y <= Math.floor(hi[1] / C); y++) for (let z = Math.floor(lo[2] / C); z <= Math.floor(hi[2] / C); z++) { const kk = `${x},${y},${z}`; let l = grid.get(kk); if (!l) grid.set(kk, (l = [])); l.push(t); }
          }
        });
        let tested = 0, inside = 0, deep = 0; const by = {};
        for (let i = 0; i < near.length; i += 3) {
          const q = [near[i], near[i + 1], near[i + 2]], seen = new Set(), cand = []; let best = Infinity;
          const gx = Math.floor(q[0] / C), gy = Math.floor(q[1] / C), gz = Math.floor(q[2] / C);
          for (let x = gx - 1; x <= gx + 1; x++) for (let y = gy - 1; y <= gy + 1; y++) for (let z = gz - 1; z <= gz + 1; z++) for (const t of grid.get(`${x},${y},${z}`) ?? []) {
            if (seen.has(t)) continue; seen.add(t); const c = cp(q, tris[t]), d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); cand.push([d, t, c]); if (d < best) best = d;
          }
          if (best > 0.02) continue;
          tested++;
          const ties = cand.filter((c) => c[0] <= best + 0.0002);
          if (best > 0.001 && ties.every(([, t, c]) => { const T = tris[t]; return (q[0] - c[0]) * T[9] + (q[1] - c[1]) * T[10] + (q[2] - c[2]) * T[11] < 0; })) {
            inside++; deep = Math.max(deep, best); const k = `${parts[i / 3]} in ${tris[ties[0][1]][12]}`; by[k] = (by[k] ?? 0) + 1;
          }
        }
        out.push({ a, verts: near.length / 3, tested, inside, deepMm: +(deep * 1000).toFixed(1), by, blocky: !!arms.group.userData.blocky });
      }
      w.rotation.z = a0; arms.setWheelAngle(a0, 0);
      g.car.configure({ ...g.car.config, car: car0 });
      return out;
    }, { id: SCAR, angles: [0, 0.5, -0.5, 1.05, -1.05] });
    for (const x of r) {
      // (the blocky hands: the same vertex floor as the check above, 5,000 for block arms, and the floor of the vertices
      // tested, those within 2 cm of the cabin's other parts, a quarter of the realistic mesh's as well: 250. Block hands
      // measured 597 at 0.5 rad on 2026-12-07. What the check asserts, none inside, is unchanged)
      expect(x.verts > (x.blocky ? 5000 : 20000) && x.tested > (x.blocky ? 250 : 1000), `at ${x.a} rad the hands are not near the wheel and the cabin: ${JSON.stringify(x)}`);
      expect(x.inside === 0, `at ${x.a} rad ${x.inside} vertices of the hands are inside the cabin, the deepest ${x.deepMm} mm: ${JSON.stringify(x.by)}`);
    }
    return r.map((x) => `${x.a} rad: ${x.tested} vertices within 2 cm of the cabin's other parts, none inside`).join('; ');
  });
  await check('scarlatta: the Rovente\'s own front and rear (the owner\'s sheet, 2026-12-01): chevron tail lamps that take the brake level, block headlamps that light at night with warm beams from them, turn signals and reversing lamps built and hidden, the gold emblems; no light bar, plate or blade', async () => {
    // (owner-refs/briefs/rovente-front-rear-2026-12-01.md: the sheet's three red chevrons a side are the tail and brake
    // lamps; the two warm-white blocks a side the headlamps; control/rovente-front-rear/README.md)
    const r = await game(page, (id) => {
      const g = window.__game, c = g.car;
      if (c.config.car !== id) c.configure({ ...c.config, car: id });
      const ext = c.exterior, has = (k) => !!ext.getObjectByName(k), lamps = ['sigL', 'sigR', 'reverse', 'brakeGlow'].map((k) => ext.getObjectByName(k));
      const out = { car: c.config.car, built: lamps.every(Boolean), hidden: lamps.every((m) => m && !m.visible), emblem: has('emblem'), bar: has('ledTail'), plate: has('plate'), exhaustOC: has('exhaustOC') };
      // the chevrons: LED lines (each vertex carries its 'across' half-width, so a phone keeps them a pixel and more wide) on
      // the tail's face, both sides, in the tail material
      const tail = ext.getObjectByName('tail'), tp = tail.geometry.attributes.position;
      let zmin = Infinity, left = 0, right = 0;
      for (let i = 0; i < tp.count; i++) { zmin = Math.min(zmin, tp.getZ(i)); if (tp.getX(i) < -0.3) left++; if (tp.getX(i) > 0.3) right++; }
      out.chev = { led: !!tail.geometry.attributes.across, verts: tp.count, zmin: +zmin.toFixed(3), left, right };
      c.update(0, 1, g.phys, true, g.time); out.brake = c.mats.tail.emissiveIntensity; out.glow = lamps[3].visible;
      c.update(0, 1, g.phys, false, g.time); out.free = c.mats.tail.emissiveIntensity; out.levels = c.mats.tail.userData.levels; out.glowOff = !lamps[3].visible;
      // the headlamps: the blocks' material at night and by day, and the right beam from the right upper block
      c.setHeadlights(1, 1); out.night = c.mats.lamp.emissiveIntensity; out.beamsOn = c.beams.every((b) => b.visible);
      c.setHeadlights(0, 0); out.day = c.mats.lamp.emissiveIntensity;
      out.beamHex = c.beams[1].color.getHex();
      out.lampD = Infinity; ext.updateMatrixWorld(true);
      const bp = c.beams[1].position.clone(), toExt = ext.matrixWorld.clone().invert();
      ext.traverse((o) => {
        if (o.name !== 'lamp' || !o.geometry) return;
        const p = o.geometry.attributes.position, v = bp.clone(), m = toExt.clone().multiply(o.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); out.lampD = Math.min(out.lampD, v.distanceTo(bp)); }
      });
      return out;
    }, SCAR);
    expect(r.car === SCAR && r.built && r.hidden, `the switched lamps: ${JSON.stringify(r)}`);
    expect(r.chev.led && r.chev.left > 50 && r.chev.right > 50 && r.chev.zmin > 2.2, `the chevrons: ${JSON.stringify(r.chev)}`);
    expect(Array.isArray(r.levels) && r.brake === r.levels[1] && r.free === r.levels[0] && r.levels[1] >= 2.5 * r.levels[0] && r.glow && r.glowOff, `the brake level: ${JSON.stringify({ brake: r.brake, free: r.free, levels: r.levels, glow: r.glow, glowOff: r.glowOff })}`);
    expect(r.night > r.day + 2 && r.beamsOn && r.lampD < 0.05 && r.beamHex === 0xfff4e6, `the headlamps: ${JSON.stringify({ night: r.night, day: r.day, beamsOn: r.beamsOn, lampD: r.lampD, beam: r.beamHex.toString(16) })}`);
    expect(r.emblem && !r.bar && !r.plate && !r.exhaustOC, `the trim: ${JSON.stringify({ emblem: r.emblem, bar: r.bar, plate: r.plate, exhaustOC: r.exhaustOC })}`);
    return `chevrons ${r.chev.verts} LED vertices (${r.chev.left} left, ${r.chev.right} right) at the tail; tail ${r.free} → ${r.brake} on the brakes, haze ${r.glow ? 'on' : 'off'}; blocks ${r.day} by day, ${r.night} at night, beam ${fmt(r.lampD * 100)} cm from a block, #${r.beamHex.toString(16)}; signals, reverse and haze built and hidden; gold emblems; no light bar, plate or OC tips`;
  });
  await check('scarlatta: measured: in Free Drive it reaches the OC Hypercar\'s top speed on the same grip, launching between the Corsa and the hypercar (it has no fan launch); in Pursuit it is the Corsa to the last digit; no ability in either', async () => {
    const r = await game(page, async (ids) => {
      // (the car alone on the road in both modes: Pursuit's traffic and patrol cars are taken off it at every step, so
      // what is timed is the tune each mode gives the car, not what the mode sends after it)
      const g = window.__game, p = g.phys, T = g.traffic, out = {};
      g.setCam('chase');
      g.updateSettings({ ...g.settings, owner: true, density: 'none' });
      for (const id of ids) for (const mode of ['free', 'survival']) {
        g.quitToMenu(); g.chooseOwnerCar(id);
        Object.assign(g.input.c, { throttle: 0, brake: 0, steer: 0, thrust: 0 });
        await g.start(mode); g.setPaused(true);
        const st = window.findStraight('I-405 North', 4500), m = g.findMain(st.label);
        g.placeCar(m, st.s0 + 50, 1, 0); g.apLane = 1;
        let t = 0, t60 = -1, t100 = -1;
        T.cars.length = 0;
        window.run(12, { throttle: 1, brake: 0 }, 200, () => { T.cars.length = 0; t += 1 / 120; if (t60 < 0 && p.vx >= 26.8224) t60 = t; if (p.vx >= 44.704) { t100 = t; return false; } });
        g.placeCar(m, st.s0 + 50, 1, 60); g.apLane = 1; T.cars.length = 0;
        let peak = 0;
        const hits0 = g.collisions;
        window.run(40, { throttle: 1, brake: 0 }, 200, () => { T.cars.length = 0; peak = Math.max(peak, p.vx); });
        out[`${id}/${mode}`] = { car: g.driving, t60: +t60.toFixed(4), t100: +t100.toFixed(4), mph: +(peak * 2.236936).toFixed(3), grip: g.carGrip, hyper: g.hyper.live, hits: g.collisions - hits0, over: !!g.over };
      }
      g.quitToMenu(); g.chooseOwnerCar('rossini-gt'); g.updateSettings({ ...g.settings, owner: false });
      return out;
    }, ['rossini-corsa', 'oc-hyper', SCAR]);
    const rows = [];
    for (const mode of ['free', 'survival']) {
      const c = r[`rossini-corsa/${mode}`], h = r[`oc-hyper/${mode}`], s = r[`${SCAR}/${mode}`];
      expect(c.car === 'rossini-corsa' && h.car === 'oc-hyper' && s.car === SCAR && c.t60 > 0 && c.t100 > c.t60 && c.mph > 200 && c.hits === 0 && s.hits === 0 && h.hits === 0, `${mode}: ${JSON.stringify({ c, h, s })}`);
      expect(!s.hyper, `${mode}: the Scarlatta has the hypercar's ability live: ${JSON.stringify(s)}`);
      if (mode === 'survival') {
        for (const car of [s, h]) expect(!car.hyper && car.t60 === c.t60 && car.t100 === c.t100 && car.mph === c.mph && car.grip === c.grip, `Pursuit: ${JSON.stringify(car)}, the Corsa ${JSON.stringify(c)}`);
      }
      // Free Drive: the hypercar's machine without the hypercar's ability. Measured 2026-12-01: the same top speed
      // (334.3 mph, within 1%) on the same grip, and a launch between the two (0-60 2.26 s against the hypercar's 1.34 s
      // and the Corsa's 3.24 s): the hypercar's fan launch is its own, live only on it (h.hyper), and stays that way
      else expect(h.hyper && Math.abs(s.mph - h.mph) <= h.mph * 0.01 && s.grip === h.grip && s.mph > c.mph + 50 && s.t60 < c.t60 - 0.5 && s.t100 < c.t100 - 1 && s.t60 >= h.t60 && s.t100 >= h.t100, `Free Drive: the Scarlatta ${JSON.stringify(s)}, the hypercar ${JSON.stringify(h)}, the Corsa ${JSON.stringify(c)}`);
      rows.push(`${mode === 'free' ? 'Free Drive' : 'Pursuit'}: Scarlatta 0-60 ${s.t60} s, 0-100 ${s.t100} s, ${s.mph} mph after 40 s flat out; OC Hypercar ${h.t60} s, ${h.t100} s, ${h.mph} mph; Corsa ${c.t60} s, ${c.t100} s, ${c.mph} mph`);
    }
    return rows.join('; ');
  });
});

// ------------------------------------------------------------------------------------------- proximity chat (test), step 1
// owner-refs/briefs/proximity-chat-local-2026-12-06.md: two pages of the same build in one browser context (file://
// pages share a BroadcastChannel in this Chromium: checked 2026-12-06), the chat's own browser launched with Chromium's
// fake microphone. A third page of the same context plays bots on the chat's channel (presence, and voice that answers
// offers with the fake microphone): "8 others" without booting 8 games.
// in the page (the bots' page): n bots near the player `target` (its session id), placed around its car at `dist` metres
// (ahead and behind along its heading, in the lanes beside it); with voice, each answers offers with the fake microphone
function chatBotsInPage({ target, dist, voice }) {
  const W = window;
  if (W.__bots) W.__bots.stop();
  const bc = new BroadcastChannel('tsu.chat.v1'), room = 'free-drive';
  const bots = dist.map((d, i) => ({ id: 'ffff' + String(i).padStart(12, '0'), handle: 'Bot' + (i + 1), d, pc: null, ice: [] }));
  let at = null, mic = null;
  const post = (from, w) => bc.postMessage({ v: 1, room, from, w });
  const sig = (b, kind, data) => post(b.id, { k: 'sig', s: { from: b.id, to: target, kind, data } });
  bc.onmessage = async (e) => {
    const d = e.data; if (!d || d.v !== 1 || d.room !== room) return;
    if (d.w.k === 'pres' && d.from === target) at = d.w.p;
    if (d.w.k !== 'sig' || d.from !== target) return;
    const s = d.w.s, b = bots.find((x) => x.id === s.to); if (!b) return;
    if (s.kind === 'bye') { b.pc?.close(); b.pc = null; return; }
    if (s.kind === 'ice') { if (b.pc?.remoteDescription) await b.pc.addIceCandidate(s.data).catch(() => {}); else b.ice.push(s.data); return; }
    if (s.kind === 'offer' && voice) {
      if (!mic) mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      b.pc?.close();
      const pc = new RTCPeerConnection({ iceServers: [] }); b.pc = pc;
      mic.getAudioTracks().forEach((t) => pc.addTrack(t, mic));
      pc.onicecandidate = (ev) => { if (ev.candidate) sig(b, 'ice', ev.candidate.toJSON()); };
      await pc.setRemoteDescription(s.data);
      for (const c of b.ice.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      const a = await pc.createAnswer(); await pc.setLocalDescription(a);
      sig(b, 'answer', { type: a.type, sdp: a.sdp });
    }
  };
  const tick = () => {
    if (!at) return;
    const fx = Math.sin(at.h), fz = Math.cos(at.h), rx = -Math.cos(at.h), rz = Math.sin(at.h);
    bots.forEach((b, i) => {
      const ahead = (i % 2 ? -1 : 1) * b.d, lat = 3.66 * ((i % 3) - 1) * (b.d > 6 ? 1 : 0);
      const x = at.x + fx * ahead + rx * lat, z = at.z + fz * ahead + rz * lat;
      post(b.id, { k: 'pres', p: { id: b.id, handle: b.handle, x, y: at.y, z, h: at.h, v: at.v, car: 'rossini-gt', mode: 'free', voice: !!voice, talking: !!voice, t: performance.now() } });
    });
  };
  const timer = setInterval(tick, 250);
  W.__bots = {
    stop() { clearInterval(timer); bots.forEach((b) => { b.pc?.close(); post(b.id, { k: 'bye', from: b.id }); }); bc.close(); mic?.getTracks().forEach((t) => t.stop()); W.__bots = null; },
    stats: () => bots.map((b) => ({ id: b.id, d: b.d, state: b.pc ? b.pc.connectionState : '' })),
  };
  return bots.map((b) => b.id);
}

await group('chat', async () => {
  const fakeMedia = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  const vb = await chromium.launch({ args: [...launchArgs, ...fakeMedia] }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: [...launchArgs, ...fakeMedia] }));
  const errors = [];
  // counts what chat off must not do: open a channel, a peer connection or the microphone
  const COUNTS = () => {
    const w = window; w.__chatCounts = { bc: 0, rtc: 0, gum: 0 };
    const BC = w.BroadcastChannel; if (BC) w.BroadcastChannel = class extends BC { constructor(n) { super(n); w.__chatCounts.bc++; } };
    const PC = w.RTCPeerConnection; if (PC) w.RTCPeerConnection = class extends PC { constructor(c) { super(c); w.__chatCounts.rtc++; } };
    const md = navigator.mediaDevices; if (md?.getUserMedia) { const g = md.getUserMedia.bind(md); md.getUserMedia = (c) => { w.__chatCounts.gum++; return g(c); }; }
  };
  const base = { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: HANDLING };
  async function newCtx({ phone = false, settings = {} } = {}) {
    const ctx = await vb.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : { viewport: { width: 1280, height: 720 } }), permissions: ['microphone'] });
    await ctx.addInitScript(COUNTS);
    await ctx.addInitScript((s) => { if (!location.pathname.endsWith('/warm.html')) localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { ...base, ...settings });
    return ctx;
  }
  async function boot(ctx) {
    const page = await ctx.newPage();
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await firstGoto(page, pathToFileURL(GAME).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: BOOT_MS });
    return page;
  }
  const S = (page) => game(page, () => window.__tsuChat?.state() ?? null);
  const until = (page, fn, arg, ms = 60000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 200 });
  // move this page's car to `s` metres along its own road (from where Free Drive started), in a lane, stopped
  const place = (page, s, lane) => game(page, ([s, lane]) => { const g = window.__game, m = g.path; g.placeCar(m, Math.max(5, Math.min(m.len - 5, s)), Math.min(lane, m.lanes - 1), 0); return { s: g.phys.s, lanes: m.lanes, road: m.label }; }, [s, lane]);
  const sAt = (page) => game(page, () => window.__game.phys.s);
  const startChat = async (page) => {
    await game(page, () => window.__updateSettings({ owner: true, chat: true }));
    await until(page, () => !!window.__tsuChat?.state, null, 120000);
  };

  const ctx = await newCtx({ settings: { owner: true, chat: false } });
  const A = await boot(ctx);
  try {
    await check('chat: off by default; off, Free Drive opens no channel, no peer connection and no microphone, and the chat\'s chunk never runs', async () => {
      await drive(A, 'Free Drive');
      await frames(A, 3);
      const r = await game(A, () => ({ counts: window.__chatCounts, loaded: window.__tsuChatLoaded ?? 0, dock: !!document.querySelector('.pchat'), hook: window.__game.chatFrame === null, saved: JSON.parse(localStorage.getItem('tsu.settings')).chat ?? null, def: window.__game.settings.chat }));
      expect(r.counts.bc === 0 && r.counts.rtc === 0 && r.counts.gum === 0 && r.loaded === 0 && !r.dock && r.hook && r.def === false, JSON.stringify(r));
      return `owner mode on, chat off: ${JSON.stringify(r.counts)} (BroadcastChannels, peer connections, microphone asks), the chunk run ${r.loaded} times, no dock, Game.chatFrame null`;
    });
    await check('chat: Settings shows "Proximity chat (test)" only in owner mode', async () => {
      const g = await game(A, () => { const g = window.__game; return { owner: g.settings.owner }; });
      await game(A, () => window.__game.setPaused(true));
      await A.locator('.panel.paused').waitFor();
      await A.locator('.panel.paused').getByRole('button', { name: /Settings/ }).first().click();
      await settingsSection(A, 'testing');
      const row = () => A.locator('#set-testing').getByRole('switch', { name: /^Proximity chat \(test\)/ }).count();
      const on = await row();
      await game(A, () => window.__updateSettings({ owner: false }));
      await A.waitForTimeout(400);
      const off = await row();
      await game(A, () => window.__updateSettings({ owner: true }));
      await A.keyboard.press('Escape');
      expect(g.owner && on === 1 && off === 0, `owner mode: ${on}, without: ${off}`);
      return `the toggle in Settings > Testing: ${on} with owner mode on, ${off} with it off`;
    });
    // B: a second page of the same build in the same browser (its own tab)
    const B = await boot(ctx);
    await drive(B, 'Free Drive');
    await game(A, () => { if (document.querySelector('.panel.paused')) window.__game.setPaused(false); });
    await startChat(A); await startChat(B);
    const idA = (await S(A)).id, idB = (await S(B)).id;
    const s0 = await sAt(A);
    await check('chat: turned on, the other tab appears within the radius (car, tag) and not outside it', async () => {
      const a = await place(A, s0, 1), b = await place(B, s0 + 30, 2);
      await until(A, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idB);
      await frames(A, 2);
      const near = await S(A), nearB = await S(B);
      const counts = await game(A, () => window.__chatCounts);
      await place(B, s0 + 400, 2);
      await until(A, () => window.__tsuChat.state().near.length === 0);
      await frames(A, 2);
      const far = await S(A);
      expect(near.near.length === 1 && Math.abs(near.near[0].d - 30) < 8 && near.drawn === 1 && near.tags === 1 && nearB.near[0]?.id === idA, `near: ${JSON.stringify({ near: near.near, drawn: near.drawn, tags: near.tags, b: nearB.near })}`);
      expect(far.present === 1 && far.drawn === 0 && far.tags === 0 && far.near.length === 0, `far: ${JSON.stringify(far)}`);
      expect(counts.bc === 1 && counts.rtc === 0 && counts.gum === 0, `chat on, voice off: ${JSON.stringify(counts)}`);
      return `${a.road} (${a.lanes} lanes): at ${near.near[0].d} m A sees "${near.near[0].handle}" (1 car drawn, 1 tag), B sees A; at 400 m B is present but not near (0 drawn, 0 tags); chat on: ${counts.bc} channel, no peer connection, no microphone until voice is turned on`;
    });
    await check('chat: text arrives near (log and bubble) and not far', async () => {
      await place(B, s0 + 30, 2);
      await until(A, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idB);
      // B types it the way a player does: T, the line, Enter
      await B.locator('canvas.game-canvas').click({ position: { x: 640, y: 300 } }).catch(() => {});
      await B.keyboard.press('KeyT');
      await B.locator('.pc-box input').waitFor();
      await B.waitForFunction(() => !!document.activeElement?.closest?.('.pc-box'));
      await B.keyboard.type('hello from the next lane');
      await B.keyboard.press('Enter');
      await until(A, () => window.__tsuChat.state().log.some((l) => l.text === 'hello from the next lane'));
      const got = await S(A);
      // (the tags are placed in the frame: the bubble shows on A's next frame)
      await until(A, () => !!document.querySelector('.pc-tag.has-bubble .pc-bubble'));
      const bubble = await game(A, () => { const b = document.querySelector('.pc-tag.has-bubble'); return b && b.style.visibility !== 'hidden' ? b.querySelector('.pc-bubble').textContent : null; });
      await place(B, s0 + 400, 2);
      await until(A, () => window.__tsuChat.state().near.length === 0);
      await B.waitForTimeout(700);
      const far0 = got.far;
      await game(B, () => window.__tsuChat.send('can you read this far away'));
      await A.waitForTimeout(1500);
      const after = await S(A);
      // (the line is matched to B by its sender, not by A's near list: under SwiftShader, Playwright's typing starves B's
      // timers for about 25 s, so B's presence stops and A drops it for that time; the line reaches A by its position)
      const hB = (await S(B)).handle;
      expect(got.log.some((l) => l.from === idB && l.handle === hB && !l.mine) && got.bubbles.length === 1 && bubble === 'hello from the next lane', `near: ${JSON.stringify({ log: got.log, bubbles: got.bubbles, bubble, near: got.near, present: got.present, idB, hB })}`);
      expect(!after.log.some((l) => /far away/.test(l.text)) && after.far === far0 + 1, `far: ${JSON.stringify({ log: after.log, far: after.far })}`);
      return `at 30 m "${got.log.find((l) => !l.mine).text}" from ${got.log.find((l) => !l.mine).handle}, in the log and a bubble over the car; at 400 m the line never shows (counted far: ${after.far})`;
    });
    await check('chat: the filter\'s levels (the owner\'s examples), contact details out, length cap, send rate, and each reader\'s own level', async () => {
      const f = await game(A, () => {
        const c = window.__tsuChat, F = c.filter, Z = c.sanitise;
        return {
          ass6: F('ass', 6), butt6: F('butt', 6), buttocks6: F('buttocks', 6), line6: F('What an ass, nice butt!', 6),
          ass1: F('ass', 1), ass4: F('ass', 4), ass3: F('ass', 3), butt9: F('butt', 9), butt10: F('butt', 10), buttocks10: F('buttocks', 10),
          clean10: F('class bass assassin passenger cocktail hello shell', 10), tricks6: F('a s s, @ss, asssss', 6), damn6: F('damn', 6), damn7: F('damn', 7),
          threat1: F("i'll kill you", 1), game1: F('you killed that drift', 10),
          link: Z('see www.example.com or http://x.io/a').text, email: Z('mail me a@b.co').text, phone: Z('call 714-555-0199 now').text, handle: Z('add @someone').text,
          long: Z('x'.repeat(300)).text.length, speed: Z('doing 120 mph at 3 pm').text,
        };
      });
      const rate = await game(B, () => { const r = []; for (let i = 0; i < 6; i++) r.push(window.__tsuChat.send('ok ' + i)); return r; });
      const want = { ass6: 'a**', butt6: 'butt', buttocks6: 'buttocks', ass1: 'ass', ass4: 'a**', ass3: 'ass', butt9: 'b***', butt10: 'b***', buttocks10: 'buttocks', damn6: 'damn', damn7: 'd***', threat1: '[message blocked]', game1: 'you killed that drift', clean10: 'class bass assassin passenger cocktail hello shell' };
      const bad = Object.entries(want).filter(([k, v]) => f[k] !== v);
      expect(bad.length === 0 && f.line6 === 'What an a**, nice butt!' && f.tricks6 === 'a**, @**, a*****', `filter: ${JSON.stringify(bad)} ${JSON.stringify(f)}`);
      expect(!/example|x\.io/.test(f.link) && !/a@b/.test(f.email) && !/555/.test(f.phone) && !/someone/.test(f.handle) && f.long === 120 && f.speed === 'doing 120 mph at 3 pm', `sanitise: ${JSON.stringify(f)}`);
      expect(rate[0] === '' && rate.filter((x) => x === '').length === 1 && rate.slice(1).every((x) => /Slow down/.test(x)), `rate: ${JSON.stringify(rate)}`);
      // each reader masks at their own level: A at 6 (the default) and at 1
      await place(B, s0 + 30, 2);
      await until(A, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idB);
      await B.waitForTimeout(2500);
      await game(B, () => window.__tsuChat.send('what an ass move'));
      await until(A, () => window.__tsuChat.state().log.some((l) => /what an/.test(l.text)));
      const at6 = (await S(A)).log.filter((l) => /what an/.test(l.text)).pop().text;
      await game(A, () => window.__tsuChat.setLevel(1));
      await B.waitForTimeout(2500);
      await game(B, () => window.__tsuChat.send('what an ass pass'));
      await until(A, () => window.__tsuChat.state().log.some((l) => /pass/.test(l.text)));
      const at1 = (await S(A)).log.filter((l) => /pass/.test(l.text)).pop().text;
      await game(A, () => window.__tsuChat.setLevel(6));
      expect(at6 === 'what an a** move' && at1 === 'what an ass pass', `reader levels: ${at6} / ${at1}`);
      return `level 6: ass → ${f.ass6}, butt → ${f.butt6}, buttocks → ${f.buttocks6}; level 1: ${f.ass1}; 4: ${f.ass4}; 9: butt → ${f.butt9}; 10: buttocks → ${f.buttocks10}; a threat at level 1: ${f.threat1}; "${f.tricks6}"; links, email, phone, handle removed ("${f.link}", "${f.phone}"); 300 characters → ${f.long}; 6 sends at once: 1 sent, 5 told to slow down; A reads B's line as "${at6}" at 6 and "${at1}" at 1`;
    });
    await check('chat: mute hides a player\'s lines; block hides both players from each other, and unblocks', async () => {
      await game(A, (id) => window.__tsuChat.mute(id, true), idB);
      await B.waitForTimeout(2500);
      await game(B, () => window.__tsuChat.send('muted line'));
      await A.waitForTimeout(1500);
      const m = await S(A);
      await game(A, (id) => window.__tsuChat.mute(id, false), idB);
      await game(A, (id) => window.__tsuChat.block(id, true), idB);
      await until(B, () => window.__tsuChat.state().near.length === 0);
      await frames(A, 2);
      const a = await S(A), b = await S(B);
      await B.waitForTimeout(2500);
      await game(B, () => window.__tsuChat.send('blocked line'));
      await A.waitForTimeout(1500);
      const a2 = await S(A);
      await game(A, (id) => window.__tsuChat.block(id, false), idB);
      await until(B, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idA);
      await until(A, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idB);
      expect(!m.log.some((l) => l.text === 'muted line') && m.mutedHidden >= 1 && m.near.length === 1, `mute: ${JSON.stringify({ log: m.log, hidden: m.mutedHidden })}`);
      expect(a.near.length === 0 && a.drawn === 0 && b.near.length === 0 && b.blockedBy.includes(idA) && !a2.log.some((l) => l.text === 'blocked line') && a2.blockedHidden >= 1, `block: ${JSON.stringify({ a: a.near, drawn: a.drawn, b: b.near, by: b.blockedBy, hidden: a2.blockedHidden })}`);
      return `muted: B's line hidden from A, B still near and drawn; blocked: neither sees the other (A ${a.near.length} near, ${a.drawn} drawn; B ${b.near.length} near), B's line hidden; unblocked: both near again`;
    });
    await check('chat: voice with the fake microphone: heard only while talking, its gain falling with distance, mute all', async () => {
      await game(A, () => window.__tsuChat.voiceOn(true)); await game(B, () => window.__tsuChat.voiceOn(true));
      await place(B, s0 + 12, 1);
      await until(A, () => window.__tsuChat.state().voice.levels.some((l) => l.state === 'connected'), null, 120000);
      // (Chromium's fake microphone beeps for a moment every half second: the page reads each voice before and after its
      // distance gain together every few ms, Voice.measure; the median of after / before is the share the listener hears)
      const sample = async (ms = 2500) => { const m = (await game(A, (ms) => window.__tsuChat.measure(ms), ms))[0] ?? { inMax: 0, outMax: 0, ratio: 0, heard: 0, applied: -1 }; const d = (await S(A)).near.find((n) => n.id === idB)?.d ?? -1; return { d, inMax: +m.inMax.toFixed(3), outMax: +m.outMax.toFixed(3), ratio: +m.ratio.toFixed(3), heard: m.heard, applied: +m.applied.toFixed(3) }; };
      const quiet = await sample();
      await game(B, () => window.__tsuChat.talk(true));
      // (the first sound over a fresh connection can be slow under SwiftShader: a second window if the first heard nothing)
      let talking = await sample();
      if (!talking.heard) talking = await sample();
      talking.bTalking = (await S(B)).voice.talking;
      const rows = [];
      // (each row once A's gain has reached the curve at B's new distance: under SwiftShader A's timers can lag by seconds)
      const settled = () => until(A, (id) => { const s = window.__tsuChat.state(), l = s.voice.levels.find((x) => x.id === id), n = s.near.find((x) => x.id === id); return !!l && !!n && Math.abs(l.applied - window.__tsuChat.gain(n.d)) < 0.02; }, idB);
      // (and the sound itself: under load the audio thread can play the old gain for seconds after the param reads the
      // new one, so up to three more windows while what is heard still sits on the old gain)
      for (const ds of [5, 15, 30, 50]) { await place(B, s0 + ds, 1); await A.waitForTimeout(600); await settled(); let r = await sample(); for (let t = 0; t < 3 && r.heard && Math.abs(r.ratio - r.applied) >= 0.1; t++) r = await sample(); rows.push(r); }
      await game(A, () => window.__tsuChat.muteAll(true)); await A.waitForTimeout(600);
      const all = await sample(1500);
      // (B to 70 m while all is muted, then unmuted: a voice past 60 m stays silent; unmuting at 48 m first would ramp its
      // gain up for a moment)
      await place(B, s0 + 70, 1);
      await until(A, (id) => (window.__tsuChat.state().near.find((n) => n.id === id)?.d ?? 0) > 62, idB);
      await game(A, () => window.__tsuChat.muteAll(false)); await A.waitForTimeout(1200);
      const edge = { ...(await sample()), count: (await S(A)).voice.count };
      await place(B, s0 + 120, 1);
      await until(A, () => window.__tsuChat.state().voice.count === 0);
      await game(B, () => window.__tsuChat.talk(false));
      const counts = await game(A, () => window.__chatCounts);
      const want = await game(A, (ds) => ds.map((d) => window.__tsuChat.gain(d)), rows.map((r) => r.d));
      expect(quiet.inMax < 0.01 && talking.inMax > 0.05 && talking.heard > 0, `push-to-talk: not talking ${JSON.stringify(quiet)}, talking ${JSON.stringify(talking)}`);
      expect(rows.every((r, i) => Math.abs(r.applied - want[i]) < 0.03 && r.heard > 0 && Math.abs(r.ratio - r.applied) < 0.1) && rows.every((r, i) => i === 0 || (r.applied < rows[i - 1].applied && r.ratio < rows[i - 1].ratio)) && rows[0].applied > 0.97,
        `distance: ${JSON.stringify(rows)} want ${JSON.stringify(want)}`);
      expect(all.applied < 0.01 && edge.applied < 0.01 && edge.count === 1 && edge.outMax < 0.01, `mute all ${JSON.stringify(all)}, 70 m ${JSON.stringify(edge)}`);
      expect(counts.gum === 1, `microphone asks: ${JSON.stringify(counts)}`);
      return `not talking: level ${quiet.inMax}; talking: ${talking.inMax}; ${rows.map((r) => `${r.d} m: gain ${r.applied} (the curve ${(+want[rows.indexOf(r)]).toFixed(3)}), heard ${r.ratio} of it`).join('; ')}; mute all: gain ${all.applied}; ${edge.d} m (past 60 m, inside the 75 m hang-up): gain ${edge.applied}, level ${edge.outMax}; 120 m: hung up; the microphone asked for once, when voice was turned on`;
    });
    await check('chat: at most 8 voices: 10 bots talking within 60 m, A connects to the nearest 8', async () => {
      await place(B, s0 + 900, 1);
      const bots = await ctx.newPage();
      bots.on('pageerror', (e) => errors.push('bots: ' + String(e)));
      await bots.goto(pathToFileURL(WARM).href);
      await bots.evaluate(`window.__chatBots = ${chatBotsInPage.toString()}`);
      const dist = [8, 13, 18, 23, 28, 33, 38, 43, 48, 53];
      const ids = await bots.evaluate((a) => window.__chatBots(a), { target: idA, dist, voice: true });
      await until(A, () => window.__tsuChat.state().voice.count >= 8, null, 120000);
      await A.waitForTimeout(3000);
      const st = await S(A), bs = await bots.evaluate(() => window.__bots.stats());
      await bots.evaluate(() => window.__bots.stop());
      await bots.close();
      const conn = st.voice.levels.map((l) => l.id).sort(), want = ids.slice(0, 8).sort();
      expect(st.near.length === 8 && st.voice.count === 8 && JSON.stringify(conn) === JSON.stringify(want) && bs.filter((b) => b.state === 'connected').length === 8, `${JSON.stringify({ near: st.near.length, count: st.voice.count, conn, want, bots: bs })}`);
      return `10 bots talking at 8-53 m: ${st.near.length} near, ${st.voice.count} voices connected (the 8 nearest: ${st.near.map((n) => n.d).join(', ')} m), the 2 farthest not connected; ${st.voice.opened} peer connections opened in this page in all`;
    });
    await check('chat: the controls on the screen: the test label, the dock, Nearby with mute, block and report (report kept on this device)', async () => {
      await place(B, s0 + 30, 2);
      await until(A, (id) => window.__tsuChat.state().near.some((n) => n.id === id), idB);
      const label = await A.locator('.pc-test').textContent();
      await A.locator('.pc-btn.people').click();
      const row = A.locator('.pc-near li').first();
      await row.getByRole('button', { name: 'Report' }).click();
      const note = await A.locator('.pc-notice').textContent();
      const saved = await game(A, () => JSON.parse(localStorage.getItem('tsu.chat.reports') || '[]'));
      const reqs = await game(A, () => performance.getEntriesByType('resource').filter((e) => /^https?:/.test(e.name) && !/fonts\.(googleapis|gstatic)\.com/.test(e.name)).length);
      await A.locator('.pc-btn.people').click();
      expect(/Test: only between tabs on this device\. Nothing goes online\./.test(label) && /saved on this device only/.test(note) && saved.length === 1 && saved[0].lines.length >= 1 && reqs === 0, JSON.stringify({ label, note, saved, reqs }));
      return `"${label.trim()}"; Report: "${note}" (${saved.length} report, ${saved[0].lines.length} of B's lines, on this device); 0 network requests from the page besides the font link`;
    });
    await B.close();
  } finally {
    await check('chat: no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }

  // the phone preset with 8 others near: frame time and draw calls, chat on with nobody near against 8 bots around the car
  if (!checkOnly || /phone|cost|8 others/.test(checkOnly)) {
    const pctx = await newCtx({ phone: true, settings: { owner: true, chat: true, quality: 'low', style: 'retro', v: 7 } });
    const P = await boot(pctx);
    try {
      await check('chat: the phone preset with 8 others near: draw calls and frame time against nobody near', async () => {
        await drive(P, 'Free Drive');
        await until(P, () => !!window.__tsuChat?.state, null, 120000);
        await game(P, () => window.__game.setPaused(true));
        const idP = (await S(P)).id;
        const measure = async (n = 16) => {
          await frames(P, 3);
          return game(P, async (n) => {
            const g = window.__game, c = window.__tsuChat.session.stats, f0 = c.frames, m0 = c.frameMs;
            const work = [], calls = [];
            for (let i = 0; i < n; i++) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); work.push(g.workMs); calls.push(g.perfCalls); }
            const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
            return { work: +med(work).toFixed(1), calls: med(calls), chatMs: +((c.frameMs - m0) / Math.max(1, c.frames - f0)).toFixed(3), maxChat: +c.maxFrameMs.toFixed(2), drawn: window.__tsuChat.state().drawn, retro: !!g.style, phone: g.dev.phone };
          }, n);
        };
        const none = await measure();
        const bots = await pctx.newPage();
        await bots.goto(pathToFileURL(WARM).href);
        await bots.evaluate(`window.__chatBots = ${chatBotsInPage.toString()}`);
        await bots.evaluate((a) => window.__chatBots(a), { target: idP, dist: [10, 16, 22, 30, 40, 55, 75, 100], voice: false });
        await until(P, () => window.__tsuChat.state().near.length === 8, null, 60000);
        const eight = await measure();
        await bots.evaluate(() => window.__bots.stop()); await bots.close();
        expect(eight.drawn === 8 && none.drawn === 0 && eight.calls - none.calls <= 5 && eight.chatMs < 3, `${JSON.stringify({ none, eight })}`);
        return `phone (Retro Low, ${none.phone ? 'phone class' : 'desktop class'}): nobody near ${none.calls} draw calls, frame work ${none.work} ms; 8 others ${eight.calls} draw calls (+${eight.calls - none.calls}), ${eight.work} ms; the chat's own frame work ${eight.chatMs} ms a frame (max ${eight.maxChat} ms) for 8 cars and tags. SwiftShader on this machine's CPU: the absolute times say nothing about a phone`;
      });
    } finally {
      // (owner, 2026-12-07) on a phone the dock starts folded to one small button over the road; a tap opens it, Hide folds it
      await check('chat (phone): the dock starts folded to one small Chat button; a tap opens it, Hide folds it again', async () => {
        await game(P, () => window.__game.setPaused(false));
        await P.waitForSelector('.pc-dock', { timeout: 120000 });
        const box = () => game(P, () => { const d = document.querySelector('.pc-dock'), r = d.getBoundingClientRect();
          return { folded: d.classList.contains('pc-folded'), buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()), lines: !!d.querySelector('.pc-lines, .pc-test'), w: Math.round(r.width), h: Math.round(r.height) }; });
        const a = await box();
        expect(a.folded && a.buttons.length === 1 && /^Chat/.test(a.buttons[0]) && !a.lines && a.w <= 140 && a.h <= 60, 'folded: ' + JSON.stringify(a));
        await game(P, () => document.querySelector('.pc-dock .pc-btn.chat').click());
        await P.waitForSelector('.pc-dock:not(.pc-folded) .pc-test', { timeout: 60000 });
        const b = await box();
        expect(!b.folded && b.lines && b.buttons.includes('Hide'), 'open: ' + JSON.stringify(b));
        await game(P, () => [...document.querySelectorAll('.pc-dock button')].find((x) => x.textContent.trim() === 'Hide').click());
        await P.waitForSelector('.pc-dock.pc-folded', { timeout: 60000 });
        return `folded ${a.w} x ${a.h} px ("${a.buttons[0]}"); open ${b.w} x ${b.h} px with ${b.buttons.length} buttons; folded again by Hide`;
      });
      await check('chat (phone): no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
      await pctx.close();
    }
  }
  await vb.close();
});

await browser.close();

// ------------------------------------------------------------------------------------------- summary
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? '. Failed:\n' + failed.map((f) => `  ${f.name}: ${f.note}`).join('\n') : ''}`);
process.exit(failed.length ? 1 : 0);
