// Test the inland handoff with different 100 m ocean-grid origins. A frozen
// terrain window can leave its mesh centre on either side of the cut.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {Group,Mesh,Scene} from 'three';
const result=await build({
  stdin:{contents:`export {RampView} from './src/game/anaheim/RampView';
    export {Network} from './src/game/world/Network';`,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {RampView,Network}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load(),r=net.paths[124];
const failures=[];
for(const visible of [true,false]) for(const offset of [-100,0,100]) {
  const view=new RampView(r,r.end-30,net), {x,z}=view.anchor;
  const scene=new Scene(), terrain=new Group(), roads=new Group(), ocean=new Mesh();
  const renderer={localClippingEnabled:false};
  ocean.position.set(Math.round(x/100)*100+offset,-0.4,Math.round(z/100)*100);
  ocean.visible=visible;terrain.add(ocean);
  view.show(scene,renderer,roads,terrain);
  view.handoff([],true,{keepRampTail(){}},terrain);
  const parked=!ocean.visible;
  view.release(renderer);
  if(!parked||ocean.visible!==visible) failures.push({offset,visible,parked,restored:ocean.visible===visible});
  assert.equal(renderer.localClippingEnabled,false);
  view.city.dispose();
}
console.log('Ocean parked on inland overlap, prior visibility restored',6-failures.length,'/ 6');
assert.deepEqual(failures,[]);
