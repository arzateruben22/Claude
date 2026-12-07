// The max-graphics pass 2: pass 1's shoot.mjs (the same job lists, cameras and counts), with the reflection probe:
// each frame is shot twice from the same page, pose and traffic, the probe off (tag <tag>off: the sky's map on the
// car, as before the pass) and on (tag <tag>on, a whole map made first), and the probe's own cost per step goes in the
// counts (probe: the six faces and the filter: draw calls and triangles; cycleMs: a whole cycle, the best of three, to a pixel read back; mainMs: the main
// view's frame, drawn again and timed the same way). With NOPROBE=1 a frame is shot once as <tag> (a build without the probe,
// or a change the probe has no part in). `ms` is this machine's software renderer, not a phone's.
//   node shoot2.mjs <game.html> <outdir> <tag> <jobs.json> [session,session,...]
// A frame's "eval" (a string of page script, run after the pose with the game as `g`) sets up what the hooks don't.
import { open, close, start, pose, stats, frames } from '../../freeway-pass4/scripts/lib.mjs';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const [game, out, tag, jobsFile, only = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const pick = only.split(',').filter(Boolean);
const LOOK = { ultra: { quality: 'ultra', style: 'standard', adaptive: false }, high: { quality: 'high', style: 'standard', adaptive: false }, std: { quality: 'low', style: 'standard' }, retro: { quality: 'low', style: 'retro' } };
const lf = path.join(out, `stats-${tag}.json`);
const save = (row) => { const now = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : []; const i = now.findIndex((l) => l.item === row.item && l.tag === row.tag); if (i >= 0) now[i] = row; else now.push(row); writeFileSync(lf, JSON.stringify(now, null, 1)); };
const NOPROBE = !!process.env.NOPROBE;
for (const [sess, job] of Object.entries(jobs)) {
  if (pick.length && !pick.includes(sess)) continue;
  const T0 = Date.now(), f0 = job.frames[0];
  const { page, errors } = await open({ landscape: !!job.landscape, dpr: job.dpr ?? 2, settings: { ...LOOK[job.look], time: f0.time ?? 'day', weather: f0.weather ?? 'clear', owner: true, packTest: true }, game });
  let car = f0.car ?? 'rossini-gt';
  await start(page, car);
  console.log(tag, sess, 'booted', Math.round((Date.now() - T0) / 1000) + ' s');
  for (const f of job.frames) {
    const t0 = Date.now(), last = path.join(out, `${tag}${job.modes ? Object.keys(job.modes).pop() : NOPROBE ? '' : 'on'}-${sess}-${f.name}.png`);
    if (existsSync(last) && !process.env.RESHOOT) continue;
    try {
      const want = f.car ?? 'rossini-gt';
      if (want !== car) { car = want; await page.evaluate((id) => { const g = window.__game; g.ownerPick = id; g.profile.choose(id); g.applyCarChoice(); }, car); await frames(page, 3); }
      await pose(page, { label: f.label ?? 'I-405 North', s: f.s ?? 1150, lane: f.lane ?? 2, v: f.v ?? 31, cam: f.cam ?? 'chase', time: f.time ?? 'day', weather: f.weather ?? 'clear', density: f.density ?? 'moderate', traffic: f.traffic ?? 'seed', snap: true });
      if (f.eval) { const r = await page.evaluate(`(() => { const g = window.__game; ${f.eval} })()`); if (r !== undefined) console.log(tag, sess, f.name, 'eval', JSON.stringify(r)); await frames(page, 2); }
      // a job's "modes": { "<suffix>": "<page script, the game as g>" }: the frame once per mode, in order
      const modes = job.modes ?? (NOPROBE ? { '': '' } : { off: 'g.probeOff = true; g.lampsOff = true;', on: 'g.probeOff = false; g.lampsOff = false;' });
      for (const [mode, script] of Object.entries(modes)) {
        if (script) await page.evaluate(`(() => { const g = window.__game; ${script} })()`);
        await frames(page, 3);
        await page.evaluate(() => { const g = window.__game; if (g.probeFlush && !g.probeOff) g.probeFlush(); });
        await frames(page, 3);
        await page.screenshot({ path: path.join(out, `${tag}${mode}-${sess}-${f.name}.png`), timeout: 900000 });
        const st = await stats(page);
        const extra = await page.evaluate(() => {
          const g = window.__game, gl = g.renderer.getContext(), p = g.probe;
          if (!p) return {};
          const lamps = g.roads.lampLightState ?? null;
          // (a one-pixel read-back makes the software renderer finish: gl.finish alone returns at once here)
          const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const time = (fn) => { let best = 1e9; for (let k = 0; k < 3; k++) { sync(); const t = performance.now(); fn(); sync(); best = Math.min(best, performance.now() - t); } return +best.toFixed(1); };
          const mainMs = time(() => g.draw(performance.now(), 0));
          const out = { mainMs, mainCalls: g.perfCalls, mainTris: g.perfTris, probe: null, lamps };
          if (p.stats.on) { const cycleMs = time(() => g.probeFlush()); out.probe = { every: p.stats.every, calls: p.stats.calls, tris: p.stats.tris, cycleMs, mats: p.materialCount }; }
          return out;
        });
        const row = { item: `${sess}-${f.name}`, tag: tag + mode, look: job.look, car, ...st, ...extra };
        save(row);
        console.log(tag + mode, row.item, st.calls, st.tris, JSON.stringify(extra), Math.round((Date.now() - t0) / 1000) + ' s');
      }
    } catch (e) { console.log(tag, sess, f.name, 'FAILED', String(e).slice(0, 300)); }
  }
  if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
  await page.context().close();
}
await close();
