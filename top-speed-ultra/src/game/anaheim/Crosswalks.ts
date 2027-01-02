import * as THREE from 'three';
import { visitor, COURT_CARS, type Court, type LotArrival } from './VenueLots';
import { signalPhase, walkBack, type Approach } from './Signals';
import { crowdBits, dressCode, nearestIn, PALETTE, shoesFor, wardrobe } from './Crowd';
import type { Kit } from './Kit';

// Pedestrians are animated scenery only. They enter during the cross-street green,
// have no collision body and never participate in vehicle damage or scoring.
export class Crosswalks {
  private readonly material = new THREE.MeshLambertMaterial();
  // (what is drawn: the crowd's figures once `dress` has run, else eight boxes a person)
  mesh:THREE.InstancedMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),this.material,20*8);
  private readonly bone = new THREE.Object3D();
  private readonly color = new THREE.Color();
  constructor() { this.mesh.count = 0; this.mesh.frustumCulled = false; }
  private part(x:number,y:number,z:number,w:number,h:number,d:number,heading:number,swing:number,rgb:number) {
    const b = this.bone;
    b.position.set(x,y,z); b.scale.set(w,h,d); b.rotation.set(swing,heading,0,'YXZ'); b.updateMatrix();
    const i = this.mesh.count++;
    this.mesh.setMatrixAt(i,b.matrix); this.mesh.setColorAt(i,this.color.setHex(rgb));
  }
  // Neon pass 4, step 1: the same people as on the sidewalks (Crowd.ts): the cast's figure in clothes of their own, by who
  // they are, one draw as before. Without a page to draw on (the tests) the boxes stay.
  private figures=false;
  dress(kit:Kit) {
    const boxes=this.mesh;
    this.mesh=kit.figures(20); this.figures=true;
    boxes.parent?.add(this.mesh);
    boxes.removeFromParent(); boxes.geometry.dispose(); boxes.dispose();
  }
  private get full() { return this.mesh.count >= (this.figures ? 20 : 20*8); }
  private readonly clothes=new Map<number,[number,number]>();
  private wear(who:number,skin:number,shirt:number) {
    let c=this.clothes.get(who);
    if (!c) {
      const h=(salt:number)=>{ const v=Math.sin(who%4099*12.9898+salt*78.233)*43758.5453; return v-Math.floor(v); };
      const d=wardrobe(h,Math.floor(h(3)*8)%8,h(5)<0.25 ? 3 : 0);
      // (the lots' visitors walk on in the on-foot scene: they keep the skin and the shirt they have there)
      if (who<0) { d.skin=nearestIn(PALETTE.skin,skin); d.top=nearestIn(PALETTE.top,shirt); d.shoe=shoesFor(d.shoe,d.top); }
      this.clothes.set(who,c=[dressCode(d),crowdBits(5,h(7)<0.5,true,true,d)]);
    }
    return c;
  }
  private figure(px:number,pz:number,h:number,theta:number,ground:number,who:number,skin:number,shirt:number) {
    const f=this.mesh, i=f.count;
    const m=f.instanceMatrix.array, c=f.instanceColor!.array, k=(f.geometry.getAttribute('kitInfo') as THREE.InstancedBufferAttribute).array;
    const [code,bits]=this.wear(who,skin,shirt), s=0.94+0.12*(Math.abs(who)*0.61803%1), sn=Math.sin(h)*s, cs=Math.cos(h)*s, o=16*i;
    m[o]=cs;m[o+1]=0;m[o+2]=-sn;m[o+3]=0; m[o+4]=0;m[o+5]=s;m[o+6]=0;m[o+7]=0; m[o+8]=sn;m[o+9]=0;m[o+10]=cs;m[o+11]=0;
    m[o+12]=px;m[o+13]=ground+0.004;m[o+14]=pz;m[o+15]=1;
    c[3*i]=code;c[3*i+1]=0;c[3*i+2]=0;
    k[4*i]=bits;k[4*i+1]=theta;k[4*i+2]=Math.abs(who)*389%4096;k[4*i+3]=0;
    f.count++;
  }
  private person(px:number,pz:number,h:number,theta:number,ground:number,skin:number,shirt:number,who:number) {
    if (this.figures) { this.figure(px,pz,h,theta,ground,who,skin,shirt); return; }
    const sn=Math.sin(h), cs=Math.cos(h), y=ground+0.02*Math.abs(theta);
    this.part(px,1.16+y,pz,0.4,0.63,0.24,h,0,shirt);
    this.part(px,1.61+y,pz,0.22,0.27,0.22,h,0,skin);
    for (const leg of [-1,1]) {
      const step = leg * theta * 0.42;
      this.part(px+cs*0.11*leg+sn*step*0.42,0.5+y,pz-sn*0.11*leg+cs*step*0.42,0.14,0.8,0.16,h,-step,0x2c3845);
      this.part(px+cs*0.11*leg+sn*step*0.8,0.07+y,pz-sn*0.11*leg+cs*step*0.8,0.14,0.13,0.27,h,0,0x24262b);
      this.part(px+cs*0.26*leg-sn*step*0.31,1.13+y,pz-sn*0.26*leg-cs*step*0.31,0.1,0.58,0.12,h,step,shirt);
    }
  }
  // The district stops ticking while on foot. The walking loop advances the
  // same clock only for the lot we left, including successive visits.
  private lastTime=0;
  private readonly counts={lot57:0,stoppage:0};
  private readonly visits:Partial<Record<Court,LotArrival>>={};
  takeArrival(site:Court,p:{x:number;z:number;psi:number}):LotArrival {
    return this.visits[site]={site,x:p.x,z:p.z,face:p.psi+Math.PI,
      time:this.lastTime,count:this.counts[site],elapsed:this.visits[site]?.elapsed??0};
  }
  handoff(site:Court) {
    const time=this.lastTime+(this.visits[site]?.elapsed??0);
    return {cars:COURT_CARS[site],time,people:Array.from({length:this.counts[site]},(_,i)=>visitor(site,i,time))};
  }
  private arrivals(time:number,density:number,lot:boolean) {
    const site=lot ? 'lot57' : 'stoppage', n=density<4 ? 2 : density<8 ? 4 : 6;
    for (let i=0;i<n && !this.full;i++) {
      const p=visitor(site,i,time+(this.visits[site]?.elapsed??0));
      this.person(p.x,p.z,p.h,p.swing,p.ground,p.skin,p.shirt,-1-i-(lot ? 0 : 50));
      this.counts[site]++;
    }
  }
  update(corners:Map<number,Approach[]>,time:number,x:number,z:number,night=0,density=0,ultra=false) {
    this.lastTime=time;
    this.counts.lot57=this.counts.stoppage=0;
    this.mesh.count = 0;
    for (const apps of corners.values()) for (const {path:p,phaseHeading,walk} of apps) {
      if (this.full) break;
      const pt = p.sample(p.len-walkBack(p));
      if (Math.abs(pt.x-x)>130 || Math.abs(pt.z-z)>130) continue;
      const skin = p.id%3 === 0 ? 0x975f43 : 0xc68b66, shirt = p.id%2===0 ? 0x3c7b93 : 0xb96247;
      const dir = p.id%2 === 0 ? -1 : 1, pace = 1.8;
      const seconds = signalPhase(phaseHeading,time) - 18;
      if (walk) {
        // Cross back on the next green instead of jumping to the far curb.
        const cycle=Math.round((time+signalPhase(phaseHeading,0)-seconds-18)/36);
        const sign=(cycle&1) ? -dir : dir;
        const distance=Math.max(0,Math.min(walk.length,seconds*Math.max(pace,walk.length/17)));
        let remaining=sign>0 ? distance : walk.length-distance;
        for (const leg of walk.legs) {
          if(remaining>leg.length+1e-6) { remaining-=leg.length; continue; }
          const t=remaining/leg.length;
          // Face back across the road over the first second of the wait.
          const heading=leg.heading+(sign<0 ? Math.PI : 0)+Math.PI*Math.max(0,-17-seconds);
          const step=distance>0 && distance<walk.length ? Math.sin(seconds*7.5) : 0;
          this.person(leg.x+t*leg.dx,leg.z+t*leg.dz,heading,step,0,skin,shirt,Math.abs(p.id));
          break;
        }
        continue;
      }
      const span = p.edgeR + 1.35;
      const offset = dir * (Math.min(2*span,Math.max(0,seconds*pace))-span);
      const h = pt.h - dir*Math.PI/2;
      const px = pt.x - Math.cos(pt.h)*offset, pz = pt.z + Math.sin(pt.h)*offset;
      const walking = Math.abs(offset)<span, theta = walking ? Math.sin(seconds*7.5) : 0;
      this.person(px,pz,h,theta,0,skin,shirt,Math.abs(p.id));
    }
    // Never activate an empty draw on High. Give crossings first claim
    // on all twenty slots, even when the district is busy at closing time.
    if (density>0 && (ultra || this.mesh.count)) {
      // A pair at the lots during the day. Busy evenings also fill the patio.
      const arrivals=night>0.55 ? density : Math.min(3,density);
      if (Math.abs(x+6614)<98 && Math.abs(z+9355)<98) this.arrivals(time,arrivals,false);
      if (Math.abs(x+5120)<98 && Math.abs(z+8397)<98) this.arrivals(time,arrivals,true);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.figures) (this.mesh.geometry.getAttribute('kitInfo') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }
  dispose() { this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
