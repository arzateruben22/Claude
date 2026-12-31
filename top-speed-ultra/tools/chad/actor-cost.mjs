// node tools/chad/actor-cost.mjs. Host CPU, one warm actor, no drawing or
// texture upload. Includes the body, blink, face, gait, pose and joint matrices.
import {build} from 'esbuild';
import {Texture,TextureLoader} from 'three';
import assert from 'node:assert/strict';
const bundle=await build({
  stdin:{contents:"export {realDriver} from './src/onfoot/chad/actor'; export {castPerson} from './src/onfoot/cast';",resolveDir:process.cwd()},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'empty','.png':'empty','.jpg':'empty'},
  plugins:[{name:'host',setup(b){
    b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
  }}]});
const {realDriver,castPerson}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const load=TextureLoader.prototype.load;
try{
  TextureLoader.prototype.load=(_url,ready)=>{const t=new Texture();ready?.(t);return t};
  for(const tier of ['ultra','retro']){
    const actor=realDriver({...castPerson('chad'),lod:0},tier);
    const rig=actor.group.getObjectByName('Tailoring').skeleton;
    for(const [action,speed] of [['idle',0],['walk',1.3],['jog',2.7],['sprint',4.1],['talk',0]]){
      actor.play(speed?'walk':action);
      if(action==='talk')actor.say('A cool evening on the coast. The road is clear all the way down to the water.',20);
      function tick(){
        actor.group.position.z+=speed/60;
        actor.update(1/60);actor.group.updateMatrixWorld(true);rig.update();
      }
      for(let i=0;i<120;i++)tick();
      const times=[];
      for(let j=0;j<12;j++){
        const before=process.cpuUsage();
        for(let n=0;n<60;n++)tick();
        const {user,system}=process.cpuUsage(before);
        times.push((user+system)/60000);
      }
      assert(rig.boneMatrices.every(Number.isFinite));
      times.sort((a,b)=>a-b);
      const mean=times.reduce((a,b)=>a+b)/times.length;
      console.log(tier,action,'mean',mean.toFixed(3),'max batch',times.at(-1).toFixed(3),'ms/frame',mean>1?'ABOVE 1 ms on host':'');
    }
    actor.dispose();
  }
}finally{TextureLoader.prototype.load=load}
