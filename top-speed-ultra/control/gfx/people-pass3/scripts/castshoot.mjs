// (people pass 3: pass 2's script; --root=<a game folder> serves another copy of the source, e.g. the frozen starting
// point, so before and after come from the same script)
// (bar-people graphics pass 2) The characters on the cast test page (src/onfoot/test-cast.html, on the on-foot dev
// server), for the reference-versus-render pairs: one character or the eight in a row, at a level of detail and quality,
// in the bar's Low look (&retro=1) or the studio's standard one, through the test page's shots (front, head, yaw<deg>,
// phone<metres>: a phone's portrait camera in the bar).
//   node castshoot.mjs --out=<dir> --tag=<name> [--who=chad,...|--view=eight] [--lod=0] [--quality=high] [--retro=0]
//        [--views=front,head] [--size=600x900] [--dpr=1] [--port=5763] [--extra=<more query, e.g. skin=c98c70&wear=1d1d20>]
// One browser at a time. Writes <out>/<tag>-<who>-<view>.png and prints each page's stats.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const require = createRequire(ROOT + '/');
const A0 = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const SRC = A0.root ? path.resolve(A0.root) : ROOT;
const { chromium } = require('playwright');
const A = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const OUT = path.resolve(A.out ?? '.'), TAG = A.tag ?? 'x', LOD = A.lod ?? '0', Q = A.quality ?? 'high', RETRO = A.retro ?? '0', DPR = Number(A.dpr ?? 1), PORT = A.port ?? '5763';
const VIEWS = (A.views ?? 'front,head').split(','), [W, H] = (A.size ?? '600x900').split('x').map(Number);
const WHO = A.view === 'eight' ? ['eight'] : (A.who ?? 'chad').split(',');
mkdirSync(OUT, { recursive: true });
const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: SRC, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  // --variants=<query>|<query>|...: each variant's frames are tagged -v0, -v1, ... (and a variant 'base' adds nothing)
  const VARS = A.variants ? A.variants.split('|') : [A.extra ?? ''];
  for (const [vi, extra] of VARS.entries()) for (const who of WHO) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
    const page = await ctx.newPage();
    page.setDefaultTimeout(900000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    const qs = who === 'eight' ? `view=eight` : `who=${who}`;
    await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?${qs}&lod=${LOD}&quality=${Q}&retro=${RETRO}${extra && extra !== 'base' ? '&' + extra : ''}`);
    await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000, polling: 500 });
    const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);
    for (const v of VIEWS) {
      const r = await page.evaluate((a) => (a === 'default' ? window.__cast.render() : window.__cast.shot(a)), v);   // ('default': the page's own camera, the row's)
      const file = path.join(OUT, `${TAG}${A.variants ? '-v' + vi : ''}-${who}-${v}.png`);
      await page.screenshot({ path: file });
      console.log(JSON.stringify({ who, view: v, extra, file: path.basename(file), ...r }));
    }
    console.log(JSON.stringify({ who, stats: await page.evaluate(() => window.__cast.stats()), errors }));
    await ctx.close();
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
process.exit(0);
