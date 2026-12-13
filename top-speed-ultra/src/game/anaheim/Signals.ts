import * as THREE from 'three';
import { Path } from '../world/Path';
import { key, Link, StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';

export const STOP = 18;
export const signalPhase = (h:number, time:number) => (time + (Math.abs(Math.sin(h)) > 0.71 ? 18 : 0)) % 36;
export const canDrive = (h:number, time:number) => signalPhase(h,time) < 14;
export interface Approach { path:Path; cross:string; phaseHeading:number; stopLeft:number; }
export function approaches(graph:StreetGraph, road:Link) {
  const approaches:Approach[] = [];
  if (road.path().len < STOP + 7 || road.label === 'Lot 57') return approaches;
  for (const back of road.twoWay ? [false,true] : [false]) {
    const node = back ? road.from : road.to;
    const joins = graph.nodes.get(node)!;
    if (joins.length < 3) continue;
    const p = road.path(back), h = p.heading(p.len);
    // Collinear splits and lane transitions aren't crossings. A pair of divided roads
    // can share four connectors. Only long approaches get a light, never the short links inside.
    const cross = joins.find(other => other !== road && other.label !== 'Lot 57' &&
      Math.abs(Math.sin(other.path().heading(other.from === node ? 0 : other.path().len) - h)) > 0.57);
    if (!cross) continue;
    // Opposing approaches on the same through road share the same phase
    // even when a bend straddles the diagonal (Manchester Avenue).
    let phaseHeading = p.heading(p.len-11);
    if (road.label) for (const other of joins) {
      if (other === road) break;
      if (other.label !== road.label || (!other.twoWay && other.from === node) || other.path().len < STOP+7) continue;
      const axis = other.path(other.from === node);
      const angle = axis.heading(axis.len-11);
      if (Math.abs(Math.cos(angle-phaseHeading))>0.9) { phaseHeading = angle; break; }
    }
    approaches.push({path:p,cross:cross.label,phaseHeading,stopLeft:road.twoWay ? 0 : p.edgeL});
  }
  return approaches;
}

export function junctionMesh(b:Batch,a:Approach) {
  const p = a.path, h = p.heading(p.len-11);
  b.strip(p,p.len-STOP+0.35,p.len-STOP+0.72,a.stopLeft,p.edgeR,0.021,0xf4f1e6);
  for (let d=p.edgeL; d<p.edgeR-0.15; d+=0.96) {
    b.strip(p,p.len-16,p.len-13,d,Math.min(d+0.52,p.edgeR),0.022,0xf0efe7);
  }
  const pole = p.at(p.len-11,p.edgeR+1.25), lens = p.at(p.len-11,p.edgeR-2.4);
  b.box(pole.x,2.9,pole.z,0.19,6,0.19,h,0x616269);
  const arm = p.at(p.len-11,p.edgeR-1);
  b.box(arm.x,5.8,arm.z,4.65,0.13,0.13,h,0x696d70);
  b.box(lens.x,5.1,lens.z,0.6,1.4,0.4,h,0x252c2f);
}

// All names share one canvas texture. Only the active street lamps and boards survive
// a tile boundary. No textures are created in the streaming loop.
export class StreetLights {
  readonly group = new THREE.Group();
  private readonly plates: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18,8,6), new THREE.MeshBasicMaterial({toneMapped:false}),128);
  private readonly signs = new Map<string,number>();
  private readonly atlas: THREE.CanvasTexture;
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly active: {x:number;z:number;h:number}[] = [];

  constructor(names:string[], private ramps:Link[] = []) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#095d4a'; c.fillRect(0,0,1024,1024);
    c.font = 'bold 27px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fafdf9'; c.strokeStyle = '#fafdf9'; c.lineWidth = 2;
    for (const name of new Set([...names,...ramps.map(r=>r.label+'  ↑')])) if (name && this.signs.size < 100) {
      const i = this.signs.size, x = (i%4)*256, y = Math.floor(i/4)*40;
      this.signs.set(name,i);
      c.strokeRect(x+3,y+3,250,34);
      c.fillText(name.replace(/^(North|South|East|West) /,'').replace('Boulevard','Blvd').replace('Avenue','Ave').replace('Street','St'),x+128,y+21,236);
    }
    this.atlas = new THREE.CanvasTexture(canvas); this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.plates = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({map:this.atlas,side:THREE.DoubleSide}));
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs,this.plates);
  }

  update(apps:Map<number,Approach[]>) {
    this.active.length = 0;
    const pos:number[] = [], uv:number[] = [];
    for (const [id,group] of apps) for (const a of group) {
      const p = a.path, s = p.len-11;
      const lens = p.at(s-0.24,p.edgeR-2.4);
      if (key(lens.x,lens.z) !== id || this.active.length >= 128) continue;
      this.active.push({x:lens.x,z:lens.z,h:a.phaseHeading});
      const slot = this.signs.get(a.cross);
      if (slot === undefined) continue;
      const u = (slot%4)/4, v = 1-Math.floor(slot/4)*40/1024;
      for (const i of [0,1,2,0,2,3]) {
        const right = i === 1 || i === 2, bottom = i > 1;
        const pt = p.at(s-0.18,p.edgeR+(right ? 1.16 : -1.84));
        pos.push(pt.x, bottom ? 3.75 : 4.24, pt.z);
        uv.push(u + (right ? 0.249 : 0.001),v - (bottom ? 39 : 1)/1024);
      }
    }
    // Freeway destinations occupy spare slots on the street-name texture.
    for (const ramp of this.ramps) {
      if (!ramp.sign) continue;
      const p=ramp.path(), centre=p.sample(ramp.sign.s);
      const slot=this.signs.get(ramp.label+'  ↑');
      if (slot===undefined || !apps.has(key(centre.x,centre.z))) continue;
      const u=(slot%4)/4, v=1-Math.floor(slot/4)*40/1024;
      for (const i of [0,1,2,0,2,3]) {
        const right=i===1 || i===2, bottom=i>1;
        const pt=p.at(ramp.sign.s,(right ? 1 : -1)*(Math.abs(ramp.sign.offset)-0.05));
        pos.push(pt.x-0.14*Math.sin(centre.h),bottom ? 5.07 : 6.53,pt.z-0.14*Math.cos(centre.h));
        uv.push(u+(right ? 0.249 : 0.001),v-(bottom ? 39 : 1)/1024);
      }
    }
    // The privately designed Lot 57 marquee faces the aisle, sharing the same atlas.
    const slot = this.signs.get('Lot 57');
    if (slot !== undefined && apps.has(key(-5141,-8388))) {
      const u = (slot%4)/4, v = 1-Math.floor(slot/4)*40/1024;
      for (const i of [0,1,2,0,2,3]) {
        const right = i === 1 || i === 2, bottom = i>1;
        pos.push(right ? -5136 : -5146,bottom ? 3.3 : 4.9,-8393.7);
        uv.push(u+(right ? 0.249 : 0.001),v-(bottom ? 39 : 1)/1024);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    this.plates.geometry.dispose(); this.plates.geometry = geo;
    this.plates.visible = pos.length > 0;
    this.bulbs.count = this.active.length;
  }
  animate(time:number) {
    for (let i=0;i<this.active.length;i++) {
      const pt = this.active[i], t = signalPhase(pt.h,time);
      this.bulbs.setMatrixAt(i,this.matrix.makeTranslation(pt.x,t < 14 ? 4.68 : t < 17 ? 5.1 : 5.52,pt.z));
      this.bulbs.setColorAt(i,this.color.setHex(t < 14 ? 0x13ff81 : t < 17 ? 0xffbb00 : 0xff2118));
    }
    this.bulbs.instanceMatrix.needsUpdate = true;
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.bulbs.geometry.dispose(); this.bulbs.dispose();
    (this.bulbs.material as THREE.Material).dispose();
    this.plates.geometry.dispose(); this.plates.material.dispose(); this.atlas.dispose();
  }
}
