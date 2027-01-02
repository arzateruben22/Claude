// node tools/motion/build.mjs
// node tools/motion/thumbpad.mjs [studio-directory] [output-directory]
// Keep the same embedded rig and license. Use the studio capture mode to
// drive the player directly and prevent a second automatic playback loop.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const base=resolve(process.argv[2]||'tests/out/motion/site');
const out=resolve(process.argv[3]||'tests/out/motion/run');
const input=readFileSync(resolve(base,'index.html'),'utf8');
const deck=readFileSync(new URL('./thumbpad.html',import.meta.url),'utf8');
const hook='<body>';
assert.equal(input.split(hook).length,2);
assert(input.includes('data-thumbpad'),'Rebuild the motion studio first');
assert(input.includes('id="c"')&&input.includes('id="who"')&&input.includes('</body>'));
const html=input.replace(/<style>[\s\S]*?<\/style>/,'')
 .replace(hook,'<body data-thumbpad>')
 .replace('<title>OC Ultra · Motion studio</title>','<title>OC Ultra | Walk and run</title>')
 .replace('</body>',()=>deck+'</body>');
mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,'OC-Ultra-Move.html'),html);
console.log(out,Buffer.byteLength(html),'bytes');
