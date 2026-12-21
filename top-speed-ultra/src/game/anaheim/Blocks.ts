import { isVenueRoad } from '../venue-names';
import { resort } from './Resort';
import { finish, footprint, jambs, walls } from './Footprints';
import { ORIGIN as LOT57, inVenue } from '../../onfoot/lot57/coords';
import { drivewayAt } from './Forecourts';
import { ballparkLots } from './BallparkLots';
import type { Banner } from './Banners';
import { storefront, parapet, fascia } from './Shopfronts';
import { cantina, CLAUDINA } from './Claudina';
import type { Batch } from './StreetMesh';
import { lot57 } from './Lot57';
import { key, Link, StreetGraph } from './StreetGraph';
import { clamp } from '../util';
import { kitFace, bladeHousing, roofScaffold } from './KitRules';
import { blade, boardFor, cornerTube, crown, fasciaFor, lampBanner, litWindow, look, mastSleeve, pylon, totem, sign as neonSign } from './Cyber';

// The extract supplies footprint, orientation and height only. Materials, windows,
// canopies, the arena shell and the roadside planting are original and deterministic.
// The pre-cyber glazing, for the extract's buildings inside the Lot 57 compound: they keep their look exactly.
const glass = [[0x304759,0x426365,0x374954],[0x3a6676,0x41808a,0x375465],[0x59707a,0x384d5b,0x4a5e68]];
function clear(graph:StreetGraph,x:number,z:number,pad:number,omit?:Link) {
  if (graph.onReturn(x,z,pad)) return false;
  for (const road of graph.near(x,z)) {
    if (road === omit) continue;
    const p = road.path(), q = p.project(x,z,p.len/2);
    if (Math.hypot(q.s-clamp(q.s,0,p.len),q.d) < road.width + pad) return false;
  }
  return true;
}
// Whether a rectangular lot is built at all (the same test building() makes): the neon pass 2's towers stand only on
// roofs that exist (tools/anaheim-towers, tests/anaheim-neon2.mjs).
export function lotClear(g:StreetGraph,data:number[]) {
  const [X,Z,W,D,,A] = data;
  const x = X/10, z = Z/10, w = W/10, d = D/10, angle = -A/1000;
  const c = Math.cos(angle), s = Math.sin(angle);
  if (!clear(g,x,z,Math.min(w,d)*0.43+2)) return false;
  // Exclude the corners and centre of each facade too. A rectangular approximation
  // must never close the street in front of the original, irregular footprint.
  for (const dx of [-w/2,0,w/2]) for (const dz of [-d/2,0,d/2]) {
    if (dx===0 && dz===0) continue; // already checked with the larger pad above
    if (!clear(g,x+dx*c+dz*s,z-dx*s+dz*c,1.2)) return false;
  }
  return true;
}
function building(b:Batch,g:StreetGraph,data:number[],signs:Banner[] = []) {
  if (footprint(b,g,data,signs)) return;
  const [X,Z,W,D,H,A] = data;
  const x = X/10, z = Z/10, w = W/10, d = D/10, angle = -A/1000;
  const c = Math.cos(angle), s = Math.sin(angle);
  if (!lotClear(g,data)) return;
  const seed = Math.abs((X*57+Z*13)|0);
  const district = finish(x,z);
  const resort = district===1, downtown = district===0;
  const tall = H > 100 || (resort && w > 33 && d > 20);
  const wide = w > 22 && d > 12;
  const height = clamp(H/10,4,40);
  // Futuristic Anaheim (owner, 2026-12-16: "futuristic cyberpunk looking buildings"): the cyber skin (Cyber.ts)
  // replaces brick, stucco and concrete; dark curtain glass on some taller ones. Same footprint, height and faces.
  // (The extract's buildings inside the Lot 57 compound, the Diamond lot's own grounds, keep their look exactly: no
  // skin, no neon, no signs. Its neighbours may glow.)
  const plain = inVenue(x-LOT57.x,z-LOT57.z);
  const cy = plain ? { ...look(seed,district,height), tube:0, second:0, curtain:0 } : look(seed,district,height);
  const paint = plain ? walls[district][seed%6] : cy.curtain || cy.wall, trim = plain ? glass[district][seed%3] : cy.glass[seed%3];
  const coping = plain ? (downtown ? 0xe0c79e : resort ? 0xf4e3c4 : 0xabb4b4) : cy.coping;
  const accent = plain ? (downtown ? (seed%2 ? 0x286261 : 0x904839) : resort ? (seed%2 ? 0x30858b : 0xb66542) : 0x455a6a) : cy.canopy;
  const industrial = !downtown && !resort && !tall;
  // About two in three get neon edges (fewer among the warehouses); a few of those flicker.
  const neon = cy.tube && (!industrial || cy.hash%2===0) ? cy.tube : 0;
  b.pad(x,z,w+3,d+3,angle,0x656457);
  // Separate the membrane from the stucco and put the raised mechanical
  // housing just behind the parapet. Its four sides share the wall basis.
  const roof=height+0.18, hvac=w*d>650;
  const retail=!industrial && height>=4.6 && height<12 && w*d>110 && Math.min(w,d)>5;
  const rw=Math.min(6,w/6), rd=Math.min(3,d/6);
  function lid(hw:number,hd:number,y:number,colour:number) {
    const u=c*hw,v=-s*hw,a=s*hd,k=c*hd;
    b.quad(colour,x-u-a,y,z-v-k,x-u+a,y,z-v+k,x+u+a,y,z+v+k,x+u-a,y,z+v-k);
  }
  lid(w/2,d/2,roof,0x948f83);
  if (hvac && !retail) b.near(()=>lid(rw,rd,roof+1.37,0xb9b8a8));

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
  // Vertical tubes from the walk to the parapet: on all four corners of a tall building, on the street face's two
  // of a low one (face 0 holds the corners at v = 1, 1 at u = 1, 2 at v = -1, 3 at u = -1).
  if (neon) for (const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
    if (!tall && (front%2 ? u!==(front===1 ? 1 : -1) : v!==(front===0 ? 1 : -1))) continue;
    const ox=u*w/2*c+v*d/2*s, oz=-u*w/2*s+v*d/2*c, r=Math.hypot(ox,oz);
    cornerTube(b,cy,x+ox,z+oz,ox/r,oz/r,0.3,height-0.56,neon);
  }
  // A crown on the tall roofs (14 m and up); a big board (the game's own brands) on the tallest walls, a
  // holographic panel on some mid-height ones, a neon sign on some low roofs.
  const fx=(front<2 ? 1 : -1)*(front%2 ? c : s), fz=(front<2 ? 1 : -1)*(front%2 ? -s : c);
  if (H>=140 && !plain) crown(b,cy,x,z,w,d,angle,roof,b.neon,b.glints,[fx,fz]);
  const boardFace = !plain && (H>=160 || (H>=90 && cy.hash%2===0)) ? (front+1+2*(cy.hash%2))%4 : -1;
  const near = nearest < (30+Math.max(w,d)/2)**2;
  // Every building near a street gets at least the parapet's light bar (in its second colour when it has no tubes).
  const bar = neon || (near ? cy.second : 0);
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
    panel(-half,half,-0.11,roof,paint,0);
    b.tone(0.54,0.54,1.04,1.04);
    // Curtain glass: spandrels and mullions drawn by the shader from the metres along the face.
    if (cy.curtain && half<120) b.code(6,0,half*256,half*256,0);
    if (bar && (tall || j!==(front+2)%4)) {
      // A light bar just under the parapet's coping and its bevel (a coloured metal trim by day; not on a low
      // building's back): under the top edge, so the extract's height stays the building's height.
      panel(-half,half,height-0.86,height-0.56,bar,0.06);
      b.code(cy.kind,cy.phase);
    }
    if (neon) {
      // Floor bands in the second colour up a tall street face.
      if (tall && (main || j===(front+1)%4)) for (let i=2,n=0;i<floors && n<4;i+=2,n++) {
        panel(-half,half,i*step+0.04,i*step+0.2,cy.second,0.1);
        b.code(cy.kind,cy.phase);
      }
      if (main && near) b.glints.push({x:cx+nx*2.6,z:cz+nz*2.6,colour:neon,width:Math.min(1.1,half*0.2),reach:16,y:Math.min(roof,9)});
    }
    if (j===boardFace && half>=3) {
      const holo = H<160, sw = Math.min(holo ? 6 : 14,half*(holo ? 1.1 : 1.5)), t = sw/2;
      neonSign(b.neon,b.glints,cx+nx*0.14,cz+nz*0.14,Math.atan2(nx,nz),height-t/2-(holo ? 1.6 : 0.9),sw,t,
        boardFor(cy,holo),false,cy.phase,near,3);
    }
    const roofSign = main && !plain && !tall && height<14 && half>=3 && !(retail && hvac) && (cy.hash>>>10)%4<(near ? 2 : 1);
    // A holographic panel high on the street face (below) takes one end; the blade sign takes the other.
    const holoPanel = main && near && !plain && height>=8.5 && half>=4 && boardFace!==j && (tall || (cy.hash>>>12)%3!==0);
    const holoSide = cy.hash&2 ? 1 : -1;
    if (roofSign) {
      // A neon sign standing on the roof, just behind the parapet line.
      const sw = Math.min(7.5,half*1.4), t = sw/4;
      neonSign(b.neon,b.glints,cx-nx*0.5,cz-nz*0.5,Math.atan2(nx,nz),roof+0.18+t/2,sw,t,fasciaFor(cy),true,cy.phase,near,2.9);
      if (near) roofScaffold(b,cx-nx*0.5,cz-nz*0.5,nx,nz,roof+0.18,sw,t);
    }
    if (hvac && !retail) b.near(()=>{
      const u=end ? rd : rw;
      panel(-u,u,roof,roof+1.37,0x828889,(end ? rw : rd)-depth);
      b.tone(0.39,0.39,1,1);
    });
    const span = half-Math.min(half*0.16,0.92);
    const lit = (seed+j)%4===0;
    const entry = Math.min(2.8,span*0.36);
    // (neon pass 3) the street kit on this face: frames, a deep door, sills, an awning or canopy, a lightbox, ledges,
    // a cornice, AC units, pipes, roof plant, roller doors (KitRules.kitFace)
    const kit = plain ? { awning:false } : kitFace(b,g,{cx,cz,nx,nz,half,span,height,floors,step,main,shop:main && retail && !tall && !wide ? true : main && retail,
      tall,industrial,flats:tall && !industrial,house:false,near,entry:main && retail ? entry : 0,depth,seed,rim:neon || bar});
    if (main && retail) {
      if (hvac) parapet(b,cx,cz,nx,nz,span,roof,roof+.88+.43*(seed%4),seed,coping);
      storefront(signs,cx,cz,nx,nz,span,Math.min(roof,step+.74),seed);
      // A blade sign at one end of every shopfront, clear of the fascia.
      const before = b.neon.length;
      if (span>=2.4 && !plain) blade(b.neon,b.glints,cy,cx,cz,nx,nz,(holoPanel ? -holoSide : cy.hash&1 ? 1 : -1)*(span-0.45),roof,half,
        fascia(span,Math.min(roof,step+.74)),roofSign ? roof+0.05 : Infinity);
      if (b.neon.length>before) bladeHousing(b,g,b.neon[before],nx,nz);
    }
    if (holoPanel) {
      // A holographic panel high on the street face, to one side of the shop's own name.
      const sw = Math.min(tall ? 7 : 5,half*0.8), t = sw/2, u = holoSide*(half-sw/2-0.6);
      neonSign(b.neon,b.glints,cx+nx*0.12+nz*u,cz+nz*0.12-nx*u,Math.atan2(nx,nz),height-t/2-0.7,sw,t,
        boardFor(cy,true),false,cy.phase,true,3);
    }
    // Retain the silhouette and panes across LODs. Reallocate the front
    // split panes to physical sills and the flat piers to splayed reveals.
    b.near(()=>{
      panel(-half,half,height-0.33,roof,coping,0.415,0);
      b.tone(1,1,0.71,0.71);
    });
    for (let i=0;i<floors;i++) {
      const base = i*step;
      const lo = industrial ? height*0.6 : base+(i ? 0.88 : 0.43);
      const hi = industrial ? lo+0.98 : base+Math.min(step-0.68,i ? 2.85 : 3.05);
      const tint = plain ? glass[district][(seed+j+i)%3] : cy.glass[(seed+j+i)%3];
      // (five deterministic patterns: Cyber.ts litWindow; a shop's ground floor stays lit)
      const light = plain ? retail && !i && main || (tall && main ? (i+seed)%3===0 : lit && i%2===0) : litWindow(cy,j,i,retail && main);
      panel(-span,span,lo,hi,light ? -tint : tint,0.055);
      b.glazing(span*2,seed+j+i,!plain);
      if (main && !i) b.tone(1,1,0.66,0.66);
      if (main && tall && i) b.near(()=>{
        panel(-span,span,lo-0.31,lo,coping,0.52,0.055);
        b.tone(1.1,1.1,0.62,0.62);
      });
    }
    if (!tall && !wide) {
      // The canopy's glowing lip stays in the far LOD (a line of light down the street at night).
      if (main && !plain && (neon || retail)) { panel(-span,span,2.42,2.5,neon || cy.second,0.95); b.code(cy.kind,cy.phase); }
      if (main) b.near(()=>{
        panel(-entry,entry,0.015,2.48,0x26363b,0.11);
        b.glazing(6.7,seed,!plain);
        if (!kit.awning) {
          panel(-span,span,2.5,2.97,accent,0.94,0.04);
          b.tone(1.1,1.1,0.56,0.56);
        }
      });
      continue;
    }
    b.near(()=>{
      panel(-half,half,height-0.53,height-0.33,trim,0.025,0.415);
      b.tone(0.46,0.46,0.9,0.9);
    });
    if (tall || main) {
      jambs(b,cx,cz,nx,nz,span,Math.min(0.42,half-span),height-0.33,coping);
      const count=main && span>19 ? 3 : 2;
      b.near(()=>{
        for (let i=1;i<count;i++) {
          const u = span*(2*i/count-1);
          panel(u-0.26,u+0.26,0.12,height-0.55,paint,0.11);
        }
      });
    }
    if (!main) continue;
    if (!industrial && !plain && (neon || retail)) {
      const cover = downtown ? span : Math.min(span,retail ? 9 : 6.6);
      panel(-cover,cover,2.48,2.56,neon || cy.second,1.15);
      b.code(cy.kind,cy.phase);
    }
    b.near(()=>{
      if (industrial) {
        const size=Math.min(2.5,span*0.46);
        for (const u of [-span*0.5,span*0.5]) {
          panel(u-size,u+size,-0.08,2.94,0x34434c,0.13);
          panel(u-size+0.2,u+size-0.2,-0.08,2.65,0x818c90,0.16);
          b.tone(0.86,0.86,0.34,0.34);
          panel(u-size,u+size,2.94,3.19,0xb57040,0.94,0.04);
        }
        return;
      }
      const cover = downtown ? span : Math.min(span,retail ? 9 : 6.6);
      panel(-entry,entry,0.015,2.73,0x243a43,0.135);
      b.glazing(6.7,seed,!plain);
      b.tone(1,1,0.48,0.48);
      panel(-0.07,0.07,-0.08,2.64,coping,0.16);
      if (!kit.awning) {
        panel(-cover,cover,2.56,2.85,accent,1.14);
        panel(-cover,cover,2.85,retail ? 3.09 : downtown ? 3.42 : 3.22,downtown || retail ? accent : coping,1.14,0.025);
        b.tone(1.09,1.09,0.64,0.64);
      }
      if (tall) panel(-cover,cover,2.7,2.7,-0xd9b784,0.025,1.02);
      if (floors===1 && height>=5.5) {
        panel(-span,span,height-2.04,height-0.93,lit ? -trim : trim);
        b.glazing(span*2,seed+1,!plain);
      }
    });
  }
}

