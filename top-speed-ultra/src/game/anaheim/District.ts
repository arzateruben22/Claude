import { HarborAhead } from './city-v2/HarborAhead';
import { approachHarbor, harborBuilding, prepareHotel } from './city-v2/HarborLoader';
import { harborTiles } from './HarborCorners';
import { harborRange,pavingWet } from './city-v2/HarborZone';
import { forgetStreets } from './KitRules';
import type { Banner } from './Banners';
import * as THREE from 'three';
import type { Network } from '../world/Network';
import type { TrafficCar } from '../traffic/Traffic';
import { Path, ORIGIN } from '../world/Path';
import { clamp } from '../util';
import { StreetGraph, TILE, EAST, SOUTH, type Anchor } from './StreetGraph';
import { StreetLights, approaches, redSignal, stopBack, type Approach } from './Signals';
import { LocalTraffic } from './LocalTraffic';
import type { Court } from './VenueLots';
import { Crosswalks } from './Crosswalks';
import { Batch, tile, streetMaterial, cityLook } from './StreetMesh';
import { NeonSigns, type NeonSign, type Glint } from './Neon';
import { Mirror, MIRROR_LAYER } from './Mirror';
import { BOWL } from './TowerPlan';
import { CityFx } from './CityFx';
import { Skyline } from './Skyline';
import { Planting, releaseDay } from './Planting';
import { towerSigns, type TowerSet } from './TowerSigns';
import { Kit, type TileKit } from './Kit';
import { Trees, TREE_STEP } from './Trees';
import { Shine, shineOf, LAMPS, type TileShine } from './Shine';

import entrances from '../../data/anaheim/drive-entrances.json';
import exits from '../../data/anaheim/drive-exits.json';
import { exitClosed } from '../streets-open';
/** the freeway exits onto the streets that are open */
export const ANAHEIM_EXITS: Record<number, number[]> = Object.fromEntries(Object.entries(exits).filter(([id]) => !exitClosed(+id)));
// A through ramp has an exit and an entrance on one freeway Path. After
// leaving the district, that exit is behind us. Do not reopen its preview
// or send the player straight back into town on the next physics tick.
const through = new Set(Object.entries(entrances).filter(([,v])=>v[2]>0).map(([id])=>+id));
export function cityExit(id:number,s:number) {
  const exit=ANAHEIM_EXITS[id];
  return exit && through.has(id) && s>exit[2] ? undefined : exit;
}
export interface Start { x:number; z:number; h:number; }

// Keep enough of the approach for the chase camera behind the car. The ramp
// station is approximate: project the exact mapped terminal before sampling
// so we don't double back on a tight loop or run beyond a T junction.
function approach(ramp:Path) {
  const [x,z,station] = ANAHEIM_EXITS[ramp.id];
  const at = Math.min(station,ramp.end)-30;
  const end = Math.min(ramp.len,ramp.project(x/10,z/10,at+30).s);
  const data = [0,ramp.lanes];
  for (let s=Math.max(0,at-28); s<end-2; s+=4) {
    const q = ramp.sample(s);
    data.push(Math.round(10*q.x),Math.round(10*q.z));
  }
  data.push(x,z);
  return data;
}

export class District {
  readonly group = new THREE.Group();
  readonly graph: StreetGraph;
  readonly traffic: LocalTraffic;
  private readonly walkers = new Crosswalks();
  lotArrival(site:Court,p:{x:number;z:number;psi:number}) { return this.walkers.takeArrival(site,p); }
  private lights: StreetLights | null = null;
  private readonly banners = new Map<number,Banner[]>();
  readonly junctions = new Map<number,Approach[]>();
  private sprintPath?: Path;
  private sprintLight?: Approach;

