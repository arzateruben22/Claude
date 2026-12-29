// The top of Home plays (owner, 2026-12-23; a film since 2026-12-28): the player's car drives down the neon street while the words
// and buttons hold still. THE FILM (src/ui/menu/Film.tsx): five shots, each a camera on a move of its own, one cut to the next, in
// the car's own colour; none of it is asked for before the menu is up, the still stands in until its first shot is there, and only
// the shot on screen is ever in the page. In every shot, of every car, at five sizes, the car is clear of the logo, the route,
// the buttons and the words. With reduced motion it is the still; it stops, with nothing kept, when Home is left, covered (Rewards,
// Homes, Map), scrolled away or the page is hidden, and starts again at its first shot; it comes in with no layout shift. Without
// its pictures (a page published without the film folder) today's street drives by, as before.
// On a slow line (the page from a server, the film's files at 120 KB a second) its shots are asked for one after another in the order
// they play, it begins only when the rest will be there before their cuts (the street drives by meanwhile), every cut is then on time,
// and a car left behind is not fetched further. Another car: the film of the one before is gone at once, its own still stands, its film cuts in.
//   node tests/home-street.mjs [game.html] [out dir] [--only=film,slow,sizes,none]        (about eleven minutes; the film folder beside the page)
import { chromium } from 'playwright';
import { copyFileSync, existsSync, mkdirSync, readFile, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2).filter((a) => !a.startsWith('--')), only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean), run = (k) => !only.length || only.includes(k);
const game = path.resolve(argv[0] ?? 'dist/top-speed-ultra.html'), out = path.resolve(argv[1] ?? 'tests/out/home-street');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0; const say = (ok, n, t = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, t); };
const wait = (p, ms) => p.waitForTimeout(ms);
async function home(w, h, reducedMotion = 'no-preference', page = game, body = null) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion });
  // (a fitted body, worn the way a player wears it: owned and equipped, on the car it is made for)
  if (body) await ctx.addInitScript(([body, car]) => {
    localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car }));
    localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: [body], equipped: { body } }));
  }, body);
  await ctx.addInitScript(() => {
    // every picture of the film the page asks for, and when (a page opened from a disk shows none of it in its resource list)
    window.__asked = []; const note = (v) => { if (/film\/[\w-]+\.webp/.test(String(v))) window.__asked.push([Math.round(performance.now()), String(v).split('/').pop().split('?')[0]]); };
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) { note(v); d.set.call(this, v); } });
    const f = window.fetch; window.fetch = function (u, ...a) { note(u?.url ?? u); return f.call(this, u, ...a); };
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', look: 'ultra', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
    window.__shift = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shift.push([Math.round(e.startTime), +e.value.toFixed(4), ...e.sources.map((s) => s.node?.className ?? '')]); }).observe({ type: 'layout-shift', buffered: true });
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => say(false, 'page error', String(e)));
  await p.goto((/^http/.test(page) ? page : pathToFileURL(page).href) + '#owner');
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-street') && !document.querySelector('.loading-screen') && ((window.__up = { film: window.__asked.length, on: !!document.querySelector('.nx-film[data-on]'), at: Math.round(performance.now()) }), true), null, { timeout: 300000, polling: 'raf' });
  return { ctx, p };
}
// how much of a box differs between two pictures: the share of its pixels that moved by more than 12 of 255
const differ = (p, a, b, box) => p.evaluate(async ([a, b, r]) => {
  const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = r.width; c.height = r.height; const x = c.getContext('2d'); x.drawImage(i, -r.x, -r.y); return x.getImageData(0, 0, c.width, c.height).data; };
  const A = await px(a), B = await px(b); let n = 0; for (let k = 0; k < A.length; k += 4) if (Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2])) > 12) n++; return n / (A.length / 4);
}, [a.toString('base64'), b.toString('base64'), box]);
// (`words`: the box of the words themselves, not of the whole line they stand on)
const box = (p, q, words = false) => p.evaluate(([q, words]) => { const e = document.querySelector(q), w = document.createRange(); w.selectNodeContents(e); const r = (words ? w : e).getBoundingClientRect(), x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top)); return { x, y, width: Math.round(Math.min(innerWidth, r.right) - x), height: Math.round(Math.min(innerHeight, r.bottom) - y) }; }, [q, words]);
const STILL = ['.mp-carline b', '.nx-figs', '.mp-loc', '.mp-go .btn.go', '.mode-cell', '.mp-carpick', '.nx-t'];
const places = (p) => p.evaluate((qs) => JSON.stringify(qs.map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, r.x, r.y, r.width, r.height]; })), STILL);
// the words over the street, against the lightest place behind each through a whole loop (the words themselves made clear)
const WORDS = [['.mp-bar .word', [255, 255, 255], 3], ['.nx-eyebrow', null, 4.5], ['.mp-carline b', null, 3], ['.nx-figs', null, 4.5]];   // (the wordmark and the car's name are large or a logo: 3:1)
const contrast = async (p, shots = 9) => {
  const at = []; for (const [q, c, need] of WORDS) { const r = await box(p, q, !c); if (r.width > 2 && r.height > 2) at.push({ q, need, r, c: c ?? await p.evaluate((q) => getComputedStyle(document.querySelector(q)).color.match(/[\d.]+/g).map(Number), q) }); }
  const off = await p.addStyleTag({ content: '#nx :is(.mp-bar .word, .nx-eyebrow, .mp-carline b, .nx-figs, .nx-figs b){color:transparent!important;text-shadow:none!important} #nx .nx-rain{display:none!important}' });
  const worst = {};
  for (let i = 0; i < shots; i++) { const s = (await p.screenshot()).toString('base64'); for (const [q, v] of await p.evaluate(async ([s, at]) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, lum = (a, b, c) => 0.2126 * f(a) + 0.7152 * f(b) + 0.0722 * f(c);
      return at.map(({ q, r, c }) => { const v = document.createElement('canvas'); v.width = r.width; v.height = r.height; const x = v.getContext('2d'); x.drawImage(im, -r.x, -r.y); const d = x.getImageData(0, 0, v.width, v.height).data, L = []; for (let k = 0; k < d.length; k += 4) L.push(lum(d[k], d[k + 1], d[k + 2])); L.sort((a, b) => a - b); const b = L[Math.floor(L.length * 0.99)], a = c[3] ?? 1; return [q, (lum(...c) * a + b * (1 - a) + 0.05) / (b + 0.05)]; }); }, [s, at])) worst[q] = Math.min(worst[q] ?? 99, +v.toFixed(1)); await wait(p, 380); }
  await off.evaluate((e) => e.remove()); return { ok: at.every((a) => worst[a.q] >= a.need), worst };
};
const playing = (p) => p.evaluate(() => ({ loop: document.querySelectorAll('.nx-loop').length, clip: document.querySelectorAll('.nx-clip').length, on: !!document.querySelector('.nx-film[data-on]'), run: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest('.nx-street')).length }));
const stopped = (q) => !q.loop && !q.clip && !q.on && !q.run;
const ready = (p) => p.waitForFunction(() => { const f = document.querySelector('.nx-film[data-on]'); return f?.querySelector(`.nx-clip[data-car="${f.dataset.filmCar}"]`); }, null, { timeout: 30000 });   // (a shot of the chosen car is up: not another car's, kept on until the cut to this one)
const two = async (p, ms = 900) => { const a = await p.screenshot(), at = await places(p); await wait(p, ms); const b = await p.screenshot(); return [a, b, at, await places(p)]; };
// what the menu knows of the film (made by tools/menu-film.py), read here as the menu reads it
const LIST = readFileSync(new URL('../src/ui/menu/art/film.ts', import.meta.url), 'utf8'), FPS = +LIST.match(/FILM_FPS = (\d+)/)[1], SHOTS = LIST.match(/FILM_SHOTS = \[(.*?)\]/)[1].split(',').map((x) => x.trim().slice(1, -1));
const MASKS = JSON.parse(readFileSync(new URL('./film-masks.json', import.meta.url), 'utf8'));   // (where the car ever is in each shot: rows of cells, a bit a cell)
const FILM = {}; for (const m of LIST.matchAll(/^  '([\w-]+)': \{ (.*) \},$/gm)) FILM[m[1]] = Object.fromEntries([...m[2].matchAll(/(\w+): \{ n: (\d+), kb: (\d+) \}/g)].map((x) => [x[1], { n: +x[2], kb: +x[3], mask: MASKS.cars[m[1]]?.[x[1]] ?? [] }]));
const haveFilm = existsSync(path.join(path.dirname(game), 'film'));
// every card of the strip in turn, by its name (the chosen car stands first, so a card is not found by its place)
const cars = async (p) => { const names = await p.evaluate(() => [...document.querySelectorAll('.mp-car')].map((e) => e.textContent.trim())); return [...new Set(names)]; };
const pick = async (p, name) => { await p.evaluate((t) => [...document.querySelectorAll('.mp-car')].find((e) => e.textContent.trim() === t).click(), name); await p.waitForFunction((t) => document.querySelector('.mp-car.on')?.textContent.trim() === t, name); await wait(p, 120); return p.evaluate(() => ({ car: document.querySelector('.nx-street').dataset.car, shape: document.querySelector('.nx-film')?.dataset.filmCar ?? '' })); };
// where a shot's car is on the page: its cells (tests/film-masks.json) through the frame's own box, cut by the hero's edges. `under`: what of
// the logo, the route, the buttons and the words a cell of the car touches; `shown`: the share of the car that is inside the hero
const clear = (p, mask, shot) => p.evaluate(([mask, COLS, ROWS, shot]) => {
  const film = document.querySelector('.nx-film'), was = film.dataset.shot; film.dataset.shot = shot;   // (the frame's place can depend on the shot: measured as that shot, and put back)
  const f = document.querySelector('.nx-frame').getBoundingClientRect(), h = document.querySelector('.nx-street').getBoundingClientRect(), under = new Set(); let all = 0, inside = 0;
  const boxes = ['.mp-bar .brand', '.mp-loc', '.mp-ic', '.mp-who', '.mp-carline', '.nx-figs', '.nx-eyebrow'].flatMap((q) => [...document.querySelectorAll('#nx ' + q)].map((e) => { const w = document.createRange(); w.selectNodeContents(e); return [q, (/carline|figs|eyebrow|brand/.test(q) ? w : e).getBoundingClientRect()]; })).filter(([, b]) => b.width > 1 && b.height > 1);
  mask.forEach((row, y) => { const bits = row.match(/../g).map((x) => parseInt(x, 16).toString(2).padStart(8, '0')).join(''); for (let x = 0; x < COLS; x++) if (bits[x] === '1') {
    all++; const l = f.x + x / COLS * f.width, r = l + f.width / COLS, t = f.y + y / ROWS * f.height, b = t + f.height / ROWS, L = Math.max(l, h.left), R = Math.min(r, h.right), T = Math.max(t, h.top), B = Math.min(b, h.bottom);
    if (R - L < 1 || B - T < 1) continue; inside++;
    for (const [q, k] of boxes) if (L < k.right - 1 && R > k.left + 1 && T < k.bottom - 1 && B > k.top + 1) under.add(q); } });
  if (was === undefined) delete film.dataset.shot; else film.dataset.shot = was;
  return { under: [...under], shown: all ? inside / all : 0 };
}, [mask, MASKS.cols, MASKS.rows, shot]);
try {
  // THE FILM, on a phone upright and on its side
  if (run('film')) for (const [w, h] of haveFilm ? [[393, 852], [844, 390]] : []) {
    const at = `${w}x${h}`, { ctx, p } = await home(w, h);
    const up = await p.evaluate(() => window.__up); say(up.film === 0 && !up.on, `${at}: none of the film is asked for before the menu is up, and the still stands in`, JSON.stringify(up));
    await p.screenshot({ path: `${out}/still-${at}.png` });
    await ready(p); const shape0 = await p.evaluate(() => document.querySelector('.nx-film').dataset.filmCar); await wait(p, 700);
    const shifts = await p.evaluate(() => window.__shift.filter((s) => s.slice(2).some((c) => /nx-|mp-/.test(String(c)))));
    say(!shifts.length, `${at}: nothing moved when the film came in`, JSON.stringify(shifts));
    const q0 = await playing(p); say(q0.clip === 1 && !q0.loop, `${at}: the film plays alone, the still's own street not running under it`, JSON.stringify(q0));
    // its cuts: every shot in turn, each on screen as long as its frames run, never more than one picture in the page
    const first = await pick(p, (await cars(p))[0]), cuts = FILM[first.shape]; await ready(p);
    const r = await p.evaluate(async (count) => {
      const f = document.querySelector('.nx-film'), seen = []; let most = 0, was = '';
      const end = performance.now() + 40000;
      while (performance.now() < end && seen.length < count) { most = Math.max(most, f.querySelectorAll('.nx-clip').length); const s = f.dataset.shot ?? ''; if (s !== was) { was = s; seen.push([s, performance.now()]); } await new Promise((r) => requestAnimationFrame(r)); }
      return { order: seen.map((s) => s[0]), secs: seen.slice(1).map((s, i) => +((s[1] - seen[i][1]) / 1000).toFixed(2)), most };
    }, SHOTS.length + 3);
    const k = SHOTS.indexOf(r.order[0]), inOrder = r.order.length === SHOTS.length + 3 && r.order.every((s, i) => s === SHOTS[(k + i) % SHOTS.length]);
    const want = r.order.slice(1, -1).map((s) => cuts[s].n / FPS), onTime = r.secs.slice(1).every((s, i) => Math.abs(s - want[i]) < 0.45);
    say(inOrder && onTime, `${at}: it cuts through all its shots in turn, each for as long as its frames run`, `${r.order.join(' > ')}; ${r.secs.slice(1).join(' ')} s for ${want.map((v) => v.toFixed(2)).join(' ')}`);
    say(r.most === 1, `${at}: only the shot on screen is in the page`, `${r.most} at most`);
    const asked = await p.evaluate(() => window.__asked), firstAt = asked[0]?.[0] ?? 0;
    const others = asked.filter(([, n]) => !SHOTS.some((s) => n === `${first.shape}-${s}.webp`) && !n.startsWith(shape0 + '-')).map(([, n]) => n);
    say(asked.length > 0 && firstAt >= up.at && !others.length, `${at}: its pictures are asked for after the menu is up, and only the chosen car's`, `the menu at ${up.at} ms, the first picture at ${firstAt} ms; ${[...new Set(asked.map(([, n]) => n))].join(' ')}`);
    // every shot moves: the picture alone (the rain taken off), two looks 0.4 s apart
    const only = await p.addStyleTag({ content: '#nx .nx-street .nx-rain{display:none!important}' }), street = await box(p, '.nx-street'), still = [];
    for (const s of SHOTS) { await p.waitForFunction((s) => document.querySelector('.nx-film').dataset.shot === s, s, { timeout: 30000, polling: 'raf' }); await wait(p, 350); const a = await p.screenshot(); await wait(p, 400); const b = await p.screenshot(), d = await differ(p, a, b, street); if (d < 0.15) still.push(`${s} ${(d * 100).toFixed(0)} %`); await p.screenshot({ path: `${out}/film-${at}-${s}.png` }); }
    say(!still.length, `${at}: every shot moves`, still.join(', '));
    await only.evaluate((e) => e.remove());
    const F = await two(p);
    say(F[2] === F[3], `${at}: the title, stats and buttons hold still`);
    const go = await box(p, '.mp-go .btn.go'), held = await differ(p, F[0], F[1], go); say(held < 0.01, `${at}: START looks the same in both`, `${(held * 100).toFixed(2)} %`);
    const C = await contrast(p, 44); say(C.ok, `${at}: the words stay readable over it, through the whole film`, JSON.stringify(C.worst));
    if (h > w) { await p.setViewportSize({ width: 393, height: 739 }); await wait(p, 500); const D = await contrast(p, 44); say(D.ok, '393x739 (the owner\'s phone): the same', JSON.stringify(D.worst)); await p.setViewportSize({ width: w, height: h }); await wait(p, 300); }
    // another car: its own film from its first shot, in its own colour, with no other car's picture left behind
    const chosen = await p.evaluate(() => document.querySelector('.mp-car.on')?.textContent.trim()), names = (await cars(p)).sort((a, b) => (a === chosen) - (b === chosen)), wrong = [], coats = new Set();   // (the one already chosen last: each is then a change of car)
    // (another car: the film of the one before it is gone by the menu's first frame with the new name, that car's still stands for CARD at least, then its own film cuts in, from its first shot)
    const CARD = +readFileSync(new URL('../src/ui/menu/Film.tsx', import.meta.url), 'utf8').match(/CARD_MS = (\d+)/)[1], changes = [];
    for (const name of names) {
      const before = await p.evaluate(() => document.querySelector('.nx-clip')?.dataset.car ?? '');
      const c = await p.evaluate(async (t) => {
        // (times from the menu's own first frame after the tap, the new name up: the game puts the car into its scene inside the tap itself, which holds the whole page for that long)
        const tap = performance.now(); [...document.querySelectorAll('.mp-car')].find((e) => e.textContent.trim() === t).click(); await new Promise((r) => requestAnimationFrame(r));
        const t0 = performance.now(), held = Math.round(t0 - tap); let still = null, old = null, shape = '';
        for (let k = 0; ; k++) { if (k) await new Promise((r) => requestAnimationFrame(r)); const f = document.querySelector('.nx-film'), now = performance.now() - t0; if (!f) { if (now > 3000) return { car: document.querySelector('.nx-street').dataset.car, shape: '', none: true }; continue; }
          shape = f.dataset.filmCar; const clip = f.querySelector('.nx-clip');
          if (f.dataset.on === undefined && still === null) still = Math.round(now);
          if ((!clip || clip.dataset.car === shape) && old === null) old = Math.round(now);
          if (f.dataset.on !== undefined && clip?.dataset.car === shape) return { shot: f.dataset.shot, how: f.dataset.on, car: document.querySelector('.nx-street').dataset.car, shape, still, old, held, took: Math.round(now), left: [...document.querySelectorAll('.nx-clip')].filter((e) => e.dataset.car !== shape).length };
          if (now > 30000) return { car: '', shape, still, old, took: -1, left: -1 }; }
      }, name);
      if (!FILM[c.shape]) { wrong.push(`${name}: no film for ${c.shape}`); continue; }
      if (c.took < 0) { wrong.push(`${name}: its film did not come`); continue; }
      if (c.left) wrong.push(`${name}: the car before it still on screen`);
      if (before && before !== c.shape) { changes.push(`${name} ${c.took} ms${c.held > 250 ? ` (the tap itself ${c.held} ms)` : ''}`);
        if (c.old !== 0 || c.still !== 0) wrong.push(`${name}: the car before it was still up in the first frame with the new name (${c.old} ms, the still from ${c.still})`);
        if (c.took < CARD - 60) wrong.push(`${name}: its film came ${c.took} ms after, sooner than the still's ${CARD}`);
        if (c.how !== 'cut') wrong.push(`${name}: its film came in as "${c.how}", not cut`); }
      const v = await p.evaluate(() => { const f = document.querySelector('.nx-film'); return { shot: f.dataset.shot, coat: getComputedStyle(f.querySelector('.nx-coat')).background.match(/rgb\([^)]+\)/)?.[0] ?? '', paint: getComputedStyle(document.querySelector('.nx-ride')).getPropertyValue('--paint').trim() }; });
      // (behind the window the paint stands curved, Film.tsx coatOf: the same curve here, to the colour itself)
      const hex = '#' + (v.coat.match(/\d+/g) ?? []).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join(''), lin = v.paint.match(/[0-9a-f]{2}/gi).map((x) => (parseInt(x, 16) / 255) ** 1.3), top = Math.max(...lin), want = '#' + lin.map((x) => Math.round((x + (top - x) * 0.06) * 255).toString(16).padStart(2, '0')).join('');
      if (v.shot !== SHOTS[0]) wrong.push(`${name}: began at ${v.shot}`); if (hex !== want) wrong.push(`${name}: ${hex} behind it, its paint ${v.paint} curved is ${want}`); coats.add(hex);
      await wait(p, 500);
    }
    say(!wrong.length && names.length >= 3 && coats.size >= 2 && changes.length >= 2, `${at}: every car has its own film, from its first shot, in its own colour, the car before it gone at once and its own still standing until the cut`, wrong.length ? wrong.join('; ') : `${changes.join('; ')} (${[...coats].join(' ')})`);
    // it stops when it can't be seen, and starts at its first shot again
    const again = async (why) => { await ready(p); const s = await p.evaluate(() => document.querySelector('.nx-film').dataset.shot); say(s === SHOTS[0], `${at}: ${why}, it plays from its first shot`, s); };
    if (h > w) {
      await p.evaluate(() => { document.querySelector('.sheet-scroll').style.paddingBottom = '900px'; document.querySelector('.sheet-scroll').scrollTop = 700; }); await wait(p, 500);
      let q = await playing(p); say(stopped(q), `${at}: scrolled away, it stops`, JSON.stringify(q));
      await p.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 0; document.querySelector('.sheet-scroll').style.paddingBottom = ''; }); await again('back at the top');
      await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 300);
      q = await playing(p); say(stopped(q), `${at}: the page hidden, it stops`, JSON.stringify(q));
      await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await again('the page back');
    }
    await p.locator('.nx-t [data-tab="garage"]').click(); await wait(p, 900);
    const q = await playing(p); say(stopped(q), `${at}: Home left, it stops`, JSON.stringify(q));
    await p.locator('.nx-t [data-tab="race"]').click(); await again('back on Home');
    // the pages that lie over Home while it stays mounted: nothing plays behind them, and it plays again after
    for (const [name, cover, ...taps] of [['Rewards', 'store', '.nx-t [data-tab="rewards"]'], ['Homes', 'homes', '.nx-t [data-tab="more"]', '.nx-more button:has-text("Homes")'], ['Map', 'map', '.nx-t [data-tab="more"]', '.nx-more button:has-text("World Map")']]) {
      for (const t of taps) { await p.locator(t).first().click(); await wait(p, 500); }
      await p.waitForFunction((c) => document.querySelector(`#nx[data-panel="${c}"] .nx-street`), cover); await wait(p, 900);
      const c = await playing(p); say(stopped(c), `${at}: ${name} over Home, it stops`, JSON.stringify(c));
      for (let i = 0; i < 4 && await p.evaluate(() => document.querySelector('#nx').dataset.panel !== 'home'); i++) { await p.keyboard.press('Escape'); await wait(p, 600); }
      await again(`back from ${name}`);
    }
    await ctx.close();
    const calm = await home(w, h, 'reduce'); await wait(calm.p, 1500);
    const R = await two(calm.p), st = await box(calm.p, '.nx-street'), d = await differ(calm.p, R[0], R[1], st), c = await playing(calm.p), none = await calm.p.evaluate(() => window.__asked.length);
    await calm.p.screenshot({ path: `${out}/reduced-${at}.png` });
    say(d === 0 && stopped(c) && !none, `${at}: reduced motion is the still, and none of the film is asked for`, JSON.stringify({ ...c, changed: d, asked: none })); await calm.ctx.close();
  }
  // A SLOW LINE: the page from a server, the film's files at 120 KB a second (a page from a disk fetches nothing, so this is the one place the fetching is seen)
  if (run('slow') && haveFilm) {
    const dir = path.dirname(game), RATE = 120 * 1024, rows = [];
    const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(dir, u), film = /^\/film\//.test(u);
      readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; }
        r.writeHead(200, { 'content-type': { html: 'text/html', webp: 'image/webp' }[f.split('.').pop()] ?? 'application/octet-stream', 'content-length': b.length });
        if (!film) { r.end(b); return; }
        const row = { name: path.basename(u), from: Date.now(), to: 0, cut: false }; rows.push(row); let o = 0;
        const step = () => { if (r.destroyed) { row.cut = true; row.to = Date.now(); return; } const n = Math.round(RATE / 20); r.write(b.subarray(o, o + n)); o += n; if (o >= b.length) { r.end(); row.to = Date.now(); } else setTimeout(step, 50); }; step(); }); }).listen(0);
    const at = 'a slow line', { ctx, p } = await home(393, 852, 'no-preference', `http://127.0.0.1:${srv.address().port}/${path.basename(game)}`);
    const r = await p.evaluate(async (count) => {
      const seen = []; let loop = false, on = 0, was = ''; const end = performance.now() + 120000;
      while (performance.now() < end && seen.length < count) { const f = document.querySelector('.nx-film'); if (f?.dataset.on !== undefined && !on) on = Date.now(); if (!on && document.querySelector('.nx-loop[data-ready]')) loop = true;
        const s = (on && f?.dataset.shot) || ''; if (s !== was) { was = s; seen.push([s, performance.now()]); } await new Promise((r) => requestAnimationFrame(r)); }
      return { shape: document.querySelector('.nx-film')?.dataset.filmCar, on, loop, order: seen.map((s) => s[0]), secs: seen.slice(1).map((s, i) => +((s[1] - seen[i][1]) / 1000).toFixed(2)) };
    }, SHOTS.length + 2);
    const mine = rows.filter((x) => x.name.startsWith(r.shape + '-')), cuts = FILM[r.shape] ?? {}, here = mine.filter((x) => x.to && !x.cut && x.to <= r.on).length;
    say(mine.length === SHOTS.length && mine.every((x, i) => x.name === `${r.shape}-${SHOTS[i]}.webp` && (!i || x.from >= mine[i - 1].to - 40)), `${at}: its shots are asked for one after another, in the order they play`, mine.map((x) => `${x.name.slice(r.shape.length + 1, -5)} ${((x.from - mine[0].from) / 1000).toFixed(1)}-${((x.to - mine[0].from) / 1000).toFixed(1)} s`).join(', '));
    say(r.on > 0 && here >= 2 && r.loop, `${at}: it begins only when more than its first shot is there, the street driving by meanwhile`, `${here} of ${SHOTS.length} there when it began, ${((r.on - (mine[0]?.from ?? r.on)) / 1000).toFixed(1)} s after the first was asked for; the street ${r.loop ? 'ran' : 'did not run'}`);
    const want = r.order.slice(0, -1).map((s) => cuts[s].n / FPS), onTime = r.order.length === SHOTS.length + 2 && r.order.every((s, i) => s === SHOTS[i % SHOTS.length]) && r.secs.every((s, i) => Math.abs(s - want[i]) < 0.45);
    say(onTime, `${at}: then every cut is on time, all the way round (no shot waits at its last picture for the next)`, `${r.order.join(' > ')}; ${r.secs.join(' ')} s for ${want.map((v) => v.toFixed(2)).join(' ')}`);
    // two more cars, one soon after the other: the first of them is left before its shots are all there, and is fetched no further
    const others = (await cars(p)).filter((n) => n !== 'Rossini GT'), shapeOf = async (name) => { await p.evaluate((t) => [...document.querySelectorAll('.mp-car')].find((e) => e.textContent.trim() === t).click(), name); await wait(p, 150); return p.evaluate(() => document.querySelector('.nx-film').dataset.filmCar); };
    // (left once its first shot is on its way: its still stands first, Film.tsx CARD_MS, and this machine's page is slow after a tap)
    const b = await shapeOf(others[0]); for (let k = 0; k < 150 && !rows.some((x) => x.name.startsWith(b + '-')); k++) await wait(p, 100); await wait(p, 1500); const c = await shapeOf(others[1]), left = Date.now(); await wait(p, 9000);
    const ofB = rows.filter((x) => x.name.startsWith(b + '-')), ofC = rows.filter((x) => x.name.startsWith(c + '-'));
    say(b !== c && ofB.length >= 1 && ofB.every((x) => x.from < left + 300) && ofB.some((x) => x.cut) && ofC.length >= 1, `${at}: a car left behind is fetched no further`, `${b}: ${ofB.map((x) => x.name.slice(b.length + 1, -5) + (x.cut ? ' (cut off)' : '')).join(', ')}; then ${c}: ${ofC.map((x) => x.name.slice(c.length + 1, -5)).join(', ')}`);
    await ctx.close(); srv.close();
  }
  // EVERY SIZE: every car's every shot keeps the car clear of the logo, the route, the buttons and the words, and in the picture.
  // The cars of the strip, then each fitted body (the OC Vespera, the OC Halo) worn on the car it is made for
  const SIZES = [[320, 568], [375, 667], [393, 852], [393, 739], [844, 390], [1440, 900]];
  if (run('sizes') && haveFilm) for (const body of [null, ['oc_vespera', 'rossini-corsa'], ['oc_halo', 'vela-e']]) {
    const { ctx, p } = await home(393, 852, 'no-preference', game, body); await p.waitForFunction(() => document.querySelector('.nx-film'), null, { timeout: 30000 });
    const names = await cars(p), shapes = [];
    for (const name of names) { const c = await pick(p, name); if (body ? c.shape === body[0] : true) shapes.push([name, c.shape]); }
    if (body) say(shapes.length === 1 && !!FILM[body[0]], `${body[0]}: worn, it has a film of its own`, JSON.stringify(shapes));
    for (const [w, h] of SIZES) {
      await p.setViewportSize({ width: w, height: h }); await wait(p, 600);
      const at = `${w}x${h}${body ? ' ' + body[0] : ''}`, under = [], lost = []; let n = 0;
      for (const [name, shape] of shapes) { const cuts = FILM[shape]; if (!cuts) { under.push(`${name}: no film`); continue; } await pick(p, name);   // (its own name up: a longer name reaches further under the car)
        for (const s of SHOTS) { const v = await clear(p, cuts[s].mask, s); n++; if (v.under.length) under.push(`${name} ${s}: ${v.under.join(' ')}`); if (v.shown < 0.6) lost.push(`${name} ${s}: ${(v.shown * 100).toFixed(0)} % of it`); } }
      say(!under.length && n >= (body ? 5 : 15), `${at}: in every shot of every car, the car is clear of the logo, the route, the buttons and the words`, under.length ? under.join('; ') : `${shapes.length} cars, ${n} shots`);
      say(!lost.length, `${at}: and in the picture`, lost.join('; '));
      if (shapes.length) { await pick(p, shapes[shapes.length - 1][0]); await ready(p); await wait(p, 300); await p.screenshot({ path: `${out}/size-${w}x${h}${body ? '-' + body[0] : ''}.png` }); }
    }
    await ctx.close();
  }
  // WITHOUT ITS PICTURES (the page alone, no film folder beside it): today's street, every check it had before the film
  if (run('none')) {
    const alone = path.join(out, 'alone'); mkdirSync(alone, { recursive: true }); copyFileSync(game, path.join(alone, 'game.html'));
    const page = path.join(alone, 'game.html'), loop = (p) => p.waitForFunction(() => document.querySelector('.nx-loop[data-ready]'), null, { timeout: 30000 });
    for (const [w, h] of [[390, 844], [844, 390]]) {
      const at = `without the film, ${w}x${h}`, { ctx, p } = await home(w, h, 'no-preference', page);
      await loop(p); await wait(p, 700);
      const shifts = await p.evaluate(() => window.__shift.filter((s) => s.slice(2).some((c) => /nx-|mp-/.test(String(c)))));
      say(!shifts.length, `${at}: nothing moved when the street came in`, JSON.stringify(shifts));
      // the street by itself: the rain, the glows and the ride taken off, so only its own picture can move
      const only = await p.addStyleTag({ content: '#nx .nx-street :is(.nx-rain, .nx-glow, .nx-ride){display:none!important}' });
      const S = await two(p), street = await box(p, '.nx-street'); street.height = Math.round(street.height * 0.6);
      const moved = await differ(p, S[0], S[1], street); say(moved > 0.15, `${at}: the street drives by`, `${(moved * 100).toFixed(0)} % of it changed in 0.9 s`);
      await only.evaluate((e) => e.remove());
      const F = await two(p); await p.screenshot({ path: `${out}/alone-${w}x${h}.png` });
      say(F[2] === F[3] && S[2] === S[3], `${at}: the title, stats and buttons hold still`);
      const go = await box(p, '.mp-go .btn.go'), held = await differ(p, F[0], F[1], go); say(held < 0.01, `${at}: START looks the same in both`, `${(held * 100).toFixed(2)} %`);
      const C = await contrast(p); say(C.ok, `${at}: the words stay readable over it, all the way round`, JSON.stringify(C.worst));
      if (h > w) { await p.setViewportSize({ width: 393, height: 739 }); await wait(p, 500); const D = await contrast(p); say(D.ok, '393x739 (the owner\'s phone): the same', JSON.stringify(D.worst)); await p.setViewportSize({ width: w, height: h }); await wait(p, 300); }
      // another car: the street goes on, it doesn't start again
      await p.evaluate(() => { document.querySelector('.nx-loop').__same = true; });
      const n = await p.locator('.mp-car').count(), seen = new Set();
      for (let i = 0; i < n; i++) { await p.locator('.mp-car').nth(i).evaluate((e) => e.click()); await wait(p, 250); seen.add(await p.evaluate(() => document.querySelector('.nx-street').dataset.car + (document.querySelector('.nx-loop')?.__same ? '' : ' (started again)'))); }
      say([...seen].every((s) => !s.includes('again')) && seen.size >= Math.min(n, 3), `${at}: every car, the same street running on`, [...seen].join(', '));
      // it stops when it can't be seen
      if (h > w) {
        await p.evaluate(() => { document.querySelector('.sheet-scroll').style.paddingBottom = '900px'; document.querySelector('.sheet-scroll').scrollTop = 700; }); await wait(p, 500);
        let q = await playing(p); say(stopped(q), `${at}: scrolled away, it stops`, JSON.stringify(q));
        await p.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 0; document.querySelector('.sheet-scroll').style.paddingBottom = ''; }); await loop(p); say(true, `${at}: back at the top, it plays`);
        await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 300);
        q = await playing(p); say(stopped(q), `${at}: the page hidden, it stops`, JSON.stringify(q));
        await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await loop(p);
      }
      await p.locator('.nx-t [data-tab="garage"]').click(); await wait(p, 900);
      const q = await playing(p); say(stopped(q), `${at}: Home left, it stops`, JSON.stringify(q));
      await p.locator('.nx-t [data-tab="race"]').click(); await loop(p); say(true, `${at}: back on Home, it plays`);
      // the pages that lie over Home while it stays mounted: nothing plays behind them, and it plays again after
      for (const [name, cover, ...taps] of [['Rewards', 'store', '.nx-t [data-tab="rewards"]'], ['Homes', 'homes', '.nx-t [data-tab="more"]', '.nx-more button:has-text("Homes")'], ['Map', 'map', '.nx-t [data-tab="more"]', '.nx-more button:has-text("World Map")']]) {
        for (const t of taps) { await p.locator(t).first().click(); await wait(p, 500); }
        await p.waitForFunction((c) => document.querySelector(`#nx[data-panel="${c}"] .nx-street`), cover); await wait(p, 900);
        const c = await playing(p); say(stopped(c), `${at}: ${name} over Home, it stops`, JSON.stringify(c));
        for (let i = 0; i < 4 && await p.evaluate(() => document.querySelector('#nx').dataset.panel !== 'home'); i++) { await p.keyboard.press('Escape'); await wait(p, 600); }
        await loop(p); say((await playing(p)).run > 0, `${at}: back from ${name}, it plays`);
      }
      await ctx.close();
      const calm = await home(w, h, 'reduce', page); await wait(calm.p, 900);
      const R = await two(calm.p), st = await box(calm.p, '.nx-street'), k = await differ(calm.p, R[0], R[1], st), c = await playing(calm.p);
      await calm.p.screenshot({ path: `${out}/alone-reduced-${w}x${h}.png` });
      say(k === 0 && stopped(c), `${at}: reduced motion is the still`, JSON.stringify({ ...c, changed: k })); await calm.ctx.close();
    }
  }
  if (!haveFilm) say(false, 'the film folder is beside the page', path.join(path.dirname(game), 'film'));
} finally { await browser.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
