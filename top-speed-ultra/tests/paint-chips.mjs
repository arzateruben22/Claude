// A colour chip in the Garage looks like the car (owner's review, 2026-12-27: Solar Flare's chip was copper, the car red). Every
// paint of every car is put on in Paint & Wheels and the page photographed: the chip's lit paint beside the car's lit bodywork, as
// median colours in Lab. The bodywork is found by painting the car white and black: what changes is paint (glass, trim, wheels and
// the words over the car don't), what shines on the black car is a highlight, and the brighter two fifths of the rest are the lit side.
// The stage is dim and a chip may be brighter than the car, so the car's colour is first brought to the chip's brightness, as more
// of the same light would: what is left between them (CIEDE2000) is another colour. Fails over COLOUR, or where two chips of one
// car can't be told apart. Aurora is a pearl of several colours: a tenth of its chip has to be the car's. One page load, about 2 min.
//   node tests/paint-chips.mjs [game.html] [table.json]      WRAPS=1: every Ultra wrap too, not Aurora alone (longer)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const COLOUR = 5, WRAP = 6, LIGHT = 35, APART = 0.8;   // (the most a chip may be off in colour, a wrap's a little more, and in L*; the least between two chips of a car: two blacks are 0.9)
const at = process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html', url = /^https?:/.test(at) ? at : pathToFileURL(path.resolve(at)).href, table = process.argv[3];
const wraps = process.env.WRAPS ? ['midnight_chrome', 'starter_wrap', 'archive_blue_hour', 'archive_afterlight', ...Array.from({ length: 12 }, (_, i) => 'club_' + String(i + 1).padStart(2, '0')), ...Array.from({ length: 30 }, (_, i) => [`cn_free_${i + 1}`, `cn_premium_${i + 1}`]).flat()] : [];
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await ctx.addInitScript((owned) => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
  localStorage.setItem('tsu.founderReveal', '1');
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner: true, character: 'tyrone' }));
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned, equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], clock: Date.now() - 1000 }));
}, wraps);
const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(e.message));
await p.goto(url + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-t [data-tab]') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 300000, polling: 200 });

// the pictures are read on a page of their own
const lab = await (await browser.newContext()).newPage();
await lab.evaluate(() => {
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const toLab = (r, g, b) => { r = lin(r); g = lin(g); b = lin(b); const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const load = async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g; };
  const read = (g) => { const d = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data, a = []; for (let i = 0; i < d.length; i += 4) a.push(toLab(d[i], d[i + 1], d[i + 2])); return a; };
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], median = (px) => [0, 1, 2].map((k) => mid(px.map((q) => q[k])));
  // the lit part: the brighter two fifths, less the brightest twentieth (glints)
  const lit = (px) => median(px.sort((a, b) => a[0] - b[0]).slice(Math.floor(px.length * 0.6), Math.ceil(px.length * 0.95)));
  let mask = [];
  window.learn = async (white, black) => { const w = read(await load(white)), b = read(await load(black)); mask = w.map((_, i) => i).filter((i) => w[i][0] - b[i][0] > 25 && b[i][0] < 35); return mask.length; };
  window.car = async (shot) => { const px = read(await load(shot)); return lit(mask.map((i) => px[i])); };
  window.chip = async (shot) => { const px = read(await load(shot)), some = px.filter((_, i) => i % 23 === 0); return { lit: lit(px), some }; };
});
/** CIEDE2000 */
const de = ([L1, a1, b1], [L2, a2, b2]) => {
  const { hypot, sqrt, atan2, cos, sin, exp, abs, PI } = Math, r = PI / 180, C = (hypot(a1, b1) + hypot(a2, b2)) / 2, G = 0.5 * (1 - sqrt(C ** 7 / (C ** 7 + 25 ** 7)));
  a1 *= 1 + G; a2 *= 1 + G; const C1 = hypot(a1, b1), C2 = hypot(a2, b2), hue = (a, b) => (atan2(b, a) / r + 360) % 360, h1 = hue(a1, b1), h2 = hue(a2, b2);
  let dh = C1 * C2 ? h2 - h1 : 0; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  const h = !(C1 * C2) ? h1 + h2 : abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2, Cm = (C1 + C2) / 2, Lm = (L1 + L2) / 2 - 50;
  const T = 1 - 0.17 * cos((h - 30) * r) + 0.24 * cos(2 * h * r) + 0.32 * cos((3 * h + 6) * r) - 0.2 * cos((4 * h - 63) * r);
  const l = (L2 - L1) / (1 + 0.015 * Lm ** 2 / sqrt(20 + Lm ** 2)), c = (C2 - C1) / (1 + 0.045 * Cm), H = 2 * sqrt(C1 * C2) * sin(dh * r / 2) / (1 + 0.015 * Cm * T);
  return sqrt(l * l + c * c + H * H - 2 * sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)) * sin(60 * r * exp(-(((h - 275) / 25) ** 2))) * c * H);
};
/** a colour under as much more (or less) of the same light as brings it to the lightness L */
const relit = ([L0, a, b], L) => {
  const inv = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), y = (L0 + 16) / 116, k = inv((L + 16) / 116) / inv(y);
  const [X, Y, Z] = [y + a / 500, y, y - b / 200].map((t) => f(k * inv(t))); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