export function palm(b:Batch,x:number,z:number,h:number,seed:number,resort=false) {
  // A dark soil inset in a warm stone surround, just above the -5 cm walk.
  // The base flares into the bed. Vary the lean of the narrower shaft.
  const u=Math.cos(seed), v=Math.sin(seed);
  const lean=0.31+0.12*v, cx=x+lean*u, cz=z+lean*v;
  const bed=(y:number,r:number) => [
    x+r*u,y,z+r*v, x+r*v,y,z-r*u, x-r*u,y,z-r*v, x-r*v,y,z+r*u,
  ];
  b.quad(0x938676,...bed(-0.037,0.96));
  b.quad(0x574639,...bed(-0.024,0.8));
  // Keep the apparent width of the shaft with three broader faces.
  const ring=(px:number,y:number,pz:number,r:number) => [0,1,2].map(i=>{
    const a=seed-i*2*Math.PI/3;
    return [px+r*Math.cos(a),y,pz+r*Math.sin(a)];
  });
  const foot=ring(x,-0.1,z,0.47), waist=ring(x,1.1,z,0.31), crown=ring(cx,h,cz,0.22);
  for (let i=0;i<3;i++) {
    const j=(i+1)%3;
    b.quad(0x69503a,...foot[i],...foot[j],...waist[j],...waist[i]);
    b.tone(0.54,0.68,1.16,0.94);
    b.rings(-0.1,1.1);
    if (resort) b.uplight(66,29);
    b.quad(seed%2 ? 0xa68a6c : 0x95775b,...waist[i],...waist[j],...crown[j],...crown[i]);
    b.tone(0.86,1.10,0.76,0.59);
    b.rings(1.1,h);
    if (resort) b.uplight(29,1);
  }
  // (neon pass 3, review repair) Eight drooping fronds and three upright spears share a hub. Each frond is a folded
  // blade (a raised rib, its two edges hanging) that arches up off the crown, bends at about half its length and
  // hangs to a narrow tip; alternate fronds hang deeper. The crown spans about 2.5 m, not 3.1, so it no longer hides
  // the shop fronts behind it.
  // (four fronds in the tile's batch, the other four in its close-up trim: a far palm costs what pass 2's did)
  const fronds=(idx:number[]) => {
  const fans=[cx,h,cz], faces:number[]=[], light=[0.42];
  for (const i of idx) {
    const a=seed+i*2*Math.PI/8+0.17*Math.sin(3*i+seed);
    const dx=Math.cos(a), dz=Math.sin(a);
    const at=(r:number,side:number,y:number) => [cx+dx*r-dz*side,h+y,cz+dz*r+dx*side];
    const deep=i%2 ? 1 : 0.7, len=2.35+0.25*Math.sin(5*i+seed);
    const k=fans.length/3;
    // rib and edges at the bend, then at the hang, then the tip (8 triangles a frond)
    fans.push(
      ...at(1.0,0,0.66-0.1*deep), ...at(0.98,0.4,0.40-0.1*deep), ...at(0.98,-0.4,0.40-0.1*deep),
      ...at(len*0.8,0,-0.15-0.55*deep), ...at(len*0.78,0.3,-0.38-0.55*deep), ...at(len*0.78,-0.3,-0.38-0.55*deep),
      ...at(len,0.05*dx,-0.95-0.65*deep));
    faces.push(0,k+1,k, 0,k,k+2,
      k,k+1,k+4, k,k+4,k+3, k+2,k,k+3, k+2,k+3,k+5,
      k+3,k+4,k+6, k+5,k+3,k+6);
    light.push(1.25,0.92,0.92, 1.0,0.68,0.68, 0.55);
  }
  b.patch(0x5a893e,faces,fans,light);
  };
  fronds([0,2,4,6]);
  b.near(()=>fronds([1,3,5,7]));
  const spears=[cx,h,cz], tips:number[]=[], sun=[0.38];
  for (let i=0;i<3;i++) {
    const a=seed+i*2*Math.PI/3+0.5, dx=Math.cos(a), dz=Math.sin(a);
    const at=(r:number,side:number,y:number) => [cx+dx*r-dz*side,h+y,cz+dz*r+dx*side];
    const k=spears.length/3;
    spears.push(...at(0.55,0.28,1.05),...at(0.95,0,2.0+0.2*dx),...at(0.5,-0.28,0.95));
    tips.push(0,k,k+1, 0,k+1,k+2);
    sun.push(1.22,1.36,0.78);
  }
  b.patch(0x89a947,tips,spears,sun);
  // Dry cut bases under the live fronds are only distinct at street level.
  b.near(()=>{
    const skirt=[cx,h+0.17,cz];
    for(let j=0;j<3;j++) {
      const a=seed+j*2*Math.PI/3;
      skirt.push(cx+0.62*Math.cos(a),h-1.08-0.3*Math.sin(a),cz+0.62*Math.sin(a));
    }
    b.patch(0x947047,[0,1,2,0,2,3,0,3,1],skirt,[0.62,1,0.7,1.15]);
  });
}

