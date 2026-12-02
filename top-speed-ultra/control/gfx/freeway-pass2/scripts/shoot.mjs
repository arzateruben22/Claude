// Freeway pass 2's frames: the same cameras as pass 1's pairs.mjs (and its audit), on any build (a frozen copy).
//   node control/gfx/freeway-pass2/scripts/shoot.mjs <game.html> <outdir> <tag> <look=retro|std|ultra> <item,item,...>
// The sheet: python3 control/gfx/freeway-pass2/scripts/sheet.py <dir of before-/after- PNGs> <out.jpg> spec.json
import { open, close, start, pose, stats, frames } from './lib.mjs';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, look = 'retro', only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SPOT = {
  straight: { label: 'I-405 North', s: 1150, lane: 2, v: 31 }, overpass: { label: 'I-405 North', s: 1890, lane: 2, v: 31 },
  signs: { label: 'I-405 North', s: 2860, lane: 3, v: 31 }, signs100: { label: 'I-405 North', s: 2820, lane: 3, v: 31 }, signsNear: { label: 'I-405 North', s: 2880, lane: 3, v: 31 },
  interchange: { label: 'I-405 North', s: 3150, lane: 3, v: 31 },
  wall: { label: 'I-405 North', s: 11500, lane: 4, v: 31 }, traffic: { label: 'I-405 North', s: 20100, lane: 2, v: 27, density: 'heavy' },
  horizon: { label: 'I-405 North', s: 31800, lane: 2, v: 31 }, barrier: { label: 'I-405 North', s: 1150, lane: 0, v: 31 },
};
// item: [landscape, spot, camera, hour]
const ITEMS = {
  // pass 1's pairs (Retro Low and standard Low)
  'road-paint': [0, 'straight', 'chase', 'day'], 'road-paint-sideways': [1, 'straight', 'chase', 'day'], barrier: [1, 'barrier', 'chase', 'day'],
  overpass: [0, 'overpass', 'chase', 'day'], interchange: [1, 'interchange', 'chase', 'day'], wall: [1, 'wall', 'chase', 'day'],
  signs: [0, 'signs', 'chase', 'day'], 'seat-day': [0, 'traffic', 'cockpit', 'day'], 'sky-sunset': [0, 'horizon', 'chase', 'sunset'],
  'night-traffic': [0, 'traffic', 'chase', 'night'], 'night-seat': [0, 'traffic', 'cockpit', 'night'], 'night-sideways': [1, 'straight', 'chase', 'night'],
  // pass 2's own (pass 1's audit cameras)
  'night-signs': [0, 'signs100', 'chase', 'night'], 'night-signs-seat': [1, 'signsNear', 'cockpit', 'night'], 'signs-near': [0, 'signsNear', 'chase', 'day'], 'night-signs-near': [0, 'signsNear', 'chase', 'night'], 'signs-seat': [0, 'signs100', 'cockpit', 'day'],
  'night-overpass': [0, 'overpass', 'chase', 'night'], 'night-wall': [1, 'wall', 'chase', 'night'], 'sunrise': [0, 'horizon', 'chase', 'sunrise'],
  'sky-sunset-sideways': [1, 'horizon', 'chase', 'sunset'], 'night-interchange': [1, 'interchange', 'chase', 'night'],
  // Ultra
  'ultra-day': [0, 'straight', 'chase', 'day'], 'ultra-sunset': [0, 'horizon', 'chase', 'sunset'], 'ultra-night': [0, 'traffic', 'chase', 'night'], 'ultra-signs-night': [1, 'signs100', 'chase', 'night'],
};
const list = only.split(',').filter(Boolean).map((k) => { if (!ITEMS[k]) throw new Error('no item ' + k); return [k, ...ITEMS[k]]; });
const settings = look === 'ultra' ? { quality: 'ultra', style: 'standard', adaptive: false } : look === 'std' ? { quality: 'low', style: 'standard' } : { quality: 'low', style: 'retro' };
const prefix = look === 'std' ? 'std-' : '';
const log = [];
const groups = look === 'ultra' ? [list] : [0, 1].map((l) => list.filter((x) => x[1] === l));
for (const mine of groups) {
  if (!mine.length) continue;
  let land = mine[0][1];
  const T0 = Date.now();
  const { page, errors } = await open({ landscape: !!land, settings: { ...settings, time: mine[0][4] }, game });
  await start(page);
  console.log(tag, look, 'booted', Math.round((Date.now() - T0) / 1000) + ' s');
  for (const [item, l, spot, cam, time] of mine) {
    const t0 = Date.now();
    if (l !== land) { land = l; await page.setViewportSize(l ? { width: 844, height: 390 } : { width: 390, height: 844 }); await frames(page, 2); }
    await pose(page, { ...SPOT[spot], density: SPOT[spot].density ?? 'moderate', cam, time, snap: look !== 'ultra' });
    await frames(page, look === 'ultra' ? 3 : 8);
    await page.screenshot({ path: path.join(out, `${tag}-${prefix}${item}.png`), timeout: 900000 });
    const st = await stats(page);
    log.push({ item: prefix + item, tag, look, ...st }); console.log(tag, prefix + item, JSON.stringify(st), Math.round((Date.now() - t0) / 1000) + ' s');
  }
  if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
  await page.context().close();
}
const lf = path.join(out, 'stats.json'), prev = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : [];
writeFileSync(lf, JSON.stringify([...prev.filter((p) => !log.some((l) => l.item === p.item && l.tag === p.tag)), ...log], null, 1));
await close();
