// Safety loops live outside the route graph. A map cut isn't a real interchange:
// neither navigation nor a time trial can shortcut through one.
import { Path, STEP } from './Path';
import { ReturnLane } from './ReturnLane';
import type { Network } from './Network';
import type { TrafficCar } from '../traffic/Traffic';
import type { CarPhysics } from '../vehicle/Physics';
import { clamp, smoothstep } from '../util';
import pairs from '../../data/return-links.json';
const targets:Record<number,number>=pairs;

type Pose={x:number;z:number;h:number;y:number};
const twoPi=Math.PI*2;
const wrap=(a:number)=>(a%twoPi+twoPi)%twoPi;

// Tangent circle / straight / circle at arbitrary skew. Evaluate the four
// possible tangent pairs and prefer the shortest forward-only connector.
function connector(a:Pose,b:Pose,r:number) {
  if(Math.cos(a.h-b.h)<-.8) {
    // Near-parallel carriageways can be closer than two turning radii.
    // Flare them apart first instead of crossing both streams twice.
    const h=Math.atan2(Math.sin(a.h)-Math.sin(b.h),Math.cos(a.h)-Math.cos(b.h));
    const sn=Math.sin(h),cs=Math.cos(h);
    const gap=(b.x-a.x)*cs-(b.z-a.z)*sn;
    const shift=(b.x-a.x)*sn+(b.z-a.z)*cs;
    const side=gap<0?-1:1;
    r=clamp(Math.abs(gap)/2,r,r*2);
    const reach=Math.abs(shift)/2+Math.max(30,Math.abs(gap)*.5);
    const x=(a.x+b.x)/2+sn*reach,z=(a.z+b.z)/2+cs*reach;
    const pts:number[]=[];
    const neck=(p:Pose,from:boolean)=>{
      const m=from?1:-1;
      const endX=x-side*m*r*cs,endZ=z+side*m*r*sn;
      const length=Math.hypot(endX-p.x,endZ-p.z);
      const n=Math.ceil(length/4);
      for(let j=0;j<n;j++) {
        const t=from?j/n:1-(j+1)/n, u=1-t;
        pts.push(p.x*u*u*u+3*u*u*t*(p.x+m*length*Math.sin(p.h)/3)+3*u*t*t*(endX-sn*length/3)+endX*t*t*t,
          p.z*u*u*u+3*u*u*t*(p.z+m*length*Math.cos(p.h)/3)+3*u*t*t*(endZ-cs*length/3)+endZ*t*t*t,0);
      }
    };
    neck(a,true);
    for(let j=0;j<=16;j++){
      const angle=h+side*Math.PI*j/16;
      pts.push(x-side*r*Math.cos(angle),z+side*r*Math.sin(angle),0);
    }
    neck(b,false);
    for(let i=2;i<pts.length;i+=3) pts[i]=a.y+(b.y-a.y)*smoothstep(0,1,(i-2)/(pts.length-3));
    return pts;
  }
  const centre=(p:Pose,side:number)=>({x:p.x+side*r*Math.cos(p.h),z:p.z-side*r*Math.sin(p.h)});
  let best=Infinity;
  let result:number[]=[];
  for (const left of [-1,1]) for (const right of [-1,1]) {
    const x=centre(a,left), y=centre(b,right), dx=y.x-x.x, dz=y.z-x.z;
    const distance=Math.hypot(dx,dz), offset=(left-right)*r;
    if (distance<Math.abs(offset) || distance<.0001) continue;
    const h=Math.atan2(dx,dz)+Math.asin(offset/distance);
    const first=wrap(left*(h-a.h)),last=wrap(right*(b.h-h));
    const flat=Math.sqrt(distance*distance-offset*offset), length=(first+last)*r+flat;
    if(length>=best) continue;
    best=length;
    result=[];
    const n=Math.ceil(length/3.5);
    for(let i=0;i<=n;i++){
      const s=length*i/n, t=s-r*first;
      let xx:number,zz:number;
      if(t<=0) {
        const angle=a.h+left*s/r;
        xx=x.x-left*r*Math.cos(angle); zz=x.z+left*r*Math.sin(angle);
      } else if(t<flat) {
        xx=x.x-left*r*Math.cos(h)+t*Math.sin(h); zz=x.z+left*r*Math.sin(h)+t*Math.cos(h);
      } else {
        const angle=b.h-right*(length-s)/r;
        xx=y.x-right*r*Math.cos(angle); zz=y.z+right*r*Math.sin(angle);
      }
      result.push(xx,zz,a.y+(b.y-a.y)*smoothstep(0,1,i/n));
    }
  }
  return result;
}

