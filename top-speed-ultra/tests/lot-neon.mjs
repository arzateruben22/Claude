// The neon in the two parking lots (src/game/lotNeon.ts): the drive's lot and the walking page's are one kit at one
// place, one draw each, with no picture of its own, and it is out by day and lit by night.
//   node tests/lot-neon.mjs [built.html]
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'lot-neon-')), out = join(dir, 'k.mjs');
let bad = 0;
const check = (ok, name, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`); if (!ok) bad++; };
try {
  await build({ stdin: { contents: "export * from './src/game/lotNeon.ts'; export { COURT_CARS } from './src/game/anaheim/VenueLots.ts';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.json': 'json', '.png': 'dataurl', '.webp': 'dataurl', '.jpg': 'dataurl' } });
  const K = await import(pathToFileURL(out).href);
  for (const site of ['stoppage', 'lot57']) {
    const p = K.lotPlan(site), bare = K.lotPlan(site, false), a = K.buildLotNeon(site, false), b = K.buildLotNeon(site, true);
    check(p.lights.length > 0 && p.lights.length <= K.LOT_LIGHTS, `${site} lights`, `${p.lights.length} of ${K.LOT_LIGHTS}`);
    check(JSON.stringify([p.tubes, p.lights]) === JSON.stringify([bare.tubes, bare.lights]), `${site} same lines with and without the drive's parked cars`, `${p.tubes.length} tubes`);
    const drive = K.lotPlan(site, true, true), more = drive.tubes.filter((t) => !p.tubes.some((u) => JSON.stringify(u) === JSON.stringify(t)));
    check(JSON.stringify([drive.lights, drive.sheets]) === JSON.stringify([p.lights, p.sheets]) && more.length === drive.tubes.length - p.tubes.length && more.every((t) => t.c === 0xf3e2c0),
      `${site} the drive's lot is the walk's`, `and ${more.length} strokes of the name that on foot is painted`);
    check(p.sheets.length - bare.sheets.length >= 4 * K.COURT_CARS[site].length, `${site} every parked car takes the light`, `${p.sheets.length - bare.sheets.length} panels on ${K.COURT_CARS[site].length} cars`);
    const tris = (m) => m.geometry.index.count / 3, texs = (m) => Object.values(m.material.uniforms ?? {}).filter((u) => u.value?.isTexture).length;
    check(!Array.isArray(a.material) && tris(a) < 1500 && tris(a) === tris(b), `${site} one draw`, `${tris(a)} triangles, Ultra and Retro alike`);
    check(texs(a) === 0, `${site} no picture of its own`, `${texs(a)}`);
    const nums = [...p.tubes.flatMap((t) => [...t.a, ...t.b]), ...p.lights.flatMap((t) => [...t.a, ...t.b]), ...p.sheets.flatMap((s) => s.pts.flat())];
    check(nums.every(Number.isFinite), `${site} every corner is a number`, `${nums.length}`);
    // nothing lies in the way: whatever isn't on a building, a post or a fence is flat on the ground or a kerb
    const low = p.tubes.filter((t) => t.flat && Math.max(t.a[1], t.b[1]) > 0.2);
    check(!low.length, `${site} lines in the ground are flush`, `${low.length} stand proud`);
  }
  check(K.lotLevel(0) > 0.9 && K.lotLevel(1) < 0.35, 'lit by night, quiet by day', `${K.lotLevel(0)} at night, ${K.lotLevel(1)} at noon`);
} finally { rmSync(dir, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
