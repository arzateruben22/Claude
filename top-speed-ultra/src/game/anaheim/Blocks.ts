import { footprint } from './Footprints';
import { drivewayAt } from './Forecourts';
import { ballparkLots } from './BallparkLots';
import type { Banner } from './Banners';
import { cantina, CLAUDINA } from './Claudina';
import type { Batch } from './StreetMesh';
import { lot57 } from './Lot57';
import { key, Link, StreetGraph } from './StreetGraph';
import { clamp } from '../util';

// The extract supplies footprint, orientation and height only. Materials, windows,
// canopies, the arena shell and the roadside planting are original and deterministic.
// Downtown masonry, resort plaster and the concrete industrial district.
const walls = [
  [0xb57959,0xcc986d,0xa46551,0xd9c2a1,0xbd8566,0xe3bd8e],
  [0xe6d6bd,0xe2bd99,0xe5d5bf,0xd2c0a6,0xe3ca9c,0xc49b80],
  [0xaaa99d,0xc2b9a5,0xafbabb,0xd3c8ae,0x9aa5a8,0xc3ac94],
];
const glass = [[0x304759,0x426365,0x374954],[0x3a6676,0x41808a,0x375465],[0x59707a,0x384d5b,0x4a5e68]];
function clear(graph:StreetGraph,x:number,z:number,pad:number,omit?:Link) {
  for (const road of graph.near(x,z)) {
    if (road === omit) continue;
    const p = road.path(), q = p.project(x,z,p.len/2);
    if (Math.hypot(q.s-clamp(q.s,0,p.len),q.d) < road.width + pad) return false;
  }
  return true;
}
function building(b:Batch,g:StreetGraph,data:number[]) {
  if (footprint(b,g,data)) return;
  const [X,Z,W,D,H,A] = data;
  const x = X/10, z = Z/10, w = W/10, d = D/10, angle = -A/1000;
  const c = Math.cos(angle), s = Math.sin(angle);
  if (!clear(g,x,z,Math.min(w,d)*0.43+2)) return;
  // Exclude the corners and centre of each facade too. A rectangular approximation
  // must never close the street in front of the original, irregular footprint.
  for (const dx of [-w/2,0,w/2]) for (const dz of [-d/2,0,d/2]) {
    if (dx===0 && dz===0) continue; // already checked with the larger pad above
    if (!clear(g,x+dx*c+dz*s,z-dx*s+dz*c,1.2)) return;
  }
  const seed = Math.abs((X*57+Z*13)|0);
  const resort = x < -7090 && z > -10970 && z < -8150;
  const downtown = z < -11871; // southern boundary of the downtown slice
  const tall = H > 100 || (resort && w > 33 && d > 20);
  const wide = w > 22 && d > 12;
  const height = clamp(H/10,4,40);
  const district = downtown ? 0 : resort ? 1 : 2;
  const paint = walls[district][seed%6], trim = glass[district][seed%3];
  const coping = downtown ? 0xe0c79e : resort ? 0xf4e3c4 : 0xabb4b4;
  const accent = downtown ? (seed%2 ? 0x286261 : 0x904839) : resort ? (seed%2 ? 0x30858b : 0xb66542) : 0x455a6a;
  const industrial = !downtown && !resort && !tall;
  // The shell ends at the old parapet. Spend the hidden tops of window
  // bands and internal faces of the piers on the visible street frontage.
  b.pad(x,z,w+3,d+3,angle,0x656457);
  b.box(x,height/2+0.035,z,w,height+0.29,d,angle,paint);
  if (w*d > 650) b.box(x,height+0.8,z,Math.min(12,w/3),1.5,Math.min(6,d/3),angle,0x938e80);

  // Footprints have no door data. Put the fullest treatment on the side
  // facing a nearby mapped road. Both ends of a long block still get glass.
  let front = seed%4, nearest = Infinity;
  for (const road of g.near(x,z)) {
    const p = road.path(), q = p.project(x,z,p.len/2);
    const at = p.sample(clamp(q.s,0,p.len)), dx = at.x-x, dz = at.z-z;
    const dist = dx*dx+dz*dz;
    if (dist >= nearest) continue;
    nearest = dist;
    const u = dx*c-dz*s, v = dx*s+dz*c;
    front = Math.abs(u)-w/2 > Math.abs(v)-d/2 ? (u>0 ? 1 : 3) : (v>0 ? 0 : 2);
  }
  const floors = tall ? Math.max(1,Math.floor(height/3.65)) : 1;
  const step = height/floors;
  for (let j=0;j<4;j++) {
    const main = j===front, end = j%2===1;
    const half = (end ? d : w)/2, depth = (end ? w : d)/2;
    const sign = j<2 ? 1 : -1;
    const nx = sign*(end ? c : s), nz = sign*(end ? -s : c);
    const cx = x+depth*nx, cz = z+depth*nz;
    // Local horizontal and vertical spans, with separate depths for the
    // lower and upper edges of a sloped awning or a bevel under the coping.
    const panel = (l:number,r:number,lo:number,hi:number,color:number,a=0.06,aTop=a) => {
      const ax=cx+nx*a, az=cz+nz*a, bx=cx+nx*aTop, bz=cz+nz*aTop;
      b.quad(color,ax+l*nz,lo,az-l*nx,ax+r*nz,lo,az-r*nx,
        bx+r*nz,hi,bz-r*nx,bx+l*nz,hi,bz-l*nx);
    };
    const span = half-Math.min(half*0.16,0.92);
    const lit = (seed+j)%4===0;
    const entry = Math.min(2.8,span*0.36);
    // Brick shopfronts, plaster hotel galleries and metal clerestories.
    // Leave a solid return at each corner, even on a narrow lot.
    panel(-half,half,height-0.33,height+0.18,coping,0.02,0.2);
    for (let i=0;i<floors;i++) {
      const base = i*step;
      const lo = industrial ? height*0.6 : base+(i ? 0.88 : 0.43);
      const hi = industrial ? lo+0.98 : base+Math.min(step-0.68,i ? 2.85 : 3.05);
      const tint = glass[district][(seed+j+i)%3];
      if (tall && main) {
        const split = span*((seed+i)%3-1)*0.4;
        panel(-span,split-0.18,lo,hi,(i+seed)%3===0 ? -tint : tint);
        b.glazing(span+split-0.18,seed+i);
        panel(split+0.18,span,lo,hi,(i+seed)%3===1 ? -trim : trim);
        b.glazing(span-split-0.18,seed+i+1);
      } else {
        panel(-span,span,lo,hi,(lit && i%2===0) ? -tint : tint);
        if (!industrial) b.glazing(span*2,seed+j+i);
      }
    }
    if (!tall && !wide) {
      if (main) {
        panel(-entry,entry,-0.08,2.48,0x26363b,0.11);
        panel(-span,span,2.5,2.97,accent,0.27,0.08);
      }
      continue;
    }
    // Shadow line below the cornice, plus inset window piers. The sill
    // colour and projecting canvas distinguish the shops from loading bays.
    panel(-half,half,height-0.53,height-0.33,trim,0.075);
    if (tall || main) {
      const count = main && span>19 ? 5 : 4;
      for (let i=1;i<count;i++) {
        const u = span*(2*i/count-1);
        panel(u-0.27,u+0.27,0.12,height-0.55,i===count/2 ? accent : paint,0.1);
      }
    }
    if (industrial) {
      if (main) for (const u of [-span*0.5,span*0.5]) {
        panel(u-2.5,u+2.5,-0.08,2.94,0x34434c,0.13);
        panel(u-2.26,u+2.26,-0.08,2.65,0x818c90,0.16);
        panel(u-2.6,u+2.6,2.94,3.19,0xb57040,0.26,0.08);
      }
    } else if (main || tall) {
      panel(-entry,entry,-0.08,2.73,0x243a43,0.135);
      panel(-0.09,0.09,-0.08,2.64,coping,0.16);
      const cover = downtown ? span : Math.min(span,6.6);
      panel(-cover,cover,2.7,2.94,accent,0.27);
      panel(-cover,cover,2.94,3.22,downtown ? accent : coping,0.27,0.03);
      if (tall) {
        panel(-cover,cover,2.59,2.7,main ? -0xd9b784 : trim,0.03,0.27);
        // On the lower galleries use the trim panel as a high window.
        if (floors===1 && height>=5.5) panel(-span,span,height-2.04,height-0.93,trim);
        else panel(-span,span,3.22,3.41,trim,0.08);
      } else if (height>=5.5) {
        // Three upper panes over the deep storefront, with masonry returns.
        for (let i=-1;i<=1;i++) {
          const u = span*i*0.61;
          panel(u-span*0.17,u+span*0.17,height-2.04,height-0.93,i===0 && lit ? -trim : trim);
        }
      }
    }
  }
}

