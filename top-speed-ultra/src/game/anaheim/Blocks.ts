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
  b.pad(x,z,w+3,d+3,angle,0x656457);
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
    const top = h+0.5+i%3*0.42, span = 2.1+(i%4)*0.36;
    const mx = x+u*span*0.58, mz = z+v*span*0.58;
    const color = [0x416333,0x6e8948,0x3c5c3c][i%3];
    const tip = h-1.08+i%3*0.68;
    b.quad(color,x,h,z,mx-v*0.4,top,mz+u*0.4,mx+v*0.4,top,mz-u*0.4,x+v*0.11,h,z-u*0.11);
    b.quad(color,mx-v*0.4,top,mz+u*0.4,x+u*span,tip,z+v*span,x+u*span+v*0.13,tip,z+v*span-u*0.13,mx+v*0.4,top,mz-u*0.4);
  }
}

// Low clipped planting and rounded crowns where there is room beyond the sidewalk.
// The verge retreats from junctions and from the second half of a divided road.
function verge(b:Batch,graph:StreetGraph,road:Link,id:number,side:number,s:number,n:number) {
  const p = road.path(), w = road.width;
  const q = p.at(s,side*(w+4.6));
  if (key(q.x,q.z) !== id || !clear(graph,q.x,q.z,8.7,road)) return;
  const length = n%3 ? 16 : 12;
  b.box(q.x,0.07,q.z,2.2,0.32,length,q.h,0xafa28e);
  b.box(q.x,0.5,q.z,1.9,0.81,length-0.25,q.h,n%2 ? 0x657244 : 0x495932);
  if (n%2===0) return;
  const pt = p.at(s,side*(w+7)), h = 4.2+(n*7%5)*0.6;
  if (graph.plantingEdge && Math.abs(graph.plantingEdge(pt.x,pt.z))<4) return;
  b.box(pt.x,h/2-0.1,pt.z,0.34,h,0.37,q.h,0x695239);
  // Two staggered rings round off the silhouette. Vary the crown and turn it on
  // each successive tree, with darker undersides and a paler top in the sun.
  const r = 1.9+(n%7)*0.14;
  const ring = (j:number, upper:boolean) => {
    const angle = n*1.52 + (j+(upper?0.5:0))*Math.PI*0.4;
    const scale = r*(0.93 + 0.11*Math.sin(3*angle));
    return [pt.x+Math.cos(angle)*scale,h+(upper?1.1:-0.76)+Math.sin(angle)*0.23,pt.z+Math.sin(angle)*scale];
  };
  for (let j=0; j<5; j++) {
    const a = ring(j,false), btm = ring(j+1,false);
    const u = ring(j,true), v = ring(j+1,true);
    b.quad(n%3 ? 0x546d36 : 0x415935,...a,...btm,...v,...u);
    b.triangle(0x6a8040,...u,...v,pt.x+0.32,h+1.85,pt.z);
    b.triangle(0x3e512e,...btm,...a,pt.x,h-1.43,pt.z);
  }
}

// Every mapped footprint has a half-diagonal under 125 m. A 160 m tile
// and its immediate neighbours cover it and the planting clearance.
function nearBuilding(graph:StreetGraph,id:number,x:number,z:number) {
  for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
    for (const [X,Z,w,d] of graph.lots.get(id+i+j*1000) ?? []) {
      const dx=X/10-x, dz=Z/10-z;
      if (dx*dx+dz*dz < (Math.hypot(w,d)/20+4)**2) return true;
    }
  }
  return false;
}

// The connector has no building frontage. Keep a cluster of low shrubs
// behind the sidewalk, leaving the sight triangle at the junction open.
export function rampGarden(b:Batch,road:Link,id:number,graph:StreetGraph) {
  const join=road.arrival ?? road.departure;
  if (!join) return;
  const p=road.path();
  for (const side of [-1,1]) {
    for (let step=0; step<(road.arrival ? 2 : 3); step++) {
      const seed=join.ramp.id+3*side+step*7;
      const s=join.station+(road.arrival ? 1 : -1)*(10+step*14+seed%4);
      if (s<12 || s>p.len-5) continue;
      const q=p.at(s,side*(road.width+7+seed%4));
      if (key(q.x,q.z)!==id || !clear(graph,q.x,q.z,6.5)) continue;
      if (graph.plantingEdge && Math.abs(graph.plantingEdge(q.x,q.z))<5) continue;
      // No planting through mapped footprints, including the next tile.
      if (nearBuilding(graph,id,q.x,q.z)) continue;
      b.pad(q.x,q.z,3.8,9.6,q.h,0x676342);
      if (step===0 || seed%3===0) palm(b,q.x,q.z,7+seed%5,seed);
      for (let i=-1; i<=1; i++) {
        const x=q.x+2.8*i*Math.sin(q.h), z=q.z+2.8*i*Math.cos(q.h);
        const h=0.8+((seed+i)%4)*0.22;
        // Stagger the crown heights so adjacent shrubs do not form a wall.
        const colour=[0x637b48,0x476338,0x728547][(seed+i)%3];
        for (let j=0; j<6; j++) {
          const u=q.h+j*Math.PI/3, v=q.h+(j+1)*Math.PI/3;
          const ax=x+Math.sin(u)*1.31, az=z+Math.cos(u)*1.31;
          const bx=x+Math.sin(v)*1.31, bz=z+Math.cos(v)*1.31;
          const y=h*0.73;
          b.quad(colour,x+1.64*Math.sin(u),-0.09,z+1.64*Math.cos(u),
            x+1.64*Math.sin(v),-0.09,z+1.64*Math.cos(v),bx,y,bz,ax,y,az);
          b.triangle(colour,ax,y,az,bx,y,bz,x+0.23*i,h,z);
        }
      }
    }
  }
}

export function streetside(b:Batch,road:Link,id:number,graph:StreetGraph) {
  const p = road.path(), w = road.width;
  if (p.label === 'Lot 57') return;
  for (const side of road.twoWay ? [-1,1] : [1]) {
    for (let s=17,i=0;s<p.len-19;s+=19,i++) {
      const pt = p.at(s,side*(w+1.8));
      if (!clear(graph,pt.x,pt.z,1.6,road)) continue;
      if (i%3 === 1) b.lamps.push(p.at(s,side*(w-0.87)));
      verge(b,graph,road,id,side,s,i+road.id);
      if (!road.twoWay) verge(b,graph,road,id,-1,s,i+road.id+3);
      if (key(pt.x,pt.z) !== id) continue;
      if (i%3 !== 1) {
        if (graph.plantingEdge && Math.abs(graph.plantingEdge(pt.x,pt.z))<4) continue;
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
