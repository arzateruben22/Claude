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

// Parked silhouettes echo the on-foot sedans, coupes and tall SUVs. Several
// rows can be seen side-on from the sidewalk, so keep the tyre profile.
export function stall(b:Batch,x:number,z:number,face:number,y:number,car:LotCar|-1|-2) {
  const c=Math.cos(face), s=Math.sin(face);
  const p=(u:number,h:number,v:number)=>[x+c*u+s*v,y+h,z-s*u+c*v];
  if (typeof car==='number') {
    // A cast stop seen from aisle height. Its sunlit ridge rises toward the nose.
    b.quad(0xd2ccc0,...p(-.9,0,-2),...p(.9,0,-2),...p(.9,.13,-2.18),...p(-.9,.13,-2.18));
    b.tone(.51,.51,1,1);
    if (car===-2) {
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
  // (owner, 2026-12-23: the parked cars up close) the body's own profile, nose to tail, not a box: a bonnet that rises to
  // the screen, a boot lid, tucked bumpers. The flanks lean in to the glass.
  const {hood,deck,sill}=TRAFFIC_SPECS[kind];
  const line:[number,number,number][]=[[-nose+.1,sill,.93],[-nose,.4,.95],[-nose+.07,hood-.12,.96],[-nose+.42,hood,.95],[ws0,belt,.965],
    [bl1,Math.max(belt,deck-.02),.965],[nose-.16,deck,.95],[nose-.02,deck-.16,.95],[nose,.42,.95],[nose-.1,sill,.93]];
  const N=line.length, shade=[.42,.62,.86,1.02,1.06,1.04,1,.8,.62,.42];
  const faces:number[]=[], verts:number[]=[], tint:number[]=[];
  line.forEach(([v,h,k],i)=>{ verts.push(...p(-w*k,h,v),...p(w*k,h,v)); tint.push(shade[i],shade[i]);
    if(i+1<N) faces.push(2*i,2*i+3,2*i+1,2*i,2*i+2,2*i+3); });
  b.patch(paint,faces,verts,tint); b.clear(2*N);
  for(const side of [-1,1]) {
    // each flank: a waist line at full width between the sill and the shoulder
    const pts:number[]=[], t:number[]=[], f:number[]=[];
    const top=line.slice(1,N-1);
    top.forEach(([v,h,k],i)=>{ const low=sill, mid=Math.min(h-.05,.56);
      pts.push(...p(side*w*.93,low,Math.max(-nose+.1,Math.min(nose-.1,v))),...p(side*w*(i===0||i===top.length-1?.95:1),Math.min(mid,h),v),...p(side*w*k,h,v));
      t.push(.4,.78,1.02);
      if(i+1<top.length) for(const r of [0,1]) { const a=3*i+r,d=a+3; if(side>0) f.push(a,a+1,d+1,a,d+1,d); else f.push(a,d+1,a+1,a,d,d+1); } });
    b.patch(paint,f,pts,t); b.clear(3*top.length);
  }
  b.patch(0x2a3f4c,shell.slice(0,-6),[...ring(w-.08,belt,ws0,bl1),...ring(w-.23,roof,ws1,bl0)],
    [.24,.24,.24,.24,1.4,1.4,1.4,1.4]);
  b.quad(paint,...ring(w-.23,roof,ws1,bl0));
  for(const side of [-1,1]) {
    const u=side*w;
    for(const v of [-wb/2,wb/2]) {
      const edge=(a:number,h:number)=>p(u+side*.02,h,v+a);
      b.patch(0x141517,[0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7],
        Array.from({length:8},(_,i)=>edge(.34*Math.cos((i+.5)*Math.PI/4),.33+.32*Math.sin((i+.5)*Math.PI/4))).flat()); b.clear(8);
    }
    b.quad(0x9f302b,...p(u*.5,belt-.21,nose-.05),...p(u*.94,belt-.21,nose-.05),
      ...p(u*.94,belt-.05,nose-.06),...p(u*.5,belt-.05,nose-.06));
  }
}
