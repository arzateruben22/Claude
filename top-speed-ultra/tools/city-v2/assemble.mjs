// node tools/city-v2/assemble.mjs study15
// Reconstruct the isolated candidate directly from this revision. The
// checkout stays the control. Never reuse a directory from an earlier run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,symlinkSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const label=process.argv[2];
assert.match(label??'',/^[a-z0-9][a-z0-9-]{0,48}$/);
const out=join(root,'tests/out/city-v2',label),lib='tools/city-v2';
assert(!existsSync(join(root,'src/game/anaheim/city-v2')),'The city is already integrated. Build the game directly.');
mkdirSync(resolve(out,'..'),{recursive:true});
mkdirSync(out);
const copy=(file,to=file)=>cpSync(join(root,file),join(out,to),{recursive:true,errorOnExist:true,force:false});
for(const item of ['src','index.html','package.json','vite.config.ts','public','scripts','ios-app/fonts',lib,
  ...readdirSync(root).filter(file=>/^tsconfig.*\.json$/.test(file))])copy(item);
for(const item of readdirSync(join(root,'tests')))if(/^(city-v2-.*|gpu-mem)\.mjs$/.test(item))copy('tests/'+item);
symlinkSync(join(root,'node_modules'),join(out,'node_modules'),'dir');
const patch=lib+'/survey-integration/harbor.patch';
for(const extra of [['--check'],[]])execFileSync('git',['apply','-p2',...extra,patch],{cwd:out,stdio:'inherit'});
copy(lib+'/staging','src/game/anaheim/city-v2');
function sum(base,file){return createHash('sha256').update(readFileSync(join(base,file))).digest('hex')}
for(const file of ['src/game/streets-open.ts','src/platform.ts'])assert.equal(sum(root,file),sum(out,file));
const files=[...readFileSync(join(out,patch),'utf8').matchAll(/^\+\+\+ b\/top-speed-ultra\/(src\/game\/.*\.ts)$/gm)].map(m=>m[1]);
files.push(...readdirSync(join(out,lib,'staging')).filter(f=>f.endsWith('.ts')).map(f=>'src/game/anaheim/city-v2/'+f));
assert(files.includes('src/game/anaheim/StreetMesh.ts') && files.includes('src/game/anaheim/city-v2/Harbor.ts'));
const hashes=Object.fromEntries(files.sort().map(f=>[f,sum(out,f)]));
writeFileSync(join(out,'receipt.json'),JSON.stringify({patch:sum(out,patch),hashes},null,2)+'\n');
console.log('Rebuilt',files.length,'candidate files into',out);
