// Run from the game folder. The review page includes the same runtime source
// as the game, with no fetch or server needed for review on device.
import {build} from 'vite';
import {resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const outDir=resolve(process.argv[2]??'tests/out/motion/site');
const root=resolve('tools/motion/studio');
mkdirSync(outDir,{recursive:true});
const out=await build({root,configFile:false,base:'./',build:{target:'es2020',assetsInlineLimit:1e8,write:false,
  rollupOptions:{input:resolve(root,'studio.ts'),output:{inlineDynamicImports:true,format:'iife'}}}});
const chunks=out.output.filter(c=>c.type==='chunk');
if(chunks.length!==1)throw Error('Unexpected external dependencies');
const template=readFileSync(root+'/index.html','utf8');
// This is a standalone download. Carry the bundled Three.js notice even
// if the minifier omits legal comments in individual modules.
const notice=readFileSync(resolve('node_modules/three/LICENSE'),'utf8');
const html=template.replace('</head>','<!--\n'+notice+'\n--></head>').replace('<script type="module" src="./studio.ts"></script>',()=>'<script>'+chunks[0].code.replace(/<\/script/ig,'<\\/script')+'</script>');
writeFileSync(outDir+'/index.html',html);
console.log(outDir,Buffer.byteLength(html),'bytes');
