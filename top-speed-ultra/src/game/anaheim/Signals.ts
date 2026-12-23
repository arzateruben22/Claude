import { bannerPanels, paintBanners, type Banner } from './Banners';
import { paintTaproom, taproomSigns } from './Lot57';
import { cantinaSigns, CLAUDINA, courtGuideNames, paintCantina } from './Claudina';
import * as THREE from 'three';
import { Path } from '../world/Path';
import { key, Link, StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';
import { isVenueRoad, shownRoad } from '../venue-names';

export const STOP = 18;
export const signalPhase = (h:number, time:number) => (time + (Math.abs(Math.sin(h)) > 0.71 ? 18 : 0)) % 36;
const aspect=(phase:number)=>phase<14 ? 0 : phase<17 ? 1 : 2;
export const lampPhase=(time:number)=>3*aspect(signalPhase(0,time))+aspect(signalPhase(Math.PI/2,time));
export const canDrive = (h:number, time:number) => signalPhase(h,time) < 14;
export const redSignal = (h:number, time:number) => aspect(signalPhase(h,time))===2;
export interface Approach { path:Path; cross:string; phaseHeading:number; stopLeft:number; }
export function approaches(graph:StreetGraph, road:Link) {
  const approaches:Approach[] = [];
  if (road.departure || road.path().len < STOP + 7 || isVenueRoad(road.label)) return approaches;
  for (const back of road.twoWay ? [false,true] : [false]) {
    const node = back ? road.from : road.to;
    const joins = graph.nodes.get(node)!;
    if (joins.length < 3) continue;
    // Keep neighbourhood streets (including the Via Aloha traffic circle)
    // unsignalised. A crossing with an arterial still gets the normal lights.
    const [local,end]=graph.data.residential;
    if (joins.every(link=>link.id>=local && link.id<end)) continue;
    const p = road.path(back), h = p.heading(p.len);
    // Collinear splits and lane transitions aren't crossings. A pair of divided roads
    // can share four connectors. Only long approaches get a light, never the short links inside.
    const cross = joins.find(other => other !== road && !isVenueRoad(other.label) &&
      Math.abs(Math.sin(other.path().heading(other.from === node ? 0 : other.path().len) - h)) > 0.57);
    if (!cross) continue;
    // Align opposing movements to one axis, even on a diagonal. At a
    // skew T-junction two crossing roads can both look east-west in
    // isolation (e.g. Manchester and its residential spur).
    let phaseHeading = p.heading(p.len-11);
    for (const other of joins) {
      if (other === road) break;
      if (isVenueRoad(other.label) || (!other.twoWay && other.from === node) || other.path().len < STOP+7) continue;
      const axis = other.path(other.from === node);
      const angle = axis.heading(axis.len-11);
      const alignment = Math.abs(Math.cos(angle-phaseHeading));
      if (alignment>0.9) { phaseHeading = angle; break; }
      if (alignment<0.57) { phaseHeading = angle+Math.PI/2; break; }
    }
    approaches.push({path:p,cross:cross.label,phaseHeading,stopLeft:road.twoWay ? 0 : p.edgeL});
  }
  return approaches;
}

// A long road can end a few metres short of a junction, in a stub the map cuts off it, and so has no light of its own
// (Katella westbound at State College): traffic on it drove across your green. The phase it must keep there, opposite the
// lit road it crosses; undefined where nothing lit is crossed.
export function stubPhase(graph:StreetGraph, road:Link, path:Path) {
  const node = path.id%2 === 0 ? road.from : road.to, joins = graph.nodes.get(node) ?? [];
  if (road.departure || path.len < STOP+7 || joins.length !== 2) return;
  const stub = joins[0] === road ? joins[1] : joins[0], on = stub.path(stub.from !== node), h = path.heading(path.len);
  if (stub === road || on.len >= STOP+7 || (stub.from !== node && !stub.twoWay) || Math.cos(on.heading(0)-h) < 0.8) return;
  const far = stub.from === node ? stub.to : stub.from;
  for (const other of graph.nodes.get(far) ?? []) {
    if (other === stub) continue;
    // (the crossing road, or the stub of it between a divided road's two halves, which its own light stands before)
    for (const link of other.path().len < STOP+7 ? [other,...graph.nodes.get(other.from === far ? other.to : other.from) ?? []] : [other]) for (const a of approaches(graph,link)) {
      const end = a.path.id%2 === 0 ? link.from : link.to;
      if (end !== far && end !== other.from && end !== other.to) continue;
      if (Math.abs(Math.sin(a.path.heading(a.path.len)-h)) > 0.8) return a.phaseHeading+Math.PI/2;
    }
  }
}

// Offsets from the kerb. Keep all the parts on the same cross section, even on
// bends where moving the lens along the path would move it out of its housing.
const HEAD = -3.63, LEFT = -3.08, RIGHT = 0.48;
const FRONT = [0,2,1,0,3,2]; // top left, bottom right, top right. Never mirror text behind a sign.

export function junctionMesh(b:Batch,a:Approach) {
  const p = a.path, h = p.heading(p.len-11);
  b.strip(p,p.len-STOP+0.35,p.len-STOP+0.72,a.stopLeft,p.edgeR,0.021,0xf4f1e6);
  for (let d=p.edgeL; d<p.edgeR-0.15; d+=0.96) {
    b.strip(p,p.len-16,p.len-13,d,Math.min(d+0.52,p.edgeR),0.022,0xf0efe7);
  }
  const pole = p.at(p.len-11,p.edgeR+1.25), lens = p.at(p.len-11,p.edgeR+HEAD);
  b.box(pole.x,2.9,pole.z,0.21,6,0.21,h,0x777e80);
  const arm = p.at(p.len-11,p.edgeR-1.5);
  b.box(arm.x,5.8,arm.z,5.65,0.15,0.16,h,0x818b8c);
  b.box(lens.x,5.1,lens.z,0.64,1.52,0.34,h,0x252c2f);
  if (a.cross) {
    const l = p.at(p.len-11,p.edgeR+LEFT), r = p.at(p.len-11,p.edgeR+RIGHT);
    b.quad(0x687674,l.x,5.79,l.z,r.x,5.79,r.z,r.x,5.01,r.z,l.x,5.01,l.z);
  }
}

// Parse the suffix first. In "West Street" West is the name, while in
// "South West Street" South is the direction. The source supplies both.
const suffix:Record<string,string> = {Boulevard:'Blvd',Avenue:'Ave',Street:'St',Drive:'Dr',Road:'Rd',Circle:'Cir',Way:'Way'};
function label(c:CanvasRenderingContext2D,name:string,x:number,y:number) {
  c.fillStyle = '#004e42'; c.fillRect(x,y,256,40);
  c.strokeStyle = '#e3f1eb'; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x+4,y+3,248,34,5); c.stroke();
  c.fillStyle = '#ffffff'; c.textBaseline = 'alphabetic';
  const parts = /^(?:(North|South|East|West) )?(.+?) (Boulevard|Avenue|Street|Drive|Road|Circle|Way)(?: (North|South|East|West))?$/.exec(name);
  const prefix = parts?.[1]?.[0] ?? '', body = parts?.[2] ?? name;
  const end = parts ? suffix[parts[3]] + (parts[4] ? ' '+parts[4][0] : '') : '';
  c.font = 'bold 22px Arial, sans-serif';
  const pre = prefix ? c.measureText(prefix).width+8 : 0, post = end ? c.measureText(end).width+8 : 0;
  c.font = 'bold 29px Arial, sans-serif';
  const width = Math.min(234-pre-post,c.measureText(body).width);
  const start = x+(256-pre-width-post)/2;
  const baseline = y+(/[gjpqy]/.test(body) ? 28 : 30);
  c.fillText(body,start+pre,baseline,width);
  c.font = 'bold 22px Arial, sans-serif';
  if (prefix) c.fillText(prefix,start,baseline);
  if (end) c.fillText(end,start+pre+width+8,baseline);
}

