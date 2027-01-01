// Turning the phone (owner, 2026-12-22: "vertical or sideways"; src/ui/turn.ts, Touch.tsx). Real touches (the DevTools
// protocol) on a phone-sized page, turned both ways mid-drive. About a minute a part:
//   node tests/turn-phone.mjs turn      GAS and the steering held through a turn, the brake's slide, a lost finger,
//                                       the controls' places in both, one new buffer per turn
//   node tests/turn-phone.mjs lost      a finger the phone took away mid-drive: the next one steers, brakes and drives
//   node tests/turn-phone.mjs stuck     steering and pedals that stopped answering a thumb still on them (2027-01-01)
//   node tests/turn-phone.mjs tip       the one-time tip: once, not in Pursuit, not set to Vertical, not after a reload
//   node tests/turn-phone.mjs setting   Settings > HUD & Map > Screen: kept, its words on an iPhone and where a lock works
// No part named: all four. GAME_HTML: another build; TURN_SHOTS: a folder for pictures.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IPHONE_INSETS, setInsets, insetOffenders } from './safe-areas.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = pathToFileURL(process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html')).href;
const parts = process.argv.slice(2), want = (p) => !parts.length || parts.includes(p), SHOTS = process.env.TURN_SHOTS;
const OUT = path.join(ROOT, 'tests', 'out'), WARM = pathToFileURL(path.join(OUT, 'warm.html')).href; mkdirSync(OUT, { recursive: true }); writeFileSync(path.join(OUT, 'warm.html'), '<!doctype html><meta charset="utf-8"><title>warm</title>');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const UP = { width: 390, height: 844 }, SIDE = { width: 844, height: 390 }, TIP = 'Turn your phone for a wider view.';

let fails = 0;
const ok = (c, msg) => { console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

async function open({ settings = {}, hints = true, ua, init } = {}) {
  const ctx = await browser.newContext({ viewport: UP, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ...(ua ? { userAgent: ua } : {}) });
  // seeded once: a reload keeps what the game saved
  await ctx.addInitScript(({ s, hints }) => {
    if (location.pathname.endsWith('/warm.html') || localStorage.getItem('turn.seeded')) return;
    localStorage.setItem('turn.seeded', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s));
    if (hints) for (const k of ['retrotbar', 'radial', 'hbslide']) localStorage.setItem('tsu.hint.' + k, '1');
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
  }, { hints, s: { quality: 'low', style: 'retro', look: 'ultra', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: 0.35, hudStyle: 'modern', ...settings } });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(WARM); await p.goto(GAME); await menu(p);   // (a blank page first: Chromium can lose what a context's first file:// page saves, tests/regression.mjs)
  return { ctx, p };
}
const menu = (p) => p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar'), null, { polling: 200 });
async function drive(p, mode = /Free Drive/) {
  await p.getByRole('radio', { name: mode }).click();
  await p.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await p.waitForFunction(() => !window.__game.inAttract && document.querySelector('.touch') && !document.querySelector('.overlay.menu, .loadbar'), null, { polling: 200 });
}
const frames = async (p, n) => { const f = await p.evaluate(() => window.__game.frames); await p.waitForFunction((t) => window.__game.frames >= t, f + n, { polling: 50 }); };
const mid = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const read = (p) => p.evaluate(() => { const g = window.__game, t = g.input.touch; return { v: Math.abs(g.phys.vx) * 2.23694, dist: g.distance, paused: g.paused, mark: window.__mark, gas: t.gas, brake: t.brake, hb: t.handbrake, steer: t.steer,
  down: [...document.querySelectorAll('.pedal.down, .pedal.pulled')].map((e) => e.className) }; });

