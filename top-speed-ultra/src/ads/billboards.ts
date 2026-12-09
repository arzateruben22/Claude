// Free Drive's freeway billboards (the iPhone app build only; PROJECT_OC_ADS.md part 2). Our own two designs:
//   'pole'  a steel monopole bulletin, 14.6 x 4.6 m (48 x 15 ft), with a catwalk and three lamp arms, set 7 m past the
//           shoulder where the road is near the ground (on a fill up to 14 m high the pole is taller);
//   'wall'  a 9.6 x 3 m board on a concrete back panel standing just behind the barrier, where the road has one at
//           grade; its face starts 5.2 m over the road, clear of the top of a 4.7 m sound wall (Roads.ts barriers).
// Placement (worked out once, from the network): on every freeway carriageway, on its outer (right) side, every 650 m
// (+-120 m, seeded; never closer than 450 m), facing the traffic that comes toward it, angled 30 degrees in to the road.
// Never within 200 m of a sign gantry (they stand 800 m and 260 m before an exit's sign: Network GANTRY_AHEAD), nor
// from 100 m before to 250 m after the exit's sign, never within 250 m of a junction (a ramp's gore), never on or within
// 14 m of another road. On the 650 m rhythm that is three boards a minute at 70 mph; the interchanges' clear zones
// break the rhythm, so the measured spacing is longer (tests/app-build.mjs group `ads` reports it).
//
// Cost: the boards near the player (up to 24 within the draw distance) are merged into TWO meshes, rebuilt only when that
// set changes: the structures (one draw call, vertex colours) and every face (one draw call, one atlas texture of 8
// creatives). No shadows cast (one less pass). The atlas is 1024 x 640 on Low and Medium, 2048 x 1280 on High and Ultra.
//
// Impressions (counted honestly, for reporting; IAB/MRC Intrinsic In-Game guidelines 2022): a board's face counts once
// per pass when, for one continuous second, at least 50 % of it is inside the view, it covers at least 1.5 % of the
// screen, and it is seen at no more than 55 degrees off its face. Only in a Free Drive under the player's control, not
// paused. NOT checked: whether something in the world (an overpass, a hill, a truck, the car's own pillars) hides it;
// so the count is an upper bound until an intrinsic network's own SDK measures it. Counts stay on this device.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Network } from '../game/world/Network';
import type { Path } from '../game/world/Path';
import { ORIGIN, STEP } from '../game/world/Path';
import { GANTRY_AHEAD } from '../game/world/Network';
import type { Creative } from './provider';
import { drawAdLabel } from './creatives';

export type BoardKind = 'pole' | 'wall';
export interface Board {
  id: number; kind: BoardKind; path: Path; s: number;
  x: number; y: number; z: number; yaw: number;         // the face's centre and its turn (its normal is (sin yaw, 0, cos yaw))
  w: number; h: number; base: number;                   // face size, and the ground under the pole
  slot: number;                                         // which creative (atlas slot) it shows
  seen: number; counted: boolean;                       // impression state: continuous seconds in view, counted this pass
}

const SPACING = 650, JITTER = 120, GANTRY_CLEAR = 200, SIGN_BEFORE = 100, SIGN_AFTER = 250, JUNCTION = 250, MIN_GAP = 450, CLEAR = 14, ANGLE = (30 * Math.PI) / 180;
const POLE = { w: 14.6, h: 4.6 }, WALL = { w: 9.6, h: 3 };
export const SLOTS = 8, SLOT_COLS = 2, SLOT_ROWS = 4;
const MAX_NEAR = 24, CELL = 500;

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** every board on the network: deterministic, so a board stands in the same place every drive */
export function placeBoards(net: Network): Board[] {
  const out: Board[] = [];
  const r = rng(405);
  for (const p of net.mains) {
    if (p.len < 1500) continue;
    const signs = net.signs.filter((g) => g.path === p).map((g) => g.s);
    const juncs = [...p.out, ...p.inc].map((j) => j.s);
    let last = -1e9;
    for (let s0 = 500 + r() * SPACING; s0 < p.len - 400; s0 += SPACING + (r() - 0.5) * 2 * JITTER) {
      for (let tryN = 0; tryN < 4; tryN++) {
        const s = s0 + tryN * 90;
        if (s > p.len - 400) break;
        if (s - last < MIN_GAP) continue;
        if (signs.some((g) => (s > g - SIGN_BEFORE && s < g + SIGN_AFTER) || GANTRY_AHEAD.some((a) => Math.abs(s - (g - a)) < GANTRY_CLEAR))) continue;
        if (juncs.some((j) => Math.abs(j - s) < JUNCTION)) continue;
        const b = fit(net, p, s, out.length);
        if (b) { out.push(b); last = s; break; }
      }
    }
  }
  return out;
}

