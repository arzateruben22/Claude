// Cops & Robbers on foot, on the walking page (owner, 2026-12-21; owner-refs/briefs/cops-robbers-pov-2026-12-21.md): the
// paint mitt in your right hand, the computer driver as a person in this lot, the paint, the bag. The round itself (the
// clock, the rules, the score) is the game's and goes on through FootRound (src/game/footRound.ts); this steps it with
// the walk, one step for one step, says where the two of you are, and draws what happened.
//
// Everything is made while you are still parked (the page is built ahead), so nothing is built or allocated in play.
// Draw calls: the mitt and its globe, the balls, the marks, the bag, the computer's body. Its car is one more instance
// of the parked cars. Only the two sides are ever tested: a guest cannot be splashed, by the rules or by accident.
import * as THREE from 'three';
import type { FootRound } from '../../game/footRound';
import type { Body, SplashEvent } from '../../game/splash';
import { SPLASH } from '../../game/splash';
import { PAINT, Splasher } from '../../game/splasher';
import { SplashView } from '../../game/splashView';
import { staffPerson } from '../cast';
import { buildPerson, type Person } from '../people';
import { fanClubGate } from '../engine/fan-club';
import type { ColliderSet } from './collide';
import { ORIGIN } from './coords';
import { FootBot, type FootOrders } from './footBot';
import { armPose, poseBones, type Npc } from './npcs';
import type { Player } from './player';
import { blocksSight } from './sight';
import { tagSound } from './tagSound';
import type { WalkGrid } from './walkgrid';

type Soft = { x: number; z: number; r: number };
export interface ChaseWorld {
  round: FootRound; scene: THREE.Scene; camera: THREE.PerspectiveCamera; player: Player; set: ColliderSet; grid: WalkGrid;
  car: { x: number; z: number; face: number };
  overlay: HTMLElement;
  sleeve: number;
  /** everyone on their feet but you, written into `out`; the new count */
  people(out: Soft[]): number;
  bus(): { ctx: AudioContext; out: AudioNode } | null;
  reduced(): boolean;
  night(): number;
}

export class TagChase {
  readonly bot: FootBot;
  readonly mitt: Splasher;
  readonly view = new SplashView(ORIGIN);
  private readonly blue: Person; private readonly gold: Person;
  private readonly boneB; private readonly boneG;
  private readonly people: Soft[] = [];
  private readonly you: Body = { x: 0, y: 0, z: 0, v: 0, h: 0, vx: 0, vz: 0, foot: true };
  private readonly it: Body = { x: 0, y: 0, z: 0, v: 0, h: 0, vx: 0, vz: 0, foot: true };
  private readonly sides: [Body, Body | null] = [this.you, null];
  private readonly orders: FootOrders = { robber: false, loose: false, bagX: 0, bagZ: 0, byIt: false, bagT: 0, slow: false, fair: false, over: false };
  private readonly nest = new THREE.Vector3(); private nested = false;
  private readonly q = new THREE.Quaternion(); private readonly ax = new THREE.Vector3();
  private readonly wall: NonNullable<FootRound['splash']['wall']>;
  private readonly glow: THREE.MeshStandardMaterial[] = [];
  private readonly pin = document.createElement('span');
  private readonly head = new THREE.Vector3();
  private gated = false;   // (Chad's Fan Club emote waits while the round is on)
  private worn = 0; private bob = 0; private toss = 9; private eta = -1; private shown: Person | null = null;
  /** everything of the chase's in the scene (tests: its draw calls) */
  drawn(): THREE.Object3D[] { return [this.mitt.group, this.view.group, this.blue.group, this.gold.group]; }

