// Worker-only build step. Exercise the exact decoder before writing the asset.
import { strictEqual } from 'node:assert';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { bakeRoads } from '../drive/bake-roads.mjs';
import { checkLimits } from '../drive/limits.mjs';
import { packAtlas, readAtlas } from './src/atlas.ts';
await checkLimits();
const map=await bakeRoads();
const bytes=packAtlas(map);
// Compare to the source JSON representation (JSON has one zero).
// Stop at a single mismatching strip instead of diffing a city at once.
const {strips,...meta}=readAtlas(bytes);
const {strips:source,...metadata}=map;
strictEqual(JSON.stringify(meta),JSON.stringify(metadata));
strictEqual(strips.length,source.length);
for (let i=0;i<source.length;i++) {
  const row=source[i];
  strictEqual(strips[i].length,row.length);
  if (!row.every((v,j)=>v===strips[i][j])) throw Error('Changed road geometry at strip '+i);
}
await writeFile(new URL('data/roads.ocmap',import.meta.url),new Uint8Array(bytes));
console.log(map.strips.length+' strips, '+bytes.byteLength+' bytes, '+gzipSync(new Uint8Array(bytes)).length+' gzip, exact round trip.');
