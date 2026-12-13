import * as THREE from 'three';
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
  update(corners:Map<number,Approach[]>,time:number,x:number,z:number) {
    this.mesh.count = 0;
    for (const apps of corners.values()) for (const {path:p,phaseHeading} of apps) {
      if (this.mesh.count >= 20*8) break;
      const pt = p.sample(p.len-14.5);
      if (Math.abs(pt.x-x)>130 || Math.abs(pt.z-z)>130) continue;
      const dir = p.id%2 === 0 ? -1 : 1, pace = 1.8;
      const span = p.edgeR + 1.35, seconds = signalPhase(phaseHeading,time) - 18;
      const offset = dir * (Math.min(2*span,Math.max(0,seconds*pace))-span);
      const h = pt.h - dir*Math.PI/2, sn = Math.sin(h), cs = Math.cos(h);
      const px = pt.x - Math.cos(pt.h)*offset, pz = pt.z + Math.sin(pt.h)*offset;
      const walking = Math.abs(offset)<span, theta = walking ? Math.sin(seconds*7.5) : 0;
      const y = 0.02*Math.abs(theta);
      const skin = p.id%3 === 0 ? 0x975f43 : 0xc68b66, shirt = dir < 0 ? 0x3c7b93 : 0xb96247;
      this.part(px,1.16+y,pz,0.4,0.63,0.24,h,0,shirt);
      this.part(px,1.61+y,pz,0.22,0.27,0.22,h,0,skin);
      for (const leg of [-1,1]) {
        const step = leg * theta * 0.42;
        this.part(px+cs*0.11*leg+sn*step*0.42,0.5+y,pz-sn*0.11*leg+cs*step*0.42,0.14,0.8,0.16,h,-step,0x2c3845);
        this.part(px+cs*0.11*leg+sn*step*0.8,0.07+y,pz-sn*0.11*leg+cs*step*0.8,0.14,0.13,0.27,h,0,0x24262b);
        this.part(px+cs*0.26*leg-sn*step*0.31,1.13+y,pz-sn*0.26*leg-cs*step*0.31,0.1,0.58,0.12,h,step,shirt);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  dispose() { this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
