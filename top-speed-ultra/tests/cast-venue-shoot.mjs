// A character at the two venues, by day and by night, from the built walking pages: at Diamond Boulevard's patio and at
// Vega & Vinnie's bar, from the front at 1.5 m, from behind, and as the third-person camera sees them (390 x 844).
//   npm run build && npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/cast-venue-shoot.mjs --who=chad [--out=tests/out/cast-venue] [--quality=high] [--only=lot57,vv] [--hours=21,13]
// Saves <who>-<venue>-h<hour>-<front|back|play>.png.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const who = arg('who', 'chad'), out = resolve(root, arg('out', 'tests/out/cast-venue')), only = arg('only', 'lot57,vv').split(','), hours = arg('hours', '21,13').split(',').map(Number);
mkdirSync(out, { recursive: true });
const browser = await venueBrowser();
let bad = 0;
try {
  for (const v of only) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(900000);
    page.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
    await page.goto(pathToFileURL(resolve(root, 'dist', v === 'vv' ? 'sportsbar/sportsbar.html' : 'onfoot/index.html')).href + `?char=${who}&pack=test&view=third&day=Sat&hour=${hours[0]}&quality=${arg('quality', 'high')}&hint=0`);
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
    const err = await page.evaluate(() => window.__onfootError || null); if (err) throw new Error(err);
    await page.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
    for (const h of hours) {
      // (at the bar: the high tables by the window; at Diamond Boulevard: where you arrive)
      const p = await page.evaluate(([v, h]) => {
        const o = window.__onfoot; o.camera(null); o.setClock('Sat', h);
        if (v === 'vv') { o.go(-6626.6, -9349.5); o.look(200, -4); o.walk(0, 0.6, 0.35); o.sim(1.2); } else o.sim(1);
        o.view('third'); for (let i = 0; i < 4; i++) o.render(); return o.pos();
      }, [v, h]);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: resolve(out, `${who}-${v}-h${h}-play.png`) });
      for (const [n, deg, d, up, ty] of [['front', 200, 1.75, 1.7, 1.42], ['back', 25, 1.9, 2.0, 1.4]]) {
        await page.evaluate(([deg, d, up, ty]) => {
          const o = window.__onfoot, p = o.pos(), a = (p.heading ?? p.yaw ?? 0) + (deg * Math.PI) / 180, y = p.y ?? 0, x = -Math.sin(a), z = -Math.cos(a);
          o.camera([p.x + x * d, y + up, p.z + z * d, p.x, y + ty, p.z]); for (let i = 0; i < 3; i++) o.render();
        }, [deg, d, up, ty]);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: resolve(out, `${who}-${v}-h${h}-${n}.png`) });
      }
      console.log(v, h, JSON.stringify(p));
    }
    await page.close();
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
