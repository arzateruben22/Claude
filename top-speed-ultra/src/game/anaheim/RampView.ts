// The off-ramp and the local streets share one view for the last stretch.
// Split the two static layers on the same vertical plane, through the exact
// change of road. Both use the same sky, lights, camera and depth buffer.
import * as THREE from 'three';
import type { TrafficCar } from '../traffic/Traffic';
import type { Network } from '../world/Network';
import { CHUNK, type Roads } from '../world/Roads';
import { TILE } from '../world/Terrain';
import { ORIGIN, type Path } from '../world/Path';
import { District } from './District';

export class RampView {
  readonly city: District;
  readonly cars: TrafficCar[] = [];
  // A preset change may shrink the freeway search window before the handoff.
  // Keep the original drivers until this two-world view is released.
  freewayReach = 0;
  previewFreeway(cars: TrafficCar[], reach: number) {
    this.freewayReach = reach;
    this.cars.push(...cars);
  }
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
  // can still be seen in the chase camera or during a look back. Ultra
  // can hold a rear shot through the 320 m district fog using the same
  // 5×5 street window (two full 160 m tiles) and 330 m ramp preview.
  inView(x:number,z:number,camera:THREE.PerspectiveCamera,ultra=false) {
    const travel=Math.hypot(x-this.anchor.x,z-this.anchor.z);
    if (travel<14) return true;
    if (travel>(ultra ? 320 : 150)) return false;
    const cx=camera.position.x+ORIGIN.x, cz=camera.position.z+ORIGIN.z;
    // A teleport may place the car outside the last frame's camera.
    if (Math.hypot(cx-x,cz-z)>30) return false;
    const sign=this.outbound ? -1 : 1;
    // Return to ordinary streaming before a loop or a side street bends
    // back across the cut. Otherwise it can clip the road under the car.
    if (travel>28 && sign*this.distance(x,z)<12) return false;
    if (travel>150) {
      const axis=this.sight.set(0,0,-1).applyQuaternion(camera.quaternion);
      // A wide forward lens can catch the infinite plane in one corner.
      // Retain the frozen window only if we are looking back toward it.
      if ((this.anchor.x-cx)*axis.x+(this.anchor.z-cz)*axis.z<=0) return false;
    }
    const ahead=sign*this.distance(cx,cz);
    if(ahead<1) return true;
    const m=camera.projectionMatrix.elements;
    for(let i=-1;i<=1;i+=2) for(let j=-1;j<=1;j+=2) {
      const ray=this.sight.set((i+m[8])/m[0],(j+m[9])/m[5],-1).applyQuaternion(camera.quaternion);
      if(ahead+320*sign*ray.dot(this.toward.normal)<0) return true;
    }
    return false;
  }

