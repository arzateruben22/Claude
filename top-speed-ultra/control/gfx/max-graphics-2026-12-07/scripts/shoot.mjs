// The max-graphics pass: frames across the whole network and all six cars, from a frozen build, by a job list.
// Freeway pass 4's library (the same phone contexts, placement and counts), with the road, the place, the car, the
// camera, the hour and the weather per frame.
//   node control/gfx/max-graphics-2026-12-07/scripts/shoot.mjs <game.html> <outdir> <tag> <jobs.json> [session,session,...]
// jobs.json: { "<session>": { "look": "retro|std|ultra", "landscape": 0|1, "frames": [ { "name", "label", "s", "lane",
//   "v", "cam", "time", "weather", "car", "density", "traffic" }, ... ] }, ... }
// A frame is saved as <outdir>/<tag>-<session>-<name>.png; the counts go to <outdir>/stats-<tag>.json.
import { open, close, start, pose, stats, frames } from '../../freeway-pass4/scripts/lib.mjs';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, jobsFile, only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const pick = only.split(',').filter(Boolean);
const LOOK = { ultra: { quality: 'ultra', style: 'standard', adaptive: false }, std: { quality: 'low', style: 'standard' }, retro: { quality: 'low', style: 'retro' } };
const lf = path.join(out, `stats-${tag}.json`);
const log = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : [];
for (const [sess, job] of Object.entries(jobs)) {
  if (pick.length && !pick.includes(sess)) continue;
  const T0 = Date.now(), f0 = job.frames[0];
  const { page, errors } = await open({ landscape: !!job.landscape, settings: { ...LOOK[job.look], time: f0.time ?? 'day', weather: f0.weather ?? 'clear', owner: true, packTest: true }, game });
  let car = f0.car ?? 'rossini-gt';
  await start(page, car);
  console.log(tag, sess, 'booted', Math.round((Date.now() - T0) / 1000) + ' s');
  for (const f of job.frames) {
    const t0 = Date.now(), file = path.join(out, `${tag}-${sess}-${f.name}.png`);
    if (existsSync(file) && !process.env.RESHOOT) continue;
    try {
      const want = f.car ?? 'rossini-gt';
      if (want !== car) { car = want; await page.evaluate((id) => { const g = window.__game; g.ownerPick = id; g.profile.choose(id); g.applyCarChoice(); }, car); await frames(page, 3); }
      await pose(page, { label: f.label ?? 'I-405 North', s: f.s ?? 1150, lane: f.lane ?? 2, v: f.v ?? 31, cam: f.cam ?? 'chase', time: f.time ?? 'day', weather: f.weather ?? 'clear', density: f.density ?? 'moderate', traffic: f.traffic ?? 'seed', snap: true });
      await frames(page, job.look === 'ultra' ? 3 : 8);
      await page.screenshot({ path: file, timeout: 900000 });
      const st = await stats(page);
      const row = { item: `${sess}-${f.name}`, tag, look: job.look, car, ...st };
      // (read again before each write: two sessions of one build can be shooting at once)
      const now = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : log;
      const i = now.findIndex((l) => l.item === row.item && l.tag === tag); if (i >= 0) now[i] = row; else now.push(row);
      writeFileSync(lf, JSON.stringify(now, null, 1));
      console.log(tag, row.item, st.calls, st.tris, Math.round((Date.now() - t0) / 1000) + ' s');
    } catch (e) { console.log(tag, sess, f.name, 'FAILED', String(e).slice(0, 200)); }
  }
  if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
  await page.context().close();
}
await close();
