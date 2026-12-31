// A review-only solver for asymmetric block hands and the separate finger
// rigs. The basic two-person rig test uses small spherical markers. Here
// we measure the actual skinned surface against the shared plane.
import * as THREE from 'three';
import type {Person} from '../../../src/onfoot/people';
import {B} from '../../../src/onfoot/people/body';
import {handPoint,reachPalm} from '../../../src/onfoot/people/meeting';

// Four skin weights or indices, including interleaved attributes.
export function value(a:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,i:number,k:number){
  return k===0?a.getX(i):k===1?a.getY(i):k===2?a.getZ(i):a.getW(i);
}
const v=new THREE.Vector3(), desired=new THREE.Vector3(), delta=new THREE.Vector3();
function surface(p:Person,left:boolean) {
  const hands:{m:THREE.SkinnedMesh,indices:number[]}[]=[];
  const which=left?/^(hand|fing|thumb|index|middle|ring|little)[0-2]?L$/:/^(hand|fing|thumb|index|middle|ring|little)[0-2]?R$/;
  p.group.traverseVisible(o=>{
    const m=o as THREE.SkinnedMesh;if(!m.isSkinnedMesh)return;
    const attrs=m.geometry.attributes,si=attrs.skinIndex,sw=attrs.skinWeight;
    if(!si||!sw)return;
    const selected=m.skeleton.bones.map(n=>which.test(n.name));
    const indices:number[]=[];
    for(let i=0;i<si.count;i++) {
      let at=0;
      for(let j=1;j<4;j++)if(value(sw,i,j)>value(sw,i,at))at=j;
      if(selected[value(si,i,at)])indices.push(i);
    }
    if(indices.length)hands.push({m,indices});
  });
  return hands;
}
export function touchSkin(p:Person) {
  const hands=[surface(p,false),surface(p,true)];
  return function touch(b:THREE.Bone[],left:boolean,at:THREE.Vector3,axis:THREE.Vector3,sign:number,k:number) {
    const hand=b[left?B.handL:B.handR],sel=hands[left?1:0];
    const approx=hand.userData.palmAt?.length() ? .052 : .128;
    desired.copy(at).addScaledVector(axis,-sign*approx);
    reachPalm(b,left,desired,k);
    if(!sel.length||k<.28)return;
    const strength=k*k;
    for(let pass=0;pass<5;pass++) {
      // Fit a small contact patch. Average the material nearest the
      // leading surface so a change in the leading vertex won't pop.
      let sum=0,far=-Infinity;
      hand.updateWorldMatrix(true,true);delta.setScalar(0);
      for(let n=0;n<sel.length;n++){
        const {m,indices}=sel[n];m.updateWorldMatrix(true,false);
        for(let i=0;i<indices.length;i++){
          m.getVertexPosition(indices[i],v);
          v.applyMatrix4(m.matrixWorld).sub(at);
          const d=sign*v.dot(axis);
          if(d>far) {
            const reduce=Math.exp((far-d)/.008);
            sum*=reduce;delta.multiplyScalar(reduce);far=d;
          }
          if(d<far-.06)continue;
          const w=Math.exp((d-far)/.008);
          delta.addScaledVector(v,w);sum+=w;
        }
      }
      delta.multiplyScalar(1/sum);
      delta.addScaledVector(axis,-delta.dot(axis));
      delta.clampLength(0,.045).multiplyScalar(.6);
      delta.addScaledVector(axis,sign*(far+.00025));
      if(delta.lengthSq()<.0000005)break;
      handPoint(b,left,desired).sub(delta);
      reachPalm(b,left,desired,strength);
    }
  };
}
