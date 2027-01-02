// Derived from control/gfx/onfoot-animation-2026-12-07/scripts/studio.
import * as THREE from 'three';
import { buildPerson } from '../../../src/onfoot/people';
import type { Person } from '../../../src/onfoot/people';
import { castPerson, CROWD_CAST } from '../../../src/onfoot/cast';
import type { CastId } from '../../../src/onfoot/cast';
import { facesReady } from '../../../src/onfoot/blocky';
import { Player, STEP } from '../../../src/onfoot/lot57/player';
import { ClipLayer } from '../../../src/onfoot/engine/sim/clips';
import type { ClipName } from '../../../src/onfoot/engine/sim/clips';
import * as DRIVE from '../../../control/gfx/onfoot-animation-2026-12-07/scripts/studio/drive';
import { CLIP_SECONDS } from '../../../src/onfoot/engine/sim/clips';
import { strideStep } from '../../../src/onfoot/engine/stride';
import { STOOL_TREAD } from '../../../src/onfoot/people/furniture';
import { GLASS, Holding } from '../../../src/onfoot/engine/hold-pose';
import { gripAt } from '../../../src/onfoot/blocky/grip';
import {touchSkin,value} from './touch';
import { meet, PALM_TURN } from '../../../src/onfoot/people/meeting';
import { signals, type Signal } from '../../../src/onfoot/people/gesture';
import { CASE_CAST } from '../../../src/onfoot/cast';
import { guestPerson } from '../../../src/onfoot/guests/guest';
import { NAME_INFO } from '../../../src/onfoot/guests/names';
import { BONES } from '../../../src/onfoot/people/body';
const el=(id:string)=>document.getElementById(id) as HTMLInputElement;
const cast=[...CROWD_CAST,...CASE_CAST].filter(a=>a.id!=='chadaline');
const guest=[...NAME_INFO.keys()];
const watch=new URLSearchParams(location.search);
// The optional thumb pad feeds the same player controller with
// pointer input. It owns its animation loop just like frame capture.
const handheld=document.body.hasAttribute('data-thumbpad');
const filming=handheld||watch.has('capture');
let move='walk', layout='pair', diagram=false, contacts=false, pace=1.25, run=true, spin=0;
type Contact = 'handshake'|'high-five'|'hug'|'fist-bump';
let pair: { person:Person; bones:THREE.Bone[]; both:[ReturnType<typeof touchSkin>,ReturnType<typeof touchSkin>]; action:Contact }|null=null;


const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcdd4d8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 6, 4); scene.add(key);

// the ruled floor
let reviewFloor:THREE.Mesh;
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#b5b4ae'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#848b8e'; g.lineWidth = 2;
  for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(i * 51.2, 0); g.lineTo(i * 51.2, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 51.2); g.lineTo(512, i * 51.2); g.stroke(); }
  g.strokeStyle = '#495b61'; g.lineWidth = 5; g.strokeRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(80, 80); tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  reviewFloor=floor;
}
const props = new THREE.Group(); scene.add(props);
const glassMat=new THREE.MeshPhongMaterial({color:0x589ab3,shininess:70,specular:0xd2f1ff});
let glass: THREE.Mesh|null=null;
let holding: Holding|null=null;
const propMat = new THREE.MeshLambertMaterial({ color: 0x6a4a34 }), propMat2 = new THREE.MeshLambertMaterial({ color: 0x3f4a55 });

type Mode = 'player' | 'crowd';
interface Seat { id: number; x: number; z: number; y: number; face: number; kind: string; at: string; ax: number; az: number }
interface Npc { x: number; y: number; z: number; heading: number; path: [number, number][] | null; pi: number; speedK: number; seat: Seat | null; goalSeat: Seat | null; talk: boolean }

const grid = {
  x0: -200, z0: -200, nx: 800, nz: 800, region: new Uint8Array(640000).fill(1),
  ix(x: number) { return Math.floor((x + 200) / 0.5); }, iz(z: number) { return Math.floor((z + 200) / 0.5); },
  height() { return 0; }, isFree() { return true; }, nearestFree(x: number, z: number) { return [x, z]; },
  path(ax: number, az: number, bx: number, bz: number) { return [[ax, az], [bx, bz]]; },
};
const set = { query() { return []; }, clearance() { return 9; }, ray() { return 1; } };

