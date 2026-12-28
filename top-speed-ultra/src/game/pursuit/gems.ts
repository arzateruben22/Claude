// Gems on the road (owner-refs/briefs/pursuit-drops-2026-12-21.md section 3): the stones themselves (where they are, taking one,
// drawing them), whoever lays them. The Autopilot lays its line with GemLine below; the loop track lays its own sweeps straight
// into the same Gems.
//
//   lay()     one stone, at a place in the world; gold (a real Ultra Gem) or silver (past the day's limit: in-game cash)
//   take()    the car passes: which stones it has swept up this step (its nose against each stone, in three dimensions, so it works
//             upside down on the loop track as well)
//   frame()   draws them and the thread of light they hang on: one draw call
// What a gem is worth, and how many a day may be gold, is not decided here: src/game/pursuit/finds.ts and the wallet's rules.
import * as THREE from 'three';
import { ORIGIN, type Path } from '../world/Path';
import type { Traffic } from '../traffic/Traffic';
import { clamp, smoothstep } from '../util';
import { DROPS } from './drops-table';
import { BRANCH, DASH, GEM, SILVER, gemMesh, type GemMesh } from './drops-look';
import { N, Planner, type Wish } from './planner';
import type { Autopilot } from './autopilot';

const G = DROPS.gems;

export interface Stone {
  x: number; y: number; z: number;         // its middle, in the world
  gold: boolean; side: number;             // side: -1 or 1 for one that lies off the car's own path on that side, else 0
  born: number; gone: number;              // clock times; gone -1 while it is there
  taken: boolean; lift: number; big: number;   // lift: how far it has risen out of a car's way (m); big: its size, 1 on the road
  path: Path | null; s: number; d: number; // on a road: where (the Autopilot's line); null elsewhere
}

export class Gems {
  readonly group = new THREE.Group();
  readonly list: Stone[] = [];
  t = 0;
  private free: Stone[] = [];
  private look: GemMesh | null = null;
  // the thread: one height across the road for every THREAD m of it, eased towards the plan so it never jumps
  private thread = new Float32Array(TH); private threadOn = new Float32Array(TH); private threadAt = -1; private threadPath: Path | null = null;
  private branch = new Float32Array(TH); private branchOn = new Float32Array(TH);
  private at = { x: 0, y: 0, z: 0, h: 0 };

  constructor() { this.group.name = 'road-gems'; this.group.visible = false; }

  clear() { for (const g of this.list) this.free.push(g); this.list.length = 0; this.thread.fill(0); this.threadOn.fill(0); this.branchOn.fill(0); this.threadAt = -1; }
  lay(x: number, y: number, z: number, gold: boolean, side = 0, path: Path | null = null, s = 0, d = 0) {
    if (this.list.length >= G.most) return null;
    const g = this.free.pop() ?? { x: 0, y: 0, z: 0, gold: true, side: 0, born: 0, gone: -1, taken: false, lift: 0, big: 1, path: null, s: 0, d: 0 } as Stone;
    g.x = x; g.y = y; g.z = z; g.gold = gold; g.side = side; g.born = this.t; g.gone = -1; g.taken = false; g.lift = 0; g.big = 1; g.path = path; g.s = s; g.d = d;
    this.list.push(g);
    return g;
  }
  /** one on a road, floating over it */
  layOn(path: Path, s: number, d: number, gold: boolean, side = 0) {
    const a = path.at(clamp(s, 0, path.len), d, this.at);
    return this.lay(a.x, a.y + G.lift, a.z, gold, side, path, s, d);
  }
  /** one driven past: gone, not taken */
  miss(g: Stone) { g.gone = this.t; }
  /** they let go (a ride that ended): what is left fades where it is */
  drop() { for (const g of this.list) if (g.gone < 0) g.gone = this.t; this.threadAt = -1; }

