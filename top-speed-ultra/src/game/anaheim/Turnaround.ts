// Temporary road-end treatments, kept separate from the mapped streets and
// their routing graph. The same lane centre drives the car, traffic and patrols.
import { ReturnLane, roadEnds } from '../world/ReturnLane';
import { Path, STEP } from '../world/Path';
import { clamp } from '../util';
import type { Link } from './StreetGraph';
import type { Batch } from './StreetMesh';

export const travelLane = (road:Link) => road.twoWay ? road.lanes/2 : Math.floor((road.lanes-1)/2);

function curve(source:Path, start:number, target:Path, finish:number) {
  const i=source.n-1, h=source.hs[i], sn=Math.sin(h), cs=Math.cos(h);
  const a={x:source.xs[i]-cs*start,z:source.zs[i]+sn*start,y:source.ys[i]};
  const b=target.at(0,finish);
  // On divided streets the opposing carriageway can end a few metres
  // earlier. Put the semicircle clear of both ends and fan both lanes out
  // to it along tangent cubic curves. A narrow street gets the same bulb.
  const sep=(b.x-a.x)*cs-(b.z-a.z)*sn;
  // A strongly staggered pair (Euclid south of Katella) already supplies
  // a long approach. Keep the return stem at the 20 m taper length there.
  const stagger=Math.abs((b.x-a.x)*sn+(b.z-a.z)*cs);
  const r=Math.max(10,sep/2), reach=(stagger>48 ? 20 : 24)+stagger/2;
  const x=(a.x+b.x)/2+sn*reach, z=(a.z+b.z)/2+cs*reach;
  const points:number[]=[];
  const neck=(p:typeof a, dx:number, dz:number, side:number)=>{
    const u=x-side*cs*r, v=z+side*sn*r;
    const d=((u-p.x)*sn+(v-p.z)*cs)/3;
    for(let i=0;i<10;i++){
      const t=side>0?i/10:1-(i+1)/10, f=1-t;
      points.push(p.x*f*f*f+3*f*f*t*(p.x+d*dx)+3*f*t*t*(u-d*sn)+u*t*t*t,
        p.z*f*f*f+3*f*f*t*(p.z+d*dz)+3*f*t*t*(v-d*cs)+v*t*t*t,p.y);
    }
  };
  neck(a,sn,cs,1);
  for(let i=0;i<=16;i++){
    const t=Math.PI*i/16;
    points.push(x-r*Math.cos(t+h),z+r*Math.sin(t+h),a.y+(b.y-a.y)*i/16);
  }
  neck(b,-Math.sin(b.h),-Math.cos(b.h),-1);
  return new Float64Array(points);
}

export class Turnaround extends ReturnLane {
  constructor(source:Path, start:number, target:Path, readonly street:Link, readonly lane:number) {
    super(source,start,target,target.laneCenter(lane),curve(source,start,target,target.laneCenter(lane)));
  }
  width(s:number) {
    // The approach admits all lanes, narrowing as the car settles into the arc.
    if(this.street.boulevard) {
      // Both legs of these five two-way bulbs meet the same kerb.
      // Each centre is offset into its own half. Ease both edges over 40 m.
      const mouth=this.street.width-Math.abs(this.start);
      return 3.4+(mouth-3.4)*clamp(1-Math.min(s,this.len-s)/40,0,1);
    }
    const extra=this.source.edgeR+.6-3.4;
    return 3.4+Math.max(0,extra+Math.abs(this.start))*clamp(1-s/20,0,1);
  }
  // Match the drivable strip to the rendered polyline. A single projection
  // from halfway round a horseshoe can converge to the wrong leg.
  contains(x:number,z:number,pad=0) {
    if(x<this.minX-17-pad || x>this.maxX+17+pad || z<this.minZ-17-pad || z>this.maxZ+17+pad) return false;
    for(let i=1;i<this.n;i++){
      const dx=x-this.xs[i-1],dz=z-this.zs[i-1];
      const u=this.xs[i]-this.xs[i-1],v=this.zs[i]-this.zs[i-1];
      const t=clamp((dx*u+dz*v)/Math.max(.0001,u*u+v*v),0,1);
      const w=this.width((i-1+t)*STEP)+pad;
      if((dx-t*u)**2+(dz-t*v)**2<w*w) return true;
    }
    return false;
  }
}

// One road batch, including the reflective warning and painted guide lines.
// The lettering is opaque geometry, requiring no new texture or shader.
export function drawReturn(b:Batch,p:Turnaround) {
  for(let s=0;s<p.len;s+=STEP){
    const t=Math.min(s+STEP,p.len);
    const w=p.width(s), v=p.width(t);
    const a=p.at(s,-w),d=p.at(s,w),c=p.at(t,v),e=p.at(t,-v);
    b.quad(0x494c51,a.x,.004,a.z,d.x,.004,d.z,c.x,.004,c.z,e.x,.004,e.z);
    if(s>18) {
      if (p.street.boulevard) b.strip(p,s,t,v-.37,v-.23,.023,0xf0eee1,undefined,w-.37,w-.23);
      else b.strip(p,s,t,3.03,3.17,.023,0xf0eee1);
      if(t<p.len-8 && s%6===0) b.strip(p,s,t,-2.8,-2.64,.024,-0xf7bf30);
    }
  }
  const source=p.source, s=Math.max(1,source.len-13), right=source.edgeR+1.6;
  const q=source.at(s,right);
  b.box(q.x,1.45,q.z,.11,3,.12,q.h,0x888f8d);
  b.box(q.x,2.67,q.z,2.2,1.73,.12,q.h,0x262623);
  b.near(()=>{
    const panel=(l:number,r:number,y:number,h:number,c:number,z:number)=>{
      const a=source.at(s-z,right+l),d=source.at(s-z,right+r);
      b.quad(c,a.x,y,a.z,d.x,y,d.z,d.x,y+h,d.z,a.x,y+h,a.z);
    };
    roadEnds(panel);
  });
}
