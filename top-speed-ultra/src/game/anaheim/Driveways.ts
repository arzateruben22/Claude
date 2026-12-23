import aprons from '../../data/anaheim/forecourts.json';
import type { TrafficCar } from '../traffic/Traffic';
import { Path } from '../world/Path';
import { SHUTTLE } from './Shuttles';
import { clamp } from '../util';
import { EAST, SOUTH, STREET_LANE, TILE, key, type Link, type StreetGraph } from './StreetGraph';

const tiles:Record<number,number[][]> = aprons;
// Use the rendered triangles (including cutouts), not a lot's bounding box.
// A driveway's endpoint is fixed by the offline geometry.
const parking=Object.values(tiles).flat().filter(p=>p[0]===0);
const inParking=new WeakMap<number[],boolean>();
function servesParking(mouth:number[],x:number,z:number) {
  const known=inParking.get(mouth);
  if(known!==undefined) return known;
  const inside=parking.some(p=>{
    const side=(a:number,b:number)=>(p[b]-p[a])*(10*z-p[a+1])-(p[b+1]-p[a+1])*(10*x-p[a]);
    for(let i=2+2*p[1];i<p.length;i+=3) {
      const a=2+p[i]*2,b=2+p[i+1]*2,c=2+p[i+2]*2;
      const u=side(a,b),v=side(b,c),w=side(c,a);
      if((u>=0 && v>=0 && w>=0) || (u<=0 && v<=0 && w<=0)) return true;
    }
    return false;
  });
  inParking.set(mouth,inside);
  return inside;
}

interface Trip {
  road:Link; lane:Path; join:number; finish:number; leaving:boolean;
  mouth:number[]; merge:{x:number; z:number; h:number}; check:number;
}

// Only some curbside parking slots become arrivals or departures. The same
// car, signal, wheels and swept contact follow a temporary one-lane path.
export class Driveways {
  private readonly moving = new WeakMap<TrafficCar,Trip>();
  private leaving = false;
  constructor(private graph:StreetGraph, private rejoin:(car:TrafficCar,road:Link)=>void) {}

  plan(c:TrafficCar,road:Link,cars:TrafficCar[],x:number,z:number,first:boolean) {
    // At initial placement, prefer a marked lot on this street, even if
    // its driveway belongs to the other carriageway of a divided road.
    // Later arrivals stay on the selected approach outside the camera.
    return (first && this.place(c,road,cars,x,z,first,true)) || this.place(c,road,cars,x,z,first,false);
  }

