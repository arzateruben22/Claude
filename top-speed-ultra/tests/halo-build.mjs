// The game built with the OC Halo's switch on, as one page, into a folder of its own; the source and dist/ are
// not touched. With --off the same build with it off.  node tests/halo-build.mjs <folder> [--off]
import { build } from 'vite';
import { cpSync, mkdirSync, symlinkSync, existsSync, rmSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
process.env.HALO_PLUGIN_ONLY = '1';
const { haloSwitch } = await import('./halo-on.mjs');
const root = resolve(import.meta.dirname, '..'), out = resolve(process.argv[2]), off = process.argv.includes('--off');
if (!process.argv[2] || out === root) throw new Error('name a folder');
mkdirSync(join(out, 'scripts'), { recursive: true });
let hit = 0;
await build({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(out, 'dist'), emptyOutDir: true },
  plugins: [{ name: 'halo-switch', enforce: 'pre', transform(code, id) { if (/\/src\/ultra\/rules\.ts$/.test(id)) { hit++; return { code: haloSwitch(code, !off), map: null }; } } }] });
if (!hit) throw new Error('rules.ts was not switched');
for (const f of ['single-file.mjs', 'fonts.mjs']) if (existsSync(join(root, 'scripts', f))) cpSync(join(root, 'scripts', f), join(out, 'scripts', f));
for (const d of ['node_modules', 'ios-app']) if (!existsSync(join(out, d))) symlinkSync(join(root, d), join(out, d));
execFileSync(process.execPath, [join(out, 'scripts/single-file.mjs')], { cwd: root, stdio: 'inherit' });
rmSync(join(out, 'dist/assets'), { recursive: true, force: true });
console.log('built', off ? 'with the Halo off' : 'with the Halo on', join(out, 'dist/top-speed-ultra.html'), statSync(join(out, 'dist/top-speed-ultra.html')).size);
