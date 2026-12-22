// shoot.mjs <list.json> <outdir>: [{name, q, w, h}]
import { chromium } from 'playwright'; import { readFileSync } from 'node:fs';
const [,, list, out] = process.argv, L = JSON.parse(readFileSync(list, 'utf8')), N = '/tmp/claude-0/s/578810119474/scratchpad/neonui';
const b = await chromium.launch().catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }));
for (const s of L) { const c = await b.newContext({ viewport: { width: s.w ?? 390, height: s.h ?? 844 }, deviceScaleFactor: 2, isMobile: (s.w ?? 390) < 1000, hasTouch: true, reducedMotion: s.rm ? 'reduce' : 'no-preference' }); const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', s.name, String(e)));
  await p.goto(`file://${N}/lab/out/index.html?${s.q}`); await p.waitForFunction(() => window.ready); await p.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 100000; a.currentTime = 0; }));
  await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${s.name}.png` }); await c.close(); }
await b.close();
