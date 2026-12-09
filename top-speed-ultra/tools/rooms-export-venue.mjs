// Writes server/rooms/data/vv.json: what the room server needs to know of Vega & Vinnie's (where you may stand, the
// seats, the places the page may put you in one step, the top speed), read from the built page's own hook
// (__onfoot.netData), so the server checks moves against the same floor the game walks on. Run after any change to
// the bar's layout, seats or walkable area:
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tools/rooms-export-venue.mjs [page.html]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html'));
const OUT = path.join(ROOT, 'server', 'rooms', 'data', 'vv.json');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
page.setDefaultTimeout(2400000);
await page.goto(pathToFileURL(PAGE).href + '?quality=low&day=Sat&hour=21');
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
const err = await page.evaluate(() => window.__onfootError ?? null);
if (err) { console.error('the page failed:', err); process.exit(1); }
const d = await page.evaluate(() => window.__onfoot.netData());
await browser.close();
const cells = [...Buffer.from(d.region, 'base64')].reduce((n, b) => n + b.toString(2).replace(/0/g, '').length, 0);
writeFileSync(OUT, JSON.stringify(d) + '\n');
console.log(`wrote ${path.relative(ROOT, OUT)}: ${d.nx} x ${d.nz} cells of ${d.cell} m (${cells} walkable), ${d.seats.length} seats, ${d.anchors.length} anchors, top speed ${d.jog} m/s`);
