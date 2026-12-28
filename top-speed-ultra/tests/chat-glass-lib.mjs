// What tests/chat-glass.mjs (the checks) and tests/chat-glass-shoot.mjs (the pictures) share: a phone-sized page at a true 2x,
// the two walking pages with someone waiting on your answer, the drive with its chat open, and the measuring of words over
// real frames.
//
// A TRUE 2x SCREEN. Playwright's own deviceScaleFactor emulates one, and that emulated 2x fades every blur out along the
// glass's right and bottom edges, which no phone does (found by the study, control/ui/chat-glass-2026-12-21/shoot.cjs). So the
// scale is Chromium's own switch, the window is the phone's size, and the size is checked. One browser per shape.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SHAPES = { p: { width: 390, height: 844 }, l: { width: 844, height: 390 } };
/** the stand-in for the phone's keyboard, CSS px (the study's own heights) */
export const KEYBOARD = { p: 291, l: 200 };

export async function phone(shape, { scale = 2, size = SHAPES[shape], args = [], context = {} } = {}) {
  const opts = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars',
    // (a finger, not a mouse: the labels, the 44 px buttons and the folded chat are a phone's)
    '--touch-events=enabled', '--blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1',
    `--force-device-scale-factor=${scale}`, `--window-size=${size.width},${size.height}`, ...args] };
  // (the headless shell: its window is the page. The full browser's has a title bar and is never under 500 px wide)
  const browser = await chromium.launch(opts).catch(() => chromium.launch({ ...opts, executablePath: '/opt/pw-browsers/chromium_headless_shell' }));
  const errors = [];
  return {
    browser, errors, size, scale,
    async page(init) {
      const ctx = await browser.newContext({ viewport: null, ...context });
      if (init) await ctx.addInitScript(init.fn, init.arg);
      const page = await ctx.newPage();
      page.setDefaultTimeout(900000);
      page.on('pageerror', (e) => errors.push(e.message));
      return page;
    },
    async sized(page) { const v = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio].join(' x ')); if (v !== `${size.width} x ${size.height} x ${scale}`) throw new Error(`the screen is ${v}, not ${size.width} x ${size.height} x ${scale}`); },
    close: () => browser.close(),
  };
}

// before the page's own scripts: the same dice every run; what the device had saved (`store`: key -> text, only where nothing
// is saved yet); a notched phone's safe areas (`insets`: t, r, b, l in px), written over the page's own --safe-* variables
const seeded = (o) => {
  let seed = 99173; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  try { for (const [k, v] of Object.entries(o?.store ?? {})) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch { /* a blank page has no storage */ }
  if (o?.insets) {
    const put = () => { const d = document.documentElement; if (!d) return false; for (const [k, v] of Object.entries(o.insets)) d.style.setProperty('--safe-' + k, v + 'px'); return true; };
    if (!put()) new MutationObserver((_, ob) => { if (put()) ob.disconnect(); }).observe(document, { childList: true });
  }
};
/** the safe areas of an iPhone 14, upright and sideways (CSS px) */
export const NOTCH = { p: { t: 47, r: 0, b: 34, l: 0 }, l: { t: 0, r: 47, b: 21, l: 47 } };

/** a walking page, ready, its clock set, the frame loop held (stepFrames draws). `params`: more of its address; `store` and
 *  `insets`: see above */
export async function openVenue(ph, dist, venue, { hour = 21, quality = 'low', params = '', store = null, insets = null } = {}) {
  const page = await ph.page({ fn: seeded, arg: { store, insets } });
  await page.goto(pathToFileURL(resolve(dist, venue === 'vv' ? 'sportsbar/sportsbar.html' : 'onfoot/index.html')).href + `?quality=${quality}&day=Sat&hour=${hour}&hint=0${params}`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
  const err = await page.evaluate(() => window.__onfootError || null);
  if (err) throw new Error(err);
  await ph.sized(page);
  if (insets) { const got = await page.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['t', 'r', 'b', 'l'].map((k) => parseFloat(c.getPropertyValue('--safe-' + k)) || 0).join(' '); }); if (got !== [insets.t, insets.r, insets.b, insets.l].join(' ')) throw new Error(`the notch is ${got}, not ${JSON.stringify(insets)}`); }
  await page.evaluate(async (h) => { const o = window.__onfoot; o.freeze(true); o.hint(false); await document.fonts.ready; o.setClock('Sat', h); o.stepFrames(3, 1 / 30); }, hour);
  return page;
}
/** Diamond Boulevard: join the first group and let the opener wait on your answer, in first person (the study's frames) */
export const promptLot = (page) => page.evaluate(() => {
  const o = window.__onfoot, g = o.groups()[0];
  o.view('first'); o.go(g.x, g.z + 2.4); o.look(180, -4);
  const a = o.press('Join'); o.sim(10, true, true); o.sim(2.4, false, true); o.stepFrames(3, 1 / 30);
  const cap = document.getElementById('caption'), who = cap.querySelector('b')?.textContent ?? '', n = o.npcs().find((m) => m.name === who);
  return { did: a.did, up: document.getElementById('talkPanel').classList.contains('on'), who, id: n?.id, line: cap.textContent.slice(who.length), eyes: n ? o.project(n.x, (n.y ?? 0) + 1.62, n.z) : null };
});
/** Vega & Vinnie's: talk to the guest with the fewest neighbours (outdoors: on the patio), then step back 1.5 m in first person to
 *  a spot with nobody on the line between you, and turn until they are in the middle (the study's capture-vv.cjs) */
