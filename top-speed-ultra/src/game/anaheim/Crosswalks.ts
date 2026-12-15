import * as THREE from 'three';
import { visitor, COURT_CARS, type Court, type LotArrival } from './VenueLots';
import { signalPhase, type Approach } from './Signals';

// Pedestrians are animated scenery only. They enter during the cross-street green,
// have no collision body and never participate in vehicle damage or scoring.
export class Crosswalks {
  private readonly material = new THREE.MeshLambertMaterial();
  readonly mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),this.material,20*8);
  private readonly bone = new THREE.Object3D();
  private readonly color = new THREE.Color();
  constructor() { this.mesh.count = 0; this.mesh.frustumCulled = false; }
  private part(x:number,y:number,z:number,w:number,h:number,d:number,heading:number,swing:number,rgb:number) {
    const b = this.bone;
    b.position.set(x,y,z); b.scale.set(w,h,d); b.rotation.set(swing,heading,0,'YXZ'); b.updateMatrix();
    const i = this.mesh.count++;
    this.mesh.setMatrixAt(i,b.matrix); this.mesh.setColorAt(i,this.color.setHex(rgb));
  }
  private person(px:number,pz:number,h:number,theta:number,ground:number,skin:number,shirt:number) {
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
    for (let i=0;i<n && this.mesh.count<20*8;i++) {
      const p=visitor(site,i,time+(this.visits[site]?.elapsed??0));
      this.person(p.x,p.z,p.h,p.swing,p.ground,p.skin,p.shirt);
      this.counts[site]++;
    }
  }
  update(corners:Map<number,Approach[]>,time:number,x:number,z:number,night=0,density=0,ultra=false) {
    this.lastTime=time;
    this.counts.lot57=this.counts.stoppage=0;
    this.mesh.count = 0;
    for (const apps of corners.values()) for (const {path:p,phaseHeading} of apps) {
      if (this.mesh.count >= 20*8) break;
      const pt = p.sample(p.len-14.5);
      if (Math.abs(pt.x-x)>130 || Math.abs(pt.z-z)>130) continue;
      const dir = p.id%2 === 0 ? -1 : 1, pace = 1.8;
      const span = p.edgeR + 1.35, seconds = signalPhase(phaseHeading,time) - 18;
      const offset = dir * (Math.min(2*span,Math.max(0,seconds*pace))-span);
      const h = pt.h - dir*Math.PI/2;
      const px = pt.x - Math.cos(pt.h)*offset, pz = pt.z + Math.sin(pt.h)*offset;
      const walking = Math.abs(offset)<span, theta = walking ? Math.sin(seconds*7.5) : 0;
      const skin = p.id%3 === 0 ? 0x975f43 : 0xc68b66, shirt = dir < 0 ? 0x3c7b93 : 0xb96247;
      this.person(px,pz,h,theta,0,skin,shirt);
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
  }
  dispose() { this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
