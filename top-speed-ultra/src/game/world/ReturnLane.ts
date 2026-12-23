// A tangent-matched lane for temporary road-end turns. Its station is
// independent of the mapped road, whose navigation and saved IDs are retained.
import type { CarPhysics } from '../vehicle/Physics';
import { Path, STEP, type RoadPoint } from './Path';
import { clamp } from '../util';

export class ReturnLane extends Path {
  constructor(readonly source:Path, readonly start:number, readonly target:Path, readonly finish:number,
              points:Float64Array, readonly fromS=source.len, readonly toS=0) {
    super(source.id,source.kind,1,points,null,null,null,false,source.laneWidth);
    this.label=source.label;
    // Preserve the exact tangents at both joins, including the angle wrap.
    const initial=(fromS===source.len?source.hs[source.n-1]:source.heading(fromS))-this.hs[0];
    this.hs[0]+=Math.atan2(Math.sin(initial),Math.cos(initial));
    const delta=target.heading(toS)-this.hs[this.n-1];
    this.hs[this.n-1]+=Math.atan2(Math.sin(delta),Math.cos(delta));
  }
  override sample(s:number,out?:RoadPoint) {
    // Path stores the last sample at the physical endpoint even when the
    // distance from the previous sample was less than a full STEP.
    const a=(this.n-2)*STEP;
    if(s>a && this.len>a) s=a+STEP*(s-a)/(this.len-a);
    return super.sample(s,out);
  }
  private readonly point={x:0,z:0,y:0,h:0,slope:0,k:0};
  override project(x:number,z:number,guess:number,out={s:0,d:0}) {
    // Close to the join, use the closest short segment. A projection on
    // the last sample's tangent alone would introduce a lateral jump.
    if(guess<this.len-4) return super.project(x,z,guess,out);
    let best=Infinity;
    for (let i=this.n-4;i<this.n;i++) {
      const dx=x-this.xs[i-1],dz=z-this.zs[i-1];
      const u=this.xs[i]-this.xs[i-1],v=this.zs[i]-this.zs[i-1];
      const t=clamp((dx*u+dz*v)/Math.max(.0001,u*u+v*v),0,i===this.n-1?20:1);
      const dist=(dx-t*u)**2+(dz-t*v)**2;
      if(dist>=best) continue;
      best=dist;
      const start=(i-1)*STEP;
      out.s=start+Math.min(STEP,this.len-start)*t;
    }
    const a=this.sample(Math.min(out.s,this.len),this.point);
    out.d=(z-a.z)*Math.sin(a.h)-(x-a.x)*Math.cos(a.h);
    return out;
  }
  // Keep all propulsion, braking, wheel and collision integration in Physics.
  // Assist only the turn itself. Steer toward the lane centre by distance,
  // with a bounded correction from any entry lane and no placeAt/reset.
  follow(car:CarPhysics,road:Path,dt:number) {
    if(road!==this) {
      if (car.vx<=0 || car.s<this.fromS-1 || Math.cos(car.psi-this.hs[0])<.5) return;
      const dx=car.x-this.xs[0],dz=car.z-this.zs[0];
      const along=dx*Math.sin(this.hs[0])+dz*Math.cos(this.hs[0]);
      if (along<0) return;
      car.s=along;
      car.d=dz*Math.sin(this.hs[0])-dx*Math.cos(this.hs[0]);
    }
    const s=car.s;
    if(s<0) return {path:this.source,s:this.fromS+s,d:car.d+this.start};
    if(s>=this.len) return {path:this.target,s:this.toS+s-this.len,d:car.d+this.finish};
    const ds=dt*Math.abs(car.vx);
    const d=car.d*clamp(1-ds/Math.max(2,18-s),0,1);
    const p=this.at(s,d);
    const angle=p.h-car.psi;
    const adjust=Math.atan2(Math.sin(angle),Math.cos(angle));
    car.psi+=clamp(adjust,-ds*.19,ds*.19);
    car.x=p.x; car.y=p.y; car.z=p.z; car.roadH=p.h;
    car.vy*=Math.exp(-dt*12); car.r*=Math.exp(-dt*12);
    return {path:this,s,d};
  }
}


const glyphs:Record<string,number[]> = {
  R:[6,5,6,5,5], O:[7,5,5,5,7], A:[2,5,7,5,5], D:[6,5,5,5,6],
  E:[7,4,6,4,7], N:[5,7,7,7,5], S:[7,4,7,1,7],
};

// Reflective geometry, shared by both kinds of approaches.
export function roadEnds(panel:(l:number,r:number,y:number,h:number,c:number,z:number)=>void){
    panel(-1.04,1.04,1.865,1.61,-0xf5b92c,.07);
    for(const [index,word] of ['ROAD','ENDS'].entries()){
      for(let i=0;i<4;i++){
        const x=-.9+i*.48;
        glyphs[word[i]].forEach((bits,j)=>{
          for(let k=0;k<3;k++) if(bits & (4>>k)){
            const left=x+k*.12;
            panel(left,left+.122,3.25-j*.12-index*.74,.122,0x211f18,.082);
          }
        });
      }
    }
}
