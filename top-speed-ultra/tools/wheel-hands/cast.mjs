// node tools/wheel-hands/cast.mjs: makes src/onfoot/blocky/wheel-cast-data.ts (where everybody else's bones lie on each rim) from cast.ts. A few minutes: each person's grips in a process of their own, as many at once as the machine has cores (--at-once=n).
//   --own[=id,id]         after a new wheel bake alone (bake.mjs): only which finger each point of the finished hands belongs to, a second's work (the grips do not depend on their points). With names: those people's grips are found again too
//   --check[=file.json]   changes nothing: how far each finished hand is from that person's own anatomy, and how it lies on the rim
import { build } from 'esbuild'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { cpus, tmpdir } from 'node:os'; import { spawn } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), file = path.join(root, 'src/onfoot/blocky/wheel-cast-data.ts'), check = process.argv.find((a) => a.startsWith('--check'));
if (!existsSync(file)) writeFileSync(file, `import type { WheelCast } from './cast-hands';\nexport const WHEEL_CAST = {} as WheelCast;\n`);
const load = async (name) => { const out = path.join(mkdtempSync(path.join(tmpdir(), 'wheel-hands-')), name + '.mjs'); await build({ entryPoints: [path.join(here, 'cast.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error', define: { 'import.meta.env': '{}' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } }); return import(pathToFileURL(out).href); };
const one = process.argv.find((a) => a.startsWith('--grips='))?.slice(8);
if (one) { const b = await load('grips'), out = b.castGrips([one]); writeFileSync(process.argv.find((a) => a.startsWith('--out=')).slice(6), JSON.stringify(out)); process.exit(0); }
const only = process.argv.find((a) => /^--own(=|$)/.test(a)); if (only) { const b = await load('own'), was = JSON.parse(readFileSync(file, 'utf8').match(/WHEEL_CAST = (.*) as unknown as WheelCast;/)[1]), ids = only.slice(6).split(',').filter(Boolean), { grip, q0 } = b.castGrips(['luna', 'chad', ...ids]); for (const id of ids) was.grip[id] = grip[id]; await b.bakeCast(file, { grip: was.grip, q0 }); process.exit(0); }
if (!check) {
  const b = await load('bake'), dir = mkdtempSync(path.join(tmpdir(), 'wheel-grips-')), todo = [...b.PEOPLE], found = { grip: {}, q0: {} }, n = Number(process.argv.find((a) => a.startsWith('--at-once='))?.slice(10) ?? Math.max(1, cpus().length));
  const next = async () => { for (let id; (id = todo.shift()); ) { const out = path.join(dir, id + '.json'); await new Promise((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), '--grips=' + id, '--out=' + out], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(id + ' stopped with ' + c)) : ok()))); const f = JSON.parse(readFileSync(out, 'utf8')); found.grip[id] = f.grip[id]; for (const k in f.q0) if (k.startsWith(id)) found.q0[k] = f.q0[k]; } };
  await Promise.all(Array.from({ length: n }, next));
  found.grip = Object.fromEntries(b.PEOPLE.map((id) => [id, found.grip[id]])); await b.bakeCast(file, found);
}
await (await load('check')).checkCast(check?.split('=')[1]);   // (loaded again: it reads what was just written)
