// Chad's fourth take (owner, 2026-12-21: "Make Chad resemble this more", "Keep him realistic, I want him to stand out"): the
// eight views of the owner's picture, rendered on its grey (test-cast's shot('target0'..'target7')), in one sheet under it.
//   node tests/chad-take4-shoot.mjs [--out=control/onfoot/chad-fans-2026-12-21/take4] [--lod=0] [--name=compare-target] [--game]
// --game (after npm run build): also the character picker at 390 x 844 on the built game, saved as picker-390x844.png
// --who=kate-morgan: someone else in that picker, and none of the eight views
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const OUT = path.join(ROOT, arg('out', 'control/onfoot/chad-fans-2026-12-21/take4')), TMP = path.join(ROOT, 'tests/out/chad-take4'), PORT = '5797';
const REF = 'owner-refs/images/chad-look-2026-12-21/chad-target-head-eight-views.png'; let TARGET = path.join(ROOT, REF);
const who = arg('who', 'chad');
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });
// (a sparse checkout leaves the picture out: take it from git)
if (!existsSync(TARGET)) { TARGET = path.join(TMP, 'target.png'); writeFileSync(TARGET, execFileSync('git', ['show', `HEAD:./${REF}`], { cwd: ROOT, maxBuffer: 1e8 })); }
const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0;
try {
  if (who === 'chad') {
  const page = await browser.newPage({ viewport: { width: 443, height: 443 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(900000); page.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
  await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=chad&lod=${arg('lod', '0')}&quality=high&lit=view&bg=afafb9&exp=${arg('exp', '0.72')}`);
  await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000 });
  const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);
  for (let i = 0; i < 8; i++) { const st = await page.evaluate((a) => window.__cast.shot(a), `target${i}`); await page.screenshot({ path: path.join(TMP, `target${i}.png`) }); if (!i) console.log(JSON.stringify(st), JSON.stringify(await page.evaluate(() => window.__cast.stats()))); }
  await page.close();
  console.log(execFileSync('python3', ['-c', `import sys
from PIL import Image, ImageDraw, ImageFont
t,d,o=sys.argv[1:4]
T=Image.open(t).convert('RGB'); S=Image.new('RGB',(1774,887*2+72),(24,24,28)); D=ImageDraw.Draw(S)
try: F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22)
except Exception: F=ImageFont.load_default()
D.text((14,5),"The owner's picture",font=F,fill=(240,240,240)); S.paste(T,(0,36)); D.text((14,36+887+5),'Chad in the game, fourth take: the same eight views',font=F,fill=(240,240,240))
for i in range(8): S.paste(Image.open(f'{d}/target{i}.png').convert('RGB'),((i%4)*443+(i%4)//3*2,72+887+(i//4)*443))
S.save(o)
# how well each outline matches the picture's: the shared share of the two (the head above the collar), grey left out
import numpy as np
def m(im):
    a=np.asarray(im).astype(int)[:380]; g=a[3,3]; k=np.abs(a-g).max(2)>22; return k
R=[]
for i in range(8):
    x=(i%4)*443+(i%4)//3*2; y=(i//4)*443; h=380 if i<7 else 300
    A=m(T.crop((x,y,x+443,y+443)))[:h-20]; B=m(Image.open(f'{d}/target{i}.png').convert('RGB'))[:h-20]
    R.append(round(float((A&B).sum()/(A|B).sum()),3))
print('outline overlap by view',R)`, TARGET, TMP, path.join(OUT, `${arg('name', 'compare-target')}.png`)]).toString().trim());
  }
  if (process.argv.includes('--game')) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'high', style: 'standard', v: 6, adaptive: false, density: 'none', time: 'day', weather: 'clear', handling: 0.35, character: who, presentation: who === 'chad' ? 'm' : 'f', packTest: true });
    const g = await ctx.newPage(); g.setDefaultTimeout(900000); g.on('pageerror', (e) => { bad++; console.log('pageerror', e.message); });
    await g.goto(pathToFileURL(path.join(ROOT, 'dist/top-speed-ultra.html')).href);
    await g.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
    await g.getByRole('button', { name: 'More', exact: true }).click(); await g.locator('.mp-more .cast-pick-btn').click();
    await g.waitForFunction((id) => window.__castStage?.id === id, who, { timeout: 900000 }); await g.waitForTimeout(4000);
    await g.screenshot({ path: path.join(OUT, 'picker-390x844.png') }); console.log('picker');
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
process.exit(bad ? 1 : 0);
