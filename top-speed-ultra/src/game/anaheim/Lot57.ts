import type { Batch } from './StreetMesh';
import type { Path } from '../world/Path';

// Street-scale companion to onfoot/lot57/venue. The driveable aisle occupies
// the west of the site, so the Shed sits one bay east, with the yard wrapping
// round to the marquee. Local metres from the marquee, +z toward the driver.
const X = -5141, Z = -8394;
const brick = 0x8e4a36, cream = 0xf3e6c4, teal = 0x12333a, patina = 0x4f7f6a;
const red = 0xc8462f, steel = 0x293538, lit = -cream;

export function lot57(b:Batch,aisle?:Path) {
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number) {
    b.box(X+x,y,Z+z,w,h,d,0,c);
  }
  function front(x:number,y:number,z:number,w:number,h:number,c:number) {
    const a = X+x-w/2, d = a+w, t = y+h, v = Z+z;
    b.quad(c,a,y,v,a,t,v,d,t,v,d,y,v);
  }
  function side(x:number,y:number,z:number,w:number,h:number,c:number) {
    const a = Z+z-w/2, d = a+w, t = y+h, u = X+x;
    b.quad(c,u,y,a,u,y,d,u,t,d,u,t,a);
  }
  // Condensed enamel letters on the north wall and street side of the
  // existing aisle sign. Face the reader looking south from Orangewood.
  function lettering(x:number,y:number,z:number,scale:number) {
    function band(left:number,bottom:number,w:number,h:number) {
      front(x+(9-left-w/2)*scale,y+bottom*scale,z,w*scale,h*scale,lit);
    }
    band(0,0,1,5); band(1,0,2,1);
    band(3.7,0,1,5); band(4.7,0,1.3,1); band(4.7,4,1.3,1); band(6,0,1,5);
    band(7.6,4,3.2,1); band(8.7,0,1,4);
    band(12,4,3,1); band(12,3,1,1); band(12,2,3,1); band(14,1,1,1); band(12,0,3,1);
    band(15.6,4,3,1);
    const a = X+x-9.6*scale, v = Z+z;
    b.quad(lit,a,y+4*scale,v,a+scale,y+4*scale,v,a+2.2*scale,y,v,a+1.1*scale,y,v);
  }

  // Five north-light teeth. Dark reveals, individually glazed clerestories
  // and cream coping break up the roofline from the low driving camera.
  const west = 14.5, east = 42.5;
  box(28.5,3.55,26,28,7.3,52,brick);
  box(28.5,6.8,26,28.18,0.35,52.18,cream);
  box(28.5,0.28,26,28.16,0.65,52.16,0x613329);
  for (let i=0;i<5;i++) {
    const z = i*10.4, v = Z+z, end = v+10.4;
    for (const edge of [X+west,X+east])
      b.triangle(0x783f31,edge,7.2,v,edge,9.4,v,edge,7.2,end);
    b.quad(0xb9b8af,X+west,9.4,v,X+west,7.2,end,X+east,7.2,end,X+east,9.4,v);
    front(28.5,7.2,z,28,2.2,steel);
    for (let j=0;j<10;j++) {
      front(15.9+j*2.8,7.38,z-0.04,2.65,1.84,(i+j)%4===0 ? -0x6c939e : 0x558293);
    }
    box(28.5,9.4,z,28.42,0.2,0.29,steel);
    const bay = z+5.2;
    for (const x of [west,east]) {
      const dir = x===west ? -1 : 1;
      // Recessed roller doors and hoods on the yard, high windows over
      // the taproom and a deep covered entrance beside the parking bays.
      const door = x===east ? i<4 : i===2;
      const y = door ? 0.12 : 4.66, h = door ? 4.14 : 1.45;
      side(x+dir*0.1,y,bay,6.6,h,steel);
      for (let k=-1;k<=1;k++)
        side(x+dir*0.14,y+0.13,bay+2.1*k,1.95,h-0.26,k===0 || door ? -0x53737b : 0x385862);
      if (door) {
        side(x+dir*0.18,2.88,bay,6.6,0.12,steel);
        box(x+dir*0.87,4.39,bay,1.89,0.28,7,teal);
        box(x+dir*1.82,4.34,bay,0.15,0.19,6.92,lit);
      }
      box(x+dir*0.09,3.3,z+0.22,0.26,6.6,0.33,0x733928);
    }
  }
  box(28.5,5.13,-0.12,13,2.85,0.28,teal);
  lettering(28.5,4.05,-0.31,0.43);
  for (const x of [19.5,28.5,37.5]) {
    const door = x===28.5;
    const w = door ? 4.2 : 7.6, y = door ? 0.1 : 0.81;
    front(x,y,-0.09,w,3.24-y,steel);
    for (let i=0;i<4;i++) front(x+(i-1.5)*w/4,y+0.09,-0.14,w/4-0.15,3.02-y,i===1 || door ? -0x587880 : 0x3c6069);
    box(x,3.44,-0.73,w+0.55,0.22,1.54,teal);
    box(x,3.43,-1.5,w+0.5,0.13,0.09,cream);
  }

  // Market parasols over long tables. Only the upper canvas, valance
  // and silhouette of each bench need to read from the street.
  function umbrella(x:number,z:number,trim:number) {
    const u = X+x, v = Z+z;
    box(x,1.49,z,0.105,3,0.105,0x72513a);
    box(x,0.8,z,0.9,0.15,3.1,0xb98752);
    for (const dx of [-0.77,0.77]) {
      side(x+dx,0.35,z,2.8,0.18,0x966543);
      for (const dz of [-1.1,1.1]) front(x+dx,0,z+dz,0.18,0.46,steel);
    }
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4, d = a+Math.PI/4;
      const ax = u+1.99*Math.cos(a), az = v+1.99*Math.sin(a);
      const dx = u+1.99*Math.cos(d), dz = v+1.99*Math.sin(d);
      b.triangle(i%2 ? 0xe5d6b8 : cream,u,3.13,v,dx,2.48,dz,ax,2.48,az);
      b.quad(trim,ax,2.48,az,dx,2.48,dz,dx,2.22,dz,ax,2.22,az);
    }
  }
  // Sagging festoon cables with crossed lamp faces, using the same night
  // channel as street lamps. Over the parking aisle keep at least 5 m clear.
  function festoon(left:number,right:number,z:number) {
    const v = Z+z, count = 14;
    for (const x of [left,right]) {
      box(x,3.3,z,0.16,6.7,0.16,steel);
      box(x,0.53,z,0.53,1.21,0.53,0xb9ac96);
      b.lamps.push({x:X+x,z:v});
    }
    const height = (t:number) => 6.5-4.6*t*(1-t);
    for (let i=0;i<count;i++) {
      const x = left+(right-left)*i/count, a = X+x, d = a+(right-left)/count;
      const h = height(i/count), t = height((i+1)/count);
      b.quad(steel,a,h,v,d,t,v,d,t+0.055,v,a,h+0.055,v);
      if (i>0) {
        front(x,h-0.25,z,0.2,0.25,lit);
        side(x,h-0.25,z,0.2,0.25,lit);
      }
    }
  }
  box(59.5,0,-1,33,0.22,9,0xc6bdad);
  box(59.5,0,19,33,0.21,31,0xb68c75);
  for (const z of [3,16,29]) {
    festoon(44.6,74.7,z);
    for (const x of [49,56,63,70]) umbrella(x,z+2,x===56 || x===70 ? patina : 0x22636c);
  }

  // Frontage and the existing marquee. The driver's side keeps its atlas
  // text. Setting the footway back also clears the rounded driveway end.
  box(14.7,0,-3,57.3,0.21,6,0xc8bcaa);
  box(0,0,0.7,21.8,0.19,1.4,0xbdb5a7);
  // Extend the paving below the painted end bay. The curb stays beyond
  // the rounded end cap used by the driving physics.
  b.pad(X,Z+6,21.8,9.2,0,0x636667);
  lettering(0,3.43,-0.24,0.265);
  box(0,5.14,0,10.8,0.22,0.78,teal);
  box(0,3.12,0,10.57,0.15,0.6,red);
  for (const x of [-8.1,8.1]) umbrella(x,-1.25,teal);
  for (const z of [5,23,42]) festoon(-11.3,12.3,z);

  // Follow the same stations as the stall dividers in Batch. These are
  // outside the full four-lane collision strip, including through the bend.
  if (aisle) for (let s=32;s+8<=aisle.len;s+=8) {
    for (const dir of [-1,1]) {
      for (let i=0;i<3;i++) {
        const p = aisle.at(s+1.35+2.75*i,dir*9.1);
        b.box(p.x,0.09,p.z,0.21,0.18,1.74,p.h,0xe0d9c5);
      }
      const q = aisle.at(s+4,dir*10.95);
      b.box(q.x,0.21,q.z,0.79,0.56,5.6,q.h,0xaa7861);
      b.box(q.x,0.69,q.z,0.74,0.48,5.35,q.h,s%16 ? 0x688649 : 0x4f694a);
    }
  }
  for (const [x,w] of [[-8.5,6.8],[10.2,9.7],[20.5,10],[36.4,10],[57.5,19],[71.5,8]]) {
    box(x,0.47,-5,w,1.04,0.86,brick);
    box(x,1,-5,w+0.1,0.13,1,cream);
    box(x,1.21,-5,w-0.25,0.38,0.77,0x567546);
  }
}
