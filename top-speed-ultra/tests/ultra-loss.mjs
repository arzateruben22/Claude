// The lost-graphics test (2026-12-22; the owner's iPhone on v96: Ultra "glitchy", then the menu's self-driving car under
// dead driving controls: owner-refs/bugs/2026-12-21-ultra-freeze). WEBGL_lose_context takes the 3D context away at every
// moment it can go, on a phone's page on Ultra, and each case must end in one of the honest states: the menu; a drive
// whose BRAKE, GAS, STEER and Pause all answer; the pause screen; or the end card. Never one's picture under another's
// buttons, never a dead or black screen.
//   node tests/ultra-loss.mjs [game.html] [case ...]      (no case: all)
// Half a pixel per point (the picture's size changes nothing tested here; it is what makes this bearable in software).
// Software rendering: it proves the order of events, not an iPhone's memory limit.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2), html = argv.find((a) => a.endsWith('.html'));
const GAME = pathToFileURL(path.resolve(html ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'))).href;
const OUT = process.env.OUT ?? path.join(ROOT, 'tests', 'out', 'ultra-loss'); mkdirSync(OUT, { recursive: true });
const only = argv.filter((a) => !a.endsWith('.html'));
const ULTRA = { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true, look: 'hd' }, RETRO = { quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra' };
const ANAHEIM = { start: 'Anaheim: Harbor Blvd', time: 'day', weather: 'clear' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const must = (ok, why) => { if (!ok) throw new Error(why); };
const WAIT = Number(process.env.WAIT ?? 240000), LONG = { timeout: WAIT, polling: 100 };   // (WAIT=90000 for a build that hangs)

// A case that ended well leaves its page for the next (a boot takes minutes in software): back on the menu, the case's
// settings put in as Settings does. A case about the boot itself, or after a failure, gets a new page.
let kept = null;
async function open(set = ULTRA, { wait = true, fresh = false } = {}) {
  if (kept && wait && !fresh) {
    const p = kept; p.errs.length = 0;
    const s = await state(p); if (s.pause) { await p.locator('.pause-resume').tap(); await sleep(400); }
    if (!s.menu) await toMenu(p);
    await p.evaluate((u) => window.__updateSettings({ start: 'I-405 North', ...u }), set); await sleep(300); await p.evaluate(() => window.__game.warmIdle()); await menuUp(p);
    return p;
  }
  if (kept) { await kept.context().close(); kept = null; }
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 0.5, userAgent: UA });
  await ctx.addInitScript((s) => {
    if (location.pathname.endsWith('/warm.html') || localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.hint.retrotbar', '1'); localStorage.setItem('tsu.hint.radial', '1');
  }, { v: 6, density: 'light', tile: 'free', ...set });
  // (every WebGL context the page makes: a walk has its own)
  await ctx.addInitScript(() => { window.__mark = localStorage.getItem('tsu.gpuRisk'); const o = HTMLCanvasElement.prototype.getContext; window.__gls = []; HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = o.call(this, k, ...a); if (c && /webgl/.test(k) && !window.__gls.includes(c)) window.__gls.push(c); return c; }; });
  return load(ctx, wait, true);
}
async function load(ctx, wait = true, first = false) {
  const p = await ctx.newPage(); p.setDefaultTimeout(WAIT); p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)));
  p.on('console', (m) => { if (/corrected|context restore|warm-up|^start /.test(m.text())) p.errs.push(m.text().slice(0, 200)); });
  p.cdp = await ctx.newCDPSession(p);
  if (first) { writeFileSync(path.join(OUT, 'warm.html'), '<!doctype html><title>warm</title>'); await p.goto(pathToFileURL(path.join(OUT, 'warm.html')).href); }   // (a blank page first: Chromium can lose what a context's first file:// page saves, tests/regression.mjs)
  await p.goto(GAME); await hooks(p);
  if (wait) await menuUp(p);
  return p;
}
// the phone kills the page (no event, unlike a reload), and the viewer opens it again
async function killed(p) {
  const ctx = p.context();
  await sleep(8000);                                            // (Chromium keeps a page's newest writes for up to 5 s before they are safe from a crash)
  const t0 = Date.now(), was = await p.evaluate(() => { const g = window.__game; const w = { now: Date.now(), mark: localStorage.getItem('tsu.gpuRisk'), armed: g.riskArmed, frames: g.riskFrames, warming: g.warming, since: g.riskAt && Math.round(performance.now() - g.riskAt) }; g.riskTick = () => {}; window.requestAnimationFrame = () => 0; return w; });
  await sleep(6000);   // (and its frames stop: drawing in software, a second and more a frame back to back, the page never idled, and what it had saved 10 to 20 s before was not yet with the browser when it died: the mark was lost, or an older one came back)
  // (the mark's clock stops where it was read, above, so the idle seconds cannot clear it; how late the kill lands is logged)
  const t1 = Date.now();
  const gone = p.waitForEvent('crash', { timeout: 120000 }); p.cdp.send('Page.crash').catch(() => {}); await gone; was.late = Date.now() - t1;   // (a page busy building Ultra takes the order late)
  p.was = JSON.stringify({ ...was, ms: Date.now() - t0 }); console.log('  killed', p.was);
  const n = await load(ctx); await p.close().catch(() => {}); return n;
}
// what the next boot says about it
async function bootNote(p, how) {
  const n = p.locator('[role=alertdialog]', { hasText: 'Started on Retro Low' });
  await n.waitFor({ timeout: 10000 }).catch(async () => { throw new Error(`${how}: no note (mark at boot ${await p.evaluate(() => window.__mark)}) ${JSON.stringify(await state(p))}`); });
  const t = await n.textContent(); must(/lighter version/.test(t), t); must(await p.evaluate(() => localStorage.getItem('tsu.ultraLean')), `${how}: Ultra is not lighter after it`);
  await n.getByRole('button').tap(); await isMenu(p);
}
const hooks = async (p) => {
  await p.waitForFunction(() => window.__game, null, { polling: 20 });
  await p.evaluate(() => {
    const g = window.__game, r = g.renderer, x = r.getContext().getExtension('WEBGL_lose_context'), l = g.ev.loading;
    window.__lose = () => x.loseContext(); window.__back = () => x.restoreContext(); window.__when = null;
    g.ev.loading = (on, t, k) => { l(on, t, k); const f = window.__when; if (f && on && f(t ?? '', k ?? 0)) { window.__when = null; window.__lose(); } };
    // lose the context while the warm-up's own shaders compile
    window.__loseInCompile = () => { const c = r.compile; r.compile = function (...a) { const out = c.apply(this, a); if (a[0] === g.scene && g.warming && g.composer) { r.compile = c; window.__lose(); } return out; }; };
  });
};
const menuUp = (p) => p.waitForFunction(() => document.querySelector('.overlay.menu') && !document.querySelector('.loadbar') && !window.__game.warming, null, LONG);
const settled = (p) => p.waitForFunction(() => !window.__game.warming && !document.querySelector('.loadbar'), null, LONG);
const state = (p) => p.evaluate(() => {
  const g = window.__game, q = (s) => !!document.querySelector(s);
  return { menu: q('.overlay.menu'), controls: q('.touch'), pause: q('.panel.paused'), result: q('.result'), loading: q('.loadbar'), card: [...document.querySelectorAll('.overlay')].some((o) => /Graphics reset/.test(o.textContent)),
    attract: g.attract, paused: g.paused, over: g.over, lost: g.ctxLost, warming: g.warming, steps: g.steps, mph: Math.round(g.phys.vx * 2.237), q: g.settings.quality + '/' + g.settings.style };
});
const lose = async (p) => { await p.evaluate(() => window.__lose()); await p.waitForFunction(() => window.__game.ctxLost, null, LONG); };
const back = async (p) => { await p.evaluate(() => window.__back()); await p.waitForFunction(() => !window.__game.ctxLost, null, LONG); await sleep(500); };
const card = (p) => p.locator('.overlay', { hasText: 'Graphics reset' });
const answer = async (p) => { const b = card(p).getByRole('button'); if (await b.count()) await b.first().tap(); await sleep(400); };
const tapStart = (p) => p.getByRole('button', { name: /^Start (run|pursuit)$/ }).tap();
const driving = async (p) => { await p.waitForFunction(() => !window.__game.attract, null, LONG); await settled(p); };
const ultra = async (p) => { await p.evaluate((u) => window.__updateSettings(u), ULTRA); await sleep(200); await p.evaluate(() => window.__game.warmIdle()); await settled(p); };
const frames = async (p, n) => { const f = await p.evaluate(() => window.__game.frames); await p.waitForFunction((t) => window.__game.frames >= t, f + n, LONG); };

