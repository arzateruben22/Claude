// The SWAT wall as you see it (owner, 2026-12-27; its rules are ../Wall.ts): a line of steel barriers with amber chevrons that run to
// the right, a team in dark gear behind it with helmets and shields, two armoured trucks at an angle behind them, more barriers
// down its right side, and cones and flares that lead over to it. Red and blue from the moment it is in sight; when it is called its
// white lamps come on. The team turn their heads (and a little of their shields) after you, and brace as you come close. Nobody
// carries a firearm. Our own marks only: "SWAT" and "OC", drawn in the shader as plain strokes, so no texture.
//
// Draw calls: the whole wall 1, only near one; its cones, fire and light are sprites of the ground show's own (groundFx.ts).
// Model frame as the traffic's: -z the way you drive, +x right, y up, the origin on the road in the middle of the box of ../Wall.ts.

import * as THREE from 'three';
import { ORIGIN, type Path } from '../../world/Path';
import type { PlayerView } from '../../traffic/Traffic';
import { clamp } from '../../util';
import { CHASE } from '../table';
import type { SwatWall } from '../Wall';
import { Build, BLACK, BLUE, DARK, EDGE, GLASS, RED, STEEL, WHITE } from './groundModels';
import { CONE, FADE_M, GLOW, POOL } from './groundFx';
import type { GroundCtx, GroundShow } from './ground';

type RGB = readonly [number, number, number]; type V3 = readonly [number, number, number];
const S = CHASE.swat, HW = 2.875, F = S.long / 2;              // half its width (from the barrier on the left into the lane), half its length
const CONES = 8, TAPER = 92, FLARES = 4, NEAR = 230, WALLS = S.see + 40, FINE = 130;      // the taper: how many cones over how many m, the flares between them; m within which they are drawn, and the wall, and on Low its fine parts
const HULL: RGB = [0.075, 0.09, 0.115], HULL2: RGB = [0.05, 0.06, 0.078], GEAR: RGB = [0.035, 0.041, 0.055], VEST: RGB = [0.06, 0.072, 0.094], SHIELD: RGB = [0.15, 0.2, 0.26], HELMET: RGB = [0.085, 0.1, 0.13], VISOR: RGB = [0.22, 0.32, 0.42];
const AMBER: RGB = [1, 0.42, 0.02], LAMP: RGB = [0.9, 0.9, 0.82];
// what a triangle is (aPart): 0 plain, 1 red light, 2 blue light, 3 white lamps, 4 chevrons (one behind the other), 5 throws your light back
const PLAIN = 0, LRED = 1, LBLUE = 2, LWHITE = 3, RUN = 4, BACK = 5;
/** where the trucks stand (x, z, yaw), and so their bars */
const TRUCKS: readonly V3[] = [[-0.08, 3.1, -0.6], [-0.08, -4.9, -0.6]], BAR_Y = 2.62, BAR_Z = -0.35;
/** the team: x, z, the way each looks (0: at you as you come) */
const TEAM: readonly V3[] = [[-2.15, 9.75, 0], [-1.08, 9.85, 0], [0, 9.75, 0], [1.06, 9.85, 0], [2.08, 9.7, 0.12], [1.75, 6.3, 0.5], [1.7, -1.2, 0.7], [0.4, -9.5, Math.PI]];

