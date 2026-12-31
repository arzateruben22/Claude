// Read-only sample of preexisting game captures. No attempt to infer context
// ownership post hoc. The original JSON has no context IDs.
import {readFileSync} from 'node:fs';
const names=['harbor-01-golden','diamond-08-golden','harbor-02-night','harbor-08-night','harbor-09-night','diamond-01-night','diamond-02-night','diamond-04-night','diamond-06-night','diamond-08-night','harbor-02-wet','diamond-08-wet','harbor-02-noon','diamond-06-noon'];
const rows=names.map(k=>JSON.parse(readFileSync(new URL('../../../tests/out/city-v2/before/'+k+'-ultra-tall.json',import.meta.url),'utf8')));
console.log('Original Ultra tall snapshots. The first two may be from separate captures. No context-aware data was recorded.');
console.log('station\tdriveTex\tallTex\tgap\ttexMiB\tbytesExcludingBuffers\twindowLost');
for(const {name,textures,gpu:g} of rows)console.log([name,textures,g.nTex,g.nTex-textures,g.tex,g.bytes-g.bufferBytes,g.lost].join('\t'));