function fit(net: Network, p: Path, s: number, id: number): Board | null {
  const i = Math.round(s / STEP), wall = net.hasWall(p, Math.min(i, p.n - 1), 'R');
  const tryKind = (kind: BoardKind): Board | null => {
    const size = kind === 'pole' ? POLE : WALL, d = kind === 'pole' ? p.paveR + 7 : p.wallR + 1.0;
    const a = p.at(s, d), roadY = p.height(s), gnd = net.ground(a.x, a.z);
    if (kind === 'wall' && Math.abs(roadY - gnd) > 2) return null;          // a wall board stands on the ground beside the road
    if (kind === 'pole' && (gnd - roadY > 3 || roadY - gnd > 14)) return null; // not in a cut, not off a tall fill
    // nothing else within CLEAR of the board's ends or centre (another road, a ramp, the other carriageway)
    const h = a.h, fx = Math.sin(h), fz = Math.cos(h);
    for (const k of [-0.5, 0, 0.5]) {
      const x = a.x + fx * size.w * k * 0.9, z = a.z + fz * size.w * k * 0.9;
      for (const hit of net.near(x, z, CLEAR)) if (hit.path !== p) return null;
    }
    // the face's normal: back toward the drivers coming along +t, turned ANGLE in toward the road (-right)
    const tx = fx, tz = fz, rx = -Math.cos(h), rz = Math.sin(h);
    const nx = -tx * Math.cos(ANGLE) - rx * Math.sin(ANGLE), nz = -tz * Math.cos(ANGLE) - rz * Math.sin(ANGLE);
    const bottom = kind === 'pole' ? Math.max(roadY + 5.5, gnd + 7) : roadY + 5.2;
    return { id, kind, path: p, s, x: a.x, y: bottom + size.h / 2, z: a.z, yaw: Math.atan2(nx, nz), w: size.w, h: size.h, base: gnd, slot: id % SLOTS, seen: 0, counted: false };
  };
  // (half the spots with a barrier take the wall board; the rest, and every spot without one, a pole where it fits)
  return wall && id % 2 === 0 ? tryKind('wall') ?? tryKind('pole') : tryKind('pole') ?? (wall ? tryKind('wall') : null);
}

// ---------------------------------------------------------------- geometry (local frame: face centre at 0, normal +Z)
function colored(g: THREE.BufferGeometry, hex: number) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}
function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return colored(g, hex); }
const STEEL = 0x7d848c, DARK = 0x2c3035, CONCRETE = 0xb9b3a8;
function structure(b: Board, lowDetail: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hw = b.w / 2, hh = b.h / 2;
  parts.push(box(b.w + 0.3, b.h + 0.3, 0.3, 0, 0, -0.2, DARK));                    // the frame behind the face
  if (b.kind === 'pole') {
    const poleH = b.y - hh - b.base + 0.5;
    const pole = new THREE.CylinderGeometry(0.42, 0.55, poleH, lowDetail ? 8 : 14); pole.translate(0, -hh - poleH / 2 + 0.5, -0.9);
    parts.push(colored(pole, STEEL));
    parts.push(box(b.w * 0.9, 0.35, 0.35, 0, -hh * 0.4, -0.75, STEEL), box(b.w * 0.9, 0.35, 0.35, 0, hh * 0.4, -0.75, STEEL));   // the struts
    parts.push(box(b.w + 0.4, 0.08, 1.0, 0, -hh - 0.3, 0.35, DARK));                 // the catwalk
    if (!lowDetail) for (const x of [-hw * 0.66, 0, hw * 0.66]) { parts.push(box(0.08, 0.08, 1.2, x, hh + 0.35, 0.5, DARK), box(0.6, 0.18, 0.3, x, hh + 0.3, 1.1, 0x3c3f44)); }   // lamp arms and heads
  } else {
    parts.push(box(b.w + 0.8, b.h + 1.0, 0.35, 0, -0.1, -0.5, CONCRETE));           // the concrete back panel
    const leg = b.y - hh - b.base + 0.2;
    for (const x of [-hw * 0.7, hw * 0.7]) parts.push(box(0.4, leg, 0.4, x, -hh - leg / 2, -0.5, CONCRETE));
  }
  return mergeGeometries(parts)!;
}
function face(b: Board, ar: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(b.w, b.h);
  // the slot's rectangle in the atlas (rows from the top: canvas y down, texture v up)
  const col = b.slot % SLOT_COLS, row = Math.floor(b.slot / SLOT_COLS), uv = g.attributes.uv, inset = 0.004;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    uv.setXY(i, (col + inset + u * (1 - 2 * inset)) / SLOT_COLS, 1 - (row + inset + (1 - v) * (1 - 2 * inset)) / SLOT_ROWS);
  }
  void ar;
  return g;
}
function placed(g: THREE.BufferGeometry, b: Board, ax: number, az: number) {
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(b.yaw).setPosition(b.x - ax, b.y, b.z - az));
  return g;
}

