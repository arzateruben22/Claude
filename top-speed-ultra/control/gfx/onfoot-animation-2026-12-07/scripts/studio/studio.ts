// The on-foot motion studio (the animation pass's audit and proof tool; not part of the game). One figure from the
// cast on a ruled floor (lines every 0.25 m, bold every metre), driven the way the venues drive it, stepped a frame at
// a time from Playwright and drawn from three cameras at once (side, front, three-quarter) that follow the figure.
//   player: the game's own Player (lot57/player.ts) on an open floor, and the avatar's update as the venues' pages
//           run it (lot57 main.ts and sportsbar/main.ts updateAvatar)
//   crowd:  a guest as the bar's crowd moves one (sportsbar/crowd.ts stepNpc, placeAt, drawBodies)
// Hooks: window.__studio (reset, cmd, tick, sample, sit and contact measures).
import * as THREE from 'three';
import { buildPerson } from '../../../../../src/onfoot/people';
import type { Person } from '../../../../../src/onfoot/people';
import { castPerson, CROWD_CAST } from '../../../../../src/onfoot/cast';
import type { CastId } from '../../../../../src/onfoot/cast';
import { facesReady } from '../../../../../src/onfoot/blocky';
import { Player, STEP } from '../../../../../src/onfoot/lot57/player';
import { ClipLayer } from '../../../../../src/onfoot/engine/sim/clips';
import type { ClipName } from '../../../../../src/onfoot/engine/sim/clips';
import * as DRIVE from './drive';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8f959c);
scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 6, 4); scene.add(key);

// the ruled floor
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#c9c6bf'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#8b8880'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke(); }
  g.strokeStyle = '#3b3a37'; g.lineWidth = 5; g.strokeRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(80, 80); tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
}
const props = new THREE.Group(); scene.add(props);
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
let camYaw0 = 0, follow = true;
const camAt = new THREE.Vector3();
let foot: { bone: THREE.Bone; heel: THREE.Vector3; ball: THREE.Vector3 }[] = [];
let mesh: THREE.SkinnedMesh | null = null, lowVerts: number[] = [], footVerts: number[] = [];
const bone = (n: string) => (mesh!.skeleton.getBoneByName(n) as THREE.Bone);

