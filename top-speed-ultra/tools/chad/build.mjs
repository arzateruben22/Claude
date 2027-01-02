// From top-speed-ultra. node tools/chad/build.mjs [--original | --face] [--out=tests/out/chad/site]
import {build} from 'esbuild';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
export async function studio(out,original=false,entry="studio.ts",face=false) {
  const root=fileURLToPath(new URL('../..',import.meta.url)), folder=resolve(root,'tools/chad');
  const head=resolve(root,'src/onfoot/chad/head.ts');
  if(!original&&!existsSync(head)) throw Error('No new head yet. Use --original to build the game reference.');
  const result=await build({entryPoints:[resolve(folder,entry)],bundle:true,write:false,minify:true,
    platform:'browser',target:'es2020',format:'iife',define:{'import.meta.env':'{}'},
    loader:{'.glb':'dataurl','.webp':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.png':'dataurl','.svg':'dataurl'},
    plugins:[{name:'head-source',setup(b){
      b.onLoad({filter:/onfoot\/chad\/maps\.ts$/},({path})=>{
        // Keep the same map cache and preflight exports as the game. Only
        // change where the studio gets its four portable WebP payloads.
        const maps=['portrait','surface','portrait-lite','surface-lite'].map(n=>
          'data:image/webp;base64,'+readFileSync(resolve(root,'public/od-chad',n+'.webp')).toString('base64'));
        const source=readFileSync(path,'utf8'),declaration=/^export const maps=[^\n]+$/m;
        if(!declaration.test(source))throw Error('Missing portrait map declaration');
        return {loader:'ts',contents:source.replace(declaration,()=> 'export const maps='+JSON.stringify(maps)+';')};
      });
      b.onResolve({filter:/[?](inline|url)$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0])}));
      b.onResolve({filter:/\/onfoot\/chad\/body$/},()=>original?{path:'no-body',namespace:'head-source'}:undefined);
      b.onResolve({filter:/\/onfoot\/chad\/head$/},()=>original?{path:'original',namespace:'head-source'}:{path:head});
      b.onLoad({filter:/.*/,namespace:'head-source'},()=>({contents:'export const chadHead=null,chadBody=null;'}));
    }}]});
  if(result.outputFiles.length!==1)throw Error('The studio must be self-contained.');
  const template=readFileSync(folder+'/index.html','utf8');
  const html=(face?template.replace('<main>','<main data-face>'):template).replace('<!--STUDIO-->',()=>
    '<script>'+result.outputFiles[0].text.replace(/<\/script/ig,'<\\/script')+'</script>');
  mkdirSync(out,{recursive:true});
  writeFileSync(resolve(out,'index.html'),html);
  console.log(original?'Original game':'New head',Buffer.byteLength(html),'bytes');
}
if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
  const {values:v}=parseArgs({options:{out:{type:'string'},original:{type:'boolean'},face:{type:'boolean'}}});
  await studio(resolve(v.out??'tests/out/chad/site'),v.original,'studio.ts',v.face);
}
