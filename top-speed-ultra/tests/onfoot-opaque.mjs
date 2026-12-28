// node tests/onfoot-opaque.mjs [dist/artifact.html] [--venues=stoppage,lot57] [--cars=oc-hyper,rossini-gt] [--qualities=ultra,high,low] [--times=day,night] [--out=dir]
// The walking picture must be whole: no pixel of its canvas under alpha 255, in any quality (2026-12-28). Where it is
// under, the browser mixes the page BEHIND into it, and a player sees another colour: the OC Hypercar's silver went
// lilac at Vega & Vinnie's and teal at Diamond Boulevard (alpha 110, so 57 % of what lies behind), on HD and Ultra by day.
// It looks at the step out of the car (held at four points), all round beside the car, and from places over the venue
// inside and out. A copy of a see-through canvas shows other colours than the screen does, so what a player sees is
// saved with a real screenshot (--out): every view that fails, the first of the step and all round the car.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, list = (k, d) => arg(k, d).split(',');
const html = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/artifact.html'), out = arg('out', ''); if (out) mkdirSync(out, { recursive: true });
const HOLDS = [0.56, 0.62, 0.68, 0.8], PLACES = 8;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = []; let views = 0, pics = 0;
for (const quality of list('qualities', 'ultra,high,low')) for (const time of list('times', 'day,night')) for (const venue of list('venues', 'stoppage,lot57')) for (const car of list('cars', 'oc-hyper')) {
  const run = `${quality} ${time} ${venue} ${car}`, ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.setDefaultTimeout(400000); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(({ car, quality, time }) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time, weather: 'clear' }));
    localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car })); localStorage.setItem('tsu.ownerCar', car);
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'ultra', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
    window.HOLD = 2; const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => { const c = window.__game?.crossing; if (c && !Object.hasOwn(c, 'clock')) c.clock = () => (c.progress >= window.HOLD ? 0 : 1 / 16); cb(t); });
    // (read in the same task as a draw: the canvas keeps nothing after it)
    window.READ = () => { window.__onfoot.render(); const cv = document.getElementById('view'), w = cv.width, h = cv.height, k = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0);
      const d = x.getImageData(0, 0, w, h).data; let n = 0, min = 255, sum = 0; for (let i = 0; i < d.length; i += 4 * 997) sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1e9; const box = [w, h, -1, -1]; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { n++; if (d[i] < min) min = d[i]; const z = i >> 2, X = z % w, Y = z / w | 0; box[0] = Math.min(box[0], X); box[1] = Math.min(box[1], Y); box[2] = Math.max(box[2], X); box[3] = Math.max(box[3], Y); }
      return { sum, n, share: +(100 * n / (w * h)).toFixed(2), min, box: n ? box.map((v, i) => +(v / (i % 2 ? h : w)).toFixed(2)) : null }; };
  }, { car, quality, time });
  const seen = new Set(), look = async (name, first = false) => {
    // (the page's own loop places the camera: a view counts once it has drawn itself twice since it was asked for)
    const f = await p.evaluate(() => window.__onfoot.frames); await p.waitForFunction((n) => window.__onfoot.frames >= n + 2, f); const r = await p.evaluate(() => window.READ()); views++; if (seen.has(r.sum)) fails.push(`${run} | ${name}: the same picture as an earlier view, so it was not looked at`); seen.add(r.sum); if (r.n) { fails.push(`${run} | ${name}: ${r.share} % of the picture see-through, down to alpha ${r.min}, in ${r.box}`); console.log('  SEE-THROUGH ' + fails.at(-1)); }
    if (out && (r.n || first || name.startsWith('beside'))) { await p.screenshot({ path: `${out}/${String(++pics).padStart(3, '0')}-${run.replaceAll(' ', '-')}-${name.replaceAll(' ', '-')}.png`, timeout: 200000 }); } };
  await p.goto(pathToFileURL(html).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await p.evaluate((v) => { const g = window.__game, go = g.getOut.bind(g); g.getOut = async () => { g.getOut = go; return false; }; void g.jumpToVenue(v); }, venue);
  await p.waitForFunction(() => window.__game.venueState?.phase === 'parked' && window.__game.staged); await p.evaluate(async () => { const m = await window.__game.staged.mounted; await Promise.race([m.ready, new Promise((r) => setTimeout(r, 60000))]); });
  const is = await p.evaluate(() => [window.__game.driving, window.__game.settings.quality]); if (is[0] !== car || is[1] !== quality) fails.push(`${run}: the game drives ${is}`);
  await p.evaluate((h) => { window.HOLD = h; void window.__game.getOut(); }, HOLDS[0]);
  for (const h of HOLDS) { await p.evaluate((x) => { window.HOLD = x; }, h); await p.waitForFunction((x) => window.__game.crossing?.progress >= x && window.__onfoot, h); await look(`step ${h}`, h === HOLDS[0]); }
  await p.evaluate(() => { window.HOLD = 2; }); await p.waitForFunction(() => window.__game.venueState?.phase === 'foot' && !(window.__game.crossing?.progress < 1));
  for (let a = 0; a < 8; a++) { await p.evaluate((d) => window.__onfoot.look(d, -8), a * 45); await look(`beside the car ${a * 45}`); }
  await p.evaluate(() => window.__onfoot.view('third')); await look('beside the car, third person'); await p.evaluate(() => window.__onfoot.view('first'));
  const seats = await p.evaluate((n) => { const s = window.__onfoot.seats?.() ?? []; return Array.from({ length: Math.min(n, s.length) }, (_, i) => s[Math.floor(i * s.length / n)].approach).filter(Boolean); }, PLACES);
  if (seats.length < PLACES / 2) fails.push(`${run}: only ${seats.length} places to look from`);
  for (const [i, s] of seats.entries()) for (const a of [0, 180]) { await p.evaluate(([x, z, d]) => { const o = window.__onfoot; o.go(x, z); o.look(d + 40, -8); }, [s.x, s.z, a]); await look(`place ${i} ${a}`); }
  for (const e of errors) fails.push(`${run}: page error ${e}`);
  console.log(`${run}: looked`); await ctx.close();
}
await b.close();
console.log(fails.length ? `FAIL (${fails.length} of ${views} views)\n  ${fails.join('\n  ')}` : `PASS: ${views} views, every pixel whole`); process.exit(fails.length ? 1 : 0);