  private place(c:TrafficCar,source:Link,cars:TrafficCar[],x:number,z:number,first:boolean,lot:boolean) {
    const tile=key(c.x,c.z), side=this.leaving ? 1 : -1;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      for(const mouth of tiles[tile+i+j*1000] ?? []) {
        if(mouth[0]!==3) break; // same mapped service ways as Forecourts
        const a=mouth[1]/10,b=mouth[2]/10;
        if(Math.hypot(a-c.x,b-c.z)>(lot ? TILE : 110)) continue;
        const dx=mouth[3]/10-a,dz=mouth[4]/10-b,length=Math.hypot(dx,dz);
        const u=dx/length,v=dz/length;
        const depth=Math.min(length-3,14), tx=a+u*depth,tz=b+v*depth;
        let road=source, lane=c.path;
        if(lot) {
          if(!source.label || !servesParking(mouth,tx,tz)) continue;
          const curb=this.graph.near(a,b).find(r=>r.label===source.label && !r.departure &&
            r!==this.graph.entry && (r.twoWay ? r.lanes/2 : r.lanes)>=2 && Math.abs(r.gap(a,b)-2.1)<=0.7);
          if(!curb) continue;
          road=curb;
          lane=road.path(road.twoWay && road.path().project(a,b,road.path().len/2).d<0);
        }
        const {s,d}=lane.project(a,b,lane===c.path ? c.s : lane.len/2);
        // Keep the entire turn, including the ten metres on the lane,
        // outside both junctions. Never turn across opposing traffic.
        const join=s+side*10, h=lane.heading(s);
        if(Math.min(s,join)<30 || Math.max(s,join)>lane.len-30 || Math.abs(d-road.width-2.1)>0.7) continue;
        if(-u*Math.cos(h)+v*Math.sin(h)<0.92) continue;
        if(this.graph.near(a,b).some(r=>r!==road && r.gap(a,b,true)<10)) continue;
        if(this.graph.near(tx,tz).some(r=>r!==road && r.gap(tx,tz,true)<5) || !this.clearLot(a,b,tx,tz)) continue;
        const offset=lane.laneCenter(lane.lanes-1), station=lane.at(join,offset);
        const px=this.leaving ? tx : station.x, pz=this.leaving ? tz : station.z;
        const dist=Math.hypot(px-x,pz-z);
        if(dist<(first ? 22 : 150) || dist>290) continue;
        if(cars.some(other=>other!==c && (this.moving.get(other)?.mouth===mouth ||
          Math.hypot(other.x-px,other.z-pz)<15 || Math.hypot(other.x-a,other.z-b)<10 ||
          Math.hypot(other.x-tx,other.z-tz)<6))) continue;

        // Tangent on both ends. Extend beyond the handoff to avoid Path's
        // partial final sample changing speed at the return to the street.
        const point=(x:number,z:number,level:number)=>[x,z,this.graph.base+EAST*x+SOUTH*z+level];
        const street=(along:number,out=0)=>{
          const q=lane.at(s+side*along,offset+out);
          return point(q.x,q.z,0);
        };
        const court=(t:number)=>point(a+u*t,b+v*t,-0.09);
        const points=[street(14),street(10),street(6),street(2,1.4),court(0),court(3),court(depth)];
        if(this.leaving) points.reverse();
        const path=new Path(lane.id,'m',1,new Float64Array(points.flat()),null,null,null,false,STREET_LANE);
        const finish=this.leaving ? path.ctrlS[5] : path.len;
        c.lane=c.from=c.to=lane.lanes-1;
        c.path=path; c.s=c.ps=this.leaving ? 0 : path.ctrlS[1]; c.d=c.pd=0;
        c.v0=3.6; c.v=this.leaving ? 0 : c.v0; c.sig=1;
        path.at(c.s,0,c);
        this.moving.set(c,{road,lane,join,finish,leaving:this.leaving,mouth,merge:station,check:0});
        this.leaving=!this.leaving;
        return true;
      }
    }
  }

  // Reject the full swept corridor if it clips even the bounding circle of
  // a mapped building, including footprints centred in an adjacent tile.
  private clearLot(a:number,b:number,x:number,z:number) {
    const tile=key(a,b),dx=x-a,dz=z-b;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      for(const [X,Z,w,h] of this.graph.lots.get(tile+i+j*1000) ?? []) {
        const u=X/10-a,v=Z/10-b,t=clamp((u*dx+v*dz)/(dx*dx+dz*dz),0,1);
        if(Math.hypot(u-dx*t,v-dz*t)<Math.hypot(w,h)/20+3) return false;
      }
    }
    return true;
  }

  step(c:TrafficCar,cars:TrafficCar[],x:number,z:number,dt:number,time:number) {
    const trip=this.moving.get(c);
    if(!trip) return false;
    const {lane,road,join,finish,leaving,merge}=trip;
    if(time>=trip.check) {
      trip.check=time+0.1;
      let target=c.v0;
      const sn=Math.sin(c.h), cs=Math.cos(c.h);
      const fx=Math.sin(merge.h),fz=Math.cos(merge.h);
      for(let i=-1;i<cars.length;i++) {
        const o=cars[i];
        if(o===c) continue;
        const ox=o ? o.x : x, oz=o ? o.z : z;
        const dx=ox-c.x,dz=oz-c.z,gap=sn*dx+cs*dz;
        if(gap>0 && Math.abs(cs*dx-sn*dz)<2.6) target=Math.min(target,Math.max(0,gap-(o?.cls===SHUTTLE ? 7.5 : 6)));
        // Wait inside the driveway for a gap before committing to the
        // curb lane. Account for traffic closing during the entire turn.
        if(leaving && c.s<trip.finish-11) {
          const u=ox-merge.x,v=oz-merge.z,along=u*fx+v*fz;
          if(Math.abs(u*fz-v*fx)<2.7 && along<8 && along>-(o ? 16+o.v*4 : 58))
            target=Math.min(target,Math.max(0,trip.finish-14-c.s));
        }
      }
      if(!leaving) target=Math.min(target,Math.max(0,finish-c.s));
      c.acc=clamp((target-c.v)*4,-6.5,2.2);
    }
    c.ps=c.s;
    c.v=clamp(c.v+c.acc*dt,0,c.v0);
    c.s+=c.v*dt; c.spin+=c.v*dt/0.34;
    if(c.s>=finish-0.02) {
      c.sig=0; c.acc=0; this.moving.delete(c);
      if(leaving) {
        c.path=lane; c.s=c.ps=join; c.d=c.pd=lane.laneCenter(c.lane)+(c.off ? c.d : 0);
        c.v0=11; this.rejoin(c,road);
      } else {
        c.s=c.ps=finish; c.v=c.v0=0;
      }
    }
    c.path.at(c.s,c.d,c);
    return true;
  }
}