if (want('turn')) {
  console.log('turn: GAS, the steering and BRAKE through a turn');
  const { ctx, p } = await open(), cdp = await ctx.newCDPSession(p);
  // (the browser hands a move to the page with its next frame: a move waits for two)
  const touch = async (type, points) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }); if (type === 'touchMove') await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  await drive(p);
  // counts the drawing buffer's new sizes: a turn should make one
  await p.evaluate(() => {
    window.__mark = 'same page'; window.__sizes = 0;
    const cv = window.__game.renderer.domElement, d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
    Object.defineProperty(cv, 'width', { get() { return d.get.call(this); }, set(v) { window.__sizes++; d.set.call(this, v); } });
    window.__game.traffic.cars.length = 0; window.__game.fastForward(4, {}, 60);
  });
  let gas = { ...(await mid(p, '.pedal.gas')), id: 1 }, steer = { ...(await mid(p, '.touch-steer')), id: 2 };
  for (const [name, size, insets] of [['upright to sideways', SIDE, IPHONE_INSETS.landscape], ['sideways to upright', UP, IPHONE_INSETS.portrait]]) {
    gas = { ...(await mid(p, '.pedal.gas')), id: 1 }; steer = { ...(await mid(p, '.touch-steer')), id: 2 };
    await touch('touchStart', [gas]);
    await touch('touchStart', [gas, steer]);
    await touch('touchMove', [gas, { ...steer, x: steer.x + 20 }]);
    await frames(p, 3);
    const a = await read(p);
    ok(a.gas && a.steer > 0.2, `${name}: GAS and the steering held (steer ${a.steer.toFixed(2)}, ${a.v.toFixed(1)} mph)`);
    await p.evaluate(() => { window.__sizes = 0; });
    await p.setViewportSize(size); await setInsets(p, insets); await p.waitForTimeout(500);
    const b = await read(p);
    ok(b.mark === 'same page' && !b.paused && b.dist >= a.dist, `the same drive: no reload, no pause (${a.dist.toFixed(0)} m, then ${b.dist.toFixed(0)} m)`);
    ok(b.v > a.v - 3 && b.v < a.v + 45, `the speed carries on: ${a.v.toFixed(1)} then ${b.v.toFixed(1)} mph`);
    ok(b.gas && b.steer === 0, `GAS still held, the steering straight (steer ${b.steer})`);
    const n = await p.evaluate(() => ({ n: window.__sizes, w: window.__game.renderer.domElement.clientWidth, asp: window.__game.camera.aspect }));
    ok(n.n === 1 && Math.abs(n.asp - size.width / size.height) < 0.01, `one new drawing buffer for the turn (${n.n}), the view at its new shape (${n.asp.toFixed(2)})`);
    // the finger is somewhere else on the page now: its next move is the new middle, then it steers from there
    const far = { id: 2, x: size.width * 0.4, y: size.height * 0.6 };
    await touch('touchMove', [gas, far]);
    const c = await read(p); ok(Math.abs(c.steer) < 0.05, `the thumb's first move after the turn doesn't jerk the wheel (${c.steer.toFixed(2)})`);
    await touch('touchMove', [gas, { ...far, x: far.x - 21 }]);
    const d = await read(p); ok(Math.abs(d.steer + 0.3) < 0.05, `and it steers from there (${d.steer.toFixed(2)})`);
    await touch('touchEnd', [gas]); await touch('touchEnd', []);
    const e = await read(p); ok(!e.gas && e.steer === 0 && !e.down.length, `both let go as the fingers lift (${JSON.stringify([e.gas, e.steer, e.down])})`);
    await frames(p, 2);
    const off = await insetOffenders(p, insets); ok(!off.length, `every control inside the safe areas${off.length ? ': ' + off.join('; ') : ''}`);
    const over = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.app button, .pedal, .touch-steer')].filter((e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width && b.height && s.visibility !== 'hidden' && s.pointerEvents !== 'none' && +s.opacity > 0.05 && !e.closest('.notices'); })
        .map((e) => ({ n: e.getAttribute('aria-label') || e.textContent.trim() || e.className, b: e.getBoundingClientRect(), e }));
      const bad = [];
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { if (r[i].e.contains(r[j].e) || r[j].e.contains(r[i].e)) continue;
        const a = r[i].b, b = r[j].b, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) bad.push(`${r[i].n.slice(0, 24)} / ${r[j].n.slice(0, 24)} ${w.toFixed(0)}x${h.toFixed(0)}`); }
      return { n: r.length, bad };
    });
    ok(over.n >= 5 && !over.bad.length, `${over.n} controls, none over another${over.bad.length ? ': ' + over.bad.join('; ') : ''}`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `drive-${size.width}x${size.height}.png`) });
  }
  // BRAKE held through a turn: still the brake (a page that turned is not a slide up), and lifts clean
  let br = { ...(await mid(p, '.pedal.brake')), id: 3 };
  await touch('touchStart', [br]); await p.setViewportSize(SIDE); await p.waitForTimeout(300);
  await touch('touchMove', [{ id: 3, x: 700, y: 200 }]);
  let s = await read(p); ok(s.brake && !s.hb, `BRAKE held through a turn stays the brake, no handbrake (${JSON.stringify([s.brake, s.hb])})`);
  await touch('touchMove', [{ id: 3, x: 700, y: 160 }]);
  s = await read(p); ok(s.hb && !s.brake, 'a slide up from there pulls the handbrake');
  await p.setViewportSize(UP); await p.waitForTimeout(300); await touch('touchMove', [{ id: 3, x: 300, y: 500 }]);
  s = await read(p); ok(s.hb && !s.brake, 'the handbrake stays pulled through a turn while held');
  await touch('touchEnd', []);
  s = await read(p); ok(!s.hb && !s.brake && !s.down.length, 'and lets go with the finger');
  // a finger the system dropped during the turn without a word (its lift never reaches the page)
  await p.evaluate(() => { for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(k, (e) => { if (window.__deaf) { e.stopImmediatePropagation(); } }, true); window.__deaf = true; });
  gas = { ...(await mid(p, '.pedal.gas')), id: 1 };
  await touch('touchStart', [gas]); await p.setViewportSize(SIDE); await touch('touchEnd', []);
  await p.waitForTimeout(500);
  s = await read(p); ok(!s.gas && !s.down.length, `a lift lost in the turn does not leave GAS stuck (${s.gas})`);
  await p.evaluate(() => { window.__deaf = false; });
  await ctx.close();
}

