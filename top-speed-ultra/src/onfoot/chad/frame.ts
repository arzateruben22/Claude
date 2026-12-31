import {B,BONES,type Rig} from '../people/body';
import type {Point} from './sculpt';
import {step} from './sculpt';
import * as T from 'three';

// 1.88 m, bind pose in metres, left in +X. The names and parents are the
// animator's own. The jaw joint is above the throat on the head axis.
export const chin=1.6375;
export function frame():Rig{
  const J:Point[]=new Array(BONES.length);
  J[B.root]=[0,0,0];J[B.hips]=[0,1.005,0];J[B.spine]=[0,1.135,0];J[B.chest]=[0,1.325,-.008];
  J[B.neck]=[0,1.538,-.014];J[B.head]=[0,1.69,-.008];
  for(const sd of [1,-1]){
    const a=sd>0?B.clavL:B.clavR,l=sd>0?B.thighL:B.thighR;
    J[a]=[sd*.062,1.503,-.007];J[a+1]=[sd*.224,1.49,-.008];J[a+2]=[sd*.255,1.178,-.016];
    J[a+3]=[sd*.254,.892,.043];J[a+4]=[sd*.255,.792,.055];J[a+5]=[sd*.235,.855,.084];
    J[l]=[sd*.093,.989,0];J[l+1]=[sd*.103,.519,.008];J[l+2]=[sd*.103,.091,0];J[l+3]=[sd*.112,.034,.129];
  }
  const dU:Point=[.099,-.995,-.025],dFore:Point=[-.003,-.98,.202];
  return {
    H:1.88,s:1.88/1.75,ws:1.048,joints:J,field:null,head:null,sigma:new Float64Array(BONES.length),
    armAngle:.099,legAngle:.022,neckSeam:chin,
    wrist:[{p:J[B.handL],n:dFore},{p:J[B.handR],n:[.003,-.98,.202]}],
    heel:0,pitch:0,toeBend:0,
    dims:{hipY:.989,kneeY:.519,ankleY:.091,crotchY:.871,waistY:1.135,chestY:1.325,shoulderY:1.49,navelY:1.104,hipHalf:.192,waistHalf:.169,chestHalf:.211,shoulderX:.224,thighR:.091,seatZ:-.133,bellyZ:.116,chestZ:.149,upperArm:.314,foreArm:.292,thigh:.47,shin:.428,foot:.29,handLen:.188},
    fat:{T:.007,belly:.01,hip:.008,thigh:.009,arm:.006,chest:.006,neck:.004},
    limb:{dU,dFore,sh:J[B.armL],el:J[B.foreL],wr:J[B.handL],dL:[.021,-1,0],hip:J[B.thighL],knee:J[B.shinL],ankle:J[B.footL],toe:J[B.toeL],neckR:.059,neckBase:J[B.neck],neckTop:J[B.head],footLen:.29},
    footLocal:(p:Point)=>[p[0]-.103,p[1]-.091,p[2]],male:true
  } as unknown as Rig;
}
export function skinSuit(geo:T.BufferGeometry){
  const pos=geo.attributes.position;
  const j=new Uint16Array(4*pos.count),w=new Float32Array(4*pos.count);
  const ranges=geo.userData.ranges as {part:string;start:number;end:number}[];
  let ri=0;
  for(let i=0;i<pos.count;i++){
    while(ri+1<ranges.length&&ranges[ri+1].start<=i)ri++;
    const part=ranges[ri].part,x=pos.getX(i),y=pos.getY(i);
    const arm=x>0?B.armL:B.armR,leg=x>0?B.thighL:B.thighR;
    let a=B.hips,b=B.spine,t=step(1.025,1.21,y);
    if(/^sleeve|^cuff/.test(part)){
      // The top of a tailored sleeve hangs from the clavicle. Let the
      // arm turn below the seam without rolling the cap up as a unit.
      if(y>1.406){ a=arm;b=arm-1;t=.91*step(1.406,1.55,y)*step(.335,.18,Math.abs(x)) }
      else{a=arm;b=arm+1;t=step(1.24,1.108,y)}
    }else if(/^hand|^watch/.test(part)){
      a=arm+1;b=arm+2;t=step(.914,.86,y);
      if(part.startsWith('watch')){a=arm+1;b=a;t=0}
      else if(part.includes('thumb')){a=arm+2;b=arm+4;t=step(.855,.819,y)}
      else if(y<.818){a=arm+2;b=arm+3;t=step(.818,.77,y)}
    }else if(part.startsWith('shoe')){
      a=leg+2;b=leg+3;t=step(.112,.172,pos.getZ(i));
    }else if(part.startsWith('trouser')){
      if(y>.8){a=B.hips;b=leg;t=step(1.01,.843,y)}
      else if(y<.19){a=leg+1;b=leg+2;t=.6*step(.18,.09,y)}
      else{a=leg;b=leg+1;t=step(.594,.445,y)}
    }else if(part==='neck'){
      if(y<1.636){a=B.chest;b=B.neck;t=step(1.581,1.636,y)}
      else{a=B.neck;b=B.head;t=step(1.636,1.707,y)}
    }else if(y<1.042){
      // Share the skirt of the jacket with the thigh lifting underneath it.
      // Taper to zero at the fastening, back vent and centre line.
      a=B.hips;b=leg;
      t=step(1.042,.904,y)*step(.003,.078,Math.abs(x))*(.25+.46*step(-.063,.085,pos.getZ(i)));
    }else if(y>1.21){a=B.spine;b=B.chest;t=step(1.21,1.42,y)}
    j[i*4]=a;j[i*4+1]=b;w[i*4]=1-t;w[i*4+1]=t;
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(j,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));
}