// The final 64 pixels of the atlas hold a single sideways signal face.
// The three inset rings stay visible when their corresponding light is off.
function signalFace(c:CanvasRenderingContext2D) {
  c.save();
  c.translate(0,1024); c.rotate(-Math.PI/2);
  c.fillStyle='#151c22'; c.fillRect(0,0,64,152);
  c.strokeStyle='#96a1a5'; c.lineWidth=2;
  c.beginPath(); c.roundRect(2,2,60,148,5); c.stroke();
  for (const y of [34,76,118]) {
    c.fillStyle='#05080c'; c.strokeStyle='#49535b';
    c.beginPath(); c.arc(32,y,20,0,Math.PI*2); c.fill(); c.stroke();
    c.fillStyle='#222d33';
    c.beginPath(); c.arc(32,y+1,16,0,Math.PI); c.fill();
  }
  c.restore();
}

// Pack only actual junctions and ramp destinations. Use the final rows
// for short captions, keeping long labels at full width and leaving the
// venue artwork at y >= 880 untouched. No added texture or draw call.
export function streetSlots(graph:StreetGraph) {
  const names=new Set(graph.ramps.map(r=>r.label+'  ↑'));
  const [local,end]=graph.data.residential;
  for (const joins of graph.nodes.values()) {
    if (joins.length<3 || joins.every(r=>r.id>=local && r.id<end)) continue;
    for (const road of joins) if (road.label && !isVenueRoad(road.label)) names.add(road.label);
  }
  const sorted=[...names].sort((a,b)=>b.length-a.length);
  const fullRows=Math.max(0,22-Math.ceil(Math.max(0,sorted.length-88)/2));
  const slots=new Map<string,{u:number;v:number;width:number}>();
  for (const [i,name] of sorted.entries()) {
    const small=i>=fullRows*4, col=small ? 6 : 4, j=small ? i-fullRows*4 : i;
    const width=Math.floor(1024/col)/1024;
    slots.set(name,{u:j%col*width,v:1-((small ? fullRows : 0)+Math.floor(j/col))*40/1024,width});
  }
  return slots;
}

