// Original street scenery on the three closed outlines. The chalk and
// pale copper of the arrival halls repeat in the bands of the guest wings.
// All faces belong to the normal opaque tile, including the illuminated glass.
import type { Batch } from './StreetMesh';
import { key, type StreetGraph } from './StreetGraph';
import { sign } from './Cyber';
import { BLADE0, FASCIA0 } from './Neon';

// Futuristic Anaheim (owner, 2026-12-16): the guest wings in platinum and pearl with ice-blue glass, a silver stair
// tower lit cool white and a neon roof line (the cyan tube under the cornice). The berms and fans are unchanged.
const plaster=0xdfe3e7, limestone=0xf1f2f0, bronze=0x9aa6b2, lagoon=0x2c4a5e;

// Use the exact same station on both sides of a tile cut. Along the corners
// bisect the outside normals, so the banks join even at a sharp return.
// All three polygons in drive.json wind clockwise in east/south coordinates.
function bank(b:Batch,id:number,wall:number[],graph:StreetGraph) {
  const n=wall.length;
  function out(i:number) {
    const j=(i+2)%n,dx=wall[j]-wall[i],dz=wall[j+1]-wall[i+1],len=Math.hypot(dx,dz);
    return [dz/len,-dx/len];
  }
  function section(i:number,t:number) {
    const j=(i+2)%n,[u,v]=out(i),[ax,az]=out((i+n-2)%n),[bx,bz]=out(j);
    const x=(wall[i]*(1-t)+wall[j]*t)/10,z=(wall[i+1]*(1-t)+wall[j+1]*t)/10;
    const dx=(ax*(1-t)+u+bx*t)*0.5,dz=(az*(1-t)+v+bz*t)*0.5;
    const gap=Math.min(8.3,...graph.near(x,z).map(r=>r.gap(x,z)));
    const width=Math.max(.12,gap-2.9);
    // At the northern service bend the outline clips the footway.
    // Pull back the entire section, including its coping.
    const inset=Math.max(0,3.05-gap)*1.6;
    const put=(d:number,y:number)=>[x+dx*(d-inset),y,z+dz*(d-inset)];
    const rise=1.9+0.48*Math.sin(x*.07-z*.09)+0.34*Math.cos(z*.18+x*.13);
    return [put(width,-.11),put(.52*width,rise*.54),put(0,rise+.24),
      put(0,3.32),put(.09,3.58)];
  }
  for (let i=0;i<n;i+=2) {
    const j=(i+2)%n, x=wall[i]/10,z=wall[i+1]/10;
    const dx=wall[j]/10-x,dz=wall[j+1]/10-z,steps=Math.ceil(Math.hypot(dx,dz)/16);
    // One set of strips for each straight stretch in the tile. There
    // used to be two closed boxes every 16 m even along a straight wall.
    let start=-1;
    for (let k=0;k<=steps;k++) {
      const cx=x+dx*(k+.5)/steps,cz=z+dz*(k+.5)/steps;
      if (k<steps && key(cx,cz)===id && !graph.near(cx,cz).some(r=>r.gap(cx,cz)<2)) {
        if (start<0) start=k;
        continue;
      }
      if (start<0) continue;
      const a=section(i,start/steps),c=section(i,k/steps);
      const tones=[0x708d3e,0x435f32,i%6?0xb18d6d:0xbd9779,limestone];
      for(let f=0;f<tones.length;f++) b.quad(tones[f],...a[f],...c[f],...c[f+1],...a[f+1]);
      start=-1;
    }
  }
}

// A local facade faces the street. u runs horizontally and d runs
// towards the street, so the same detail wraps onto the short returns.
function front(b:Batch,x:number,z:number,h:number) {
  const nx=Math.sin(h),nz=Math.cos(h);
  const at=(u:number,y:number,d:number)=>[x+u*nz+d*nx,y,z-u*nx+d*nz];
  return (tint:number,l:number,r:number,lo:number,hi:number,d:number,top=d)=>
    b.quad(tint,...at(l,lo,d),...at(r,lo,d),...at(r,hi,top),...at(l,hi,top));
}

