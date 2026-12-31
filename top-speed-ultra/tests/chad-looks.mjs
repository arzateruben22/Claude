// node tests/chad-looks.mjs [--self-test]
// Binary orthographic coverage at 1 mm/pixel, common world origin and scale.
// Each view must change <=2% of the union, counting gaps between limbs too.
// Tests the bind outline only. No textures, lighting, animation or browser.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {FrontSide,BackSide,Texture,TextureLoader,Vector3} from 'three';

const pack=await build({
  entryPoints:['src/onfoot/chad/body.ts'],platform:'node',format:'esm',bundle:true,write:false,
  plugins:[{name:'local-model',setup(b){
    b.onResolve({filter:/^three$/},()=>({path:import.meta.resolve('three'),external:true}));
    b.onResolve({filter:/\.webp\?inline$/},a=>({path:a.path,namespace:'map'}));
    b.onLoad({filter:/.*/,namespace:'map'},()=>({contents:'export default ""'}));
  }}]
});
const {chadBody}=await import('data:text/javascript;base64,'+Buffer.from(pack.outputFiles[0].contents).toString('base64'));
TextureLoader.prototype.load=function(_,ready){const t=new Texture();ready?.(t);return t};

function bind(level){
  const actor=chadBody(level),meshes=[];
  actor.updateMatrixWorld(true);
  actor.traverseVisible(m=>{
    if(!m.isMesh||!m.material.visible)return;
    const {index,attributes}=m.geometry;
    const points=Array.from({length:attributes.position.count},(_,i)=>
      m.getVertexPosition(i,new Vector3()).applyMatrix4(m.matrixWorld));
    meshes.push({points,indices:index.array,side:m.material.side});
  });
  assert(meshes.length);
  return meshes;
}

const width=1400,height=2300,rad=Math.PI/180;
function render(meshes,yaw,pitch){
  const mask=new Uint8Array(width*height);
  const c=Math.cos(yaw*rad),s=Math.sin(yaw*rad),u=Math.cos(pitch*rad),v=Math.sin(pitch*rad);
  for(const {points,indices,side} of meshes){
    const xy=points.map(({x,y,z})=>{
      const X=width/2+1000*(c*x-s*z),Y=height/2+1000*(u*(y-.94)-v*(s*x+c*z));
      assert(X>0&&X<width&&Y>0&&Y<height,'Invalid or cropped vertex');
      return {x:X,y:Y};
    });
    for(let i=0;i<indices.length;i+=3){
      let a=xy[indices[i]],b=xy[indices[i+1]],d=xy[indices[i+2]];
      const area=(b.x-a.x)*(d.y-a.y)-(b.y-a.y)*(d.x-a.x);
      if(!area||area<0&&side===FrontSide||area>0&&side===BackSide)continue;
      // Cut the projected triangle into horizontal spans. The union needs no depth buffer.
      if(a.y>b.y)[a,b]=[b,a];
      if(b.y>d.y)[b,d]=[d,b];
      if(a.y>b.y)[a,b]=[b,a];
      for(let j=Math.ceil(a.y-.5);j+.5<d.y;j++){
        const y=j+.5,l=y<b.y?a:b,r=y<b.y?b:d;
        const x0=Math.ceil(a.x+(d.x-a.x)*(y-a.y)/(d.y-a.y)-.5);
        const x1=Math.ceil(l.x+(r.x-l.x)*(y-l.y)/(r.y-l.y)-.5);
        mask.fill(1,j*width+Math.min(x0,x1),j*width+Math.max(x0,x1));
      }
    }
  }
  return mask;
}

const ultra=bind('ultra'),retro=bind('retro');
function compare(yaw,pitch){
  const a=render(ultra,yaw,pitch),b=render(retro,yaw,pitch);
  let union=0,changed=0;
  for(let i=0;i<a.length;i++){union+=a[i]|b[i];changed+=a[i]^b[i]}
  assert(union>0,'Empty silhouette');
  const error=changed/union;
  console.log(`yaw ${yaw} pitch ${pitch}  ${changed}/${union} pixels  ${(100*error).toFixed(3)}%`);
  return error;
}
const check=n=>assert(n<=.02,'Bind silhouettes differ by more than 2%');
if(process.argv.includes('--self-test')){
  for(const mesh of retro)for(const p of mesh.points)p.x*=1.15;
  assert.throws(()=>check(compare(0,0)),/differ by more than 2%/);
  console.log('SELF-TEST rejected a 15% wider Retro figure');
}else{
  const errors=Array.from({length:8},(_,i)=>compare(i*45,0));
  errors.push(compare(45,20),compare(-45,20),compare(135,-15),compare(-135,-15));
  check(Math.max(...errors));
  console.log('PASS all 12 bind silhouettes');
}
