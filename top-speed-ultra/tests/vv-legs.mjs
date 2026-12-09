// Your walk cycle at Vega & Vinnie's in third person on a phone (owner, 2026-12-09: "Fix the weird leg movement";
// owner-refs/images/vv-legs-passport-2026-12-09/phone-back-door-legs-passport.png). On a 390x844 page at Low and HD,
// outside by the back door (the owner's shot), and inside by the east TVs (the faster pace inside), the page's loop held: the stick held forward (a full push: a jog
// outside, as the phone's stick gives) and at three quarters (a walk), and held to the side (the body walks across the
// view: the stride seen side on). A frame every 4 sim steps (1/15 s), each step's leg joints logged.
// Writes tests/out/vv-legs/<tag>-<quality>-<gait>-<k>.png, strips <tag>-<quality>-<gait>.jpg (via python) and
// <tag>.json (the joints, for tests/sportsbar.mjs's walk-cycle numbers).
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-legs.mjs --tag=after [--page=<html>]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const TAG = arg('tag', 'after'), PAGE = arg('page', path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html'));
const QUALS = arg('q', 'low,high').split(','), OUT = path.join(ROOT, 'tests', 'out', 'vv-legs');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const H = (page, js) => page.evaluate(js);
// (2026-12-09) brisk: inside by the east TVs, the stick at its edge (Faster inside on: 2.2 m/s)
const GAITS = [['jog', { x: 0, y: 1 }], ['walk', { x: 0, y: 0.8 }], ['side', { x: 0.8, y: 0 }], ['brisk', { x: 0, y: 1 }, 'tv-east']];
const log = { tag: TAG, page: PAGE, runs: {} };
for (const q of QUALS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(1200000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(PAGE).href + `?quality=${q}&day=Sun&hour=12.5&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 1200000, polling: 500 });
  for (const [gait, stick, pose = 'backdoor'] of GAITS) {
    await H(page, `window.__onfoot.pose('${pose}')`);
    await H(page, "window.__onfoot.setClock('Sun', 12.5)");          // (a pose sets Saturday 9 PM; the owner's shot is Sunday 12:30)
    await H(page, 'window.__onfoot.freeze(true)');
    await H(page, "window.__onfoot.view('third')");
    // (the side gait: the stick's right turns the body across the view while the camera keeps its look: side on)
    await H(page, `window.__onfoot.walkStep(1, { read: false })`);
    const steps = [], files = [];
    // 0.75 s to get going, then 12 frames 4 steps apart (0.8 s: a stride and a bit), a stop, and the idle after it
    for (let i = 0; i < 45; i++) { await H(page, `window.__onfoot.walkStep(1, { read: false, stick: ${JSON.stringify(stick)} })`); steps.push(await H(page, 'window.__onfoot.avatarLegs()')); }
    for (let k = 0; k < 12; k++) {
      for (let i = 0; i < 4; i++) { await H(page, `window.__onfoot.walkStep(1, { read: false, stick: ${JSON.stringify(stick)} })`); steps.push(await H(page, 'window.__onfoot.avatarLegs()')); }
      const f = `${TAG}-${q}-${gait}-${String(k).padStart(2, '0')}.png`; await page.screenshot({ path: path.join(OUT, f) }); files.push(f);
    }
    for (let i = 0; i < 60; i++) { await H(page, `window.__onfoot.walkStep(1, { read: false })`); steps.push(await H(page, 'window.__onfoot.avatarLegs()')); }
    const f = `${TAG}-${q}-${gait}-stop.png`; await page.screenshot({ path: path.join(OUT, f) }); files.push(f);
    // the slow phone: 4 sim steps a frame (15 fps), the avatar updated once a frame
    const slow = [];
    for (let i = 0; i < 30; i++) { await H(page, `window.__onfoot.walkStep(4, { read: false, batch: true, stick: ${JSON.stringify(stick)} })`); slow.push(await H(page, 'window.__onfoot.avatarLegs()')); }
    log.runs[`${q}-${gait}`] = { files, steps, slow };
    console.log(q, gait, files.length, 'frames');
  }
  log.errors = [...(log.errors ?? []), ...errors];
  await ctx.close();
}
writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(log));
await browser.close();
try { console.log(execFileSync('python3', [path.join(ROOT, 'tests', 'vv-legs-strips.py'), TAG], { encoding: 'utf8' })); } catch (e) { console.log('strips:', String(e).slice(0, 300)); }
console.log(log.errors?.length ? 'errors: ' + log.errors.join(' | ') : 'no page errors');
