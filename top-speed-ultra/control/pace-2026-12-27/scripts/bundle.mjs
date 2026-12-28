// node control/pace-2026-12-27/scripts/bundle.mjs <out.mjs>: the Node sim of this checkout's game in one file, to run old and new side by side.
// For v116's: a checkout of 3b9ff0241 (git worktree add ../v116 3b9ff0241), the same script there, or this one with --root=<its top-speed-ultra>
import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), root = (process.argv.find((a) => a.startsWith('--root=')) ?? `--root=${here}`).slice(7), out = resolve(process.argv[2]);
process.env.HEAT_FILE = out; process.argv.push('--nobuild'); const { bundle } = await import(join(root, 'tests/max-heat-sim.mjs')); await bundle(out); console.log(out);