let person: Person | null = null, mode: Mode = 'player';
let player = new Player(set as never, grid as never, () => false);
let npc: Npc = { x: 0, y: 0, z: 0, heading: 0, path: null, pi: 0, speedK: 1, seat: null, goalSeat: null, talk: false };
const clips = new ClipLayer();
let stick = { x: 0, y: 0, run: false }, acc = 0, T = 0, who = 'mateo-reyes';
let camYaw0 = 0, elevation = 1.33, follow = true;
const camAt = new THREE.Vector3();
let foot: { bone: THREE.Bone; heel: THREE.Vector3; ball: THREE.Vector3 }[] = [];
let mesh: THREE.SkinnedMesh | null = null, lowVerts: number[] = [], footVerts: number[] = [];
const bone = (n: string) => (mesh!.skeleton.getBoneByName(n) as THREE.Bone);


const cams = [0,1,2,3].map(()=>new THREE.PerspectiveCamera(16,1,.03,100));
let W=handheld?800:+(watch.get('w')||360), H=handheld?480:+(watch.get('h')||480);
const views: Record<string,number[]>={front:[0],side:[1],back:[2],top:[3],pair:[0,1],all:[0,1,2,3]};
const nodes=new THREE.BufferGeometry(), bonesPos=new THREE.BufferAttribute(new Float32Array(26*6),3);
nodes.setAttribute('position',bonesPos);
const joints=new THREE.LineSegments(nodes,new THREE.LineBasicMaterial({color:0x12f5d3,depthTest:false,transparent:true}));
joints.frustumCulled=false; joints.renderOrder=1000;scene.add(joints);
const markers=[0,1].map(i=>{
  const m=new THREE.Mesh(new THREE.RingGeometry(.068,.089,30),new THREE.MeshBasicMaterial({color:i?0xf77b30:0x00c4b1,side:THREE.DoubleSide,depthTest:false,transparent:true}));
  m.rotation.x=-Math.PI/2;m.renderOrder=900;scene.add(m);return m;
});
// Give each loaded foot a soft floor contact even in the low-angle
// handheld view. Only the review page creates this texture and geometry.
const prints=handheld?(()=>{
  const cv=document.createElement('canvas');cv.width=cv.height=96;
  const g=cv.getContext('2d')!,fade=g.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'rgba(18,25,34,.64)');fade.addColorStop(.48,'rgba(18,25,34,.35)');
  fade.addColorStop(1,'rgba(18,25,34,0)');g.fillStyle=fade;g.fillRect(0,0,96,96);
  const map=new THREE.CanvasTexture(cv),plane=new THREE.PlaneGeometry(1,1);
  plane.rotateX(-Math.PI/2);
  return [0,1].map(()=>{
    const m=new THREE.Mesh(plane,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    scene.add(m);return m;
  });
})():null;
function draw(){
  const list=views[layout], cols=Math.min(list.length,2), rows=list.length/cols;
  if(canvas.width!==cols*W||canvas.height!==rows*H) renderer.setSize(cols*W,rows*H,false);
  if(follow && person) {
    bone('root').getWorldPosition(camAt); camAt.y=0;
    if(pair)camAt.lerp(pair.person.group.position,.5);
  }
  // One metre is one whole grid tile. Keep its phase fixed under the
  // feet without resetting the player on a long walk or run.
  if(handheld)reviewFloor.position.set(Math.round(camAt.x),0,Math.round(camAt.z));
  joints.visible=diagram;
  if(diagram){
    let j=0;
    for(const n of BONES) {
      const part=bone(n);if(!part?.parent)continue;
      part.getWorldPosition(_v);bonesPos.setXYZ(j++,_v.x,_v.y,_v.z);
      part.parent.getWorldPosition(_v);bonesPos.setXYZ(j++,_v.x,_v.y,_v.z);
    }
    nodes.setDrawRange(0,j);bonesPos.needsUpdate=true;
  }
  for(let i=0;i<2;i++){
    if(prints){
      const f=foot[i],m=prints[i];
      f.bone.localToWorld(_a.copy(f.heel));f.bone.localToWorld(_b.copy(f.ball));
      const lift=Math.min(1,Math.max(0,Math.min(_a.y,_b.y)*5));
      m.position.set((_a.x+_b.x)*.5,.002,(_a.z+_b.z)*.5);
      m.rotation.y=Math.atan2(_b.x-_a.x,_b.z-_a.z);
      m.scale.set(.44+.2*lift,1,.65+.2*lift);
      m.material.opacity=.85-.66*lift;
    }
    const m=markers[i];m.visible=false;if(!contacts) continue;
    const f=foot[i];f.bone.localToWorld(_a.copy(f.heel));f.bone.localToWorld(_b.copy(f.ball));
    const lower=_a.y<_b.y?_a:_b; m.visible=lower.y<.019; m.position.set(lower.x,.006,lower.z);
  }
  renderer.setScissorTest(true);
  for (let i=0;i<list.length;i++) {
    const view=list[i], c=cams[view];
    // For a two-person handshake a straight front camera sees only one
    // person's back. Keep explicit views exact and offset the dual view.
    const yaw=pair&&layout==='pair'?(view===0?1.06:-1.51):[0,-Math.PI/2,Math.PI,0][view];
    const a=camYaw0+yaw,d=move==='speak'?3.8:9.7;
    c.up.set(0,view===3?0:1,view===3?-1:0);
    if(view===3) c.position.set(camAt.x,d,camAt.z);
    else c.position.set(camAt.x+Math.sin(a)*d,elevation,camAt.z+Math.cos(a)*d);
    c.lookAt(camAt.x,move==='speak'?1.48:.99,camAt.z); c.aspect=W/H;c.updateProjectionMatrix();
    const x=(i%cols)*W,y=(rows-1-Math.floor(i/cols))*H;
    renderer.setViewport(x,y,W,H);renderer.setScissor(x,y,W,H);
    renderer.render(scene,c);
  }
}

