// (scratch) many shots of a preview page in one browser: node shoot.mjs <outdir> <shots.json>
// each shot: { name, size:[w,h], dpr, call:'__fire', o:{...} }
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const ROOT = '/home/user/Claude/.claude/worktrees/founder/top-speed-ultra', S = '/tmp/claude-0/s/578810119474/scratchpad/founder';
const [out, list, entry = 'src/preview/test-founder.ts'] = process.argv.slice(2);
const shots = JSON.parse(readFileSync(list, 'utf8'));
mkdirSync(out, { recursive: true });
const dir = path.join(S, 'page'); mkdirSync(dir, { recursive: true });
await build({ entryPoints: [path.join(ROOT, entry)], bundle: true, format: 'esm', target: 'es2022', outfile: path.join(dir, 'main.js'), logLevel: 'warning', absWorkingDir: ROOT, loader: { '.json': 'json', '.webp': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl' }, define: { 'import.meta.env': '{}' } });
const js = readFileSync(path.join(dir, 'main.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script type="module">${js}</script></body></html>`);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
console.log('browser pid', browser.process?.()?.pid ?? '?');
try {
  let page = null, dpr = 0;
  for (const s of shots) {
    if (!page || (s.dpr ?? 1) !== dpr) {
      if (page) await page.context().close();
      dpr = s.dpr ?? 1;
      const ctx = await browser.newContext({ viewport: { width: s.size[0], height: s.size[1] }, deviceScaleFactor: dpr }); page = await ctx.newPage();
      page.setDefaultTimeout(600000);
      page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 400)));
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 1500)); });
      await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
      await page.waitForFunction(() => window.__previewReady, null, { timeout: 600000 });
    }
    await page.setViewportSize({ width: s.size[0], height: s.size[1] });
    const t0 = Date.now();
    const r = await page.evaluate(({ call, o }) => window[call](o), { call: s.call ?? '__fire', o: s.o });
    const f = path.join(out, s.name + '.png');
    await page.screenshot({ path: f });
    console.log(s.name, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(r));
  }
} finally { await browser.close(); }
