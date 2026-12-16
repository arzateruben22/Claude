// Build with npm run build, then node tests/vv-title.mjs [frozen.html].
// Exercise ?venue=stoppage in any build. --pinned tests a build made with
// VITE_START_VENUE=stoppage without adding the query override.
import { venueBrowser } from './venue-browser.mjs';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const file = path.resolve(process.argv.slice(2).find(v => !v.startsWith('--')) || 'dist/top-speed-ultra.html'), OUT = process.env.VV_OUT || 'tests/out/vv-title';
mkdirSync(OUT, { recursive: true });
const browser = await venueBrowser();
let bad = 0; const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) bad++; };
const recorder = () => {
  window.__vvFrames = [];
  const vis = (el) => { if (!el) return false; for (let n = el; n && n !== document; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || n.hidden) return false; } return true; };
  const tick = () => {
    const title = document.querySelector('[data-vv-title]'), load = document.querySelector('#onfoot-host #loading');
    const t = vis(title), l = vis(load), phase = window.__game?.venue?.()?.phase ?? null;
    const pctEl = t ? title.querySelector('[data-vv-pct]') : l ? load.querySelector('#pct') : null;
    // Read the real title on its presenting tick. A slow automation round trip can
    // otherwise find that the next screen replaced these elements in the meantime.
    if (t && !window.__vvTitle) {
      const bar = title.querySelector('[data-vv-bar]')?.getBoundingClientRect();
      const art = title.querySelector('.vvt-art');
      if (bar?.width && bar.height && art) window.__vvTitle = {
        text: title.innerText, bar: [bar.x, bar.y, bar.width, bar.height],
        art: getComputedStyle(art).backgroundImage.slice(0, 30),
        button: !!title.querySelector('button'), vh: innerHeight,
      };
    }
    const drawn = window.__onfoot?.frames ?? 0;
    const staged = parseInt(load?.querySelector('#pct')?.textContent ?? '', 10);
    const live = vis(document.querySelector('#onfoot-host #view'));
    const extra = vis(document.querySelector('.loading-screen')) || vis(document.querySelector('.overlay.menu'));
    window.__vvFrames.push({ drawn, live, staged, extra, ms: Math.round(performance.now()), t, l, phase, pct: pctEl ? parseInt(pctEl.textContent, 10) : null });
    if (phase !== 'foot' || drawn < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
for (const vp of [{ width: 390, height: 844, mobile: true }, { width: 1280, height: 720, mobile: false }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(recorder);
  page.setDefaultTimeout(900000);
  const url = pathToFileURL(file);
  if (!process.argv.includes('--pinned')) url.searchParams.set('venue', 'stoppage');
  await page.goto(url.href);
  const tag = `${vp.width}x${vp.height}`;
  const r = await (await page.waitForFunction(() => window.__vvTitle, null, {timeout:120000})).jsonValue();
  await page.screenshot({ path: path.join(OUT, `vv-title-${tag}.png`) });
  ok(/VEGA & VINNIE'S/.test(r.text) && /\d+%/.test(r.text) && (/simulated/.test(r.text) || vp.width > vp.height) && /url\(/.test(r.art) && !r.button, `${tag}: the title, a loading bar and percent, the art, no button (${r.art}…)`);
  ok(r.bar[1] + r.bar[3] <= r.vh && r.bar[2] > 200, `${tag}: the bar on screen (${r.bar.map(Math.round).join(',')})`);
  // The walk now builds in a hidden host. Waiting for a second visible
  // loading page here would time out even on a completely correct handoff.
  await page.waitForFunction(() => window.__vvFrames.some(f => f.staged > 20 && f.t));
  await page.screenshot({ path: path.join(OUT, `vv-venue-loading-${tag}.png`) });
  await page.waitForFunction(() => window.__onfootError || window.__vvFrames.some(f => f.phase === 'foot' && f.drawn > 0));
  const fr = await page.evaluate(() => window.__vvFrames);
  await page.screenshot({ path: path.join(OUT, `vv-on-foot-${tag}.png`) });
  const firstT = fr.findIndex(f => f.t), lastT = fr.map(f => f.t).lastIndexOf(true);
  const first = fr.findIndex(f => f.drawn > 0 && f.live);
  const run = fr.slice(firstT,first);
  const gaps = run.filter(f => !f.t || f.pct === null);
  const pcts = run.map(f => f.pct), back = pcts.filter((p,i) => i && p < pcts[i-1]);
  const staged = run.filter(f => Number.isFinite(f.staged) && f.staged > 14);
  const reached = Math.max(...pcts);
  const id = await page.evaluate(() => window.__game?.venue()?.id);
  ok(id === 'stoppage' && fr.at(-1)?.phase === 'foot' && !errors.length, `${tag}: on foot at Vega & Vinnie's, no page errors (${run.length} frames; errors ${errors.join(' | ')})`);
  ok(firstT >= 0 && first > firstT && !gaps.length && !fr.some(f=>f.l || f.extra), `${tag}: exactly one title to the first walking frame, ${gaps.length} uncovered ticks`);
  ok(staged.length && staged.some(f=>f.pct>=95 && f.staged>=95), `${tag}: progress follows the hidden walk build (${staged.length} ticks)`);
  ok(!back.length && pcts[0] <= 5 && reached >= 95, `${tag}: one bar, never backwards (${pcts[0]}% → ${reached}%, back-steps ${back.length})`);
  ok(first === lastT + 1 && !run.some(f=>f.pct===100 || f.live || f.drawn) && !fr.slice(first).some(f=>f.t || !f.live),
    `${tag}: title to presented walk in one tick, no early dismissal or 100% (last title ${lastT}, first draw ${first})`);
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
