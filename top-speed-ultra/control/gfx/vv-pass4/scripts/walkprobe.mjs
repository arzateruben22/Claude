// the bar test's door walk (tests/sportsbar.mjs 'vv: the walk from the host stand...'), HD Sat 15:00 at 640x360:
// the near-black share at each read within 2 m of a door, and screenshots of the darkest reads
//   node walkprobe.mjs --page=<sportsbar.html> --out=<dir> [--extra=<js run after boot>]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire('/home/user/Claude/.claude/worktrees/agent-a790fe6ebaae51b4e/top-speed-ultra/')('playwright');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('page', '')), OUT = path.resolve(arg('out', '.')), EXTRA = arg('extra', '');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
await page.goto(pathToFileURL(PAGE).href + '?quality=high&day=Sat&hour=15&hint=0');
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
if (EXTRA) await page.evaluate(EXTRA);
await page.setViewportSize({ width: 640, height: 360 });
const fr = async (n) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { polling: 100 }); };
await fr(2);
const b = await page.evaluate("window.__onfoot.walkBegin({ view: 'third' })");
console.log('begin', b.walking, b.state);
const steps = [];
for (let i = 0; i < 400; i++) {
  const prev = steps[steps.length - 1], n = prev && prev.doorD < 2.2 ? 1 : 6;
  const r = await page.evaluate(`window.__onfoot.walkStep(${n})`); steps.push(r);
  if (i === Number(arg('shotAt', '-1')) || r.doorD < 2 && r.read.black > 0.08 && i % 3 === 0) await page.screenshot({ path: path.join(OUT, `w${String(i).padStart(3, '0')}.png`) });
  if (i === Number(arg('pickAt', '-1'))) for (const pt of [[0.03, 0.15], [0.06, 0.3], [0.1, 0.45], [0.06, 0.55], [0.97, 0.5], [0.97, 0.8]]) console.log('pick', pt, JSON.stringify(await page.evaluate(`window.__onfoot.debug({ pick: ${JSON.stringify(pt)} })`))?.slice(0, 400));
  if (!r.walking || r.state === 'outside' && r.doorD > 4) break;
}
const atDoor = steps.map((s, i) => ({ i, black: +s.read.black.toFixed(3), mean: +s.read.mean.toFixed(1), u: s.u, v: s.v, doorD: +s.doorD.toFixed(2), state: s.state })).filter((s) => s.doorD < 2);
atDoor.sort((a, b) => b.black - a.black);
console.log('door reads', atDoor.length, 'max black', atDoor[0]?.black);
console.log(JSON.stringify(atDoor.slice(0, 6)));
await browser.close();