function measure() {
  // the feet's sole points, from the rest pose's foot vertices (the lowest, the rearmost, the ball)
  const m = mesh!, g = m.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const names = m.skeleton.bones.map((b) => b.name);
  foot = []; lowVerts = []; footVerts = [];
  for (const sd of ['L', 'R']) {
    const want = [names.indexOf('foot' + sd), names.indexOf('toe' + sd)];
    let y0 = 9, z0 = 9, z1 = -9, x = 0, n = 0;
    for (let i = 0; i < pos.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (want.includes(value(si,i,k))) w += value(sw,i,k);
      if (w < 0.6) continue;
      footVerts.push(i);
      y0 = Math.min(y0, pos.getY(i)); z0 = Math.min(z0, pos.getZ(i)); z1 = Math.max(z1, pos.getZ(i)); x += pos.getX(i); n++;
    }
    x /= Math.max(1, n);
    const b = bone('foot' + sd), J = person!.rig.joints[names.indexOf('foot' + sd)];
    foot.push({ bone: b, heel: new THREE.Vector3(x - J[0], y0 - J[1], z0 + 0.015 - J[2]), ball: new THREE.Vector3(x - J[0], y0 - J[1], z0 + (z1 - z0) * 0.72 - J[2]) });
  }
  const seatBones = ['hips', 'thighL', 'thighR'].map((n2) => names.indexOf(n2));
  for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (seatBones.includes(value(si,i,k))) w += value(sw,i,k); if (w > 0.6) lowVerts.push(i); }
}

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const r4 = (x: number) => +x.toFixed(4);
const hooks = {
  ready: false, STEP,
  cast: CROWD_CAST.map((c) => c.id),
  /** a fresh figure standing at the origin facing +z */
  reset(o: { who?: string; mode?: Mode; lod?: 0 | 1 | 2; seed?: number } = {}) {
    if(pair){scene.remove(pair.person.group);pair.person.dispose();pair=null}
    if (person) { scene.remove(person.group); person.dispose(); clips.forget(person); }
    who = o.who ?? who; mode = o.mode ?? 'player';
    const opts = who.startsWith('guest:') ? guestPerson({name:who.slice(6),take:o.seed??2,venue:'lot'}) : castPerson(who as CastId,o.seed);
    person = buildPerson({ ...opts, lod: o.lod ?? 1 });
    scene.add(person.group);
    // On the Mesa review machine a constant white atlas UV under anisotropic
    // filtering produces black noise on solid cloth. Limit it in capture only.
    if(filming)person.group.traverse(n=>{
      const m=(n as THREE.Mesh).material as THREE.MeshStandardMaterial|undefined;
      if(m?.map&&m.map.anisotropy>1){m.map.anisotropy=1;m.map.needsUpdate=true}
    });
    mesh = null; person.group.traverse((m) => { if (!mesh && (m as THREE.SkinnedMesh).isSkinnedMesh && m.visible && m.parent!.visible) mesh = m as THREE.SkinnedMesh; });
    player = new Player(set as never, grid as never, () => false);
    player.view = 'third'; player.place(0, 0);
    npc = { x: 0, y: 0, z: 0, heading: 0, path: null, pi: 0, speedK: 1, seat: null, goalSeat: null, talk: false };
    stick = { x: 0, y: 0, run: false }; acc = 0; T = 0; camYaw0 = 0; elevation = 1.33; follow = true;
    for(const m of props.children)(m as THREE.Mesh).geometry.dispose();
    props.clear();
    glass=null;holding=null;
    DRIVE.reset?.();
    measure();
    hooks.tick(0,false);
    return { who, mode, H: person.rig.H, leg: r4(person.rig.joints[18][1] - person.rig.joints[20][1]), hipY: r4(person.rig.joints[18][1]), ankleY: r4(person.rig.joints[20][1]) };
  },
  /** set the inputs: the stick (player), the look, a tap-to-go point or seat, a crowd path, a clip */
  cmd(o: { stick?: [number, number]; run?: boolean; yaw?: number; goTo?: [number, number]; seat?: Seat; sit?: Seat; stand?: boolean; path?: [number, number][]; speedK?: number; clip?: ClipName | null; clipUpper?: boolean; play?: string; talk?: boolean; follow?: boolean; camYaw?: number; elevation?: number; camAt?: [number, number]; lookAt?: [number, number, number] | null }) {
    if (o.stick) { stick.x = o.stick[0]; stick.y = o.stick[1]; }
    if (o.run !== undefined) stick.run = o.run;
    if (o.yaw !== undefined) player.yaw = o.yaw;
    if (o.follow !== undefined) follow = o.follow;
    if (o.camYaw !== undefined) camYaw0 = o.camYaw;
    if (o.elevation !== undefined) elevation=o.elevation;
    if (o.camAt) { follow = false; camAt.set(o.camAt[0], 0, o.camAt[1]); }
    if (o.lookAt !== undefined) person!.lookAt(o.lookAt ? new THREE.Vector3(...o.lookAt) : null);
    if (mode === 'player') {
      if (o.goTo) player.goTo(o.goTo[0], o.goTo[1]);
      if (o.seat) player.goTo(o.seat.ax, o.seat.az, { seat: o.seat as never });
      if (o.sit) player.sit(o.sit as never);
      if (o.stand) player.stand();
    } else {
      if (o.path) { npc.path = o.path; npc.pi = 0; npc.seat = null; npc.goalSeat = null; }
      if (o.seat) { npc.path = [[o.seat.ax, o.seat.az]]; npc.pi = 0; npc.goalSeat = o.seat; npc.seat = null; }
      if (o.sit) DRIVE.npcSeat(npc, o.sit);
      if (o.stand && npc.seat) DRIVE.npcStand(npc);
      if (o.speedK !== undefined) npc.speedK = o.speedK;
      if (o.talk !== undefined) npc.talk = o.talk;
    }
    if (o.clip !== undefined) { if (o.clip) clips.play(person!, o.clip, { upper: !!o.clipUpper }); else clips.stop(person!); }
    return true;
  },
  /** a seat's prop: a block whose top is the seat's height (and a table or counter in front when asked) */
  prop(o: { x: number; z: number; w: number; d: number; y: number; h?: number; alt?: boolean }) {
    const h = o.h ?? o.y, m = new THREE.Mesh(new THREE.BoxGeometry(o.w, h, o.d), o.alt ? propMat2 : propMat);
    m.position.set(o.x, o.y - h / 2, o.z); props.add(m); return props.children.length;
  },
  /** one frame of dt seconds: the sim's fixed steps, then the body's update, as a page's frame runs them */
  tick(dt: number, render = true) {
    T += dt;
    const p = person!;
    if (mode === 'player') {
      acc += dt; let n = 0;
      while (acc >= STEP - 1e-9 && n < 6) { player.step(stick); acc -= STEP; n++; }
      DRIVE.avatar(p, player as never, dt);
    } else {

      if(move==='pace'){ npc.z+=pace*dt; }
      if(npc.path && strideStep(npc as Npc & {pace:number},npc.path,pace,dt,()=>true)) npc.path=null;
      p.group.position.set(npc.x,npc.y,npc.z); p.group.rotation.y=npc.heading;
      p.group.userData.floor=0;
      p.group.userData.seatKind=npc.seat?.kind;
      const direct=['laugh','counter','turn'].includes(move);
      if(move==='turn'){spin=sm((T-.45)/.85)*Math.PI*.8;p.group.rotation.y=spin}
      p.play(npc.path||move==='pace'?'walk':npc.seat?'sit':npc.talk?'talk':direct?move as 'laugh'|'turn'|'counter':'idle');
      p.update(dt);
      clips.apply(p,dt);
      p.settle?.();
    }
    if (mode === 'player') clips.apply(p, dt);
    if(holding) {
      holding.step(p,dt,!!glass,move==='eat',clips);
      if(glass) {
        const h=bone('handR');
        h.updateWorldMatrix(true,false);
        if(!gripAt(h,'cup',GLASS.r,glass.position)) {
          glass.position.copy(bone('fingR').position).multiplyScalar(.55).applyMatrix4(h.matrixWorld);
        }
        glass.quaternion.copy(holding.lean);
      }
    }
    if(pair){
      pair.person.update(dt);
      meet(mesh!.skeleton.bones,pair.bones,pair.action,T-.25,...pair.both);
      pair.person.group.updateMatrixWorld(true);
    }
    p.group.updateMatrixWorld(true);
    if (render) draw();
    return T;
  },
  /** where things are now (world metres): each foot's ankle, heel and ball; the hips, head and hands; the body */
  // The touch readout only needs a scalar. Avoid a full matrix update,
  // all bone quaternions and two sets of contact samples on every read.
  liveSpeed() { return player.speed; },
  sample() {
    const p = person!;
    p.group.updateMatrixWorld(true);
    const f = foot.map((ft) => {
      ft.bone.getWorldPosition(_v); ft.bone.localToWorld(_a.copy(ft.heel)); ft.bone.localToWorld(_b.copy(ft.ball));
      return { ankle: [r4(_v.x), r4(_v.y), r4(_v.z)], heel: [r4(_a.x), r4(_a.y), r4(_a.z)], ball: [r4(_b.x), r4(_b.y), r4(_b.z)] };
    });
    const w = (n: string) => { bone(n).getWorldPosition(_v); return [r4(_v.x), r4(_v.y), r4(_v.z)]; };
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const yawOf = (n: string) => { bone(n).getWorldQuaternion(q); e.setFromQuaternion(q, 'YXZ'); return r4(e.y); };
    const g = p.group.position;
    const quat=BONES.map(n=>bone(n).quaternion.toArray().map(r4));
    return {
      quat, shoulderL:w('armL'),shoulderR:w('armR'),elbowL:w('foreL'),elbowR:w('foreR'),thighL:w('thighL'),thighR:w('thighR'),
      elevation, orbit: camYaw0, t: r4(T), pos: [r4(g.x), r4(g.y), r4(g.z)], heading: r4(p.group.rotation.y),
      speed: r4(mode === 'player' ? player.speed : npc.path ? 1.25 * npc.speedK : 0),
      sitting: mode === 'player' ? !!player.seat : !!npc.seat, moving: mode === 'player' ? !!player.path : !!npc.path,
      footL: f[0], footR: f[1], hips: w('hips'), head: w('head'), chest: w('chest'), handL: w('handL'), handR: w('handR'), kneeL: w('shinL'), kneeR: w('shinR'),
      yaw: { hips: yawOf('hips'), chest: yawOf('chest'), head: yawOf('head') },
    };
  },
  /** Studio audit only. Project the actual weighted hand and clothed torso
   * vertices onto the line between the two people. A positive gap along
   * that line proves clearance. Overlap requires further inspection. */
  pairSections() {
    if(!pair||!person)return null;
    const axis=pair.person.group.position.clone().sub(person.group.position).normalize();
    const normal=axis.clone();
    if(pair.action==='handshake') normal.applyAxisAngle(new THREE.Vector3(0,1,0),PALM_TURN);
    const origin=person.group.position.clone().lerp(pair.person.group.position,.5);
    const point=new THREE.Vector3();
    function skin(p:Person,touch:THREE.Vector3[],faces:THREE.Triangle[]) {
      const ranges={plane:[Infinity,-Infinity],sole:[Infinity,Infinity],body:[Infinity,-Infinity,0],right:[Infinity,-Infinity,0],left:[Infinity,-Infinity,0]};
      p.group.updateMatrixWorld(true);
      p.group.traverseVisible(o=>{
        const m=o as THREE.SkinnedMesh;if(!m.isSkinnedMesh)return;
        m.skeleton.update();
        const attrs=m.geometry.attributes, si=attrs.skinIndex, sw=attrs.skinWeight;
        if(!si||!sw)return;
        const patch=new Map<number,THREE.Vector3>();
        const regions=m.skeleton.bones.map(n=>{
          if(/^(foot|toe)L$/.test(n.name))return 1;
          if(/^(foot|toe)R$/.test(n.name))return 2;
          if(/^(hips|spine|chest|neck)$/.test(n.name))return ranges.body;
          if(/^(hand|fing|thumb|index|middle|ring|little)[0-2]?R$/.test(n.name))return ranges.right;
          if(/^(hand|fing|thumb|index|middle|ring|little)[0-2]?L$/.test(n.name))return ranges.left;
          return null;
        });
        for(let i=0;i<si.count;i++){
          let at=0;
          for(let j=1;j<4;j++)if(value(sw,i,j)>value(sw,i,at))at=j;
          const r=regions[value(si,i,at)];
          if(!r)continue;
          m.getVertexPosition(i,point);
          point.applyMatrix4(m.matrixWorld);
          if(typeof r==='number'){
            ranges.sole[r-1]=Math.min(ranges.sole[r-1],point.y);
            continue;
          }
          const z=point.sub(origin).dot(axis);
          if(r===ranges.right){
            const v=point.clone();
            const h=point.dot(normal);
            ranges.plane[0]=Math.min(ranges.plane[0],h);
            ranges.plane[1]=Math.max(ranges.plane[1],h);
            if(Math.abs(h)<.035)touch.push(v);
            patch.set(i,v);
          }
          r[0]=Math.min(r[0],z);r[1]=Math.max(r[1],z);r[2]++;
        }
        const index=m.geometry.index;
        const count=index?.count??si.count;
        for(let j=0;j+2<count;j+=3){
          const a=patch.get(index?index.getX(j):j);
          if(!a)continue;
          const b=patch.get(index?index.getX(j+1):j+1);
          const c=patch.get(index?index.getX(j+2):j+2);
          if(b&&c&&Math.min(Math.abs(a.dot(normal)),Math.abs(b.dot(normal)),Math.abs(c.dot(normal)))<.035)faces.push(new THREE.Triangle(a,b,c));
        }
      });
      return ranges;
    }
    const first:THREE.Vector3[]=[],second:THREE.Vector3[]=[];
    const one:THREE.Triangle[]=[],two:THREE.Triangle[]=[];
    const a=skin(person,first,one),b=skin(pair.person,second,two);
    // The nearest corner can be a long way from the middle of a flat
    // palm. Check each vertex against the opposing triangle surface.
    let nearest=Infinity;
    for(const u of first)for(const v of two)nearest=Math.min(nearest,u.distanceTo(v.closestPointToPoint(u,point)));
    for(const u of second)for(const v of one)nearest=Math.min(nearest,u.distanceTo(v.closestPointToPoint(u,point)));
    return {a,b,nearest,t:T,firstToTorso:b.body[0]-a.right[1],secondToTorso:b.right[0]-a.body[1],palmGap:b.plane[0]-a.plane[1]};
  },
  /** the lowest point of the seat of the body (hips and thighs) inside a box over the seat, and of the feet (skinned) */
  contact(o: { x: number; z: number; r: number }) {
    const m = mesh!; m.skeleton.update(); let seat = 9, feet = 9;
    for (const i of lowVerts) { m.getVertexPosition(i, _v); _v.applyMatrix4(m.matrixWorld); if (Math.hypot(_v.x - o.x, _v.z - o.z) < o.r) seat = Math.min(seat, _v.y); }
    for (const i of footVerts) { m.getVertexPosition(i, _v); _v.applyMatrix4(m.matrixWorld); feet = Math.min(feet, _v.y); }
    return { seatLow: r4(seat), feetLow: r4(feet) };
  },
  /** every skinned vertex inside a box (world): how many, for limbs through furniture */
  inside(o: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }) {
    const m = mesh!; m.skeleton.update(); let n = 0, deep = 0; const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, _v); _v.applyMatrix4(m.matrixWorld);
      if (_v.x > o.x0 && _v.x < o.x1 && _v.y > o.y0 && _v.y < o.y1 && _v.z > o.z0 && _v.z < o.z1) { n++; deep = Math.max(deep, Math.min(_v.x - o.x0, o.x1 - _v.x, _v.y - o.y0, o.y1 - _v.y, _v.z - o.z0, o.z1 - _v.z)); }
    }
    return { verts: n, deep: r4(deep) };
  },
  draw() { draw(); return true; },
};