const n1 = (x) => Math.round(x * 10) / 10, hueOf = ([, a, b]) => (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, hex = ([L, a, b]) => {
  const y = (L + 16) / 116, g = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787), X = 0.95047 * g(y + a / 500), Y = g(y), Z = 1.08883 * g(y - b / 200);
  return '#' + [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('');
};

const shots = async (clip) => (await p.screenshot({ clip })).toString('base64');
const drawn = () => p.evaluate(() => window.__game.revealShow?.shown ?? 0);
/** paints the car by `put` and waits for the stage to have drawn it */
const paint = async (put, arg) => { const was = await drawn(), same = await p.evaluate(put, arg); await p.waitForFunction(([n, same]) => { const g = window.__game; return g.cardShows === 'live' && g.revealState.compiled && (same || g.revealShow.shown > n); }, [was, same], { polling: 50 }); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
const rows = [], bad = [];
await p.locator('.nx-t [data-tab="garage"]').click(); await p.waitForSelector('.car-track > .centred');
const cars = await p.evaluate(() => [...document.querySelectorAll('[data-tab-car]')].map((b) => b.dataset.tabCar));
for (const id of cars) {
  await p.locator('.seg[aria-label="Garage"] button').first().click(); await p.waitForSelector(`[data-tab-car="${id}"]`);
  await p.evaluate((id) => document.querySelector(`[data-tab-car="${id}"]`).click(), id); await p.waitForFunction((id) => document.querySelector('.car-track > .centred')?.dataset.car === id, id);
  const open = p.locator('.car-track > .centred').getByRole('button', { name: /^Paint & Wheels/ }); if (!await open.count()) continue;   // (the OC Vespera and the studies wear no paint)
  await open.click(); await p.waitForSelector('.gx-tray'); await p.waitForFunction(() => window.__game.cardShows);   // (its picture, if this car was live on its card already)
  // the chips, without what lies over their paint (a lock, a badge, the calipers' slash)
  const cover = await p.addStyleTag({ content: '.gx-chip :is(.lk, .cl, .gx-pip, .wn), .gx-chip > .wn { visibility: hidden !important; } .gx-chip::after { display: none !important; }' });
  const list = await p.evaluate(() => [...document.querySelectorAll('.gx-chip')].map((c) => ({ id: c.dataset.colour, name: c.querySelector('b').textContent + (c.querySelector('s') ? ' (satin)' : ''), css: getComputedStyle(c.querySelector('.pt')).backgroundColor })));
  const chips = [];
  for (const c of list) { const box = await p.evaluate((id) => { const e = document.querySelector(`[data-colour="${id}"].gx-chip .pt`); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.x + 3, y: r.y + 3, width: r.width - 6, height: r.height - 6 }; }, c.id); const s = await shots(box); chips.push(await lab.evaluate((s) => window.chip(s), s)); }
  await cover.evaluate((e) => e.remove());
  await p.evaluate(() => document.querySelector('.sheet-scroll').scrollTo({ top: 0, behavior: 'instant' }));
  const stage = await p.evaluate(() => { const r = document.querySelector('.paint-stage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const bare = async (h) => { await paint((h) => { window.__game.setRevealPaint(h, null); return false; }, h); return shots(stage); };
  const white = await bare(0xfffffe), black = await bare(0x000001), size = await lab.evaluate(([w, b]) => window.learn(w, b), [white, black]);
  if (process.env.PICS) for (const [n, s] of [['white', white], ['black', black]]) writeFileSync(path.join(process.env.PICS, `${id}-${n}.png`), Buffer.from(s, 'base64'));
  if (size < 1500) bad.push(`${id}: only ${size} pixels of bodywork found`);
  for (const [i, c] of list.entries()) {
    await paint((id) => { const g = window.__game, s = g.revealShow, b = document.querySelector(`[data-colour="${id}"].gx-chip`), bare = b.dataset.stage === '1'; b.click(); if (bare) { g.setRevealPaint(+id.split('-')[1], null); } return false; }, c.id);
    const on = await p.evaluate(() => { const s = window.__game.revealShow; return s.look?.id ?? `paint-${s.paint}`; }); if (on !== c.id) bad.push(`${id}: ${c.id} was put on, the stage shows ${on}`);
    const seen = await shots(stage), car = await lab.evaluate((s) => window.car(s), seen), { lit: chip, some } = chips[i], off = (q) => de(q, relit(car, q[0]));
    const colour = c.css.startsWith('rgb(') ? off(chip) : some.map(off).sort((a, b) => a - b)[Math.floor(some.length / 10)];
    if (process.env.PICS) writeFileSync(path.join(process.env.PICS, `${id}-${c.id}.png`), Buffer.from(seen, 'base64'));
    rows.push({ car: id, id: c.id, name: c.name, swatch: c.css.startsWith('rgb(') ? '#' + c.css.match(/\d+/g).map((v) => (+v).toString(16).padStart(2, '0')).join('') : 'a picture', chip: hex(chip), body: hex(car), chipLab: chip.map(n1), bodyLab: car.map(n1), dE00: n1(de(chip, car)), colour: n1(colour), dHue: n1(((hueOf(chip) - hueOf(car) + 540) % 360) - 180), dL: n1(chip[0] - car[0]) });
  }
  const mine = rows.filter((r) => r.car === id); console.log(`${id}: ${mine.length} colours, ${size} pixels of bodywork; the furthest off in colour ${mine.reduce((a, b) => (b.colour > a.colour ? b : a)).name} ${Math.max(...mine.map((r) => r.colour))}`);
}
if (table) writeFileSync(path.resolve(table), '[\n' + rows.map((r) => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
for (const r of rows) if (r.colour > (r.id.includes('_') ? WRAP : COLOUR) || Math.abs(r.dL) > LIGHT) bad.push(`${r.car}: ${r.name}'s chip is ${r.chip}, the car ${r.body}: ${r.colour} off in colour, ${r.dL} in lightness`);
for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) if (a.car === b.car && !a.id.includes('_') && !b.id.includes('_')) { const d = de(a.chipLab, b.chipLab); if (d < APART) bad.push(`${a.car}: ${a.name} and ${b.name} have the same chip (${n1(d)} apart)`); }
if (rows.length !== 73) bad.push(`${rows.length} colours seen, not the 73 there are`);   // (12 a car, 13 on the hypercar with the Founder Edition; it was "at least 80" when a car had 15)
bad.push(...errors.map((e) => `page error: ${e}`));
for (const b of bad) console.log('FAIL ' + b);
console.log(`${rows.length} chips on ${new Set(rows.map((r) => r.car)).size} cars, ${bad.length} failed`);
await browser.close(); process.exit(bad.length ? 1 : 0);
