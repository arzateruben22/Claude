import * as THREE from 'three';
import { ORIGIN, PARKING } from '../../onfoot/lot57/coords';
import { signalPhase, type Approach } from './Signals';

const COATS=[0xf1bd62,0x5c97ac,0xd56651,0xd8cec3,0x688f83,0x9577ae];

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
  // Stay on the raised footways. Two arrivals walk separate paths, turning
  // around at the ends. Pauses are part of the clock, independent of fps.
  private arrivals(time:number,density:number,lot:boolean) {
    const n=density<4 ? 2 : density<8 ? 4 : 6;
    for (let i=0;i<n && this.mesh.count<20*8;i++) {
      const lane=i%2;
      if (i>=2) {
        // Friends talking under the marquee or on the cantina patio.
        const pair=i<4 ? -1 : 1, side=lane ? -1 : 1;
        const x=lot ? -5135+pair*4.5+side*0.64 : -6615.01-pair*0.13+side*0.46;
        const z=lot ? -8395.8 : -9338.7+pair*2.38;
        this.person(x,z,-side*Math.PI/2+0.1*Math.sin(time+i),0,lot ? 0.105 : 0.14,
          lane ? 0x905739 : 0xd99b72,COATS[i]);
        continue;
      }
      // The narrower entrance walk is clear between the two planters.
      // Two metres of arc join the patio door to the striped walk.
      const radius=4/Math.PI, straight=PARKING.crossX+37.5-radius;
      const length=lot ? (lane ? 27 : straight+10) : lane ? 27 : 3.2;
      const duration=length/1.27, half=duration+2.5;
      const clock=(time+lane*4.7)%(2*half);
      const t=clock%half, forward=clock<half;
      const along=Math.min(1,t/duration), d=length*(forward ? along : 1-along);
      const swing=t<duration ? Math.sin(Math.round(length/1.32)*2*Math.PI*along) : 0;
      let x,z,h;
      if (lot && !lane) {
        // Under the south roll-ups, along the path beside the canopy,
        // then down the gate walk to the first parking row.
        const turn=Math.min(Math.PI/2,Math.max(0,(d-straight)*Math.PI/4));
        x=ORIGIN.x-37.5+Math.min(straight,d)+radius*Math.sin(turn);
        z=-8340.56+radius*(1-Math.cos(turn))+Math.max(0,d-straight-2);
        h=Math.PI/2-turn;
      }
      else if (lot) { x=-5145+d; z=-8397.05; h=Math.PI/2; }
      else if (lane) { x=-6633+d; z=-9384.8; h=Math.PI/2; }
      else { x=-6614.1+0.0564*d; z=-9345.35-0.9984*d; h=Math.PI-0.0565; }
      this.person(x,z,h+(forward ? 0 : Math.PI),swing,lot ? 0.105 : lane ? 0.08 : 0.095,
        i%3===0 ? 0x905739 : 0xd99b72,COATS[i]);
    }
  }
  update(corners:Map<number,Approach[]>,time:number,x:number,z:number,night=0,density=0,ultra=false) {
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