function sm(x:number){const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
const actions=['idle','walk','jog','recover','stop','turn','corner','back','side','rain','pace',...signals,'talk','speak','listen','laugh','counter','sit','stool','rise',...Object.keys(CLIP_SECONDS)];
const acts=new Set(['walk','jog','recover','stop','back','side','rain']);
let sceneLength=4, start=false, end=false;
const stool={id:1,x:0,y:.78,z:-.55,face:0,kind:'stool',at:'studio',ax:0,az:0};
const seat={...stool,y:.47,kind:'bench'};
function setup(id:string,action:string,view='pair',lod:0|1|2=1) {
  move=action;layout=view;
  if(!actions.includes(action)||!views[view])throw Error(action+' / '+view);
  start=end=false;
  sceneLength=move==='recover'?16:move==='idle'?22:move==='sit'||move==='stool'?5.5:4;
  const meta=hooks.reset({who:id,mode:acts.has(move)?'player':'crowd',lod});
  Object.assign(npc,{pace:0});
  if(move==='handshake'||move==='high-five'||move==='hug'||move==='fist-bump') {
    const other=buildPerson({...castPerson(id==='leila-farahani'?'danny-tran':'leila-farahani'),lod});
    const bones=BONES.map(k=>other.group.getObjectByName(k) as THREE.Bone);
    other.group.position.z=move==='hug'?.58:.74;other.group.rotation.y=Math.PI;
    for(let i=0;i<50;i++)other.update(1/60);
    scene.add(other.group);
    pair={person:other,bones,action:move,both:[touchSkin(person!),touchSkin(other)]};
  }
  if(move==='drink'||move==='eat'){
    holding=new Holding();
    if(move==='drink'){
      glass=new THREE.Mesh(new THREE.CylinderGeometry(GLASS.r,GLASS.r*.91,GLASS.grip+GLASS.rim,24),glassMat);
      props.add(glass);
    }
  }
  if(['sit','stool','rise'].includes(move)){
    const s=move==='stool'?stool:seat;
    hooks.prop({...s,w:s===stool?.4:1.2,d:.42,h:.07});
    if(s===stool){
      hooks.prop({x:0,z:s.z,w:.074,d:.074,y:s.y-.07,alt:true});
      hooks.prop({x:0,z:s.z+.13,w:.4,d:.30,y:STOOL_TREAD,h:.025,alt:true});
    } else for(const x of [-.47,.47])hooks.prop({x,z:s.z,w:.075,d:.36,y:s.y-.07,alt:true});
    if(move==='rise'){hooks.cmd({sit:seat});for(let i=0;i<144;i++)hooks.tick(1/60,false);T=0}
  }
  return meta;
}
function advance(dt:number,render=true){
  if(!start && T>=.25-1e-6){
    start=true;
    const run=move==='jog'||move==='recover';
    if(move==='rain')person!.group.userData.raining=true;
    if(acts.has(move))hooks.cmd({stick:move==='side'?[.8,0]:[0,run?1:move==='back'?-.78:.78],run});
    if(move==='talk'||move==='speak'){hooks.cmd({talk:true});person!.say('Hey, ready for another drive?',2.5)}
    if(signals.includes(move as Signal)){
      if(pair){
        person!.lookAt(pair.person.eyes());
        pair.person.lookAt(person!.eyes());
        pair.person.gesture?.(pair.action);
      }else person!.lookAt(new THREE.Vector3(.55,1.52,2.2));
      person!.gesture?.(move as Signal);
    }
    if(move==='listen'){person!.lookAt(new THREE.Vector3(.72,1.54,1.96));person!.hear?.(2.5)}
    if(move==='corner')hooks.cmd({path:[[0,1.7],[2,1.7],[3.2,2.4]]});
    if(move==='sit'||move==='stool')hooks.cmd({sit:move==='sit'?seat:stool});
    if(move==='rise')hooks.cmd({stand:true});
    if(Object.prototype.hasOwnProperty.call(CLIP_SECONDS,move)) clips.play(person!,move as ClipName,{jump:['cheer','party'].includes(move)?.07:0});
  }
  if(!end && T>=(move==='recover'?8.35:move==='stop'?1.15:(move==='talk'||move==='speak')?2.75:move==='sit'||move==='stool'?3.1:3.35)-1e-6){
    end=true;
    if(move==='rain')person!.group.userData.raining=false;
    if(acts.has(move))hooks.cmd({stick:[0,0],run:false});
    if(move==='talk'||move==='speak')hooks.cmd({talk:false});
    if(move==='sit'||move==='stool')hooks.cmd({stand:true});
  }
  return hooks.tick(dt,render);
}
const studio={...hooks,setup,advance,actions,people:cast.map(a=>[a.id,a.first]),show(v:string,skeleton=false,marks=false){
  layout=v;diagram=skeleton;contacts=marks;draw();
},pace(v:number){pace=v},names:BONES};
Object.assign(window,{__studio:studio});
function options(id:string,items:string[][]){const menu=document.querySelector<HTMLSelectElement>('#'+id)!;
  for(const [value,title] of items)menu.add(new Option(title,value))}
options('who',[...studio.people,...guest.map(n=>['guest:'+n,n+' · guest'])]);
options('move',actions.map(a=>[a,a==='pace'?'Free speed':a==='rise'?'Stand up':a[0].toUpperCase()+a.slice(1).replace(/-/g,' ')]));
el('move').value='walk';
let last=0, pending=0;
function begin() {
  pending=last=0;
  setup(el('who').value,el('move').value,el('angle').value);
  draw();status();
}
function status(){el('meter').textContent=T.toFixed(2)+' s   /   '+el('rate').value+' fps   /   '+(contacts?'Green left · orange right · within 1.9 cm of floor':'10 cm squares');
  el('paceVal').textContent=pace.toFixed(2)+' m/s';
  el('play').textContent=run?'Pause':'Play'}
function loop(t:number){
  if(last&&run){
    pending+=Math.min((t-last)*.001,.1)*Number(el('speed').value);
    const dt=1/Number(el('rate').value);
    if(pending>=dt){
      while(pending>=dt){advance(dt,false);pending-=dt}
      if(T>=sceneLength)begin();else {draw();status()}
    }
  }
  last=t;requestAnimationFrame(loop);
}
// Construct the atlas before awaiting its async image uploads.
hooks.reset({who:'mateo-reyes'});
facesReady().then(()=>{
  if(filming){studio.ready=true;return}
  for(const id of ['who','move'])el(id).onchange=begin;
  el('reset').onclick=begin;el('angle').onchange=()=>{layout=el('angle').value;draw()};
  el('pace').oninput=()=>{pace=Number(el('pace').value);if(!['corner','pace'].includes(move)){el('move').value='pace';begin()}status()};
  el('step').onclick=()=>{run=false;advance(1/Number(el('rate').value));status()};
  el('play').onclick=()=>{run=!run;status()};
  for(const id of ['bones','marks'])el(id).onclick=()=>{
    const value=el(id).getAttribute('aria-pressed')!=='true';
    if(id==='bones')diagram=value;else contacts=value;
    el(id).setAttribute('aria-pressed',String(value));draw();status();
  };
  begin();studio.ready=true;requestAnimationFrame(loop);
}).catch(err=>{el('meter').textContent=String(err);console.error(err);throw err});