  /** one step. The car's middle was at (x0, y0, z0) and is at (x, y, z), `y` a wheel's height up: the stones within reach of its way
   *  are taken, in order. Returns how many; `got` hears each */
  take(dt: number, x0: number, y0: number, z0: number, x: number, y: number, z: number, got: (g: Stone) => void, T: Traffic | null = null, reach = G.reach) {
    this.t += dt;
    let n = 0;
    const ux = x - x0, uy = y - y0, uz = z - z0, L = ux * ux + uy * uy + uz * uz;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      if (g.gone >= 0) { if (this.t - g.gone > G.pop) { this.list.splice(i, 1); this.free.push(g); } continue; }
      const px = g.x - x0, py = g.y - y0, pz = g.z - z0, k = L > 1e-9 ? clamp((px * ux + py * uy + pz * uz) / L, 0, 1) : 0;
      const dx = px - ux * k, dy = py - uy * k, dz = pz - uz * k;
      if (dx * dx + dy * dy + dz * dz < reach * reach) { g.gone = this.t; g.taken = true; n++; got(g); continue; }
      // (a car driving under one: it rises out of the way, and settles again)
      if (T && g.path) {
        let up = 0;
        for (const c of T.cars) if (c.path === g.path && Math.abs(c.d - g.d) < 1.9 && c.s - g.s < 9 && c.s - g.s > -14) up = Math.max(up, T.classes[c.cls].height + 0.4);
        g.lift += clamp(up - g.lift, -3 * dt, 6 * dt);
      }
    }
    return n;
  }

  /** the thread of light along the plan: the car at `s` of `path`; the plan's own line, `since` s old. `side`: the branch's line, if any */
  private at2 = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 };
  weave(dt: number, path: Path, s: number, plan: Planner, since: number, shown: number) {
    if (path !== this.threadPath) { this.threadPath = path; this.threadOn.fill(0); this.branchOn.fill(0); this.threadAt = -1; }
    const first = Math.ceil((s + 6) / THREAD), here = plan.at(since, this.at2).s;
    if (this.threadAt < 0) { this.threadAt = first; }
    // (stations already behind fall off the front; new ones join at the far end)
    for (let k = first; k < first + TH; k++) {
      const i = k % TH, a = k * THREAD - s;
      if (a < 0 || a > G.see) { this.threadOn[i] = 0; continue; }
      const d = lineAt(plan, here + a);
      if (Number.isNaN(d)) { this.threadOn[i] = Math.max(0, this.threadOn[i] - dt * 4); continue; }
      if (this.threadOn[i] <= 0) this.thread[i] = d; else this.thread[i] += (d - this.thread[i]) * (1 - Math.exp(-dt * 9));
      this.threadOn[i] = Math.min(shown, this.threadOn[i] + dt * 3);
    }
    for (let i = 0; i < TH; i++) if (this.branchOn[i] > 0) this.branchOn[i] = Math.max(0, this.branchOn[i] - dt * 0.35);
    this.threadAt = first;
  }
  /** the side line to a branch's gems, lit once: it fades by itself */
  lightBranch(path: Path, s: number, scout: Planner) {
    if (path !== this.threadPath) return;
    this.branchOn.fill(0);
    for (let k = Math.ceil((s + 20) / THREAD); k * THREAD - s < scout.s[N] && k * THREAD - s < G.see * 1.15; k++) {
      const d = lineAt(scout, k * THREAD - s);
      if (!Number.isNaN(d)) { this.branch[k % TH] = d; this.branchOn[k % TH] = 1; }
    }
  }
  hideThread() { this.threadOn.fill(0); this.branchOn.fill(0); this.threadAt = -1; }

  /** their picture, made before the drive */
  ready() { if (!this.look) { this.look = gemMesh(G.most + 2 * TH); this.group.add(this.look.mesh); } return this.look; }
  /** draws the lot. `s`: the car on the thread's road (for what is near). `eye`: the driver's, from the seat: a stone that comes up to
   *  the windscreen gets no bigger on it from NEAR m on and is gone before the glass; how it is taken does not change */
  frame(night: number, show: boolean, s = 0, still = false, eye: { x: number; y: number; z: number } | null = null) {
    const thread = this.threadAt >= 0 && this.threadPath;
    this.group.visible = show && (this.list.length > 0 || !!thread);
    if (!this.group.visible) return;
    const L = this.ready(), t = this.t;
    let n = 0;
    if (thread) {
      const P = this.threadPath!, first = this.threadAt;
      for (let b = 0; b < 2; b++) {
        const on = b ? this.branchOn : this.threadOn, d = b ? this.branch : this.thread;
        for (let k = first; k < first + TH && n < L.max; k++) {
          const i = k % TH, a = k * THREAD - s;
          if (on[i] <= 0.01 || a < 4 || (b && Math.abs(this.branch[i] - this.thread[i]) < 0.7)) continue;
          const at = P.at(clamp(k * THREAD, 0, P.len), d[i], this.at), j = (k + 1) % TH, turn = on[j] > 0 ? Math.atan2(-(d[j] - d[i]), THREAD) : 0;
          L.put(n++, b ? BRANCH : DASH, at.x - ORIGIN.x, at.y + 0.05, at.z - ORIGIN.z, THREAD * 0.3, at.h + turn, on[i] * smoothstep(4, 14, a) * (1 - smoothstep(G.see * 0.6, G.see, a)), P.sample(clamp(k * THREAD, 0, P.len), this.rp).slope);
        }
      }
    }
    for (const g of this.list) {
      if (n >= L.max) break;
      const age = t - g.born, gone = g.gone >= 0 ? clamp((t - g.gone) / G.pop, 0, 1) : 0, grow = smoothstep(0, 0.35, age) * (1 - gone) * (1 + gone * (g.taken ? 1.6 : 0));
      const near = eye ? clamp((Math.hypot(g.x - ORIGIN.x - eye.x, g.y + g.lift - eye.y, g.z - ORIGIN.z - eye.z) - GLASS) / (NEAR - GLASS), 0, 1) : 1;
      if (grow * near <= 0.01) continue;
      const bob = still ? 0 : Math.sin(t * 2.6 + g.s * 0.13) * 0.08;
      L.put(n++, g.gold ? GEM : SILVER, g.x - ORIGIN.x, g.y + g.lift + bob + (g.taken ? gone * 1.2 : 0), g.z - ORIGIN.z, G.size * g.big * grow * near, still ? 0.4 : t * 2.1 + g.s, 1);
    }
    L.done(n, still ? 0 : t, night);
  }
  private rp = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };
}
const NEAR = 16, GLASS = 3.5;               // m from the driver's eye: from where on a stone shrinks as fast as it comes, and where nothing of it is left
const THREAD = 6, TH = 48;                 // m between the thread's dashes, and how many it can hold
/** the plan's line at `a` m from where the plan began (NaN past its end) */
function lineAt(p: Planner, a: number) {
  if (a < 0 || a >= p.s[N]) return NaN;
  let i = 0;
  while (i < N - 1 && p.s[i + 1] < a) i++;
  const w = p.s[i + 1] - p.s[i];
  return w > 1e-6 ? p.d[i] + ((p.d[i + 1] - p.d[i]) * (a - p.s[i])) / w : p.d[i];
}

