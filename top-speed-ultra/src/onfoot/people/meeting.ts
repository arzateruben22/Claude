// One world-space contact plane, evaluated after both actors have posed.
// Both wrists are solved from the same point. Rig and mesh lengths differ,
// so use the prop sockets on sculpted hands, the finger root on block hands.
import * as THREE from 'three';
import { B } from './body';
import { bring } from '../engine/hold-pose';

type Greeting = 'handshake'|'high-five'|'hug'|'fist-bump';
const wrist=new THREE.Vector3(), surface=new THREE.Vector3(), request=new THREE.Vector3();
const up=new THREE.Vector3(0,1,0);
const axis=new THREE.Vector3(), base=new THREE.Vector3(), point=new THREE.Vector3(), other=new THREE.Vector3();
const smooth=(x: number)=>x<=0?0:x>=1?1:x*x*(3-2*x);

export function handPoint(bones: THREE.Bone[],left: boolean,out: THREE.Vector3) {
  const hand=bones[left?B.handL:B.handR];
  hand.updateWorldMatrix(true,false);
  const palm=hand.userData.palmAt as THREE.Vector3|undefined;
  if(palm)out.copy(palm);
  else out.copy(bones[left?B.fingL:B.fingR].position).multiplyScalar(.72);
  return out.applyMatrix4(hand.matrixWorld);
}

export function reachPalm(bones: THREE.Bone[],left: boolean,where: THREE.Vector3,w: number) {
  const arm=bones[left?B.armL:B.armR],fore=bones[left?B.foreL:B.foreR],hand=bones[left?B.handL:B.handR];
  handPoint(bones,left,surface);
  request.copy(surface).lerp(where,w);
  for(let i=0;i<4;i++) {
    wrist.setFromMatrixPosition(hand.matrixWorld).add(request).sub(surface);
    bring(arm,fore,hand,wrist);
    handPoint(bones,left,surface);
    if(request.distanceToSquared(surface)<.000001)break;
  }
}

// t is measured from the gesture start. A caller must drop the pairing if
// either person leaves. Never drag the root, extend a bone or freeze input.
// Turn the plane across the palm. The wrists pass alongside one another
// while the broad inside edges of the hands meet, unlike a fist bump.
export const PALM_TURN=1.04;
type Touch=(bones:THREE.Bone[],left:boolean,plane:THREE.Vector3,normal:THREE.Vector3,dir:number,k:number)=>void;
export function meet(a: THREE.Bone[], b: THREE.Bone[], kind: Greeting,t: number,touchA?:Touch,touchB?:Touch) {
  const k=smooth((t-.21)/.42)*smooth((1.98-t)/.46);
  if(!k)return;
  a[B.root].getWorldPosition(base); b[B.root].getWorldPosition(other);
  axis.subVectors(other,base); axis.y=0;
  const d=axis.length();
  if(d<.1||d>1.26)return;
  axis.multiplyScalar(1/d); base.lerp(other,.5);
  const l=a[B.armR].getWorldPosition(wrist).y, r=b[B.armR].getWorldPosition(wrist).y;
  // At a longer reach the hands meet a little higher, giving short
  // forearms room to follow the downward stroke without straightening.
  const raised=.043*smooth((d-.58)/.16);
  const lift=kind==='high-five'?.11:kind==='hug'?-.08:kind==='handshake'?-.18+raised+.026*Math.sin((t-.68)*10):-.075;
  base.y=(l+r)*.5+lift;
  if(kind==='handshake'&&touchA&&touchB) {
    base.y-=.064;
    axis.applyAxisAngle(up,PALM_TURN);
  }
  const sides=kind==='hug'?2:1;
  for(let i=0;i<sides;i++) {
    const sr=i===1?1:-1;
    const width=kind==='hug'?sr*.37:0;
    // The rig-only fixture uses two 35 mm markers. A renderer can
    // supply the real contact patch instead.
    point.copy(base); point.x+=width*axis.z;point.z-=width*axis.x;
    if(touchA&&touchB){
      touchA(a,i===1,point,axis,1,k);
      touchB(b,kind==='hug'?i===0:false,point,axis,-1,k);
      continue;
    }
    point.addScaledVector(axis,-.035);
    reachPalm(a,i===1,point,k);
    point.addScaledVector(axis,.07);
    reachPalm(b,kind==='hug'?i===0:false,point,k);
  }
}