// Finish the 57 taper beyond the ramp at its map cut.
const apron=(p:Path)=>p.id===8?260:175;
// Metres. The two short necks use different radii to clear adjacent
// decks. The higher bridge clears a through lane. The final two tapers
// must stay clear of existing junctions. Match BOTH ids so a new pairing
// never inherits dimensions fitted to a different interchange.
interface Fit { radius?:number; rise?:number; from?:number; to?:number }
const fits:Partial<Record<number,Fit & {target:number}>>={
  1042:{target:207,radius:18},
  877:{target:212,radius:14},
  844:{target:739,radius:9},
  94:{target:796,rise:7.8},
  1113:{target:91,from:54},
  800:{target:163,to:64},
};
// These cloverleaf entrances start under their own upper deck. An
// elevated taper on the first 80 m would close the lower lane to traffic.
// Join the right shoulder farther round, clear of both levels.
const cloverleaf:Partial<Record<number,{source:number; station:number}>>={
  207:{source:1042,station:210},
  221:{source:764,station:306},
  608:{source:122,station:138},
  703:{source:176,station:156},
  705:{source:684,station:306},
  751:{source:319,station:180},
  801:{source:808,station:270},
  860:{source:533,station:132},
};
function sideEntry(target:Path) {
  const entry=cloverleaf[target.id];
  return entry && targets[entry.source]===target.id ? entry : undefined;
}
export class FreewayReturn extends ReturnLane {
  readonly shoulderMerge:boolean;
  readonly lane:number;
  constructor(source:Path,target:Path,mouth:number,trial?:Fit) {
    const pair=fits[source.id];
    const fit=trial ?? (pair?.target===target.id?pair:undefined);
    const rise=fit?.rise ?? 4.2;
    const fromS=Math.max(1,source.end-(fit?.from ?? 75));
    const entry=sideEntry(target);
    const side=entry?.source===source.id;
    if(side) mouth=entry.station;
    const toS=Math.min(target.end-2,mouth+(source.main?apron(source):(fit?.to ?? 80)));
    const lane=target.main?target.lanes-1:0, finish=target.laneCenter(lane);
    const shoulder=target.main?target.wallR+4.7:side?target.wallR+4.3:finish;
    const a=source.at(source.end,0), b=target.at(mouth,shoulder);
    // The end wall still closes the lower road and the start still protects
    // reverse travel. Rise above both, then settle into the real return lane.
    a.y+=rise;
    if(!side)b.y+=rise;
    const pts:number[]=[];
    const approach=(p:Path,l:number,r:number,d:number,back:boolean)=>{
      const n=Math.ceil((r-l)/3.5);
      for(let i=back?1:0;i<(back?n+1:n);i++) {
        const t=i/n, u=l+(r-l)*t;
        const merge=back && (target.main || side);
        const q=p.at(u,merge?d+(shoulder-d)*smoothstep(0,60,r-u):d);
        const grade=merge?clamp((r-u-55)/(r-l-55),0,1):back?1-t:t;
        pts.push(q.x,q.z,back && side?q.y:q.y+rise*smoothstep(0,1,grade));
      }
    };
    approach(source,fromS,source.end,0,false);
    pts.push(...connector(a,b,fit?.radius ?? (source.main?15:side?25:11)));
    approach(target,mouth,toS,finish,true);
    super(source,0,target,finish,new Float64Array(pts),fromS,toS);
    this.shoulderMerge=target.main || side;
    this.lane=lane;
    this.next=target;
  }
  width(s:number) {
    return 3.4+Math.max(0,this.source.edgeR-2.4)*(1-smoothstep(0,38,s));
  }
  // Keep clearance over bridge rails and the terrain outside the baked
  // ribbons. Never pull a merge away from its real pavement.
  clear(net:Network) {
    const y=this.ys.slice(), last=this.n-1-(this.shoulderMerge?Math.ceil(58/STEP):0);
    for(let i=0;i<last;i++){
      const along=i*STEP;
      if(along<this.source.end-this.fromS-5 || along>(this.shoulderMerge?this.len-93:this.len-35)) continue;
      const x=this.xs[i],z=this.zs[i];
      let required=net.ground(x,z)+1;
      if (i%3===0) for (const hit of net.near(x,z,6)) {
        if(hit.s<0 || hit.s>hit.path.end || (hit.path===this.source && along<this.source.end-this.fromS+10)
          || (hit.path===this.target && along>this.len-(this.target.main?apron(this.source)-1:this.shoulderMerge?100:90))) continue;
        if(Math.abs(hit.d)<hit.path.wallR+5) required=Math.max(required,hit.path.height(hit.s)+6.5);
      }
      y[i]=Math.max(y[i],required);
    }
    // Smallest uniform grade that can reach all required clearances from
    // both portals. Use the upper envelope, easing crowns over several samples.
    let grade=.2;
    const n=last;
    for(let i=1;i<n;i++) grade=Math.max(grade,(y[i]-y[0])/i,(y[i]-y[n])/(n-i));
    for(let i=1;i<=n;i++) y[i]=Math.max(y[i],y[i-1]-grade);
    for(let i=n-1;i>=0;i--) y[i]=Math.max(y[i],y[i+1]-grade);
    const dy=new Float32Array(this.n);
    for(let i=1;i<n;i++) {
      const span=Math.min(4,i,n-i);
      let sum=0;
      for(let j=i-span;j<=i+span;j++) sum+=y[j];
      dy[i]=sum/(2*span+1)-this.ys[i];
    }
    this.lift(dy);
  }
}

