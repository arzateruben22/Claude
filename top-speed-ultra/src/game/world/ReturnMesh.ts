import * as THREE from 'three';
import { roadEnds } from './ReturnLane';
import type { FreewayReturn } from './FreewayReturn';
import type { Network } from './Network';

// One indexed batch instead of the yellow cushion. Share cross sections
// between adjacent spans and keep the underside closed from nearby roads.
export function returnGeometry(net:Network,p:FreewayReturn,ox:number,oz:number) {
  const xyz:number[]=[], colors:number[]=[], indices:number[]=[];
  const color=new THREE.Color();
  function pt(x:number,y:number,z:number,c:number) {
    xyz.push(x-ox,y,z-oz);
    color.setHex(c);
    colors.push(color.r,color.g,color.b);
    return xyz.length/3-1;
  }
  const quad=(a:number,b:number,c:number,d:number)=>indices.push(a,b,c,a,c,d);
  const kerb=0xaca898,deck=0x4b5054,base=0x736f66;
  const spans=Math.ceil(p.len/5);
  let prev:number[]=[];
  for(let i=0;i<=spans;i++){
    const s=i/spans*p.len, a=p.sample(s), w=p.width(s);
    const sn=Math.sin(a.h),cs=Math.cos(a.h);
    // A curved ramp changes elevation across the final taper. Stop the
    // merging deck on its shoulder, before reaching the live lane.
    let left=-Infinity;
    if(p.shoulderMerge && !p.target.main && p.len-s<65){
      const lane=p.target.project(a.x,a.z,p.toS-(p.len-s));
      left=p.target.edgeR+.65-lane.d;
    }
    const point=(d:number,h:number,c:number)=>{
      d=Math.max(d,left);
      return pt(a.x-cs*d,a.y+h+.018,a.z+sn*d,c);
    };
    const row=[
      point(-w-.38,-.54,base),point(-w-.38,1.02,kerb),point(-w,1.06,kerb),point(-w,0,base),
      point(-w,0,deck),point(-w+.46,0,deck),
      point(-w+.46,0,0xf3bd44),point(-w+.62,0,0xf3bd44),
      point(-w+.62,0,deck),point(w-.62,0,deck),
      point(w-.62,0,0xf9f4d8),point(w-.46,0,0xf9f4d8),
      point(w-.46,0,deck),point(w,0,deck),
      point(w,0,base),point(w,1.06,kerb),point(w+.38,1.02,kerb),point(w+.38,-.54,base),
    ];
    if(i>0){
      for(let k=0;k<row.length;k++) {
        if(k>=3 && k<=13 && k%2===1) continue;
        // The lower freeway already owns the last stretch of pavement.
        if(p.shoulderMerge && (p.len-s<11 || (p.len-s<48 && (k<3 || k===17)))) continue;
        const next=(k+1)%row.length;
        quad(prev[k],prev[next],row[next],row[k]);
      }
    }
    prev=row;
    // Leave the spans over other roads unobstructed.
    if(i%8===0 && i>0 && i<spans && !net.near(a.x,a.z,5).length) {
      const low=Math.min(-1,a.y>net.ground(a.x,a.z)?net.ground(a.x,a.z)-a.y-2:-1);
      const post=(d:number,f:number,h:number)=>pt(a.x-cs*d+sn*f,a.y+h,a.z+sn*d+cs*f,base);
      for(const t of [-1,1]) {
        quad(post(t,1,low),post(t,-1,low),post(t,-1,-.45),post(t,1,-.45));
        quad(post(1,t,low),post(-1,t,low),post(-1,t,-.45),post(1,t,-.45));
      }
    }
  }
  // The approach marker faces traffic, above the parapet.
  const sign=Math.min(13,p.len*.1), edge=p.width(sign)+.18;
  function panel(l:number,r:number,y:number,h:number,c:number,z:number) {
    const a=p.at(sign-z,edge+l),b=p.at(sign-z,edge+r);
    const corner=(q:typeof a,height:number)=>pt(q.x,q.y+height,q.z,Math.abs(c));
    quad(corner(a,y),corner(b,y),corner(b,y+h),corner(a,y+h));
  }
  panel(-.06,.06,1,2,0x999789,0);
  panel(-1.1,1.1,1.81,1.73,0x292927,.05);
  roadEnds(panel);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Uint8BufferAttribute(colors.map(v=>Math.round(v*255)),3,true));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
