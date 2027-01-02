// Optional offline review using two unmerged worktrees. Run in od-motion.
// node tools/motion/driver-review.mjs path/to/od-chad/top-speed-ultra
// Each build supplies its own actor and animator. Only the pad, motion
// studio player, lighting and cameras are shared. No game files are written.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const chad=resolve(process.argv[2]||'.'),read=p=>readFileSync(p,'utf8');
const out=resolve(process.argv[3]||'tests/out/motion/driver-review');
const driver=resolve(chad,'src/onfoot/chad'),mapsFile=resolve(driver,'maps.ts');
const studio=resolve('tools/motion/studio');
const url=n=>'data:image/webp;base64,'+readFileSync(resolve(chad,'public/od-chad',n+'.webp')).toString('base64');
const entries=['portrait','surface','portrait-lite','surface-lite'].map(url);
const edit=(input,phrase,change)=>{
 assert.equal(input.split(phrase).length,2,'Review build hook changed '+phrase);
 return input.replace(phrase,()=>change);
};
let source=read(resolve(studio,'studio.ts'));
source="import {realDriver} from 'trial-driver';\nimport {maps,prepared} from 'trial-maps';\n"+source;
const normal='person = buildPerson({ ...opts, lod: o.lod ?? 1 });';
source=edit(source,normal,`if (who==='chad') {
     person=realDriver({...opts,lod:0,quality:'high'},'ultra');
     if (!person.group.userData.realChad) throw Error('Driver unavailable');
   } else ${normal}`);
source=edit(source,'facesReady().then(()=>{',`Promise.all([facesReady(), ...maps.map(async url=>{
  const image=new Image(); image.src=url; await image.decode(); prepared.set(url,image);
})]).then(()=>{`);
const result=await build({stdin:{resolveDir:studio,contents:source,loader:'ts'},platform:'browser',format:'iife',
  bundle:true,minify:true,write:false,target:'es2020',metafile:true,define:{'import.meta.env':'{}'},
  loader:{'.webp':'dataurl','.jpg':'dataurl','.svg':'dataurl','.png':'dataurl','.glb':'dataurl'},
  plugins:[{name:'two-studios',setup(b){
    b.onResolve({filter:/^trial-driver$/},()=>({path:resolve(driver,'actor.ts')}));
    b.onResolve({filter:/^trial-maps$/},()=>({path:mapsFile}));
    b.onResolve({filter:/^three$/},()=>({path:resolve('node_modules/three/build/three.module.js')}));
    b.onResolve({filter:/[?](inline|url)$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0])}));
    b.onLoad({filter:/onfoot\/chad\/maps\.ts$/},({path})=>{
      assert.equal(path,mapsFile);
      const src=read(path);
      const declaration=src.match(/^export const maps=[^\n]+$/m)[0];
      return {contents:edit(src,declaration,'export const maps='+JSON.stringify(entries)+';'),loader:'ts'};
    });
  }}]});
const files=Object.keys(result.metafile.inputs).map(k=>resolve(k));
for(const root of [chad,process.cwd()])assert(files.includes(resolve(root,'src/onfoot/people/anim.ts')));
assert.equal(files.filter(k=>k.endsWith('/three.module.js')).length,1);
const license=read('node_modules/three/LICENSE');
const deck=edit(read('tools/motion/thumbpad.html'),'</select>','<option value="chad">Chad</option></select>');
let page=read(resolve(studio,'index.html')).replace(/<style>[\s\S]*?<\/style>/,'');
page=edit(page,'<title>OC Ultra · Motion studio</title>','<title>OC Ultra | Cast run</title>');
page=edit(page,'<script type="module" src="./studio.ts"></script>',"<!--\n"+license+"\n--><script>"+result.outputFiles[0].text.replace(/<\/script/ig,'<\\/script')+"</script>");
mkdirSync(out,{recursive:true});
// The recorder supplies all 60 Hz input samples itself. Only the
// interactive build needs the thumb pad's independent animation loop.
if(process.argv.includes('--camera'))writeFileSync(resolve(out,'index.html'),page);
page=edit(page,'<body>','<body data-thumbpad>');
page=edit(page,'</body>',deck+'</body>');
writeFileSync(resolve(out,'OC-Ultra-Move.html'),page);
console.log('Standalone review with both animators',Buffer.byteLength(page),createHash('sha256').update(page).digest('hex'));
