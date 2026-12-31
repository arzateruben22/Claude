// The Schefller, inside: what the page holds (lot57 main.ts makes one). It builds the building in small slices when you
// come near its doors and gives everything back when you walk away; draws only the storey you are on; runs the
// buttons, the lift's panel, the concierge, the cat and the sounds. Where you are is walk.ts; how a room is made and
// lit is room.ts. Nothing is fetched and nothing covers the screen: the doors stay shut until there is a room.
import * as THREE from 'three';
import type { Hud } from '../lot57/hud';
import type { Player } from '../lot57/player';
import type { Seat } from '../lot57/venue';
import type { Collider } from '../lot57/collide';
import { buildPerson, type Person } from '../people';
import { staffPerson } from '../cast';
import { paintAtlas } from './atlas';
import { Cat, CAT_NAME, SPOTS } from './cat';
import { ACCENT, cab, LANDING_WINDOW, liftLeaf, shaft, stairCloser, stairLeaf, stairModule } from './core';
import { BENCH, hall, HALL, HALL_RECTS, neighbours, WINDOW } from './floor';
import { DESK, doorLeaf, frontFrame, lobbyRooms, LOBBY, LOBBY_RECTS, LOBBY_SEATS, LOBBY_SHADES, PANES } from './lobby';
import { footShade, glassMaterial, GLOSS_LAMPS, LEVEL, Room, roomMaterial, shadowMaterial } from './room';
import { inStair, levelY, ROOF_Y, LIFT, STAIR_A, STAIR_B, stairIn, STOREYS, type DrawState, type Level, type LevelId, type Pause, type Stair } from './levels';
import { SCHEFLLER } from './plan';
import { aim, BUDGET, seesDeck, seesDoorway, seesEnd, seesFront, seesLanding } from './states';
import type { Roof } from './roof';
import { compileAhead, drawAhead, firstDraw } from './warm';
import { glassLeaf, LEAF_PANE, stairHead } from './roof/head';
import { DECK, floorAt as deckFloor, LAMPS, wade } from './roof/plan';
import { HouseSound } from './sound';
import { House, inCab } from './walk';