// the same small builder, put down anywhere and turned; what turns after you carries its own axis with it
class Stage extends Build {
  private f: number[] = []; private w: number[] = []; private d: boolean[] = [];
  fine = false;                                                // what comes now is too small to see from far off: left out there on Low
  private ox = 0; private oz = 0; private cs = 1; private sn = 0;
  fig: readonly number[] = [0, 0, 0, 0];                       // the axis (x, z), the way it looks, how much of the turn it makes
  put(x: number, z: number, yaw: number) { this.ox = x; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); }
  private at(p: readonly number[]) { return [this.ox + p[0] * this.cs + p[2] * this.sn, p[1], this.oz - p[0] * this.sn + p[2] * this.cs]; }
  override tri(a: readonly number[], b: readonly number[], d: readonly number[], col: RGB) {
    super.tri(this.at(a), this.at(b), this.at(d), col); this.d.push(this.fine);
    for (let i = 0; i < 3; i++) { this.f.push(...this.fig); this.w.push(-9, 0); }
  }
  /** a face with a word on it: `from`, `to`: the letters at its left and right edge (0 to 4 is SWAT, 10 to 12 OC), `lo`, `hi`: its lower and upper edge in letter heights */
  word(a: V3, b: V3, c: V3, d: V3, col: RGB, from: number, to: number, lo: number, hi: number) {
    this.quad(a, b, c, d, col);
    this.w.splice(-12, 12, from, lo, to, lo, to, hi, from, lo, to, hi, from, hi);
  }
  /** a four-sided limb from a to b */
  limb(a: V3, b: V3, r: number, col: RGB) {
    const o = [[-r, -r], [r, -r], [r, r], [-r, r]] as const;
    for (let i = 0; i < 4; i++) { const [x, y] = o[i], [X, Y] = o[(i + 1) % 4]; this.quad([a[0] + x, a[1] + y, a[2]], [a[0] + X, a[1] + Y, a[2]], [b[0] + X, b[1] + Y, b[2]], [b[0] + x, b[1] + y, b[2]], col); }
  }
  /** (a helmet is round: its normals from its middle; the small numbers small: 44 bytes a corner) */
  built() {
    const g = this.done('aPart'), p = g.getAttribute('position'), n = g.getAttribute('normal'), f = this.f, m = new Int8Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      let x = n.getX(i), y = n.getY(i), z = n.getZ(i);
      if (f[i * 4 + 3] === 1) { x = p.getX(i) - f[i * 4]; y = (p.getY(i) - 1.67) * 1.1; z = p.getZ(i) - f[i * 4 + 1]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; }
      m[i * 4] = x * 127; m[i * 4 + 1] = y * 127; m[i * 4 + 2] = z * 127;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(m, 4, true));
    g.setAttribute('aFig', new THREE.Float16BufferAttribute(f.map(THREE.DataUtils.toHalfFloat), 4)); g.setAttribute('aWord', new THREE.Float16BufferAttribute(this.w.map(THREE.DataUtils.toHalfFloat), 2));
    // the fine parts last, so that the first `coarse` corners are the wall without them
    const o = [...this.d.keys()].sort((a, b) => +this.d[a] - +this.d[b]);
    for (const k of Object.keys(g.attributes)) { const t = g.getAttribute(k) as THREE.BufferAttribute, n = t.itemSize * 3, from = t.array.slice(); o.forEach((a, i) => { for (let j = 0; j < n; j++) t.array[i * n + j] = from[a * n + j]; }); }
    g.userData.coarse = this.d.filter((x) => !x).length * 3;
    return g;
  }
}

// one of the team, facing -z: boots to helmet 1.91 m, a shield held before him
function officer(b: Stage, x: number, z: number, look: number, i: number) {
  const body = [x, z, look, 0.3], m = i % 2 ? 1 : -1;
  b.put(x, z, look + Math.PI); b.fig = [x, z, look, 0.001];
  b.fine = true; for (const s of [-1, 1]) { const f = s * m * 0.1; b.box(s * 0.15 - 0.1, s * 0.15 + 0.1, 0, 0.92, f - 0.13, f + 0.13, GEAR, 0.012, 0.02); } b.fine = false;      // (his legs: behind the barrier and his shield)
  b.fig = body;
  b.box(-0.28, 0.28, 0.82, 1.47, -0.2, 0.21, VEST, 0.05, 0.035);
  b.fine = true; b.word([0.21, 1.17, 0.235], [-0.21, 1.17, 0.235], [-0.21, 1.36, 0.225], [0.21, 1.36, 0.225], BLACK, 4.15, -0.15, -0.12, 1.12);     // (his back)
  for (const s of [-1, 1]) b.limb([s * 0.33, 1.36, 0.02], [s * 0.24, 1.16, -0.44], 0.075, GEAR);
  b.fine = false;
  // the shield, up to his chest: a pale rim, the word across it
  const zf = -0.52, zb = -0.47, w = 0.36, y0 = 0.42, y1 = 1.5, q = (e: number, f: number, col: RGB) => b.quad([w, e, zf], [-w, e, zf], [-w, f, zf], [w, f, zf], col);
  q(y0, 0.95, SHIELD); b.word([w, 0.95, zf], [-w, 0.95, zf], [-w, 1.4, zf], [w, 1.4, zf], SHIELD, -0.3, 4.3, -0.28, 1.28); q(1.4, y1, WHITE);
  b.fine = true; b.quad([-w, y0, zb], [w, y0, zb], [w, y1, zb], [-w, y1, zb], DARK);
  for (const s of [-1, 1]) b.quad([s * w, y0, zf], [s * w, y0, zb], [s * w, y1, zb], [s * w, y1, zf], WHITE); b.quad([-w, y1, zf], [w, y1, zf], [w, y1, zb], [-w, y1, zb], WHITE); b.fine = false;
  b.fig = [x, z, look, 1];
  b.lathe([[0.11, 1.46, GEAR], [0.185, 1.61, HELMET], [0.165, 1.79, HELMET], [0, 1.91, HELMET]], 6);
  b.fine = true; b.mark = BACK; for (const s of [-1, 1]) b.quad([s * 0.17, 1.54, -0.11], [0, 1.52, -0.215], [0, 1.72, -0.215], [s * 0.165, 1.72, -0.12], VISOR); b.mark = PLAIN; b.fine = false;
  b.fig = [0, 0, 0, 0];
}

