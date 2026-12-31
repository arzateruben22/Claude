// node tools/chad/contact.mjs [--self-test]
// A surface distance on the moving skinned mesh, not a bone-to-bone guess.
import {Vector3} from 'three';
import assert from 'node:assert/strict';
import {load} from '../../tests/chad-load.mjs';

const {make,gesture}=await load("export {gesture} from './src/onfoot/chad/gesture'");
const driver=make('ultra'),root=driver.group;
root.userData.directed=true;
const mesh=root.getObjectByName('Tailoring'),skeleton=mesh.skeleton;
const geometry=mesh.geometry,position=geometry.getAttribute('position');
const vertices=(name,condition)=>{
  const ids=[];
  for(const {part,start,end} of geometry.userData.ranges){
    if(!name.test(part))continue;
    for(let i=start;i<end;i++){
      if(condition(position.getX(i),position.getY(i),position.getZ(i)))ids.push(i);
    }
  }
  assert(ids.length,'Missing geometry for '+name);
  return ids;
};
const grips=['R','L'].map((side,k)=>{
  const h=k?1.218:1.123,s=k?-1:1;
  return {side,best:Infinity,time:0,
    button:vertices(/^silver$/,(x,y,z)=>Math.abs(x-.055*s)<.014&&Math.abs(y-h)<.014&&z>.09),
    fingertips:vertices(new RegExp('^hand'+side+' (index|thumb)$'),(_x,y)=>y<.801)};
});
const v=new Vector3(),centroid=new Vector3(),offset=new Vector3();
// Each silver button has a 9 mm radius and stands 4 mm proud of the coat.
// Check proximity to the centre and independently reject a misplaced hand.
const close=distance=>assert(distance<.014,'Hand misses the jacket button');
const point=i=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
for(let i=0;i<120;i++)driver.update(1/60);
for(let i=0;i<100;i++){
  const time=i/60;
  driver.update(1/60);
  gesture(skeleton.bones,'button',time);
  root.updateMatrixWorld(true);skeleton.update();
  for(const grip of grips){
    centroid.set(0,0,0);
    for(const id of grip.button)centroid.add(point(id));
    centroid.divideScalar(grip.button.length);
    for(const id of grip.fingertips){
      const d=offset.copy(point(id)).sub(centroid).length();
      if(d<grip.best){
        grip.best=d;grip.time=time;grip.offset=offset.toArray();
      }
    }
  }
}
driver.dispose();
for(const {side,best,time,offset} of grips){
  close(best);
  if(process.argv.includes('--self-test')){
    const miss=Math.hypot(offset[0],offset[1],offset[2]+.04);
    assert.throws(()=>close(miss),/misses the jacket/);
    console.log(side,'detected 40 mm forward displacement');
  }
  console.log(side,'closest fingertip to button centre',+(best*1000).toFixed(1),'mm at',+time.toFixed(2),'s, offset mm',offset.map(n=>+(n*1000).toFixed(1)));
}
