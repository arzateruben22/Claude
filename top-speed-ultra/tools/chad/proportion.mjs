// node tools/chad/proportion.mjs
// Orthographic extents in millimetres. Use skin, not the sweep or the
// glasses, for head stature. A sleeve edge is not a shoulder joint.
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {load} from '../../tests/chad-load.mjs';
const {chadBody,make}=await load("export {chadBody} from './src/onfoot/chad/body'");
const point=new Vector3(),unit=n=>Math.round(n*10000)/10,ratio=n=>Math.round(n*100)/100;
function measure(root){
  root.updateMatrixWorld(true);
  const boxes={};
  const include=part=>(boxes[part]??=new Box3()).expandByPoint(point);
  const joint=key=>new Vector3().setFromMatrixPosition(root.getObjectByName(key).matrixWorld);
  const left=joint('armL'),right=joint('armR'),shoulderY=(left.y+right.y)*.5;
  // The widest part of both hanging arms sits below the sleeve crown.
  // Measure through the triangle edges instead of snapping to cloth rows,
  // which are placed differently in the two quality settings.
  const sections=[30,0,-55,-100].map(h=>({h,y:shoulderY+h*.001,min:Infinity,max:-Infinity}));
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry,coat=[];
    for(const {part,start,end} of g.userData.ranges??[]){
      for(let i=start;i<end;i++){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
        include('whole');
        if(mesh.name==='Portrait')include('portrait');
        if(['skin','neck','collar','jacket','shirt'].includes(part))include(part);
        if(['skin','lobe','helix','pinna','fold'].includes(part))include('ears');
        if(part==='jacket'||part.startsWith('sleeve')){
          coat[i]=point.clone();
        }
        if(part==='neck'&&Math.abs(point.y-shoulderY-.120)<.020)include('exposed');
      }
    }
    if(!coat.length)return;
    const indices=g.index.array;
    for(let i=0;i<indices.length;i+=3){
      for(let k=0;k<3;k++){
        const a=coat[indices[i+k]],b=coat[indices[i+(k+1)%3]];
        if(!a||!b)continue;
        for(const r of sections){
          if((a.y>r.y)===(b.y>r.y))continue;
          const x=a.x+(b.x-a.x)*(r.y-a.y)/(b.y-a.y);
          r.min=Math.min(r.min,x);
          r.max=Math.max(r.max,x);
        }
      }
    }
  });
  const width=k=>boxes[k].max.x-boxes[k].min.x;
  const height=k=>boxes[k].max.y-boxes[k].min.y;
  const m={body:unit(height('whole')),head:unit(height('skin')),heads:ratio(height('whole')/height('skin')),
    skullBreadth:unit(width('skin')),earSpan:unit(width('ears')),portraitBreadth:unit(width('portrait')),
    shoulderJoints:unit(left.x-right.x),jacket:unit(width('jacket')),
    jointWidths:ratio((left.x-right.x)/width('skin')),
    chin:unit(boxes.skin.min.y),collarTop:unit(boxes.collar.max.y),
    chinOverCollar:unit(boxes.skin.min.y-boxes.collar.max.y),
    chinOverShoulder:unit(boxes.skin.min.y-shoulderY),
    neckWidth:boxes.exposed?unit(width('exposed')):null};
  for(const {h,min,max} of sections)m['coatAt'+h]=unit(max-min);
  m.dressedWidths=ratio((sections[1].max-sections[1].min)/width('portrait'));
  assert(Object.values(m).every(Number.isFinite),'Missing measurement');
  return m;
}
for(const tier of ['ultra','retro']){
  const neutral=chadBody(tier);
  const bind=measure(neutral);
  console.log(tier,'bind',JSON.stringify(bind));
  // Reuse the game's chad-body figures while checking both poses.
  assert(bind.heads>=7.5&&bind.heads<=8,'Head to body proportion');
  assert(bind.shoulderJoints>=385&&bind.shoulderJoints<=525,'Shoulder joint spacing');
  const person=make(tier);
  person.play('idle');
  for(let i=0;i<90;i++)person.update(1/60);
  const standing=measure(person.group);
  console.log(tier,'standing',JSON.stringify(standing));
  assert(standing.heads>=7.5&&standing.heads<=8,'Standing head proportion');
  assert(standing.shoulderJoints>=385&&standing.shoulderJoints<=525,'Standing shoulder joints');
  person.dispose();
}
