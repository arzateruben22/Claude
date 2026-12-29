// Where a driver's elbows are with the picture's hands on the wheel, the wheel straight (the arms' frame, m): what make.py aims the picture's forearm at.
//   node tools/hands-picture/elbow.mjs <work dir> <driver id> [rim: shared (default), scarlatta, thin, halo]          (from top-speed-ultra/; no browser)
// make.py puts the picture's wrist where the panel has it, which is not where the hand with fingers had its own: the game's arm then reaches for that wrist and its elbow
// comes to a new place. So: make.py once (it writes the wrist into src/onfoot/blocky/picture/fit.json), this, then make.py again, which reads <work dir>/<id>-elbow.json.
// It also prints the forearm's rings under a bare arm's picture, as wide as the seat sees them, beside the picture's own width there.
import { build } from 'esbuild'; import fs from 'node:fs';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const code = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms } from './src/onfoot/blocky/arms'; export { characterLook } from './src/game/drivers'; export { pictureFit } from './src/onfoot/blocky/picture-hands';` },
  bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}', __HALO__: 'true' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const [out, id, rim = 'shared'] = process.argv.slice(2), WOMEN = ['luna', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'driver-f'], who = id.startsWith('driver') ? '' : id;
const A = M.buildBlockyArms({ look: M.armLookOf(who || null, M.characterLook('closer', who, WOMEN.includes(id) ? 'f' : 'm', 1).look), quality: 'high', rim, roundTach: rim === 'shared', picture: true });
if (!A.group.children.find((m) => m.name === 'skin-picture')) { console.log(`${id}: no picture hands were built (is the driver in fit.json and index.ts?)`); process.exit(1); }
const elbow = [0, 1].map((s) => A.group.children.find((b) => b.name === 'fore' + s).position.toArray().map((x) => +x.toFixed(5)));
fs.writeFileSync(`${out}/${id}-elbow.json`, JSON.stringify({ rim, elbow })); console.log(id, rim, 'elbows', JSON.stringify(elbow), 'fit had', JSON.stringify(M.pictureFit(id).elbow));
