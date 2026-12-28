// The speed row in Pursuit on every phone: the number, "mph", the minimum ("Min 175") and the gear never touch each other, at one, two and
// three digits, the arc over them stays clear of the digits and inside the card, and the red strip of "too slow" stays in the card. In v122 the sideways row had become 27 px high and "Min 175" lay on the
// gear; at 320 px three digits covered it. About a minute:
//   node tests/speed-row.mjs [--only=844x390,...]     GAME_HTML: another build; ROW_SHOTS: a folder for pictures
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SHOTS = process.env.ROW_SHOTS;
const GAME = pathToFileURL(process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html')).href;
const SIZES = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '844x390,667x375,932x430,320x568,390x844,360x640,344x882').split(',');
const STATES = [[7, 1, 75, false], [58, 2, 75, false], [88, 3, 75, false], [188, 6, 175, false], [238, 7, 175, false], [150, 5, 175, true]];    // mph, gear, minimum, under it
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const one = async (size) => {
  const [width, height] = size.split('x').map(Number), ctx = await b.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await ctx.newPage(); p.setDefaultTimeout(120000);
  await p.addInitScript(() => { try { localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', graphicsCheck: 'done', owner: true, hints: false })); } catch { /* */ } });
  await p.goto(GAME); await p.waitForFunction(() => window.__game?.net, null, { timeout: 120000 });
  await p.evaluate(() => window.__game.start('survival', 'I-405 North', null)); await p.waitForTimeout(1500);
  await p.evaluate(() => { const g = window.__game, hud = g.ev.hud; window.__row = {}; g.ev.hud = (h) => { const q = window.__row; hud({ ...h, ...q, pursuit: h.pursuit && { ...h.pursuit, ...(q.pursuit || {}) } }); }; });
  for (const [mph, gear, floor, under] of STATES) {
    const r = await p.evaluate(async ([mph, gear, floor, under]) => {
      const g = window.__game, wait = (ms) => new Promise((r) => setTimeout(r, ms));
      window.__row = { mph, speed: mph, gear, pursuit: { floor, floorUnder: under, floorOff: false, floorGrace: -1, heat: 5, said: '', wall: -1, haz: null } }; g.sendHud(); await wait(120); g.sendHud(); await wait(60);
      // the ink of a word: its line box is taller than its digits
      const ink = (q) => { const e = document.querySelector(q); if (!e || getComputedStyle(e).display === 'none') return null; const s = e.querySelector('b') ?? e, R = document.createRange(); R.selectNodeContents(parseFloat(getComputedStyle(e).fontSize) ? e : s); const a = R.getBoundingClientRect(), f = parseFloat(getComputedStyle(s).fontSize), mid = (a.top + a.bottom) / 2; return a.width ? { x0: a.left, x1: a.right, y0: mid - f * 0.37, y1: mid + f * 0.37 } : null; };
      const B = { number: ink('.hud-mph'), mph: ink('.hud-unit'), minimum: ink('.hud-floor'), gear: ink('.hud-gear') }, names = Object.keys(B), hits = [];
      for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = B[names[i]], c = B[names[j]]; if (!a || !c) continue; const w = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0), h = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0); if (w > 0.5 && h > 0.5) hits.push(`${names[i]} on ${names[j]} (${w.toFixed(1)} x ${h.toFixed(1)} px)`); }
      const c = document.querySelector('.hud-plate').getBoundingClientRect(), m = document.querySelector('.hud-floor').getBoundingClientRect();
      // the arc over it (NeonSpeed.tsx: a circle of radius 342 in a box of 166 x 36): its white dot and its left end clear of the digits, its right end inside the card
      const A = document.querySelector('.nx-arc').getBoundingClientRect(), sx = A.width / 166, sy = A.height / 36, th = parseFloat(/rotate\((-?[\d.]+)/.exec(document.querySelector('.nx-tip').style.transform)?.[1] ?? 0) * Math.PI / 180, on = (t) => [A.left + (83 + 342 * Math.sin(t)) * sx, A.top + (350 - 342 * Math.cos(t)) * sy];
      const [dotX, dotY] = on(th), [endX, endY] = on(-Math.asin(78 / 342)), right = on(Math.asin(78 / 342))[0] + 2 * sx, R = Math.min(4 * sx, 5.2);
      if (B.number && dotX + R > B.number.x0 && dotX - R < B.number.x1 && dotY + Math.min(4 * sy, 4.5) > B.number.y0 - 1) hits.push(`the arc's dot on the number (${(dotY + 4 * sy - B.number.y0).toFixed(1)} px)`);
      if (B.number && endX < B.number.x1 && endY + 2 * sy > B.number.y0 - 1) hits.push(`the arc's left end on the number (${(endY + 2 * sy - B.number.y0).toFixed(1)} px)`);
      if (right > c.right - 3) hits.push(`the arc's right end ${(right - c.right).toFixed(1)} px past the card's edge`);
      const shown = !!B.number && !!B.minimum && !!B.gear, said = document.querySelector('.hud-floor').textContent, inside = !B.minimum || (B.minimum.x0 >= c.left && B.minimum.x1 <= c.right && m.bottom <= c.bottom);
      return { hits, shown, said, inside, number: document.querySelector('.hud-mph').textContent, c: [c.left, c.top, c.width, c.height] };
    }, [mph, gear, floor, under]);
    const good = r.shown && r.inside && !r.hits.length && r.number === String(mph) && r.said.includes(String(floor));
    if (!good) fails++;
    console.log(`  ${good ? 'PASS' : 'FAIL'}  ${size}: ${mph} mph, gear ${gear}, minimum ${floor}${under ? ', under it' : ''}${good ? '' : `: ${r.hits.join('; ') || JSON.stringify(r)}`}`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${size}-${mph}.png`, clip: { x: Math.max(0, r.c[0] - 6), y: Math.max(0, r.c[1] - 6), width: Math.min(width, r.c[2] + 12), height: r.c[3] + 12 } });
  }
  await ctx.close();
};
const q = [...SIZES]; await Promise.all([0, 1, 2].map(async () => { while (q.length) { const s = q.shift(); try { await one(s); } catch (e) { fails++; console.log(`  FAIL  ${s}: ${String(e).slice(0, 200)}`); } } }));
await b.close();
console.log(fails ? `speed-row: ${fails} failed` : 'speed-row: all passed'); process.exit(fails ? 1 : 0);
