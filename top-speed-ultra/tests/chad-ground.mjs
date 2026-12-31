// node tests/chad-ground.mjs --self-test
// Real skinned driver, crowded and empty venue batches. No WebGL required.
import assert from 'node:assert/strict';
import {Group,InstancedMesh,Matrix4,MeshBasicMaterial,PlaneGeometry} from 'three';
import {load} from './chad-load.mjs';
const {make,groundChad,dressForVenue}=await load("export {groundChad,dressForVenue} from './src/onfoot/chad/venue'");
const batch=new InstancedMesh(new PlaneGeometry(1,1),new MeshBasicMaterial(),12);
const first=new Matrix4().makeTranslation(12,0,7),matrix=new Matrix4();
const reset=n=>{batch.count=n;batch.visible=n>0;for(let j=0;j<n;j++)batch.setMatrixAt(j,first)};
const check=(n,k)=>{
  assert.equal(batch.count,n+k,'Incorrect number of contact stamps');
  assert.equal(batch.visible,n+k>0);
  for(let j=0;j<n;j++){
    batch.getMatrixAt(j,matrix);
    assert(matrix.equals(first),'Crowd shadow moved');
  }
  for(let j=n;j<n+k;j++){
    batch.getMatrixAt(j,matrix);
    const e=matrix.elements;
    assert(Math.abs(e[13]-.12)<1e-5&&Math.hypot(e[12]-1,e[14]-2)<.35,'Stamp detached from driver');
  }
};
for(const tier of ['retro','ultra']){
  const driver=make(tier),actor=driver.group;
  actor.position.set(1,.1,2);actor.rotation.y=-1.22;actor.userData.floor=.1;
  for(let j=0;j<90;j++)driver.update(1/60);
  const body=actor.getObjectByName('Tailoring'),a=body.geometry.getAttribute('color');
  const before=a.array.slice(),mesh=body.geometry;
  dressForVenue(actor,true);
  const low=a.array.slice();
  let hands=0,jackets=0,shirts=0;
  for(const {part,start,end} of mesh.userData.ranges){
    for(let i=start;i<end;i++){
      const j=i*3;
      if(/^hand/.test(part)){
        assert.equal(a.getX(i),before[j]);assert.equal(a.getY(i),before[j+1]);assert.equal(a.getZ(i),before[j+2]);hands++;
      }
      if(part==='jacket'&&a.getZ(i)>before[j+2])jackets++;
      if(part==='shirt'&&a.getX(i)<before[j])shirts++;
    }
  }
  assert(hands&&jackets&&shirts);
  dressForVenue(actor,true);
  assert(a.array.every((v,i)=>v===low[i]),'Low colour applied twice');
  dressForVenue(actor,false);
  assert(a.array.every((v,i)=>v===before[i]),'HD colours were changed');
  for(const n of [0,3,9,10,12]){
    reset(n);
    const place=()=>groundChad(actor,batch,n,true),k=Math.min(3,12-n);
    place();check(n,k);place();check(n,k);
    actor.visible=false;place();check(n,0);actor.visible=true;
    body.layers.set(1);place();check(n,0);body.layers.set(0);
    place();groundChad(actor,batch,n,false);check(n,0);
    place();groundChad(new Group(),batch,n,true);check(n,0);
  }
  reset(3);
  const foot=actor.getObjectByName('footL');foot.position.y+=.25;
  groundChad(actor,batch,3,true);check(3,2);
  foot.position.y-=.25;
  if(process.argv.includes('--self-test')){
    groundChad(actor,batch,3,true);
    batch.count++;assert.throws(()=>check(3,3),/Incorrect number/);
    batch.count--;batch.setMatrixAt(0,matrix.makeTranslation(0,0,0));
    assert.throws(()=>check(3,3),/Crowd shadow/);
    batch.setMatrixAt(0,first);batch.setMatrixAt(3,matrix.makeTranslation(5,0,0));
    assert.throws(()=>check(3,3),/detached/);
  }
  console.log(tier,'driver stamps clear, repeated render, raised foot, hidden, HD, capacity and replacement checked.',hands,'hand vertices unchanged,',shirts,'shirt and',jackets,'jacket vertices adjusted on Low');
  driver.dispose();
}
batch.material.dispose();batch.geometry.dispose();batch.dispose();