// a picture is drawn (not one flat black), and onto the screen
async function lit(p) {
  await frames(p, 3);
  const r = await p.evaluate(() => {
    const g = window.__game, gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4);
    // (the menu has its own picture over the freeway, so the freeway isn't drawn under it, 2026-12-22: lift the cover for
    // this one frame, as Game.drawUnderCover does, and the scene itself must come out of the restored context)
    const cov = g.covered; g.covered = false;
    try { g.draw(performance.now(), 0); } finally { if (cov) { g.covered = true; g.coverClean = false; } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { const v = d[i] + d[i + 1] + d[i + 2]; s += v; s2 += v * v; n++; }
    return { mean: s / n / 3, dev: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)) / 3 };
  });
  must(r.dev > 2, `the picture is flat (mean ${r.mean.toFixed(1)}, spread ${r.dev.toFixed(2)})`);
}
async function isMenu(p) {
  const s = await state(p);
  must(s.menu && s.attract && !s.controls && !s.pause && !s.result && !s.card && !s.loading && !s.warming, `not the menu alone: ${JSON.stringify(s)}`);
  await lit(p);
  // what the player sees there: the menu's own street and car
  await p.waitForFunction(() => { const v = (q) => { const i = document.querySelector(q), r = i?.getBoundingClientRect(); return !!r && i.complete && i.naturalWidth > 0 && r.width > 50 && r.height > 20; }; return v('.nx-street .nx-plate') && v('.nx-street .nx-body img'); }, null, { timeout: 15000 }).catch(() => { throw new Error('the menu shows no street picture'); });
}
async function press(p, sel, dx, steps, read) {
  const r = await p.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y); return { x, y, hit: !!t?.closest(q) }; }, sel);
  must(r?.hit, `${sel} is ${r ? 'covered' : 'absent'}`);
  const T = (type, x) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: r.y }] });
  const s0 = await p.evaluate(() => window.__game.steps);
  await T('touchStart', r.x); for (let i = 1; dx && i <= 4; i++) await T('touchMove', r.x + dx * i / 4);
  await p.waitForFunction((n) => window.__game.steps >= n, s0 + steps, { timeout: 60000, polling: 50 }).catch(() => {});
  const out = await read(); await T('touchEnd', r.x); return out;
}
// the drive obeys: gas quickens, brake slows, the wheel turns, Pause pauses, Resume resumes
async function obeys(p) {
  const s = await state(p);
  must(s.controls && !s.attract && !s.menu && !s.paused && !s.over && !s.card && !s.loading, `not a live drive: ${JSON.stringify(s)}`);
  const v = () => p.evaluate(() => window.__game.phys.vx), st = () => p.evaluate(() => window.__game.input.c.steer);
  const v0 = await v(), v1 = await press(p, '.pedal.gas', 0, 240, v), v2 = await press(p, '.pedal.brake', 0, 240, v);
  must(v1 > v0 + 0.5, `GAS: ${v0.toFixed(1)} to ${v1.toFixed(1)} m/s`); must(v2 < v1 - 0.5, `BRAKE: ${v1.toFixed(1)} to ${v2.toFixed(1)} m/s`);
  const right = await press(p, '.touch-steer', 70, 60, st), left = await press(p, '.touch-steer', -70, 60, st);
  must(right * left < 0 && Math.abs(right) > 0.1, `STEER: right ${right}, left ${left}`);
  // (a draw cut short by a loss once left the car hidden for good, but for its wheels)
  const car = await p.evaluate(() => { let n = 0; window.__game.car.root.traverseVisible((o) => { if (o.isMesh) n++; }); return n; });
  must(car > 12, `the car is not there: ${car} parts showing`);
  await lit(p);
  await p.locator('.tbtn.menu').tap(); await sleep(600);
  const a = await state(p); must(a.pause && a.paused, `Pause did not pause: ${JSON.stringify(a)}`);
  await p.locator('.pause-resume').tap(); await sleep(600);
  const b = await state(p); must(!b.pause && !b.paused && b.controls, `Resume did not resume: ${JSON.stringify(b)}`);
}
// ---- a walk: its page has a 3D context of its own over the drive's
const inPhase = (p, phase) => p.waitForFunction((w) => window.__game.venueState?.phase === w, phase, { ...LONG, polling: 20 });
const walk = async (id, phase = 'foot') => { const p = await open({ ...ULTRA, owner: true }); p.evaluate((i) => window.__game.jumpToVenue(i), id).catch(() => {}); await inPhase(p, phase); if (phase === 'foot') await sleep(1500); return p; };
const loseWalk = async (p) => { const own = () => window.__gls.filter((g) => g.canvas.closest?.('#onfoot-host')); await p.waitForFunction(own.toString().replace(/^\(\) => /, '(') + ').length', null, LONG); must(await p.evaluate((f) => { const l = (0, eval)(f)(); for (const g of l) g.getExtension('WEBGL_lose_context').loseContext(); return l.length; }, own.toString()), 'the walk has no context'); };
const tapDrive = (p) => p.locator('#onfoot-host button:visible', { hasText: /^Drive$/ }).first().tap();
const atCar = (p) => p.waitForFunction(() => { const g = window.__game; return !g.onFoot && !g.venueState && !g.crossing && !document.getElementById('onfoot-host'); }, null, { timeout: 60000, polling: 100 }).catch(async () => { throw new Error(`never back at the car: ${JSON.stringify({ ...await state(p), buttons: await p.locator('button:visible').allTextContents() })}`); });
const reloads = async (p) => {
  await card(p).getByRole('button', { name: /reload/i }).waitFor({ timeout: 20000 }).catch(() => { throw new Error('no card with Reload'); });
  must(await card(p).getByRole('button').count() === 1, 'no single button');
  const nav = p.waitForEvent('framenavigated', { timeout: 15000 }); await card(p).getByRole('button').tap(); await nav.catch(() => { throw new Error('its button did nothing'); });
  await hooks(p); await menuUp(p); await isMenu(p); return p;
};
const SKIP = 'not in this build', hasAddon = async (p) => { if (!await p.evaluate(() => !!window.__ultra)) { kept = p; throw new Error(SKIP); } };
const newDrive = async (p) => { await tapStart(p); await driving(p); await sleep(300); await obeys(p); };
const toMenu = async (p) => { await p.evaluate(() => window.__game.endDrive()); await p.waitForSelector('.result'); await p.getByRole('button', { name: /^main menu$/i }).tap(); await menuUp(p); };
// a loss in the middle of a start: nothing runs under the card, and the same start carries on
const inStart = (when, late) => async () => {
  const p = await open(); await p.evaluate((f) => { window.__when = (0, eval)(f); }, when);
  await tapStart(p); await p.waitForFunction(() => window.__game.ctxLost, null, LONG); await sleep(late ? 9000 : 500);
  if (late) { const s = await state(p); must(s.card && !s.attract, `lost for 9 s in a start: ${JSON.stringify(s)}`); must(await card(p).getByRole('button', { name: /reload/i }).count(), 'no way out of a context that is not coming back'); }
  await back(p); await settled(p); await sleep(300);
  const a = await state(p); await sleep(1500); const b = await state(p);
  must(a.card && a.steps === b.steps, `the run was live under the card (${b.steps - a.steps} steps)`);
  must(b.q === 'low/retro' && !b.attract, `not the same start on Retro: ${JSON.stringify(b)}`);
  await answer(p); await obeys(p); return p;
};