// Distinct silhouettes at street height. The car parks have deep dark
// openings with narrow, sloped slab edges. Guest wings alternate warm
// plaster and teal glazing, with an offset vertical stairwell.
function wing(b:Batch,x:number,z:number,h:number,w:number,floors:number,park=false) {
  const depth=park?24:18, floor=park?3.2:3.46, y=4+floor*floors, r=w/2;
  const face=front(b,x,z,h), d=depth/2;
  b.box(x,y/2-.06,z,w,y+.12,depth,h,park?0xa99680:plaster);
  const phase=Math.abs(Math.round(x+z));
  for(let i=0;i<floors;i++) {
    const level=3.92+i*floor;
    if (park) {
      face(0x333338,-r+.5,r-.5,level,level+2.15,d+.1);
      face(0xe5d4b6,-r,r,level+2.15,level+2.68,d+.1,d+.55);
    } else {
      const glass=i%3?0x3b6c8a:0x2c4d66;
      face(i%3===1?glass:-glass,-r+.8,r-.8,level,level+2.66,d+.1);
      b.glazing(w-1.6,phase+i,true);
      face(limestone,-r,r,level+2.67,level+3.05,d+.08,d+.63);
    }
  }
  for (let k=-2;k<=2;k++) {
    const u=k*(r-.5)*.47;
    face(park?0xd0bda6:limestone,u-.34,u+.34,.3,y,d+.64);
  }
  face(park?0x594940:lagoon,-r-.3,r+.3,y-.22,y+.54,d+.69);
  if (!park) { face(0x00e5ff,-r-.3,r+.3,y-.32,y-.22,d+.7); b.code(1,Math.abs(Math.round(x))%1024); }
  face(limestone,-r-.6,r+.6,y+.54,y+.85,d+.69,d+1.03);
  if (!park) {
    const s=r*.49;
    face(bronze,s-3.1,s+3.1,0,y+.85,d+.72);
    face(0x254454,s-2.35,s+2.35,.1,y+.2,d+.81);
    for(let j=0;j<3;j++) face(-0xbfe3ff,s-1.9+j*1.82,s-1.76+j*1.82,1,y,d+.85);
    b.box(x+s*Math.cos(h),y+1.2,z-s*Math.sin(h),7.2,2.7,depth*.8,h,limestone);
  }
  // Futuristic Anaheim: each guest wing's name on its roof and a HOTEL blade down its street-side end; each car
  // park a PARKING sign with its blinking arrow. Invented names only (Neon.ts), drawn by the district's sign mesh.
  const nx=Math.sin(h),nz=Math.cos(h), at=(u:number,dd:number)=>[x+u*nz+dd*nx,z-u*nx+dd*nz];
  if (park) {
    const sw=Math.min(9,w*.3), t=sw/4, [px,pz]=at(-r*.25,d-.6);
    sign(b.neon,b.glints,px,pz,h,y+.95+t/2,sw,t,FASCIA0+25,true,phase,true,4);
    return;
  }
  const sw=Math.min(11,w*.36), t=sw/4, [px,pz]=at(-r*.3,d-1);
  sign(b.neon,b.glints,px,pz,h,y+.95+t/2,sw,t,FASCIA0+[3,21,4][phase%3],true,phase,true,4);
  const [bx,bz]=at(-r-.55,d-1.4), tall=Math.min(6,y*.4);
  sign(b.neon,b.glints,bx,bz,Math.atan2(nz,-nx),y*.55,1.1,tall,BLADE0+2,true,phase,false);
}

function plaza(b:Batch,x:number,z:number,h:number) {
  const face=front(b,x,z,h);
  // Open colonnade with a cantilevered, upturned eave. The screen
  // immediately behind the columns closes the pedestrian-only arcade.
  b.pad(x,z,41,32,h,0xcfb389);
  face(0x423633,-16,16,-.1,5.4,-4.1);
  face(-0x2a5560,-15.4,15.4,.22,4.3,-4);
  b.glazing(30.8,7,true);
  for (const u of [-14,-8,0,8,14]) {
    face(limestone,u-.33,u+.33,-.12,4.45,2.2);
    face(bronze,u-.16,u+.16,.14,4.4,2.23);
  }
  for(const side of [-1,1]) {
    const c=side*9;
    face(0x71402e,c-9,c+9,4.4,5,-4.1,4.2);
    face(-0xffb450,c-9,c+9,5,5.15,4.2);
    face(lagoon,c-9,c+9,5.15,5.78,4.2,4.66);
    face(limestone,c-9,c+9,5.78,6.05,4.66,4.84);
  }
  face(0x7e4f31,-4.7,4.7,4.26,5.69,-4.1,6.1);
  face(-0xffce81,-4.7,4.7,5.69,5.86,6.1);
  face(plaster,-4.7,4.7,5.86,6.58,6.1);
  face(bronze,-4.7,4.7,6.58,6.81,6.1,6.31);
}

