import data from '../../data/anaheim/forecourts.json';
import { harborBuilding } from './city-v2/HarborLoader';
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

// Where two mapped drives meet the rebuilt court, the original slab
// (9 cm below street grade) was buried under both the pavement and the
// new lot. Reuse its three quads. Join the edge of link 13 to the covered
// span on 1457 and the shared aisle on 3780. Flare and grade are estimates.
function harborApron(b:Batch,graph:StreetGraph,p:number[],covered:boolean) {
  // The matching light sources live across the tile edge on the
  // building batches. Carry their falloff across the join. Their original
  // batches alone own the wet glints. No additional lighting pass.
  const spill=(x:number,z:number)=>{
    const lamp={x,z};
    b.lamps.push(lamp);
    b.dryLamps.add(lamp);
  };
  if(covered && b.harborDetail){
    spill(-7845.36,-8484.9);
    spill(-7850.14,-8484.9);
    for(const z of [-8476.6,-8493.3])
      spill(-7852.81+(z+8473)*.053,z);
  }else if(!covered){
    spill(-7855.7,-8439.32);
    spill(-7848.2,-8436.1);
    spill(-7845.54,-8465.42);
  }
  const road=graph.links[13],path=road.path();
  const x=p[1]/10,z=p[2]/10,s=road.nearest(x,z).s;
  const edge=(ds:number)=>{
    const pt=path.at(s+ds,road.halfWidth(s+ds)+.09);
    return [pt.x,-.038,pt.z] as const;
  };
  const endX=covered?-7854.68:-7850.9;
  const endZ=covered?-8484.48:-8454.4;
  const dx=endX-x,dz=endZ-z,len=Math.hypot(dx,dz);
  const station=(d:number,w:number,y:number)=>
    [x+(dx*d+dz*w)/len,y,z+(dz*d-dx*w)/len] as const;
  const a=edge(-mouth),b0=edge(mouth);
  const c=station(3.48,-2.85,-.017),d=station(3.48,2.85,-.017);
  const e=station(3.59,-2.85,-.017),f=station(3.59,2.85,-.017);
  b.quad(0xd1bda0,...a,...c,...d,...b0);
  b.quad(0x746757,...c,...e,...f,...d);
  b.quad(0x938472,...e,...station(len,-2.85,-.015),...station(len,2.85,-.015),...f);
  if(!b.harborDetail)return;
  b.near(()=>{
    for(const u of [-2.71,2.62]){
      b.quad(0xbca789,...station(3.66,u,-.01),...station(len-.04,u,-.009),
        ...station(len-.04,u+.09,-.009),...station(3.66,u+.09,-.01));
    }
    // The street edge is farther west than the original centre mark.
    // Put both expansion joints on the sloping face, including its flare.
    const joint=(t:number,u:number)=>{
      const l=a[0]+(c[0]-a[0])*t,r=b0[0]+(d[0]-b0[0])*t;
      const v=a[2]+(c[2]-a[2])*t,w=b0[2]+(d[2]-b0[2])*t;
      return [l+(r-l)*u,a[1]+(c[1]-a[1])*t+.004,v+(w-v)*u] as const;
    };
    for(const t of [1/3,2/3]){
      b.quad(0x9e8b75,...joint(t,.01),...joint(t+.006,.01),
        ...joint(t+.006,.99),...joint(t,.99));
    }
  });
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
      if(harborBuilding && ((p[1]===-78645 && p[2]===-84513) || (p[1]===-78653 && p[2]===-84844))){
        harborApron(b,graph,p,p[1]===-78653);
        continue;
      }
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
