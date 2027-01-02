import {clamp,smooth} from '../people/math';

type Ground=(x:number,z:number)=>number;
type Shoe={x:number; z:number; yaw:number; h:number; down:boolean; s:number};
const RISER=.09;

// The Oxford is 288 mm long. Its ankle is just 81 mm ahead of the
// back edge. Add 20 mm for heel roll. The four contact points keep
// both sides of each shoe clear of edges crossed at an angle.
class Contact {
  private from=0;
  private to=0;
  private direction=0;
  private oldX=0;
  private oldZ=0;
  private oldYaw=0;
  split=false;
  private surface=NaN;
  private height=NaN;
  private read!:Ground;

  reset(){
    this.surface=this.height=NaN;this.direction=0;this.split=false;
  }
  private sample(x:number,z:number,yaw:number,remember=false){
    const sx=Math.sin(yaw),cz=Math.cos(yaw);
    const dx=cz*.063,dz=-sx*.063;
    const hx=x-.101*sx,hz=z-.101*cz,tx=x+.207*sx,tz=z+.207*cz;
    const a=this.read(hx+dx,hz+dz),b=this.read(hx-dx,hz-dz);
    const c=this.read(tx+dx,tz+dz),d=this.read(tx-dx,tz-dz);
    const high=Math.max(a,b,c,d);
    if(remember)this.split=high-Math.min(a,b,c,d)>RISER;
    return high;
  }
  begin(read:Ground,f:Shoe){
    this.read=read;
    this.oldX=f.x;this.oldZ=f.z;this.oldYaw=f.yaw;
    if(!Number.isFinite(this.surface)){
      this.height=this.from=this.to=this.surface=this.sample(f.x,f.z,f.yaw,true);
    }
    return this;
  }
  leave(){
    this.direction=0;
    this.from=this.to=this.surface;
  }
  progress(x:number,z:number,yaw:number,s:number,e:number,run:number){
    this.to=this.sample(x,z,yaw);
    if(s<.13&&Math.abs(this.to-this.from)>RISER)this.direction=Math.sign(this.to-this.from);
    if(this.direction>0){
      // Delay the toe until it clears a raised edge, then ease through
      // the full remaining walk arc. A run needs faster early recovery.
      const walk=smooth(.22,1,s);
      const fast=e*(.68+.32*smooth(.10,.52,s));
      return walk+(fast-walk)*run;
    }
    if(this.direction<0)return e+.03*(1-e)*smooth(0,.55,s);
    return e;
  }
  place(f:Shoe){
    const level=this.sample(f.x,f.z,f.yaw,true);
    const blocked=level>this.height+.035&&level>this.from+RISER;
    if(blocked&&!f.down){
      f.x=this.oldX;f.z=this.oldZ;f.yaw=this.oldYaw;
      this.surface=this.sample(f.x,f.z,f.yaw,true);
    }else this.surface=level;
  }
  elevation(f:Shoe,dt:number){
    let level=this.surface+f.h;
    if(!f.down&&Math.abs(this.to-this.from)>RISER){
      const up=this.to>this.from;
      const blend=up?smooth(0,.335,f.s):smooth(.49,1,f.s);
      level=Math.max(this.surface,this.from+(this.to-this.from)*blend+f.h*.31);
      const limit=dt*(up?1.85:1.65);
      level=Math.max(this.surface,clamp(level,this.height-limit,this.height+limit));
    }
    // Roll off the top only once the heel clears it. Finish lowering
    // the shoe smoothly even if the gait clock enters its stance.
    if (this.from-this.to>RISER) level=Math.max(level,this.height-1.46*dt);
    this.height=level;
    return level;
  }
}
export class OxfordGround {
  readonly feet=[new Contact(),new Contact()];
  private previous=NaN;
  sample?:Ground;
  reset(){
    this.previous=NaN;
    this.feet[0].reset();this.feet[1].reset();
  }
  get floor(){return this.sample?this.feet:undefined}
  begin(i:number,foot:Shoe){return this.sample?this.feet[i].begin(this.sample,foot):undefined}
  rise(y:number){
    const delta=y-this.previous;
    this.previous=y;
    return Math.abs(delta)<.05 ? .65*delta : 0;
  }
}
