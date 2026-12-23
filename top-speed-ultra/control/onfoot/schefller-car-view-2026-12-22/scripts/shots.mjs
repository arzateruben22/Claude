// (2026-12-22, the car view: the 2026-12-21 script with the Dupont views, no traffic in the frame and DSF=2 for close looks)
// node shots.mjs <game.html> <outDir> <tag> [views=..] [combos=390x844:low:retro,...] [times=day,night]
import { gpuMemInit } from '../../../../tests/gpu-mem.mjs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const [game, out, tag] = process.argv.slice(2);
const opt = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) ?? `${k}=${d}`).slice(k.length + 1);
// at: a game point; the car goes on the nearest street link there, heading toward `to`; yaw: look offset (rad, + left)
const V = {
  orangewood: { at: [-5040, -8421], to: [-5200, -8421], yaw: -0.5, pitch: 0.12 },
  orangewoodW: { at: [-5200, -8421], to: [-5040, -8421], yaw: 0.55, pitch: 0.12 },
  far: { at: [-4930, -8421], to: [-5200, -8421], yaw: -0.25, pitch: 0.1 },
  freeway: { ramp: [-4360, -8420], main: true, lane: 3, yaw: 1.25, pitch: 0.085 },
  north: { ramp: [-4480, -8200], main: true, lane: 3, yaw: 1.25, pitch: 0.085 },
  bridge: { ramp: [-4393, -8612], main: true, lane: 3, yaw: 1.25, pitch: 0.085 },
  south: { ramp: [-4629, -9244], main: true, road: 'CA-57 South', yaw: -1.25, pitch: 0.085 },
  overpass: { ramp: [-4470, -8880], main: true, road: 'CA-57 South', yaw: -1.3, pitch: 0.085 },
  stadium: { at: [-5040, -8421], to: [-4900, -8421], yaw: 0.9, pitch: 0.1 },
  sign: { at: [-4930, -8421], to: [-5200, -8421], yaw: -0.51, pitch: 0.22, hold: true },
  dupont: { at: [-5068, -8440], to: [-5068, -8640], yaw: 0.62, pitch: 0.13 },
  dupontS: { at: [-5068, -8640], to: [-5068, -8440], yaw: -0.5, pitch: 0.13 },
  dupontA: { at: [-5165, -8575], to: [-5165, -8440], yaw: 1.25, pitch: 0.3 },
  dupontB: { at: [-5165, -8500], to: [-5165, -8440], yaw: 1.25, pitch: 0.3 },
  // the corner sign from about 200, 100 and 50 m, each heading, looking straight ahead
  w200: { cam: 'chase', at: [-4897, -8421], to: [-5200, -8421], yaw: 0, pitch: 0.06 }, w100: { cam: 'chase', at: [-4997, -8421], to: [-5200, -8421], yaw: 0, pitch: 0.08 }, w50: { cam: 'chase', at: [-5047, -8421], to: [-5200, -8421], yaw: -0.12, pitch: 0.12 },
  e200: { cam: 'chase', at: [-5297, -8421], to: [-5000, -8421], yaw: 0, pitch: 0.06 }, e100: { cam: 'chase', at: [-5197, -8421], to: [-5000, -8421], yaw: 0, pitch: 0.08 }, e120: { cam: 'chase', at: [-5217, -8421], to: [-5000, -8421], yaw: 0, pitch: 0.08 }, e75: { cam: 'chase', at: [-5172, -8421], to: [-5000, -8421], yaw: 0.05, pitch: 0.1 }, e50: { cam: 'chase', at: [-5147, -8421], to: [-5000, -8421], yaw: 0.12, pitch: 0.12 },
  corner: { at: [-5010, -8421], to: [-5200, -8421], yaw: -0.42, pitch: 0.12 },
  ramp: { ramp: [-4306, -8379], down: 110, yaw: 0.5, pitch: 0.05 },
  ramp2: { ramp: [-4475, -8378], down: 110, yaw: 0.5, pitch: 0.05 },
};
const START = opt('start', 'Anaheim: Platinum Triangle').replace(/_/g, ' '), CITY = START.startsWith('Anaheim');
const views = opt('views', CITY ? 'orangewood,orangewoodW' : 'freeway').split(','), times = opt('times', 'day,sunset,night').split(',');
const combos = opt('combos', '390x844:low:retro,390x844:ultra:standard,1280x720:low:retro,1280x720:ultra:standard').split(',').map((c) => { const [s, q, st] = c.split(':'); return { w: +s.split('x')[0], h: +s.split('x')[1], q, st }; });
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const stats = {}, errors = [], t0 = Date.now();
for (const c of combos) {
  const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: +(process.env.DSF || 1), isMobile: c.w < 500, hasTouch: c.w < 500 });
  const base = { start: START, quality: c.q, style: c.st, v: 9, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35, qualityChosen: true };
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({v:1, quality:s.quality, scale:1, target:60, skipped:true, at:'2026-12-22', rounds:[]}));
  }, base);
  await ctx.addInitScript(gpuMemInit);
  const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(game).href);
  page.on('console', (m) => { if (m.type() === 'error' && errors.length < 20) errors.push('console: ' + m.text().slice(0, 300)); });
  try { await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 420000 }); }
  catch (e) { console.log('no boot in 7 min', errors.slice(0, 6).join(' | ')); await browser.close(); process.exit(2); }
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction((city) => !window.__game.inAttract && !document.querySelector('.loadbar') && (!city || window.__game.inAnaheim), CITY, { timeout: 1500000, polling: 500 });
  const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1500000, polling: 300 }); };
  for (const time of times) {
    for (const v of views) {
      const place = ({ o, time }) => {
        const g = window.__game;
        if (g.inAnaheim === !!o.main) throw Error('For freeway use start=CA-57_North, for street use an Anaheim start');
        if (g.settings.time !== time) { g.updateSettings({ ...g.settings, time }); g.env.set(g.settings.time, g.settings.weather, true); g.env.flushEnv?.(); }
        if (o.ramp) {
          let near = null;
          for (const m of g.net.mains) if (!o.main || m.label === (o.road || 'CA-57 North')) for (let q = 0; q < m.len; q += 25) { const pt = m.sample(q); const dd = Math.hypot(pt.x - o.ramp[0], pt.z - o.ramp[1]); if (!near || dd < near.dd) near = { dd, m, s: q }; }
          if (!near) throw Error('Missing freeway path');
          let j = null; for (const q of near.m.out) if (q.kind === 'diverge' && !q.to.main && (!j || Math.abs(q.s - near.s) < Math.abs(j.s - near.s))) j = q;
          const path = !o.main && j && Math.abs(j.s - near.s) < 900 ? j.to : near.m, at = path === near.m ? near.s : j.toS + o.down;
          g.setPaused(true);
          g.placeCar(path, at, o.lane ?? 0, 14); if (g.cam !== (o.cam ?? 'hood')) g.setCam(o.cam ?? 'hood', true); g.camBlend = 1;
          // Hold the player's look offset through the capture. On CA-57 the angle
          // depends on the road's tangent, so turn toward the middle of the bowl.
          g.input.freeLook = true;
          if (o.main) {
            const delta = Math.atan2(-4918 - g.phys.x, -8706 - g.phys.z) - g.phys.psi;
            o.yaw = Math.atan2(Math.sin(delta), Math.cos(delta));
          }
          g.input.c.lookYaw = o.yaw; g.input.c.lookPitch = o.pitch; if (g.input.lookTarget) { g.input.lookTarget.yaw = o.yaw; g.input.lookTarget.pitch = o.pitch; g.input.idleLook = -1e6; }
          g.setPaused(false); g.fastForward(0.3, {}, 14); g.stream?.(100);
          g.input.c.lookYaw = o.yaw; g.input.c.lookPitch = o.pitch;
          return { main: near.m.label, yaw:o.yaw, dd: Math.round(near.dd), s: Math.round(near.s), ramp: path !== near.m, exitS: j ? Math.round(j.s) : null, x: Math.round(g.phys.x), z: Math.round(g.phys.z) };
        }
        let best = null;
        for (const l of g.city.graph.links) {
          if (!l) continue; const d = l.data;
          for (let i = 2; i + 1 < d.length; i += 2) { const dd = Math.hypot(d[i] / 10 - o.at[0], d[i + 1] / 10 - o.at[1]); if (!best || dd < best.dd) best = { dd, l, i }; }
        }
        const l = best.l, d = l.data, n = d.length;
        // which way along the link heads toward `to`
        const fwd = Math.hypot(d[n - 2] / 10 - o.to[0], d[n - 1] / 10 - o.to[1]) < Math.hypot(d[2] / 10 - o.to[0], d[3] / 10 - o.to[1]);
        const p = l.path(!fwd);
        let s = 0; for (let i = 4; i <= best.i; i += 2) s += Math.hypot(d[i] - d[i - 2], d[i + 1] - d[i - 1]) / 10;
        const len = p.length ?? p.len ?? 0; if (!fwd && len) s = len - s;
        g.setPaused(true);
        g.placeCar(p, Math.max(2, s), o.lane ?? p.lanes - 1, 8);   // (the kerb lane of its own side: lane 0 of a two-way street is the oncoming kerb)
        if (g.cam !== (o.cam ?? 'hood')) g.setCam(o.cam ?? 'hood', true); g.camBlend = 1; g.input.freeLook = !!o.hold;
        g.stream?.(25);
        g.input.c.lookYaw = o.yaw; g.input.c.lookPitch = o.pitch; if (g.input.lookTarget) { g.input.lookTarget.yaw = o.yaw; g.input.lookTarget.pitch = o.pitch; g.input.idleLook = -1e6; }
        g.setPaused(false); g.fastForward(0.3, {}, 8);
        g.input.c.lookYaw = o.yaw; g.input.c.lookPitch = o.pitch;
        return { link: l.id, label: l.label, dd: Math.round(best.dd), fwd, s: Math.round(s), len: Math.round(len), x: Math.round(g.phys.x), z: Math.round(g.phys.z), twoWay: l.twoWay };
      };
      const info = await page.evaluate(place, { o: V[v], time });
      if (process.env.TRAFFIC !== '1') await page.evaluate(() => window.__game.traffic.clear());
      await frames(3);
      await page.waitForFunction(() => { const g = window.__game, p = g.phys; return !g.roads?.pending || g.roads.pending(p.x, p.z) === 0; }, null, { timeout: 25000, polling: 500 }).catch(() => {});
      // (the car drives on while the tiles stream in: put it back where the view is taken from)
      Object.assign(info, await page.evaluate(place, { o: V[v], time }));
      if (process.env.TRAFFIC !== '1') await page.evaluate(() => window.__game.traffic.clear());
      await frames(2);
      info.shotX = await page.evaluate(() => Math.round(window.__game.phys.x)); info.shotZ = await page.evaluate(() => Math.round(window.__game.phys.z));
      if (V[v].main) {
        await page.waitForFunction(() => !!window.__game.terrain.group.getObjectByName('Orangewood bowl'),null,{timeout:120000,polling:500});
      }
      Object.assign(info,await page.evaluate(() => {
        const g = window.__game, r = g.renderer.info.render, m = window.__gpuMem.snap();
        // On Ultra, renderer.info may already describe only the last fullscreen pass.
        // Keep it for comparisons and include the game's accumulated per-frame totals.
        return {q:g.settings.quality, style:g.settings.style, traffic:g.traffic.cars.length,
          calls:r.calls, tris:r.triangles, frameCalls:g.perfCalls, frameTris:g.perfTris,
          tex:m.tex, total:m.total, peak:m.peak, lost:m.lost};
      }));
      if (info.q !== c.q || info.style !== c.st || info.lost) throw Error(JSON.stringify(info));
      const name = `${tag}-${v}-${time}-${c.w}x${c.h}-${c.q === 'low' ? 'retro' : c.q}.jpg`;
      await page.screenshot({ path: path.join(out, name), quality: 80, timeout: 900000 });
      stats[name] = info; console.log(name, JSON.stringify(info), Math.round((Date.now() - t0) / 1000) + ' s');
    }
  }
  await ctx.close();
}
writeFileSync(path.join(out, `${tag}-drive-stats.json`), JSON.stringify({ errors, stats }, null, 1));
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
if (errors.length) process.exitCode = 1;