const CASES = {
  // ---- on the menu (the owner's picture)
  'menu': async () => { const p = await open(); await lose(p); await sleep(300); await back(p); await answer(p); await isMenu(p); await newDrive(p); return p; },
  'menu, tapped before it is back': async () => { const p = await open(); await lose(p); await sleep(300); await answer(p); await sleep(300); await back(p); await answer(p); await isMenu(p); return p; },
  'menu, lost twice': async () => { const p = await open(); await lose(p); await back(p); await lose(p); await back(p); await answer(p); await isMenu(p); return p; },
  'menu, never back: the card reloads': async () => {
    const p = await open(); await lose(p); await sleep(7500); const b = card(p).getByRole('button'); must(await b.count() === 1, 'no single button');
    const nav = p.waitForEvent('framenavigated', { timeout: 15000 }); await b.tap(); await nav.catch(() => { throw new Error('its button did nothing'); });
    await hooks(p); await menuUp(p); await answer(p); await isMenu(p); return p;
  },
  'menu, a dead render target left behind': async () => { const p = await open(); await p.evaluate(() => { const g = window.__game; g.renderer.setRenderTarget(g.env.sun.shadow.map); window.__lose(); }); await p.waitForFunction(() => window.__game.ctxLost, null, LONG); await back(p); await answer(p); await isMenu(p); return p; },
  'boot': async () => { const p = await open(ULTRA, { wait: false }); await p.waitForFunction(() => window.__game.warming > 0, null, { ...LONG, polling: 20 }); await sleep(400); await lose(p); await sleep(300); await back(p); await answer(p); await menuUp(p); await answer(p); await isMenu(p); return p; },
  'menu, Ultra picked, lost in its warm-up': async () => { const p = await open(RETRO); await p.evaluate((u) => { window.__updateSettings(u); }, ULTRA); await p.waitForFunction(() => window.__game.warming > 0, null, { ...LONG, polling: 20 }).catch(() => {}); await sleep(300); await lose(p); await back(p); await settled(p); await answer(p); await isMenu(p); return p; },
  'menu, lost while shaders compile': async () => {
    const p = await open(RETRO); await p.evaluate((u) => { window.__loseInCompile(); window.__updateSettings(u); }, ULTRA); await p.waitForFunction(() => window.__game.ctxLost, null, LONG); await back(p); await sleep(5000);
    await answer(p); await isMenu(p); await newDrive(p); return p;
  },
  // ---- in a start
  'start, in the build': inStart('(t, k) => /Merging/.test(t)'),
  'start, in the textures': inStart('(t, k) => /Preparing/.test(t) && k > 0.52'),
  'start, in the hidden frames': inStart('(t, k) => /Preparing/.test(t) && k > 0.86'),
  'start, back after 9 s': inStart('(t, k) => /Preparing/.test(t) && k > 0.52', true),
  'start, lost while shaders compile': async () => {
    const p = await open(); await p.evaluate(() => window.__loseInCompile()); await tapStart(p); await p.waitForFunction(() => window.__game.ctxLost, null, LONG); await sleep(300); await back(p);
    await p.waitForFunction(() => !window.__game.warming && !document.querySelector('.loadbar'), null, { timeout: 60000 }).catch(() => { throw new Error('still loading after 60 s'); });
    await answer(p); await obeys(p); return p;
  },
  'start that throws': async () => { const p = await open(); await p.evaluate(() => { const g = window.__game; g.prebuild = async () => { delete g.prebuild; throw new Error('test'); }; }); await tapStart(p); await sleep(3000); await menuUp(p).catch(() => { throw new Error('not back on the menu'); }); await isMenu(p); await newDrive(p); return p; },
  // ---- in a drive
  'first seconds of a drive': async () => { const p = await open(); await tapStart(p); await driving(p); await p.waitForFunction(() => window.__game.steps > 5, null, LONG); await lose(p); await sleep(300); await back(p); must((await state(p)).paused, 'not paused'); await answer(p); await obeys(p); return p; },
  'Anaheim by day, 36 s at speed, then a new drive, then the menu (the owner)': async () => {
    const p = await open({ ...ULTRA, ...ANAHEIM }); await tapStart(p); await driving(p);
    for (let i = 0; i < 9; i++) { await p.evaluate(() => window.__game.fastForward(4, {}, 70)); await frames(p, 2); }
    await lose(p); await sleep(300); await back(p); await answer(p); await obeys(p); await p.screenshot({ path: path.join(OUT, 'anaheim-resumed.png') });
    await toMenu(p); await newDrive(p); await toMenu(p); await ultra(p); await lose(p); await sleep(300); await back(p); await answer(p); await isMenu(p); await p.screenshot({ path: path.join(OUT, 'menu-after-loss.png') });
    return p;
  },
  'drive, lost twice': async () => { const p = await open(); await tapStart(p); await driving(p); await lose(p); await back(p); await lose(p); await back(p); await answer(p); const s = await state(p); if (s.pause) await p.locator('.pause-resume').tap(); await sleep(400); await obeys(p); return p; },
  'drive, Ultra picked in Settings, lost in its warm-up': async () => { const p = await open(RETRO); await tapStart(p); await driving(p); await p.evaluate((u) => { const g = window.__game; g.fastForward(4, { throttle: 1 }); g.setPaused(true); window.__updateSettings(u); }, ULTRA); await sleep(400); await lose(p); await back(p); await settled(p); await answer(p); await obeys(p); return p; },
  'end card': async () => {
    const p = await open(); await tapStart(p); await driving(p); await p.evaluate(() => { const g = window.__game; g.fastForward(3, { throttle: 1 }); g.endDrive(); }); await p.waitForSelector('.result');
    await lose(p); await sleep(300); await back(p); await answer(p); const s = await state(p); must(s.result && s.over && !s.controls && !s.card, `the end card went: ${JSON.stringify(s)}`);
    await p.getByRole('button', { name: /^main menu$/i }).tap(); await menuUp(p); await isMenu(p); return p;
  },
  // ---- a page the phone killed (no event): the next boot
  'killed in the menu\'s warm-up': async () => { let p = await open(ULTRA, { wait: false }); await p.waitForFunction(() => /Building/.test(localStorage.getItem('tsu.gpuRisk')), null, { ...LONG, polling: 20 }); p = await killed(p); await bootNote(p, 'killed in the warm-up'); return p; },
  'killed in a start': async () => { let p = await open(); await tapStart(p); await p.waitForFunction(() => /Preparing/.test(localStorage.getItem('tsu.gpuRisk')) && !window.__game.attract, null, { ...LONG, polling: 20 }); p = await killed(p); await bootNote(p, 'killed in a start'); return p; },
  // ---- a page the player put away says nothing about memory: Ultra stays, at full strength
  'put away right after Ultra\'s warm-up': async () => {
    let p = await open(ULTRA, { fresh: true }); const full = async (how) => { const s = await p.evaluate(() => { const g = window.__game, v = g.govState; return { q: g.settings.quality, sh: v.shadows, ao: v.ao, lean: localStorage.getItem('tsu.ultraLean'), note: document.querySelector('[role=alertdialog]')?.textContent ?? '' }; }); must(s.q === 'ultra' && s.sh === 2048 && s.ao && !s.lean && !s.note, `${how}: ${JSON.stringify(s)}`); };
    const marked = async (how) => must(await p.evaluate(() => localStorage.getItem('tsu.gpuRisk')), `${how}: no mark, so nothing is tested`);
    await marked('reload'); await p.reload(); await hooks(p); await menuUp(p); await full('reloaded');
    // hidden (another app in front), then killed there: iOS says nothing more
    await marked('hidden'); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); p = await killed(p); await full('killed while hidden');
    // hidden, back in front, then killed: that one counts
    await marked('back'); await p.evaluate(() => { let h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); h = false; document.dispatchEvent(new Event('visibilitychange')); });
    p = await killed(p); await bootNote(p, 'killed in front of the player'); return p;
  },
  // ---- on foot at a venue: the drive's context goes, or the walk's, or both; Drive (the page's own button) always ends in the car
  'on foot at Lot 57, never back, Drive tapped': async () => { const p = await walk('lot57'); await lose(p); await sleep(500); await tapDrive(p); await atCar(p); await p.screenshot({ path: path.join(OUT, 'foot-never.png') }); return reloads(p); },
  'on foot at Vega & Vinnie\'s, never back, Drive tapped': async () => { const p = await walk('stoppage'); await lose(p); await sleep(7000); await tapDrive(p); await atCar(p); return reloads(p); },
  'on foot, back after Drive is tapped': async () => { const p = await walk('lot57'); await lose(p); await sleep(500); await tapDrive(p); await atCar(p); await back(p); await answer(p); await obeys(p); return p; },
  'getting out, never back': async () => { const p = await walk('lot57', 'leaving'); await lose(p); await inPhase(p, 'foot'); await sleep(1500); await tapDrive(p); await atCar(p); return reloads(p); },
  'on foot, both contexts gone, never back': async () => { const p = await walk('lot57'); await loseWalk(p); await lose(p); await sleep(500); await tapDrive(p); await atCar(p); return reloads(p); },
  'on foot, the walk\'s own context gone, never back': async () => { const p = await walk('lot57'); await loseWalk(p); await sleep(500); await tapDrive(p); await atCar(p); await obeys(p); return p; },
  'getting out, the walk\'s own context gone, never back': async () => { const p = await walk('lot57', 'leaving'); await loseWalk(p); await atCar(p); await obeys(p); return p; },
  // ---- (a build with the paid Ultra add-on, claude/ultra-addon-2026-12-21; skipped without it)
  'add-on: a preset change under its held picture': async () => {
    const p = await open(RETRO); await hasAddon(p); await tapStart(p); await driving(p); await p.evaluate(() => window.__game.fastForward(4, { throttle: 1 }));
    await p.evaluate((u) => window.__updateSettings(u), ULTRA); await p.waitForSelector('.game-still', { state: 'attached' });
    const s = await state(p); must(s.controls && !s.pause && !s.paused, `the held picture changed the screen: ${JSON.stringify(s)}`);
    await lose(p); must(!await p.locator('.game-still').count(), 'the held picture stayed over the lost one'); await back(p); await settled(p); must((await state(p)).q === 'low/retro', 'not on Retro'); await answer(p); await obeys(p); must(!await p.locator('.game-still').count(), 'a held picture is over the drive'); return p;
  },
  'add-on: in the free try': async () => {
    const p = await open(ULTRA, { fresh: true }); await hasAddon(p); await p.evaluate(() => window.__ultra.lock(true)); await settled(p); await p.waitForFunction(() => !window.__game.switching, null, LONG);
    await p.locator('button[aria-label="Settings"]:visible, .ptile:has-text("Settings"):visible').first().click(); const tab = p.locator('.s-tab:has-text("Graphics"):visible'); if (await tab.count()) await tab.click(); else await p.locator('.s-pick select').selectOption('graphics');
    await p.locator('.seg[data-ultra="locked"] button').nth(1).click(); await p.getByRole('button', { name: /Try it free/ }).click(); await driving(p); await p.waitForFunction(() => !window.__game.switching, null, LONG); await frames(p, 3);
    const u = () => p.evaluate(() => window.__ultra.state()); must((await u()).trying && (await state(p)).q === 'ultra/standard', `no try: ${JSON.stringify(await u())}`);
    await lose(p); await sleep(300); await back(p); const text = await card(p).textContent(), a = await u(); must(/free Ultra try ends here/.test(text) && /Nothing was charged/.test(text), text); must(!a.trying && a.result === 'crashed' && a.fit === 'crashed', JSON.stringify(a));
    await answer(p); await obeys(p); const q = (await state(p)).q; await p.evaluate(() => window.__ultra.lock(false)); must(q === 'low/retro', q); return p;
  },
  // ---- a second Ultra on a phone that ran out is lighter; a short phone says so before it loses anything; the ladder
  'Ultra again is lighter; the driver short of memory; the phone\'s ladder': async () => {
    const p = await open({ ...ULTRA, ...ANAHEIM }, { fresh: true }); const at = () => p.evaluate(() => { const g = window.__game, s = g.govState; return { pr: g.scenePixelRatio, sh: s.shadows, ao: s.ao, msaa: s.msaa, temporal: !!g.temporal, rungs: s.rungs, gentle: g.gov.gentle, stage: g.stage, q: g.settings.quality }; });
    const a = await at(); must(a.ao && a.sh === 2048 && a.msaa === 0 && a.temporal && !a.rungs.some((r) => /MSAA/.test(r)) && a.gentle && /^Resolution 75%/.test(a.rungs[0]) && a.rungs.filter((r) => /^Resolution/.test(r)).length === 1, `Ultra on a phone: ${JSON.stringify(a)}`);
    // a suspected cap: one step down, never all
    const lv = await p.evaluate(() => { const g = window.__game; g.govFeed = false; g.gov.forgetDisplay(); let max = 0; for (let i = 0; i < 400; i++) { g.gov.tick(1000 / 30, 3); max = Math.max(max, g.gov.level); } g.govFeed = true; return max; }); must(lv === 1, `the cap probe took ${lv} steps`);
    await p.evaluate(() => { const gl = window.__game.renderer.getContext(), o = gl.getError.bind(gl); let n = 1; gl.getError = () => (n-- > 0 ? gl.OUT_OF_MEMORY : o()); });
    await tapStart(p); await driving(p); const b = await at(); must(b.q === 'ultra' && !b.ao && b.sh === 1024, `short of memory: ${JSON.stringify(b)}`); await obeys(p); return p;
  },
};

const names = Object.keys(CASES).filter((n) => !only.length || only.some((o) => n.includes(o)));
let bad = 0, skipped = 0; const t0 = Date.now();
for (const n of names) {
  let p, why = '';
  try { p = await CASES[n](); if (p.errs.some((e) => /corrected/.test(e))) why = `the second line had to step in: ${p.errs.find((e) => /corrected/.test(e))}`; } catch (e) { why = String(e.message ?? e).split('\n')[0].slice(0, 420); }
  if (why === SKIP) { skipped++; console.log(`skip ${n}: ${why}`); continue; }
  if (why) bad++;
  console.log(`${why ? 'FAIL' : 'ok  '} ${n}${why ? `: ${why}` : ''}${p?.errs?.length ? `   [${p.errs.slice(0, 2).join(' | ')}]` : ''}   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  kept = why ? null : p;
  if (why) for (const c of browser.contexts()) await c.close();
}
await browser.close();
console.log(`${names.length - bad - skipped} of ${names.length - skipped} passed${skipped ? `, ${skipped} skipped` : ''}`);
process.exit(bad ? 1 : 0);
