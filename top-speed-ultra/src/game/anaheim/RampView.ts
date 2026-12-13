// The off-ramp and the local streets share one view for the last stretch.
// Split the two static layers on the same vertical plane, through the exact
// change of road. Both use the same sky, lights, camera and depth buffer.
import * as THREE from 'three';
import type { TrafficCar } from '../traffic/Traffic';
import { CHUNK, type Roads } from '../world/Roads';
import { TILE } from '../world/Terrain';
import { ORIGIN, type Path } from '../world/Path';
import { District } from './District';

export class RampView {
  readonly city: District;
  readonly cars: TrafficCar[] = [];
  readonly anchor;
  private readonly toward = new THREE.Plane();
  private readonly back = new THREE.Plane();
  private readonly materials = new Set<THREE.Material>();
  private readonly casters: THREE.Object3D[] = [];
  private readonly hidden: THREE.Object3D[] = [];
  private readonly visibleCars: TrafficCar[] = [];
  private highway: TrafficCar[] | null = null;
  private enabled = false;
  private wasClipping = false;

  constructor(readonly ramp:Path, readonly station:number) {
    const a = this.anchor = ramp.at(station,0);
    this.city = new District(ramp,a);
    const sx=Math.sin(a.h), cz=Math.cos(a.h);
    this.toward.normal.set(sx,0,cz);
    this.city.graph.plantingEdge = (x,z)=>(x-a.x)*sx+(z-a.z)*cz;
  }
  get joined() { return this.highway !== null; }
  get visible() { return this.enabled; }

  private distance(x:number,z:number) {
    const n = this.toward.normal;
    return (x-this.anchor.x)*n.x + (z-this.anchor.z)*n.z;
  }

  private cut(root:THREE.Object3D,plane:THREE.Plane) {
    const mask = [plane];
    root.traverseVisible(node => {
      // Three's shadow pass otherwise sees whole buildings and bridges
      // across the cut, leaving shadows with no visible caster on the street.
      if (plane === this.back && node.castShadow) {
        this.casters.push(node); node.castShadow = false;
      }
      const mat = (node as THREE.Mesh).material;
      if (!mat) return;
      for (const m of Array.isArray(mat) ? mat : [mat]) {
        if (m.clippingPlanes?.length) continue;
        m.clippingPlanes = mask;
        this.materials.add(m);
      }
    });
  }

  // The outgoing world is frozen while the car is on this approach. Don't
  // submit whole chunks beyond the junction or behind the district fog.
  private trim(root:THREE.Group, extent:number, offset=0) {
    for (const o of root.children) {
      if (!(o as THREE.Group).isGroup || !o.visible) continue;
      const x = o.position.x+ORIGIN.x+offset, z = o.position.z+ORIGIN.z+offset;
      if (this.distance(x,z)>extent || Math.hypot(x-this.anchor.x,z-this.anchor.z)>extent+465) {
        o.visible = false; this.hidden.push(o);
      }
    }
  }

  show(scene:THREE.Scene, renderer:THREE.WebGLRenderer, roads:THREE.Group, terrain:THREE.Group) {
    this.enabled = true;
    this.wasClipping = renderer.localClippingEnabled;
    this.trim(roads,CHUNK+45);
    this.trim(terrain,TILE*Math.SQRT1_2+10,TILE/2);
    this.cut(roads,this.back);
    this.cut(terrain,this.back);
    this.cut(this.city.group,this.toward);
    scene.add(this.city.group);
    renderer.localClippingEnabled = true;
    this.rebase();
  }
  rebase() {
    this.toward.constant = this.distance(ORIGIN.x,ORIGIN.z);
    this.back.copy(this.toward).negate();
  }

  // The preview has its own drivers. The freeway simulation must never
  // advance them, grant passes on them, or steer them via freeway junctions.
  step(dt:number,density:number) {
    if (!this.highway) {
      this.city.time += dt;
      this.city.traffic.step(dt,this.city.time,this.cars,this.anchor.x,this.anchor.z,density);
    } else {
      // Outgoing vehicles only remain in the rear view for a few metres.
      for (const c of this.highway) {
        c.ps = c.s; c.pd = c.d;
        c.s = Math.min(c.path.len,c.s+c.v*dt);
        c.spin += c.v*dt/0.34;
        c.path.at(c.s,c.d,c);
      }
    }
  }
  handoff(highway:TrafficCar[], tail:boolean, roads:Roads, terrain:THREE.Group) {
    if (!tail) { this.highway = []; return this.cars; }
    // After the wheels cross, only the last piece of ramp and the ground
    // under the chase camera can still appear in the forward view. These
    // groups are cleared when the camera has travelled past the cut.
    roads.keepRampTail(this.ramp,this.station);
    terrain.traverseVisible(node=>{
      if ((node as THREE.InstancedMesh).isInstancedMesh) node.visible=false;
    });
    this.highway = highway.filter(c=>this.distance(c.x,c.z)<0 && Math.hypot(c.x-this.anchor.x,c.z-this.anchor.z)<55);
    return this.cars;
  }
  forRender(active:TrafficCar[]) {
    const list=this.visibleCars;
    list.length=0;
    for(const c of this.highway ?? active) if (this.distance(c.x,c.z)<0) list.push(c);
    for(const c of this.highway ? active : this.cars) if (this.distance(c.x,c.z)>=0) list.push(c);
    return list;
  }
  release(renderer:THREE.WebGLRenderer) {
    if (this.enabled) {
      // A Retro material created during the overlap inherits the plane
      // array. Empty the array too so a later ramp never uses the old cut.
      for (const m of this.materials) {
        if (m.clippingPlanes) m.clippingPlanes.length = 0;
        m.clippingPlanes = null;
      }
      for (const o of this.casters) o.castShadow=true;
      for (const o of this.hidden) o.visible=true;
      renderer.localClippingEnabled = this.wasClipping;
    }
    if (!this.joined) this.city.dispose();
  }
}
