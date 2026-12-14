import { ShapeUtils, Vector2 } from 'three';
import rows from '../../data/anaheim/footprints.json';
import type { StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';

// tools/anaheim/footprints.mjs selects visible lots already carried by the
// tile stream. The first two entries identify a lot in drive.json, followed
// by height, facade, storeys, roof, street-facing edge and local dm pairs.
const key = (x:number,z:number) => x+1000000*z;
const plans = new Map(rows.map(row => [key(row[0],row[1]),row]));
const [SHOP,HOTEL,OFFICE,DECK,FLATS,HOUSE] = [0,1,2,3,4,5];
const plaster = [0xe0c9a6,0xc7b195,0xd6c6b8,0xe1d6c0,0xdfb88c,0xb88e78];
const tile = [0xb26745,0x8c5239,0x67453b,0x74615a];
const canvas = [0x226564,0xa5523f,0x354f65,0xa66e3a,0x286757];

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

export function footprint(b:Batch,g:StreetGraph,lot:number[]) {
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
  const paint=look===DECK ? 0xafa99a : look===OFFICE ? 0x84979f : plaster[seed%plaster.length];
  const trim=look===OFFICE ? 0xcbd1cd : look===DECK ? 0xd8d1bf : 0xf5e5cb;
  const accent=canvas[seed%canvas.length], top=H/10;
  const pitched=(roof>=2 || (look===HOUSE && !roof)) && top>3.5;
  const h=pitched ? top-Math.min(top*0.22,2.1) : top;
  cap(b,p,h,top,pitched ? tile[seed%tile.length] : look===DECK ? 0x898783 : 0xa69d8f);

  // Some lidar estimates and storey counts disagree. Keep the measured
  // height and give the glass at least a 2.35 m floor-to-floor spacing.
  const levels=F || (look===SHOP ? 1 : Math.round(h/(look===OFFICE ? 3.8 : 3.2)));
  const floors=Math.max(1,Math.min(12,levels,Math.floor(h/2.35))), step=h/floors;
  for(let i=0;i<p.length;i++) {
    const a=p[i], c=p[(i+1)%p.length], w=a.distanceTo(c), half=w/2;
    const dx=(c.x-a.x)/w, dz=(c.y-a.y)/w, cx=(a.x+c.x)/2, cz=(a.y+c.y)/2;
    const main=i===front, glaze=main || w>=Math.max(5,length*(look===HOUSE ? 0.58 : look===HOTEL ? 0.32 : 0.43));
    // The source ring is counter-clockwise in x,z. Positive depth projects
    // toward the street. Keep the lower vertices first for the glass shader.
    function panel(l:number,r:number,y:number,t:number,colour:number,depth=0.055,upper=depth) {
      const x=cx+dz*depth,z=cz-dx*depth,u=cx+dz*upper,v=cz-dx*upper;
      b.quad(colour,x+r*dx,y,z+r*dz,x+l*dx,y,z+l*dz,
        u+l*dx,t,v+l*dz,u+r*dx,t,v+r*dz);
    }
    panel(-half,half,-0.11,h,paint,0);
    if (!glaze) continue;
    const span=half-Math.min(0.65,half*0.13), lit=(seed+i)%3===0;
    const lintel=look===HOUSE ? 0x664638 : trim;
    if (main || look!==HOUSE) panel(-half,half,h-0.29,h,lintel,0.025,0.2);
    if (look===DECK) {
      // Open bays, deep spandrels and continuous concrete columns.
      for(let j=0;j<floors;j++) {
        const y=j*step;
        panel(-span,span,y+(j ? 0.94 : 0.18),y+step-0.42,0x252d31);
        if (main) panel(-span,span,y+step-0.62,y+step-0.42,j%2 ? trim : -0xbca982,0.08);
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
        b.glazing(2.4,seed+i);
        continue;
      }
      const bay=Math.min(1.12,span*0.18);
      for (const u of [-span*0.59,span*0.59]) {
        panel(u-bay,u+bay,0.85,Math.min(2.22,h-0.46),u<0&&lit ? -0x385965 : 0x385965);
        b.glazing(bay*2,seed+i);
      }
      panel(-0.62,0.62,-0.08,2.25,accent);
      panel(-1.35,1.35,2.26,2.62,tile[seed%tile.length],0.92,0.045);
      for (let j=1;j<floors;j++) {
        panel(-span*0.64,span*0.64,j*step+0.78,(j+1)*step-0.5,0x435960);
        b.glazing(span*1.28,seed+j);
      }
      continue;
    }

    const glass=look===OFFICE ? 0x275269 : look===HOTEL ? 0x396e78 : 0x344955;
    for (let j=0;j<floors;j++) {
      const y=j*step, light=(seed+i+3*j)%5<2;
      const inset=look===OFFICE ? 0.23 : j>0 ? 0.83 : 0.35;
      const cap=look===OFFICE ? 0.24 : Math.max(0.46,step-3.25);
      panel(-span,span,y+inset,y+step-cap,light ? -glass : glass);
      b.glazing(span*2,seed+i+j);
      if (j && main && (look===HOTEL || look===FLATS)) {
        // Balcony fascia and a narrow projecting sill.
        panel(-span,span,y+0.24,y+0.63,look===HOTEL ? trim : accent,0.48,0.18);
      }
    }
    if (look===OFFICE) {
      for (const u of [-span,span]) panel(u-0.23,u+0.23,0,h,trim,0.14);
    } else if (main && (look===HOTEL || look===FLATS)) {
      const n=Math.min(6,Math.ceil(w/7.6));
      for (let j=1;j<n;j++) {
        const u=span*(2*j/n-1);
        panel(u-0.26,u+0.26,0,h-0.31,paint,0.12);
      }
    }
    if (look===SHOP && floors===1 && h>5.4) {
      panel(-span,span,h-1.85,h-0.84,0x486366);
      b.glazing(span*2,seed+i);
    }
    if (main) {
      const bays=look===SHOP ? Math.min(4,Math.max(1,Math.round(w/11))) : 1;
      for (let j=0;j<bays;j++) {
        const width=Math.min(span/bays,6), u=span*((2*j+1)/bays-1);
        const y=Math.min(step-0.5,2.85);
        panel(u-0.98,u+0.98,-0.08,y-0.13,0x21323a,0.16);
        const colour=look===SHOP ? canvas[(seed+j)%canvas.length] : accent;
        panel(u-width,u+width,y-0.2,y+0.21,colour,1.06,0.12);
        panel(u-width,u+width,y-0.34,y-0.2,colour,1.06);
      }
    }
  }
  return true;
}