// an armoured truck, 6 m long: a flat-sided hull, a cab with a slot of glass, a bar over it, "SWAT" down both sides and on its doors
function truck(b: Stage, x: number, z: number, yaw: number) {
  b.put(x, z, yaw);
  const L = 3, W = 1.15, T = 0.98, sill = 0.5, belt = 1.34, roof = 2.44, c0 = -1.35, c1 = -0.8;       // T: half the roof's width; c0, c1: the foot and head of its windscreen
  for (const s of [-1, 1]) {
    const q = (a: V3, c: V3, d: V3, e: V3, col: RGB) => (s > 0 ? b.quad(a, c, d, e, col) : b.quad(e, d, c, a, col));
    q([s * W, sill, L], [s * W, sill, -L + 0.2], [s * W, belt - 0.12, -L + 0.2], [s * W, belt, L], HULL2);                       // the flank
    q([s * W, belt, 0.02], [s * W, belt - 0.05, c0], [s * T, roof - 0.12, c1], [s * T, roof - 0.12, 0.02], HULL);                 // the cab's side, its window
    q([s * (W - 0.03), 1.62, -0.1], [s * (W - 0.03), 1.62, -1.02], [s * (T + 0.04), 2.14, -0.76], [s * (T + 0.04), 2.14, -0.1], GLASS);
    const A: V3 = [s * W, belt, s > 0 ? L : 0.02], B: V3 = [s * W, belt, s > 0 ? 0.02 : L], C: V3 = [s * T, roof - 0.12, s > 0 ? 0.02 : L], D: V3 = [s * T, roof - 0.12, s > 0 ? L : 0.02];
    b.word(A, B, C, D, HULL, -0.3, 4.3, -0.28, 1.28);                                                                             // the box's side
    q([s * T, roof - 0.12, L], [s * T, roof - 0.12, c1], [s * (T - 0.12), roof, c1 + 0.06], [s * (T - 0.12), roof, L - 0.06], STEEL);     // the roof's edge
    for (const a of [-1.95, 1.85]) {                                                                                             // its wheels: a face of eight sides, and the tread under the sill
      const r = 0.49, X = s * (W + 0.03), I = s * (W - 0.26), at = (k: number, o: number): V3 => [o, 0.49 + r * Math.cos(((k + 0.5) / 8) * 6.2832), a + r * Math.sin(((k + 0.5) / 8) * 6.2832)];
      for (let k = 1; k < 7; k++) b.tri(at(0, X), at(k, X), at(k + 1, X), DARK);
      b.fine = true; for (let k = 1; k < 6; k++) b.quad(at(k, X), at(k + 1, X), at(k + 1, I), at(k, I), BLACK);
      const h = (k: number): V3 => [s * (W + 0.04), 0.49 + 0.2 * Math.cos(k * 1.5708), a + 0.2 * Math.sin(k * 1.5708)]; b.quad(h(0), h(1), h(2), h(3), EDGE); b.fine = false;
    }
    b.mark = LWHITE; b.quad([s * 0.64, 0.9, -L + 0.17], [s * 1.02, 0.9, -L + 0.17], [s * 1.02, 1.12, -L + 0.17], [s * 0.64, 1.12, -L + 0.17], LAMP);              // its headlamps, its tail lamps
    b.mark = LRED; b.quad([s * 0.86, 1.0, L + 0.03], [s * 1.08, 1.0, L + 0.03], [s * 1.08, 1.26, L + 0.03], [s * 0.86, 1.26, L + 0.03], RED); b.mark = PLAIN;
  }
  b.quad([-W, sill, -L + 0.2], [-W, belt - 0.12, -L + 0.2], [W, belt - 0.12, -L + 0.2], [W, sill, -L + 0.2], HULL2);              // the nose, the bonnet, the glass
  b.quad([-W, belt - 0.12, -L + 0.2], [-W, belt - 0.05, c0], [W, belt - 0.05, c0], [W, belt - 0.12, -L + 0.2], HULL);
  b.quad([-W, belt - 0.05, c0], [-T, roof - 0.12, c1], [T, roof - 0.12, c1], [W, belt - 0.05, c0], HULL);
  for (const s of [-1, 1]) b.quad([s * 0.06, 1.5, c0 + 0.02], [s * 0.06, 2.18, c1 - 0.09], [s * 0.9, 2.18, c1 - 0.09], [s * 0.98, 1.5, c0 + 0.02], GLASS);
  b.quad([-T + 0.12, roof, L - 0.06], [T - 0.12, roof, L - 0.06], [T - 0.12, roof, c1 + 0.06], [-T + 0.12, roof, c1 + 0.06], HULL2);
  b.quad([-W, sill, L], [W, sill, L], [W, belt, L], [-W, belt, L], HULL2);                                                       // the rear, its doors
  b.word([-W, belt, L], [W, belt, L], [T, roof - 0.12, L], [-T, roof - 0.12, L], HULL, -0.55, 4.55, -0.6, 1.6);
  b.fine = true; b.box(-0.8, 0.8, 0.42, 1.24, -L - 0.14, -L + 0.2, STEEL, 0.03, 0.05); b.box(-1.17, 1.17, 0.42, 0.66, L - 0.05, L + 0.16, STEEL, 0.02, 0.03);      // the ram, the rear bumper
  b.box(-0.42, 0.42, roof, roof + 0.14, 0.7, 1.55, STEEL, 0.06, 0.06); b.fine = false;                                                           // the hatch
  b.mark = LRED; b.box(-0.86, -0.03, roof, BAR_Y + 0.08, BAR_Z - 0.18, BAR_Z + 0.18, RED, 0.03, 0.03); b.mark = LBLUE; b.box(0.03, 0.86, roof, BAR_Y + 0.08, BAR_Z - 0.18, BAR_Z + 0.18, BLUE, 0.03, 0.03);      // the bar: red on its left, blue on its right
  b.mark = LWHITE; for (const s of [-0.68, -0.23, 0.23, 0.68]) b.quad([s - 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof + 0.1, c1 - 0.03], [s - 0.17, roof + 0.1, c1 - 0.03], LAMP); b.mark = PLAIN;       // the lamps over the glass
}

