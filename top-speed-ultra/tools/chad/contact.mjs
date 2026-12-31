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
  return {side,best:Infinity,time:0,flare:0,drop:Infinity,lift:Infinity,
    button:vertices(/^silver$/,(x,y,z)=>Math.abs(x-.055*s)<.014&&Math.abs(y-h)<.014&&z>.09),
    fingertips:vertices(new RegExp('^hand'+side+' (index|thumb)$'),(_x,y)=>y<.801)};
});
const v=new Vector3(),centroid=new Vector3(),offset=new Vector3();
// Each silver button has a 9 mm radius and stands 4 mm proud of the coat.
// Check proximity to the centre and independently reject a misplaced hand.
const close=distance=>assert(distance<.014,'Hand misses the jacket button');
// During the pinch, measure perpendicular to the shoulder line so that
// the torso can turn without being mistaken for a flared elbow.
const relaxed=(flare,drop,lift)=>assert(flare<.081&&drop>.300&&lift>-.009,'Boxed elbow');
const point=i=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
// The fingertips can reach a button while a different part of the hand
// passes through the coat. Project the actual front triangles of the coat
// in the fixed review camera and check both hands, cuffs and lower sleeves.
const front=vertices(/^jacket$/,()=>true),jacket=new Set(front),faces=[];
const exposed=vertices(/^hand[LR]/,(_x,y)=>y<.91);
const cuffs=vertices(/^(sleeve|cuff)[LR]/,(_x,y)=>y<1.166);
const ids=[...front,...exposed,...cuffs],pts=[];
for(const n of ids)pts[n]=new Vector3();
const idx=geometry.index.array;
for(let j=0;j<idx.length;j+=3){
  const a=idx[j],b=idx[j+1],c=idx[j+2];
  if(jacket.has(a)&&jacket.has(b)&&jacket.has(c))faces.push([pts[a],pts[b],pts[c]]);
}
assert(faces.length>500&&exposed.length>1000&&cuffs.length>600);
function checkOverlap(frame){
  for(const id of ids)pts[id].copy(point(id));
  const bins=new Map(),row=y=>Math.floor(y*100);
  for(const f of faces){
    const [a,b,c]=f;
    if(Math.max(a.z,b.z,c.z)<.03)continue;
    const lo=row(Math.min(a.y,b.y,c.y)),hi=row(Math.max(a.y,b.y,c.y));
    for(let j=lo;j<=hi;j++){
      if(!bins.has(j))bins.set(j,[]);
      bins.get(j).push(f);
    }
  }
  function clear(p){
    for(const [a,b,c] of bins.get(row(p.y))??[]){
      if(p.x<Math.min(a.x,b.x,c.x)||p.x>Math.max(a.x,b.x,c.x))continue;
      const x=b.x-a.x,y=b.y-a.y,X=c.x-a.x,Y=c.y-a.y,det=x*Y-X*y;
      if(Math.abs(det)<1e-13)continue;
      const dx=p.x-a.x,dy=p.y-a.y,u=(dx*Y-dy*X)/det,t=(dy*x-dx*y)/det;
      if(u<0||t<0||u+t>1)continue;
      const z=a.z+u*(b.z-a.z)+t*(c.z-a.z);
      assert(z<=p.z,'Coat overlap at frame '+frame);
    }
  }
  for(const group of [exposed,cuffs])for(const n of group)clear(pts[n]);
  if(frame===47&&process.argv.includes('--self-test')){
    assert.throws(()=>clear(new Vector3(.04,1.17,.05)),/Coat overlap/);
    console.log('Detected a point behind the jacket front');
  }
}
for(let i=0;i<120;i++)driver.update(1/60);
for(let i=0;i<100;i++){
  const time=i/60;
  driver.update(1/60);
  gesture(skeleton.bones,'button',time);
  root.updateMatrixWorld(true);skeleton.update();
  checkOverlap(i);
  for(const grip of grips){
    if(time>=.78&&time<=.86){
      const arm=skeleton.getBoneByName('arm'+grip.side);
      const fore=skeleton.getBoneByName('fore'+grip.side);
      const wrist=skeleton.getBoneByName('hand'+grip.side);
      const upper=fore.position.clone().applyQuaternion(arm.quaternion);
      const lower=wrist.position.clone().applyQuaternion(fore.quaternion).applyQuaternion(arm.quaternion);
      grip.flare=Math.max(grip.flare,Math.abs(upper.x));
      grip.drop=Math.min(grip.drop,-upper.y);
      grip.lift=Math.min(grip.lift,lower.y);
    }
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
console.log('100 poses clear at the jacket front,',exposed.length,'hand and',cuffs.length,'sleeve vertices per pose');
for(const {side,best,time,offset,flare,drop,lift} of grips){
  console.log(side,'elbow out, down and wrist lift in mm',[flare,drop,lift].map(n=>+(n*1000).toFixed(1)));
  console.log(side,'closest fingertip to button centre',+(best*1000).toFixed(1),'mm at',+time.toFixed(2),'s, offset mm',offset.map(n=>+(n*1000).toFixed(1)));
  close(best);
  relaxed(flare,drop,lift);
  if(process.argv.includes('--self-test')){
    const miss=Math.hypot(offset[0],offset[1],offset[2]+.04);
    assert.throws(()=>close(miss),/misses the jacket/);
    assert.throws(()=>relaxed(flare+.06,drop,lift),/Boxed elbow/);
    assert.throws(()=>relaxed(flare,drop-.04,lift),/Boxed elbow/);
    console.log(side,'detected displaced hand, raised elbow and flared elbow');
  }
}
