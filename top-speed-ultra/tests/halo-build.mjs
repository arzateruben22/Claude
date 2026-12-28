// The game with the OC Halo's one switch (src/ultra/rules.ts HALO) set on or off, built the ordinary way from a copy of the source in
// which that one line is the only difference; this checkout and its dist/ are not touched.
//   node tests/halo-build.mjs <folder> [--off] [--public]
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execSync } from 'node:child_process';
process.env.HALO_PLUGIN_ONLY = '1';
const { haloSwitch } = await import('./halo-on.mjs');
const root = resolve(import.meta.dirname, '..'), off = process.argv.includes('--off');
if (!process.argv[2] || process.argv[2].startsWith('--') || resolve(process.argv[2]) === root) throw new Error('name a folder');
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true });
for (const f of ['src', 'scripts', 'index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.game.json', 'public', 'tools', 'ios-app']) if (existsSync(join(root, f))) { rmSync(join(out, f), { recursive: true, force: true }); cpSync(join(root, f), join(out, f), { recursive: true }); }
if (!existsSync(join(out, 'node_modules'))) symlinkSync(join(root, 'node_modules'), join(out, 'node_modules'));
const rules = join(out, 'src/ultra/rules.ts'); writeFileSync(rules, haloSwitch(readFileSync(rules, 'utf8'), !off));
execSync(process.argv.includes('--public') ? 'npm run build:public' : 'npm run build', { cwd: out, stdio: 'inherit' });
console.log('built', off ? 'with the Halo off' : 'with the Halo on', join(out, 'dist/top-speed-ultra.html'), statSync(join(out, 'dist/top-speed-ultra.html')).size);