/** the whole of it, 22 m long */
export function wallGeometry() {
  const b = new Stage(), H = 0.88, n = 6, l = (2 * F) / n;
  // the front: a steel face with chevrons that run to the right, a white and red foot
  b.box(-HW, HW, 0, H, F - 0.42, F - 0.07, STEEL, 0.01, 0.06);
  b.mark = BACK; for (let i = 0; i < 8; i++) { const x = -HW + 0.03 + i * 0.7125; b.quad([x, 0.05, F - 0.02], [x + 0.68, 0.05, F - 0.02], [x + 0.68, 0.2, F - 0.02], [x, 0.2, F - 0.02], i % 2 ? WHITE : RED); }
  b.mark = RUN;
  for (let i = 0; i < 5; i++) { const x = -2.45 + i * 1.02, z = F, y = 0.54, h = 0.29, t = 0.36; b.quad([x, y - h, z], [x + t, y - h, z], [x + t + 0.42, y, z], [x + 0.42, y, z], AMBER); b.quad([x + 0.42, y, z], [x + t + 0.42, y, z], [x + t, y + h, z], [x, y + h, z], AMBER); }
  b.mark = PLAIN;
  // down its right side to its end, and across that
  for (let i = 0; i < n; i++) {
    const z1 = F - 0.42 - i * l * 0.98, z0 = z1 - l * 0.98 + 0.12, X = HW, I = HW - 0.3;
    b.quad([X, 0, z1], [X, 0, z0], [X, 0.36, z0], [X, 0.36, z1], STEEL); b.mark = BACK; b.quad([X, 0.36, z1], [X, 0.36, z0], [X, 0.6, z0], [X, 0.6, z1], i % 2 ? WHITE : RED); b.mark = PLAIN;
    b.quad([X, 0.6, z1], [X, 0.6, z0], [X - 0.08, H, z0], [X - 0.08, H, z1], HULL); b.fine = true; b.quad([I, 0, z1], [I + 0.06, H, z1], [I + 0.06, H, z0], [I, 0, z0], HULL2); b.fine = false; b.quad([X - 0.08, H, z1], [X - 0.08, H, z0], [I + 0.06, H, z0], [I + 0.06, H, z1], EDGE);
    b.fine = i > 0; b.quad([I, 0, z1], [X, 0, z1], [X - 0.08, H, z1], [I + 0.06, H, z1], HULL2); b.fine = true; b.quad([X, 0, z0], [I, 0, z0], [I + 0.06, H, z0], [X - 0.08, H, z0], HULL2); b.fine = false;
  }
  b.box(-HW, HW - 0.3, 0, H, -F, -F + 0.35, STEEL, 0.01, 0.06);
  b.word([1.6, 0.2, -F - 0.05], [-1.6, 0.2, -F - 0.05], [-1.6, 0.8, -F - 0.05], [1.6, 0.8, -F - 0.05], HULL, 9.4, 12.6, -0.35, 1.35);
  for (const [x, z, yaw] of TRUCKS) truck(b, x, z, yaw);
  TEAM.forEach(([x, z, look], i) => officer(b, x, z, look, i));
  return b.built();
}
/** its paint, its lights and the team's heads. aLook: where you are (x, z in its frame), its white lamps, how hard they brace; aGlow: red, blue, how much of its light falls on it, the chevrons' step */
export function wallMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide });
  const lamps = TRUCKS.map(([x, z, yaw]) => `vec3( ${(x + BAR_Z * Math.sin(yaw)).toFixed(2)}, 3.2, ${(z + BAR_Z * Math.cos(yaw)).toFixed(2)} )`);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute vec4 aFig; attribute vec2 aWord; attribute vec4 aLook; attribute vec4 aGlow;
