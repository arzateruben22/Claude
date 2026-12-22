import { createRequire } from 'node:module'; const { build } = createRequire(process.cwd() + '/package.json')('esbuild');
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const root = process.cwd(), out = process.argv[2];
const r = await build({
  stdin: { contents: `export { Game, FLOOR_MPH, PACE_MPH, FLOOR_GRACE_S } from './src/game/Game';
export { Network } from './src/game/world/Network'; export { Traffic } from './src/game/traffic/Traffic';
export { CarPhysics, SPEC } from './src/game/vehicle/Physics'; export { CARS, applyCar, tuneFor, carById } from './src/game/cars';
export { Pickups } from './src/game/pickups'; export { Effects, ABILITIES } from './src/game/drivers';
export { HyperAbility } from './src/game/vehicle/HyperAbility'; export { RunHighlights } from './src/game/runHighlights';
export { MinuteMeter, DriftTracker } from './src/game/bests';`, resolveDir: root, loader: 'ts' },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false, metafile: true, logLevel: 'error',
  loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.css': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.glb': 'empty', '.svg': 'empty', '.webm': 'empty', '.mp4': 'empty', '.m4a': 'empty', '.wav': 'empty', '.ogg': 'empty' },
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' }));
    b.onResolve({ filter: /\?(raw|url|inline)$/ }, (a) => ({ path: a.path, namespace: 'q' }));
    b.onLoad({ filter: /.*/, namespace: 'q' }, () => ({ contents: 'export default ""', loader: 'js' }));
  } }],
});
await writeFile(out, r.outputFiles[0].text);
console.log('bytes', r.outputFiles[0].text.length);
const inputs = Object.entries(r.metafile.outputs)[0][1].inputs;
console.log(Object.entries(inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 12).map(([k, v]) => k + ' ' + v.bytesInOutput).join('\n'));
