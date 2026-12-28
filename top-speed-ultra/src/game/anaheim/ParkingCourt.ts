// Street distances. Keep reserved stalls in the existing opaque batch so
// parking rows do not claim traffic slots or add a draw to the approach.
import type { LotCar } from './VenueLots';
import { TRAFFIC_SPECS } from '../../preview/traffic';
import type { Batch } from './StreetMesh';

const shell = [0,1,5,0,5,4, 1,2,6,1,6,5, 2,3,7,2,7,6, 3,0,4,3,4,7, 4,5,6,4,6,7];
const tones = [.51,.51,.51,.51,1,1,1,1];

// Eight shared corners for masonry with a rolled top and dark contact line.
export function curb(b:Batch,x:number,y:number,z:number,w:number,h:number,d:number,a:number,c:number) {
  const u=Math.cos(a)*w/2, v=-Math.sin(a)*w/2;
  const i=Math.sin(a)*d/2, j=Math.cos(a)*d/2;
  const ring=(t:number)=>[x-u-i,t,z-v-j,x-u+i,t,z-v+j,x+u+i,t,z+v+j,x+u-i,t,z+v-j];
  b.patch(c,shell,[...ring(y-h/2),...ring(y+h/2)],tones);
}

// The lamp bake already samples ground vertices. Give the asphalt enough
// samples to catch the pools between stalls, fading under the parked cars.
export function asphalt(b:Batch,x0:number,z0:number,x1:number,z1:number,y:number) {
  const nx=Math.ceil((x1-x0)/7), nz=Math.ceil((z1-z0)/7);
  const corners:number[]=[], shade:number[]=[], index:number[]=[];
  for (let j=0;j<=nz;j++) for (let i=0;i<=nx;i++) {
    const k=shade.length;
    corners.push(x0+(x1-x0)*i/nx,y,z0+(z1-z0)*j/nz);
    shade.push(1+0.05*Math.sin(i*23+j*6)-0.05*Math.cos(j*1.9));
    if (j<nz && i<nx) index.push(k,k+nx+1,k+nx+2,k,k+nx+2,k+1);
  }
  // (the street's own asphalt, which is the tone both views share at the step out of the car: CabinStep.STEP_GROUND)
  b.patch(0x494c51,index,corners,shade);
}

export function pole(b:Batch,x:number,z:number,h:number,twin=true, northSouth=false) {
  const steel=0x393734;
  b.quad(0xbdb7ab,x-.25,-.04,z,x+.25,-.04,z,x+.25,.55,z,x-.25,.55,z);
  b.quad(0xbdb7ab,x,-.04,z-.25,x,-.04,z+.25,x,.55,z+.25,x,.55,z-.25);
  // Crossed silhouettes and a tapered fluted shaft.
  b.quad(steel,x-.11,.51,z,x+.11,.51,z,x+.076,h,z,x-.076,h,z);
  b.quad(steel,x,.51,z-.11,x,.51,z+.11,x,h,z+.076,x,h,z-.076);
  if (northSouth) {
    b.quad(steel,x,h,z-.95,x,h,z+.95,x,h-.12,z+.95,x,h-.12,z-.95);
    for (const v of [z-.95,z+.95]) {
      b.quad(steel,x,h,v-.43,x,h,v+.43,x,h-.16,v+.43,x,h-.16,v-.43);
      b.quad(-0xffe3ae,x-.25,h-.16,v-.35,x-.25,h-.16,v+.35,x+.25,h-.16,v+.35,x+.25,h-.16,v-.35);
      b.lamps.push({x,z:v});
    }
    return;
  }
  b.quad(steel,x-.95,h,z,x+.95,h,z,x+.95,h-.12,z,x-.95,h-.12,z);
  for (const dx of twin?[-.86,.86]:[0]) {
    const u=x+dx;
    b.quad(steel,u-.37,h,z,u+.37,h,z,u+.37,h-.16,z,u-.37,h-.16,z);
    b.quad(-0xffe3ae,u-.36,h-.16,z-.25,u-.36,h-.16,z+.25,u+.36,h-.16,z+.25,u+.36,h-.16,z-.25);
    b.lamps.push({x:u,z});
  }
}

