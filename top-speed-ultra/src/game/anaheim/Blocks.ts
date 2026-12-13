import type { Batch } from './StreetMesh';
import { key, Link, StreetGraph } from './StreetGraph';
import { clamp } from '../util';

// The extract supplies footprint, orientation and height only. Materials, windows,
// canopies, the arena shell and the roadside planting are original and deterministic.
const walls = [0xe0d2ba,0xbaa795,0xb7b6ab,0xd7c5a5,0xa8b7b6,0xb79581];
const glass = [0x406278,0x557282,0x3f5357,0x67838a];
function clear(graph:StreetGraph,x:number,z:number,pad:number,omit?:Link) {
  for (const road of graph.near(x,z)) {
    if (road === omit) continue;
    const p = road.path(), q = p.project(x,z,p.len/2);
    if (Math.hypot(q.s-clamp(q.s,0,p.len),q.d) < road.width + pad) return false;
  }
  return true;
}
function building(b:Batch,g:StreetGraph,data:number[]) {
  const [X,Z,W,D,H,A] = data;
  const x = X/10, z = Z/10, w = W/10, d = D/10, angle = -A/1000;
  const c = Math.cos(angle), s = Math.sin(angle);
  if (!clear(g,x,z,Math.min(w,d)*0.43+2)) return;
  // Exclude the corners and centre of each facade too. A rectangular approximation
  // must never close the street in front of the original, irregular footprint.
  for (const dx of [-w/2,0,w/2]) for (const dz of [-d/2,0,d/2]) {
    if (!clear(g,x+dx*c+dz*s,z-dx*s+dz*c,1.2)) return;
  }
  const seed = Math.abs((X*57+Z*13)|0);
  const resort = x < -7090 && z > -10970 && z < -8150;
  const tall = H > 100 || (resort && w > 33 && d > 20);
  const height = clamp(H/10,4,40);
  const paint = walls[seed%walls.length];
  // Foundation shadow and a narrow roof coping.
  b.box(x,-0.114,z,w+3,0.06,d+3,angle,0x656457);
  b.box(x,height/2-0.07,z,w,height+0.08,d,angle,paint);
  b.box(x,height,z,w+0.55,0.36,d+0.55,angle,0xd2cabe);
  if (w*d > 650) b.box(x,height+0.8,z,Math.min(12,w/3),1.5,Math.min(6,d/3),angle,0x938e80);
  // Hotel gallery and dark glass bands, or clerestory windows on low industrial units.
  const floors = tall ? Math.max(1,Math.floor(height/3.65)) : 1;
  for (let i=0;i<floors;i++) {
    const y = tall ? (i+0.55)*height/floors : height*0.65;
    const shade = glass[(seed+i%2)%glass.length];
    b.box(x,y,z,w+0.14,tall ? 1.8 : 1.05,d+0.14,angle,(seed+i)%4 ? shade : -shade);
  }
  if (tall) for (let j=-1; j<=1; j+=2) {
    for (const fraction of [-0.41,-0.12,0.22,0.44]) {
      const u = fraction*w, v = j*d/2;
      b.box(x+u*c+v*s,height/2,z-u*s+v*c,0.52,height,0.58,angle,paint);
    }
  }
  if (!tall && w > 22 && d > 12) {
    for (let i=-1;i<=1;i++) {
      const u = w*i/4, v = d/2;
      b.box(x+u*c+v*s,1.45,z-u*s+v*c,4.3,3,0.22,angle,0x747880);
    }
  }
}

function palm(b:Batch,x:number,z:number,h:number,seed:number) {
  b.box(x,h/2-0.08,z,0.36,h,0.36,seed,0x876747);
  b.box(x,h-0.28,z,0.78,0.8,0.76,seed,0x776044);
  for (let i=0;i<9;i++) {
    const a = seed+i*2.4, u = Math.cos(a), v = Math.sin(a);
    const top = h+0.7+i%3*0.42, span = 1.8+(i%4)*0.28;
    const mx = x+u*span*0.58, mz = z+v*span*0.58;
    const color = [0x416333,0x6e8948,0x3c5c3c][i%3];
    b.quad(color,x,h,z,mx-v*0.34,top,mz+u*0.34,x+u*span,h-0.74+i%3*0.48,z+v*span,mx+v*0.34,top,mz-u*0.34);
  }
}