varying vec3 vLamp; varying vec3 vWash; varying vec2 vWord;
vec3 shine( vec3 lamp, vec3 p, vec3 n ) { vec3 d = lamp - p; float r = dot( d, d ); return vec3( ( 0.3 + 0.7 * max( 0.0, dot( n, d ) / sqrt( r ) ) ) * 16.0 / ( 9.0 + r ) ); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
	mat2 turn = mat2( 1.0 );
	if ( aFig.w > 0.0 ) {
		vec2 to = aLook.xy - aFig.xy; float a = atan( to.x, to.y ) - aFig.z; a = mod( a + 3.14159, 6.28319 ) - 3.14159;
		a = clamp( a, -1.6, 1.6 ) * ( 1.0 - smoothstep( 2.3, 3.1, abs( a ) ) ) * aFig.w;
		turn = mat2( cos( a ), -sin( a ), sin( a ), cos( a ) );
		objectNormal.xz = turn * objectNormal.xz;
	}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	if ( aFig.w > 0.0 ) { transformed.xz = aFig.xy + turn * ( transformed.xz - aFig.xy ); transformed.y *= 1.0 - 0.07 * aLook.w; }
	vWord = aWord;
	vWash = aGlow.z * ( shine( ${lamps[0]}, transformed, objectNormal ) * vec3( 1.5 * aGlow.x, 0.1, 2.0 * aGlow.y ) + shine( ${lamps[1]}, transformed, objectNormal ) * vec3( 1.5 * aGlow.y, 0.1, 2.0 * aGlow.x ) + 0.34 * aLook.z * shine( vec3( 0.0, 6.0, ${(F + 5).toFixed(1)} ), transformed, objectNormal ) * vec3( 7.0, 6.8, 6.2 ) );
	vLamp = vec3( 0.0 );
	bool near = position.z > -1.0;
	if ( aPart > 0.5 && aPart < 1.5 ) vLamp = vec3( 2.8, 0.1, 0.07 ) * ( 0.05 + ( near ? aGlow.x : aGlow.y ) );
	else if ( aPart > 1.5 && aPart < 2.5 ) vLamp = vec3( 0.08, 0.42, 3.2 ) * ( 0.05 + ( near ? aGlow.y : aGlow.x ) );
	else if ( aPart > 2.5 && aPart < 3.5 ) vLamp = vec3( 2.6, 2.5, 2.2 ) * ( 0.04 + aLook.z );
	else if ( aPart > 3.5 && aPart < 4.5 ) { float i = floor( ( position.x + 2.5 ) / 1.02 ); vLamp = vec3( 2.4, 0.95, 0.06 ) * ( 0.12 + aLook.z * ( aGlow.w < 0.0 ? 0.8 : smoothstep( i - 0.4, i + 0.1, aGlow.w ) * 0.95 ) ); }
	else if ( aPart > 4.5 ) vWash *= 2.2;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLamp; varying vec3 vWash; varying vec2 vWord;
vec2 soft;
float bar( vec2 p, float x0, float y0, float x1, float y1 ) { vec2 q = smoothstep( vec2( x0, y0 ) - soft, vec2( x0, y0 ) + soft, p ) * ( 1.0 - smoothstep( vec2( x1, y1 ) - soft, vec2( x1, y1 ) + soft, p ) ); return q.x * q.y; }
float letters( vec2 w ) {
	soft = fwidth( w ) * 0.6 + 0.001; float i = floor( w.x ); vec2 p = vec2( w.x - i, w.y );
	if ( i < 0.0 || ( i > 3.5 && i < 9.5 ) || i > 11.5 ) return 0.0;
	float k = 0.0, L = bar( p, 0.08, 0.0, 0.32, 1.0 ), R = bar( p, 0.68, 0.0, 0.92, 1.0 ), top = bar( p, 0.08, 0.79, 0.92, 1.0 ), foot = bar( p, 0.08, 0.0, 0.92, 0.21 );
	if ( i < 0.5 ) k = max( max( top, foot ), max( bar( p, 0.08, 0.395, 0.92, 0.605 ), max( bar( p, 0.08, 0.5, 0.32, 1.0 ), bar( p, 0.68, 0.0, 0.92, 0.5 ) ) ) );
	else if ( i < 1.5 ) k = max( max( bar( p, 0.05, 0.0, 0.25, 1.0 ), bar( p, 0.75, 0.0, 0.95, 1.0 ) ), max( bar( p, 0.4, 0.0, 0.6, 0.75 ), bar( p, 0.05, 0.0, 0.95, 0.2 ) ) );
	else if ( i < 2.5 ) k = max( max( L, R ), max( top, bar( p, 0.08, 0.3, 0.92, 0.5 ) ) );
	else if ( i < 3.5 ) k = max( bar( p, 0.06, 0.79, 0.94, 1.0 ), bar( p, 0.38, 0.0, 0.62, 1.0 ) );
	else k = max( max( L, i < 10.5 ? R : 0.0 ), max( top, foot ) );
	return k;
}`).replace('#include <color_fragment>', `#include <color_fragment>
	float ink = vWord.x > -5.0 ? letters( vWord ) : 0.0;
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.9, 0.93 ), ink );`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vLamp + vWash * ( diffuseColor.rgb * 0.8 + 0.035 );');
  };
  m.customProgramCacheKey = () => 'ground-swat';
  return m;
}

const AT = { x: 0, y: 0, z: 0, h: 0 }, B2 = { x: 0, y: 0, z: 0, h: 0 }, M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
export class SwatShow {
  readonly mesh: THREE.InstancedMesh;
  n = 0; tris = 0;                         // walls drawn this frame, triangles of each
  private readonly all: number;
  kicked = 0;                              // cones you have hit this run (Game: the sound)
  private readonly look: THREE.InstancedBufferAttribute; private readonly glow: THREE.InstancedBufferAttribute;
  // the cones you have hit: which wall stands at each place of the list, and of each of its cones: hit, m along and across from its spot, up, and those three's speeds
  private readonly of = [0, 0]; private readonly k = new Float32Array(CONES * 2 * 7);
  private was = 0; private on: Path | null = null;

  constructor(inst: (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string) => THREE.InstancedMesh) {
    const g = wallGeometry(), four = () => new THREE.InstancedBufferAttribute(new Float32Array(8), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLook', (this.look = four())); g.setAttribute('aGlow', (this.glow = four()));
    this.mesh = inst(g, wallMaterial(), 2, 'ground-swat'); this.all = g.getAttribute('position').count; this.tris = this.all / 3;
  }
  reset() { this.kicked = 0; this.of.fill(0); this.on = null; }

  /** once a frame, while a Pursuit is on screen (`X`: the walls; `G`: the ground show, for its sprites and its beat) */
  frame(X: SwatWall, v: PlayerView, c: GroundCtx, G: GroundShow, lift: number, t: number) {
    this.n = 0; let close = !c.low; const night = 1 - c.day, dt = Math.min(c.dt, 0.05), from = v.path === this.on ? this.was : v.s;
    this.was = v.s; this.on = v.path;
    for (let e = 0; e < X.list.length; e++) {
      const w = X.list[e], p = w.path; if (!w.live || !p) continue;
      const away = p === v.path ? w.s - v.s : Math.hypot(w.x - v.x, w.z - v.z), dim = clamp((WALLS - away) / 70, 0, 1); if (away > WALLS || away < -NEAR) continue;
      if (Math.abs(away) < FINE) close = true;
      const i = this.n++, x = w.x - ORIGIN.x, y = w.y + lift, z = w.z - ORIGIN.z, cs = Math.cos(w.h), sn = Math.sin(w.h), F0 = G.fx;
      const a = p.at(w.s, w.d, AT).y, b = p.at(w.s + S.long, w.d, B2).y;
      P.set(x, y, z); E.set(Math.atan2(b - a, S.long), w.h + Math.PI, 0, 'YXZ'); Q.setFromEuler(E); this.mesh.setMatrixAt(i, M.compose(P, Q, ONE));
      // (its frame: +x is your right, -z the way you drive)
      const dx = v.x - w.x, dz = v.z - w.z, along = dx * sn + dz * cs, right = -dx * cs + dz * sn, on = w.called ? clamp((t - w.lit) * 3, 0, 1) : 0, near = Math.max(0, w.s - v.s);
      const f = c.still ? 0.75 : G.beat(w.id), g = c.still ? 0.75 : 1 - f;
      this.look.setXYZW(i, right, -along, on * dim, clamp(1.6 - near / Math.max(12, v.v * 1.3), 0, 1) * (w.passed ? 0 : 1));
      this.glow.setXYZW(i, f * dim, g * dim, 0.25 + 0.75 * night, c.still ? -1 : (c.time * 1.1 % 1) * 7);
      // its light: both bars, the lamps over the glass, what they throw on the road before it and over the lanes beside it
      const rise = (b - a) / S.long, at = (X0: number, Z0: number) => { AT.x = x - cs * X0 - sn * Z0; AT.y = y - rise * Z0; AT.z = z + sn * X0 - cs * Z0; };      // (all of it lies as the road does, up or down)
      for (let k = 0; k < 2; k++) {
        const [X0, Z0, yaw] = TRUCKS[k], u = k ? g : f, h = k ? f : g; at(X0 + BAR_Z * Math.sin(yaw), Z0 + BAR_Z * Math.cos(yaw));
        G.beacon(AT.x, AT.y + BAR_Y, AT.z, cs, sn, u * dim, h * dim, BAR_Y - 0.06, Math.abs(away), c.day, 1, 1.35 + 1.75 * clamp((away - 60) / 260, 0, 1));      // (a bigger glow the further off: it is what you see first)
        if (Math.abs(away) < 170) F0.add(POOL, AT.x, AT.y + 0.03, AT.z, sn * 8, rise * 8, cs * 8, 6.4, 0, 0, 0, 0, 0.75);                                      // (the shade under it)
        if (on > 0 && !w.passed) { at(X0 + (BAR_Z - 0.4) * Math.sin(yaw), Z0 + (BAR_Z - 0.4) * Math.cos(yaw)); const l = (0.9 + 0.7 * night) * on; F0.add(GLOW, AT.x, AT.y + 2.45, AT.z, 0, 0, 0, 2.6 + 1.2 * night, 9, 1.5 * l, 1.45 * l, 1.3 * l, 0.35 * c.day * on); }
      }
      if (Math.abs(away) < 260) {
        const l = on * (0.12 + 0.62 * night); if (l > 0) { at(0.4, F + 9); F0.add(POOL, AT.x, AT.y + 0.04, AT.z, sn * 26, rise * 26, cs * 26, 15, 0, 0.95 * l, 0.9 * l, 0.8 * l, 0, 0, FADE_M); }
        // (red and blue go round and sweep over you)
        const turn = c.still ? 0.9 : c.time * 3.1 + w.id;
        for (let k = 0; k < 2; k++) { const r = turn + k * Math.PI, u = (0.1 + 0.5 * night) * dim, X0 = 2.2, sX = Math.sin(r), sZ = Math.cos(r); at(X0 + sX * 11, 1 + sZ * 11); const ax = -cs * sX - sn * sZ, az = sn * sX - cs * sZ; F0.add(POOL, AT.x, AT.y + 0.05, AT.z, ax * 24, -sZ * rise * 24, az * 24, 8.5, 0, k ? 0.03 * u : 1.3 * u, k ? 0.2 * u : 0.04 * u, k ? 1.7 * u : 0.03 * u, 0, 0, FADE_M); }
      }
      if (away < 420) this.taper(w.id, e, p, w.s, v, from, c, G, lift, dt, on, f, g);
    }
    const g0 = this.mesh.geometry; g0.setDrawRange(0, close ? this.all : g0.userData.coarse); this.tris = g0.drawRange.count / 3;
    if (this.n) { this.look.needsUpdate = this.glow.needsUpdate = true; }
  }

  // the cones from the shoulder over to its corner, the flares between them. A cone you hit flies, and lies where it lands
  private taper(id: number, e: number, p: Path, s: number, v: PlayerView, from: number, c: GroundCtx, G: GroundShow, lift: number, dt: number, on: number, red: number, blue: number) {
    const K = this.k; if (this.of[e] !== id) { this.of[e] = id; K.fill(0, e * CONES * 7, (e + 1) * CONES * 7); }
    const d0 = p.paveL + 0.5, d1 = p.edgeL + S.wide - 0.15, night = 1 - c.day;
    for (let i = 0; i < CONES; i++) {
      const o = (e * CONES + i) * 7, u = i / (CONES - 1), S0 = s - 5 - (1 - u) * TAPER, D0 = d0 + (d1 - d0) * u;
      if (!K[o] && v.path === p && v.v > 3 && !v.altitude && Math.abs(v.d - D0) < 1.2 && S0 < v.s + v.len / 2 && S0 > from - v.len / 2) {
        K[o] = 1; this.kicked++; K[o + 4] = v.v * (0.7 + 0.3 * Math.random()); K[o + 5] = (v.d < D0 ? 1 : -1) * (2 + 5 * Math.random()); K[o + 6] = 3 + 0.05 * v.v + 3 * Math.random();
      }
      if (K[o] && dt > 0 && (K[o + 3] > 0 || K[o + 6])) {
        K[o + 1] += K[o + 4] * dt; K[o + 2] += K[o + 5] * dt; K[o + 3] += K[o + 6] * dt; K[o + 6] -= 9.8 * dt;
        if (K[o + 3] <= 0 && K[o + 6] < 0) { K[o + 3] = 0; K[o + 6] *= -0.4; K[o + 4] *= 0.5; K[o + 5] *= 0.5; if (K[o + 6] < 0.7) K[o + 6] = 0; }
      }
      const m = S0 + K[o + 1] - v.s; if (m < -60 || m > NEAR) continue;
      // (it tips the way it flies, over and over; on the road it lies)
      p.at(S0 + K[o + 1], D0 + K[o + 2], AT); const a = K[o] ? 1.42 + K[o + 1] * 0.8 * Math.min(1, K[o + 3] * 1.5) : 0, l = 0.8 * Math.sin(a), up = 0.8 * Math.cos(a);
      const L = 0.95 * c.day + night * (0.1 + 0.75 * clamp(1 - Math.abs(m) / 90, 0, 1)), w = night * 0.3;
      G.fx.add(CONE, AT.x - ORIGIN.x, AT.y + lift + 0.01 + K[o + 3] + (K[o] ? 0.14 : 0), AT.z - ORIGIN.z, Math.sin(AT.h) * l, up, Math.cos(AT.h) * l, 0.46, 1.4, L + w * red, L, L + w * blue, 1);
    }
    for (let i = 0; i < FLARES; i++) {
      const u = (i + 0.5) / FLARES, S0 = s - 5 - (1 - u) * TAPER, m = S0 - v.s; if (m < -14 || on <= 0) continue;
      p.at(S0, d0 + (d1 - d0) * u - 0.7, AT); G.flare(AT.x - ORIGIN.x, AT.y + lift + 0.05, AT.z - ORIGIN.z, m, c.day, (id * 0.31 + i * 0.23) % 1, i % 2 === 1);
    }
  }
}
