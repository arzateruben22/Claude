// node control/ui/popups-2026-12-21/probe.mjs <game.html> <out dir> <tag>
// A drive at 390x844 and 844x390 (Free Drive, then Pursuit), a burst of game toasts, a frame and the boxes of the drive
// controls and the notices (JSON beside the frames).
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { open, drive, frames, boxes, close } from './lib.mjs';

const [game, out, tag] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const res = {};
try {
  for (const [w, h] of [[390, 844], [844, 390]]) for (const pursuit of [false, true]) {
    const { ctx, page, errors } = await open(game, { w, h });
    await drive(page, pursuit);
    await frames(page, 20);
    await page.evaluate(() => {
      const g = window.__game;
      g.ev.toast('Heat 2 · Keep moving above 75 mph', 'bad');
      g.ev.toast('Near miss +250', 'good');
      g.ev.toast('Level 4', 'good');
      g.ev.toast('Rerouting', 'info');
      g.ev.toast('Hold Pause for the quick menu', 'info');
    });
    await frames(page, 4);
    const name = `${tag}-${w}x${h}-${pursuit ? 'pursuit' : 'free'}`;
    await page.screenshot({ path: path.join(out, name + '.png') });
    res[name] = { ...(await boxes(page)), errors };
    console.log(name, JSON.stringify(res[name]));
    await ctx.close();
  }
} finally { writeFileSync(path.join(out, `${tag}-boxes.json`), JSON.stringify(res, null, 1)); await close(); }
