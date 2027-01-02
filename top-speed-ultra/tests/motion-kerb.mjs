// node tests/motion-kerb.mjs [--break] [--sweep]
// An actual Lot 57 crosswalk step. Compare drawn soles and joint changes
// on the avatar. The negative control disconnects the ground sampler.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const src=resolve('src'),file=resolve('tests/out/motion/kits/kerb-'+process.pid+'.cjs');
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
const broken=process.argv.includes('--break'),failed=[];
function replay(mode,hz,run,start=0){
  const p=buildPerson({...castPerson('danny-tran'),quality:'high',lod:1});
  const grid=new WalkGrid(-10,-8.4,10,10);
  grid.region.fill(1);grid.free.fill(1);
  // A 0.15 m step at z=1.60. Walking remains legal on both sides.
  const grade=typeof mode==='number';
  if(grade)grid.height=(x,z)=>mode*Math.max(0,Math.min(7.1,z+start-.38));
  else if(mode!=='flat')for(let j=0;j<grid.nz;j++)if(mode==='down'?j<20:j>=20)
    grid.raised.fill(1,j*grid.nx,(j+1)*grid.nx);
  const player=new Player(new ColliderSet(),grid,()=>false);
  assert(player.place(0,-start));
  if(mode==='diagonal')player.heading=player.yaw=.44;
  const g=p.group;
  g.userData.previousStep=player.previousStep;
  if(!broken)g.userData.footHeight=player.ground;
  let mesh;
  g.traverse(m=>{if(m.isSkinnedMesh&&m.parent.visible)mesh=m});
  const bones=mesh.skeleton.bones,{position,skinIndex}=mesh.geometry.attributes;
  const soles=[B.footL,B.footR].map(index=>{
    const vertices=new Set();
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===index&&position.getY(i)<.012)vertices.add(i);
    assert(vertices.size>=4,'Missing shoe geometry');
    return vertices;
  });
  const v=new THREE.Vector3(),last=[null,null],shins=[B.shinL,B.shinR],ankles=[B.footL,B.footR];
  let tick=0,hip,below=0,knee=0,ankle=0,pelvis=0,top=0,pitch=0;
  for(let frame=0;frame<hz*(start?(run?4.5:6.6):3);frame++){
    const previous=tick;
    while(tick<Math.floor(frame*60/hz)){
      const move=tick>=12&&tick<(start?(run?225:350):run?67:125);
      player.step({x:0,y:move?(run?1:.8):0,run:move&&run});
      top=Math.max(top,player.speed);tick++;
    }
    g.position.set(player.x,player.y,player.z);g.rotation.y=player.heading;
    g.userData.floor=player.ground(player.x,player.z);
    p.play(player.speed>.15?'walk':'idle');p.update(frame?1/hz:0);g.updateMatrixWorld(true);
    // At 120 Hz every other draw repeats a simulation tick. At 30 Hz
    // two simulation ticks contribute to each displayed distance.
    const ticks=Math.max(1,tick-previous);
    const y=bones[B.hips].matrixWorld.elements[13];
    if(frame)pelvis=Math.max(pelvis,Math.abs(y-hip)/ticks);
    hip=y;
    for(let j=0;j<2;j++){
      const q=bones[shins[j]].quaternion,y=bones[ankles[j]].matrixWorld.elements[13];
      if(grade&&tick>=83&&tick<=146)
        pitch=Math.max(pitch,Math.asin(-bones[ankles[j]].matrixWorld.elements[9])*180/Math.PI);
      if(last[j]){
        knee=Math.max(knee,180/Math.PI*q.angleTo(last[j].q)/ticks);
        ankle=Math.max(ankle,Math.abs(y-last[j].y)/ticks);
      }
      last[j]={q:q.clone(),y};
      for(const i of soles[j]){
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        below=Math.max(below,grid.height(v.x,v.z)-v.y);
      }
    }
  }
  p.dispose();
  assert(Math.abs(top-(run?3:1.4))<1e-5&&player.z>2&&player.speed<.001,'Crossing or stop failed');
  return {below,knee,ankle,pelvis,pitch};
}
for(const mode of ['flat','up','down','diagonal'])for(const run of [false,true]){
  for(const hz of [30,60,120]){
    const name=mode+' '+(run?'jog':'walk')+' '+hz+' Hz';
    const {below,knee,ankle,pelvis}=replay(mode,hz,run);
    const mm=m=>(1000*m).toFixed(2);
    console.log(name,'per tick: ankle',mm(ankle),'mm, shin',knee.toFixed(2),'deg, hip',mm(pelvis),'mm. Sole below',mm(below),'mm');
    if(!(below<.01&&ankle<.035&&knee*60<1100&&pelvis*60<2))failed.push(name);
  }
}
// Shift the takeoff six centimetres at a time through the entire
// 3 m/s stride. The standard start crosses before full stride length.
if(process.argv.includes('--sweep')){
  // A running stride gains over 9 cm even at a gentle grade. Keep the
  // same heel fold during steady flight as on level pavement.
  for(const grade of [.05,-.05,.07,-.07])for(const hz of [30,60,120]){
    const name=Math.round(grade*100)+'% ramp '+hz+' Hz';
    const {below,knee,ankle,pelvis,pitch}=replay(grade,hz,true,1);
    console.log(name,'mm below',below*1000,'pitch deg',pitch);
    if(!(pitch>53&&below<.01&&ankle<.035&&knee*60<1100&&pelvis*60<2))failed.push(name);
  }
  // At walking speed, test both a toe starting beside the lip and
  // a heel staying over it until late in a descent.
  for(const cm of [304,316,336,352,356,376,382,392,396,424])for(const mode of ['up','down','diagonal']){
    const name=mode+' after '+cm+' cm of extra walk';
    const {below,knee,ankle,pelvis}=replay(mode,60,false,cm/100);
    console.log(name,'mm below',below*1000,'knee deg',knee,'ankle mm',ankle*1000,'hip mm',pelvis*1000);
    if(!(below<.01&&ankle<.035&&knee*60<1100&&pelvis*60<2))failed.push(name);
  }
  for(let cm=300;cm<=486;cm+=6)for(const mode of ['up','down','diagonal']){
    const name=mode+' after '+cm+' cm of extra run';
    const {below,knee,ankle,pelvis}=replay(mode,60,true,cm/100);
    console.log(name,'mm below',below*1000,'knee deg',knee,'ankle mm',ankle*1000,'hip mm',pelvis*1000);
    if(!(below<.01&&ankle<.035&&knee*60<1100&&pelvis*60<2))failed.push(name);
  }
}
assert.deepEqual(failed,[],'Player stepped through the pavement or snapped over a kerb');