  // Look up the actual directed approach, using the same clock and stop
  // stripe as the visible signal. A longer queue needs a stopped leader.
  sprintRed(path:Path, p:{s:number; d:number; psi:number}, cars:TrafficCar[]) {
    const gap=path.len-stopBack(path)-p.s;
    if (gap<1.5 || gap>32 || p.d>path.edgeR || Math.cos(p.psi-path.heading(p.s))<.9) return false;
    if (path!==this.sprintPath) {
      this.sprintPath=path;
      const link=this.graph.links[(-path.id-1)>>1];
      this.sprintLight=link && approaches(this.graph,link).find(a=>a.path===path);
    }
    const a=this.sprintLight;
    if (!a || p.d<a.stopLeft || !redSignal(a.phaseHeading,this.time)) return false;
    if (gap<=7) return true;
    for(const c of cars) {
      if (c.path===path && c.v0>0 && c.v<.5 && Math.abs(c.d-p.d)<2 &&
          c.s>p.s && c.s<=p.s+Math.min(13,gap)) return true;
    }
    return false;
  }
  time = 0;
  lift = 0;
  /** one of everything a district is drawn with and none of its streets (a whole one takes 150 to 450 ms to lay out): what the
   *  menu makes Anaheim's programs from (Game.townAhead) */
  static sample(high:boolean, ultra:boolean) {
    const d=new District(undefined,undefined,undefined,StreetGraph.bare()), g=new THREE.BufferGeometry();
    d.high=high; d.detail.value=ultra;
    g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(9),3)); g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(9),3));
    const tile=new THREE.Mesh(g,d.mat); d.group.add(tile); d.active.set(0,tile);
    return d;
  }
  constructor(ramp?: Path, anchor?: Anchor, net?:Network, bare?:StreetGraph) {
    const join = ramp && ANAHEIM_EXITS[ramp.id] ? approach(ramp) : undefined;
    this.graph = bare ?? new StreetGraph(join ? anchor : undefined,join,net);
    if (this.graph.entry && ramp && anchor) {
      const p=this.graph.entry.path();
      const station=p.project(anchor.x,anchor.z,p.len/2).s;
      const rampStation=Math.min(ramp.end,ANAHEIM_EXITS[ramp.id][2])-30;
      this.graph.entry.arrival={ramp,station,rampStation};
      if (net) this.graph.entry.checkMerge(net,ramp,rampStation);
    }
    this.traffic = new LocalTraffic(this.graph);
    this.group.matrixAutoUpdate = false;
    // (each part of what it is drawn with on its own: a sample's are made one at a time, `parts`)
    const part=(f:()=>void)=>{ if (bare) this.parts.push(f); else f(); };
    part(()=>{
    this.lights = typeof document !== 'undefined' ? new StreetLights(this.graph,this.night,this.look.day) : null;
    if (this.lights) this.group.add(this.lights.group,this.walkers.mesh);
    });
    part(()=>{
    // Futuristic Anaheim: every sign in the window in one mesh, every wet-street streak in one more (Neon.ts).
    this.neon = typeof document !== 'undefined' ? new NeonSigns(this.look.dusk,this.look.clock,this.look.motion,this.look.retro) : null;
    if (this.neon) {
      this.group.add(this.neon.group);
      // (the approach preview's cut, as on the tiles: Neon.follow)
      this.neon.clipFrom = () => {
        for (const mesh of this.active.values()) {
          const planes = (mesh.material as THREE.Material).clippingPlanes;
          if (planes?.length) return planes;
        }
        return null;
      };
    }
    });
    part(()=>{
    // Neon pass 2: the megatowers, their bridges and the far ring: resident, one small instance buffer (Skyline.ts).
    this.skyline = typeof document !== 'undefined' ? new Skyline() : null;
    if (this.skyline) {
      this.group.add(this.skyline.group);
      this.skyline.clipFrom = this.neon?.clipFrom ?? null;
      // Ultra leap 4: the day's planting, and the sun for the street's own shade
      this.look.sun = this.skyline.look.sun;
      this.planting = new Planting({ ...this.look, sunColor: this.skyline.look.sunColor }); this.planting.clipFrom = this.skyline.clipFrom;
      this.group.add(this.planting.group);
      // the wet street's mirror holds the lights: the signs and the skyline
      this.mirror = new Mirror();
      this.look.mirror = this.mirror.tex; this.look.mirrorM = this.mirror.matrix; this.look.mirrorOn = this.mirror.on; this.look.mirrorSpan = this.mirror.span;
      // (pass 4, step 2) the tiles' own lit fronts, lamps and dark shapes in it, one draw
      this.shine = new Shine(this.look, this.night); this.shine.clipFrom = this.neon?.clipFrom ?? null; this.group.add(this.shine.mesh);
      // (repair, 2026-12-21: not the far ring. The mirror draws lights only, nothing that hides them, so the ring's
      // skyline showed in the road as upside-down blocks under buildings that hide the ring itself; the road takes the
      // far city's glow from the haze term instead. One draw call fewer.)
      for (const m of [this.skyline.towers]) m.layers.enable(MIRROR_LAYER);
      this.neon?.mirrorLayer(MIRROR_LAYER);
      // the city's moving light and its set pieces: one more mesh, in the mirror too
      this.fx = new CityFx(this.graph, this.skyline.look);
      this.fx.clipFrom = this.skyline.clipFrom; this.fx.mesh.layers.enable(MIRROR_LAYER);
      this.skyline.group.add(this.fx.mesh);
    }
    });
    part(()=>{
    // Neon pass 3: the street kit, the people and the parked cars, four instanced families (Kit.ts), preallocated
    this.kit = typeof document !== 'undefined' ? new Kit({ night:this.night, detail:this.detail, look:this.look, signs:{ value:this.neon?.atlas ?? null } }) : null;
    if (this.kit) { this.group.add(this.kit.group); this.kit.clipFrom = this.neon?.clipFrom ?? null; this.walkers.dress(this.kit); }
    });
    part(()=>{
    // Neon pass 4: the shade trees, two instanced meshes (Trees.ts), preallocated
    this.trees = typeof document !== 'undefined' ? new Trees({ night:this.night, look:this.look }) : null;
    if (this.trees) { this.group.add(this.trees.group); this.trees.clipFrom = this.neon?.clipFrom ?? null; }
    });
  }
  /** what is still to be made of a sample, in order */
  readonly parts:(()=>void)[]=[];
  kit: Kit | null = null;
  shine: Shine | null = null;
  trees: Trees | null = null;
  // which tiles' kit is in the families' buffers: the window's centre, the look and the tiles in view
  private kitKey = '';
  private kitDirty = true;
  private readonly kitBox = new THREE.Box3();
  private readonly kitClip = new THREE.Matrix4();
  private readonly kitPlanes = new THREE.Frustum();
  private readonly kitList: [number, TileKit][] = [];
  // (pass 4) the trees of the tiles in view, and where the eye was when they and the people were last sorted by distance
  private readonly treeList: Float32Array[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly eyeInv = new THREE.Matrix4();
  private sortX = Infinity; private sortZ = Infinity;
  /**
   * Before each frame's render: the tiles in the camera's view (their bounds, as clipTiles), and when that set, the
   * window or the look changed, Kit.compact copies those tiles' records into the families' buffers. No allocation on a
   * hop: the list is reused, the buffers are the constructor's. The trees and the people are sorted by their distance from
   * the eye (the close trees, the people who throw a shadow), so they are copied again every few metres too.
   */
  kitView(camera:THREE.Camera, cars:readonly TrafficCar[] = []) {
    const kit = this.kit;
    if (!kit) return;
    camera.updateMatrixWorld();
    this.kitClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.group.matrix);
    this.kitPlanes.setFromProjectionMatrix(this.kitClip);
    let sig = (this.detail.value ? 'u' : 'r') + (this.cx + 1000 * this.cz) + ':';
    this.kitList.length = 0; this.treeList.length = 0; this.seen.length = 0;
    for (const [id, m] of this.active) {
      const k = m.userData.kit as TileKit | undefined;
      if (!k) continue;
      const boxes = this.limits.get(m.geometry) ?? this.tileBounds(id, m.geometry);
      let seen = false;
      for (const box of boxes) if (this.kitPlanes.intersectsBox(this.kitBox.copy(box).expandByScalar(3))) { seen = true; break; }
      if (!seen) continue;
      sig += id + ',';
      this.kitList.push([id, k]); this.treeList.push(m.userData.trees as Float32Array); this.seen.push(m);
    }
    const e = this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.eyeInv.copy(this.group.matrix).invert()), ultra = this.detail.value;
    // the sun's shadow on the pavement from the near people and trees: Ultra, by day
    const day = ultra && this.night.value < 0.6;
    kit.crowdShadows = day; if (this.trees) { this.trees.shadows = day; this.trees.look(e.x, e.z); }
    this.reflect(sig, e, cars);
    const changed = sig !== this.kitKey || this.kitDirty;
    if (!changed && Math.hypot(e.x - this.sortX, e.z - this.sortZ) < TREE_STEP) return;
    this.sortX = e.x; this.sortZ = e.z;
    const cx = this.cx, cz = this.cz, inner = (id:number) => { const j = Math.round(id / 1000), i = id - j * 1000; return Math.abs(i - cx) <= 1 && Math.abs(j - cz) <= 1; };
    this.trees?.place(this.treeList, e.x, e.z, ultra);
    // (Retro draws the pieces that look largest from the eye: chosen again every 12 m)
    if (changed || (!ultra && Math.hypot(e.x - this.kitX, e.z - this.kitZ) > 12)) { this.kitKey = sig; this.kitDirty = false; this.kitX = e.x; this.kitZ = e.z; kit.compact(this.kitList, inner, ultra, e.x, e.z); }
    kit.people(this.kitList, inner, ultra, e.x, e.z);
  }
  private kitX = 0;
  private kitZ = 0;
  private readonly seen:THREE.Mesh[] = [];
  private readonly shineList:TileShine[] = [];
  private shineKey = '';
  /**
   * (pass 4, step 2) What the wet street's mirror draws of the tiles in view (Shine.ts), only while there is a mirror and a
   * wet night: at most two tiles' faces are read out of their geometry a frame; then the lamps: the signals' lit lenses
   * and the lamps of the traffic within 110 m, each frame.
   */
  private reflect(sig:string, e:THREE.Vector3, cars:readonly TrafficCar[]) {
    const S = this.shine;
    if (!S || !this.detail.value && !this.mirror?.target || this.look.dusk.value < 0.02) return;
    let made = 0, all = true;
    for (const m of this.seen) if (!m.userData.shine) { if (made++ < 2) m.userData.shine = shineOf(m.geometry); else all = false; }
    const key = sig + (all ? '' : '~' + S.count + made);
    if (key !== this.shineKey || made) {
      this.shineKey = key; this.shineList.length = 0;
      for (const m of this.seen) if (m.userData.shine) this.shineList.push(m.userData.shine as TileShine);
      S.fill(this.shineList);
    }
    let n = 0;
    const L = this.lights;
    if (L) n = L.reflect(S, e.x, e.z, n);
    for (const c of cars) {
      if (n + 4 > LAMPS) break;
      const dx = c.x - e.x, dz = c.z - e.z;
      if (dx * dx + dz * dz > 12100) continue;
      const fx = Math.sin(c.h), fz = Math.cos(c.h), front = dx * fx + dz * fz < 0, k = front ? 2.2 : -2.2, brake = c.acc < -0.9 || c.stopT > 0;
      for (const side of [-0.62, 0.62]) {
        const x = c.x + fx * k + fz * side, z = c.z + fz * k - fx * side;
        if (front) S.lamp(n++, x, 0.68, z, fz * 0.17, -fx * 0.17, 0.1, 235, 240, 255); else S.lamp(n++, x, 0.8, z, fz * 0.24, -fx * 0.24, 0.07, brake ? 255 : 150, 14, 10);
      }
    }
    const used = n;
    for (; n < this.lampsLit; n++) S.lamp(n, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    if (used || this.lampsLit) S.lampsDone(Math.max(used, this.lampsLit));
    this.lampsLit = used;
  }
  private lampsLit = 0;
  skyline: Skyline | null = null;
  mirror: Mirror | null = null;
  planting: Planting | null = null;
  private planted = '';
  private wasDay = false;
  private wasLeaf = false;
  fx: CityFx | null = null;
  private towerAt = NaN;
  private towerSet: TowerSet = { signs: [], glints: [] };
  readonly night = { value:0 };
  readonly detail = { value:false };
  // The futuristic look's uniforms (wet streets, the clock for flicker, motion, the extras, the sky): Game sets them.
  readonly pavingWet = pavingWet;
  readonly look = cityLook(() => this.fast || this.detail.value);
  neon: NeonSigns | null = null;
  private readonly signs = new Map<number,NeonSign[]>();
  private readonly glints = new Map<number,Glint[]>();
  private readonly mat = streetMaterial(this.night,this.detail,this.look);
  /** the streets' own material: under the Retro look a tile that streams in later still wears it (render/Programs.ts) */
  get paving(): THREE.Material { return this.mat; }
  private fast=false;
  set high(value:boolean) {
    if(value===this.fast) return;
    this.fast=value;
    this.mat.defines=value ? {CITY_HIGH:1} : {};
    this.mat.needsUpdate=true;
  }
  private readonly active = new Map<number,THREE.Mesh>();
  /** the tiles standing now (CabinNeon reads their signs) */
  get tiles():ReadonlyMap<number,THREE.Mesh> { return this.active; }
  private readonly wanted = new Set<number>();
  // The stadium is visible beyond the ordinary tile window. Carry it in one
  // resident batch, moving it only when that batch leaves the window.
  private bowlTile?:number;
  private ahead?:HarborAhead;
  private cx = Infinity;
  private cz = Infinity;

  start(at:Start, ramp?:number) {
    const p = ramp ? ANAHEIM_EXITS[ramp] : null;
    const x = p ? p[0]/10 : at.x, z = p ? p[1]/10 : at.z;
    const q = this.graph.locate(x,z,at.h);
    let { path, s } = q;
    // At an incoming edge's end, carry on along the straightest legal outgoing link.
    if (s > path.len - 1) {
      const h = path.heading(path.len);
      const link = this.graph.links[Math.floor((-path.id - 1)/2)];
      const node = path.id % 2 === 0 ? link.from : link.to;
      let best = -2;
      for (const next of this.graph.nodes.get(node) ?? []) {
        if (next === link || next.closed || (next.from !== node && !next.twoWay)) continue;
        const p = next.path(next.from !== node), score = Math.cos(h - p.heading(0));
        if (score > best) { best = score; path = p; s = 0; }
      }
    }
    return { path, s:clamp(s, Math.min(1,path.len/2), path.len), lane:path.label === 'Lot 57' ? 1 : Math.floor(path.lanes/2) };
  }

  // A single overhanging building can extend the whole block's bounds by
  // 20 m into the next street. Keep separate bounds for the core and the
  // overhangs. Each complete triangle lives in one box, even across a corner.
  // This only refines visibility. The tile remains a single GPU batch.
  private readonly limits = new WeakMap<THREE.BufferGeometry, THREE.Box3[]>();
  private tileBounds(id:number, geo:THREE.BufferGeometry) {
    const parts=this.computeBounds(id,geo,false);
    for(;;){const step=parts.next();if(step.done)return step.value;}
  }
  private *computeBounds(id:number,geo:THREE.BufferGeometry,idle:boolean) {
    const boxes=[new THREE.Box3(),new THREE.Box3(),new THREE.Box3(),new THREE.Box3()];
    const j=Math.round(id/1000), x=(id-j*1000)*TILE, z=j*TILE;
    const p=geo.getAttribute('position').array, idx=geo.index!.array;
    for(let k=0;k<idx.length;k+=3) {
      if(idle && k>0 && k%12288===0)yield;
      const a=3*idx[k],b=3*idx[k+1],c=3*idx[k+2];
      const loX=Math.min(p[a],p[b],p[c]),hiX=Math.max(p[a],p[b],p[c]);
      const loZ=Math.min(p[a+2],p[b+2],p[c+2]),hiZ=Math.max(p[a+2],p[b+2],p[c+2]);
      const region=hiX>x+TILE ? 1 : loX<x ? 2 : loZ<z || hiZ>z+TILE ? 3 : 0;
      const {min,max}=boxes[region];
      min.x=Math.min(min.x,loX);min.y=Math.min(min.y,p[a+1],p[b+1],p[c+1]);min.z=Math.min(min.z,loZ);
      max.x=Math.max(max.x,hiX);max.y=Math.max(max.y,p[a+1],p[b+1],p[c+1]);max.z=Math.max(max.z,hiZ);
    }
    const used=boxes.filter(box=>!box.isEmpty());
    this.limits.set(geo,used);
    return used;
  }
  private readonly clip = new THREE.Matrix4();
  private readonly planes = new THREE.Frustum();
  // One sphere around a 160 m tile reaches far behind its frontage. Test the
  // actual local bounds as well, using the district transform (grade, lift,
  // floating origin). The bounds include overhanging lots and the stadium.
  clipTiles(camera:THREE.Camera|null) {
    if(camera) {
      camera.updateMatrixWorld();
      this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.group.matrix);
      this.planes.setFromProjectionMatrix(this.clip);
    }
    for(const [id,m] of this.active) {
      if(!camera) { m.visible=true; continue; }
      const boxes=this.limits.get(m.geometry) ?? this.tileBounds(id,m.geometry);
      m.visible=false;
      for(const box of boxes) if(this.planes.intersectsBox(box)) { m.visible=true; break; }
    }
  }

  // The closest point on the entire tile must be in the distance haze
  // before we drop its narrow paint and kerb strips. No rebuild or upload.
  private range(id:number,mesh:THREE.Mesh,x:number,z:number) {
    const j=Math.round(id/1000), i=id-j*1000;
    const dx=Math.max(0,i*TILE-x,x-(i+1)*TILE);
    const dz=Math.max(0,j*TILE-z,z-(j+1)*TILE);
    const g=mesh.geometry;
    const limit=g.drawRange.count===Infinity ? 198 : 182;
    g.drawRange.count=dx*dx+dz*dz>limit*limit ? g.userData.farCount : Infinity;
  }

  get ready() { return this.active.size === 25; }
  get harborActive() {
    if(this.ahead)return true;
    for(const m of this.active.values())if(m.userData.harborDetail!==undefined)return true;
    return false;
  }

  stream(x:number,z:number,budget:number) {
    // y is relative to the ground in the tile, signal and walker meshes. Apply
    // the same grade as Link.path in one transform, keeping poles upright.
    this.group.matrix.set(1,0,0,-ORIGIN.x, EAST,1,SOUTH,this.graph.base+this.lift, 0,0,1,-ORIGIN.z, 0,0,0,1);
    this.group.matrixWorldNeedsUpdate = true;
    const cx = Math.floor(x/TILE), cz = Math.floor(z/TILE);
    if(this.ahead && (!this.detail.value || harborRange(x,z)>1050)) {
      this.ahead.dispose();this.ahead=undefined;
    }
    if (cx !== this.cx || cz !== this.cz) {
      this.cx = cx; this.cz = cz;
      void approachHarbor(x,z);
      this.wanted.clear();
      for (let radius=0; radius<=2; radius++) {
        for (let i=cx-radius; i<=cx+radius; i++) for (let j=cz-radius; j<=cz+radius; j++) this.wanted.add(i + 1000*j);
      }
      for (const [id,mesh] of this.active) if (!this.wanted.has(id)) {
        if(this.ahead && mesh.userData.harborDetail && id!==this.bowlTile){
          const g=this.ahead.remember(id,mesh,this.junctions.get(id)!,this.banners.get(id),cx,cz);
          const boxes=this.limits.get(mesh.geometry);
          if(g && boxes)this.limits.set(g,boxes);
        }
        if (id===this.bowlTile) this.bowlTile=undefined;
        this.group.remove(mesh); mesh.geometry.dispose(); this.active.delete(id); this.junctions.delete(id); this.banners.delete(id);
        this.signs.delete(id); this.glints.delete(id);
      }
    }
    // Fill real holes first. Retire an old tier or an ordinary fallback
    // only when its replacement will land on this same stream call.
    let swaps=budget-(this.wanted.size-this.active.size);
    for(const [id,mesh] of this.active) {
      if(swaps>0 && harborBuilding && mesh.userData.harborDetail!==this.detail.value && harborTiles.has(id)) {
        swaps--;this.planted='';
        this.group.remove(mesh);mesh.geometry.dispose();this.active.delete(id);
        this.junctions.delete(id);this.banners.delete(id);this.signs.delete(id);this.glints.delete(id);
        continue;
      }
      this.range(id,mesh,x,z);
    }
    this.walkers.update(this.junctions,this.time,x,z,this.night.value,this.traffic.density,this.detail.value);
    const day = this.look.day.value > 0;
    const leaf = this.look.leaf.value > 0;
    if (this.wasDay && !day || this.wasLeaf && !leaf) releaseDay(!leaf);
    this.wasDay = day; this.wasLeaf = leaf;
    if (this.wanted.size === this.active.size) {
      // One fully populated window. Use a little of this tick for the
      // next row. Never do this on a tick that needs a new live tile.
      if (prepareHotel && this.detail.value && harborRange(x,z)<=1050) {
        this.ahead ??= new HarborAhead(this.graph,this.mat,(id,geo)=>this.computeBounds(id,geo,true));
        this.ahead.advance(cx,cz,this.wanted);
      }
      this.plant(); this.lights?.animate(this.time); return;
    }
    for (const id of this.wanted) if (!this.active.has(id)) {
      const j = Math.round(id/1000), i = id - j*1000;
      const signals:Approach[] = [], banners:Banner[] = [];
      if (this.bowlTile===undefined &&
          Math.hypot(x-BOWL.x,z-BOWL.z)<1120) this.bowlTile=id;
      const mesh = tile(this.graph,i*TILE,j*TILE,this.mat,signals,this.bowlTile===id,banners,this.detail.value,
        this.bowlTile===id ? undefined : this.ahead?.take(id));
      if(banners.length) this.banners.set(id,banners);
      if(mesh.userData.neon.length) this.signs.set(id,mesh.userData.neon);
      if(mesh.userData.glints.length) this.glints.set(id,mesh.userData.glints);
      this.junctions.set(id,signals);
      this.kitDirty = true;
      this.range(id,mesh,x,z);
      this.group.add(mesh); this.active.set(id,mesh);
      if (--budget <= 0) break;
    }
    if (this.wanted.size === this.active.size) this.plant();
    this.lights?.update(this.junctions,this.banners);
    this.lights?.animate(this.time);
    // (the towers' own signs near the car, with the window's: recomputed with the window, at its centre)
    if (this.towerAt !== this.cx + 1000 * this.cz) { this.towerAt = this.cx + 1000 * this.cz; this.towerSet = harborRange((this.cx+.5)*TILE,(this.cz+.5)*TILE)<360 ? {signs:[],glints:[]} : towerSigns(this.graph,(this.cx + 0.5) * TILE,(this.cz + 0.5) * TILE); }
    this.neon?.update(this.signs,this.glints,this.towerSet);
  }

  // (once a whole window is in, not tile by tile)
  private plant() {
    const at = this.cx+','+this.cz;
    if (at===this.planted || !this.planting) return;
    this.planted = at; this.planting.update(this.active,this.cx,this.cz);
  }

  map(g:CanvasRenderingContext2D, tx:(x:number,z:number)=>[number,number], dpr:number, current:Path) {
    for (const key of this.active.keys()) for (const road of this.graph.cells.get(key) ?? []) {
      const data = road.data;
      g.beginPath();
      for (let j=2;j<data.length;j+=2) {
        const [x,y] = tx(data[j]/10,data[j+1]/10);
        if (j === 2) g.moveTo(x,y); else g.lineTo(x,y);
      }
      g.lineWidth = (road.width > 4 ? 2.6 : 1.5) * dpr;
      g.strokeStyle = road.closed ? 'rgba(171,178,188,0.28)' : current.label === road.label ? '#f5c518' : road.departure ? '#54e1ab' : '#abb2bc';
      g.stroke();
    }
  }
  dispose() {
    this.ahead?.dispose();this.ahead=undefined;
    prepareHotel?.(this.graph,Batch,false);
    this.group.removeFromParent();
    forgetStreets();
    for (const mesh of this.active.values()) mesh.geometry.dispose();
    this.active.clear(); this.banners.clear(); this.mat.dispose(); this.lights?.dispose(); this.walkers.dispose();
    this.neon?.dispose(); this.signs.clear(); this.glints.clear(); this.skyline?.dispose(); this.mirror?.dispose(); this.fx?.dispose(); this.kit?.dispose(); this.trees?.dispose(); this.planting?.dispose(); this.shine?.dispose();
  }
}