// ------------------------------------------------------------------------------------------------ the Autopilot's line
// Five stones in one ride. Three hang on the car's own path, laid on the plan itself, about two and a half seconds ahead, so doing
// nothing takes them. The other two hang off it, a lane over, on a second line the driver has just checked it could take (the
// scout): lean that way and the car goes for them, richer by two. Where no such line is open they join the path instead.
export class GemLine {
  readonly wish: { s: number; d: number; stone: Stone }[] = [];
  side = 0;                                // which way the branch lies (0: none yet)
  laid = 0; taken = 0; gold = 0; silver = 0;
  private step = 0; private left = 0;
  readonly scout = new Planner();
  private sw: Wish = { lean: 0, left: 99, gems: [], at: 0 };

  constructor(readonly gems: Gems) {}
  /** a ride begins: `gold` of its stones are gems, the rest silver; `none`: a run that finds nothing (an ad continued it) */
  begin(gold: number, none = false) { this.wish.length = 0; this.side = 0; this.laid = this.taken = 0; this.gold = Math.min(G.line, gold); this.step = none ? 99 : 0; this.left = 0; this.gems.clear(); }
  end() { this.wish.length = 0; this.step = 99; }
  /** (the first stones are the gold ones) */
  private hang(path: Path, s: number, d: number, side: number) {
    const g = this.gems.layOn(path, s, d, this.laid < this.gold, side);
    if (!g) return;
    this.laid++; this.wish.push({ s, d, stone: g });
  }
  /** one step of the ride, after the driver's own: lays what is due */
  tick(pilot: Autopilot, path: Path, s: number, look: (p: Planner) => { d: number; vd: number; ad: number; v: number } | null, hl: number, hw: number) {
    for (let i = this.wish.length - 1; i >= 0; i--) if (this.wish[i].stone.gone >= 0 || this.wish[i].s < s - 4) this.wish.splice(i, 1);
    const B = G.when, plan = pilot.plan;
    if (this.step >= B.length || !plan.ready || pilot.giving >= 0) return;
    const [due, kind, until] = B[this.step];
    if (pilot.t < due) return;
    if (kind === 1 && pilot.t < until) {                               // the branch: look for a line a lane over
      if (pilot.t < this.left) return;
      this.left = pilot.t + 0.2;
      const first = path.laneOf(plan.at(G.ahead, this.a).d) >= path.lanes / 2 ? -1 : 1;
      for (const lean of [first, -first]) {
        const from = look(this.scout);
        if (!from) return;
        this.sw.lean = lean; this.sw.left = pilot.left; this.sw.gems.length = 0;
        if (!this.scout.plan(from.d, from.vd, from.ad, from.v, pilot.pull, hl, hw, this.sw) || this.scout.profile > 1 || this.scout.gap < 0.5) continue;
        const a = this.scout.at(G.ahead, this.a), sa = a.s, da = a.d, b = this.scout.at(G.ahead + G.apart, this.b), m1 = plan.at(pilot.age + G.ahead, this.c).d;
        if (Math.sign(da - m1) !== lean || Math.abs(da - m1) < 2.4 || Math.abs(b.d - da) > 1.6) continue;
        this.side = lean;
        this.hang(path, s + sa, da, lean); this.hang(path, s + b.s, b.d, lean);
        this.gems.lightBranch(path, s, this.scout);
        this.step++;
        return;
      }
      return;
    }
    // on the path itself (a branch that found no line: its two stones here, one behind the other)
    for (let i = 0; i < (kind === 1 ? G.side : 1); i++) {
      const a = plan.at(pilot.age + G.ahead + i * G.apart, this.a), here = plan.at(pilot.age, this.b).s;
      this.hang(path, s + a.s - here, a.d, 0);
    }
    this.step++;
  }
  private a = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 }; private b = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 }; private c = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 };
  /** what the driver is told: every stone on its path, and the branch's only while the player leans that way */
  tell(wish: Wish) {
    wish.gems.length = 0;
    for (const w of this.wish) if (!w.stone.side || w.stone.side === Math.sign(wish.lean)) wish.gems.push(w);
  }
}
