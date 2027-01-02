import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Look} from '../blocky/spec';
import {cut,dye} from './outfit';
import {B} from '../people/body';
import {makeSkeleton} from '../people/skeleton';
import {frame,chin,skinSuit} from './frame';
import {step} from './sculpt';
import {chadHead} from './head';
import {Surface,type Level} from './mesh';
import {hand} from './hands';
import {trousers} from './trousers';
import {lining} from './lining';
import {jacket,sleeves,shoulderSlope} from './tailoring';

// Fit the normals of the two moving surfaces to the same soft tissue
// at the back of the jaw. Work in the neutral skeleton's coordinates.
// The overlap is broad at the mastoid and narrows toward the chin.
function jawTransition(geometry:T.BufferGeometry,skull:boolean){
  const {position:p,normal:n,color:c}=geometry.attributes;
  const section=geometry.userData.ranges.find((r:{part:string})=>r.part===(skull?'skin':'neck'));
  const dir=new T.Vector3(),soft=new T.Vector3();
  for(let i=section.start;i<section.end;i++){
    const y=1000*(p.getY(i)+(skull?chin:0));
    if(y<1616||y>1733)continue;
    const x=1000*p.getX(i),z=1000*p.getZ(i)+(skull?19:0);
    if(z>63||z< -82)continue;
    // The jaw rises steeply in front of the ear then levels out
    // under the occiput. Match its slope on both sides of the join.
    const surface=1688-.568*z-6.65*Math.tanh(z/14)-.316*Math.max(0,-z-13);
    const rear=step(32,-6,z);
    const falloff=step(21+11*rear,5,Math.abs(y-surface))*step(63,44,z)*step(-82,-69,z);
    if(!falloff)continue;
    soft.set(x,-32+19*rear,(z+6)*.85-12).normalize();
    dir.fromBufferAttribute(n,i);
    const blend=falloff*(.62+.289*rear)*step(-.25,.28,dir.dot(soft));
    dir.lerp(soft,blend).normalize();
    n.setXYZ(i,dir.x,dir.y,dir.z);
    // Carry the shadow behind the ear through the moving overlap.
    if(skull){
      const shade=1-falloff*step(29,-5,z)*(.14+.251*step(-8,-43,z));
      c.setXYZ(i,c.getX(i)*shade,c.getY(i)*shade,c.getZ(i)*shade);
    }
  }
}

export function chadBody(q:Level,look?:Look) {
  const root=new T.Group(),sk=makeSkeleton(frame()),s=new Surface();
  root.name='Chad · '+q;
  const top=look?.pieces?.top;
  jacket(s,q,!!top&&top!=='plum_double_breasted');
  if(look)cut(s,q,look);
  for(const side of [1,-1]){
    sleeves(s,q,side,!!top&&!look?.outer);
    trousers(s,side,q);
    hand(s,side,q);
  }
  shoulderSlope(s);
  lining(s);
  if(look)dye(s,look);
  const portrait=chadHead(q,top);
  portrait.position.set(0,chin-1.69,.027);
  // The neck samples the same atlas as the face. All other clothing
  // vertices sample its white swatch, retaining their original colours.
  // Portrait owns the shared texture and releases it with the figure.
  const head=portrait.getObjectByName('Portrait') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const suit=s.finish('Suit',new T.MeshStandardMaterial({vertexColors:true,roughness:.69,map:head.material.map}));
  let geo=suit.geometry,mat=suit.material;
  jawTransition(head.geometry,true);
  jawTransition(geo,false);
  skinSuit(geo);
  if(q==='far'){
    // Distant silhouette and face share one material and the last bone.
    const h=head.geometry, count=h.attributes.position.count;
    const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let k=0;k<count;k++){indices[k*4]=B.head;weights[k*4]=1}
    h.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
    h.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    h.translate(0,chin,.019);
    const joined=mergeGeometries([geo,h]);
    if(!joined)throw new Error('Chad distant mesh assembly failed');
    mat.dispose();mat=head.material;h.dispose();geo.dispose();geo=joined;
  }else sk.bones[B.head].add(portrait);
  const actor=new T.SkinnedMesh(geo,mat);
  actor.name='Tailoring';
  root.add(sk.root,actor);
  root.updateMatrixWorld(true);
  actor.bind(sk.skeleton);
  actor.frustumCulled=false;
  return root;
}