function palm(b:Batch,x:number,z:number,h:number,seed:number,resort=false) {
  // A dark soil inset in a warm stone surround, just above the -5 cm walk.
  // The base flares into the bed. Vary the lean of the narrower shaft.
  const u=Math.cos(seed), v=Math.sin(seed);
  const cx=x+0.34*u, cz=z+0.34*v;
  const ring=(px:number,y:number,pz:number,r:number) => [
    [px+r*u,y,pz+r*v], [px+r*v,y,pz-r*u],
    [px-r*u,y,pz-r*v], [px-r*v,y,pz+r*u],
  ];
  b.quad(0x938676,...ring(x,-0.037,z,0.96).flat());
  b.quad(0x574639,...ring(x,-0.024,z,0.8).flat());
  const foot=ring(x,-0.1,z,0.43), waist=ring(x,1.1,z,0.28), crown=ring(cx,h,cz,0.2);
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    b.quad(0x69503a,...foot[i],...foot[j],...waist[j],...waist[i]);
    if (resort) b.uplight(66,29);
    b.quad(seed%2 ? 0xa68a6c : 0x95775b,...waist[i],...waist[j],...crown[j],...crown[i]);
    if (resort) b.uplight(29,1);
  }
  // One folded kite per frond. The two wide corners form the hinge of
  // the arch. Dry leaves hang below the fans, then younger spears rise.
  for (let i=0;i<17;i++) {
    const a=seed+i*2.4, dx=Math.cos(a), dz=Math.sin(a);
    const k=(i-4)/12, dry=i<4;
    const span=dry ? 0.54 : 2.04+Math.sin(k*3.7)*0.78+0.24*dz;
    const half=dry ? 0.32 : 0.55+0.08*dx;
    const y=h+(dry ? -0.4 : 0.32+1.43*k)+0.1*dz;
    const tip=h+(dry ? -1.42 : -1.68+3.3*k)+0.22*dx;
    const mx=cx+dx*span*0.65, mz=cz+dz*span*0.65;
    const color=dry ? (i%2 ? 0x927040 : 0x735631) : k<0.3 ? 0x315b3b : k<0.7 ? 0x4e7939 : 0x839a41;
    b.quad(color,mx-dz*half,y,mz+dx*half, cx+dx*span,tip,cz+dz*span,
      mx+dz*half,y-0.16,mz-dx*half, cx,h,cz);
  }
}

