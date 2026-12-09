// probe: one page, HD noon, a camera; print the sun map's casters and run JS snippets, screenshot after each
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire('/home/user/Claude/.claude/worktrees/agent-a790fe6ebaae51b4e/top-speed-ultra/')('playwright');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('page', '')), OUT = path.resolve(arg('out', '.'));
const q = arg('q', 'hd'), hour = Number(arg('hour', '12'));
const size = arg('size', '390x844').split('x').map(Number);
const steps = arg('stepsFile', '') ? JSON.parse((await import('node:fs')).readFileSync(arg('stepsFile', ''), 'utf8')) : JSON.parse(arg('steps', '[]'));   // [[name, js], ...]
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
await page.goto(pathToFileURL(PAGE).href + `?quality=${q}&ultra=1&day=Sat&hour=12&hint=0`);
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
await page.evaluate('window.__onfoot.setWeek(43)'); await page.evaluate('window.__onfoot.seed(1)');
await page.evaluate(`window.__onfoot.setClock('Sat', ${hour})`); await page.evaluate('window.__onfoot.fastForward(1)'); await page.evaluate('window.__onfoot.buildAll()');
for (const [name, js] of steps) {
  const r = await page.evaluate(js);
  await page.evaluate(`window.__onfoot.setClock('Sat', ${hour})`);
  const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + 2, { polling: 200 });
  if (name) await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log(name || '-', JSON.stringify(r)?.slice(0, 1500));
}
await browser.close();