// A lighter silhouette for the second row of palms across the forecourt.
// The three shaft faces taper into an arched crown. Alternate long, sagging
// outer leaves and shorter upright fans.
function fan(b:Batch,x:number,z:number,h:number) {
  const seed=x-z, px=x+.42*Math.cos(seed),pz=z+.42*Math.sin(seed);
  const root=(a:number)=>[x+.39*Math.cos(a),-.12,z+.39*Math.sin(a)];
  const top=(a:number)=>[px+.18*Math.cos(a),h,pz+.18*Math.sin(a)];
  const delta=Math.PI*2/3;
  for(let i=0;i<3;i++) {
    const a=i*delta;
    b.quad(0x987557,...root(a),...root(a+delta),...top(a+delta),...top(a));
    b.uplight(59,4);
  }
  for(let i=0;i<12;i++) {
    const a=seed+2.39996*i,dx=Math.cos(a),dz=Math.sin(a);
    const length=2.85+.57*Math.cos(i*1.7)-.005*i*i;
    const cx=px+.6*dx*length,cz=pz+.6*dz*length,y=h+.25+.13*i;
    b.quad(i<4?0x29442a:i<8?0x527433:0x779642,px,h,pz,
      cx-.46*dz,y,cz+.46*dx,px+length*dx,h-1.92+.34*i,pz+length*dz,
      cx+.46*dz,y-.28,cz-.46*dx);
  }
}

export function resort(b:Batch,id:number,graph:StreetGraph) {
  for(const wall of graph.data.walls) bank(b,id,wall,graph);
  const east=Math.PI/2;
  // Harbor drop-off across from the short unsigned approach. Towers and
  // garages are back behind the outline, with just the plaza by the kerb.
  if (id===key(-7953,-9624)) {
    wing(b,-7989,-9627,east,50,8);
    plaza(b,-7949,-9624,east);
    fan(b,-7932,-9638,12.8);
    fan(b,-7939,-9611,10.5);
    for (const z of [-9638,-9611]) {
      b.pad(-7936,z,16.4,5.9,0,0x67533a);
      b.box(-7936,.44,z,14.5,1.1,4.5,0,0x527340);
    }
  }
  if (id===key(-7950,-9510)) {
    wing(b,-7989,-9571,east,45,5);
    wing(b,-7987,-9483,east,71,4,true);
    fan(b,-7948,-9597,9); fan(b,-7945,-9568,12);
    fan(b,-7947,-9531,10);
  }
  if (id===key(-7950,-9810)) {
    wing(b,-7975,-9792,east,48,4,true);
    fan(b,-7948,-9774,10); fan(b,-7941,-9810,12); fan(b,-7944,-9767,13.4);
  }
  if (id===key(-7950,-9400)) {
    fan(b,-7947,-9416,9); fan(b,-7943,-9390,11); fan(b,-7945,-9430,10.8);
  }
  if (id===key(-8050,-9390)) wing(b,-8060,-9408,0,61,6);
  if (id===key(-8040,-9810)) wing(b,-8050,-9802,Math.PI,72,4,true);
  // Southern guest entry and the garage facing the western drive.
  if (id===key(-8410,-9270)) {
    wing(b,-8408,-9294,0,57,6);
    plaza(b,-8406,-9247,0);
    fan(b,-8423,-9240,11.7); fan(b,-8393,-9239,9.5);
  }
  if (id===key(-8590,-9270)) wing(b,-8572,-9290,0,70,4,true);
  if (id===key(-8260,-9311)) wing(b,-8273,-9311,0,48,5);
  if (id===key(-8680,-9400)) wing(b,-8653,-9351,-east,74,4,true);
  // A second arrival court by the north end of Harbor, and two short
  // returns along the west. None of the structures is an attraction.
  if (id===key(-7958,-10011)) {
    wing(b,-7975,-10053,east,39,8);
    plaza(b,-7942,-9992,east);
    fan(b,-7929,-9979,12.4); fan(b,-7932,-10007,10.3);
    fan(b,-7948,-9952,10.5);
  }
  if (id===key(-7922,-10129)) wing(b,-7958,-10165,east,64,4,true);
  if (id===key(-7924,-10350)) wing(b,-7953,-10322,east,51,6);
  if (id===key(-8693,-10268)) {
    wing(b,-8671,-10321,-east,69,4,true);
    fan(b,-8704,-10285,11); fan(b,-8708,-10340,9);
  }
}
