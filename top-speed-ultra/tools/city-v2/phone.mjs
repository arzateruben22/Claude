// After npm run build: node tools/city-v2/phone.mjs [path/to/top-speed-ultra.html]
// Always start with the standalone game. This script never rewrites dist or
// marks the page as the private all-cars artifact.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
const src=resolve(process.argv[2]||'dist/top-speed-ultra.html');
assert.equal(basename(src),'top-speed-ultra.html');
const folder=resolve('tests/out/city-v2/phone');
const game=readFileSync(src,'utf8');
assert(game.includes('<head>')&&game.includes('<script type="module">')&&game.includes('__allStreets'));
assert(!/<script[^>]*\bsrc=[^>]*>/i.test(game.slice(0,game.indexOf('<script type="module">'))));
const flag='<script>globalThis.__allStreets=true</script>';
assert(!game.includes(flag));
const standalone=game.replace('<head>','<head>\n'+flag);
assert(standalone.indexOf(flag)<standalone.indexOf('<script type="module">'));
assert.equal(standalone.replace('\n'+flag,''),game);
mkdirSync(folder,{recursive:true});
const output=resolve(folder,'OC-Ultra-Streets.html');
writeFileSync(output,standalone);
const hash=text=>createHash('sha256').update(text).digest('hex');
assert.equal(hash(readFileSync(src)),hash(game));
console.log(output,Buffer.byteLength(standalone),'bytes. Open-streets copy of',hash(game));
