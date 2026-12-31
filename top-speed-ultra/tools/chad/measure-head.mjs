// Geometry-only check during the head studies. Run the real renderer separately.
import {build} from 'esbuild';
import {statSync,writeFileSync,mkdirSync} from 'node:fs';
import {Texture, TextureLoader,Box3,Vector3} from 'three';
import assert from 'node:assert/strict';
const temp='tests/out/chad';
mkdirSync(temp,{recursive:true});
const outfile=temp+'/head-inspect.mjs';
await build({entryPoints:['src/onfoot/chad/head.ts'],bundle:true,platform:'node',format:'esm',outfile,external:['three'],loader:{'.webp':'file'},plugins:[{name:'map',setup(b){b.onResolve({filter:/\.webp\?inline$/},a=>({path:a.resolveDir+'/'+a.path.replace('?inline','')}))}}]});
TextureLoader.prototype.load=function(_url,ready){const t=new Texture();ready(t);return t};
const {chadHead}=await import('../../'+outfile);
const results=[];
for(const [level,limit] of [['ultra',45000],['retro',15000],['mid',12000],['far',2500]]){
  const root=chadHead(level);
  const b=new Box3().setFromObject(root),mm=b.getSize(new Vector3()).multiplyScalar(1000).toArray().map(x=>+x.toFixed(2));
  const meshes=root.children.map(m=>[m.name,m.geometry.index.count/3]);
  const faces=meshes.reduce((t,p)=>t+p[1],0);
  const bytes=['portrait','surface'].reduce((t,n)=>t+statSync('src/onfoot/chad/'+n+(level==='ultra'?'':'-lite')+'.webp').size,0);
  assert.ok(mm.every(Number.isFinite));
  const v=root.children[0].geometry.attributes.position;
  const index=root.children[0].geometry.index;
  let degenerate=0;
  const p=new Vector3(),a=new Vector3(),c=new Vector3();
  for(let i=0;i<index.count;i+=3){
    p.fromBufferAttribute(v,index.getX(i));a.fromBufferAttribute(v,index.getX(i+1));c.fromBufferAttribute(v,index.getX(i+2));
    if(a.sub(p).cross(c.sub(p)).lengthSq()<1e-24)degenerate++;
  }
  console.log(level,mm,faces,meshes,limit-faces,'left for body',degenerate,'zero area skin triangles');
  results.push({level,mm,meshes,faces,unused:limit-faces,degenerateSkin:degenerate,bytes});
}
writeFileSync(temp+'/head-only.json',JSON.stringify(results,null,2)+'\n');