  constructor(private readonly w: ChaseWorld) {
    const { set, grid, round } = w;
    let seed = 0x2f6e2b1;
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    this.bot = new FootBot({
      path: (a, b, c, d) => grid.path(a, b, c, d, 40000), clear: (a, b, c, d) => grid.clear(a, b, c, d),
      isFree: (x, z) => grid.isFree(x, z), nearestFree: (x, z) => grid.nearestFree(x, z, 6),
      sight: (a, b, c, d) => set.ray(a, b, c, d, blocksSight) >= 1,
    }, w.car, random);
    this.wall = round.splash.wall = (a, b, c, d) => set.ray(a - ORIGIN.x, b - ORIGIN.z, c - ORIGIN.x, d - ORIGIN.z, blocksSight);
    const at: [number, number] = [0, 0];
    round.splash.stand = (x, z) => { const p = grid.nearestFree(x - ORIGIN.x, z - ORIGIN.z, 6); if (!p) return null; at[0] = p[0] + ORIGIN.x; at[1] = p[1] + ORIGIN.z; return at; };
    // the computer driver in each side's colour, as its car is; one of the two is drawn
    const person = (color: number) => {
      const p = buildPerson({ ...staffPerson(5077, 1, { kind: 'jacket', color, sleeve: 1, trousers: 0x22252a }), quality: 'phone', lod: 1 });
      p.setLod(1); p.group.name = 'tag-rival'; p.group.visible = false;
      // (at night its own colours glow a little, as the mitt's do: on a dark lot you must see who is after you)
      p.group.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!m || !m.isMeshStandardMaterial || !m.vertexColors || this.glow.includes(m)) return;
        const own = m.onBeforeCompile, key = m.customProgramCacheKey();
        m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0;
        m.onBeforeCompile = (sh, r) => { own.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;'); };
        m.customProgramCacheKey = () => key + '-glow'; this.glow.push(m);
      });
      w.scene.add(p.group); return p;
    };
    this.blue = person(PAINT.cop); this.gold = person(PAINT.robber);
    this.pin.dataset.tagRunner = ''; this.pin.setAttribute('aria-hidden', 'true');
    w.overlay.appendChild(this.pin);
    this.boneB = poseBones(this.blue); this.boneG = poseBones(this.gold);
    this.mitt = new Splasher(w.sleeve);
    w.camera.add(this.mitt.group);
    w.scene.add(this.view.group);
    round.page = { step: (dt) => this.step(dt), away: () => this.bot.away(), phase: () => this.bot.phase, at: () => ({ x: this.bot.x + ORIGIN.x, z: this.bot.z + ORIGIN.z }) };
  }

  /** one step of the round, right after your own step */
  step(dt: number) {
    const { round, player: P } = this.w, s = round.splash, b = this.bot, o = this.orders, g = s.bag;
    if (!round.live()) { P.pace = 1; o.over = true; if (b.here) this.moveBot(dt); return; }
    const out = round.out();
    if (out && this.eta < 0) this.eta = round.eta();
    o.robber = s.rules.holder === 1; o.loose = g.on; o.bagX = g.x - ORIGIN.x; o.bagZ = g.z - ORIGIN.z; o.byIt = g.by === 1; o.bagT = g.t;
    o.slow = s.slow[1] > 0; o.fair = out && s.fair[1]; o.over = false;
    if (out && !b.lost && this.moveBot(dt)) { s.tap(1); this.toss = 0; }
    this.toss += dt;
    const y = this.you, it = this.it, ex = this.nest.x - P.x, ez = this.nest.z - P.z;
    y.x = P.x + ORIGIN.x; y.y = P.y; y.z = P.z + ORIGIN.z; y.vx = P.vx; y.vz = P.vz; y.v = P.speed; y.h = P.yaw;
    if (this.nested && ex * ex + ez * ez < 1.5) { y.sx = this.nest.x + ORIGIN.x; y.sy = this.nest.y; y.sz = this.nest.z + ORIGIN.z; } else y.sx = y.sy = y.sz = undefined;
    it.x = b.x + ORIGIN.x; it.z = b.z + ORIGIN.z; it.y = this.w.grid.height(b.x, b.z); it.vx = b.vx; it.vz = b.vz; it.v = b.speed; it.h = b.h;
    it.sx = it.x - Math.cos(b.h) * 0.3 + Math.sin(b.h) * 0.3; it.sy = it.y + 1.5; it.sz = it.z + Math.sin(b.h) * 0.3 + Math.cos(b.h) * 0.3;
    this.sides[1] = b.here && !b.lost ? it : null;
    const clear = out && b.here && this.w.set.ray(P.x, P.z, b.x, b.z, blocksSight) >= 1;
    for (const e of round.step(dt, y, b.phase === 'drive' ? null : it, b.here && !b.lost, clear, b.lost)) this.happened(e);
    P.pace = s.slow[0] > 0 ? SPLASH.SLOW : 1;
  }
  private moveBot(dt: number) {
    this.people.length = this.w.people(this.people);
    return this.bot.step(dt, this.w.player, this.people, this.orders, this.eta < 0 ? 1e9 : this.eta);
  }

  // Arriving guests see the nearer runner coming. Take one step to the clear side,
  // then ease back into stride. The same offset moves the body and its walking circle.
  readonly makeRoom = (n: Npc, dt: number) => {
    const { player, round, grid } = this.w, bot = this.bot;
    let x = 0, z = 0;
    if (round.live() && round.out()) {
      const other = bot.here && Math.hypot(n.x - bot.x, n.z - bot.z) < Math.hypot(n.x - player.x, n.z - player.z);
      const p = other ? bot : player;
      if (p.speed > 0.6) {
        const dx = n.x - p.x, dz = n.z - p.z, fx = p.vx / p.speed, fz = p.vz / p.speed;
        const ahead = dx * fx + dz * fz, cross = dx * fz - dz * fx;
        if (ahead > -0.65 && ahead < 3.6 && Math.abs(cross) < 1.15) {
          const side = Math.sign(cross + n.ox * fz - n.oz * fx) || 1;
          const step = side * Math.min(1, 1.15 - Math.abs(cross));
          x = step * fz; z = -step * fx;
          if (!grid.clear(n.x, n.z, n.x + x, n.z + z)) x = z = 0;
        }
      }
    }
    const k = Math.min(1, dt * (x || z ? 1.65 : 0.85) / (Math.hypot(x - n.ox, z - n.oz) || 1));
    x = n.x + n.ox + (x - n.ox) * k; z = n.z + n.oz + (z - n.oz) * k;
    if (n.group) for (const m of n.group.members) {
      if (m !== n && Math.hypot(m.x + m.ox - x, m.z + m.oz - z) < 0.62) return;
    }
    if (grid.isFree(x, z)) { n.ox = x - n.x; n.oz = z - n.z; n.y = grid.height(x, z); }
    else n.ox = n.oz = 0;
  };

  private happened(e: SplashEvent) {
    const s = this.w.round.splash, bus = this.w.bus(), v = this.view;
    if (e.kind === 'launch') { if (e.by === 0) this.mitt.flick(); tagSound(bus, 'bloop', e.by === 0 ? 1 : 0.4); }
    else if (e.kind === 'land') { const m = s.marks[s.lastMark]; v.burst(m.x, m.y, m.z, e.by, 0, 0, 6); tagSound(bus, 'splat', 0.35); }
    else if (e.kind === 'splash') {
      const b = e.by === 0 ? this.it : this.you;
      if (e.by === 0) v.burst(b.x, b.y + 1.2, b.z, 0, b.vx, b.vz, 12);
      tagSound(bus, 'splat', e.by === 0 ? 1 : 0.8, e.by === 0 ? e.count : 0);
    } else if (e.kind === 'pop') tagSound(bus, 'pop');
    else if (e.kind === 'tag') tagSound(bus, e.by === 0 ? 'win' : 'pop');
    else if (e.kind === 'stash') tagSound(bus, 'win');
  }

  /** each frame, after the camera is placed: the mitt, the paint, the computer's body */
  frame(dt: number, first: boolean) {
    const { round, camera: cam, player: P } = this.w, s = round.splash, b = this.bot, live = round.live(), still = this.w.reduced();
    if (live !== this.gated) { this.gated = live; fanClubGate.block('cops-round', live); }
    // the mitt comes up as you straighten beside the car, and goes away as you sit back in or the round ends
    this.worn = Math.max(0, Math.min(1, this.worn + (live && round.out() && first ? dt / (still ? 0.01 : 0.35) : -dt / (still ? 0.01 : 0.25))));
    const m = this.mitt.group, tall = cam.aspect < 1, d = tall ? 0.6 : 0.5, hh = d * Math.tan(cam.fov * Math.PI / 360), hw = hh * cam.aspect, sp = Math.min(1, P.speed / 3);
    this.bob += dt * (still ? 0 : 5 + 5 * sp);
    m.position.set((tall ? hw * 0.3 : Math.min(hw * 0.46, 0.27)) + Math.sin(this.bob) * 0.006 * sp, -hh * (tall ? 0.52 : 0.62) - (1 - this.worn) * 0.3 + Math.sin(this.bob * 2) * 0.006 * sp, -d);
    m.rotation.set(0.5, 0.16, 0.05);
    this.mitt.frame(dt, this.worn, s.rules.holder === 0, s.tank[0], this.w.night(), still);
    this.nested = this.worn > 0.9;
    if (this.nested) { cam.updateMatrixWorld(); this.mitt.nest.getWorldPosition(this.nest); }

    // the computer: in its side's colour (a puff of paint covers the change)
    const gold = s.rules.holder === 1, p = gold ? this.gold : this.blue, seen = b.phase === 'out' || b.phase === 'on' || b.phase === 'in';
    if (p !== this.shown) { if (this.shown && seen) this.view.burst(this.it.x, this.it.y + 1, this.it.z, 1, 0, 0, 20); this.shown = p; }
    this.blue.group.visible = seen && !gold; this.gold.group.visible = seen && gold;
    if (seen) {
      const lit = 0.12 + 0.5 * this.w.night(); for (const m of this.glow) m.emissiveIntensity = lit;
      const y = this.w.grid.height(b.x, b.z);
      p.group.position.set(b.x, y - (1 - b.k) * 0.5, b.z); p.group.rotation.y = b.h; p.group.userData.floor = y;
      p.play(b.phase === 'on' && b.speed > 0.25 ? 'walk' : 'idle');
      p.update(dt);
      // A quick wave with each splash, then the arm swings with the stride again.
      const t = this.toss;
      if (t < 0.45) {
        const wave = Math.sin(Math.PI * t / 0.45);
        armPose(p, 'R', b.k * wave, 40, 50 + 70 * wave, this.q, this.ax, gold ? this.boneG : this.boneB);
      }
    }
    // One chevron over the runner, only where we can see them. Keep clear of both HUD bands.
    const mark = live && seen && first && round.out() && !s.bag.on && b.k > 0.8 && this.w.set.ray(P.x, P.z, b.x, b.z, blocksSight) >= 1;
    let pin = false;
    if (mark) {
      const v = this.head.copy(p.group.position); v.y += 2.18; v.project(cam);
      const x = (1 + v.x) * innerWidth / 2, y = (1 - v.y) * innerHeight / 2;
      pin = v.z < 1 && v.z > -1 && x > 24 && x < innerWidth - 24 && y > 123 && y < innerHeight - 112;
      if (pin) {
        this.pin.style.color = gold ? '#ffcf4a' : '#5aa9ff';
        this.pin.style.transform = `translate3d(${Math.round(x) - 13}px,${Math.round(y) - 16}px,0)`;
      }
    }
    this.pin.hidden = !pin;
    if (live) this.view.frame(cam, dt, s, this.sides, this.worn > 0.3 ? this.mitt.nest : null); else this.view.hide();
    if (live && gold && seen && !s.bag.on) this.view.carry(b.x, this.w.grid.height(b.x, b.z) - (1 - b.k) * 0.5, b.z, b.h);
  }

  /** (tests) where everything is, game coordinates */
  report() {
    const b = this.bot, s = this.w.round.splash;
    let near = 99; for (const p of this.people) near = Math.min(near, Math.hypot(p.x - b.x, p.z - b.z));
    return { phase: b.phase, lost: b.lost, x: b.x + ORIGIN.x, z: b.z + ORIGIN.z, h: b.h, speed: b.speed, k: b.k, eta: this.eta, free: this.w.grid.isFree(b.x, b.z), nearestGuest: near, people: this.people.length,
      away: Math.hypot(b.x - this.w.player.x, b.z - this.w.player.z), worn: this.worn, count: s.count, tank: s.tank[0], fair: s.fair[0], loose: s.bag.on, bag: s.bag.on ? { x: s.bag.x, z: s.bag.z } : null,
      launched: [...s.launched], landed: [...s.landed], slow: [...s.slow], pace: this.w.player.pace, balls: s.balls.filter((q) => q.on).length, marks: s.marks.filter((q) => q.life > 0).length };
  }
  dispose() {
    const s = this.w.round.splash;
    if (s.wall === this.wall) s.wall = s.stand = null;   // (a walk built after this one keeps its own)
    this.w.round.page = null;
    fanClubGate.block('cops-round', false);
    this.pin.remove();
    this.blue.dispose(); this.gold.dispose();
  }
}
