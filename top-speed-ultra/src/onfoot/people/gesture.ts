// Original gesture timing. Pose over ordinary breathing and weight shift.
// Nothing in a gesture owns the character's position or the camera.
import * as THREE from 'three';
import { B } from './body';
import { DEG } from './math';
import { holds, type HandPoseName } from '../blocky/grip';

export const waves = ['small-wave','wave','high-wave','two-fingers','lazy-wave','both-hands','beckon','goodbye'] as const;
export const signals = [...waves,'point','shrug','thumbs-up','fist-bump','handshake','high-five','hug','laugh-lean','facepalm','fold','pockets','sleeve','watch','photo','selfie'] as const;
export type Signal = typeof signals[number];
const d=DEG;
const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1);
const a=new THREE.Vector3(), q=new THREE.Quaternion(), e=new THREE.Quaternion();
const s=(t: number)=>t<=0?0:t>=1?1:t*t*(3-2*t);
function tilt(b: THREE.Bone, axis: THREE.Vector3, angle: number) {
  b.quaternion.multiply(q.setFromAxisAngle(axis,angle*d));
}
function hand(b: THREE.Bone[],side: -1|1,rest: number,weight: number,
              out: number,fwd: number,turn: number,elbow: number,wrist: number,roll: number,
              grip: HandPoseName='rest') {
  if (weight<.001)return;
  const right = side===1;
  const upper=b[right?B.armR:B.armL],lower=b[right?B.foreR:B.foreL],palm=b[right?B.handR:B.handL];
  q.setFromAxisAngle(Z,side*(rest-out*d)).multiply(e.setFromAxisAngle(X,-d*fwd));
  q.multiply(e.setFromAxisAngle(Y,side*d*turn));
  upper.quaternion.slerp(q,weight);
  q.setFromAxisAngle(a.set(Math.cos(rest),-side*Math.sin(rest),0),-d*elbow);
  lower.quaternion.slerp(q,weight);
  q.setFromAxisAngle(X,d*wrist).multiply(e.setFromAxisAngle(Z,d*side*roll));
  palm.quaternion.slerp(q,weight);
  if(weight>.3&&grip!=='rest')holds(palm,grip);
}

export class Signals {
  name: Signal|null=null;
  private age=0;
  private salt: number;
  private fade=1;
  constructor(private rest: number, seed: number) {
    this.salt=.5+.5*Math.sin(seed*41.13);
  }
  start(name: Signal, wait=0) {
    if(this.name && this.age>.08&&this.age<1.75)return;
    this.age=-Math.max(0,wait);this.fade=1;this.name=name;
  }
  step(b: THREE.Bone[],dt: number,move: boolean) {
    const name=this.name;
    if(!name)return;
    this.age+=dt;
    if(move)this.fade=Math.max(0,this.fade-dt/.18);
    if(this.age<0)return;
    if(this.fade<=0||this.age>=2.2){this.name=null;return}
    const t=this.age,k=this.fade, look=k*s(t/.21)*s((2.03-t)/.41);
    const w=k*s((t-.17)/.42)*s((2.13-t)/.53);
    const follow=k*s((t-.25)/.46)*s((2.18-t)/.49);
    const u=s((t-.47)/1.07);
    const beat=Math.sin(Math.PI*(3.8+.6*this.salt)*u)*Math.sin(Math.PI*u);
    const lag=Math.sin(Math.PI*(3.8+.6*this.salt)*u-.64)*Math.sin(Math.PI*u);
    const nod=s((t-.27)/.17)*s((.85-t)/.29);
    const n=waves.indexOf(name as typeof waves[number]);
    const r=this.rest;
    tilt(b[B.neck],Y,-5.5*look);
    tilt(b[B.head],X,(name==='lazy-wave'?9:2.1)*nod*k);
    tilt(b[B.head],Z,-2.1*look);
    tilt(b[B.spine],Z,1.6*w);
    tilt(b[B.chest],Y,-6*w);
    if(n>=0) {
      const high=n===2||n===5;
      const low=n===0||n===4;
      const lazy=n===4;
      const bend=n===6 ? 81+22*beat : high ? 27+9*beat : lazy ? 40 : low ? 23 : 80+13*beat;
      const lift=n===5 ? 114+6*beat : high ? 124 : lazy ? 15 : low ? 9 : n===6 ? 43 : n===7 ? 63 : n===3 ? 41 : 53;
      const wind=high ? 8 : low ? 3 : 6;
      const roll=(lazy?7:low?15:n===3?8:21)*lag;
      tilt(b[B.clavR],Z,-(high ? 8 : 3)*w);
      tilt(b[B.chest],Z,wind*.31*beat*w);
      hand(b,1,r,w,low?17:high?39:31+wind*beat,lift,low?3:-14,bend,lag*(n===6?26:10),roll,n===3?'peace':'open');
      if(n===5)hand(b,-1,r,follow,41-9*lag,116,-11,34-12*lag,7*beat,-19*beat,'open');
      if(n===7)tilt(b[B.head],Y,-8*follow);
      return;
    }
    switch(name) {
      case 'point': hand(b,1,r,w,10,75,8,17,0,0,'point'); break;
      case 'shrug':
        tilt(b[B.clavR],Z,-11*w);tilt(b[B.clavL],Z,12*w);tilt(b[B.head],Z,6*look);
        hand(b,1,r,w,25,18,-32,83,-9,-16,'open');
        hand(b,-1,r,follow,22,17,-34,77,-8,-20,'open');break;
      case 'thumbs-up': hand(b,1,r,w,10,26,14,84,3,12,'thumb-up');break;
      case 'fist-bump': hand(b,1,r,w,13,53,16,38,2,-8,'fist');break;
      case 'handshake': hand(b,1,r,w,12,37+4*beat,16,35,2,-11,'cup'); break;
      case 'high-five': hand(b,1,r,w,27,82,4,56,-21,5,'open');break;
      case 'hug':
        hand(b,1,r,w,36,54,25,58,0,-5,'open');
        hand(b,-1,r,follow,30,67,19,52,-3,-7,'open');break;
      case 'laugh-lean':
        tilt(b[B.spine],X,(11+3*beat)*w);tilt(b[B.head],X,-6*look);
        hand(b,1,r,w,13,26,47,77,-12,18,'open');break;
      case 'facepalm':
        tilt(b[B.head],X,9*w);hand(b,1,r,w,22,45,31,111,23,-6,'open');break;
      case 'fold':
        hand(b,1,r,w,10,38,54,108,3,-13,'lap');
        hand(b,-1,r,follow,14,30,61,102,9,-18,'lap');break;
      case 'pockets':
        hand(b,1,r,w,8,-19,14,42,6,-6,'lap'); hand(b,-1,r,follow,8,-19,12,47,5,-6,'lap'); break;
      case 'watch':case 'sleeve':
        tilt(b[B.head],X,21*follow);tilt(b[B.head],Y,10*w);
        hand(b,-1,r,w,21,45,51,85,4,15,'fist');
        if(name==='sleeve')hand(b,1,r,follow,8,33,51,79+5*lag,4,0,'pinch');
        break;
      case 'selfie': case 'photo':
        tilt(b[B.head],X,-4*w);
        hand(b,1,r,w,15,64,12,name==='selfie'?41:69,-15,9,'phone');
        if(name==='photo')hand(b,-1,r,follow,11,59,25,73,-13,2,'phone');
    }
  }
}
