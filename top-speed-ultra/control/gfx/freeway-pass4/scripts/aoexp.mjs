// Freeway pass 4, item 3: what Ultra's AO normal pass costs and what it may leave out. On one build (with item 3's
// Game.aoFar and Game.aoTrafficNear), each frame is shot at several reaches, then again with the AO pass off, so the
// pass's own draw calls and triangles are the difference; reach "all" (1e9) draws everything, as before item 3.
//   node control/gfx/freeway-pass4/scripts/aoexp.mjs <game.html> <outdir> <tag> <item,...> [far/near,...]
// writes <tag>-<item>-ao<far>.png (aoall, then aoallb for the repeat) and aoexp-<tag>.json
import { open, close, start, pose, stats, frames } from './lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, only, reaches = '1e9/1e9,300/60,200/60,150/60,100/40,1e9/1e9'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SPOT = {
  straight: { label: 'I-405 North', s: 1150, lane: 2, v: 31 }, traffic: { label: 'I-405 North', s: 20100, lane: 2, v: 27, density: 'heavy' },
  interchange: { label: 'I-405 North', s: 3150, lane: 3, v: 31 }, wall: { label: 'I-405 North', s: 11500, lane: 4, v: 31 },
};
const ITEMS = {
  'ultra-day': [0, 'straight', 'chase', 'day'], 'ultra-traffic-day': [0, 'traffic', 'chase', 'day'], 'ultra-day-sideways': [1, 'straight', 'chase', 'day'],
  'ultra-interchange': [1, 'interchange', 'chase', 'day'], 'ultra-night': [0, 'traffic', 'chase', 'night'], 'ultra-seat-day': [0, 'traffic', 'cockpit', 'day'],
};
const list = only.split(',').map((k) => [k, ...ITEMS[k]]);
const { page } = await open({ landscape: !!list[0][1], settings: { quality: 'ultra', style: 'standard', adaptive: false, time: list[0][4] }, game });
await start(page);
const rows = [];
let land = list[0][1];
for (const [item, l, spot, cam, time] of list) {
  if (l !== land) { land = l; await page.setViewportSize(l ? { width: 844, height: 390 } : { width: 390, height: 844 }); await frames(page, 2); }
  await pose(page, { ...SPOT[spot], density: SPOT[spot].density ?? 'moderate', cam, time, snap: true });
  const seen = new Set();
  for (const r of reaches.split(',')) {
    const [far, near] = r.split('/').map(Number);
    await page.evaluate(({ far, near }) => { const g = window.__game; g.aoFar = far; g.aoTrafficNear = near; }, { far, near });
    await frames(page, 3);
    // (the last "all" again: the same frame twice, the film grain's and the AO noise's own difference, as a floor)
    let key = far >= 1e8 ? 'all' : String(far); if (seen.has(key)) key += 'b'; seen.add(key);
    const name = `${tag}-${item}-ao${key}.png`;
    await page.screenshot({ path: path.join(out, name), timeout: 900000 });
    const on = await stats(page);
    await page.evaluate(() => { window.__game.gtao.enabled = false; });
    await frames(page, 3);
    const off = await stats(page);
    await page.evaluate(() => { window.__game.gtao.enabled = true; });
    const row = { item, tag, far, near, calls: on.calls, tris: on.tris, aoCalls: on.calls - off.calls, aoTris: on.tris - off.tris, offCalls: off.calls, offTris: off.tris, file: name };
    rows.push(row); console.log(JSON.stringify(row));
  }
}
writeFileSync(path.join(out, `aoexp-${tag}.json`), JSON.stringify(rows, null, 1));
await close();
