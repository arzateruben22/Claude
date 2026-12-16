// node tests/vv-title.mjs [vv-build.html]: the Vega & Vinnie's link opens on its title screen (owner, 2026-12-15:
// "Make that the new menu for Vega and vinnies"; 2026-12-16: "like the Roblox. Characters in the back and loading
// bar"): the art, the title and one loading bar that runs on into the bar's own loading screen, then on foot. Every
// animation frame is logged: a loading screen is up on each one until you're on foot, and the percent never goes back.
// Build: VITE_START_VENUE=stoppage npm run build, then copy dist/top-speed-ultra.html.
import { venueBrowser } from './venue-browser.mjs';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const file = path.resolve(process.argv[2] || 'dist/top-speed-ultra.html'), OUT = process.env.VV_OUT || 'tests/out/vv-title';
mkdirSync(OUT, { recursive: true });
const browser = await venueBrowser();
let bad = 0; const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) bad++; };
const recorder = () => {
  window.__vvFrames = [];
  const vis = (el) => { if (!el) return false; for (let n = el; n && n !== document; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || n.hidden) return false; } return true; };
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
    window.__vvFrames.push({ drawn, dismissed: load?.style.opacity === '0' || !l, ms: Math.round(performance.now()), t, l, phase, pct: pctEl ? parseInt(pctEl.textContent, 10) : null });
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
  if (process.argv.includes('--direct')) url.searchParams.set('venue', 'stoppage');
  await page.goto(url.href);
  const tag = `${vp.width}x${vp.height}`;
  const r = await (await page.waitForFunction(() => window.__vvTitle, null, {timeout:120000})).jsonValue();
  await page.screenshot({ path: path.join(OUT, `vv-title-${tag}.png`) });
  ok(/VEGA & VINNIE'S/.test(r.text) && /\d+%/.test(r.text) && (/simulated/.test(r.text) || vp.width > vp.height) && /url\(/.test(r.art) && !r.button, `${tag}: the title, a loading bar and percent, the art, no button (${r.art}…)`);
  ok(r.bar[1] + r.bar[3] <= r.vh && r.bar[2] > 200, `${tag}: the bar on screen (${r.bar.map(Math.round).join(',')})`);
  // the hand-over: a frame grab while the bar's own loading screen is up
  await page.waitForFunction(() => window.__vvFrames.some((f) => f.l), null, { timeout: 900000 }).catch(() => {});
  await page.screenshot({ path: path.join(OUT, `vv-venue-loading-${tag}.png`) });
  await page.waitForFunction(() => window.__game?.venue()?.phase === 'foot', null, { timeout: 900000 }).catch(() => {});
  await page.waitForFunction(() => window.__vvFrames.some(f => f.drawn > 0));
  const fr = await page.evaluate(() => window.__vvFrames);
  await page.waitForTimeout(1500); await page.screenshot({ path: path.join(OUT, `vv-on-foot-${tag}.png`) });
  const end = fr.findIndex((f) => f.phase === 'foot'), run = end < 0 ? fr : fr.slice(0, end);
  const firstT = run.findIndex((f) => f.t), lastL = run.map((f) => f.l).lastIndexOf(true);
  const gaps = run.filter((f, i) => i >= firstT && i <= lastL && !f.t && !f.l), both = run.filter((f) => f.t && f.l);
  const pcts = run.map((f) => f.pct).filter((p) => p !== null), back = pcts.filter((p, i) => i && p < pcts[i - 1] - 0);
  const firstL = run.findIndex((f) => f.l), lastT = run.map((f) => f.t).lastIndexOf(true);
  ok(end >= 0 && !errors.length, `${tag}: on foot at Vega & Vinnie's, no page errors (${run.length} frames; errors ${errors.join(' | ')})`);
  ok(firstT >= 0 && lastL > firstT && gaps.length === 0, `${tag}: a loading screen on every frame from the title to the bar's first drawn frame (frames ${firstT}–${lastL}, before the title ${firstT}, after ${run.length - 1 - lastL}; uncovered ${gaps.length}${gaps.length ? ' first at ' + JSON.stringify(gaps[0]) : ''})`);
  ok(firstL >= 0 && firstL === lastT + 1, `${tag}: the title hands straight to the bar's loading screen (last title frame ${lastT}, first venue frame ${firstL}, overlapping ${both.length})`);
  ok(back.length === 0 && pcts[0] <= 5 && Math.max(...pcts) >= 95, `${tag}: one bar, never backwards (${pcts[0]}% → ${Math.max(...pcts)}%, at the hand-over ${run[lastT]?.pct}% → ${run[firstL]?.pct}%, back-steps ${back.length})`);
  // A title may leave the DOM before a walking frame exists. Looking at the venue phase
  // alone misses this case, especially if the renderer stalls at 100% for one long tick.
  const first = fr.findIndex(f => f.drawn > 0);
  const tooSoon = fr.slice(firstL, first).filter(f => f.dismissed || f.pct === 100);
  const delay = tooSoon.length ? fr[first].ms - tooSoon[0].ms : 0;
  ok(first >= firstL && !tooSoon.length, `${tag}: first draw precedes dismissal and 100% (${tooSoon.length} early ticks, ${delay} ms)`);
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