// All names share one canvas texture. Only the active street lamps and boards survive
// a tile boundary. No textures are created in the streaming loop.
export class StreetLights {
  readonly group = new THREE.Group();
  private readonly plates: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly bulbs:THREE.InstancedMesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
  private readonly signs: ReturnType<typeof streetSlots>;
  private readonly ramps:Link[];
  private readonly atlas: THREE.CanvasTexture;
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly active:number[] = [];
  private lastPhase = -1;

  constructor(graph:StreetGraph,night={value:0},day:{readonly value:number}={value:0}) {
    this.ramps=graph.ramps;
    this.signs=streetSlots(graph);
    // A single instanced face for the active lens and its soft night fringe.
    // Keep its physical diameter, stop position and phase through all presets.
    const lens=new THREE.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false});
    lens.onBeforeCompile = shader => {
      shader.uniforms.night=night;
      shader.vertexShader='varying vec2 lensOffset;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n lensOffset=position.xy;');
      shader.fragmentShader='uniform float night; varying vec2 lensOffset;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
        float r=length(lensOffset);
        float aa=clamp(fwidth(r)*0.5,0.006,0.14);
        float face=1.0-smoothstep(0.18-aa,0.18+aa,r);
        float halo=1.0-smoothstep(0.13,0.53,r);
        diffuseColor.a = max(face,0.46*night*halo*halo);
        outgoingLight += vec3(0.17)*(1.-smoothstep(0.,0.15,r));
        #include <opaque_fragment>`);
    };
    this.bulbs=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.08,1.08),lens,128);
    this.bulbs.renderOrder=1;
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#095d4a'; c.fillRect(0,0,1024,1024);
    for (const [name,{u,v,width}] of this.signs) {
      c.save(); c.translate(1024*u,1024*(1-v)); c.scale(4*width,1);
      label(c,shownRoad(name),0,0);
      c.restore();
    }
    signalFace(c);
    paintCantina(c);
    paintTaproom(c);
    paintBanners(c);
    this.atlas = new THREE.CanvasTexture(canvas); this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.plates = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({map:this.atlas}));
    // (Ultra leap 4) by day on High and Ultra the shops have real windows: their painted panes fold away
    this.plates.material.onBeforeCompile = shader => {
      shader.uniforms.streetDay=day;
      shader.vertexShader='uniform float streetDay;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        if (streetDay > 0.5 && uv.y < 0.0635 && uv.x > 0.1555 && uv.x < 0.5005) transformed = vec3(0.);`);
    };
    this.bulbs.frustumCulled = false;
    this.group.add(this.bulbs,this.plates);
  }

  update(apps:Map<number,Approach[]>,banners:Map<number,Banner[]>) {
    this.active.length = 0;
    this.lastPhase = -1;
    const pos:number[] = [], uv:number[] = [];
    for (const [id,group] of apps) for (const a of group) {
      const p = a.path, s = p.len-11;
      // Tile ownership must match StreetMesh.tile, independent of the mast span.
      const anchor = p.at(s-0.24,p.edgeR-2.4);
      if (key(anchor.x,anchor.z) !== id || this.active.length >= 128) continue;
      const lens = p.at(s,p.edgeR+HEAD), sn = Math.sin(lens.h), cs = Math.cos(lens.h);
      this.matrix.makeRotationY(lens.h+Math.PI);
      this.matrix.setPosition(lens.x-0.20*sn,5.1,lens.z-0.20*cs);
      this.bulbs.setMatrixAt(this.active.length,this.matrix);
      this.active.push(a.phaseHeading);
      for (const i of FRONT) {
        const right = i===1 || i===2, bottom = i>1;
        const pt = p.at(s,p.edgeR+HEAD+(right ? 0.32 : -0.32));
        pos.push(pt.x-0.18*sn,bottom ? 4.34 : 5.86,pt.z-0.18*cs);
        uv.push((bottom ? 151 : 1)/1024,(right ? 63 : 1)/1024);
      }
      const slot = this.signs.get(a.cross);
      if (slot === undefined) continue;
      const {u,v,width}=slot;
      for (const i of FRONT) {
        const right = i === 1 || i === 2, bottom = i > 1;
        const pt = p.at(s,p.edgeR+(right ? RIGHT : LEFT));
        pos.push(pt.x-0.03*sn, bottom ? 5.01 : 5.73, pt.z-0.03*cs);
        uv.push(u + (right ? width-0.001 : 0.001),v - (bottom ? 39 : 1)/1024);
      }
    }
    // Freeway destinations occupy spare slots on the street-name texture.
    for (const ramp of this.ramps) {
      if (!ramp.sign) continue;
      const p=ramp.path(), centre=p.sample(ramp.sign.s);
      const slot=this.signs.get(ramp.label+'  ↑');
      if (slot===undefined || !apps.has(key(centre.x,centre.z))) continue;
      const {u,v,width}=slot;
      for (const i of FRONT) {
        const right=i===1 || i===2, bottom=i>1;
        const pt=p.at(ramp.sign.s,(right ? 1 : -1)*(Math.abs(ramp.sign.offset)-0.05));
        pos.push(pt.x-0.14*Math.sin(centre.h),bottom ? 5.07 : 6.53,pt.z-0.14*Math.cos(centre.h));
        uv.push(u+(right ? width-0.001 : 0.001),v-(bottom ? 39 : 1)/1024);
      }
    }
    for(const row of banners.values()) bannerPanels(row,pos,uv);
    courtGuideNames(apps,pos,uv);
    if (apps.has(CLAUDINA)) cantinaSigns(pos,uv);
    if (apps.has(key(-5141,-8388))) taproomSigns(pos,uv);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    this.plates.geometry.dispose(); this.plates.geometry = geo;
    this.plates.visible = pos.length > 0;
    this.bulbs.count = this.active.length;
  }
  animate(time:number) {
    // All approaches use one of two offsets. Leave the buffers resident
    // until a light changes, the clock jumps or the tile set is rebuilt.
    const phase=lampPhase(time);
    if (this.lastPhase===phase) return;
    this.lastPhase=phase;
    for (let i=0;i<this.active.length;i++) {
      const t = signalPhase(this.active[i],time);
      // Only the translation's Y changes. Facing and lateral offset stay fixed.
      this.bulbs.instanceMatrix.array[16*i+13] = t < 14 ? 4.68 : t < 17 ? 5.1 : 5.52;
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
