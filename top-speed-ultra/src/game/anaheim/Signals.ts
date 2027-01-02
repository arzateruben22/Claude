import { gridPanels, gridPanelMesh, onGrid, paintLimits } from './GridSigns';
import { bannerPanels, paintBanners, type Banner } from './Banners';
import { paintHarborSheet, type Legend } from './HarborPanels';
import { CLOSED_SIGN, paintClosed, roadblockSigns } from './Roadblocks';
import { paintTaproom, taproomSigns } from './Lot57';
import { cantinaSigns, CLAUDINA, courtGuideNames, paintCantina } from './Claudina';
import type { Shine } from './Shine';
import * as THREE from 'three';
import { ownedTexture, ownMade, paintCanvas } from '../render/own-pixels';
import { Path } from '../world/Path';
import { key, Link, StreetGraph } from './StreetGraph';
import type { Batch } from './StreetMesh';
import { isVenueRoad, shownRoad } from '../venue-names';

import { STREETS_CLOSED } from '../streets-open';
import harborSurvey from '../../data/anaheim/harbor-v2.json';

export const STOP = 18;
// All offsets go upstream from a directed path's end. Use one calibration
// for paint, pedestrians, AI and challenges. Keep STOP as the conservative
// minimum setback for approach arrows, divider paint and junction detection.
const offsets=new Map<number,{stop:number;walk:number}>();
if (!STREETS_CLOSED) for (const {arms} of harborSurvey.junctions) for (const a of arms) offsets.set(a.pathId,a);
export const stopBack = (p:Path)=>offsets.get(p.id)?.stop ?? STOP;
export const walkBack = (p:Path)=>offsets.get(p.id)?.walk ?? 14.5;

export const signalPhase = (h:number, time:number) => (time + (Math.abs(Math.sin(h)) > 0.71 ? 18 : 0)) % 36;
const aspect=(phase:number)=>phase<14 ? 0 : phase<17 ? 1 : 2;
export const lampPhase=(time:number)=>3*aspect(signalPhase(0,time))+aspect(signalPhase(Math.PI/2,time));
export const canDrive = (h:number, time:number) => signalPhase(h,time) < 14;
export const redSignal = (h:number, time:number) => aspect(signalPhase(h,time))===2;
interface Mast { s:number; d:number }
interface Crossing {
  left:number; right:number;
  legs:{x:number; z:number; dx:number; dz:number; heading:number; length:number}[];
  length:number;
}
export interface Approach { path:Path; cross:string; phaseHeading:number; stopLeft:number; mast:Mast; walk?:Crossing }

// Only site a signal when its approach streams in. The edge of an ordinary
// lane does not include the flare, or a neighbouring carriageway at a skew
// junction. Put the mast on the sidewalk, keeping the head over its lane.
const masts=new WeakMap<Path,Mast>();
function signalMast(graph:StreetGraph,road:Link,path:Path,back:boolean,wide:boolean) {
  const cached=masts.get(path);
  if(cached) return cached;
  let best=-Infinity, mast={s:path.len-11,d:path.edgeR+1.25};
  // Prefer the normal right-hand curb. A divided crossing may occupy that
  // corner: try the other sidewalk or a little closer to the stop line
  // before reaching across a parallel road on a longer cantilever.
  // At a widened split the sidewalk can start just behind the zebra.
  const last=wide ? STOP-.5 : 15.5;
  const walk=walkBack(path), first=Math.min(11,walk-2.25);
  search: for(const limit of [1.5,12.5]) for(let left=first;left<=last;left+=.5) {
    if (offsets.has(path.id) && Math.abs(walk-left)<2.1) continue;
    const s=path.len-left, edge=road.halfWidth(back ? left : s);
    for(let extra=limit===1.5 ? 0 : 2;extra<=limit;extra+=.5) for(const side of [1,-1]) {
      const d=side*(edge+.65+extra), pt=path.at(s,d);
      let gap=Infinity;
      for(const other of graph.near(pt.x,pt.z)) gap=Math.min(gap,other.gap(pt.x,pt.z,true));
      if(gap>best) { best=gap; mast={s,d}; }
      if(gap>.5) break search;
    }
  }
  masts.set(path,mast);
  return mast;
}

