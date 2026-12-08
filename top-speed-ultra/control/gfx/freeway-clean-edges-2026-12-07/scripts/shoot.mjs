// The clean-edges pass: frames anywhere on the network (any road by id, ramps too), from a frozen build, by a job list.
//   node shoot.mjs <game.html> <outdir> <tag> <jobs.json> [look=retro|std|ultra] [landscape=0|1] [dpr=2]
// jobs.json: [ { "name", "id" (a road's id) or "label" (a carriageway), "s", "lane", "cam": "chase"|"cockpit"|"ob",
//   "ob": [back, up, side, ahead] }, ... ]. "ob" is a free camera: `back` metres behind the car, `up` over the road,
//   "fromEnd": s is from the road's end (negative). The game turns the car round 30 m before a dead end.
//   `side` to its right, looking at the road `ahead` metres on. No traffic (the survey is of the road).
// A frame is saved as <outdir>/<tag>-<name>.jpg; the counts go to <outdir>/stats-<tag>.json.
import { open, close, start, stats, frames } from '../../freeway-pass4/scripts/lib.mjs';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, jobsFile, look = 'retro', landscape = '1', dpr = '2'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const LOOK = { ultra: { quality: 'ultra', style: 'standard', adaptive: false }, std: { quality: 'low', style: 'standard' }, retro: { quality: 'low', style: 'retro' } };
const lf = path.join(out, `stats-${tag}.json`);
const log = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : [];
const T0 = Date.now();
const { page, errors } = await open({ landscape: landscape === '1', dpr: +dpr, settings: { ...LOOK[look], time: 'day', weather: 'clear', owner: true, packTest: true }, game });
await start(page, 'rossini-gt');
await page.evaluate(() => {
  const g = window.__game, orig = g.updateCamera.bind(g);
  g.updateCamera = (dt) => {
    orig(dt);
    const o = window.__ob;
    if (!o) return;
    const p = g.phys, r = g.car.root.position, dx = r.x - p.x, dz = r.z - p.z;
    g.camera.position.set(o.x + dx, o.y, o.z + dz);
    g.camera.up.set(0, 1, 0); g.camera.lookAt(o.tx + dx, o.ty, o.tz + dz);
    if (g.camera.fov !== 60) { g.camera.fov = 60; g.camera.updateProjectionMatrix(); }
  };
});
console.log(tag, 'booted', Math.round((Date.now() - T0) / 1000) + ' s');
for (const f of jobs) {
  const t0 = Date.now(), file = path.join(out, `${tag}-${f.name}.jpg`);
  if (existsSync(file) && !process.env.RESHOOT) continue;
  try {
    await page.evaluate(({ id, label, s, lane = 1, cam = 'chase', ob, v = 30, fromEnd }) => {
      const g = window.__game, net = g.net;
      const m = id != null ? net.paths.find((p) => p.id === id) : g.findMain(label);
      if (fromEnd) s = m.end + s;
      s = Math.max(8, Math.min(m.end - 8, s));
      g.setPaused(true);
      g.placeCar(m, s - 0.2 * v, Math.min(lane, m.lanes - 1), v); g.apLane = Math.min(lane, m.lanes - 1);
      g.setCam(cam === 'ob' ? 'chase' : cam);
      g.traffic.cars.length = 0;
      g.setPaused(false); g.fastForward(0.2, {}, v); g.setPaused(true);
      g.traffic.cars.length = 0;
      window.__ob = null;
      if (cam === 'ob') {
        const [back, up, side, ahead] = ob, p = g.phys, at = (ds, d) => m.at(Math.max(0, Math.min(m.len, p.s + ds)), d);
        // (behind the car along its heading, not along the road: the road may not go that far back)
        const c = m.at(p.s, 0), fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -Math.cos(c.h), rz = Math.sin(c.h), t = at(ahead, 0);
        window.__ob = { x: c.x - fx * back + rx * side, y: c.y + up, z: c.z - fz * back + rz * side, tx: p.s + ahead > m.len ? c.x + fx * ahead : t.x, ty: p.s + ahead > m.len ? c.y : t.y, tz: p.s + ahead > m.len ? c.z + fz * ahead : t.z };
      }
    }, f);
    await frames(page, 3);
    await page.waitForFunction(() => { const g = window.__game, p = g.phys; return g.roads.pending(p.x, p.z) === 0 && g.terrain.left === 0; }, null, { timeout: 900000, polling: 500 }).catch(() => {});
    await frames(page, look === 'ultra' ? 3 : 5);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86, timeout: 900000 });
    const st = await stats(page);
    const row = { item: f.name, tag, look, ...st };
    const i = log.findIndex((l) => l.item === row.item && l.tag === tag); if (i >= 0) log[i] = row; else log.push(row);
    writeFileSync(lf, JSON.stringify(log, null, 1));
    console.log(tag, row.item, st.calls, st.tris, Math.round((Date.now() - t0) / 1000) + ' s');
  } catch (e) { console.log(tag, f.name, 'FAILED', String(e).slice(0, 300)); }
}
if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
await close();
