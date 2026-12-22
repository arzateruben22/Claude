// Chad's look (owner-refs/briefs/chad-fans-2026-12-21.md, Part 1): the frames, from src/onfoot/test-cast.html on the
// on-foot dev server, and the picker's portraits rendered the way the eight were made (94d461f12: test-cast's
// shot('portrait') on the portraits' lighter grey #d5d6dc at exposure 0.7, 320 x 400, WebP: re-rendering today's Chad
// that way matches the shipped chad.webp to a median pixel difference of 1 of 255).
//   node tests/chad-look-shoot.mjs --tag=before|after [--out=control/onfoot/chad-fans-2026-12-21/hair]
//        Chad front, three-quarter, side and back at 1 m and at 4 m (a phone's third-person view, 390 x 844), the head
//        close up (front and three-quarter) and his left wrist, each saved as chad-<view>-<tag>.png (--who=kate-morgan: hers); --lod=1|2 a coarser level;
//        --root=<another checkout's top-speed-ultra> renders that one's Chad (the before)
//   node tests/chad-look-shoot.mjs --portraits=chad[,danny-tran,...] [--write]
//        the portraits as test-cast renders them (tests/out/chad-look/portrait-<id>.png); --write also saves each named one as
//        src/ui/assets/cast/<id>.webp (320 x 400, WebP, as the others)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const tag = arg('tag', 'after'), OUT = path.join(ROOT, arg('out', 'control/onfoot/chad-fans-2026-12-21/hair'));
const portraits = arg('portraits', '').split(',').filter(Boolean), write = process.argv.includes('--write');
const who = arg('who', 'chad');
const TMP = path.join(ROOT, 'tests', 'out', 'chad-look');
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });

const PORT = arg('port', '5793');
const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: arg('root', ROOT), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
async function open(q, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?${q}`);
  await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000 });
  const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);
  return page;
}
try {
  if (portraits.length) {
    for (const id of portraits) {
      const page = await open(`who=${id}&lod=0&quality=high&bg=d5d6dc${arg('pq', '&exp=0.7')}`, 320, 400);
      await page.evaluate(() => window.__cast.shot('portrait'));
      const png = path.join(TMP, `portrait-${id}.png`);
      await page.screenshot({ path: png });
      console.log('portrait', id, png);
      if (write) {
        const dst = path.join(ROOT, `src/ui/assets/cast/${id}.webp`);
        execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "WEBP", quality=80, method=6)', png, dst]);
        console.log('wrote', dst);
      }
      await page.close();
    }
  } else {
    const page = await open(`who=${who}&lod=${arg('lod', '0')}&quality=high&lit=view${process.argv.includes('--staff') ? '&staff=1' : ''}`, 390, 844);
    // (--poses: standing, seated and holding a phone, two angles each, first)
    if (process.argv.includes('--poses')) for (const v of ['stand0', 'stand180', 'sit35', 'sit90', 'hold35', 'hold-60']) { await page.evaluate((a) => window.__cast.shot(a), v); await page.screenshot({ path: path.join(OUT, `${who}-${v}-${tag}.png`) }); console.log(v); }
    // (--walk: a stride, two moments of it, from the side, behind and three-quarters behind, and nothing else)
    if (process.argv.includes('--walk')) for (const step of [3, 6]) for (const [name, deg] of [['side', 90], ['behind', 180], ['quarter', 135]]) { await page.evaluate((a) => window.__cast.shot(a), `walk${step}y${deg}`); await page.screenshot({ path: path.join(OUT, `${who}-walk${step}-${name}-${tag}.png`) }); console.log('walk', step, name); }
    else     for (const d of [1, 4]) for (const [name, deg] of [['front', 0], ['three', 43], ['side', 90], ['back', 180]]) {
      const st = await page.evaluate((a) => window.__cast.shot(a), `at${d}y${deg}`);
      await page.screenshot({ path: path.join(OUT, `${who}-${name}-${d}m-${tag}.png`) });
      console.log(name, d, JSON.stringify(st));
    }
    await page.setViewportSize({ width: 600, height: 600 });
    for (const v of ['head', 'headThree', 'headSide', 'near30', 'near150', 'near-35', 'near180', 'wristL-90', 'wristL-40']) {
      await page.evaluate((a) => window.__cast.shot(a), v);
      await page.screenshot({ path: path.join(OUT, `${who}-${v}-${tag}.png`) });
    }
    console.log(JSON.stringify(await page.evaluate(() => window.__cast.stats())));
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
process.exit(0);
