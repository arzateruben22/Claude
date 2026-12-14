import data from '../../data/anaheim/forecourts.json';
import type { Batch } from './StreetMesh';
import { TILE, type StreetGraph } from './StreetGraph';

// Offline outlines and aisle stations in decimetres. These surfaces stay
// between the ground (-.100) and building pads (-.084), below sidewalks.
const tiles: Record<number,number[][]> = data;
const mouth=4.1;

// Leave the flared ends of drives clear when planting a verge. Margin
// is extra room in metres for the half-length of the hedge or tree bed.
export function drivewayAt(x:number,z:number,margin:number) {
  const r=mouth+margin;
  for(let i=Math.floor((x-r)/TILE);i<=Math.floor((x+r)/TILE);i++) {
    for(let j=Math.floor((z-r)/TILE);j<=Math.floor((z+r)/TILE);j++) {
      const rows=tiles[i+1000*j];
      if(!rows) continue;
      for(const p of rows) {
        if(p[0]!==3) break; // driveways first in each tile
        const dx=x-p[1]/10,dz=z-p[2]/10;
        if(dx*dx+dz*dz<=r*r) return true;
      }
    }
  }
  return false;
}

export function forecourts(b:Batch,graph:StreetGraph,id:number) {
  const rows=tiles[id];
  if(!rows) return;
  for(const p of rows) {
    const kind=p[0];
    if(kind<3) {
      // Polygon records store corners followed by precomputed triangle
      // indices so parking court cutouts survive without a runtime tessellator.
      const light=(p[2]+p[3])%2;
      const color=kind===0 ? (light?0x686966:0x606464) :
        kind===1 ? (light?0x768d4e:0x809659) : (light?0x607a46:0x567447);
      const y=kind===0 ? -0.097 : kind===1 ? -0.095 : -0.093;
      for(let i=2+2*p[1];i<p.length;i+=3) {
        const a=2+p[i]*2,c=2+p[i+1]*2,d=2+p[i+2]*2;
        b.triangle(color,p[a]/10,y,p[a+1]/10,p[c]/10,y,p[c+1]/10,p[d]/10,y,p[d+1]/10);
      }
      continue;
    }
    const x=p[1]/10,z=p[2]/10;
    if(kind===3) {
      // A temporary arrival can add a street that was absent at bake time.
      if(graph.entry && graph.entry.gap(x,z,true)<mouth) continue;
      const dx=p[3]/10-x,dz=p[4]/10-z,length=Math.hypot(dx,dz);
      const u=dz/length,v=-dx/length;
      const slab=(a:number,c:number,w:number,r:number,color:number)=>{
        const ax=x-v*a,az=z+u*a,bx=x-v*c,bz=z+u*c,y=-0.09;
        b.quad(color,ax-w*u,y,az-w*v,bx-r*u,y,bz-r*v,bx+r*u,y,bz+r*v,ax+w*u,y,az+w*v);
      };
      slab(0,3.5,mouth,2.85,0xb5a995);
      slab(3.5,3.68,2.85,2.85,0x726d60);
      slab(3.68,length,2.85,2.85,0x72736f);
    } else {
      // A worn back line and four 3 m bays within the mapped lot.
      const u=Math.cos(p[3]/1000),v=Math.sin(p[3]/1000);
      const stripe=(l:number,r:number,a:number,c:number)=>{
        const y=-0.087;
        b.quad(0xd3cdb7,x+l*u+a*v,y,z-l*v+a*u,x+l*u+c*v,y,z-l*v+c*u,
          x+r*u+c*v,y,z-r*v+c*u,x+r*u+a*v,y,z-r*v+a*u);
      };
      stripe(2.31,2.5,-6.1,6.1);
      for(let k=-6;k<=6;k+=3) stripe(-2.5,2.31,k-0.1,k+0.1);
    }
  }
}
