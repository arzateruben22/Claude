// The off-ramp and the local streets share one view for the last stretch.
// Split the two static layers on the same vertical plane, through the exact
// change of road. Both use the same sky, lights, camera and depth buffer.
import * as THREE from 'three';
import type { TrafficCar } from '../traffic/Traffic';
import type { Network } from '../world/Network';
import { CHUNK } from '../world/Roads';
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

  // In reverse the local district already exists. Keep it alive on abort,
  // and transfer ownership to this view only once the car has crossed.
  constructor(readonly ramp:Path, readonly station:number, net:Network, readonly outbound?:District) {
    const a = this.anchor = ramp.at(station,0);
    this.city = outbound ?? new District(ramp,a,net);
    const sx=Math.sin(a.h), cz=Math.cos(a.h);
    this.toward.normal.set(sx,0,cz);
    if (outbound) this.toward.normal.negate();
    else this.city.graph.plantingEdge = (x,z)=>(x-a.x)*sx+(z-a.z)*cz;
  }
  get joined() { return this.highway !== null; }
  get visible() { return this.enabled; }

  private distance(x:number,z:number) {
    const n = this.toward.normal;
    return (x-this.anchor.x)*n.x + (z-this.anchor.z)*n.z;
  }

  private readonly sight=new THREE.Vector3();
  // The car's centre crosses first. Don't retire the other shore while it
  // can still be seen in the chase camera or during a look back. Allow a
  // tile of road in the destination direction for the initial reveal.
  inView(x:number,z:number,camera:THREE.PerspectiveCamera) {
    const travel=Math.hypot(x-this.anchor.x,z-this.anchor.z);
    if (travel<14) return true;
    if (travel>150) return false;
    const cx=camera.position.x+ORIGIN.x, cz=camera.position.z+ORIGIN.z;
    // A teleport may place the car outside the last frame's camera.
    if (Math.hypot(cx-x,cz-z)>30) return false;
    const sign=this.outbound ? -1 : 1;
    const ahead=sign*this.distance(cx,cz);
    if(ahead<1) return true;
    const m=camera.projectionMatrix.elements;
    for(let i=-1;i<=1;i+=2) for(let j=-1;j<=1;j+=2) {
      const ray=this.sight.set((i+m[8])/m[0],(j+m[9])/m[5],-1).applyQuaternion(camera.quaternion);
      if(ahead+320*sign*ray.dot(this.toward.normal)<0) return true;
    }
    return false;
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
    // Game advances the incoming set after the swap. Keep retiring local
    // drivers on their planned turns and signals, without seeding new cars.
    const coast = this.outbound ? this.cars : this.highway;
    if (!coast || this.local) {
      this.city.time += dt;
      this.city.traffic.step(dt,this.city.time,this.local ?? this.cars,this.anchor.x,this.anchor.z,density,!this.joined);
      return;
    }
    // The inactive freeway set coasts in its existing lanes, both on the
    // preview of an entrance and in the view back from a street.
    for (const c of coast) {
      c.ps = c.s; c.pd = c.d;
      const travel = Math.min(c.v*dt,Math.max(0,c.path.len-c.s));
      c.s += travel;
      c.spin += travel/0.34;
      c.path.at(c.s,c.d,c);
    }
  }
  // Keep the exact same clipped scene across the simulation transfer. In
  // particular neither the sea plane nor the instanced skyline gets hidden
  // when control passes to the local graph. No geometry copies or targets.
  handoff(highway:TrafficCar[]) {
    this.highway = highway.filter(c=>this.driverVisible(c,true));
    return this.cars;
  }
  depart(local:TrafficCar[]) {
    this.highway=this.cars;
    this.local=local.filter(c=>this.driverVisible(c,false));
    return this.cars;
  }
  private local?:TrafficCar[];
  roadLift = 0;
  heightOffset(c:TrafficCar) {
    return c.path.id<0 ? this.city.lift : this.roadLift;
  }
  // Use the same footprint to retain drivers at the swap and to render
  // on either side. The 320 m fog needs room for the approach and camera.
  private driverVisible(c:TrafficCar,freeway:boolean) {
    const dx=c.x-this.anchor.x, dz=c.z-this.anchor.z;
    return dx*dx+dz*dz<560*560 && (this.distance(c.x,c.z)<0)===freeway;
  }
  forRender(active:TrafficCar[]) {
    const list=this.visibleCars;
    list.length=0;
    const freeway = this.outbound ? (this.joined ? active : this.cars) : this.highway ?? active;
    const streets = this.outbound ? this.local ?? active : (this.joined ? active : this.cars);
    // Stable freeway-first instance order, even when control changes sides.
    for (const c of freeway) if (this.driverVisible(c,true)) list.push(c);
    for (const c of streets) if (this.driverVisible(c,false)) list.push(c);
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
    if (this.outbound ? this.joined : !this.joined) this.city.dispose();
  }
}