// The steering that froze (owner, 2026-12-25): the phone took the finger and told the page nothing, no lift and no cancel.
if (want('lost')) {
  console.log('lost: a finger taken away without a word, then a new one');
  const { ctx, p } = await open(), cdp = await ctx.newCDPSession(p);
  const touch = async (type, points) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }); await p.waitForTimeout(80); };
  await drive(p);
  await p.evaluate(() => { for (const k of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) window.addEventListener(k, (e) => { if (window.__deaf) e.stopImmediatePropagation(); }, true); });
  // (the listener above has to be first: the drive's own are put on again after it)
  await p.evaluate(() => { window.__steer = () => window.__game.input.touch.steer; });
  await p.getByRole('button', { name: /^Pause/ }).first().click(); await p.getByRole('button', { name: /^Resume/ }).first().click(); await p.waitForSelector('.touch-steer');
  const deaf = (v) => p.evaluate((x) => { window.__deaf = x; }, v), steer = () => p.evaluate(() => window.__steer());
  const pad = await mid(p, '.touch-steer'), gasAt = await mid(p, '.pedal.gas'), brakeAt = await mid(p, '.pedal.brake');
  const lose = async (pt) => { await deaf(true); await touch('touchEnd', []); await deaf(false); void pt; };
  await touch('touchStart', [{ ...pad, id: 1 }]); await touch('touchMove', [{ x: pad.x + 30, y: pad.y, id: 1 }]);
  const before = await steer(); await lose();
  ok(before > 0.3 && await steer() === before, `the finger is gone and the page was not told: the steering is still on (${before.toFixed(2)})`);
  await touch('touchStart', [{ ...pad, id: 2 }]);
  ok(await steer() === 0, 'a new finger on the slider: the old steering lets go');
  await touch('touchMove', [{ x: pad.x - 42, y: pad.y, id: 2 }]);
  const now = await steer(); ok(now < -0.5, `and it steers at once (${now.toFixed(2)})`);
  await touch('touchEnd', []); ok(await steer() === 0, 'and lets go with it');
  // lost again, and the next touch is somewhere else
  await touch('touchStart', [{ ...pad, id: 3 }]); await touch('touchMove', [{ x: pad.x + 30, y: pad.y, id: 3 }]); await lose();
  await touch('touchStart', [{ ...gasAt, id: 4 }]);
  let s = await read(p); ok(await steer() === 0 && s.gas, 'a press on GAS frees lost steering too, and is gas');
  await lose(); await touch('touchStart', [{ ...gasAt, id: 5 }]);
  s = await read(p); ok(s.gas && s.down.length === 1, 'GAS lost, GAS again: gas'); await touch('touchEnd', []);
  s = await read(p); ok(!s.gas && !s.down.length, 'and it lifts');
  await touch('touchStart', [{ ...brakeAt, id: 6 }]); await lose(); await touch('touchStart', [{ ...brakeAt, id: 7 }]);
  s = await read(p); ok(s.brake && !s.hb, 'BRAKE lost, BRAKE again: the brake'); await touch('touchEnd', []);
  s = await read(p); ok(!s.brake && !s.hb && !s.down.length, 'and it lifts');
  // (DevTools' touchEnd lifts the finger named in it, or every finger when none is; a move lifts nobody)
  // two real fingers: the second on the slider does not take a held one's place, and GAS with it changes nothing
  const a = { x: pad.x + 30, y: pad.y, id: 1 };
  await touch('touchStart', [{ ...pad, id: 1 }]); await touch('touchMove', [a]);
  await touch('touchStart', [a, { x: pad.x - 40, y: pad.y, id: 2 }]); await touch('touchMove', [a, { x: pad.x - 60, y: pad.y, id: 2 }]);
  ok(await steer() === before, 'an extra finger does not take the slider from the one holding it');
  await touch('touchEnd', [{ x: pad.x - 60, y: pad.y, id: 2 }]); ok(await steer() === before, 'the extra finger lifts, the steering stays'); await touch('touchStart', [a, { ...gasAt, id: 3 }]);
  s = await read(p); ok(await steer() === before && s.gas, 'steering and GAS held together');
  await touch('touchEnd', [{ ...gasAt, id: 3 }]); s = await read(p); ok(await steer() === before && !s.gas, 'GAS lifts, the steering stays');
  await touch('touchEnd', []); ok(await steer() === 0, 'and the steering lifts');
  await ctx.close();
}

