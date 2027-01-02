// node tests/motion-slope.mjs [--break]
// Test the actual skinned shoes on a 7% incline before the first
// controller tick and on duplicate renders, then after that tick.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const src=resolve('src'),file=resolve('tests/out/motion/kits/slope-'+process.pid+'.cjs');
await build({
  stdin:{contents:`
    export * as THREE from 'three';
    export {buildPerson} from './onfoot/people';
    export {castPerson} from './onfoot/cast';
    export {B} from './onfoot/people/body';
    export {Player} from './onfoot/lot57/player';
    export {WalkGrid} from './onfoot/lot57/walkgrid';
    export {ColliderSet} from './onfoot/lot57/collide';`,resolveDir:src},
  outfile:file,bundle:true,format:'cjs',platform:'node',target:'es2022',
  define:{'import.meta.env':'{}','import.meta.url':'"http://x/"'},
  loader:{'.webp':'dataurl','.png':'dataurl','.glb':'dataurl','.jpg':'dataurl','.svg':'dataurl','.woff2':'dataurl'},
  plugins:[{name:'game',setup(b){
    b.onResolve({filter:/^@game\//},a=>b.resolve('./'+a.path.slice(6),{resolveDir:src,kind:'import-statement'}));
    b.onResolve({filter:/\?url$/},a=>({path:resolve(a.resolveDir,a.path.replace(/\?url$/,''))}));
  }}],
});
const {THREE,buildPerson,castPerson,B,Player,WalkGrid,ColliderSet}=(await import(pathToFileURL(file))).default;

const fail=[];
for(const axis of ['z','x','flat'])for(const hz of [30,60,120]){
  const grid=new WalkGrid(-10,-10,10,10);grid.region.fill(1);grid.free.fill(1);
  grid.height=(x,z)=>.07*(axis==='z'?z:axis==='x'?x:0);
  const player=new Player(new ColliderSet(),grid,()=>false);
  assert(player.place(0,0));
  const p=buildPerson({...castPerson('danny-tran'),quality:'high',lod:1});
  const g=p.group;g.userData.previousStep=player.previousStep;
  g.userData.footHeight=process.argv.includes('--break') ? undefined : player.ground;g.userData.floor=player.y;
  g.position.set(player.x,player.y,player.z);g.rotation.y=player.heading;
  let mesh;g.traverse(m=>{if(m.isSkinnedMesh&&m.parent.visible)mesh=m});
  const {position,skinIndex}=mesh.geometry.attributes;
  const low=[];for(let i=0;i<position.count;i++)if(position.getY(i)<.012&&[B.footL,B.footR].includes(skinIndex.getX(i)))low.push(i);
  assert(low.length>8);
  const v=new THREE.Vector3();
  function sample(dt){
    p.play('idle');p.update(dt);g.updateMatrixWorld(true);
    let below=0;const feet=[];
    for(const i of low){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      below=Math.max(below,grid.height(v.x,v.z)-v.y);
      feet.push(v.y);
    }
    return {below,feet};
  }
  const first=sample(hz===120?1/hz:0),again=sample(0);
  assert.deepEqual(first,again,'paused redraw moved the contact');
  if(hz===120)assert.deepEqual(first,sample(1/120),'extra 120 Hz draw moved the contact');
  for(let i=0;i<Math.max(1,60/hz);i++)player.step({x:0,y:0,run:false});
  const next=sample(1/hz);
  const shift=Math.max(...first.feet.map((y,i)=>Math.abs(next.feet[i]-y)));
  console.log(axis,hz+'Hz','first sink mm',(1000*first.below).toFixed(3),'next sink mm',(1000*next.below).toFixed(3),'change mm',(1000*shift).toFixed(3));
  if(first.below>.01||next.below>.01||shift>.01)fail.push([axis,hz]);
  p.dispose();
}
assert.deepEqual(fail,[],'Initial shoe contact on a grade');
