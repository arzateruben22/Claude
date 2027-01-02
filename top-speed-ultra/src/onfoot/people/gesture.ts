// Original gesture timing. Pose over ordinary breathing and weight shift.
// Nothing in a gesture owns the character's position or the camera.
import * as THREE from 'three';
import { B, type Rig } from './body';
import { reachPalm } from './meeting';
import { DEG } from './math';
import { holds, type HandPoseName } from '../blocky/grip';

export const waves = ['small-wave','wave','high-wave','two-fingers','lazy-wave','both-hands','beckon','goodbye'] as const;
export const signals = [...waves,'point','shrug','thumbs-up','fist-bump','handshake','high-five','hug','laugh-lean','facepalm','fold','pockets','sleeve','watch','photo','selfie',
  'pay','tray','door','lean-wall','lean-car','lean-rail','cover-ear','startle','look-up','film-car'] as const;
export type Signal = typeof signals[number];
const d=DEG;
const aim=new THREE.Vector3();
function anchor(b: THREE.Bone[],left: boolean,bone: number,w: number,x: number,y: number,z: number) {
  if(w<.001)return;
  const basis=b[bone];
  basis.updateWorldMatrix(true,false);
  aim.set(x,y,z).applyMatrix4(basis.matrixWorld);
  reachPalm(b,left,aim,w);
}
const X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1);
const a=new THREE.Vector3(), q=new THREE.Quaternion(), e=new THREE.Quaternion();
const s=(t: number)=>t<=0?0:t>=1?1:t*t*(3-2*t);
function tilt(b: THREE.Bone, axis: THREE.Vector3, angle: number) {
  b.quaternion.multiply(q.setFromAxisAngle(axis,angle*d));
}
function hand(b: THREE.Bone[],side: -1|1,rest: number,weight: number,
              out: number,fwd: number,turn: number,elbow: number,wrist: number,roll: number,
              grip: HandPoseName='rest',showPalm=0) {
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
  if(showPalm) {
    // Turn the palm toward the other person. Share this axial rotation
    // with the forearm so the wrist alone never has to turn 70 degrees.
    a.set(-side*Math.sin(rest),-Math.cos(rest),0);
    const angle=-side*d*showPalm*weight;
    lower.quaternion.multiply(q.setFromAxisAngle(a,.72*angle));
    palm.quaternion.multiply(q.setFromAxisAngle(a,.28*angle));
  }
  if(weight>.3&&grip!=='rest')holds(palm,grip);
}