/** how far in from the bumpers a parked car's nose and tail stand at height h: its lamps and its plate lie on these */
export const carNose=(kind:LotCar['kind'],h:number)=>.06*(h-.19)/(TRAFFIC_SPECS[kind].hood-.25);
export const carTail=(kind:LotCar['kind'],h:number)=>.05*(h-.19)/(TRAFFIC_SPECS[kind].deck-.25);

// Parked silhouettes echo the on-foot sedans, coupes and tall SUVs. Several
// rows can be seen side-on from the sidewalk, so keep the tyre profile.
/** A bay: a parked car, or an empty one: -1 its stop, -2 with an oil stain too, -3 the stain only (your own bay: the
 * stop would stand in the low nose of a fast car). */
export function stall(b:Batch,x:number,z:number,face:number,y:number,car:LotCar|-1|-2|-3) {
  const c=Math.cos(face), s=Math.sin(face);
  const p=(u:number,h:number,v:number)=>[x+c*u+s*v,y+h,z-s*u+c*v];
  if (typeof car==='number') {
    // A cast stop seen from aisle height. Its sunlit ridge rises toward the nose.
    if (car!==-3) {
      b.quad(0xd2ccc0,...p(-.9,0,-2),...p(.9,0,-2),...p(.9,.13,-2.18),...p(-.9,.13,-2.18));
      b.tone(.51,.51,1,1);
    }
    if (car!==-1) {
      b.quad(0x3a3937,...p(-.46,.006,-1.38),...p(-.21,.006,-.5),...p(.37,.006,-.78),...p(.22,.006,-1.52));
      b.tone(1.46,1.81,1.1,.95);
    }
    return;
  }
  const {kind,paint}=car;
  const {len,wid,roof,belt,wb,ws0,ws1,bl0,bl1}=TRAFFIC_SPECS[kind];
  const nose=len/2, w=wid/2;
  const ring=(hw:number,h:number,a:number,d:number)=>[...p(-hw,h,a),...p(-hw,h,d),...p(hw,h,d),...p(hw,h,a)];
  b.quad(0x1c1b1c,...ring(w+.14,.007,-nose-.08,nose+.08)); b.clear(4);
  // (owner, 2026-12-23: the parked cars up close) not a box to the waist: the bonnet rises to the screen and the boot
  // falls to the tail, for six faces more than the box (anaheim-lot-arrival.mjs keeps the lot's count)
  const {hood,deck}=TRAFFIC_SPECS[kind], w1=w-.03, h0=hood-.06, h1=deck-.06, a=-nose+.06, d=nose-.05;
  const rim=[...p(-w1,h0,a),...p(-w1,h1,d),...p(w1,h1,d),...p(w1,h0,a)];
  b.patch(paint,shell.slice(0,-6),[...ring(w,.19,-nose,nose),...rim],tones); b.clear(8);
  b.patch(paint,[0,4,7,0,7,3, 5,1,2,5,2,6, 0,1,5,0,5,4, 2,3,7,2,7,6],[...rim,...ring(w1-.03,belt,ws0,bl1)],[.94,.9,.9,.94,1.06,1.06,1.06,1.06]); b.clear(8);
  b.patch(0x2a3f4c,shell.slice(0,-6),[...ring(w-.08,belt,ws0,bl1),...ring(w-.23,roof,ws1,bl0)],
    [.24,.24,.24,.24,1.4,1.4,1.4,1.4]);
  b.quad(paint,...ring(w-.23,roof,ws1,bl0));
  for(const side of [-1,1]) {
    const u=side*w;
    for(const v of [-wb/2,wb/2]) {
      const edge=(a:number,h:number)=>p(u+side*.02,h,v+a);
      b.patch(0x141517,[0,1,2,0,2,3,0,3,4,0,4,5],
        [...edge(-.33,.32),...edge(-.18,.02),...edge(.18,.02),...edge(.33,.32),...edge(.18,.61),...edge(-.18,.61)]); b.clear(6);
    }
    const tail=(k:number,h:number)=>p(u*k,h,nose-carTail(kind,h)+.01);
    b.quad(0x9f302b,...tail(.5,deck-.25),...tail(.92,deck-.25),...tail(.92,deck-.11),...tail(.5,deck-.11));
  }
}
