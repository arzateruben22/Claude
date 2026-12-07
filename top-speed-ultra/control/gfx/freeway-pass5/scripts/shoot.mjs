// Freeway pass 5's frames: pass 4's shoot.mjs, with the range by day from the horizon camera (sky-day and
// sky-day-sideways on Retro and standard, ultra-horizon-day and its sideways twin on Ultra), and a road with no street
// lamps at night (dark-night, ultra-dark-night: the CA-241 North connector, lampscan.mjs).
// Pass 4's note: pass 3's shoot.mjs (the same cameras as passes 1-3), on any build (a frozen copy), with
// sideways Ultra frames, the seat at night on Ultra, a choice of car, and the AO pass's own cost on Ultra.
//   node control/gfx/freeway-pass5/scripts/shoot.mjs <game.html> <outdir> <tag> <look=retro|std|ultra> <item,item,...> [car] [ao]
// car: a car id (rossini-gt by default; oc-hyper, rossini-scarlatta, ...): the frame is named <tag>-<item>.png for the
// GT, <tag>-<item>@<car>.png for another. ao: on Ultra, after each frame, the same frame again with the AO pass off, so
// its own calls and triangles are the difference (aoCalls, aoTris in stats.json).
import { open, close, start, pose, stats, frames } from './lib.mjs';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, look = 'retro', only = '', car = 'rossini-gt', aoArg = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SPOT = {
  straight: { label: 'I-405 North', s: 1150, lane: 2, v: 31 }, overpass: { label: 'I-405 North', s: 1890, lane: 2, v: 31 },
  signs: { label: 'I-405 North', s: 2860, lane: 3, v: 31 }, signs100: { label: 'I-405 North', s: 2820, lane: 3, v: 31 }, signsNear: { label: 'I-405 North', s: 2880, lane: 3, v: 31 },
  interchange: { label: 'I-405 North', s: 3150, lane: 3, v: 31 },
  wall: { label: 'I-405 North', s: 11500, lane: 4, v: 31 }, traffic: { label: 'I-405 North', s: 20100, lane: 2, v: 27, density: 'heavy' },
  horizon: { label: 'I-405 North', s: 31800, lane: 2, v: 31 }, barrier: { label: 'I-405 North', s: 1150, lane: 0, v: 31 },
  // (pass 3) the first exit ramp off the I-405 North past 3,000 m, 120 m down it
  ramp: { label: 'I-405 North', s: 120, lane: 0, v: 24, ramp: 3000 },
  // (pass 5) the CA-241 North connector (path 638, 4 km), no street lamp within 300 m of it anywhere (lampscan.mjs)
  dark: { pathId: 638, s: 2000, lane: 0, v: 27 },
};
// item: [landscape, spot, camera, hour, weather]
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
  // pass 3's audit
  'traffic-day': [0, 'traffic', 'chase', 'day'], 'traffic-day-sideways': [1, 'traffic', 'chase', 'day'], 'ramp': [0, 'ramp', 'chase', 'day'], 'ramp-sideways': [1, 'ramp', 'chase', 'day'],
  'rain': [0, 'straight', 'chase', 'day', 'rain'], 'fog': [0, 'straight', 'chase', 'day', 'fog'], 'rain-sideways': [1, 'traffic', 'chase', 'day', 'rain'], 'night-rain': [0, 'traffic', 'chase', 'night', 'rain'],
  'wall-upright': [0, 'wall', 'chase', 'day'], 'night-traffic-sideways': [1, 'traffic', 'chase', 'night'],
  // (pass 4) sunset sideways at the wall and the ramp, the seat by night sideways
  'wall-sunset': [1, 'wall', 'chase', 'sunset'], 'ramp-sunset': [1, 'ramp', 'chase', 'sunset'], 'night-seat-sideways': [1, 'traffic', 'cockpit', 'night'],
  // Ultra (pass 2's and 3's, and pass 4's sideways and seat frames)
  'ultra-day': [0, 'straight', 'chase', 'day'], 'ultra-sunset': [0, 'horizon', 'chase', 'sunset'], 'ultra-night': [0, 'traffic', 'chase', 'night'], 'ultra-signs-night': [1, 'signs100', 'chase', 'night'],
  'ultra-day-sideways': [1, 'straight', 'chase', 'day'], 'ultra-sunset-sideways': [1, 'horizon', 'chase', 'sunset'], 'ultra-traffic-day': [0, 'traffic', 'chase', 'day'],
  'ultra-night-seat': [0, 'traffic', 'cockpit', 'night'], 'ultra-night-seat-sideways': [1, 'traffic', 'cockpit', 'night'], 'ultra-night-sideways': [1, 'traffic', 'chase', 'night'],
  'ultra-seat-day': [0, 'traffic', 'cockpit', 'day'], 'ultra-wall': [1, 'wall', 'chase', 'day'], 'ultra-ramp-sideways': [1, 'ramp', 'chase', 'day'],
  'ultra-night-wall': [1, 'wall', 'chase', 'night'], 'ultra-wall-sunset': [1, 'wall', 'chase', 'sunset'],
  // (pass 5) the range by day from the horizon camera
  'sky-day': [0, 'horizon', 'chase', 'day'], 'sky-day-sideways': [1, 'horizon', 'chase', 'day'],
  'ultra-horizon-day': [0, 'horizon', 'chase', 'day'], 'ultra-horizon-day-sideways': [1, 'horizon', 'chase', 'day'],
  // (pass 5) a road with no street lamps at night
  'dark-night': [0, 'dark', 'chase', 'night'], 'ultra-dark-night': [0, 'dark', 'chase', 'night'], 'ultra-dark-night-sideways': [1, 'dark', 'chase', 'night'],
};
const list = only.split(',').filter(Boolean).map((k) => { if (!ITEMS[k]) throw new Error('no item ' + k); return [k, ...ITEMS[k]]; });
const settings = look === 'ultra' ? { quality: 'ultra', style: 'standard', adaptive: false } : look === 'std' ? { quality: 'low', style: 'standard' } : { quality: 'low', style: 'retro' };
const prefix = look === 'std' ? 'std-' : '';
const suffix = car === 'rossini-gt' ? '' : '@' + car;
const ao = aoArg === 'ao' && look === 'ultra';
const log = [];
const groups = look === 'ultra' ? [list] : [0, 1].map((l) => list.filter((x) => x[1] === l));
for (const mine of groups) {
  if (!mine.length) continue;
  let land = mine[0][1];
  const T0 = Date.now();
  const { page, errors } = await open({ landscape: !!land, settings: { ...settings, time: mine[0][4], weather: mine[0][5] ?? 'clear' }, game });
  await start(page, car);
  console.log(tag, look, 'booted', Math.round((Date.now() - T0) / 1000) + ' s');
  for (const [item, l, spot, cam, time, weather = 'clear'] of mine) {
    const t0 = Date.now();
    if (l !== land) { land = l; await page.setViewportSize(l ? { width: 844, height: 390 } : { width: 390, height: 844 }); await frames(page, 2); }
    // (pass 4: Ultra's hour snapped too, and its environment map made at once: pass 3 eased it there, so a night frame
    // after a sunset one could light the scene with a map made on the way, and item 1 is that map)
    await pose(page, { ...SPOT[spot], density: SPOT[spot].density ?? 'moderate', cam, time, weather, snap: true });
    await frames(page, look === 'ultra' ? 3 : 8);
    await page.screenshot({ path: path.join(out, `${tag}-${prefix}${item}${suffix}.png`), timeout: 900000 });
    const st = await stats(page);
    if (ao) {
      // the same frame with the AO pass off (the world is held: paused), then on again
      await page.evaluate(() => { window.__game.gtao.enabled = false; });
      await frames(page, 3);
      const off = await stats(page);
      await page.evaluate(() => { window.__game.gtao.enabled = true; });
      await frames(page, 2);
      st.aoCalls = st.calls - off.calls; st.aoTris = st.tris - off.tris; st.offCalls = off.calls; st.offTris = off.tris;
    }
    log.push({ item: prefix + item + suffix, tag, look, car, ...st }); console.log(tag, prefix + item + suffix, JSON.stringify(st), Math.round((Date.now() - t0) / 1000) + ' s');
  }
  if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
  await page.context().close();
}
const lf = path.join(out, 'stats.json'), prev = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : [];
writeFileSync(lf, JSON.stringify([...prev.filter((p) => !log.some((l) => l.item === p.item && l.tag === p.tag)), ...log], null, 1));
await close();