// Use the physical sidewalk for both ends, including the mouth of a taper.
// Where two carriageways share the nose of a median, reach the sidewalk
// along the edge first. Never move the signal clock or the traffic stop line.
const crossings=new WeakMap<Path,Crossing>();
function crossing(graph:StreetGraph,road:Link,p:Path,back:boolean,mast:Mast) {
  const existing=crossings.get(p);
  if (existing) return existing;
  const s=p.len-walkBack(p), pole=p.at(mast.s,mast.d);
  function landing(side:number) {
    let best=-Infinity, point=p.at(s,side*(p.edgeR+1.35)), paint=side*p.edgeR;
    for(let u=s;u>=Math.max(0,s-25);u-=.5) {
      const edge=road.halfWidth(back ? p.len-u : u);
      for(let extra=.75;extra<3;extra+=.5) {
        const q=p.at(u,side*(edge+extra));
        let room=Math.hypot(q.x-pole.x,q.z-pole.z)-.3;
        for(const other of graph.near(q.x,q.z)) room=Math.min(room,other.gap(q.x,q.z,true));
        if(room<=best) continue;
        best=room; point=q;
        paint=side*(u===s ? edge-.6 : p.edgeR);
        if(room>=.45) return {point,paint};
      }
    }
    return {point,paint};
  }
  const a=landing(-1), b=landing(1);
  const points=[a.point,p.at(s,a.paint),p.at(s,b.paint),b.point];
  const walk:Crossing={left:a.paint,right:b.paint,legs:[],length:0};
  for(let j=1;j<points.length;j++) {
    const {x,z}=points[j-1], dx=points[j].x-x, dz=points[j].z-z;
    const length=Math.hypot(dx,dz);
    walk.legs.push({x,z,dx,dz,length,heading:Math.atan2(dx,dz)});
    walk.length+=length;
  }
  crossings.set(p,walk);
  return walk;
}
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
    const observed=graph.observedSignals.has(node);
    if (!observed && joins.every(link=>link.id>=local && link.id<end)) continue;
    const p = road.path(back), h = p.heading(p.len);
    // Collinear splits and lane transitions aren't crossings. A pair of divided roads
    // can share four connectors. Only long approaches get a light, never the short links inside.
    // An OSM control point can confirm an oblique crossing. Preserve the
    // established simulated signal rule where coverage is missing.
    let cross:Link|undefined;
    for(const other of joins){
      if(other===road || isVenueRoad(other.label)) continue;
      const angle=other.path().heading(other.from===node ? 0 : other.path().len)-h;
      if(Math.abs(Math.sin(angle)) <= (observed ? 0.35 : 0.57)) continue;
      if(!cross || (!cross.label && other.label)) cross=other;
    }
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
    const wide=joins.some(link=>link.boulevard);
    const mast=signalMast(graph,road,p,back,wide);
    approaches.push({path:p,cross:cross.label,phaseHeading,stopLeft:road.twoWay ? 0 : p.edgeL,mast,
      walk:wide ? crossing(graph,road,p,back,mast) : undefined});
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
  const p = a.path, {s,d} = a.mast, h = p.heading(s);
  const stop=p.len-stopBack(p), walk=p.len-walkBack(p);
  b.strip(p,stop+0.35,stop+0.72,a.stopLeft,p.edgeR,0.021,0xf4f1e6);
  // Stretch the same number of bars across the flare, with no extra geometry.
  const left=a.walk?.left ?? p.edgeL, right=a.walk?.right ?? p.edgeR;
  const scale=(right-left)/(p.edgeR-p.edgeL);
  for (let d=p.edgeL; d<p.edgeR-0.15; d+=0.96) {
    const u=left+(d-p.edgeL)*scale;
    b.strip(p,walk-1.5,walk+1.5,u,Math.min(u+0.52*scale,right),0.022,0xf0efe7);
  }
  const pole = p.at(s,d), lens = p.at(s,p.edgeR+HEAD);
  b.box(pole.x,2.9,pole.z,0.21,6,0.21,h,0x777e80);
  const lo=Math.min(d-.075,p.edgeR-4.325), hi=Math.max(d+.075,p.edgeR+RIGHT);
  const arm = p.at(s,(lo+hi)/2);
  b.box(arm.x,5.8,arm.z,hi-lo,0.15,0.16,h,0x818b8c);
  b.box(lens.x,5.1,lens.z,0.64,1.52,0.34,h,0x252c2f);
  if (a.cross) {
    const l = p.at(s,p.edgeR+LEFT), r = p.at(s,p.edgeR+RIGHT);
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

// Reserve full-width slots for the main streets, including each direction.
// Pack the remaining captions longest first, using the densest rows last.
// Limits and venue artwork keep their space below these 20 rows.
export function streetSlots(graph:StreetGraph) {
  const names=new Set(graph.ramps.map(r=>r.label+'  ↑'));
  const [local,end]=graph.data.residential;
  for (const [node,joins] of graph.nodes) {
    if (joins.length<3 || (!graph.observedSignals.has(node) && joins.every(r=>r.id>=local && r.id<end))) continue;
    for (const road of joins) if (road.label && !isVenueRoad(road.label)) names.add(road.label);
  }
  const main=(graph.gates.length ? CLOSED_SIGN : []).concat(graph.data.names.filter(onGrid));
  for (const name of main) names.delete(name);
  const labels=main.concat([...names].sort((a,b)=>b.length-a.length));
  const slots=new Map<string,{u:number;v:number;width:number}>();
  for (let row=0, i=0; i<labels.length; row++) {
    const columns=i<main.length ? 4 : Math.max(4,Math.floor((labels.length-i)/(20-row)));
    const width=Math.floor(1024/columns)/1024;
    for (let j=0; j<columns && i<labels.length; j++) {
      slots.set(labels[i++],{u:j*width,v:1-row*40/1024,width});
    }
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
  private readonly grid=new Map<number,ReturnType<typeof gridPanels>>();
  private readonly limits:ReturnType<typeof paintLimits>;
  private readonly atlas: THREE.Texture;
  private sheetReady=false;
  private pendingSheet?:{apps:Map<number,Approach[]>,banners:Map<number,Banner[]>,labels:Legend[],due:number,delay:number};
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly active:number[] = [];
  private lastPhase = -1;

  constructor(private readonly graph:StreetGraph,night={value:0},day:{readonly value:number}={value:0}) {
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
    this.bulbs.setColorAt(0,this.color);       // (coloured from the start: without, another program)
    this.bulbs.renderOrder=1;
    let limits!:ReturnType<typeof paintLimits>;
    this.atlas = ownMade(() => {
    const [canvas, c] = paintCanvas(1024, 1024, false);
    c.fillStyle = '#095d4a'; c.fillRect(0,0,1024,1024);
    for (const [name,{u,v,width}] of this.signs) {
      c.save(); c.translate(1024*u,1024*(1-v)); c.scale(4*width,1);
      if (CLOSED_SIGN.includes(name)) paintClosed(c,name,0,0); else label(c,shownRoad(name),0,0);
      c.restore();
    }
    limits=paintLimits(c,graph.data.speedLimits);
    signalFace(c);
    paintCantina(c);
    paintTaproom(c);
    paintBanners(c);
    return ownedTexture(canvas);
    });
    this.limits = limits; this.atlas.colorSpace = THREE.SRGBColorSpace;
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
      const p = a.path, s = a.mast.s;
      // Tile ownership must match StreetMesh.tile, independent of the mast span.
      const anchor = p.at(p.len-11.24,p.edgeR-2.4);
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
    // Do no roadside placement on the freeway. Share already placed panels
    // across overlapping windows and release them with the outgoing tile.
    for (const id of this.grid.keys()) if (!apps.has(id)) this.grid.delete(id);
    for (const id of apps.keys()) {
      let row=this.grid.get(id);
      if (!row) this.grid.set(id,row=gridPanels(this.graph,id));
      gridPanelMesh(row,this.signs,this.limits,pos,uv);
    }
    if(!STREETS_CLOSED&&!this.sheetReady){
      const retry=this.pendingSheet;
      this.pendingSheet=undefined;
      find: for(const row of banners.values())for(const b of row)if(b.harbor?.legends){
        const labels=b.harbor.legends;
        if(retry)this.pendingSheet={...retry,apps,banners,labels};
        else if(paintHarborSheet(this.atlas,this.limits,labels))this.sheetReady=true;
        else this.pendingSheet={apps,banners,labels,due:performance.now()+250,delay:250};
        break find;
      }
    }
    for(const row of banners.values()) bannerPanels(row,pos,uv,this.sheetReady);
    roadblockSigns(this.graph,id=>apps.has(id),this.signs,pos,uv);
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
    // A phone may temporarily refuse the canvas or use one clear pixel
    // for the atlas. Recover while parked too. Never keep a timer alive.
    const retry=this.pendingSheet;
    if(retry && performance.now()>=retry.due){
      if(paintHarborSheet(this.atlas,this.limits,retry.labels)){
        this.sheetReady=true;this.pendingSheet=undefined;
        this.update(retry.apps,retry.banners);
      }else{
        retry.delay=Math.min(8000,2*retry.delay);
        retry.due=performance.now()+retry.delay;
      }
    }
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
  /** (neon pass 4) the lit lenses within 130 m as lamps in the wet street's mirror, from slot n; the next free slot */
  reflect(S:Shine, x:number, z:number, n:number) {
    const M = this.bulbs.instanceMatrix.array, C = this.bulbs.instanceColor?.array;
    if (C) for (let i = 0; i < this.active.length && n < 96; i++) {
      const px = M[16 * i + 12], pz = M[16 * i + 14];
      if ((px - x) ** 2 + (pz - z) ** 2 > 16900) continue;
      S.lamp(n++, px, M[16 * i + 13], pz, M[16 * i] * 0.24, M[16 * i + 2] * 0.24, 0.24, C[3 * i] * 255, C[3 * i + 1] * 255, C[3 * i + 2] * 255);
    }
    return n;
  }
  dispose() {
    this.bulbs.geometry.dispose(); this.bulbs.dispose();
    (this.bulbs.material as THREE.Material).dispose();
    this.pendingSheet=undefined;
    this.plates.geometry.dispose(); this.plates.material.dispose(); this.atlas.dispose();
  }
}