if (want('stuck')) {
  console.log('stuck: a thumb still on the control, and the control not answering');
  const { ctx, p } = await open(), cdp = await ctx.newCDPSession(p); const touch = async (type, points) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points }); await p.waitForTimeout(80); };
  await drive(p); const steer = () => p.evaluate(() => window.__game.input.touch.steer), pad = await mid(p, '.touch-steer'), gasAt = await mid(p, '.pedal.gas'), brakeAt = await mid(p, '.pedal.brake');
  await touch('touchStart', [{ ...pad, id: 1 }]); await touch('touchMove', [{ x: pad.x + 160, y: pad.y, id: 1 }]); ok(await steer() === 1, 'a long slide is full lock');
  await touch('touchMove', [{ x: pad.x + 125, y: pad.y, id: 1 }]); const back = await steer(); ok(back > 0.4 && back < 0.6, `35 px back, still far past the pad: the wheel comes back with it (${back.toFixed(2)})`);
  await touch('touchMove', [{ x: pad.x + 20, y: pad.y, id: 1 }]); ok(await steer() === -1, 'and over to the other side without a lift'); await touch('touchEnd', []); ok(await steer() === 0, 'it lifts');
  const moved = { x: pad.x + 30, y: pad.y, id: 1 }; await touch('touchStart', [{ ...pad, id: 1 }]); await touch('touchMove', [moved]); await touch('touchStart', [moved, { ...gasAt, id: 2 }]);
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); let s = await read(p); ok(!s.gas, 'the window loses the focus for a moment: everything lets go');
  await touch('touchMove', [{ ...moved, x: moved.x + 4 }, { x: gasAt.x + 2, y: gasAt.y, id: 2 }]); s = await read(p); ok(s.gas && await steer() > 0.3, `both thumbs are still there: gas and steering are back (${(await steer()).toFixed(2)})`); await touch('touchEnd', []);
  s = await read(p); ok(!s.gas && await steer() === 0, 'and both lift');
  await touch('touchStart', [{ ...brakeAt, id: 3 }]); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await touch('touchMove', [{ x: brakeAt.x + 2, y: brakeAt.y, id: 3 }]); s = await read(p); ok(s.brake && !s.hb, 'BRAKE too'); await touch('touchEnd', []);
  const no = await p.evaluate(() => ['.touch-steer', '.pedal.gas', '.pedal.brake'].map((q) => { const e = new TouchEvent('touchstart', { bubbles: true, cancelable: true }); document.querySelector(q).dispatchEvent(e); return e.defaultPrevented; }));
  ok(no.every(Boolean), 'a touch on them is never the phone\'s long press (no magnifier)');
  const box = await p.evaluate(() => { const r = document.querySelector('.touch-steer').getBoundingClientRect(); return { l: r.left, t: r.top, b: r.bottom }; }), hit = await p.evaluate(({ l, t, b }) => [[l + 30, t - 12], [l - 8, t + 20], [l + 30, b + 12]].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.touch-steer')), box);
  ok(hit.every(Boolean), `just off the pad still steers: ${hit}`); await ctx.close();
}