// A flared bole and two offset rings share their corners and normals. The
// underside is in leaf shade, with the palest new growth above the shoulder.
export function shadeTree(b:Batch,x:number,z:number,h:number,n:number) {
  const angle=n*1.52;
  const stem:number[]=[];
  for(let j=0;j<3;j++) {
    const a=angle+j*2*Math.PI/3, dx=Math.cos(a), dz=Math.sin(a);
    stem.push(x+dx*0.31,-0.1,z+dz*0.31,x+dx*0.16+0.12,h,z+dz*0.16);
  }
  b.patch(0x745a40,[0,1,2,2,1,3,2,3,4,4,3,5,4,5,0,0,5,1],stem,[1,0.5,1,0.5,1,0.5]);
  // (neon pass 3, review repair) A canopy of four leaf clusters, not one lump: three around the leader and one on
  // top, each a rounded mass of its own size and lean, with every outer point pushed in or out so the outline is
  // broken. Shade is baked per point: dark under each cluster, pale new growth at the crowns. About 2.2 m across.
  const r0=1.0+(n%5)*0.06;
  const clusters:[number,number,number,number][]=[];
  for (let c=0;c<3;c++) {
    const a=angle+c*2*Math.PI/3+0.3*Math.sin(n+c);
    const d=0.85+0.2*Math.sin(n*1.7+c*2.1);
    clusters.push([x+0.12+d*Math.cos(a),h+0.15+0.35*Math.sin(n+c*1.3),z+d*Math.sin(a),r0*(0.95+0.15*Math.cos(n+c))]);
  }
  clusters.push([x+0.12+0.25*Math.cos(angle),h+1.05,z+0.25*Math.sin(angle),r0*1.05]);
  // (the crown and one side cluster in the tile's batch, the other two in its close-up trim: a far tree's silhouette
  // costs about what pass 2's lump did)
  clusters.forEach(([px,py,pz,rc],c)=>{ (c===1 || c===2 ? b.near.bind(b) : (f:()=>void)=>f())(()=>{
    const v=[px,py-0.62*rc,pz], t=[0.45], f:number[]=[], N=5, st=2*Math.PI/N;
    for (let j=0;j<N;j++) {
      const a=angle*1.3+c+j*st, w=1+0.22*Math.sin(5*a+n);
      v.push(px+Math.cos(a)*rc*w,py-0.12*rc+0.18*Math.sin(3*a),pz+Math.sin(a)*rc*w);
      t.push(0.7+0.12*Math.cos(2*a+c));
    }
    for (let j=0;j<N;j++) {
      const a=angle*1.3+c+(j+0.5)*st, w=0.62+0.16*Math.cos(4*a+n);
      v.push(px+Math.cos(a)*rc*w,py+0.5*rc+0.12*Math.sin(2*a),pz+Math.sin(a)*rc*w);
      t.push(1.08+0.14*Math.sin(3*a+c));
    }
    v.push(px+0.1*rc,py+0.88*rc,pz-0.08*rc); t.push(1.3);
    for (let j=0;j<N;j++) {
      const l=1+j, l2=1+(j+1)%N, u=1+N+j, u2=1+N+(j+N-1)%N;
      f.push(0,l,l2, l,u,l2, l,u2,u, 2*N+1,u,u2);
    }
    b.patch(c===3 ? (n%3 ? 0x7b9a46 : 0x5f8a47) : (n+c)%3 ? 0x709041 : 0x557f43,f,v,t);
  }); });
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
  shadeTree(b,pt.x,pt.z,h,n);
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
          b.tone(0.43,0.43,0.97,0.97);
          b.triangle(colour,ax,y,az,bx,y,bz,x+0.23*i,h,z);
        }
      }
    }
  }
}