  private readonly withheld:THREE.Object3D[]=[];
  // Frustum clipping happens after vertex work. If all four rays go through
  // the seam, only a short piece of the old scene can contribute colour.
  // Bound it by the largest of the four cone/plane intersections, in metres
  // from the lens. Keep all the batches available for mirrors and a turn back.
  trimView(camera:THREE.PerspectiveCamera,roads:Roads,terrain:THREE.Group) {
    // show() already clips the freeway at the transfer plane during an
    // incoming preview. The same lens bound applies on both sides of the
    // simulation switch. Outbound, wait for ownership of the new road.
    if(!this.enabled || (this.outbound && !this.joined)) return;
    const x=camera.position.x+ORIGIN.x,z=camera.position.z+ORIGIN.z;
    const sign=this.outbound ? -1 : 1;
    const near=sign*this.distance(x,z), m=camera.projectionMatrix.elements;
    let reach=0;
    for(let i=-1;i<=1;i+=2) for(let j=-1;j<=1;j+=2) {
      const ray=this.sight.set((i+m[8])/m[0],(j+m[9])/m[5],-1).applyQuaternion(camera.quaternion);
      const rate=sign*ray.dot(this.toward.normal);
      if(rate<=0) return;
      reach=Math.max(reach,-near/rate*ray.length());
    }
    if(this.outbound) {
      if(near>0.5) this.withhold(this.city.group);
      return;
    }
    // The desc bounds cover the road. Also allow for shoulders, signs
    // and light standards extending beyond the pavement.
    for(const {desc,group} of roads.lampChunks) {
      const r=reach+desc.r+30;
      if(near>0.5 || (desc.x-x)**2+(desc.z-z)**2>r*r) this.withhold(group);
    }
    if(near>0.5) this.withhold(terrain);
    else for(const tile of terrain.children) {
      if(!(tile as THREE.Group).isGroup) continue;
      const dx=x-ORIGIN.x-tile.position.x, dz=z-ORIGIN.z-tile.position.z;
      const r=reach+24;
      if(dx < -r || dx>TILE+r || dz < -r || dz>TILE+r) this.withhold(tile);
    }
  }
  private withhold(o:THREE.Object3D) {
    if(o.visible) {o.visible=false; this.withheld.push(o);}
  }
  restoreView() {
    for(const o of this.withheld) o.visible=true;
    this.withheld.length=0;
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
    if (this.city.group.parent !== scene) scene.add(this.city.group);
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
  private readonly trafficClip = new THREE.Matrix4();
  private readonly trafficFrustum = new THREE.Frustum();
  // A 20 m rig fits inside an 11 m radius. Leave another 12 m for
  // interpolation and cast shadows reaching the edge of the frame.
  private readonly driverBounds = new THREE.Sphere(new THREE.Vector3(),23);
  private inFrame(c:TrafficCar, eye:THREE.Camera, active:boolean) {
    const x=c.x-ORIGIN.x, z=c.z-ORIGIN.z;
    // Keep the active 60 m near pass even behind a chase camera.
    const dx=x-eye.position.x, dz=z-eye.position.z;
    if (active && dx*dx+dz*dz < 72*72) return true;
    this.driverBounds.center.set(x,c.y+this.heightOffset(c)+1.5,z);
    return this.trafficFrustum.intersectsSphere(this.driverBounds);
  }
  forRender(active:TrafficCar[],eye?:THREE.Camera) {
    // High Free Drive passes its sole viewing camera. Use its current pose,
    // including a look back, and only filter the submitted instances.
    if (eye) {
      eye.updateMatrixWorld();
      this.trafficClip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      this.trafficFrustum.setFromProjectionMatrix(this.trafficClip);
    }
    const list=this.visibleCars;
    list.length=0;
    const freeway = this.outbound ? (this.joined ? active : this.cars) : this.highway ?? active;
    const streets = this.outbound ? this.local ?? active : (this.joined ? active : this.cars);
    // Stable freeway-first instance order, even when control changes sides.
    for (const c of freeway) if (this.driverVisible(c,true) && (!eye || this.inFrame(c,eye,freeway===active))) list.push(c);
    for (const c of streets) if (this.driverVisible(c,false) && (!eye || this.inFrame(c,eye,streets===active))) list.push(c);
    return list;
  }
  // A graphics change replaces road meshes, never the two traffic sets
  // or the local graph. Undo the old cuts before clipping the new meshes.
  unclip(renderer:THREE.WebGLRenderer) {
    this.restoreView();
    if (this.enabled) {
      // A Retro material created during the overlap inherits the plane
      // array. Empty the array too so a later ramp never uses the old cut.
      for (const m of this.materials) {
        if (m.clippingPlanes) m.clippingPlanes.length = 0;
        m.clippingPlanes = null;
      }
      for (const o of this.casters) o.castShadow=true;
      for (const o of this.hidden) o.visible=true;
      this.materials.clear();
      this.casters.length = this.hidden.length = 0;
      renderer.localClippingEnabled = this.wasClipping;
      this.enabled = false;
    }
  }
  release(renderer:THREE.WebGLRenderer) {
    this.unclip(renderer);
    if (this.outbound ? this.joined : !this.joined) this.city.dispose();
  }
}