// Low clipped planting and rounded crowns where there is room beyond the sidewalk.
// The verge retreats from junctions and from the second half of a divided road.
function verge(b:Batch,graph:StreetGraph,road:Link,id:number,side:number,s:number,n:number) {
  const p = road.path(), w = road.width;
  const q = p.at(s,side*(w+4.6));
  if (key(q.x,q.z) !== id || !clear(graph,q.x,q.z,8.7,road)) return;
  let length = n%3 ? 16 : 12;
  // Leave the return of each mapped driveway open, including the corner of
  // the planter. Shorten the bed when the apron catches just the far end.
  if (drivewayAt(q.x,q.z,1.3)) return;
  if (drivewayAt(q.x,q.z,length/2+1.2)) {
    if (drivewayAt(q.x,q.z,3.2)) return;
    length=4;
  }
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

export function streetside(b:Batch,road:Link,id:number,graph:StreetGraph,banners:Banner[]) {
  const p = road.path(), w = road.width;
  if (p.label === 'Lot 57') return;
  for (const side of road.twoWay ? [-1,1] : [1]) {
    for (let s=17,i=0;s<p.len-19;s+=19,i++) {
      const pt = p.at(s,side*(w+1.8));
      if (!clear(graph,pt.x,pt.z,1.6,road) || drivewayAt(pt.x,pt.z,1.8)) continue;
      if (i%3 === 1) b.lamps.push(p.at(s,side*(w-0.87)));
      verge(b,graph,road,id,side,s,i+road.id);
      if (!road.twoWay) verge(b,graph,road,id,-1,s,i+road.id+3);
      if (key(pt.x,pt.z) !== id) continue;
      const resort=pt.x>-8760 && pt.x<-7040 && pt.z>-10970 && pt.z<-8380 &&
        (/Harbor|Katella|Clementine/.test(road.label) || (!road.label && pt.z>-9680 && pt.z<-9460));
      if (i%3 !== 1) {
        if (graph.plantingEdge && Math.abs(graph.plantingEdge(pt.x,pt.z))<4) continue;
        palm(b,pt.x,pt.z,6.5+((road.id+7*i)%9)*0.61,road.id+i,resort);
      } else {
        // The existing mast carries a fabric panel on the main resort
        // streets and stadium approaches. Leave minor roads unadorned.
        const ballpark=pt.x>-6060 && pt.x<-4220 && pt.z>-9710 && pt.z<-8090 &&
          /Katella|Gene Autry|State College|Orangewood/.test(road.label);
        if(resort || ballpark) banners.push({x:pt.x,z:pt.z,h:pt.h+(side<0 ? Math.PI : 0),ballpark});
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
      // Keep the top of the bed. Trade its eight hidden side triangles for
      // two low fans of flax. Stay below the sightline through a median cut.
      const sin=Math.sin(q.h), cos=Math.cos(q.h);
      const at=(u:number,v:number,y=0.185)=>[q.x+cos*u+sin*v,y,q.z-sin*u+cos*v];
      b.quad(0x687245,...at(-0.8,-3.95),...at(-0.8,3.95),...at(0.8,3.95),...at(0.8,-3.95));
      for(const offset of [-2,1.8]) for(let j=0;j<4;j++){
        const angle=j*2.4+s, dx=0.66*Math.cos(angle), dz=0.66*Math.sin(angle);
        b.triangle(j%2 ? 0x829540 : 0x405732,...at(-dz*0.45,offset+dx*0.45),
          ...at(dz*0.45,offset-dx*0.45),...at(dx,offset+dz,0.5+0.18*Math.sin(angle+offset)));
      }
    }
  }
}
export function blocks(b:Batch,id:number,graph:StreetGraph) {
  ballparkLots(b,id);
  if (id === CLAUDINA) cantina(b);
  if (id === key(-5141,-8388)) {
    lot57(b,graph.cells.get(id)?.find(road => road.label === 'Lot 57')?.path());
    b.box(-5141,4.1,-8394,10.3,1.86,0.38,0,0x222d2c);
    for (const x of [-5145,-5137]) b.box(x,1.6,-8394,0.2,3.6,0.2,0,0x606362);
  }
  for (const data of graph.lots.get(id) ?? []) {
    // The Shed replaces the warehouse beside the Lot 57 driveway.
    if (data[0] === -51147 && data[1] === -83511) continue;
    // Actual outline of building 61 replaces its coarse bounding box.
    if (data[0] === -66456 && data[1] === -93770) continue;
    building(b,graph,data);
  }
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
}

// Open stadium, 236 × 220 m. Eight light bridges above a folded canopy.
// Keep every face in the street batch, including the individual light panels.
export function stadium(b:Batch) {
  const x = -4866.85, z = -8874.55, eave = [27,23,20,23];
  const point = (bay:number, r:number, y:number) => {
    const a = bay*Math.PI/16;
    return [x+(102+r)*Math.sin(a), y, z+(94+r)*Math.cos(a)];
  };
  for (let i=0; i<32; i++) {
    const band = (colour:number, r:number, y:number, r2:number, y2:number) =>
      b.quad(colour,...point(i,r,y),...point(i+1,r,y),...point(i+1,r2,y2),...point(i,r2,y2));
    // Recessed gates under two projecting decks. The inset glass catches
    // alternate pools of warm light from the concourse after dark.
    band(0x344452,0,-0.1,0,6);
    b.quad(i%2 ? -0xab9173 : 0x172934,...point(i+0.21,0.3,0),...point(i+0.79,0.3,0),
      ...point(i+0.79,0.3,4.2),...point(i+0.21,0.3,4.2));
    band(0x604f46,0,6,7,7.5);
    band(0xe4d6bd,7,7.5,7,9.2);
    band(i%4===2 ? -0x507177 : 0x194257,7,9.2,6,13);
    band(0x584f4a,6,13,11,14);
    band(0xbe8961,11,14,11,15.9);
    // The roof rises and falls from one truss to the next. A shadowed
    // underside and a bright edge keep the folds readable at road height.
    const h = eave[i%4], k = eave[(i+1)%4];
    b.quad(i%2 ? 0x427184 : 0x2c5469,...point(i,11,15.9),...point(i+1,11,15.9),
      ...point(i+1,9,k-2),...point(i,9,h-2));
    b.quad(0x403e45,...point(i,9,h-2),...point(i+1,9,k-2),...point(i+1,16,k),...point(i,16,h));
    b.quad(0xf3e8d2,...point(i,16,h),...point(i+1,16,k),...point(i+1,16,k+1.6),...point(i,16,h+1.6));
    b.quad(i%4<2 ? 0xcad0cf : 0xece1cf,...point(i,16,h+1.6),...point(i+1,16,k+1.6),
      ...point(i+1,-13,22),...point(i,-13,22));
    // Inside the open ring the stands step back towards the roof.
    band(0x4a5a64,-13,22,-7,17);
    band(0x967056,-7,17,-12,11);
    band(0x3c5661,-12,11,-16,-0.1);
    // Paired raking ribs carry the roof above the recessed gates.
    const side = i%2 ? -1 : 1, foot = i+0.5-0.39*side, cap = i+0.5+0.36*side;
    const top = h+(k-h)*(cap-i);
    b.quad(0xe0d6c6,...point(foot-0.08,10,0),...point(foot+0.08,10,0),
      ...point(cap+0.065,14,top),...point(cap-0.065,14,top));
    for (const edge of [-1,1]) {
      const f = foot+edge*0.08, t = cap+edge*0.065;
      b.quad(0x8f7967,...point(f,5-5*edge,0),...point(t,11.5-2.5*edge,top),
        ...point(t,11.5+2.5*edge,top),...point(f,5+5*edge,0));
    }
    if (i%4) continue;
    // Each light bridge rests on a split steel frame. Break up the lit
    // face with unlit rails. No dynamic lighting or extra shadow passes.
    const a = i*Math.PI/16, u = Math.sin(a), v = Math.cos(a);
    const panel = (c:number,left:number,right:number,base:number,top:number,shift=0) => {
      const X=x+108*u, Z=z+100*v;
      b.quad(c,X+left*v,base,Z-left*u,X+right*v,base,Z-right*u,
        X+(right+shift)*v,top,Z-(right+shift)*u,X+(left+shift)*v,top,Z-(left+shift)*u);
    };
    panel(0x43525b,-6,-4,24,36,3);
    panel(0x657784,4,6,24,36,-3);
    panel(0x526370,-4,4,31,32.2);
    b.box(x+107*u,37.8,z+99*v,19,5.5,1.6,a,0x2c3944);
    for (let column=0; column<4; column++) for (let row=0; row<2; row++) {
      const left = -8.7+column*4.55, base = 35.55+row*2.55;
      panel(-0xf4efde,left,left+3.75,base,base+1.95);
    }
  }
}
