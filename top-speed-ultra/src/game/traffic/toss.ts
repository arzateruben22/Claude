// Clear Path's spin-outs (owner, 2026-12-28: "where you push traffic away, like make the cars spin out ur way in an animated
// fashion"). A wave runs out ahead of you; every car it reaches is thrown aside: it spins round, slides to the shoulder or the
// outer lane, and comes to rest there or drives on. The whole way is written the moment the wave reaches it, in its road's own
// frame (m along, m across, how far it has turned), and is only taken where nobody else will be (Traffic.throwAside looks
// 4.8 s ahead at everybody near it, you included), so none is left to the tyres. A car's own number decides how it spins: the same
// run gives the same picture. No three.js and nothing allocated while driving.
import { clamp } from '../util';

export const WAVE = {
  speed: 170,             // m/s the wave runs ahead of you
  near: 110, far: 360,    // m ahead it reaches: `secs` of the closing speed, between these
  secs: 3.4,
  every: 1.5,             // s between the waves you see while it lasts (the cars go by the first that reaches them)
  gap: 0.35,              // m of air between two boxes on the way
  side: 0.45,             // and between a car that was moved and your car's own way past it
  slide: 1.3, quick: 0.7,// s a car takes to the side; the least when you are nearly on it
  spin: 1.15,             // it goes on turning this many times as long as it takes to the side
  tilt: 0.6, hop: 0.7,    // some go up on two wheels (rad), some leave the ground (m)
  brake: 11, drag: 0.75, roll: 0.16,  // m/s2 it slows by as it slides, and at least this share of its speed a second; rad its body leans at most
  heavy: 0.3, calm: 0.1,  // rad a lorry's tail comes round; and anybody's with reduced motion (no spin)
};
/** the moments it looks at: close together while the cars cross the road, further apart as they come to rest (s) */
const FINE = 24;
export const STEPS = 48, moment = (i: number) => (i < FINE ? (i + 1) * 0.05 : FINE * 0.05 + (i + 1 - FINE) * 0.15);

/** one car on its way: `t` of `T` s; across `d0` to `d1`; `turn` rad in all (0: it only sways by `sway`), `yaw` so far; `tilt`: how far it goes up on two wheels, `hop`: how high it leaves the
 * ground, `lift`: how high it is now; `v1`: the
 * speed it goes on at (0: it stays there); `push`: m/s it is thrown forward to first, for `pushT` s, so that it is out of your way before you are there */
export interface Toss { t: number; T: number; d0: number; d1: number; turn: number; sway: number; yaw: number; roll: number; lift: number; tilt: number; hop: number; v1: number; push: number; pushT: number; pass: boolean; rest: boolean; smoke: number }
export const newToss = (): Toss => ({ t: 0, T: 1, d0: 0, d1: 0, turn: 0, sway: 0, yaw: 0, roll: 0, lift: 0, tilt: 0, hop: 0, v1: 0, push: 0, pushT: 0, pass: false, rest: false, smoke: 0 });

export const across = (o: Toss, t: number) => { const u = clamp(t / o.T, 0, 1); return o.d0 + (o.d1 - o.d0) * (1 - (1 - u) ** 2.6); };
/** (it goes on turning a little after it has got there; not all at once, so that you see it go round) */
export const turned = (o: Toss, t: number) => { const u = clamp(t / (o.T * WAVE.spin), 0, 1); return o.turn * (1 - (1 - u) ** 1.6 * (1 + 0.6 * u)) + o.sway * Math.sin(Math.PI * u) * (1 - 0.35 * u); };
export const leaned = (o: Toss, t: number) => { const u = clamp(t / (o.T * 1.45), 0, 1); return -Math.sign(o.d1 - o.d0) * WAVE.roll * Math.sin(Math.PI * Math.min(1, u * 1.35)) * (1 - u) + (o.tilt ? o.tilt * bump((t / o.T - 0.12) / 1.2) : 0); };
const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 0.7);
/** how high its middle is over the road: on two wheels (`roll`), in the air */
export const raised = (o: Toss, t: number, wid: number) => { const u = (t - 0.08) / (0.3 + 0.35 * o.hop); return Math.abs(Math.sin(leaned(o, t))) * wid * 0.42 * (o.tilt ? 1 : 0) + (o.hop && u > 0 && u < 1 ? o.hop * 4 * u * (1 - u) : 0); };
export const pace = (o: Toss, t: number, v: number, dt: number) => (t < o.pushT && v < o.push ? Math.min(o.push, v + 260 * dt) : t < o.pushT ? v : v > o.v1 ? Math.max(o.v1, v - Math.max(WAVE.brake, WAVE.drag * v) * dt) : Math.min(o.v1, v + 3 * dt));
/** half of what a box takes up across the road, turned by `yaw` */
export const wide = (len: number, wid: number, yaw: number) => (Math.abs(Math.sin(yaw)) * len + Math.abs(Math.cos(yaw)) * wid) / 2;

/** two boxes in one road's frame, `air` m between them at least */
export function meets(s: number, d: number, a: number, len: number, wid: number, s2: number, d2: number, a2: number, len2: number, wid2: number, air: number) {
  const ds = s2 - s, dd = d2 - d, r = (len + len2 + wid + wid2) / 2 + air; if (Math.abs(ds) > r || Math.abs(dd) > r) return false;
  const c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(a2), n2 = Math.sin(a2), c = Math.abs(c1 * c2 + s1 * n2), n = Math.abs(s1 * c2 - c1 * n2);
  return Math.abs(ds * c1 + dd * s1) < (len + len2 * c + wid2 * n) / 2 + air && Math.abs(dd * c1 - ds * s1) < (wid + len2 * n + wid2 * c) / 2 + air
    && Math.abs(ds * c2 + dd * n2) < (len2 + len * c + wid * n) / 2 + air && Math.abs(dd * c2 - ds * n2) < (wid2 + len * n + wid * c) / 2 + air;
}

/** where everybody near it will be at each moment(): `n` tracks of s, d and turn, and each one's size and air */
export const MOST = 28;
export class Tracks {
  n = 0; readonly at = new Float32Array(MOST * STEPS * 3); readonly size = new Float32Array(MOST * 3);
  /** the first moment (step) `o` from `s`, `v` would touch one of them; STEPS: never */
  hit(o: Toss, s: number, v: number, len: number, wid: number, lo: number, hi: number) {
    for (let i = 0; i < STEPS; i++) {
      const t = moment(i), h = (t - (i ? moment(i - 1) : 0)) / 4; for (let k = 0; k < 4; k++) { v = pace(o, t - h * (4 - k), v, h); s += v * h; }
      const a = turned(o, t), w = wide(len, wid, a), d = clamp(across(o, t), lo + w, hi - w);
      for (let k = 0; k < this.n; k++) { const j = (k * STEPS + i) * 3, z = k * 3; if (meets(s, d, a, len, wid, this.at[j], this.at[j + 1], this.at[j + 2], this.size[z], this.size[z + 1], this.size[z + 2])) return i; }
    }
    return STEPS;
  }
}
/** 0..1 out of a car's number, the same every time */
export const dice = (id: number, k: number) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
