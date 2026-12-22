// The Ultra sky and water: the clouds never made in one go, a night start ready for its dawn, no jump of the haze on the
// way into Anaheim, and a sea with no jump where its clock starts again.
// node tests/ultra-sky.mjs [game.html] [part of a case's name ...]
import { open, close, start, frames } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const [game = 'dist/top-speed-ultra.html', ...only] = process.argv.slice(2);
const must = (ok, why) => { if (!ok) throw new Error(why); };
const ultra = (time) => ({ game: path.resolve(game), dpr: 1, settings: { quality: 'ultra', style: 'standard', density: 'light', time } });
// every call of the film sky's tick from here on: how many slices of the panorama it drew
const watch = (page) => page.evaluate(() => {
  const f = window.__game.env.film, t = f.tick.bind(f), log = window.__ticks = []; let n = 0;
  const r = window.__game.renderer, draw = r.render.bind(r); r.render = (o, c) => { if (o === f.quad) n++; return draw(o, c); };
  f.tick = (...a) => { n = 0; const out = t(...a); if (n) log.push(n); return out; };
});
const CASES = {
  'clouds are made a few slices at a time, whole before the drive': async () => {
    const { page, errors } = await open(ultra('day')); await watch(page);
    await page.evaluate(() => { window.__game.env.film.bakedCover = -1; });      // (as a first start has it: nothing baked for this sky)
    await start(page);
    const a = await page.evaluate(() => { const f = window.__game.env.film, l = window.__ticks; return { most: Math.max(...l), sum: l.reduce((x, y) => x + y, 0), next: f.next, clouds: f.u.uClouds.value }; });
    must(a.sum >= 64 && a.most <= 4, `slices in one go: ${JSON.stringify(a)}`); must(a.next < 0 && a.clouds === 1, `not whole at the start: ${JSON.stringify(a)}`);
    // back from a walk with the sun lower: nothing in one go either
    const b = await page.evaluate(() => { const g = window.__game, f = g.env.film; window.__ticks.length = 0; f.bakedSun.set(0, -1, 0); g.driveParked = true; g.hold(false); return Math.max(0, ...window.__ticks); });
    must(b <= 1, `back from a walk drew ${b} slices in one go`); must(!errors.length, errors.join(' | '));
    return `${a.sum} slices, at most ${a.most} at once; back from a walk at most ${b}`;
  },
  'a night start has its dawn ready': async () => {
    const { page, errors } = await open(ultra('night')); await start(page);
    const programs = () => page.evaluate(() => { const g = window.__game, f = g.env.film; return { k: f.k, noise: !!f.noise, bake: !!f.bake, ids: g.renderer.info.programs.filter((p) => p.name === 'cloud-bake').map((p) => p.id) }; });
    const a = await programs(); must(a.k === 0, `not night: ${JSON.stringify(a)}`); must(a.noise && a.bake && a.ids.length === 1, `left for the dawn: ${JSON.stringify(a)}`);
    await page.evaluate(() => { const g = window.__game; g.env.set('day', 'clear', true); }); await frames(page, 3);
    const b = await programs(); must(b.k === 1 && b.ids.join() === a.ids.join(), `the dawn compiled again: ${JSON.stringify([a, b])}`); must(!errors.length, errors.join(' | '));
    return 'noise and program made behind the loading screen';
  },
  'the haze has no jump into Anaheim': async () => {
    const { page, errors } = await open(ultra('day')); await start(page);
    const end = JSON.parse(readFileSync(new URL('../src/data/anaheim/drive-exits.json', import.meta.url), 'utf8'))[124][2];
    const rows = await page.evaluate(async (end) => {
      const g = window.__game, r = g.net.paths[124], at = Math.min(r.end, end) - 30, rows = [], next = async (n) => { const t = g.frames + n; while (g.frames < t) await new Promise((o) => setTimeout(o, 10)); };
      g.traffic.clear(); g.placeCar(r, at - 200, 0, 10); g.stream(30); await next(2);
      if (g.approach?.station !== at) return `no approach: ${g.mode} ${g.approach?.station} ${at}`;
      for (let d = 170; d >= 80; d -= 5) { g.placeCar(r, at - d, 0, 10); g.stream(4); await next(2); const f = g.scene.fog; rows.push([d, +g.env.townK.toFixed(3), Math.round(f.near), Math.round(f.far), !!(g.approach?.visible)]); }
      return rows;
    }, end);
    must(Array.isArray(rows), String(rows)); const text = rows.map((x) => x.join(' ')).join(', ');
    must(rows[0][1] === 0 && rows.at(-1)[1] === 1, `not all the way: ${text}`);
    for (let i = 1; i < rows.length; i++) must(Math.abs(rows[i][1] - rows[i - 1][1]) < 0.2 && rows[i][3] <= rows[i - 1][3] + 5, `a jump: ${text}`);
    must(rows.at(-1)[2] <= 116 && rows.at(-1)[3] <= 321, `the haze open in town: ${text}`); must(!errors.length, errors.join(' | '));
    return text;
  },
  'the sea has no jump where its clock starts again': async () => {
    const w = readFileSync(new URL('../src/game/world/water.ts', import.meta.url), 'utf8'), wrap = +readFileSync(new URL('../src/game/Game.ts', import.meta.url), 'utf8').match(/SEA_TIME\.value = this\.time % (\d+)/)[1];
    const v = [...w.matchAll(/uSeaT \* vec2\( (-?[\d.]+), (-?[\d.]+) \)/g)].flatMap((m) => [+m[1], +m[2]]), s = [...w.matchAll(/sin\( uSeaT \* ([\d.]+)/g)].map((m) => +m[1] / (2 * Math.PI));
    must(v.length === 6 && s.length === 1, `read ${v.length} drifts and ${s.length} swells`);
    for (const x of [...v, ...s]) must(Math.abs(x * wrap - Math.round(x * wrap)) < 1e-3, `${x} a second is ${x * wrap} turns in ${wrap} s`);
    return `${v.length} drifts and the swell all whole in ${wrap} s`;
  },
};
let bad = 0;
const names = Object.keys(CASES).filter((n) => !only.length || only.some((o) => n.includes(o)));
for (const n of names) { try { console.log(`ok   ${n}: ${await CASES[n]()}`); } catch (e) { bad++; console.log(`FAIL ${n}: ${String(e.message ?? e).split('\n')[0].slice(0, 900)}`); } await close(); }
console.log(`${names.length - bad} of ${names.length} passed`); process.exit(bad ? 1 : 0);
