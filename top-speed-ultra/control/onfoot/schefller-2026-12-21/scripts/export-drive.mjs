// node export-drive.mjs <out.json> <x> <z> [tiles=25]: the district's street tiles round a point, as triangles
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const { build } = createRequire(path.join(ROOT, 'package.json'))('esbuild');
const r = await build({ stdin: { contents: `export {District} from './src/game/anaheim/District';`, resolveDir: ROOT }, format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }] });
const { District } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
const [out, x, z, n] = process.argv.slice(2);
const city = new District(); city.stream(+x, +z, +(n ?? 25));
const tris = [];
for (const m of city.active.values()) {
  const g = m.geometry, a = g.attributes, idx = g.index.array, p = a.position.array, c = a.color, pv = a.paving.array, l = a.streetLamp.array;
  const e = m.matrixWorld?.elements; const ox = m.position.x, oy = m.position.y, oz = m.position.z;
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i], idx[i + 1], idx[i + 2]];
    tris.push([...v.flatMap((k) => [Math.round((p[k * 3] + ox) * 100) / 100, Math.round((p[k * 3 + 1] + oy) * 100) / 100, Math.round((p[k * 3 + 2] + oz) * 100) / 100]),
      Math.round(c.getX(v[0]) * 255), Math.round(c.getY(v[0]) * 255), Math.round(c.getZ(v[0]) * 255), Math.max(l[v[0]], l[v[1]], l[v[2]]), pv[v[0] * 2]]);
  }
}
await writeFile(out, JSON.stringify(tris)); console.log(tris.length, 'triangles', city.active.size, 'tiles');
