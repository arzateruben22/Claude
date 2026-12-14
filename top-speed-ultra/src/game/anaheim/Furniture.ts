import data from '../../data/anaheim/furniture.json';
import { drivewayAt } from './Forecourts';
import { type StreetGraph, TILE } from './StreetGraph';
import type { Batch } from './StreetMesh';

// tools/anaheim/furniture.mjs bakes the survey points into their nearest clear
// pavement. Decimetres, heading in milliradians. Local +x faces the roadway.
const tiles:Record<number,number[]> = data;
const STOP=0, HYDRANT=1, LAMP=2, POWER=3, SIGNAL=4;

function fixture(b:Batch, type:number, x:number, z:number, h:number) {
  const c=Math.cos(h), s=Math.sin(h);
  const box=(u:number,y:number,v:number,w:number,height:number,d:number,colour:number,glow=0)=>
    b.box(x+c*u+s*v,y,z-s*u+c*v,w,height,d,h,colour,glow);
  const face=(u:number,v:number,y:number,d:number,height:number,colour:number)=>{
    const X=x+c*u+s*v,Z=z-s*u+c*v;
    b.quad(colour,X,y,Z,X+s*d,y,Z+c*d,X+s*d,y+height,Z+c*d,X,y+height,Z);
  };
  if(type===STOP) {
    // Shade canopy, open sight lines, bench and a two-sided bus pictogram.
    for(const v of [-1.42,1.42]) box(-0.59,1.18,v,0.12,2.56,0.13,0x354b54);
    box(-0.05,2.49,0,1.63,0.16,3.54,0x186681);
    const underside=(u:number,v:number)=>[x+c*u+s*v,2.41,z-s*u+c*v];
    b.quad(0x344956,...underside(-0.865,-1.77),...underside(0.765,-1.77),
      ...underside(0.765,1.77),...underside(-0.865,1.77));
    box(0.74,2.43,0,0.07,0.07,3.53,0xffd48b,130);
    face(-0.6,-1.43,0.29,2.86,0.84,0x3d5a63);
    face(-0.59,-1.35,0.84,2.7,0.065,0x91bbbc);
    box(-0.28,0.48,0,0.54,0.11,2.96,0xad7c50);
    // The near edge of the panel faces approaching traffic.
    box(0.43,1.24,-1.47,0.07,2.68,0.07,0x54666a);
    box(0.43,2.02,-1.47,0.56,0.68,0.075,0x12508b);
    for(const side of [-1,1]) {
      const panel=(u:number,y:number,w:number,d:number,offset:number,colour:number)=>{
        const v=-1.47+side*offset, X=x+c*u+s*v, Z=z-s*u+c*v;
        b.quad(colour,X,y,Z,X+c*w,y,Z-s*w,X+c*w,y+d,Z-s*w,X,y+d,Z);
      };
      // Centre the graphic on the post, with daylight between the wheels.
      panel(0.245,1.93,0.37,0.34,0.045,0xe6f1de);
      panel(0.29,2.05,0.28,0.15,0.052,0x215877);
      for(const u of [0.27,0.51]) panel(u,1.87,0.08,0.065,0.045,0xe6f1de);
    }
  } else if(type===HYDRANT) {
    // Fluted bonnet and two opposed outlet caps. Keep the colour readable
    // against both warm concrete and a shaded planting strip.
    for(let i=0;i<6;i++) {
      const a=h+i*Math.PI/3, t=a+Math.PI/3;
      const X=x+0.165*Math.cos(a), Z=z+0.165*Math.sin(a);
      const U=x+0.165*Math.cos(t), V=z+0.165*Math.sin(t);
      b.quad(0xe89a1d,X,-0.1,Z,U,-0.1,V,U,0.72,V,X,0.72,Z);
      b.triangle(0xffcc47,X,0.72,Z,U,0.72,V,x,0.89,z);
    }
    box(0,0.46,0,0.16,0.17,0.58,0xb94724);
    box(0.15,0.43,0,0.2,0.21,0.21,0xe26727);
  } else if(type===LAMP) {
    box(0,3.95,0,0.14,8.1,0.14,0x56666c);
    box(0,0.34,0,0.28,0.88,0.28,0x485458);
    box(1.5,7.94,0,3,0.12,0.15,0x748189);
    box(2.93,7.79,0,1.06,0.19,0.45,0xffebbc,235);
  } else if(type===POWER) {
    box(0,5.04,0,0.28,10.28,0.28,0x735847);
    box(0,9.51,0,0.2,0.2,2.48,0x523f35);
    for(const v of [-1,1]) box(0,9.74,v,0.17,0.31,0.17,0xacc0be);
  } else {
    // A button and equipment cover on the existing working signal mast.
    // There is no separate, potentially conflicting red or green indication.
    box(0,0.53,0,0.36,1.26,0.36,0x646e70);
    face(0.185,-0.135,0.23,0.27,0.54,0x414f55);
    box(0,1.01,-0.19,0.16,0.23,0.06,0xe6ad41);
  }
}

export function furniture(b:Batch,graph:StreetGraph,id:number) {
  const j=Math.round(id/1000), i=id-j*1000;
  for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
    const points=tiles[id+dx+1000*dz];
    if(!points) continue;
    for(let n=0;n<points.length;n+=4) {
      const type=points[n], own=dx===0 && dz===0;
      // Spill the baked 18 m light pool across tile seams, not the geometry.
      if(!own && type!==LAMP) continue;
      const x=points[n+1]/10,z=points[n+2]/10,h=points[n+3]/1000;
      if(!own && (Math.abs(x-(i+0.5)*TILE)>TILE/2+24 || Math.abs(z-(j+0.5)*TILE)>TILE/2+24)) continue;
      // On- and off-ramps are attached when entering the city, after baking.
      if(type!==SIGNAL && drivewayAt(x,z,type===STOP ? 2 : 0.4)) continue;
      if(graph.near(x,z).some(r=>r.gap(x,z,true)<(type===SIGNAL ? 0.5 : type===HYDRANT ? 0.8 : 1.5))) continue;
      if(graph.plantingEdge && Math.abs(graph.plantingEdge(x,z))<3) continue;
      if(own) fixture(b,type,x,z,h);
      if(type===LAMP) b.lamps.push({x:x+2.93*Math.cos(h),z:z-2.93*Math.sin(h)});
    }
  }
}