export const promptBar = (page, { outdoor = false, view = 'first' } = {}) => page.evaluate(({ outdoor, view }) => {
  const o = window.__onfoot, clock = o.clock();
  o.pose('door'); const a = o.pos(); o.pose('patio'); const b = o.pos();
  if (clock.hour !== 21) o.setClock('Sat', clock.hour);
  o.stepFrames(4, 1 / 30);
  const du = b.u - a.u, dv = b.v - a.v, th = Math.atan2(b.z - a.z, b.x - a.x) - Math.atan2(dv, du);
  const toG = (u, v) => { const ru = u - a.u, rv = v - a.v; return [a.x + ru * Math.cos(th) - rv * Math.sin(th), a.z + ru * Math.sin(th) + rv * Math.cos(th)]; };
  const all = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden);
  const nb = (n) => all.filter((m) => m !== n && Math.hypot(m.u - n.u, m.v - n.v) < 1.6).length, sits = (n) => (/sit/.test(String(n.action)) ? 1 : 0);
  const cands = all.filter((n) => !outdoor || !n.indoor).sort((p, q) => sits(p) - sits(q) || nb(p) - nb(q) || p.dist - q.dist), tried = [];
  const up = () => document.getElementById('chips').classList.contains('on');
  o.speechHold(true);      // (a slow machine's frames outlast a line's few seconds)
  for (const n of cands.slice(0, 14)) {
    document.getElementById('talkClose')?.click(); o.stepFrames(2, 1 / 30);
    const r = o.interact(n.id, 'talk', { place: true, outcome: 'accept', force: true });
    if (!(r?.accepted && up())) { tried.push([n.name, 'no talk']); continue; }
    if (view === 'third') { o.view('third'); o.stepFrames(40, 1 / 30); return { id: n.id, up: up(), who: document.querySelector('#caption b')?.textContent, tried, speech: o.speech().shown }; }
    const me = o.pos(), sp = o.npcs().find((m) => m.id === n.id), sg = toG(sp.u, sp.v);
    const others = o.npcs().filter((m) => m.id !== n.id && m.mode === 'live' && !m.hidden), base = Math.atan2(me.z - sg[1], me.x - sg[0]);
    o.view('first');
    let spot = null;
    for (const d of [0, 25, -25, 50, -50, 75, -75]) {
      const ang = base + d * Math.PI / 180, tx = sg[0] + Math.cos(ang) * 1.5, tz = sg[1] + Math.sin(ang) * 1.5, w = o.go(tx, tz);
      if (!w || Math.hypot(w.x - tx, w.z - tz) > 0.25) continue;
      const p = o.pos();
      if (others.every((m) => { const t = Math.max(0, Math.min(1, ((m.u - p.u) * (sp.u - p.u) + (m.v - p.v) * (sp.v - p.v)) / ((sp.u - p.u) ** 2 + (sp.v - p.v) ** 2))); return Math.hypot(m.u - (p.u + t * (sp.u - p.u)), m.v - (p.v + t * (sp.v - p.v))) > 0.55; })) { spot = d; break; }
    }
    if (spot === null || !up()) { tried.push([n.name, 'no clear spot']); continue; }
    let best = null;
    const err = (y) => { o.look(y, -5); o.stepFrames(1, 1 / 30); const p = o.project(sp.u, sp.v, 1.5); return p.front ? Math.abs(p.x - innerWidth / 2) : 1e9; };
    for (let y = 0; y < 360; y += 10) { const e = err(y); if (!best || e < best.e) best = { y, e }; }
    for (let y = best.y - 9; y <= best.y + 9; y++) { const e = err(y); if (e < best.e) best = { y, e }; }
    o.look(best.y, -5); o.stepFrames(12, 1 / 30);      // (the crowd draws them in full again after the sweep)
    if (!up()) { tried.push([n.name, 'talk ended']); continue; }
    const cap = document.getElementById('caption'), who = cap.querySelector('b')?.textContent ?? '', e = o.project(sp.u, sp.v, 1.6);
    const seen = others.map((m) => ({ id: m.id, name: m.name, kind: m.kind, p: o.project(m.u, m.v, 1.6), d: +Math.hypot(m.u - o.pos().u, m.v - o.pos().v).toFixed(1) })).filter((m) => m.kind === 'guest' && m.p.front && m.p.x > 20 && m.p.x < innerWidth - 20);
    return { id: n.id, up: true, who, line: cap.textContent.slice(who.length), eyes: e, spot, yaw: best.y, seen, tried, indoor: sp.indoor, speech: o.speech().shown };
  }
  return { up: false, tried };
}, { outdoor, view });
/** "Type your own", with the phone's keyboard up: the page is told what an iPhone tells it (its visual viewport shrinks), a grey
 *  block stands in for the keys */