export { openStreet } from './walk';
export type { Level } from './levels';
export type HouseAct = 'Up' | 'Down' | 'Sit' | 'Stand' | 'Pet' | 'Talk' | 'Order' | 'Pick up';
export interface HouseCtx {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; player: Player; hud: Hud;
  /** the street's front doors (openStreet) and what re-reads the street's walls */
  door: Collider; refresh: () => void;
  /** the page's packed world (the shell's panes are in it) */
  meshes: readonly THREE.Mesh[];
  quality: () => 'low' | 'hd' | 'ultra'; people: () => 'phone' | 'high'; reduced: () => boolean; paused: () => boolean; volume: () => number; hour: () => number; daylight: () => number;
  avatar: () => Person | null; hemi: THREE.HemisphereLight | null; sun: THREE.DirectionalLight; toCar: () => void;
  /** Low's look on something new, before it is drawn (lot57/look.ts) */
  wear: (o: THREE.Object3D) => void;
  /** the deck (roof/index.ts) */
  roof: Roof;
  /** a round of Cops & Robbers is on: the front doors stay shut until it is over (the other driver can't follow you in) */
  round: () => boolean;
}
/** what a body shows, mesh by mesh: warmed one a frame, not all of her in one */
const parts = (g: THREE.Object3D) => { const out: THREE.Object3D[] = [], was = g.visible; g.visible = true; g.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) out.push(o); }); g.visible = was; return out; };
/** a far car as a body and a cabin, 20 triangles, the size of the one it stands for */
function boxCar(like: THREE.BufferGeometry) {
  like.computeBoundingBox(); const b = like.boundingBox!, w = b.max.x, H = b.max.y, P: number[] = [], N: number[] = [], C: number[] = [], L = b.max.z - b.min.z;
  const put = (x: number, y0: number, y1: number, z0: number, z1: number, t: number, top: number) => {
    const q = (a: number[], u: number[], c: number[], d: number[], n: number[], k: number) => { P.push(...a, ...u, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) { N.push(...n); C.push(k, k, k); } };
    q([-x, y1, z1], [x, y1, z1], [x, y1, z0], [-x, y1, z0], [0, 1, 0], top); q([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], [1, 0, 0], t); q([-x, y0, z0], [-x, y0, z1], [-x, y1, z1], [-x, y1, z0], [-1, 0, 0], t);
    q([-x, y0, z1], [x, y0, z1], [x, y1, z1], [-x, y1, z1], [0, 0, 1], t); q([x, y0, z0], [-x, y0, z0], [-x, y1, z0], [x, y1, z0], [0, 0, -1], t);
  };
  put(w, 0.2, H * 0.6, b.min.z, b.max.z, 0.9, 1); put(w * 0.84, H * 0.6, H, b.min.z + L * 0.27, b.max.z - L * 0.14, 0.12, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
/** build when you are this near the doors; give it all back beyond the second */
const COME = 48, GO = 66, FADE = [30, 42];
const row = (id: LevelId) => (id === 'L' ? 0 : id === 'R' ? 1 : Number(id));
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** the corner sign's own corner of the front (plan.ts SCHEFLLER.blade), its letters' relief included */
const onBlade = (x: number, z: number) => { const K = SCHEFLLER.blade, m = SCHEFLLER.x0 + K.a; return Math.abs(x - m) < K.thick / 2 + 0.2 && z > SCHEFLLER.z1 - 0.02 && z < SCHEFLLER.z1 + K.out + 0.3; };
interface Fold { mesh: THREE.Mesh; at: number[]; was: number[] }
type RoomMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

interface Built {
  atlas: THREE.Texture; glass: THREE.ShaderMaterial; frontGlass: THREE.ShaderMaterial; under: THREE.InstancedMesh;
  lobby: RoomMesh; front: RoomMesh; frontPanes: THREE.Mesh; doors: { leaf: RoomMesh; pane: THREE.Mesh; hand: number }[];
  hall: RoomMesh; stuff: RoomMesh[]; hallPane: THREE.Mesh; cab: RoomMesh; cabLeaves: RoomMesh[]; landLeaves: RoomMesh[]; shaft: RoomMesh;
  stairs: { tall: THREE.BufferGeometry; a: THREE.BufferGeometry; b: THREE.BufferGeometry }; flights: { s: Stair; k: number; mesh: RoomMesh; pane: THREE.Mesh | null; leaf: RoomMesh }[];
  heads: { s: Stair; mesh: RoomMesh; leaf: RoomMesh; pane: THREE.Mesh; mat: THREE.ShaderMaterial }[]; closeL: RoomMesh; close2: RoomMesh; shade: THREE.Mesh; cat: Cat; host: Person; spots: [number, number][]; tris: Record<string, number>;
}

export class Schefller {
  readonly house: House; readonly root = new THREE.Group(); readonly sound = new HouseSound();
  private built: Built | null = null; private work: Generator<Pause> | null = null; private shell: Fold[] = []; private bay: Fold[] = []; private bayOpen = false;
  private panel: HTMLElement; private sign!: HTMLElement; private keys = (e: KeyboardEvent) => { const k = e.key.toUpperCase(); if (!e.repeat && this.house.inLift && (k === 'L' || k === '1' || /^[2-5R]$/.test(k))) this.press(k === '1' ? 'L' : k as LevelId); };
  private sayT = 0; private lineI = 0; private hidden: THREE.Object3D[] = []; private hemi = 1; private clock = 0; private visit = 0; private path: THREE.Mesh | null = null;
  state: DrawState = 'street'; /** nothing of the street is in view */ blind = false; buildMs = 0; private slices = 0; longest = 0;
  constructor(private c: HouseCtx) {
    this.root.name = 'schefller-inside'; c.scene.add(this.root);
    const h = this.house = new House(c.player);
    h.onFront = (open) => { if (open) this.sound.start(); this.sound.doors(true); }; h.onLiftDoors = () => { if (h.cur) this.sound.doors(); }; h.onStairDoor = () => this.sound.doors(true); h.lift.onDing = (up) => { if (h.cur) this.sound.ding(up); }; h.onCar = c.toCar; h.onShut = (why) => { this.sound.press(); c.hud.toast(why, 3.5); };
    h.onLevel = (to, from) => this.arrived(to, from);
    this.panel = this.makePanel(); addEventListener('keydown', this.keys); this.addLevel(c.roof.level); this.shellMeshes = c.meshes.filter((m) => c.roof.hides.test(m.name));
    this.pave();
  }
  get inside() { return this.house.cur !== null; }
  private shellMeshes: THREE.Mesh[] = []; private roofWork: Iterator<Pause> | null = null; private barred = false; private barToast = 0;
  /** (the rooftop) one more storey: see levels.ts */
  addLevel(level: Level) { this.house.addLevel(level); this.fillPanel(); }

  // ----------------------------------------------------------------------------------------------- the buttons
  // (one column over the action buttons; two on a short upright screen, where one would run off the top; a row at the foot on a phone
  // held sideways, left of the action buttons)
  private makePanel() {
    const p = document.createElement('div'); p.id = 'liftPanel'; p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Lift');
    const css = document.createElement('style'); css.textContent = '#liftPanel{position:absolute;right:calc(12px + var(--safe-r));bottom:calc(214px + var(--safe-b));display:none;flex-direction:column-reverse;gap:8px;padding:8px;border-radius:34px;background:var(--panel);border:1px solid var(--line)}#liftPanel.on{display:flex}#liftPanel button{width:50px;height:50px;border-radius:50%;border:3px solid var(--c);background:rgba(12,18,22,.86);color:#fff6e2;font:800 22px var(--cond);padding:0;transition:background .15s}#liftPanel button[aria-current=true]{background:var(--c);color:#fff;box-shadow:0 0 0 2px rgba(255,246,226,.85)}#liftPanel button.needs-key{border-style:dashed;color:rgba(255,246,226,.62)}#liftPanel button.going{background:#ffe2a8;color:#2a1d10}@media (max-height:640px){#liftPanel{box-sizing:border-box;width:126px;flex-flow:row wrap-reverse}}@media (max-height:520px){#liftPanel{width:auto;flex-flow:row;right:auto;left:min(50%,calc(100% - 343px - var(--safe-r)));transform:translateX(-50%);bottom:calc(14px + var(--safe-b))}}#hud.typing #liftPanel{display:none}';
    css.textContent += '#hud.in-house #place{display:none}#housePlace{display:none;padding:6px 12px;font-size:13px;font-weight:600;white-space:nowrap;text-align:center}#hud.in-house #housePlace{display:block}#housePlace b{font-family:var(--cond);font-weight:800;letter-spacing:.06em;font-size:15px}#hud.in-house #act2{font-size:14px}';
    p.append(css); const hud = document.getElementById('hud'); hud?.append(p); const own = this.sign = document.createElement('div'); own.id = 'housePlace'; own.className = 'panel'; const name = document.createElement('b'); name.textContent = 'THE SCHEFLLER'; own.append(name, document.createTextNode('')); document.getElementById('place')?.after(own); this.fillPanel(p); return p;
  }
  private fillPanel(p = this.panel) {
    p.querySelectorAll('button').forEach((b) => b.remove());
    STOREYS.forEach((id, i) => { if (!this.house.levels.has(id)) return; const b = document.createElement('button'); b.type = 'button'; b.textContent = id; b.dataset.level = id; b.style.setProperty('--c', '#' + ACCENT[i].toString(16).padStart(6, '0')); b.setAttribute('aria-label', this.house.levels.get(id)!.name); b.onclick = () => this.press(id); p.append(b); });
  }
  press(id: LevelId) {
    const l = this.house.levels.get(id), why = l?.open() ?? null; if (why) { this.c.hud.toast(why, 3); return false; }
    const ok = this.house.press(id); if (ok) this.sound.press(); return ok;
  }
  private pair: [HouseAct | null, HouseAct | null] = [null, null]; private seat: Seat | null = null;
  private catNear() { const b = this.built, s = b?.cat.spot, p = this.c.player; return !!b && !!s && s.level === this.house.id && b.cat.petting <= 0 && Math.hypot(p.x - s.x, p.z - s.z) < 1.45; }
  private seats(id = this.house.id): Seat[] { return id === 'L' ? LOBBY_SEATS : id === 'street' ? [] : id === 'R' ? this.c.roof.seats : BENCH; }
  private taken(s: Seat) { const c = this.built?.cat.spot; return !!c && c.level === this.house.id && Math.hypot(c.x - s.x, c.z - s.z) < 0.5; }
  /** what the two action buttons offer in here; null on the street (the page's own) */
  actions(): [HouseAct | null, HouseAct | null] | null {
    const h = this.house, p = this.c.player, a = this.pair; a[0] = a[1] = null; this.seat = null; if (!h.cur) return null;
    const put = (l: HouseAct) => { if (!a[0]) a[0] = l; else if (!a[1]) a[1] = l; };
    const bar = h.id === 'R' ? this.c.roof.bar?.offer() ?? null : null; if (bar === 'Pick up') put(bar);
    if (p.seat) { put('Stand'); if (this.catNear()) put('Pet'); if (bar === 'Order' && p.seat.kind === 'stool') put(bar); return a; } if (bar === 'Order') put(bar);
    if (h.inLift) { if (h.lift.mode !== 'moving') { if (h.next(1)) put('Up'); if (h.next(-1)) put('Down'); } return a; }
    if (this.catNear()) put('Pet');
    const st = h.stairHere; if (st) { const [up, dn] = h.flights(st.stair); if (up) put('Up'); if (dn) put('Down'); return a; }
    for (const s of this.seats()) if (!this.taken(s) && Math.hypot(p.x - s.ax, p.z - s.az) < 1 && (!this.seat || Math.hypot(p.x - s.ax, p.z - s.az) < Math.hypot(p.x - this.seat.ax, p.z - this.seat.az))) this.seat = s;
    if (this.seat) put('Sit'); if (h.id === 'L' && Math.hypot(p.x - DESK.x, p.z - DESK.z - 1.1) < 1.7 && p.z > DESK.z) put('Talk');
    return a;
  }
  act(label: string | null): string | null {
    const h = this.house, p = this.c.player, b = this.built; if (!label || !b || !h.cur) return null;
    if (label === 'Stand') p.stand(true);
    else if (label === 'Sit') { this.actions(); if (!this.seat) return null; const s = this.seat; p.sit(s, true); if (BENCH.includes(s)) p.look(-1.35, 0.02); }
    else if (label === 'Pet') { b.cat.pet(); if (b.cat.pets % 3 === 1) this.sound.meow(); this.c.hud.caption(CAT_NAME, ['Prrrp.', 'She leans into your hand.', 'Purring, at length.', 'She shows you the other cheek.'][(b.cat.pets - 1) % 4], 2.6); }
    else if (label === 'Talk') this.talk();
    else if (label === 'Order') { if (!this.c.roof.bar?.start()) return null; }
    else if (label === 'Pick up') { if (!this.c.roof.bar?.take()) return null; }
    else if (label === 'Up' || label === 'Down') { const d = label === 'Up' ? 1 : -1; if (h.inLift) { const n = h.next(d); if (!n || !this.press(n)) return null; } else if (!h.climb(d)) return null; }
    else return null;
    return label.toLowerCase();
  }
  private talk() {
    const h = this.house, b = this.built!, hr = this.c.hour(), hello = hr < 5 ? 'Up late, or up early?' : hr < 12 ? 'Good morning.' : hr < 18 ? 'Good afternoon.' : 'Good evening.', s = b.cat.spot;
    const lines = [`${hello} Welcome to The Schefller. The halls are open, have a wander.`, `Looking for ${CAT_NAME}? She was ${s.where}. She likes the cheek, not the belly.`, 'Red is two, yellow three, blue four, teal five. The lift knows them all; so do the stairs.', 'Every landing on the front stairs has a window. Four at sunset is the one I would pick.', 'The bench at the end of each hall is for sitting. People forget they are allowed to.', h.levels.get('R')?.open() ? 'Over five is the roof: a pool, a bar, the ballpark. That one takes a Rooftop Key.' : 'Your key does the roof. Top button, or keep climbing past five.'];
    const l = lines[this.lineI++ % lines.length], sec = 2.2 + l.length * 0.05; this.c.hud.caption('Odette', l, sec); b.host.say(l, sec); this.sayT = sec;
  }
  /** a tap: what of the building it lands on, if anything nearer than `far`. Returns the walk, or undefined (not ours) */
  tap(ray: THREE.Raycaster, far: number) {
    const b = this.built, h = this.house, p = this.c.player; if (!b || (this.barred && !h.cur)) return undefined;
    const deck = h.id === 'R' ? this.c.roof.group.children.filter((m) => (m as THREE.Mesh).isMesh && !/glass|plants|leaves|bark|palm/.test(m.name)) : [];
    const was = ray.far, hit = ray.intersectObjects([b.lobby, ...b.lobby.children.filter((m) => b.lobby.visible && m.name === 'schefller-lobby-things'), b.hall, b.cab, ...b.stuff, ...b.flights.map((f) => f.mesh), ...b.heads.map((f) => f.mesh), ...deck].filter((m) => m.visible), false)[0]; ray.far = was;
    if (!h.cur) { if (!hit || hit.distance > far + 0.5 || hit.point.z > -91.3) return undefined; return h.enterFor(hit.point.x, Math.max(-103, Math.min(-92.4, hit.point.z))); }
    const s = b.cat.spot, v = new THREE.Vector3(s.x, h.cur.y + s.y + 0.18, s.z);
    if (s.level === h.id && ray.ray.distanceToPoint(v) < 0.3 && v.distanceTo(ray.ray.origin) < (hit?.distance ?? 60) + 0.6) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < 1.45) { this.act('Pet'); return [[p.x, p.z]] as [number, number][]; } return p.goTo(s.x + ((p.x - s.x) / d) * 0.95, s.z + ((p.z - s.z) / d) * 0.95); }
    if (!hit) { const d = ray.ray.direction; if (d.z > 0.1 && h.id === 'L' && ray.ray.origin.z + d.z * 40 > -91) return p.goTo(-20, -89.2); return null; }
    const seat = this.seats().find((q) => !this.taken(q) && Math.hypot(hit.point.x - q.x, hit.point.y - h.cur!.y - q.y - (h.id === 'R' ? deckFloor(q.ax, q.az) : 0), hit.point.z - q.z) < 0.55); if (seat) return p.goTo(seat.ax, seat.az, { seat });
    const n = hit.face!.normal, back = n.y < 0.6 ? 0.5 : 0; return p.goTo(hit.point.x + n.x * back, hit.point.z + n.z * back);
  }

  // ----------------------------------------------------------------------------------------------- building it
  private material(id: LevelId, atlas: THREE.Texture, rects: number[][] = [], ceil = 3) {
    const m = roomMaterial(atlas), u = m.uniforms; if (this.c.quality() !== 'low') m.defines = { GLOSSY: 1 };
    this.dress(m, id); u.uCeil.value = ceil; rects.slice(0, GLOSS_LAMPS).forEach((r, i) => u.uRects.value[i].set(r[0], r[1], r[2], r[3])); return m;
  }
  private dress(m: THREE.ShaderMaterial, id: LevelId) { m.uniforms.uFloor.value = row(id); m.uniforms.uAccent.value.setHex(ACCENT[STOREYS.indexOf(id)]); }
  private *build(): Generator<Pause> {
    const q = this.c.quality(), group = this.root, tris: Record<string, number> = {}, glass = glassMaterial(), frontGlass = glassMaterial(); frontGlass.uniforms.uShut.value = 1;
    const atlas = paintAtlas(q === 'low' ? 512 : 1024); yield; this.c.renderer.initTexture(atlas); yield;
    const mesh = (g: THREE.BufferGeometry, id: LevelId, name: string, o: { rects?: number[][]; ceil?: number } = {}): RoomMesh => { const m = new THREE.Mesh(g, this.material(id, atlas, o.rects, o.ceil)); m.name = 'schefller-' + name; m.visible = false; group.add(m); tris[name] = (g.index?.count ?? 0) / 3; return m; };
    const bake = function* (r: Room) { yield; yield* r.bake(10); const g = r.geometry(); yield; return g; };
    const pane = (P: number[][], mat: THREE.Material, name: string) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex(P.flatMap((_, i) => (i % 4 ? [] : [i, i + 1, i + 2, i, i + 2, i + 3]))); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = 'schefller-' + name; m.visible = false; m.renderOrder = 3; group.add(m); return m; };
    const L0 = levelY('L');
    // the lobby and its front
    const [rl, rt] = lobbyRooms(), spots: [number, number][] = SPOTS.map(() => [1, 0.3]); SPOTS.forEach((s, i) => { if (s.level === 'L') spots[i] = rl.lightAt([s.x, s.y + 0.2, s.z], [0, 1, 0]); });
    const lob = mesh(yield* bake(rl), 'L', 'lobby', { rects: LOBBY_RECTS, ceil: LOBBY.ceiling }); lob.position.y = L0;
    // (what stands in it is a second mesh, and the soft dark at its foot a third: they come and go with the room)
    const lobThings = mesh(yield* bake(rt), 'L', 'lobby-things'); lobThings.visible = true; lob.add(lobThings); lob.add(footShade(LOBBY_SHADES)); yield;
    const front = mesh(yield* bake(frontFrame()), 'L', 'front'); front.position.y = L0;
    const frontPanes = pane(PANES.flatMap(([a, b, y0, y1]) => [[a, L0 + y0, -91], [b, L0 + y0, -91], [b, L0 + y1, -91], [a, L0 + y1, -91]]), frontGlass, 'front-glass');
    const doors: Built['doors'] = []; for (const hand of [-1, 1] as const) { const leaf = mesh(yield* bake(doorLeaf(hand)), 'L', 'door'); const a = hand > 0 ? 0.06 : -1.54, b = hand > 0 ? 1.54 : -0.06; doors.push({ hand, leaf, pane: pane([[a, 0.12, 0], [b, 0.12, 0], [b, LOBBY.doorTop - 0.08, 0], [a, LOBBY.doorTop - 0.08, 0]], frontGlass, 'door-glass') }); }
    // the lift
    const cb = mesh(yield* bake(cab()), 'L', 'cab'), cabLeaves: RoomMesh[] = [], landLeaves: RoomMesh[] = []; for (const hand of [-1, 1] as const) { cabLeaves.push(mesh(yield* bake(liftLeaf(hand, true)), 'L', 'cab-leaf')); landLeaves.push(mesh(yield* bake(liftLeaf(hand, false)), 'L', 'lift-leaf')); }
    const sh = mesh(yield* bake(shaft()), 'L', 'shaft');
    // the stairs
    const [y0, y1] = [levelY('L'), levelY('2')], tall = yield* bake(stairModule(STAIR_A, y1 - y0, true)), a = yield* bake(stairModule(STAIR_A, 3.2, true)), bb = yield* bake(stairModule(STAIR_B, 3.2, false)), leafG = yield* bake(stairLeaf()), flights: Built['flights'] = [];
    const zw = STAIR_A.door + STAIR_A.entry + STAIR_A.run + STAIR_A.half + 1.36, LW = LANDING_WINDOW;
    for (const s of [STAIR_A, STAIR_B]) for (const k of [-1, 0, 1]) flights.push({ s, k, mesh: mesh(s === STAIR_A ? a : bb, '2', `stair-${s.id}`), leaf: mesh(leafG, '2', 'stair-door'), pane: s === STAIR_A ? pane([[STAIR_A.mid - LW.half, 0, zw], [STAIR_A.mid + LW.half, 0, zw], [STAIR_A.mid + LW.half, 1, zw], [STAIR_A.mid - LW.half, 1, zw]], glass, 'landing-glass') : null });
    const closeL = mesh(yield* bake(stairCloser(STAIR_A, -1, y1 - y0)), 'L', 'closer'), close2 = mesh(yield* bake(stairCloser(STAIR_B, -1, 3.2)), '2', 'closer');
    const rl2 = yield* bake(glassLeaf()), heads: Built['heads'] = []; for (const s of [STAIR_A, STAIR_B]) { const mat = glassMaterial(); heads.push({ s, mat, mesh: mesh(yield* bake(stairHead(s, s === STAIR_A)), 'R', `head-${s.id}`), leaf: mesh(rl2, 'R', 'roof-leaf'), pane: pane(LEAF_PANE, mat, 'roof-leaf-glass') }); }
    // the hallway and what each storey keeps outside its doors
    const rh = hall(); SPOTS.forEach((s, i) => { if (s.level !== 'L') spots[i] = rh.lightAt([Math.min(s.x, 13.9), s.y + 0.2, s.z], [0, 1, 0]); });
    const stuff: RoomMesh[] = []; for (const n of [2, 3, 4, 5]) stuff.push(mesh(yield* bake(neighbours(n, rh)), String(n) as LevelId, 'neighbours'));
    const hl = mesh(yield* bake(rh), '2', 'hall', { rects: HALL_RECTS, ceil: HALL.ceiling });
    const hallPane = pane([[14.33, WINDOW.sill, WINDOW.z0], [14.33, WINDOW.sill, WINDOW.z1], [14.33, WINDOW.head, WINDOW.z1], [14.33, WINDOW.head, WINDOW.z0]], glass, 'hall-glass');
    // Mezz, Odette, the soft dark under feet, and a lid that keeps the sun off whoever is indoors
    const cat = new Cat(); cat.mesh.visible = false; group.add(cat.mesh); tris.cat = cat.triangles; yield;
    const host = buildPerson({ ...staffPerson(5151, 4, { kind: 'polo', color: 0x8e1040, accent: 0xf2efe8, trousers: 0x22252a }), quality: this.c.people(), lod: 1 }); host.group.name = 'odette'; host.group.visible = false; host.group.position.set(DESK.x + 0.1, L0, DESK.staffZ); host.play('idle'); group.add(host.group); tris.host = host.stats().tris; yield;
    const under = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial(), 3); under.name = 'schefller-under'; under.visible = false; under.frustumCulled = false; under.renderOrder = 2; group.add(under);
    const lid = new THREE.BoxGeometry(50, 0.1, 50), shade = new THREE.Mesh(lid, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); shade.name = 'schefller-lid'; shade.castShadow = true; shade.visible = false; shade.position.set(-10, 0, -116.2); group.add(shade);
    yield* this.warmAll([...lob.children, lob, front, frontPanes, under, shade, cat.mesh, ...parts(host.group), hl, cb]);
    yield* this.warmFar();
    this.built = { atlas, glass, frontGlass, under, lobby: lob, front, frontPanes, doors, hall: hl, stuff, hallPane, cab: cb, cabLeaves, landLeaves, shaft: sh, stairs: { tall, a, b: bb }, flights, heads, closeL, close2, shade, cat, host, spots, tris };
    this.moveCat(); this.openShell(true); this.house.ready = true; this.c.door.on = this.barred; this.c.refresh();
  }
  /** draw a thing once, alone and unseen, so its first real frame isn't the one that waits for its shaders (warm.ts) */
  warm = (o: THREE.Object3D, corners = false) => { this.c.wear(o); drawAhead(this.c.renderer, this.c.scene, this.c.camera, o, this.samples(), corners); };
  private samples() { return this.c.quality() === 'low' ? 0 : matchMedia('(pointer: coarse)').matches ? 2 : 4; }
  /** many: all their shaders asked for first, then each drawn once they are linked, one a frame */
  *warmAll(list: THREE.Object3D[]): Generator<Pause> {
    const ready: (() => boolean)[] = [], c = this.c; for (const o of list) { c.wear(o); ready.push(compileAhead(c.renderer, c.scene, c.camera, o, this.samples())); yield 'frame'; }
    for (const [i, o] of list.entries()) { const until = performance.now() + 4000; while (!this.hurry && !ready[i]() && performance.now() < until) yield 'frame'; if (!this.hurry && firstDraw(c.renderer, o)) { this.warm(o, true); yield 'frame'; } this.warm(o); yield 'frame'; }
  }
  /** (the tests, and a preset changed in here) build without giving the frame its turns */
  private hurry = false;
  /** the deck, and on Ultra the stand-in for your car that thin() shows from it, drawn once before it is seen */
  private *deckWork(w: Iterator<Pause>): Generator<Pause> {
    for (let n = w.next(); !n.done; n = w.next()) yield n.value;
    yield* this.warmFar();
  }
  /** Ultra's far model of your car, ready before the lobby or the deck draws it */
  private *warmFar(): Generator<Pause> {
    const car = this.c.quality() === 'ultra' && !this.far && this.c.scene.getObjectByName('your-car'); if (car) { this.standIn(car); if (this.far) yield* this.warmAll([this.far]); }
  }
  /** the deck too, now (the tests, and a preset changed up there) */
  roofNow() { const p = this.roofWork ? null : this.c.roof.level.prepare(), w = this.roofWork ?? (p && this.deckWork(p)); this.hurry = true; while (w && !w.next().done); this.hurry = false; this.roofWork = null; }
  /** the deck is made once you are in the building and may go up, or are near enough to see it through its doors */
  private deckNext() {
    const h = this.house, L = this.c.roof.level; if (!this.roofWork) { if (!h.cur || L.ready?.() || !(h.why === null || h.id === '5' || h.id === 'R')) return; const w = L.prepare(); this.roofWork = w && this.deckWork(w); }
    const t = performance.now(), slice = h.lift.to === 'R' ? 8 : 4; while (this.roofWork && performance.now() - t < slice) { const a = performance.now(), n = this.roofWork.next(); if (n.done) this.roofWork = null; const ms = performance.now() - a; if (ms > this.roofLongest) this.roofLongest = ms; if (n.value) break; } this.roofMs += performance.now() - t;
  }
  private roofMs = 0; private roofLongest = 0;
  /** finish the building now, whatever it takes (the tests) */
  buildNow() { if (this.built) return this.buildMs; this.work ??= this.build(); const t = performance.now(); this.hurry = true; while (!this.work.next().done); this.hurry = false; this.buildMs += performance.now() - t; this.work = null; return this.buildMs; }
  /** the triangles of the page's shell that lie wholly inside `ours` */
  private find(name: RegExp, ours: (x: number, y: number, z: number) => boolean): Fold[] {
    const out: Fold[] = []; for (const mesh of this.c.meshes) {
      if (!name.test(mesh.name) || !mesh.geometry.index) continue; const ix = mesh.geometry.index, p = mesh.geometry.attributes.position, at: number[] = [], was: number[] = [];
      for (let i = 0; i < ix.count; i += 3) if ([0, 1, 2].every((k) => { const v = ix.getX(i + k); return ours(p.getX(v), p.getY(v), p.getZ(v)); })) for (let k = 0; k < 3; k++) { at.push(i + k); was.push(ix.getX(i + k)); }
      if (at.length) out.push({ mesh, at, was });
    }
    return out;
  }
  /** fold them flat, or put them back */
  private fold(list: Fold[], flat: boolean) { for (const s of list) { const ix = s.mesh.geometry.index!; s.at.forEach((i, k) => ix.setX(i, flat ? s.was[k - (k % 3)] : s.was[k])); ix.needsUpdate = true; } }
  /** the shell's painted-on lobby glass goes, and comes back with the page's own. The stair bay's outer ledges and rails
   *  would cross the landing windows at eye height: they fold away only while you are in that stair (openBay) */
  private openShell(open: boolean) {
    if (!open) { this.openBay(false); this.fold(this.shell, false); this.shell = []; this.bay = []; return; }
    if (this.shell.length) return; const S = SCHEFLLER, F = S.floors.slice(1);
    this.shell = this.find(/schefller-panes$/, (x, y, z) => x > -34.03 && x < -5.97 && y < 4.53 && z > -91.05 && z < -90.88); this.fold(this.shell, true);
    this.bay = this.find(/schefller-/, (x, y, z) => x > S.stair.x0 - 0.01 && x < S.stair.x1 + 0.01 && z > -92.25 && z < -90.9 && F.some((f) => y > f - 0.31 && y < f + 1.1));
  }
  private openBay(open: boolean) { if (open !== this.bayOpen) { this.bayOpen = open; this.fold(this.bay, open); } }
  /** from out past the rail you see your own building, but not the roof the deck stands in for */
  private crownDown: Fold[] | null = null; private crownFlat = false;
  private crown(flat: boolean) {
    if (flat === this.crownFlat) return; this.crownFlat = flat;
    this.crownDown ??= this.find(/schefller-/, (x, y, z) => y > ROOF_Y - 0.02 && x > -56.4 && z > -270.4 && !onBlade(x, z)); this.fold(this.crownDown, flat);
  }
  /** the corner sign stands 9 m over the deck, in the wall's own mesh: up there that mesh draws the sign's part of itself
   *  and nothing else (its triangles are one run of the index, plan.ts shell: no copy, no memory) */
  private blade: { mesh: THREE.Mesh; at: number; n: number } | null | undefined;
  private bladeOnly() {
    if (this.blade === undefined) {
      this.blade = null; const mesh = this.shellMeshes.find((m) => m.name === 'schefller-walls'), ix = mesh?.geometry.index, p = mesh?.geometry.attributes.position;
      if (mesh && ix && p) { let a = -1, b = -1; for (let i = 0; i < ix.count; i += 3) if ([0, 1, 2].every((k) => { const v = ix.getX(i + k); return onBlade(p.getX(v), p.getZ(v)); })) { if (a < 0) a = i; b = i + 3; } if (a >= 0) this.blade = { mesh, at: a, n: b - a }; }
    }
    return this.blade;
  }
  /** for tests: the sign's run of the wall's index */
  get bladeRun() { const b = this.bladeOnly(); return b && { at: b.at, n: b.n, of: b.mesh.geometry.index!.count }; }
  /** the paving from the pavement to the doors, in the pavement's own material */
  private pave() {
    const walk = this.c.meshes.find((m) => m.name === 'sidewalks'); if (!walk) return; const src = walk.geometry, g = new THREE.BufferGeometry(), P = [[-24, -87.2], [-16, -87.2], [-16, -91], [-24, -91]];
    for (const [name, a] of Object.entries(src.attributes) as [string, THREE.BufferAttribute][]) { const n = a.itemSize, out = new Float32Array(4 * n); for (let v = 0; v < 4; v++) for (let k = 0; k < n; k++) out[v * n + k] = name === 'position' ? [P[v][0], 0.153, P[v][1]][k] : name === 'uv' ? [P[v][0] / 3, P[v][1] / 3][k] : name === 'normal' ? [0, 1, 0][k] : [a.getX(0), a.getY(0), a.getZ(0), a.getW(0)][k]; g.setAttribute(name, new THREE.BufferAttribute(out, n)); }
    g.setIndex([0, 1, 2, 0, 2, 3]); const m = this.path = new THREE.Mesh(g, walk.material); m.name = 'schefller-path'; m.receiveShadow = true; this.root.add(m);
  }
  release() {
    this.work = null; this.small = null; if (this.lots) for (const l of this.lots) if (!l.theirs) l.box.dispose(); this.lots = null; this.steel = null; this.far?.dispose(); if (this.far) this.root.remove(this.far); this.far = null; this.c.sun.shadow.autoUpdate = true; this.shadeAt = null; this.roofWork = null; this.c.roof.level.release(); const b = this.built; if (!b) return; this.built = null; this.house.ready = false; this.house.toStreet(); this.openShell(false); this.c.door.on = true; this.c.refresh();
    this.sound.dispose(); for (const g of [b.stairs.tall, b.stairs.a, b.stairs.b]) g.dispose(); b.host.group.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose()); b.host.dispose(); b.cat.dispose(); b.atlas.dispose(); const seen = new Set<unknown>();
    for (const o of [...this.root.children]) { if (o === this.path) continue; this.root.remove(o); o.traverse((k) => { const m = k as THREE.Mesh; if (!m.isMesh) return; for (const d of [m.geometry, ...[m.material].flat()]) if (d && !seen.has(d)) { seen.add(d); d.dispose(); } }); } b.under.dispose();
  }
  /** the preset changed: build it again to suit, at once if it was standing */
  setQuality() { const b = this.built; if (!b && !this.work) return; const id = this.house.id, p = this.c.player, at = [p.x, p.z]; this.release(); this.buildNow(); if (id === '5' || id === 'R') this.roofNow(); if (id !== 'street') this.house.put(id, at[0], at[1]); }
  dispose() { this.release(); this.c.roof.dispose(); this.path?.geometry.dispose(); removeEventListener('keydown', this.keys); this.panel.remove(); this.sign.remove(); document.getElementById('hud')?.classList.remove('in-house'); this.sound.dispose(); this.c.scene.remove(this.root); }

  // ----------------------------------------------------------------------------------------------- living in it
  private lit(i: number): [number, number] { return this.built!.spots[i]; }
  /** Mezz takes another of her places, never on the storey you are on */
  private moveCat(to?: number) {
    const b = this.built; if (!b) return; let i = to ?? -1; if (i < 0) { const free = SPOTS.map((_, k) => k).filter((k) => SPOTS[k].level !== this.house.id && k !== b.cat.spotI); i = free[(this.visit * 5 + Math.floor(this.c.hour()) * 3 + 2) % free.length]; } b.cat.place(i, levelY(SPOTS[i].level), this.lit(i));
  }
  private arrived(to: LevelId, from: LevelId) {
    document.getElementById('hud')?.classList.toggle('in-house', to !== 'street'); if (to !== 'street') this.sign.lastChild!.textContent = ` · ${this.house.levels.get(to)!.name}`;
    const b = this.built; if (!b) return; if (from === 'street') { this.sound.start(); this.visit++; } if (to === 'street') return;
    // one hallway, stood on this storey: nobody can see it move (you are in the cab with the doors shut, or on a half
    // landing with the stair doors shut)
    if (to !== 'L' && to !== 'R') { b.hall.position.y = b.hallPane.position.y = levelY(to); this.dress(b.hall.material, to); }
    b.stuff.forEach((m, i) => { m.position.y = levelY(String(i + 2) as LevelId); });
    if (this.visit % 2 === 0 && this.clock > 90 && b.cat.spot.level !== to && b.cat.spot.level !== from) { this.clock = 0; this.moveCat(); }
  }
  /** every fixed step, after yours */
  step(held: boolean) {
    const h = this.house, p = this.c.player, near = Math.hypot(p.x + 20, p.z + 91);
    const barred = !h.cur && this.c.round(); if (barred !== this.barred) { this.barred = barred; if (this.built) { this.c.door.on = barred; this.c.refresh(); } } h.barred = barred;
    if (barred && near < 4 && this.barToast <= 0) { this.barToast = 8; this.c.hud.toast('The Schefller is shut until the round is over.', 3); } this.barToast -= 1 / 60;
    this.lived += 1 / 60; h.step(held); if (h.id === 'R') p.pace = 1 - 0.4 * Math.min(1, wade(p.x, p.z)); else if (this.wet) p.pace = 1; this.wet = h.id === 'R';
    const g = h.guiding; if (g && p.path === g && !this.c.reduced() && p.speed > 0.2) { const d = Math.atan2(p.vx, p.vz) - p.yaw; p.look(Math.max(-2.4, Math.min(2.4, 4 * Math.atan2(Math.sin(d), Math.cos(d)))) / 60, (0.02 - p.pitch) * 0.02); }
    if (!h.cur && near > GO && (this.built || this.work)) this.release(); else if (!this.built && !this.work && near < COME && !this.never && !barred) this.work = this.build();
  }
  private wet = false; private lived = 0;
  /** once a frame, before the camera is placed */
  frame(dt: number) {
    if (this.work) { const t = performance.now(), slice = 4; do { const a = performance.now(), n = this.work.next(); if (n.done) { this.work = null; break; } this.longest = Math.max(this.longest, performance.now() - a); if (n.value) break; } while (performance.now() - t < slice); this.buildMs += performance.now() - t; this.slices++; }
    const b = this.built, h = this.house, p = this.c.player; const on = h.inLift; if (h.cur) { const t = ` · ${(on ? h.levels.get(h.lift.shows) ?? h.cur : h.cur).name}`, k = this.sign.lastChild!; if (k.textContent !== t) k.textContent = t; } this.panel.classList.toggle('on', on && !this.c.paused());
    if (!b) return; this.clock += dt; if (!this.work) this.deckNext(); if (h.id === 'R') this.c.roof.bar?.update(dt);
    if (on) for (const k of this.panel.querySelectorAll('button')) { const id = k.dataset.level; k.setAttribute('aria-current', String(id === h.lift.shows)); k.classList.toggle('going', h.lift.to === id); if (id === 'R') { const no = h.why !== null; k.classList.toggle('needs-key', no); k.setAttribute('aria-label', no ? 'The rooftop. Needs the Rooftop Key' : 'The rooftop'); } }
    const still = this.c.reduced(), cs = b.cat.spot, seen = cs.level === h.id;
    if (seen) b.cat.update(dt, p, still);
    if (h.id === 'L' || !h.cur) { b.host.play(this.sayT > 0 ? 'talk' : 'idle'); this.sayT -= dt; const d = Math.hypot(p.x - DESK.x, p.z - DESK.staffZ); if (b.host.group.visible) { b.host.lookAt(d < 7 ? p.eyePos(this.v) : null); b.host.group.rotation.y += ((d < 7 ? Math.max(-0.6, Math.min(0.6, Math.atan2(p.x - DESK.x, p.z - DESK.staffZ))) : 0) - b.host.group.rotation.y) * Math.min(1, dt * 3); b.host.update(dt); } }
    this.sound.update(this.c.paused() ? 0 : this.c.volume(), h.cur ? h.lift.speed : 0, seen && h.cur ? b.cat.joy * Math.max(0, 1 - Math.hypot(p.x - cs.x, p.z - cs.z) / 4) : 0, !!h.cur);
  }
  private v = new THREE.Vector3(); private m4 = new THREE.Matrix4();
  /** the frame's lights for the bodies in here (HD and Ultra's own few): one over you, one at the desk */
  lights(ls: THREE.PointLight[]) {
    const b = this.built, h = this.house; if (!b || !h.cur) return; const p = this.c.player, top = h.cur.y + 2.35;
    if (this.state === 'roof') { const dark = 1 - this.c.daylight(), near = LAMPS.map(([x, z]) => [Math.hypot(x - p.x, z - p.z), x, z]).sort((a, c) => a[0] - c[0]); ls.forEach((l, i) => { const k = near[i]; l.position.set(k?.[1] ?? 0, ROOF_Y + 3, k?.[2] ?? 0); l.color.setHex(0xffd9a4); l.intensity = k ? 14 * dark * Math.max(0, 1 - k[0] / 16) : 0; }); return; }
    ls.forEach((l, i) => { if (i === 0) { l.position.set(p.x + 0.7, top, p.z + 0.5); l.intensity = 5; } else if (i === 1 && h.id === 'L') { l.position.set(DESK.x, top + 0.6, DESK.z + 0.6); l.intensity = 7; } else { l.intensity = 0; return; } l.color.setHex(0xffe2bd); });
  }
  /** what is drawn from where the camera is; before the draw. `after` puts the street back */
  before() {
    const b = this.built, h = this.house, cam = this.c.camera, c = cam.position; this.blind = false; this.hidden.length = 0; if (!b) { this.state = 'street'; return; }
    aim(cam); const id = h.id, n = h.cur, y = n?.y ?? levelY('L'), L = h.lift, deepA = !!n && inStair(STAIR_A, c.x, c.z) && stairIn(STAIR_A, c.z) > 0.1, deepB = !!n && id !== 'L' && inStair(STAIR_B, c.x, c.z) && stairIn(STAIR_B, c.z) > 0.1, incab = !!n && inCab(c.x, c.z, 0.05), moving = L.mode === 'moving';
    const away = Math.hypot(Math.max(-34 - c.x, 0, c.x + 6), c.z + 91), shut = n ? 0 : smooth(FADE[0], FADE[1], away), cabHere = !!n && L.at === id && !moving, opened = cabHere ? L.open : 0;
    // the deck: out on it, through the lift's open doors, or up the last flight through a glass door
    const last = (id === 'R' || (id === '5' && c.y > ROOF_Y - 0.4)) && (deepA || deepB), deck = this.c.roof.show(incab ? id === 'R' && opened > 0 && !moving : last ? seesDeck(c, deepA ? STAIR_A : STAIR_B) : id === 'R'), onR = deck && id === 'R' && !incab && !deepA && !deepB;
    if (deck) this.c.roof.update(performance.now() / 1000);
    this.state = !n ? 'street' : deck ? 'roof' : incab ? 'lift' : deepA || deepB ? 'stairs' : id === 'L' ? 'lobby' : id === 'R' ? 'roof' : 'floor';
    // the room you are in, unless a shut door is between you and it
    const room = !!n && (incab ? opened > 0 : deepA ? h.doorA > 0 : deepB ? h.doorB > 0 : true), onL = n ? id === 'L' && room : shut < 1 && c.z > -91, onF = room && id !== 'L' && id !== 'R', u = LEVEL;
    b.lobby.visible = onL; b.front.visible = n ? onL : true; b.frontPanes.visible = b.front.visible; for (const d of b.doors) { d.leaf.visible = d.pane.visible = b.front.visible; const x = LOBBY.door0 / 2 + LOBBY.door1 / 2 + d.hand * smooth(0, 1, h.front) * 1.5, z = -91 - 0.075; d.leaf.position.set(x, levelY('L'), z); d.pane.position.set(x, levelY('L'), z); }
    b.frontGlass.uniforms.uShut.value = shut; const inHall = onF && (!(deepA || deepB) || seesDoorway(y, deepA ? STAIR_A : STAIR_B)); b.hall.visible = b.hallPane.visible = inHall; b.stuff.forEach((m, i) => { m.visible = inHall && id === String(i + 2); });
    // the lift: the cab while its doors are open or you are in it, the landing's leaves on your storey
    b.cab.visible = !!n && (incab || opened > 0); b.shaft.visible = incab && moving; const s = smooth(0, 1, L.open), mx = (LIFT.dx0 + LIFT.dx1) / 2; b.cab.position.y = L.y; this.dress(b.cab.material, L.shows); b.shaft.position.y = 0;
    b.cabLeaves.forEach((m, i) => { m.visible = b.cab.visible; m.position.set(mx + (i ? 1 : -1) * s * 0.57, L.y, LIFT.z0 + 0.03); }); b.landLeaves.forEach((m, i) => { m.visible = !!n && (onL || onF || onR || (incab && !moving)); m.position.set(mx + (i ? 1 : -1) * smooth(0, 1, opened) * 0.57, y, LIFT.door + 0.07); if (n) this.dress(m.material, id); });
    // the stairs: three storeys of the one you are in or can see into
    const at = STOREYS.indexOf(id); for (const f of b.flights) {
      const A = f.s === STAIR_A, deep = A ? deepA : deepB, open = A ? h.doorA : h.doorB, k = at + f.k, ok = !!n && k >= 0 && k < 5 && (A || k >= 1), show = ok && (deep || open > 0 || (onR && Math.hypot(c.x - f.s.mid, c.z - f.s.door) < 5)) && (f.k < 1 || k < 6);
      f.mesh.visible = show; f.leaf.visible = ok && (f.k === 0 ? (A ? onL || onF || deep : (onF && c.z < -100) || deep) : deep); if (f.pane) f.pane.visible = show; if (!ok) continue;
      const fy = levelY(STOREYS[k]); if (A) { const g = k === 0 ? b.stairs.tall : b.stairs.a; if (f.mesh.geometry !== g) f.mesh.geometry = g; } f.mesh.position.y = fy; this.dress(f.mesh.material, STOREYS[k]); if (f.pane) { const up = k === 0 ? levelY('2') - levelY('L') : 3.2; f.pane.position.y = fy + up / 2 + LANDING_WINDOW.sill; f.pane.scale.y = up / 2 + LANDING_WINDOW.over - LANDING_WINDOW.sill; }
      const d = f.k === 0 ? smooth(0, 1, open) * 1.36 : 0; f.leaf.rotation.y = A ? 0 : Math.PI; f.leaf.position.set(f.s.mid + d * f.s.dir, fy, f.s.door); this.dress(f.leaf.material, STOREYS[k]);
    }
    const inA = deepA || h.doorA > 0, inB = deepB || h.doorB > 0; for (const [m, on, yy] of [[b.closeL, inA && at <= 1, levelY('L')], [b.close2, inB && at <= 2, levelY('2')]] as [RoomMesh, boolean, number][]) { m.visible = !!n && on; m.position.y = yy; }
    this.openBay(inA);
    // the tops of the stairs, over five and on the roof, where you see in through the glass as you come near
    for (const e of b.heads) { const A = e.s === STAIR_A, deep = A ? deepA : deepB, open = A ? h.doorA : h.doorB, d = Math.hypot(c.x - e.s.mid, c.z - e.s.door), veil = onR ? smooth(3.4, 5, d) : 0, show = !!n && (id === 'R' ? (deep || (onR && veil < 1)) : id === '5' && (deep || open > 0)); e.mesh.visible = show; e.leaf.visible = e.pane.visible = id === 'R' ? deep || onR : show && deep; if (!show && !e.leaf.visible) continue;
      const x = e.s.mid + (id === 'R' ? smooth(0, 1, open) * 1.36 * e.s.dir : 0); e.mesh.position.y = ROOF_Y; for (const m of [e.leaf, e.pane]) { m.position.set(x, ROOF_Y, e.s.door); m.rotation.y = A ? 0 : Math.PI; } e.mat.uniforms.uShut.value = veil; }
    // your own building, from its roof: only from out past its rail
    const over = deck && c.x > DECK.x0 && c.x < DECK.x1 && c.z > DECK.z0 && c.z < DECK.z1; if (deck) { this.crown(!over); if (over) { const sign = this.bladeOnly(); for (const m of this.shellMeshes) if (m.visible && m !== sign?.mesh) { m.visible = false; this.hidden.push(m); } if (sign) sign.mesh.geometry.setDrawRange(sign.at, sign.n); } }
    // which windows are in view, and so whether the street is
    let out = !n || cam.position.z > -91 || deck; if (n && id !== 'street' && !out) { if (onL && !incab && !deepA) out = seesFront(c, y); if (onF && !incab && !deepA && !deepB) out = out || seesEnd(c, y); if (deepA) { const [up, dn] = h.flights(STAIR_A); out = (up > 0 && seesLanding(c, y + up / 2, y + up)) || (dn > 0 && seesLanding(c, y - dn / 2, y)); } }
    this.blind = !out; const cat = b.cat, person = this.c.avatar(); cat.mesh.visible = cat.spot.level === 'L' ? onL : onF && cat.spot.level === id; b.host.group.visible = onL && (!!n || away < 24);
    b.shade.visible = !!n && id !== 'R' && c.z < -91; b.shade.position.y = y + (id === 'L' ? 4.7 : 2.95);
    { let k = 0; const put = (x: number, yy: number, z: number, w: number, d: number, r = 0) => b.under.setMatrixAt(k++, this.m4.makeRotationY(r).scale(this.v.set(w, 1, d)).setPosition(x, yy + 0.012, z)); if (n && person?.group.visible && this.c.player.view === 'third' && !this.c.player.seat && (id !== 'R' || wade(this.c.player.x, this.c.player.z) === 0)) put(this.c.player.x, this.c.player.y, this.c.player.z, 0.8, 0.7); if (b.host.group.visible) put(DESK.x + 0.1, levelY('L'), DESK.staffZ, 0.9, 0.7); if (cat.mesh.visible) put(cat.mesh.position.x, cat.mesh.position.y - 0.008, cat.mesh.position.z, 0.5, 0.72, cat.spot.turn); b.under.count = k; b.under.visible = k > 0; if (k) b.under.instanceMatrix.needsUpdate = true; }
    this.shades();
    // the light: the lamps are always on; the daylight is the hour's; both read the same whatever the page's exposure
    const day = this.c.daylight(); u.uGain.value = 0.98 / this.c.renderer.toneMappingExposure; u.uLamp.value.setRGB(0.98, 0.86, 0.69).multiplyScalar(1 - 0.14 * day); u.uDay.value.setRGB(0.95, 0.98, 1).multiplyScalar(day * 0.9); u.uSky.value.setRGB(0.02 + 0.5 * day, 0.03 + 0.68 * day, 0.06 + 0.86 * day); u.uGloss.value = 1;
    if (this.c.hemi) { this.hemi = this.c.hemi.intensity; if (n && !deck) this.c.hemi.intensity = Math.max(this.hemi, this.c.quality() === 'low' ? (this.blind ? 1.15 : 0.62) : this.blind ? 0.95 : 0.5); }
    // nothing of the street in view: none of it is drawn, sky and shadows included
    if (this.blind) for (const o of this.c.scene.children) if (o.visible && o !== this.root && o !== person?.group && o !== cam && !(o as THREE.Light).isLight && o.name !== 'path-dots') { o.visible = false; this.hidden.push(o); } if (this.path) this.path.visible = !this.blind;
    if (n && !this.blind) this.thin(); else if (this.far) this.far.visible = false;
  }
  after() { this.blade?.mesh.geometry.setDrawRange(0, Infinity); if (this.crownFlat && this.state !== 'roof') this.crown(false); for (const o of this.hidden) o.visible = true; if (this.lots) for (const l of this.lots) l.m.geometry = l.own; if (this.thinSteel) { this.thinSteel.g.setDrawRange(0, this.thinSteel.count); this.thinSteel = null; } this.hidden.length = 0; if (this.built && this.c.hemi) this.c.hemi.intensity = this.hemi; }
  /** a street seen through a window: your car, over a hundred metres off behind the Shed (some forty pixels of it), is a
   *  small stand-in in its own paint, and from the landings what is a few pixels in the yard is left out. Ultra
   *  takes the stand-in everywhere; it leaves the yard's small parts out on the roof and from the landings, where nothing of that street is nearer than some fifty metres: its parked cars in the
   *  model it already gives the far ones, your car as the stand-in, the bar's small steel left out (2.7 million triangles
   *  looking south before). The roof on High draws it all. after() puts everything back */
  private far: THREE.InstancedMesh | null = null; private small: THREE.Object3D[] | null = null; private lots: { m: THREE.InstancedMesh; own: THREE.BufferGeometry; box: THREE.BufferGeometry; theirs?: boolean }[] | null = null;
  private standIn(car: THREE.Object3D) {   // (the lot's own far sedan and its material: nothing new is compiled; on Ultra, whose lot has none of them, see deckWork)
    const like = this.c.scene.getObjectByName('parked-sedan-far') as THREE.InstancedMesh | undefined; if (!like) return; let paint = 0x888888, most = 0;
    car.traverse((o) => { const m = o as THREE.Mesh, k = m.isMesh ? m.geometry.attributes.position.count : 0, c = (m.material as THREE.MeshStandardMaterial)?.color; if (k > most && c) { most = k; paint = c.getHex(); } });
    const f = this.far = new THREE.InstancedMesh(like.geometry, like.material, 1); f.setMatrixAt(0, this.m4.identity()); f.setColorAt(0, new THREE.Color(paint)); f.name = 'schefller-your-car'; f.frustumCulled = false; f.receiveShadow = true; f.visible = false; this.root.add(f);
  }
  private steel: THREE.Object3D[] | null = null; private thinSteel: { g: THREE.BufferGeometry; count: number } | null = null;
  private thin() {
    const q = this.c.quality(), scene = this.c.scene; if (this.far) this.far.visible = false; if (this.state === 'roof' && q === 'hd') return;
    const car = scene.getObjectByName('your-car'); if (car && car.visible && Math.hypot(car.position.x - this.c.player.x, car.position.z - this.c.player.z) > 60) {
      if (!this.far) this.standIn(car);
      if (!this.far) return;
      this.far.visible = true; this.far.position.copy(car.position); this.far.rotation.copy(car.rotation); car.visible = false; this.hidden.push(car);
    }
    if (q === 'ultra') {
      if (this.state !== 'roof' && this.state !== 'stairs') return;   // (through the lobby's front only your car: twenty pixels, up to a hundred draws)
      if (!this.steel) { this.steel = []; scene.traverse((o) => { if (/^(venue-kegs|venue-stainless|venue-labels|shed-enamel|phone-steel|truck-tyres|truck-rims)$/.test(o.name)) this.steel!.push(o); }); }
      for (const o of this.steel) if (o.visible) { o.visible = false; this.hidden.push(o); }
      if (!this.lots) { this.lots = []; const all = scene.getObjectByName('parked-cars'); all?.traverse((o) => { const m = o as THREE.InstancedMesh, n = /^parked-([a-z]+)-(paint|glass|trim|lamps)$/.exec(m.name), far = n && all.getObjectByName(`parked-${n[1]}-far-${n[2]}`) as THREE.Mesh | undefined; if (far) this.lots!.push({ m, own: m.geometry, box: far.geometry, theirs: true }); }); }
      for (const l of this.lots) l.m.geometry = l.box; return;
    }
    if (this.state !== 'stairs') return;
    if (!this.small) { const names = new Set(['bulbs', 'truck-windows', 'venue-kegs', 'venue-stainless', 'shed-floor', 'shed-enamel', 'shed-skylight', 'heater-flames', 'fire-gravel', 'phone-steel', 'when-open-steel', 'truck-tyres', 'truck-rims', 'lot-stains', 'lo-paint', 'venue-labels', 'shed-screen']); this.small = []; scene.traverse((o) => { if (names.has(o.name)) this.small!.push(o); }); }
    for (const o of this.small) if (o.visible) { o.visible = false; this.hidden.push(o); }
    // Low: the joined steel without its thin end (chair and table legs, lamp stems, fence posts: under a pixel from up here)
    if (q === 'low') { const s = scene.getObjectByName('lamp-poles') as THREE.Mesh | undefined, n = s?.userData.bulk as number | undefined; if (s && n && s.geometry.drawRange.count > n) { this.thinSteel = { g: s.geometry, count: s.geometry.drawRange.count }; s.geometry.setDrawRange(0, n); } }
    // Low: the parked cars behind the Shed, a hundred and more of them after dark, as a body and a cabin each
    if (q !== 'low') return;
    if (!this.lots) { this.lots = []; scene.getObjectByName('parked-cars')?.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && /^parked-[a-z]+-far$/.test(m.name)) this.lots!.push({ m, own: m.geometry, box: boxCar(m.geometry) }); }); }
    for (const l of this.lots) l.m.geometry = l.box;
  }
  /** the most the whole frame may take in the place you are in, or null on the street (the page's own limit) */
  budget() { const q = this.c.quality(); return this.state === 'street' || q === 'ultra' ? null : BUDGET[this.state][q]; }
  /** what the crowd is told the last frame took: as if the place you are in had the street's whole allowance */
  share(s: { calls: number; tris: number }) { const b = this.budget(); if (!b) return s; const f = this.c.quality() === 'low' ? [150, 250000] : [350, 700000]; return { calls: s.calls + f[0] - b[0], tris: s.tris + f[1] - b[1] }; }
  /** the sun's shadows from indoors: only you and Odette could be in them, so the map is drawn again when you change
   *  storey or walk on a few metres, not every frame. Outside again, it is the page's own */
  private shades() {
    const s = this.c.sun.shadow, p = this.c.player, at = this.shadeAt; if (!this.house.cur || this.state === 'roof') { if (at) { this.shadeAt = null; s.autoUpdate = true; } return; }
    s.autoUpdate = false; if (!at || at.y !== this.house.cur.y || Math.hypot(at.x - p.x, at.z - p.z) > 7) { s.needsUpdate = true; this.shadeAt = { x: p.x, z: p.z, y: this.house.cur.y }; }
  }
  /** (the tests) the same street with the inside never built, to compare */
  never = false;
  private shadeAt: { x: number; y: number; z: number } | null = null;
  stats() {
    const b = this.built, h = this.house; return { built: !!b, building: !!this.work, buildMs: Math.round(this.buildMs), slices: this.slices, longest: +this.longest.toFixed(1), id: h.id, state: this.state, blind: this.blind, budget: this.budget(), front: +h.front.toFixed(2), lift: { at: h.lift.at, to: h.lift.to, mode: h.lift.mode, open: +h.lift.open.toFixed(2), y: +h.lift.y.toFixed(3) }, doors: [+h.doorA.toFixed(2), +h.doorB.toFixed(2)], errand: h.errand, cat: b && { ...b.cat.spot, i: b.cat.spotI, pets: b.cat.pets, joy: +b.cat.joy.toFixed(2) }, tris: b?.tris ?? null, sounds: this.sound.played, levels: [...h.levels.keys()], ride: h.trip && { ...h.trip }, t: +this.lived.toFixed(1), why: h.why, locked: h.locked, barred: this.barred, y: +this.c.player.y.toFixed(3), roof: { ...this.c.roof.stats(), drawn: this.c.roof.group.visible, ms: Math.round(this.roofMs), longest: +this.roofLongest.toFixed(1), order: this.c.roof.bar?.order ? { stage: this.c.roof.bar.order.stage, item: this.c.roof.bar.order.item } : null, served: this.c.roof.bar?.served ?? 0 } };
  }
  /** (the tests) put the cat at a spot; stand on a storey */
  test = { bar: () => { const b = this.c.roof.counter; return { x: b.setX - 0.95, z: (b.z0 + b.z1) / 2 }; }, seat: (at: string) => { const q = this.c.roof.seats.find((s) => s.at === at)!; return { x: q.ax, z: q.az }; },
    never: (on: boolean) => { this.never = on; }, scene: () => this.c.scene, cat: (i: number) => { this.moveCat(i); return SPOTS[i]; }, put: (id: LevelId, x?: number, z?: number) => { this.buildNow(); if (id === 'R' || id === '5') this.roofNow(); if (id === 'street') this.house.toStreet(); else this.house.put(id, x, z); return this.stats(); } };
}