export function streetside(b:Batch,road:Link,id:number,graph:StreetGraph) {
  const p = road.path(), w = road.width;
  if (p.label === 'Lot 57') return;
  for (const side of road.twoWay ? [-1,1] : [1]) {
    for (let s=17,i=0;s<p.len-19;s+=19,i++) {
      const pt = p.at(s,side*(w+1.8));
      if (key(pt.x,pt.z) !== id || !clear(graph,pt.x,pt.z,1.6,road)) continue;
      if (i%3 !== 1) {
        palm(b,pt.x,pt.z,6.5+((road.id+7*i)%9)*0.61,road.id+i);
      } else {
        const arm = p.at(s,side*(w+0.5)), bulb = p.at(s,side*(w-0.87));
        b.box(pt.x,3.86,pt.z,0.13,7.9,0.13,pt.h,0x596368);
        b.box(arm.x,7.7,arm.z,2.7,0.11,0.13,pt.h,0x62686c);
        b.box(bulb.x,7.59,bulb.z,0.95,0.23,0.41,pt.h,-0xffdfaa);
      }
    }
  }
  // Landscaped medians on divided arterials. Stay inside the actual gap between
  // opposing carriageways and leave the connectors open for turning traffic.
  if (road.twoWay || p.lanes<2) return;
  for (let s=17;s<p.len-18;s+=8) {
    const q = p.at(s,-w-1);
    if (key(q.x,q.z) !== id || !clear(graph,q.x,q.z,1,road)) continue;
    const opposite = graph.near(q.x,q.z).some(other => {
      if (other === road || other.label !== road.label || other.twoWay) return false;
      const path = other.path(), a = path.project(q.x,q.z,path.len/2);
      return a.s>=0 && a.s<=path.len && Math.abs(a.d) < other.width+7 && Math.cos(q.h-path.heading(a.s)) < -0.8;
    });
    if (opposite) {
      b.box(q.x,0.03,q.z,1.86,0.27,7.98,q.h,0xada79a);
      b.box(q.x,0.17,q.z,1.6,0.03,7.9,q.h,0x73804b);
    }
  }
}
export function blocks(b:Batch,id:number,graph:StreetGraph) {
  if (id === key(-5141,-8388)) {
    b.box(-5141,4.1,-8394,10.3,1.86,0.38,0,0x222d2c);
    for (const x of [-5145,-5137]) b.box(x,1.6,-8394,0.2,3.6,0.2,0,0x606362);
  }
  for (const data of graph.lots.get(id) ?? []) building(b,graph,data);
  for (const wall of graph.data.walls) for (let i=0;i<wall.length;i+=2) {
    const j = (i+2)%wall.length;
    const dx = (wall[j]-wall[i])/10, dz = (wall[j+1]-wall[i+1])/10;
    const length = Math.hypot(dx,dz), steps = Math.ceil(length/16);
    for (let k=0;k<steps;k++) {
      const x = wall[i]/10+dx*(k+0.5)/steps, z = wall[i+1]/10+dz*(k+0.5)/steps;
      if (key(x,z) !== id || !clear(graph,x,z,2)) continue;
      const angle = Math.atan2(dx,dz);
      b.box(x,1.8,z,0.54,3.86,length/steps+0.45,angle,0xc2ad87);
      b.box(x,3.69,z,0.67,0.28,length/steps+0.42,angle,0xd6cab2);
    }
  }
  // A generic open bowl on the stadium footprint. No sign, team colours or real architecture.
  const x = -4866.85, z = -8874.55;
  if (id === key(x,z)) {
    for (let i=0;i<32;i++) {
      const a = Math.PI*i/16, u = Math.sin(a), v = Math.cos(a);
      b.box(x+102*u,10.9,z+94*v,23,22,24,a,0xb6aa95);
      b.box(x+115*u,11,z+107*v,2.7,22,2.4,a,0x948475);
      b.box(x+108*u,19.4,z+100*v,23,2.1,13,a,0x415760);
      b.box(x+102*u,22,z+94*v,24,0.8,32,a,0xdad8cd);
      if (i%4===0) {
        b.box(x+105*u,30,z+97*v,1.2,17,1.2,a,0x69727a);
        b.box(x+105*u,39,z+97*v,13,3.1,1,a,-0xf4efde);
      }
    }
  }
}
