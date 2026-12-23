// The pictures of the cars that ship with the game (src/ui/assets/cars/<id>.webp, listed in src/game/carPictures.ts): each car
// in its default look, 1,200 x 675, drawn by the game's own showroom stage with the full model (Game.drawShipped).
//
//   npm run build && node tools/car-pictures.mjs            every picture
//     node tools/car-pictures.mjs --only=oc_vespera,oc-hyper   some of them
//     node tools/car-pictures.mjs --check                      write nothing, only say how far each is from the car as it is now
//     node tools/car-pictures.mjs path/to/game.html            another build than dist/top-speed-ultra.html
//
// Run it after a change to a car's shape, paint or wheels, to a body (the OC Vespera), or to the stage (src/preview/reveal.ts);
// then build again, so the pages carry the new pictures. tests/menu-cars-hd.mjs (`shipped`) fails while a picture is out of
// date. A picture that has not changed (no further from the car than its own encoding puts it) is left as it is, so a run
// makes no needless diff.
// A new car or body: put any picture there under its id first (the build needs the file), add it to SHIPPED and to
// Game.shippedShow if it is a body, build, then run this for it.
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), DIR = path.join(ROOT, 'src', 'ui', 'assets', 'cars');
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '').split(',').filter(Boolean), check = process.argv.includes('--check');
const QUALITY = 0.9, SAME = 0.00005;   // (WebP at 0.9: as sharp as the live car once a phone scales it to a card, about 50 KB)
if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(600000);
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 500 });
  const ids = (await page.evaluate(() => window.__game.shippedCars)).filter((id) => !only.length || only.includes(id));
  if (only.length && ids.length !== only.length) throw new Error(`not among the game's pictures: ${only.filter((id) => !ids.includes(id)).join(', ')}`);
  let total = 0, wrote = 0;
  for (const id of ids) {
    const file = path.join(DIR, `${id}.webp`), was = existsSync(file) ? readFileSync(file) : null;
    const r = await page.evaluate(async ([id, was, q]) => {
      const cv = await window.__game.drawShipped(id), w = cv.width, h = cv.height, now = cv.getContext('2d').getImageData(0, 0, w, h).data;
      const read = async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return i.naturalWidth === w ? c.getContext('2d').getImageData(0, 0, w, h).data : null; };
      const off = (d) => { if (!d) return 1; let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.abs(d[i] - now[i]) + Math.abs(d[i + 1] - now[i + 1]) + Math.abs(d[i + 2] - now[i + 2]); return s / (w * h * 3 * 255); };
      const url = cv.toDataURL('image/webp', q);
      return { url, off: was ? off(await read(`data:image/webp;base64,${was}`)) : 1, own: off(await read(url)) };
    }, [id, was?.toString('base64') ?? null, QUALITY]);
    const webp = Buffer.from(r.url.split(',')[1], 'base64'), keep = was && (check || r.off < r.own + SAME);
    if (!keep) { writeFileSync(file, webp); wrote++; }
    const size = (keep ? was : webp).length; total += size;
    console.log(`${id}: ${was ? `the one there is ${(r.off * 100).toFixed(2)} % from the car now` : 'new'}; ${keep ? 'kept' : 'written'}, ${(size / 1024).toFixed(1)} KB (encoding alone ${(r.own * 100).toFixed(2)} %)`);
  }
  console.log(`${ids.length} pictures, ${(total / 1024).toFixed(0)} KB, ${(total * 4 / 3 / 1024).toFixed(0)} KB in the single file; ${wrote} written${wrote ? ': build again' : ''}`);
} finally { await browser.close(); }
