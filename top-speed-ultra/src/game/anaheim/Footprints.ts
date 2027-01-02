import { harborApproach } from './city-v2/HarborZone';
import { ShapeUtils, Vector2 } from 'three';
import rows from '../../data/anaheim/footprints.json';
import type { StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';
import type { Banner } from './Banners';
import { fascia, parapet, storefront } from './Shopfronts';
import { kitFace, bladeHousing, roofScaffold } from './KitRules';
import { blade, boardFor, cornerTube, crown, fasciaFor, litWindow, look as cyber, sign } from './Cyber';

// tools/anaheim/footprints.mjs selects visible lots already carried by the
// tile stream. The first two entries identify a lot in drive.json, followed
// by height, facade, storeys, roof, street-facing edge and local dm pairs.
const key = (x:number,z:number) => x+1000000*z;
const plans = new Map(rows.map(row => [key(row[0],row[1]),row]));
const [SHOP,HOTEL,OFFICE,DECK,FLATS,HOUSE] = [0,1,2,3,4,5];
// The same finishes continue from fitted lots onto measured outlines.
export const walls = [
  [0xb57959,0xcc986d,0xa46551,0xd9c2a1,0xbd8566,0xe3bd8e],
  [0xe6d6bd,0xe2bd99,0xe5d5bf,0xd2c0a6,0xe3ca9c,0xc49b80],
  [0xaaa99d,0xc2b9a5,0xafbabb,0xd3c8ae,0x9aa5a8,0xc3ac94],
];
// Downtown brick, resort stucco, industrial concrete.
export function finish(x:number,z:number) {
  return z < -11871 ? 0 : x < -7090 && z > -10970 && z < -8150 ? 1 : 2;
}

// Splay the jambs from the edge of the pane out to the projecting cornice.
// The dark inner arris stays at the glass as the view passes a corner.
export function jambs(b:Batch,x:number,z:number,nx:number,nz:number,span:number,
                      width:number,h:number,trim:number) {
  b.near(()=>{
    for(const sign of [-1,1]) {
      const u=x+sign*span*nz+0.055*nx, v=z-sign*span*nx+0.055*nz;
      const a=u+sign*width*nz+0.36*nx, c=v-sign*width*nx+0.36*nz;
      b.quad(trim,u,0,v,a,0,c,a,h,c,u,h,v);
      b.tone(0.24,0.84,1.06,0.44);
    }
  });
}
// Futuristic Anaheim (owner, 2026-12-16): dark metal roofs and canopies in place of terracotta and canvas.
const tile = [0x3b4048,0x4b5059,0x2f343c,0x56525e];
const canvas = [0x232a35,0x3a3346,0x2f3c4c,0x1f3238,0x2e2a3d];

// For a hipped roof, lift the midpoint of each interior diagonal. Both
// adjacent triangles then meet at the same ridge, with the eaves and all
// recessed corners at wall height. A single fan would cover courtyards.
function cap(b:Batch,p:Vector2[],eave:number,top:number,colour:number) {
  const n=p.length;
  for (const face of ShapeUtils.triangulateShape(p,[])) {
    const [i,j,k]=face;
    if (top===eave) {
      b.triangle(colour,p[i].x,top,p[i].y,p[k].x,top,p[k].y,p[j].x,top,p[j].y);
      continue;
    }
    const points:number[][]=[];
    let ridge=0;
    for (let m=0;m<3;m++) {
      const u=face[m], v=face[(m+1)%3], a=p[u], c=p[v];
      points.push([a.x,eave,a.y]);
      if (Math.abs(u-v)===1 || Math.abs(u-v)===n-1) continue;
      ridge=points.length;
      points.push([(a.x+c.x)/2,top,(a.y+c.y)/2]);
    }
    for (let m=1;m<points.length-1;m++) {
      b.triangle(colour,...points[ridge],...points[(ridge+m+1)%points.length],...points[(ridge+m)%points.length]);
    }
  }
}

// (a lot drawn from its measured outline, not as the extract's rectangle)
export const hasPlan = (lot:number[]) => plans.has(key(lot[0],lot[1]));
// (neon pass 3) a measured outline's corners in metres, for the kit's and the people's clearance (KitRules.inBuilding)
const outlines = new Map<number,number[]>();
export function outlineOf(lot:number[]) {
  const k = key(lot[0],lot[1]), row = plans.get(k);
  if (!row) return null;
  let o = outlines.get(k);
  if (!o) { o = []; for (let i=7;i<row.length;i+=2) o.push((row[0]+row[i])/10,(row[1]+row[i+1])/10); outlines.set(k,o); }
  return o;
}
export function footprint(b:Batch,g:StreetGraph,lot:number[],signs:Banner[] = [],grown = false) {
  const row=plans.get(key(lot[0],lot[1]));
  if (!row) return false;
  const [x,z,H,look,F,roof,front]=row, p:Vector2[]=[];
  let length=0;
  for (let i=7;i<row.length;i+=2) p.push(new Vector2((x+row[i])/10,(z+row[i+1])/10));
  // Ordinary road clearance was checked against every edge offline. Live
  // ramp connectors vary by entry and mode, so check those here as well.
  for (let i=0;i<p.length;i++) {
    const a=p[i], c=p[(i+1)%p.length];
    length=Math.max(length,a.distanceTo(c));
    for (const road of g.near(a.x,a.y)) {
      if (!(road.arrival || road.departure)) continue;
      if (road.gap(a.x,a.y,true)<3 || road.gap((a.x+c.x)/2,(a.y+c.y)/2,true)<3) return false;
    }
  }
  const seed=Math.abs(x*31+z*13);
  const district=finish(x/10,z/10);
  // The cyber skin (Cyber.ts): liquid silver, obsidian and ice-blue walls, curtain glass on some offices and towers.
  const low=harborApproach(x/10,z/10);
  const original=cyber(seed,district,H/10,look===OFFICE,look===HOUSE);
  const cy=low?{...original,tube:0,second:0,wall:0xe3bf9b,coping:0xefe0cf,canopy:0x275c62,curtain:0}:original;
  // (houses keep the cyber skin only: the neon belongs to the commercial streets)
  const neon=look===HOUSE ? 0 : look===DECK ? (cy.hash%2 ? cy.tube : 0) : cy.tube;
  const paint=look===DECK ? 0x8d949b : look===OFFICE ? cy.curtain || 0x7f95a6 : cy.curtain || cy.wall;
  const trim=look===DECK ? 0xc4c9cc : cy.coping;
  const accent=canvas[seed%canvas.length], top=H/10;
  b.facade(paint,trim,accent);
  const pitched=(roof>=2 || (look===HOUSE && !roof)) && top>3.5;
  // Let the front parapet reach the measured maximum. A lower, recessed
  // roof keeps the returns readable from the side, even across a whole block.
  const returning=look===SHOP && !pitched && top>=5 && p[front].distanceTo(p[(front+1)%p.length])>6;
  const h=pitched ? top-Math.min(top*0.22,2.1) : returning ? top-Math.min(top-4.25,.82+.36*(seed%4)) : top;
  cap(b,p,h,pitched ? top : h,pitched ? tile[seed%tile.length] : look===DECK ? 0x898783 : 0xa69d8f);

  // Some lidar estimates and storey counts disagree. Keep the measured
  // height and give the glass at least a 2.35 m floor-to-floor spacing.
  const levels=F || (look===SHOP ? 1 : Math.round(h/(look===OFFICE ? 3.8 : 3.2)));
  const floors=Math.max(1,Math.min(12,levels,Math.floor(h/2.35))), step=h/floors;
  for(let i=0;i<p.length;i++) {
    const a=p[i], c=p[(i+1)%p.length], w=a.distanceTo(c), half=w/2;
    const dx=(c.x-a.x)/w, dz=(c.y-a.y)/w, cx=(a.x+c.x)/2, cz=(a.y+c.y)/2;
    const main=i===front, glaze=main || w>=Math.max(5,length*(look===HOUSE ? 0.58 : look===HOTEL ? 0.32 : 0.43));
    const shop=look===SHOP && h>=4.25 && w>=5.6;
    // Long returns may face the road even when the main door opens into the lot.
    const corner=shop && !main && glaze && w>=Math.max(9,length*.6);
    // The source ring is counter-clockwise in x,z. Positive depth projects
    // toward the street. Keep the lower vertices first for the glass shader.
    function panel(l:number,r:number,y:number,t:number,colour:number,depth=0.055,upper=depth) {
      const x=cx+dz*depth,z=cz-dx*depth,u=cx+dz*upper,v=cz-dx*upper;
      b.quad(colour,x+r*dx,y,z+r*dz,x+l*dx,y,z+l*dz,
        u+l*dx,t,v+l*dz,u+r*dx,t,v+r*dz);
    }
    panel(-half,half,-0.11,h,paint,0);
    b.tone(0.55,0.55,1.02,1.02);
    if (cy.curtain && look!==DECK && look!==HOUSE && half<120) b.code(6,half*256,0,0,half*256);
    const near=g.near(cx,cz).some(r=>r.gap(cx,cz)<30);
    if (!low && !neon && main && near && !pitched && look!==HOUSE && !shop && w>=4) {
      // Near a street, a building without tubes still gets the parapet's light bar in its second colour (under the
      // parapet's top edge: the extract's height stays the building's height).
      panel(-half,half,h-0.3,h,cy.second,0.03); b.code(cy.kind,cy.phase);
    }
    if (neon && main && w>=4) {
      // Neon on the street face's roof line (on a house, under its eaves) and up its two corners.
      if (pitched) { if (main) { panel(-half,half,h-0.16,h-0.06,neon,0.1); b.code(cy.kind,cy.phase); } }
      else { panel(-half,half,h-0.3,h,neon,0.03); b.code(cy.kind,cy.phase); }
      if (main && look!==HOUSE) for (const [q,t] of [[a,-1],[c,1]] as const) {
        const ox=dz+t*dx, oz=-dx+t*dz, r=Math.hypot(ox,oz);
        cornerTube(b,cy,q.x,q.y,ox/r,oz/r,0.3,h,neon);
      }
    }
    if (!glaze) continue;
    const span=half-Math.min(0.65,half*0.13), lit=(seed+i)%3===0;
    // (neon pass 3) the street kit on this face (KitRules.kitFace)
    const kit=kitFace(b,g,{cx,cz,nx:dz,nz:-dx,half,span,height:h,floors,step,main,shop:shop && (main || corner),tall:top>=14,
      industrial:false,flats:look===HOTEL || look===OFFICE || look===FLATS,house:look===HOUSE || look===DECK,near,entry:0,depth:Math.min(8,length/3),
      seed:seed+i,rim:neon || cy.second});
    if (main && returning) parapet(b,cx,cz,dz,-dx,span,h,top,seed,trim);
    if (shop && (main || corner)) storefront(signs,cx,cz,dz,-dx,span,Math.min(h,step+.85),seed+i);
    // Hotels' names on their roofs, other low and mid roofs now and then; a holographic panel or (on the tallest)
    // the game's own billboard on the edge after the front. A shop's blade sign stays under a roof sign.
    const roofSign = !low && main && !grown && !pitched && top<14 && look!==DECK && w>=6 && (look===HOTEL ? cy.hash%2===0 : (cy.hash>>>10)%4<(near ? 2 : 1));
    const before=b.neon.length;
    if (!low && shop && main && span>=2.4) blade(b.neon,b.glints,cy,cx,cz,dz,-dx,(cy.hash&1 ? 1 : -1)*(span-0.45),h,half,
      fascia(span,Math.min(h,step+.85)),roofSign ? top+0.05 : Infinity);
    if (b.neon.length>before) bladeHousing(b,g,b.neon[before],dz,-dx);
    if (roofSign) {
      const sw=Math.min(7.5,w*0.7), t=sw/4;
      sign(b.neon,b.glints,cx-dz*0.5,cz+dx*0.5,Math.atan2(dz,-dx),top+0.18+t/2,sw,t,fasciaFor(cy,look===HOTEL),true,cy.phase,near,2.9);
      if (near) roofScaffold(b,cx-dz*0.5,cz+dx*0.5,dz,-dx,top+0.18,sw,t);
    }
    if (!low && i===(front+1)%p.length && !main && w>=6 && look!==HOUSE && look!==DECK && (top>=16 || (top>=9 && cy.hash%2===0))) {
      const holo=top<16, sw=Math.min(holo ? 6 : 14,w*(holo ? 0.55 : 0.75)), t=sw/2;
      sign(b.neon,b.glints,cx+dz*0.14,cz-dx*0.14,Math.atan2(dz,-dx),h-t/2-(holo ? 1.6 : 0.9),sw,t,boardFor(cy,holo),false,cy.phase,near,3);
    }
    const lintel=look===HOUSE ? 0x664638 : trim;
    // Reuse the front cornice and one awning lip for a shop's two
    // returns. The upper clerestory and full-width canopy frame the glass.
    if ((main && look===SHOP && !returning) || look===OFFICE)
      jambs(b,cx,cz,dz,-dx,span,Math.min(0.36,half-span),h-0.29,trim);
    if (main ? look!==SHOP : look!==HOUSE && !returning) b.near(()=>{
      panel(-half,half,h-0.29,h,lintel,0.415,0);
      b.tone(0.54,0.54,1,1);
    });
    if (look===DECK) {
      // Open bays, deep spandrels and continuous concrete columns.
      for(let j=0;j<floors;j++) {
        const y=j*step;
        panel(-span,span,y+(j ? 0.94 : 0.18),y+step-0.42,0x252d31);
        b.tone(0.91,0.91,0.3,0.3);
        if (main) b.near(()=>panel(-span,span,y+step-0.62,y+step-0.42,j%2 ? trim : -0xbca982,0.055,0.42));
      }
      const bays=Math.min(7,Math.max(2,Math.round(w/6.4)));
      for (let j=1;j<bays;j++) {
        const u=span*(2*j/bays-1);
        panel(u-0.28,u+0.28,0,h-0.3,paint,0.11);
      }
      continue;
    }
    if (look===HOUSE) {
      if (!main) {
        panel(-1.2,1.2,0.86,Math.min(2.22,h-0.46),lit ? -0x385965 : 0x385965);
        b.glazing(2.4,seed+i,true);
        continue;
      }
      const bay=Math.min(1.12,span*0.18);
      for (const u of [-span*0.59,span*0.59]) {
        panel(u-bay,u+bay,0.85,Math.min(2.22,h-0.46),u<0&&lit ? -0x385965 : 0x385965);
        b.glazing(bay*2,seed+i,true);
      }
      panel(-0.62,0.62,-0.08,2.25,accent);
      b.near(()=>panel(-1.35,1.35,2.26,2.62,tile[seed%tile.length],0.92,0.045));
      for (let j=1;j<floors;j++) {
        panel(-span*0.64,span*0.64,j*step+0.78,(j+1)*step-0.5,0x435960);
        b.glazing(span*1.28,seed+j,true);
      }
      continue;
    }

    const glass=look===OFFICE ? 0x1d3a52 : look===HOTEL ? 0x3a6a86 : cy.glass[seed%3];
    for (let j=0;j<floors;j++) {
      const y=j*step, light=litWindow(cy,i,j,shop);
      if (neon && main && j && j%2===0 && j<5 && (look===OFFICE || look===HOTEL || look===FLATS)) {
        panel(-half,half,y+0.04,y+0.13,cy.second,0.1);
        b.code(cy.kind,cy.phase);
      }
      const inset=look===OFFICE ? 0.23 : j>0 ? 0.83 : 0.35;
      const cap=look===OFFICE ? 0.24 : Math.max(0.46,step-3.25);
      panel(-span,span,y+inset,y+step-cap,light ? -glass : glass);
      b.glazing(span*2,seed+i+j,true);
      if (shop && !j) b.pane(3);
      if (shop && !j) b.tone(1.45,1.45,1.1,1.1);
      else if (main && j===0) b.tone(1,1,0.66,0.66);
      if (j && main && (look===HOTEL || look===FLATS)) {
        b.near(()=>{
          panel(-span,span,y+0.38,y+0.83,look===HOTEL ? trim : accent,0.68,0.055);
          b.tone(1.1,1.1,0.63,0.63);
        });
      }
    }
    if (main && (look===HOTEL || look===FLATS)) {
      const n=Math.min(6,Math.ceil(w/7.6));
      if (n>=3) jambs(b,cx,cz,dz,-dx,span,0.35,h-0.29,trim);
      const bays=n>=3 ? n-2 : n;
      for (let j=1;j<bays;j++) {
        const u=span*(2*j/bays-1);
        b.near(()=>panel(u-0.26,u+0.26,0,h-0.31,paint,0.12));
      }
    }
    if (look===SHOP && floors===1 && h>5.4) {
      panel(-span,span,h-1.85,h-0.84,0x486366);
      b.glazing(span*2,seed+i,true);
    }
    if (corner) {
      b.near(()=>{
        panel(-span,span,2.53,3.05,accent,1.29,.08);
        b.tone(1.45,1.45,.78,.78);
      });
    }
    if (main) {
      const bays=look===SHOP ? Math.min(4,Math.max(1,Math.round(w/11))) : 1;
      if (!low && (neon || shop)) {
        // The canopies' glowing lip: one line of light along the whole front (two triangles, in the far LOD too).
        const y=Math.min(step-0.5,2.85);
        panel(-span,span,y-(shop ? .47 : .28),y-(shop ? .39 : .2),neon || cy.second,shop ? 1.35 : 1.07);
        b.code(cy.kind,cy.phase);
      }
      for (let j=0;j<bays;j++) {
        const width=Math.min(span/bays,6), u=span*((2*j+1)/bays-1);
        const y=Math.min(step-0.5,2.85);
        b.near(()=>{
          const door=Math.min(width*0.83,1.16);
          panel(u-door,u+door,0.015,y-0.13,0x294956,0.16);
          b.glazing(6.7,seed+j,true); // two narrower door leaves
          b.tone(1,1,0.45,0.45);
          const colour=look===SHOP ? canvas[(seed+j)%canvas.length] : accent;
          b.facade(paint,trim,colour);
          const rise=shop ? .24 : district===0 ? 0.55 : district===1 ? 0.33 : 0.17;
          if (!(shop && kit.awning)) {
            panel(u-width,u+width,y-(shop ? .39 : .2),y+rise,colour,shop ? 1.34 : 1.06,0.04);
            b.tone(1.12,1.12,0.62,0.62);
          }
          if (look!==SHOP) panel(u-width,u+width,y-0.34,y-0.2,colour,1.06);
          else if (j) {
            const joint=u-span/bays;
            panel(joint-0.17,joint+0.17,0,y,trim,0.17);
          }
        });
      }
    }
  }
  // A crown on a tall flat roof (after the walls: the roof's own triangles come first in the batch). The front
  // edge's frame: its direction, normal and the outline's extents across it.
  {
    const a=p[front], c=p[(front+1)%p.length], len=a.distanceTo(c), ex=(c.x-a.x)/len, ez=(c.y-a.y)/len;
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for (const q of p) {
      const u=(q.x-a.x)*ex+(q.y-a.y)*ez, v=(q.x-a.x)*ez-(q.y-a.y)*ex;
      u0=Math.min(u0,u); u1=Math.max(u1,u); v0=Math.min(v0,v); v1=Math.max(v1,v);
    }
    const mu=(u0+u1)/2, mv=(v0+v1)/2;
    // (an outline with many edges already spends most of a lot's triangles: it gets the mast, the cheapest crown)
    if (!low && !pitched && top>=14 && look!==HOUSE)
      crown(b,cy,a.x+mu*ex+mv*ez,a.y+mu*ez-mv*ex,u1-u0,v1-v0,Math.atan2(-ez,ex),top+0.02,b.neon,b.glints,[ez,-ex],p.length>=10);
  }
  return true;
}