const cams = [0, 1, 2].map(() => new THREE.PerspectiveCamera(16, 1, 0.1, 100));
const W = 300, H = 420;
function draw() {
  renderer.setSize(W * 3, H, false);
  if (follow && person) camAt.set(person.group.position.x, 0, person.group.position.z);
  // side (from the figure's right at the start), front, three-quarter front-left
  const dirs = [camYaw0 - Math.PI / 2, camYaw0, camYaw0 + Math.PI / 4], d = 9.2;
  renderer.setScissorTest(true);
  for (let i = 0; i < 3; i++) {
    const c = cams[i], a = dirs[i];
    c.position.set(camAt.x + Math.sin(a) * d, 1.25, camAt.z + Math.cos(a) * d); c.lookAt(camAt.x, 0.86, camAt.z);
    c.aspect = W / H; c.updateProjectionMatrix();
    renderer.setViewport(i * W, 0, W, H); renderer.setScissor(i * W, 0, W, H);
    renderer.render(scene, c);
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
      let w = 0; for (let k = 0; k < 4; k++) if (want.includes(si.getComponent(i, k))) w += sw.getComponent(i, k);
      if (w < 0.6) continue;
      footVerts.push(i);
      y0 = Math.min(y0, pos.getY(i)); z0 = Math.min(z0, pos.getZ(i)); z1 = Math.max(z1, pos.getZ(i)); x += pos.getX(i); n++;
    }
    x /= Math.max(1, n);
    const b = bone('foot' + sd), J = person!.rig.joints[names.indexOf('foot' + sd)];
    foot.push({ bone: b, heel: new THREE.Vector3(x - J[0], y0 - J[1], z0 + 0.015 - J[2]), ball: new THREE.Vector3(x - J[0], y0 - J[1], z0 + (z1 - z0) * 0.72 - J[2]) });
  }
  const seatBones = ['hips', 'thighL', 'thighR'].map((n2) => names.indexOf(n2));
  for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (seatBones.includes(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.6) lowVerts.push(i); }
}

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const r4 = (x: number) => +x.toFixed(4);
const hooks = {
  ready: false, STEP,
  cast: CROWD_CAST.map((c) => c.id),
  /** a fresh figure standing at the origin facing +z */
  reset(o: { who?: string; mode?: Mode; lod?: 0 | 1 | 2; seed?: number } = {}) {
    if (person) { scene.remove(person.group); person.dispose(); clips.forget(person); }
    who = o.who ?? who; mode = o.mode ?? 'player';
    const opts = castPerson(who as CastId, o.seed);
    person = buildPerson({ ...opts, lod: o.lod ?? 1 });
    scene.add(person.group);
    mesh = null; person.group.traverse((m) => { if (!mesh && (m as THREE.SkinnedMesh).isSkinnedMesh && m.visible && m.parent!.visible) mesh = m as THREE.SkinnedMesh; });
    player = new Player(set as never, grid as never, () => false);
    player.view = 'third'; player.place(0, 0);
    npc = { x: 0, y: 0, z: 0, heading: 0, path: null, pi: 0, speedK: 1, seat: null, goalSeat: null, talk: false };
    stick = { x: 0, y: 0, run: false }; acc = 0; T = 0; camYaw0 = 0; follow = true;
    props.clear();
    DRIVE.reset?.();
    measure();
    hooks.tick(0);
    return { who, mode, H: person.rig.H, leg: r4(person.rig.joints[18][1] - person.rig.joints[20][1]), hipY: r4(person.rig.joints[18][1]), ankleY: r4(person.rig.joints[20][1]) };
  },
  /** set the inputs: the stick (player), the look, a tap-to-go point or seat, a crowd path, a clip */
  cmd(o: { stick?: [number, number]; run?: boolean; yaw?: number; goTo?: [number, number]; seat?: Seat; sit?: Seat; stand?: boolean; path?: [number, number][]; speedK?: number; clip?: ClipName | null; clipUpper?: boolean; play?: string; talk?: boolean; follow?: boolean; camYaw?: number; camAt?: [number, number]; lookAt?: [number, number, number] | null }) {
    if (o.stick) { stick.x = o.stick[0]; stick.y = o.stick[1]; }
    if (o.run !== undefined) stick.run = o.run;
    if (o.yaw !== undefined) player.yaw = o.yaw;
    if (o.follow !== undefined) follow = o.follow;
    if (o.camYaw !== undefined) camYaw0 = o.camYaw;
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
      DRIVE.npcStep(npc, dt);
      DRIVE.npcDraw(p, npc, dt, clips);
    }
    if (mode === 'player') clips.apply(p, dt);
    p.group.updateMatrixWorld(true);
    if (render) draw();
    return T;
  },
  /** where things are now (world metres): each foot's ankle, heel and ball; the hips, head and hands; the body */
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
    return {
      t: r4(T), pos: [r4(g.x), r4(g.y), r4(g.z)], heading: r4(p.group.rotation.y),
      speed: r4(mode === 'player' ? player.speed : npc.path ? 1.25 * npc.speedK : 0),
      sitting: mode === 'player' ? !!player.seat : !!npc.seat, moving: mode === 'player' ? !!player.path : !!npc.path,
      footL: f[0], footR: f[1], hips: w('hips'), head: w('head'), chest: w('chest'), handL: w('handL'), handR: w('handR'), kneeL: w('shinL'), kneeR: w('shinR'),
      yaw: { hips: yawOf('hips'), chest: yawOf('chest'), head: yawOf('head') },
    };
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
declare global { interface Window { __studio: typeof hooks } }
window.__studio = hooks;
facesReady().then(() => { hooks.reset({}); hooks.ready = true; });