export class Signals {
  name: Signal|null=null;
  private age=0;
  private salt: number;
  private fade=1;
  // The other arm is free, but a yawn or scratch should not compete
  // with a wave. Ease the old gesture back in after releasing the elbow.
  get priority() {
    return this.name ? s(this.fade)*s((this.age-.17)/.30)*s((2.17-this.age)/.48) : 0;
  }
  constructor(private rig: Rig, seed: number) {
    this.salt=.5+.5*Math.sin(seed*41.13);
  }
  start(name: Signal, wait=0) {
    if(this.name)return;
    this.age=-Math.max(0,wait);this.fade=1;this.name=name;
  }
  private shelter=0;
  // A stationary gesture yields to walking. The rain cover can stay
  // up while a walker changes speed or crosses a door threshold.
  rain(b:THREE.Bone[],dt:number,outside:boolean) {
    if(!outside&&this.shelter===0)return;
    const want=outside&&!this.name ? 1 : 0;
    this.shelter+=(want-this.shelter)*(1-Math.exp(-dt/(want?.36:.26)));
    if(!want&&this.shelter<.001){this.shelter=0;return}
    const k=s(this.shelter);
    tilt(b[B.spine],X,5.6*k);tilt(b[B.neck],X,5.9*k);
    tilt(b[B.clavR],Z,-6*k);tilt(b[B.clavL],Z,9*k);
    // There is no fixed contact point above the head. Keeping the
    // elbow on its anatomical hinge avoids a flip at full extension.
    hand(b,-1,this.rig.armAngle,k,28,124,12,48,-19,-17,'open',35);
  }
  step(b: THREE.Bone[],dt: number,move: boolean) {
    const name=this.name;
    if(!name)return;
    this.age+=dt;
    // The facepalm releases both the shoulder stroke and a constrained
    // reach to the head. Ease that longer path for one extra fraction of
    // a tick. Walking still starts immediately.
    const release = name === 'facepalm' ? .304 : .29;
    if(move||this.fade<1)this.fade=Math.max(0,this.fade-dt/release);
    if(this.age<0)return;
    if(this.fade<=0||this.age>=2.2){this.name=null;return}
    const t=this.age,k=s(this.fade), look=k*s(t/.21)*s((2.03-t)/.41);
    const w=k*s((t-.17)/.42)*s((2.13-t)/.53);
    const follow=k*s((t-.25)/.46)*s((2.18-t)/.49);
    const u=s((t-.47)/1.07);
    const beat=Math.sin(Math.PI*(3.8+.6*this.salt)*u)*Math.sin(Math.PI*u)*(1.16-.29*u);
    const lag=Math.sin(Math.PI*(3.8+.6*this.salt)*u-.64)*Math.sin(Math.PI*u);
    const nod=s((t-.27)/.17)*s((.85-t)/.29);
    const n=waves.indexOf(name as typeof waves[number]);
    const r=this.rig.armAngle, size=this.rig.s, depth=this.rig.dims.bellyZ;
    tilt(b[B.neck],Y,-5.5*look);
    tilt(b[B.head],X,(name==='lazy-wave'?9:2.1)*nod*k);
    tilt(b[B.head],Z,-2.1*look);
    tilt(b[B.spine],Z,1.6*w);
    tilt(b[B.chest],Y,-6*w);
    if(n>=0) {
      const high=n===2||n===5;
      const low=n===0||n===4;
      const lazy=n===4;
      const bend=n===6 ? 81+22*beat : high ? 27+9*beat : lazy ? 40 : low ? 23 :
        n===3 ? 98+5*beat : n===7 ? 84+11*beat : 99+10*beat;
      const lift=n===5 ? 124+6*beat : high ? 137 : lazy ? 15 : low ? 9 :
        n===6 ? 43 : n===7 ? 73 : n===3 ? 51 : 66;
      const wind=high ? 10 : low ? 3 : 5;
      const roll=(lazy?7:low?15:n===3?8:18)*lag;
      tilt(b[B.clavR],Z,-(high ? 8 : 3)*w);
      tilt(b[B.chest],Z,wind*.29*beat*w);
      tilt(b[B.spine],Y,(high?-6:-2.8)*follow);
      tilt(b[B.clavR],Y,-(3.2+2.8*beat)*w);
      hand(b,1,r,w,low?17:high?39:31+wind*beat,lift,low?3:-14,bend,lag*(n===6?26:10),roll,n===3?'peace':'open',low?-30:n===6?-28:high?63:58);
      // Sweep around the upper arm, not the elbow hinge. The elbow can
      // stay almost in place while the wrist swings across the eye line.
      if(!low&&n!==6) {
        const sweep=n===3?8:high?12:n===7?25:22;
        a.set(-Math.sin(r),-Math.cos(r),0);
        tilt(b[B.armR],a,sweep*beat*w);
      }
      if(n===5)hand(b,-1,r,follow,41-9*lag,130,-11,34-12*lag,7*beat,-19*beat,'open',66);
      else {
        // The other shoulder recedes and the elbow unlocks a little
        // behind the rising hand. The second hand trails the first.
        tilt(b[B.clavL],Y,4*follow);
        tilt(b[B.armL],X,5*follow);
        tilt(b[B.foreL],X,-(8+lag*3)*follow);
      }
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
        tilt(b[B.spine],X,3.4*follow);
        tilt(b[B.head],X,7*w+5*follow*s((t-.68)/.85));
        hand(b,1,r,w,22,45,31,111,23,-6,'open');
        anchor(b,false,B.head,w,-.073*size,(this.rig.H-this.rig.neckSeam)*(.56-.12*s((t-.83)/.71)),Math.max(.182*size,this.rig.limb.neckR*2.25)+.052);
        break;
      case 'fold':
        hand(b,1,r,w,10,38,54,108,3,-13,'lap');
        hand(b,-1,r,follow,14,30,61,102,9,-18,'lap');
        anchor(b,false,B.chest,w,.103*size,.023*size,depth+.085);
        anchor(b,true,B.chest,follow,-.086*size,.176*size,depth+.09);
        break;
      case 'pockets':
        hand(b,1,r,w,8,-19,14,42,6,-6,'lap'); hand(b,-1,r,follow,8,-19,12,47,5,-6,'lap');
        for(let i=0;i<2;i++)anchor(b,!!i,B.hips,i?follow:w,(i?1:-1)*(this.rig.dims.hipHalf+.041),.092*size,depth*.7);
        break;
      case 'watch':case 'sleeve':
        tilt(b[B.head],X,21*follow);tilt(b[B.head],Y,10*w);
        hand(b,-1,r,w,21,45,51,85,4,15,'fist');
        anchor(b,true,B.chest,w,-.042*size,.107*size,depth+.165);
        if(name==='sleeve') {
          hand(b,1,r,follow,8,33,51,79+5*lag,4,0,'pinch');
          anchor(b,false,B.chest,follow,.017*size,.133*size,depth+.247+lag*.024);
        }
        break;
      case 'cover-ear':
        tilt(b[B.neck],Z,-7*follow);tilt(b[B.clavL],Z,7*w);
        hand(b,-1,r,w,32,56,8,102,-21,7,'open',26);
        anchor(b,true,B.head,follow,.224*size,.141*size,.012*size);
        break;
      case 'look-up':
        tilt(b[B.spine],X,-6*w);tilt(b[B.head],X,-11*look);
        tilt(b[B.clavL],Z,3*follow);
        hand(b,-1,r,follow,29,76,17,70,-19,-18,'open',42);break;
      case 'startle': {
        // Recoil over the rear foot. Keep navigation and the planted
        // shoes intact. Let the palms come down at different times.
        const flinch=s((t-.11)/.24)*s((.95-t)/.52)*k, lower=s((t-.64)/.39);
        tilt(b[B.head],X,9*flinch);
        tilt(b[B.spine],X,-11*flinch+4*follow);tilt(b[B.chest],Y,8*flinch);
        tilt(b[B.clavL],Z,8*flinch);tilt(b[B.clavR],Z,-7*flinch);
        hand(b,1,r,w,27,61-28*lower,9,64+8*lower,-33,5,'open',70);
        hand(b,-1,r,follow*(1-.72*lower),28,74,-6,48,-34,-11,'open',69);break;
      }
      case 'pay': case 'tray': case 'door': {
        // Tap the counter, lift from a tray or turn a handle, then draw
        // the wrist back towards the hip. The head anticipates the elbow.
        const pay=name==='pay', pull=name==='door', high=s((t-.88)/.41), back=s((t-1.0)/.48);
        const dip=pay?s((t-.58)/.28)*s((1.06-t)/.14):0;
        tilt(b[B.head],X,(pull?11:16)*look);
        tilt(b[B.spine],X,(7-5*back)*w);
        tilt(b[B.chest],Y,14*w);
        tilt(b[B.clavR],Y,(-12+6*back)*w);
        tilt(b[B.foreL],X,-12*follow);
        const twist=pull?s((t-.53)/.23)*s((1.41-t)/.24):0;
        hand(b,1,r,w,10,51-17*back,13,39+37*back,5+13*dip,5-22*twist,
          pay?'pinch':pull?'stick':t<.62?'open':'cup',pull?32:15);
        anchor(b,false,B.chest,w,(-.16-.052*back)*size,
          (-.092-.037*dip+(pull?-.035:pay?0:.138)*high)*size,
          depth+(.343-.231*back)*size);
        break;
      }
      case 'lean-wall': case 'lean-car': case 'lean-rail': {
        const wall=name==='lean-wall', rail=name==='lean-rail';
        tilt(b[B.spine],Z,(wall?8:rail?-1:5)*w);
        tilt(b[B.spine],X,(wall?-5:rail?13:8)*w);
        tilt(b[B.neck],X,(wall?3:-7)*follow);
        tilt(b[B.head],Y,(wall?19:9)*follow);
        tilt(b[B.clavR],Z,(-5-3*lag)*w);
        if(wall) {
          hand(b,1,r,w,37,-24,4,34,-4,-11,'open');
          hand(b,-1,r,follow,12,-9,11,36,4,2,'lap');
        } else if(rail) {
          hand(b,1,r,w,14,40,14,40,-13,4,'open');
          hand(b,-1,r,follow,25,39,24,52,-10,1,'open');
          anchor(b,false,B.chest,w,-.235*size,-.162*size,depth+.291*size);
          anchor(b,true,B.chest,follow,.189*size,-.162*size,depth+.279*size);
        } else {
          hand(b,1,r,w,43,3,1,33,-18,-12,'open');
          hand(b,-1,r,follow,10,-15,18,56,8,0,'lap');
        }
        break;
      }
      case 'film-car': case 'selfie': case 'photo':
        tilt(b[B.head],X,-4*w);
        hand(b,1,r,w,15,64,12,name==='selfie'?41:69,-15,9,'phone');
        if(name==='photo'||name==='film-car') {
          hand(b,-1,r,follow,11,59,25,73,-13,2,'phone');
          for(let i=0;i<2;i++)anchor(b,!!i,B.neck,i?follow:w,(i?1:-1)*.106,.061*size,.371*size);
        } else {
          anchor(b,false,B.neck,w,-.221*size,.119*size,.457*size);
          tilt(b[B.head],Y,-15*follow);
        }
    }
  }
}
