// node tests/vv-title.mjs [vv-build.html]: the Vega & Vinnie's link opens on its title screen (owner, 2026-12-15:
// "Make that the new menu for Vega and vinnies"): the art, the title, Go inside; a tap goes to the door and on foot.
// Build: VITE_START_VENUE=stoppage npm run build, then copy dist/top-speed-ultra.html.
import { chromium } from 'playwright';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const file = path.resolve(process.argv[2] || 'dist/top-speed-ultra.html'), OUT = 'tests/out/vv-title';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0; const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) bad++; };
for (const vp of [{ width: 390, height: 844, mobile: true }, { width: 1280, height: 720, mobile: false }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(file).href);
  await page.waitForSelector('[data-vv-title]', { timeout: 120000 });
  await page.waitForSelector('[data-vv-go]:not([disabled])', { timeout: 900000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const t = document.querySelector('[data-vv-title]'), go = document.querySelector('[data-vv-go]').getBoundingClientRect(), art = getComputedStyle(document.querySelector('.vvt-art')).backgroundImage;
    return { text: t.innerText, go: [go.x, go.y, go.width, go.height], art: art.slice(0, 30), venue: window.__game?.venue()?.phase ?? null, vw: innerWidth, vh: innerHeight };
  });
  const tag = `${vp.width}x${vp.height}`;
  await page.screenshot({ path: path.join(OUT, `vv-title-${tag}.png`) });
  ok(/VEGA & VINNIE'S/.test(r.text) && /Go inside/i.test(r.text) && /simulated/.test(r.text) && /url\(/.test(r.art), `${tag}: the title, Go inside, the art (${r.art}…)`);
  ok(r.go[1] + r.go[3] <= r.vh && r.go[3] >= 44 && r.venue === null, `${tag}: Go inside on screen (${r.go.map(Math.round).join(',')}), still at the title (venue ${r.venue})`);
  await page.click('[data-vv-go]');
  await page.waitForFunction(() => window.__game?.venue()?.phase === 'foot', null, { timeout: 900000 }).catch(() => {});
  const after = await page.evaluate(() => ({ phase: window.__game?.venue()?.phase, title: !!document.querySelector('[data-vv-title]') }));
  await page.waitForTimeout(1500); await page.screenshot({ path: path.join(OUT, `vv-after-go-${tag}.png`) });
  ok(after.phase === 'foot' && !after.title && !errors.length, `${tag}: Go inside → on foot at Vega & Vinnie's (${JSON.stringify(after)}; errors ${errors.join(' | ')})`);
  await page.close();
}
await browser.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