const seen = (p) => p.evaluate(() => ({ key: localStorage.getItem('tsu.hint.turn'), log: window.__notices.log.map((n) => n.text) }));
if (want('tip')) {
  console.log('tip: once, in a calm Free Drive');
  const WAIT = 19000;
  const quiet = async (label, opt, mode) => { const { ctx, p } = await open(opt); await drive(p, mode); await sleep(WAIT); const s = await seen(p); ok(!s.key && !s.log.includes(TIP), `${label}: no tip in ${WAIT / 1000} s`); await ctx.close(); };
  const first = async () => {
    const { ctx, p } = await open({ hints: false });
    await drive(p); const t0 = Date.now();
    await p.waitForFunction((t) => window.__notices.current?.text === t && document.querySelector('.hud-msg[data-kind="tip"], .hud-msg[data-kind="result"]'), TIP, { timeout: 60000, polling: 100 });
    const s = await p.evaluate((t) => {
      const n = document.querySelector('.hud-msg'), b = n.getBoundingClientRect(), hit = [];
      for (const e of document.querySelectorAll('.app button, .pedal, .touch-steer, .hud-plate, .corner')) { if (n.contains(e) || e.contains(n)) continue; const r = e.getBoundingClientRect(); if (r.width && Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1) hit.push(e.className); }
      return { hit, box: [b.left, b.top, b.right, b.bottom].map(Math.round), fits: b.left >= 0 && b.right <= innerWidth, live: [...document.querySelectorAll('.notice-live')].map((e) => e.getAttribute('aria-live') + ':' + e.textContent), key: localStorage.getItem('tsu.hint.turn'), n: window.__notices.log.filter((x) => x.text === t).length, gap: window.__notices.log.length > 1 };
    }, TIP);
    ok(s.key === '1' && s.n === 1 && s.gap, `a new player's first drive: the tip shows once, ${((Date.now() - t0) / 1000).toFixed(0)} s in, after the first hint has gone (${JSON.stringify(s.box)})`);
    ok(!s.hit.length && s.fits, `it covers no control, instrument or map${s.hit.length ? ': ' + s.hit.join(', ') : ''}`);
    ok(s.live.includes('polite:' + TIP), 'a screen reader hears it, politely');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'tip-390x844.png') });
    await p.waitForFunction((t) => window.__notices.current?.text !== t, TIP, { timeout: 15000 });
    ok(true, 'it goes by itself');
    await p.reload(); await menu(p); await drive(p); await sleep(WAIT);
    const r = await seen(p); ok(r.key === '1' && !r.log.includes(TIP), `not again after a reload${r.key === '1' && !r.log.includes(TIP) ? '' : ': ' + JSON.stringify(r)}`);
    await ctx.close();
  };
  await Promise.all([first(), quiet('Pursuit', {}, /Pursuit/), quiet('Screen set to Vertical', { settings: { screen: 'vertical' } })]);
}

