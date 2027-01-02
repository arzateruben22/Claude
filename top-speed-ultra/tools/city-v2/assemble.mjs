// node tools/city-v2/assemble.mjs review26
// Snapshot the game and city checks for a reproducible comparison while
// the checkout moves forward. Never reuse a directory from an earlier run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,symlinkSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const label=process.argv[2];
assert.match(label??'',/^[a-z0-9][a-z0-9-]{0,48}$/);
const out=join(root,'tests/out/city-v2',label),lib='tools/city-v2';
assert(existsSync(join(root,'src/game/anaheim/city-v2/Harbor.ts')));
mkdirSync(resolve(out,'..'),{recursive:true});
mkdirSync(out);
const copy=(file,to=file)=>cpSync(join(root,file),join(out,to),{recursive:true,errorOnExist:true,force:false});
for(const item of ['src','index.html','package.json','vite.config.ts','public','scripts','ios-app/fonts',lib,
  ...readdirSync(root).filter(file=>/^tsconfig.*\.json$/.test(file))])copy(item);
for(const item of readdirSync(join(root,'tests')))if(/^(city-v2-.*|gpu-mem)\.mjs$/.test(item))copy('tests/'+item);
symlinkSync(join(root,'node_modules'),join(out,'node_modules'),'dir');
// Include the actual map, support code, shader and renderer sources.
function sum(base,file){return createHash('sha256').update(readFileSync(join(base,file))).digest('hex')}
const files=readdirSync(join(root,'src'),{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile())
  .map(entry=>join(entry.parentPath.slice(root.length),entry.name)).sort();
const hashes={};
for(const file of files){
  const hash=sum(root,file);
  assert.equal(hash,sum(out,file),file);
  hashes[file]=hash;
}
for(const file of ['src/game/streets-open.ts','src/platform.ts','src/game/anaheim/city-v2/Harbor.ts',
    'src/data/anaheim/harbor-v2.json'])assert(hashes[file],file);
writeFileSync(join(out,'receipt.json'),JSON.stringify({hashes},null,2)+'\n');
console.log('Verified',files.length,'files against',out);