export function streetside(b:Batch,road:Link,id:number,graph:StreetGraph,banners:Banner[]) {
  const p = road.path(), w = road.width;
  if (isVenueRoad(p.label)) return;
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
        // Futuristic Anaheim: elsewhere the mast carries a neon banner (every lamp on the wider streets, every
        // other one on the narrow ones).
        else if (p.lanes>=2 || (road.id+i)%2===0) {
          const out=p.at(s,side*(w+2.8));
          lampBanner(b,pt.x,pt.z,pt.h,out.x-pt.x,out.z-pt.z,road.id*97+i*13+side,p.at(s,side*(w-0.7)));
        }
        // and the masts that carry no neon banner a neon sleeve, one colour down each street.
        if (resort || ballpark || !(p.lanes>=2 || (road.id+i)%2===0)) mastSleeve(b,pt.x,pt.z,pt.h,road.id,p.at(s,side*(w-0.5)));
        const arm = p.at(s,side*(w+0.5)), bulb = p.at(s,side*(w-0.87));
        b.box(pt.x,3.86,pt.z,0.13,7.9,0.13,pt.h,0x596368);
        b.box(arm.x,7.7,arm.z,2.7,0.11,0.13,pt.h,0x62686c);
        b.box(bulb.x,7.59,bulb.z,0.95,0.23,0.41,pt.h,-0xffdfaa);
      }
    }
  }
  // Futuristic Anaheim: neon pylon signs behind the walk of the wide streets, between the palms and lamps (every
  // fourth gap; every other gap on State College Boulevard, whose day look was the weakest), clear of other roads,
  // driveways, footprints and the venues' own tiles.
  // Neon pass 2: on the four corridors (Lincoln, Harbor, Katella, State College) a pylon every other gap and a
  // totem (one stacked word) in the gaps between: the street is lined with light, at least 14 signs per 100 m.
  const corridor = /Lincoln Avenue|Harbor Boulevard|Katella Avenue|State College Boulevard/.test(road.label);
  const every = corridor ? 2 : 4;
  if ((p.lanes>=2 || corridor) && id!==CLAUDINA && id!==key(-5141,-8388)) for (const side of road.twoWay ? [-1,1] : [1]) {
    for (let s=26.5,i=0;s<p.len-26;s+=19,i++) {
      const pick = (i+road.id+(side>0 ? 2 : 0))%every===1;
      if (!pick && !corridor) continue;
      const q = p.at(s,side*(w+3.7));
      if (key(q.x,q.z)!==id || !clear(graph,q.x,q.z,2.6,road) || drivewayAt(q.x,q.z,4.5) || nearBuilding(graph,id,q.x,q.z)) continue;
      if (pick) pylon(b,q.x,q.z,q.h,road.id*131+i*7+side,p.at(s,side*(w-0.6)));
      else totem(b,q.x,q.z,q.h,road.id*53+i*11+side,p.at(s,side*(w-0.6)));
    }
    // (Katella and Harbor carry fabric banners on their masts, not neon ones: a totem in every other half gap too)
    if (/Katella Avenue|Harbor Boulevard/.test(road.label)) for (let s=36,i=0;s<p.len-26;s+=19,i++) {
      if ((i+road.id)%2) continue;
      const q = p.at(s,side*(w+3.7));
      if (key(q.x,q.z)!==id || !clear(graph,q.x,q.z,2.6,road) || drivewayAt(q.x,q.z,4.5) || nearBuilding(graph,id,q.x,q.z)) continue;
      totem(b,q.x,q.z,q.h,road.id*71+i*13+side,p.at(s,side*(w-0.6)));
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
export function blocks(b:Batch,id:number,graph:StreetGraph,signs:Banner[] = []) {
  ballparkLots(b,id);
  // (the venues' grounds stay dry at night: Batch.venue)
  if (id === CLAUDINA) b.venue(()=>cantina(b));
  if (id === key(-5141,-8388)) b.venue(()=>lot57(b));
  for (const data of graph.lots.get(id) ?? []) {
    // The Shed replaces the warehouse beside the Lot 57 driveway.
    if (data[0] === -51147 && data[1] === -83511) continue;
    // Actual outline of building 61 replaces its coarse bounding box.
    if (data[0] === -66456 && data[1] === -93770) continue;
    if (graph.onReturn(data[0]/10,data[1]/10,Math.hypot(data[2],data[3])/20)) continue;
    // (neon pass 2: the district's own buildings carry the facade tag; the Lot 57 compound's keep their plain walls)
    if (inVenue(data[0]/10-LOT57.x,data[1]/10-LOT57.z)) building(b,graph,data,signs);
    else b.walls(Math.abs((data[0]*57+data[1]*13)|0),()=>building(b,graph,data,signs));
  }
  resort(b,id,graph);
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
    // Futuristic Anaheim: a neon line under the roof's edge and along the upper deck, cyan and magenta by bay.
    b.quad(i%2 ? 0x00e5ff : 0xff2bd6,...point(i,16.2,h-0.35),...point(i+1,16.2,k-0.35),...point(i+1,16.2,k),...point(i,16.2,h));
    b.code(1,i*37);
    band(i%4<2 ? 0x9a4dff : 0x00e5ff,7.05,7.5,7.05,7.82);
    b.code(1,i*53);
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
