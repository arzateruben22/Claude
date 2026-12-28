// The outfits' small pictures for Rewards (src/ultra/thumbs/*.webp): each one worn, from the Wardrobe's own turntable
// (src/ui/castStage.ts), cut to the clothes. Run again when an outfit changes.
//   node tools/outfit-thumbs.mjs [--raw=dir]      (needs python3 with Pillow for the webp files)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { venueBrowser } from '../tests/venue-browser.mjs';
const out = resolve('src/ultra/thumbs'), dir = mkdtempSync(join(tmpdir(), 'fits-'));
mkdirSync(out, { recursive: true });
try {
  await build({ bundle: true, format: 'iife', outfile: join(dir, 'a.js'), loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.css': 'empty' }, define: { 'import.meta.env': '{}' },
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `import {castStage} from './src/ui/castStage'; import {change,defaults,IDS} from './src/ultra/wardrobe/outfits'; import {installUltra} from './src/ultra/bridge';
      installUltra((()=>({owned:[...IDS],equipped:{}})) as any);
      Object.assign(window,{IDS,wear(id:string){const s=castStage(document.querySelector('canvas')!,'high');s.state.hold=0.3;s.show('mateo-reyes',change(defaults(),id as any,'classic'));(window as any).S=s;}});` } });
  writeFileSync(join(dir, 'a.html'), '<!doctype html><meta charset="utf-8"><canvas style="width:600px;height:800px"></canvas><script src="a.js"></script>');
  const browser = await venueBrowser();
  try {
    const p = await browser.newPage({ viewport: { width: 600, height: 800 }, reducedMotion: 'reduce' });
    p.on('pageerror', (e) => console.error(e.message)); p.setDefaultTimeout(240000);
    await p.goto('file://' + join(dir, 'a.html'));
    for (const id of await p.evaluate(() => window.IDS)) {
      await p.evaluate((id) => window.wear(id), id); await p.waitForFunction(() => window.S.state.lod === 0); await p.waitForTimeout(700);
      writeFileSync(join(dir, id + '.png'), Buffer.from((await p.evaluate(() => { const c = document.querySelector('canvas'); return c.toDataURL('image/png'); })).split(',')[1], 'base64'));
      await p.evaluate(() => { window.S.dispose(); const c = document.querySelector('canvas'), n = c.cloneNode(); c.replaceWith(n); });
      // (from the headwear to the hem, sleeves and all; the figure stands in the middle of the frame)
      execFileSync('python3', ['-c', `
import sys
from PIL import Image
i=Image.open(sys.argv[1]).convert('RGBA');w,h=i.size
if len(sys.argv)>3: i.save(sys.argv[3])
a=i.getbbox();t=max(0,a[1]-6);i=i.crop((round(w*.5-w*.41),t,round(w*.5+w*.41),t+round(w*.82)));i.thumbnail((144,144),Image.LANCZOS);i.save(sys.argv[2],quality=68,alpha_quality=80,method=6)`, join(dir, id + '.png'), join(out, id + '.webp'), ...process.argv.filter((a) => a.startsWith('--raw=')).map((a) => join(a.slice(6), id + '.png'))]);
      console.log(id);
    }
  } finally { await browser.close(); }
} finally { rmSync(dir, { recursive: true, force: true }); }