export async function type(page, shape, words) {
  await page.evaluate(({ kb }) => {
    const real = window.visualViewport;
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { get height() { return innerHeight - kb; }, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    window.__viewport = real;
    let k = document.getElementById('test-kb');
    if (!k) { k = document.createElement('div'); k.id = 'test-kb'; Object.assign(k.style, { position: 'fixed', left: 0, right: 0, bottom: 0, height: `${kb}px`, background: '#8a8d93', zIndex: 9, opacity: 0.999 }); document.body.append(k); }      // (not quite opaque: the software compositor cuts what lies under an opaque block out of the wrong end of a WebGL picture)
    document.getElementById('replyType').click();
  }, { kb: KEYBOARD[shape] });
  await page.waitForSelector('#chatBox.on');
  if (words) await page.locator('#chatInput').fill(words);
  await page.evaluate(() => window.__onfoot.stepFrames(2, 1 / 30));
}
export const untype = (page) => page.evaluate(() => { document.getElementById('test-kb')?.remove(); if (window.__viewport) Object.defineProperty(window, 'visualViewport', { configurable: true, value: window.__viewport }); document.querySelector('#chatBox [data-close]').click(); window.__onfoot.stepFrames(1, 1 / 30); });

/** the drive in Free Drive with its chat on (owner mode, a test feature), its frames held once the dock is open and typed in */
export async function openDrive(ph, dist, { settings = {}, say = ['Night drive on the 405, anyone near?'], typed = 'on my way', store = {} } = {}) {
  const page = await ph.page({ fn: ({ s, store }) => { try { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify(s)); for (const [k, v] of Object.entries(store)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch { /* a blank page has no storage */ } }, arg: { s: { quality: 'low', style: 'retro', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: 0.35, hudStyle: 'modern', owner: true, chat: true, ...settings }, store } });
  await page.goto(pathToFileURL(resolve(dist, 'top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game && document.querySelector('.overlay.menu'), null, { timeout: 900000, polling: 1000 });
  await ph.sized(page);
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__game.skipIntro?.());
  await page.waitForFunction(() => !!window.__tsuChat?.state && !!document.querySelector('.pc-dock'), null, { timeout: 300000, polling: 500 });
  await page.evaluate(async (say) => { const c = window.__tsuChat; for (const t of say) { c.send(t); await new Promise((r) => setTimeout(r, 2300)); } }, say);
  if (typed !== null) {
    await page.evaluate(() => document.querySelector('.pc-dock.pc-folded .pc-btn.chat')?.click());
    await page.waitForSelector('.pc-dock:not(.pc-folded) .pc-bar');
    if (!(await page.locator('.pc-box').count())) await page.evaluate(() => document.querySelector('.pc-dock .pc-btn.chat').click());
    await page.locator('.pc-box input').fill(typed);
    await page.waitForTimeout(1200);      // (the dock's place is measured twice a second)
  }
  return page;
}

/** the glass has arrived: its 220 ms rise and its 900 ms sheen have played to the end (a slow machine's frames can take seconds,
 *  so it waits for the animations themselves, not for a time) */
export async function settle(page) {
  // (first the frames already asked for: software drawing can be minutes behind, and the page's own frames wait behind them)
  await page.evaluate(() => { const c = document.querySelector('canvas'), g = c?.getContext('webgl2') ?? null; if (g) g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); });
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !document.getAnimations().some((a) => (a.playState === 'running' || a.pending) && a.effect?.target?.closest?.('.cg-glass, .cg-key') && a.effect.getTiming().iterations !== Infinity), null, { polling: 200, timeout: 900000 });
  await page.waitForTimeout(200);
}

// ------------------------------------------------------------------------------------------------ measuring
/** every chat box on the page that blurs the picture behind it, and is shown */
export const blurs = (page) => page.evaluate(() => {
  const out = [];
  for (const e of document.querySelectorAll('.cg-glass, .cg-glass *, .cg-key, .cg-key *')) for (const pseudo of [null, '::before', '::after']) {
    const cs = getComputedStyle(e, pseudo), f = cs.backdropFilter || cs.webkitBackdropFilter;
    if (!f || f === 'none' || (pseudo && cs.content === 'none')) continue;
    const r = e.getBoundingClientRect(); let shown = r.width > 0 && r.height > 0;
    for (let a = e; a && shown; a = a.parentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.02) shown = false; }
    if (shown) out.push({ what: (e.id || e.className) + (pseudo ?? ''), f });
  }
  return out;
});

/**
 * The words of the chat boxes against the real picture behind them, the study's strict way (review.md, "Contrast, measured
 * again"): the frame is held and shot twice, once as it is and once with the words hidden, so the letters are found exactly.
 * Then in the first picture: the letters' own colour (the ones the word's ink covers whole) against the pixels 2 to 3 px
 * outside them, taking the brightest tenth of those (the darkest, for dark words). Returns the lowest ratio of each piece.
 * `pieces`: name -> selector, every match on screen is measured.
 */
export async function contrast(page, pieces) {
  const boxes = await page.evaluate((pieces) => {
    const out = [];
    for (const [name, sel] of Object.entries(pieces)) for (const e of document.querySelectorAll(sel)) {
      const range = document.createRange(), rects = [];
      const walk = (n) => { if (n.nodeType === 3 && n.textContent.trim()) { range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.width > 1) rects.push([r.x, r.y, r.width, r.height]); } else if (n.nodeType === 1 && (n === e || !n.matches('small, .cg-name, kbd, i'))) n.childNodes.forEach(walk); };
      if (e instanceof SVGElement) { const r = e.getBoundingClientRect(); rects.push([r.x, r.y, r.width, r.height]); }      // (an icon: its own strokes)
      else if (e.tagName === 'INPUT') { const r = e.getBoundingClientRect(); rects.push([r.x + 10, r.y + 6, r.width - 20, r.height - 12]); } else walk(e);
      // (clipped to what its box shows: a third line cut by the two-line limit is not read)
      const c = e.getBoundingClientRect(); let shown = c.width > 0;
      for (let a = e; a && shown; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.5) shown = false; }
      if (!shown || !rects.length) continue;
      const x0 = Math.min(...rects.map((r) => r[0])), y0 = Math.min(...rects.map((r) => r[1])), x1 = Math.max(...rects.map((r) => r[0] + r[2])), y1 = Math.max(...rects.map((r) => r[1] + r[3]));
      out.push({ name, text: (e.value || e.placeholder || e.textContent || '').trim().slice(0, 40), rects: rects.filter((r) => r[1] < c.bottom + 1), box: [x0, y0, x1 - x0, y1 - y0], dark: !!e.closest('.primary, .cg-send') });
    }
    return out;
  }, pieces);
  const still = await page.addStyleTag({ content: '.cg-glass, .cg-glass *, .cg-glass::before, .cg-glass::after, .cg-key, .cg-key * { animation: none !important; transition: none !important; } .cg-field { caret-color: transparent !important; }' });
  const a = (await page.screenshot({ type: 'png' })).toString('base64');
  const hide = await page.addStyleTag({ content: '.cg-glass, .cg-glass *, .cg-key, .cg-key * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; } .cg-field::placeholder { color: transparent !important; } .cg-glass svg, .cg-key svg { visibility: hidden !important; }' });
  const b = (await page.screenshot({ type: 'png' })).toString('base64');
  await hide.evaluate((e) => e.remove()); await still.evaluate((e) => e.remove());
  const lab = await page.context().newPage();
  try {
    await lab.goto('about:blank');
    return await lab.evaluate(async ({ a, b, boxes }) => {
      const load = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
      const A = await load(a), B = await load(b), S = devicePixelRatio, W = A.width;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const L = (D, i) => 0.2126 * lin(D.data[i]) + 0.7152 * lin(D.data[i + 1]) + 0.0722 * lin(D.data[i + 2]);
      const ratio = (p, q) => (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
      const out = [];
      for (const w of boxes) {
        // the letters: where the two pictures differ. `ink`: how much of the word's colour is there, 0 to 1 of the strongest
        const x0 = Math.max(0, Math.floor(w.box[0] * S) - 8), y0 = Math.max(0, Math.floor(w.box[1] * S) - 8), x1 = Math.min(W, Math.ceil((w.box[0] + w.box[2]) * S) + 8), y1 = Math.min(A.height, Math.ceil((w.box[1] + w.box[3]) * S) + 8);
        const cw = x1 - x0, ch = y1 - y0, d = new Float32Array(cw * ch); let top = 0;
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
          const i = ((y + y0) * W + x + x0) * 4, px = (x + x0) / S, py = (y + y0) / S;
          if (!w.rects.some((r) => px >= r[0] - 1 && px <= r[0] + r[2] + 1 && py >= r[1] - 1 && py <= r[1] + r[3] + 1)) continue;
          const v = w.dark ? L(B, i) - L(A, i) : L(A, i) - L(B, i); d[y * cw + x] = v; if (v > top) top = v;
        }
        if (top < 0.02) { out.push({ ...w, ratio: 1, why: 'no letters found' }); continue; }
        const inkL = [], ring = [], far = new Uint8Array(cw * ch);
        for (let i = 0; i < d.length; i++) if (d[i] > top * 0.92) far[i] = 3;
        // (the letters proper, and their anti-aliased edges: the ring starts 2 px outside both)
        const near = new Uint8Array(cw * ch); for (let i = 0; i < d.length; i++) if (d[i] > top * 0.12) near[i] = 1;
        const r2 = Math.round(1 * S), r3 = Math.round(1.5 * S);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
          const k = y * cw + x, i = ((y + y0) * W + x + x0) * 4;
          if (far[k] === 3) { inkL.push(L(A, i)); continue; }
          let m = 99; for (let v = -r3; v <= r3 && m > r2 - 1; v++) for (let u = -r3; u <= r3; u++) { const xx = x + u, yy = y + v; if (xx < 0 || yy < 0 || xx >= cw || yy >= ch || !near[yy * cw + xx]) continue; const q = Math.max(Math.abs(u), Math.abs(v)); if (q < m) m = q; }
          if (m >= r2 && m <= r3) ring.push(L(A, i));
        }
        if (!inkL.length || ring.length < 20) { out.push({ ...w, ratio: 1, why: 'nothing to compare' }); continue; }
        inkL.sort((p, q) => p - q); ring.sort((p, q) => (w.dark ? p - q : q - p));
        const ink = inkL[inkL.length >> 1], tenth = ring.slice(0, Math.max(1, Math.round(ring.length / 10))), g = tenth[tenth.length >> 1];
        out.push({ name: w.name, text: w.text, ratio: +ratio(ink, g).toFixed(2) });
      }
      return out;
    }, { a, b, boxes });
  } finally { await lab.close(); }
}
/** the lowest ratio of each piece: { name: ratio } */
export const lowest = (rows) => rows.reduce((m, r) => ({ ...m, [r.name]: Math.min(m[r.name] ?? Infinity, r.ratio) }), {});
