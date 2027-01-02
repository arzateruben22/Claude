// A frontage slot can ask the same 10 cm clearance question hundreds of
// times. Reject distant polygons before projecting onto every edge. Keep
// the original calculation at the boundary, including its roundoff.
import {wallGap,type Ctx} from '../../../src/game/anaheim/KitRules';

export function nearWalls(near:Ctx) {
  const bounds:number[]=[];
  for(const l of near.lots){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    const points=l.o;
    if(points){
      for(let i=0;i<points.length;i+=2){
        x0=Math.min(x0,points[i]);x1=Math.max(x1,points[i]);
        z0=Math.min(z0,points[i+1]);z1=Math.max(z1,points[i+1]);
      }
    }else{
      const w=Math.abs(l.c)*l.hw+Math.abs(l.s)*l.hd;
      const d=Math.abs(l.s)*l.hw+Math.abs(l.c)*l.hd;
      x0=l.x-w;x1=l.x+w;z0=l.z-d;z1=l.z+d;
    }
    bounds.push(x0-1e-6,x1+1e-6,z0-1e-6,z1+1e-6);
  }
  return (x:number,z:number,gap:number)=>{
    for(let i=0;i<bounds.length;i+=4){
      if(x+gap<bounds[i]||x-gap>bounds[i+1]||z+gap<bounds[i+2]||z-gap>bounds[i+3])continue;
      // Almost all probes miss every box. On a possible hit do the
      // original scan. No per-sample lists or changes to polygon order.
      return wallGap(near,x,z)<gap;
    }
    return false;
  };
}