const cache=new WeakMap<Network,Map<Path,FreewayReturn|null>>();
// Construct lazily when streaming the last chunk, never on boot.
export function freewayReturn(net:Network,road:Path):FreewayReturn|null {
  if(road.next || !(road.id in targets)) return null;
  let turns=cache.get(net);
  if(!turns) cache.set(net,turns=new Map());
  const cached=turns.get(road);
  if(cached!==undefined) return cached;
  const a=road.at(road.end,0);
  const target=net.paths[targets[road.id]];
  const mouth=road.main?clamp(target.project(a.x,a.z,0).s,0,target.end-60):0;
  const turn=new FreewayReturn(road,target,mouth);
  turn.clear(net);
  turns.set(road,turn);
  return turn;
}

// The receiving freeway remains a through road. The elevated lane
// descends outside its right shoulder, reaching road height before the taper.
const openings=new WeakMap<Path,number>();
export function returnOpening(net:Network,target:Path,s:number) {
  let at=openings.get(target);
  if(at===undefined) {
    const source=target.main && net.mains.find(p=>!p.next && targets[p.id]===target.id);
    if(!source) at=(sideEntry(target)?.station ?? Infinity)+80;
    else {
      const a=source.at(source.end,0);
      at=Math.max(0,target.project(a.x,a.z,0).s)+apron(source);
    }
    openings.set(target,at);
  }
  return s>=at-49 && s<=at-4;
}

// The game slows the car for the loop: from 300 m before the road's end at 8 m/s². Over 177 mph (the cars of 2026-12-21
// do 240 to 400) from as far back as it takes at 14 m/s², which it firms up to between 110 and 180 mph, so a car comes
// to the loop no faster than one did at the old top speeds.
export function followReturn(net:Network,car:CarPhysics,road:Path,dt:number) {
  if(road.next && !(road instanceof FreewayReturn)) return;
  if(road.end-car.s>Math.max(300,75+car.vx*car.vx/28) && !(road instanceof FreewayReturn)) return;
  // The fallback begins 75 m from the end, before the 30 m city seam.
  // Stay on the exit through the preview whenever the streets are open.
  if(!(road instanceof FreewayReturn) && net.streetExitOpen?.(road)) return;
  const lane=road instanceof FreewayReturn?road:freewayReturn(net,road);
  if(!lane) return;
  const gap=lane===road?0:Math.max(0,lane.fromS-car.s);
  const limit=Math.sqrt((lane.source.main?22:15)**2+13*gap);
  if(car.vx>limit) car.vx=Math.max(limit,car.vx-dt*(8+6*smoothstep(50,80,car.vx)));
  return lane.follow(car,road,dt);
}

// Work in the same station coordinates as traffic, carrying the residual
// distance across both joins. Patrols use the same lane and do not despawn.
export function transferReturn(net:Network,c:TrafficCar) {
  const p=c.path;
  if(p instanceof FreewayReturn) {
    if(c.s>=p.len) {
      c.path=p.target; c.s=c.ps=p.toS+c.s-p.len;
      c.lane=c.to=c.from=p.lane; c.leanBy=0; c.d=c.pd=p.finish+(c.off ? c.d : 0);
    }
    return true;
  }
  if(p.next || c.s<p.end-76 || net.streetExitOpen?.(p)) return false;
  const lane=freewayReturn(net,p);
  if(!lane || c.s<lane.fromS) return false;
  c.path=lane; c.ps=c.s=c.s-lane.fromS;
  c.lane=c.to=c.from=0;
  c.t=-1; c.sig=0;
  return true;
}