if (want('setting')) {
  console.log('setting: Screen, and what it says');
  const toHud = async (p) => { await p.getByRole('button', { name: 'Settings', exact: true }).first().click(); await p.locator('.s-pick select').selectOption('hud'); await p.waitForSelector('#screen-note'); };
  const pick = async (p, name) => { await p.getByRole('group', { name: 'Screen' }).getByRole('button', { name }).click(); await p.waitForTimeout(250); return p.locator('#screen-note').textContent(); };
  const on = (p) => p.evaluate(() => [document.querySelector('.seg[aria-label="Screen"] [aria-pressed="true"]')?.textContent, JSON.parse(localStorage.getItem('tsu.settings')).screen]);
  {
    // an iPhone's Safari: screen.orientation is there, its lock is not
    const { ctx, p } = await open({ ua: IPHONE, init: () => { delete ScreenOrientation.prototype.lock; delete Element.prototype.requestFullscreen; } });
    await toHud(p);
    ok((await on(p))[0] === 'Auto', 'a save from before the setting reads Auto');
    const v = await pick(p, 'Vertical');
    ok(/^Safari can't hold the screen for you\. Use the Portrait lock in Control Center\./.test(v), `iPhone, Vertical: "${v}"`);
    const s = await p.evaluate(() => { const e = document.querySelector('.seg[aria-label="Screen"]'), b = [...e.querySelectorAll('button')].map((x) => x.getBoundingClientRect()); return { h: Math.min(...b.map((r) => r.height)), r: Math.max(...b.map((r) => r.right)), font: parseFloat(getComputedStyle(document.querySelector('#screen-note')).fontSize) }; });
    ok(s.h >= 44 && s.r <= 390 && s.font >= 12, `its buttons are ${s.h.toFixed(0)} px high, the words ${s.font} px`);
    if (SHOTS) { await p.locator('#screen-note').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, 'setting-vertical-390x844.png') }); }
    const w = await pick(p, 'Sideways'); ok(/^Safari can't turn the screen for you\. Turn off the Portrait lock/.test(w), `iPhone, Sideways: "${w}"`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'setting-sideways-390x844.png') });
    await p.reload(); await menu(p); await toHud(p);
    const k = await on(p); ok(k[0] === 'Sideways' && k[1] === 'sideways', `kept after a reload (${k})`);
    const a = await pick(p, 'Auto'); ok(/^The game turns when you turn your phone\./.test(a), `Auto: "${a}"`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'setting-auto-390x844.png') });
    await ctx.close();
  }
  {
    // stand-ins for Chrome on Android: the lock is refused until the page is in full screen
    const { ctx, p } = await open({ init: () => {
      const l = window.__locks = []; let full = null;
      Object.defineProperty(document, 'fullscreenEnabled', { get: () => !window.__noFull }); Object.defineProperty(document, 'fullscreenElement', { get: () => full });
      Element.prototype.requestFullscreen = async function () { l.push('full'); full = this; };
      Document.prototype.exitFullscreen = async () => { l.push('exit'); full = null; document.dispatchEvent(new Event('fullscreenchange')); };
      ScreenOrientation.prototype.lock = async (o) => { if (!full) throw new DOMException('not in full screen', 'SecurityError'); l.push(o); };
      ScreenOrientation.prototype.unlock = () => { l.push('unlock'); };
    } });
    await toHud(p);
    const v = await pick(p, 'Vertical'); let l = await p.evaluate(() => window.__locks.splice(0));
    ok(l.join() === 'full,portrait' && v === 'The screen stays upright while the game is in full screen.', `where a lock works it is used: ${l.join(', ')}; "${v}"`);
    await p.evaluate(() => document.exitFullscreen()); await p.waitForTimeout(150);
    const later = await p.locator('#screen-note').textContent(); ok(/only in full screen/.test(later), `full screen left: "${later}"`);
    await p.evaluate(() => { window.__locks.length = 0; });
    await pick(p, 'Auto'); l = await p.evaluate(() => window.__locks.splice(0)); ok(l.join() === 'unlock', `Auto lets it go: ${l.join(', ')}`);
    await p.evaluate(() => { window.__noFull = true; });
    const no = await pick(p, 'Sideways'); ok(/^This browser can't turn the screen for you\./.test(no), `a refused lock is said plainly: "${no}"`);
    await ctx.close();
  }
}
ok(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