// ---------------------------------------------------------------- the atlas
export class Atlas {
  readonly canvas = document.createElement('canvas');
  readonly tex: THREE.CanvasTexture;
  constructor(hd: boolean) {
    this.canvas.width = hd ? 2048 : 1024; this.canvas.height = hd ? 1280 : 640;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = hd ? 8 : 2;
  }
  /** draw each slot's creative, and the label over every ad (null: the game's own art, no label) */
  paint(creatives: Creative[], label: string | null) {
    const c = this.canvas.getContext('2d')!, sw = this.canvas.width / SLOT_COLS, sh = this.canvas.height / SLOT_ROWS;
    for (let i = 0; i < SLOTS; i++) {
      const cr = creatives[i % creatives.length];
      c.save(); c.translate((i % SLOT_COLS) * sw, Math.floor(i / SLOT_COLS) * sh);
      c.beginPath(); c.rect(0, 0, sw, sh); c.clip();
      cr.draw(c, sw, sh);
      if (label && cr.kind !== 'art') drawAdLabel(c, sw, sh, label);
      c.restore();
    }
    this.tex.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the boards near the player
export interface ImpressionLog { total: number; byCreative: Record<string, number>; since: string }
export class Billboards {
  readonly group = new THREE.Group();
  readonly frames: THREE.Mesh; readonly faces: THREE.Mesh;
  private grid = new Map<string, Board[]>();
  near: Board[] = [];
  private nearKey = ''; private anchor = { x: 0, z: 0 }; private pickT = 0; private low: boolean;
  private faceMat: THREE.MeshStandardMaterial;
  /** what each slot shows now (for the impression log) */
  slotCreative: Creative[] = [];
  counting = false;
  readonly log: ImpressionLog;
  onImpression: ((b: Board, c: Creative) => void) | null = null;
  constructor(readonly boards: Board[], readonly atlas: Atlas, lowDetail: boolean) {
    this.low = lowDetail;
    for (const b of boards) { const k = this.key(b.x, b.z); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(b); }
    this.frames = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55 }));
    this.faceMat = new THREE.MeshStandardMaterial({ map: atlas.tex, emissiveMap: atlas.tex, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.65, metalness: 0 });
    this.faces = new THREE.Mesh(new THREE.BufferGeometry(), this.faceMat);
    for (const m of [this.frames, this.faces]) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.matrixAutoUpdate = true; }
    this.frames.name = 'ad-board-frames'; this.faces.name = 'ad-board-faces';
    this.group.add(this.frames, this.faces);
    this.group.name = 'ad-billboards';
    let saved: ImpressionLog | null = null;
    try { saved = JSON.parse(localStorage.getItem(LOG_KEY) ?? 'null'); } catch { /* none */ }
    this.log = saved && typeof saved.total === 'number' ? saved : { total: 0, byCreative: {}, since: new Date().toISOString() };
  }
  private key(x: number, z: number) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  /** the boards within `reach` of (x, z), nearest first, up to MAX_NEAR */
  pick(x: number, z: number, reach: number) {
    const out: [number, Board][] = [], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), n = Math.ceil(reach / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const b of this.grid.get(`${cx + i},${cz + j}`) ?? []) {
      const d = Math.hypot(b.x - x, b.z - z); if (d < reach) out.push([d, b]);
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, MAX_NEAR).map((e) => e[1]);
  }
  private rebuild(list: Board[], x: number, z: number) {
    this.near = list; this.anchor = { x: Math.round(x), z: Math.round(z) };
    this.frames.geometry.dispose(); this.faces.geometry.dispose();
    if (!list.length) { this.frames.geometry = new THREE.BufferGeometry(); this.faces.geometry = new THREE.BufferGeometry(); return; }
    this.frames.geometry = mergeGeometries(list.map((b) => placed(structure(b, this.low), b, this.anchor.x, this.anchor.z)))!;
    this.faces.geometry = mergeGeometries(list.map((b) => placed(face(b, b.w / b.h), b, this.anchor.x, this.anchor.z)))!;
  }
  /** a frame: pick the near set (twice a second), follow the floating origin, light the faces at night, count impressions */
  frame(dt: number, camera: THREE.PerspectiveCamera, player: { x: number; z: number }, reach: number, daylight: number, visible: boolean) {
    this.group.visible = visible;
    if (!visible) { for (const b of this.near) { b.seen = 0; } return; }
    this.pickT -= dt;
    if (this.pickT <= 0) {
      this.pickT = 0.5;
      const list = this.pick(player.x, player.z, reach), k = list.map((b) => b.id).join(',');
      if (k !== this.nearKey) { this.nearKey = k; this.rebuild(list, player.x, player.z); }
      for (const b of this.boards) if (b.counted && Math.hypot(b.x - player.x, b.z - player.z) > 700) b.counted = false;   // a new pass
    }
    this.group.position.set(this.anchor.x - ORIGIN.x, 0, this.anchor.z - ORIGIN.z);
    this.faceMat.emissiveIntensity = 0.12 + 0.75 * (1 - daylight);          // lit at night, as real bulletins are
    if (this.counting) this.measure(dt, camera);
  }
  // ---- impressions
  private v = new THREE.Vector3();
  /** what a board's face measures this frame: share of it in view, share of the screen it covers, the angle (deg) */
  view(b: Board, camera: THREE.PerspectiveCamera) {
    const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
    const wx = b.x - ORIGIN.x, wz = b.z - ORIGIN.z;
    // the angle between the face's normal and the way to the camera
    const tx = camera.position.x - wx, ty = camera.position.y - b.y, tz = camera.position.z - wz, tl = Math.hypot(tx, ty, tz) || 1;
    const angle = (Math.acos(Math.max(-1, Math.min(1, (tx * sy + tz * cy) / tl))) * 180) / Math.PI;
    // a 5 x 3 grid on the face: the share inside the view
    let inside = 0; const pts: [number, number][] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const lx = (i / 4 - 0.5) * b.w, ly = (j / 2 - 0.5) * b.h;
      this.v.set(wx + lx * cy, b.y + ly, wz - lx * sy).project(camera);
      const front = this.v.z < 1 && this.v.z > -1;
      if (front && Math.abs(this.v.x) <= 1 && Math.abs(this.v.y) <= 1) inside++;
      if ((i === 0 || i === 4) && (j === 0 || j === 2)) pts.push(front ? [this.v.x, this.v.y] : [NaN, NaN]);
    }
    // the projected quad's area (corners in order) as a share of the screen (NDC spans 2 x 2)
    const q = [pts[0], pts[1], pts[3], pts[2]];
    let area = 0;
    for (let k = 0; k < 4; k++) { const a = q[k], c = q[(k + 1) % 4]; area += a[0] * c[1] - c[0] * a[1]; }
    // (the visible part only: the quad's whole area times the share of it inside the view)
    const screen = Number.isFinite(area) ? Math.min(1, (Math.abs(area) / 2 / 4) * (inside / 15)) : 0;
    return { inView: inside / 15, screen, angle };
  }
  private measure(dt: number, camera: THREE.PerspectiveCamera) {
    for (const b of this.near) {
      if (b.counted) continue;
      const m = this.view(b, camera);
      if (m.inView >= 0.5 && m.screen >= 0.015 && m.angle <= 55) b.seen += dt; else b.seen = 0;
      if (b.seen >= 1) {
        b.counted = true; b.seen = 0;
        const c = this.slotCreative[b.slot];
        if (c && c.kind !== 'art') {
          this.log.total++; this.log.byCreative[c.id] = (this.log.byCreative[c.id] ?? 0) + 1;
          try { localStorage.setItem(LOG_KEY, JSON.stringify(this.log)); } catch { /* the count is a convenience */ }
          this.onImpression?.(b, c);
        }
      }
    }
  }
  /** the cost of a full near set: the MAX_NEAR boards nearest (x, z), merged as rebuild() does, then thrown away */
  budget(x: number, z: number) {
    const list = this.pick(x, z, 20000), t0 = performance.now();
    const fr = mergeGeometries(list.map((b) => placed(structure(b, this.low), b, x, z)))!, fa = mergeGeometries(list.map((b) => placed(face(b, b.w / b.h), b, x, z)))!;
    const ms = performance.now() - t0, tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const out = { boards: list.length, frameTri: tri(fr), faceTri: tri(fa), verts: fr.attributes.position.count + fa.attributes.position.count, rebuildMs: ms, drawCalls: 2 };
    fr.dispose(); fa.dispose();
    return out;
  }
  dispose() { this.frames.geometry.dispose(); this.faces.geometry.dispose(); (this.frames.material as THREE.Material).dispose(); this.faceMat.dispose(); this.atlas.tex.dispose(); }
}
export const LOG_KEY = 'ocu.ads.impressions';
