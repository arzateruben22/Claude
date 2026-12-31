// Chad's small gestures are an overlay on the existing arm and eye tracks.
// No root motion or input hold. Angles in his local shoulder frame.
import {Euler,Quaternion,type Bone,MathUtils} from 'three';
import {B} from '../people/body';

export type Gesture='button'|'greet'|'watch'|'nod';
const turn=new Euler(),finish=new Quaternion();
export function gesture(bones:Bone[],action:Gesture,seconds:number,amount=1){
  if(seconds<0||amount<=0)return;
  const blend=(start:number,peak:number,hold:number,end:number)=>
    amount*MathUtils.smoothstep(seconds,start,peak)*(1-MathUtils.smoothstep(seconds,hold,end));
  const ease=(joint:number,w:number,x:number,y=0,z=0)=>{
    bones[joint].quaternion.slerp(finish.setFromEuler(turn.set(x,y,z,'ZXY')),w);
  };
  if(action==='nod'||action==='greet'){
    bones[B.head].rotateX(.104*blend(.04,.37,.4,.86));
    if(action==='nod')return;
    const w=blend(0,.54,1.02,1.62),bend=blend(.06,.5,1.18,1.6);
    ease(B.armR,w,-.91,.12,-.32);
    ease(B.foreR,bend,-1.96,-.05,.28);
    ease(B.handR,blend(.13,.64,1.01,1.55),-.31,1.26,.15*Math.sin(6*seconds));
    ease(B.fingR,w,-.03,0,.04);
    return;
  }
  if(action==='watch'){
    const w=blend(.02,.76,1.42,2.1);
    ease(B.armL,w,-.55,-.91,.28);
    ease(B.foreL,blend(.09,.7,1.5,2.1),-1.54,.87);
    ease(B.handL,w,.02,.41,.05);
    const glance=blend(.16,.83,1.28,1.91);
    bones[B.neck].rotateX(glance*.23);
    bones[B.head].rotateX(glance*.24);
    bones[B.head].rotateY(glance*.15);
    return;
  }
  // First close the jacket, then draw the other hand down the seam.
  for(const side of [1,-1]){
    const arm=side>0?B.armL:B.armR,delay=side===1?.095:0;
    const w=blend(delay,.56+delay,.95+delay,1.53+delay);
    const pinch=blend(.58,.78,.86,1.18);
    // Keep elbows out of the side seam. Fold the forearm toward the
    // overlap first and only then close the fingers over the button.
    const upper=side>0;
    ease(arm,w,upper ? -.036 : .057,-side*((upper ? 1.038 : 1.021)-.06*(1-pinch)),side*(upper ? .405 : .331));
    ease(arm+1,blend(delay,.51+delay,1.06+delay,1.53+delay),
      (upper ? -1.747 : -1.49)+.037*(1-pinch),-side*(upper ? .348 : .249));
    ease(arm+2,w,upper ? -.126 : -.175,side*(upper ? .06 : -.118),.015);
    ease(arm+3,w,0,0,-side*(.565+.23*pinch));
  }
  bones[B.head].rotateX(.19*blend(.06,.49,.78,1.31));
}
