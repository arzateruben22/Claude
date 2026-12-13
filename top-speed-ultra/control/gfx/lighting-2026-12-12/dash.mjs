// Capture the Rossinis' actual canvas textures at full size. Pass a base Git revision
// followed by an optional candidate revision. By default the candidate is the working tree.
import { launch, close } from '../freeway-pass4/scripts/lib.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import assert from 'node:assert/strict';

const [base, candidate] = process.argv.slice(2);
assert(base, 'Supply a base Git revision');
const out = 'tests/out/lighting';
mkdirSync(out, { recursive: true });
try {
  const browser = await launch();
  for (const [tag, rev] of [['before', base], ['after', candidate]]) {
    const contents = rev ? execFileSync('git', ['show', rev + ':top-speed-ultra/src/preview/car-dash.ts'], { encoding: 'utf8' }) : readFileSync('src/preview/car-dash.ts', 'utf8');
    const js = await build({ stdin: { contents, resolveDir: resolve('src/preview'), loader: 'ts' }, bundle: true,
      write: false, format: 'iife', globalName: 'DS' });
    const page = await browser.newPage();
    await page.addScriptTag({ content: js.outputFiles[0].text });
    for (const tier of ['phone', 'high']) {
      const { img, ...stats } = await page.evaluate(q => {
        const d = window.DS.rossiniDash('#e89a3c', q), low = q === 'phone';
        const run = { ...window.DS.dashReadout(), road: 'I-405 North', tripMi: 51, topMph: 175, gear: '5', tcs: false, abs: true, tempF: 67 };
        const c = document.createElement('canvas'), w = d.left.tex.image.width;
        c.width = w * 3; c.height = d.left.tex.image.height;
        const ctx = c.getContext('2d');
        d.left.update(run, low); d.right.update(run, low);
        ctx.drawImage(d.left.tex.image, 0, 0);
        ctx.drawImage(d.right.tex.image, w, 0);
        const unchanged = !d.left.update(run, low) && !d.right.update(run, low);
        d.right.update({ ...run, dest: 'Dana Point', navTo: 'CA-73 South', turn: 'left', nextMi: 0.07, destMi: 2.9 }, low);
        ctx.drawImage(d.right.tex.image, w * 2, 0);
        return { img: c.toDataURL(), unchanged, top: d.left.shown.top, tcs: d.left.shown.tcs, turn: d.right.shown.turn, next: d.right.shown.next };
      }, tier);
      assert.deepEqual(stats, { unchanged: true, top: '175', tcs: 'off', turn: 'left', next: '350 ft' });
      writeFileSync(out + '/' + tag + '-' + tier + '-displays.png', Buffer.from(img.split(',')[1], 'base64'));
      console.log(tag, tier, JSON.stringify(stats));
    }
    await page.close();
  }
} finally { await close(); }
