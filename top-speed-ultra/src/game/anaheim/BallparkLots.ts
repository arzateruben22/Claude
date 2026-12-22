import lots from '../../data/anaheim/ballpark-lots.json';
import { ORIGIN, ballparkApron } from '../../onfoot/lot57/coords';
import { signPlaza } from './RSign';
import { BALLPARK, MAPPED_PARK, R_SIGN } from '../../onfoot/schefller/plan';
import { key } from './StreetGraph';
import type { Batch } from './StreetMesh';

// tools/anaheim/ballpark-lots.mjs clips the four mapped parking lots to
// the same 160 m grid as the streets. Coordinates in decimetres.
const tiles: Record<number,number[][]> = lots;
export function ballparkLots(b:Batch,id:number) {
  // Fill the gap in the mapped parking pavement where the old bowl stood.
  // Same street batch, below the aisle paint and above the district ground.
  const cx = ORIGIN.x + MAPPED_PARK.x, cz = ORIGIN.z + MAPPED_PARK.z;
  if (id === key(cx,cz)) {
    const apron = ballparkApron(MAPPED_PARK);
    for (let k=0;k<apron.length;k++) {
      const [x,z] = apron[k], [u,v] = apron[(k+1)%apron.length];
      b.triangle(0x656866,cx,-0.098,cz,ORIGIN.x+x,-0.098,ORIGIN.z+z,ORIGIN.x+u,-0.098,ORIGIN.z+v);
    }
  }
  if (id === key(ORIGIN.x + R_SIGN.x, ORIGIN.z + R_SIGN.z)) signPlaza(b);
  const tile = tiles[id];
  if (!tile) return;
  const [paving,aisles] = tile;
  const y = -0.097; // above the ground and below foundation pads
  for (let i=0;i<paving.length;i+=6) {
    b.triangle(0x656866,paving[i]/10,y,paving[i+1]/10,paving[i+2]/10,y,paving[i+3]/10,
      paving[i+4]/10,y,paving[i+5]/10);
  }
  // Each aisle stores its centre, bearing in milliradians, half-length and
  // whether to dress the end of the painted stalls with a planting island.
  for (let i=0;i<aisles.length;i+=5) {
    const x=aisles[i]/10, z=aisles[i+1]/10, a=aisles[i+2]/1000, half=aisles[i+3]/10;
    // Do not run a decorative aisle or its lamp island into the concourse.
    const dx=x-ORIGIN.x-BALLPARK.x, dz=z-ORIGIN.z-BALLPARK.z;
    if ((dx/(BALLPARK.rx+half+16))**2 + (dz/(BALLPARK.rz+half+16))**2 < 1) continue;
    const u=Math.cos(a), v=Math.sin(a);
    const paint=(l:number,r:number,start:number,end:number,h:number,color:number)=>{
      b.quad(color,x+u*l+v*start,h,z-v*l+u*start,x+u*l+v*end,h,z-v*l+u*end,
        x+u*r+v*end,h,z-v*r+u*end,x+u*r+v*start,h,z-v*r+u*start);
    };
    paint(-3.2,3.2,-half,half,-0.094,0x53585a);
    for (const side of [-1,1]) {
      paint(side*8.1-0.12,side*8.1+0.12,-6.5,6.5,-0.089,0xc1bba2);
      for (let k=-2;k<=2;k++) {
        paint(side*5.6-2.38,side*5.6+2.38,k*3.2-0.12,k*3.2+0.12,-0.089,0xcac5ae);
      }
    }
    if (!aisles[i+4]) continue;
    // A planted end cap. Keep the standards well below the rim of the bowl.
    // Only the underside of each fixture takes the tile's night glow.
    const px=x+u*5.8+v*8.35, pz=z-v*5.8+u*8.35;
    b.box(px,0.02,pz,5.8,0.26,2.9,a,0xafa790);
    b.box(px,0.42,pz,5.12,0.63,2.24,a,0x596f3e);
    // A ridge over the hedge and an inverted one under the lamp hood.
    // Tilting the lens keeps a sliver of warm light visible at street level.
    const ridge=(w:number,d:number,rim:number,peak:number,left:number,right:number,end:number)=>{
      for (const side of [-1,1]) {
        const dx=side*u*w, dz=-side*v*w;
        b.quad(side>0 ? right : left,
          px+dx-v*d,rim,pz+dz-u*d,px+dx+v*d,rim,pz+dz+u*d,
          px+v*d,peak,pz+u*d,px-v*d,peak,pz-u*d);
        const sx=px+side*v*d, sz=pz+side*u*d;
        b.triangle(end,sx-dx,rim,sz-dz,sx+dx,rim,sz+dz,sx,peak,sz);
      }
    };
    ridge(2.4,1,0.73,1.18,0x647c45,0x728749,0x62753e);
    b.box(px,4.35,pz,0.25,8.5,0.25,a,0x505a5c);
    b.box(px,8.62,pz,3.4,0.31,0.92,a,0x343f45);
    ridge(1.65,0.41,8.47,8.22,-0xffedc5,-0xffedc5,0xb0a890);
  }
}
