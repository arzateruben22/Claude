// Chad's "Fan Club" at Diamond Boulevard (the rules: engine/fan-club.ts; the look and sound: engine/fan-club-view.ts).
// The adapter: who of Diamond Boulevard's people may be a fan, and moving them with the crowd's own paths. A fan is out
// of her circle or her seat the way the party guest is (lot57/npcs.ts fanOn/fanMove/fanOff, on the same `away` path:
// her group's talk carries on without her, the walk grid opens her spot, the greeting and the visits leave her be); the
// crowd animates her walk (posed at 30 Hz while she moves, as every walker within 40 m) and the engine moves her body
// along a walk-grid path. Back home she is put in her circle slot or her seat and carries on.
// Also here: "heart eyes when they talk to him" (the opener when you join a circle, and the walk-by hello: the
// greeting's engine asks `hello()`), with the rate limits of engine/fan-club.ts FanHello.
import * as THREE from 'three';
import { FanClub, FanHello, fanClubGate, HELLO_HEARTS, type FanInfo, type FanRoom } from '../engine/fan-club';
import { FanButton, FanBubbles, FanFx, FanSound, addLifetimePhotos, chadPose, phonePose, handPoint } from '../engine/fan-club-view';
import { mulberry, hash32 } from '../engine/sim/rng';
import { womanOf as whoIs } from '../guests/guest';
import { ROW, ROW_V } from '../blocky/faces';
import type { Crowd, Npc } from './npcs';
import type { Player } from './player';
import type { Doings } from './doings';
import type { Hud } from './hud';
import type { Person } from '../people';

export interface LotFansCtx {
  player: Player; hud: Hud; doings: Doings; crowd: () => Crowd;
  camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; scene: THREE.Scene;
  /** the player is Chad */
  isChad: boolean;
  avatar: () => Person | null;
  route: (ax: number, az: number, bx: number, bz: number) => [number, number][] | null;
  walkable: (x: number, z: number) => boolean;
  open: () => boolean;
  reduced: () => boolean;
  /** the sound slider's level for effects (0 when muted or paused) */
  volume: () => number;
  refreshPeople: () => void;
}

const womanOf = (n: Npc) => whoIs(n.opts);

export class LotFans {
  readonly club: FanClub<Npc>;
  readonly hello = new FanHello(mulberry(hash32('fan-hello', 57)));
  readonly fx = new FanFx();
  readonly button = new FanButton();
  readonly bubbles: FanBubbles;
  readonly sound: FanSound;
  /** Chad's move now and its blend (0..1) */
  private move: 'glasses' | 'lapel' | 'point' | null = null; private moveK = 0; private moveT = 0;
  private phones = new Set<Npc>();
  private heartsT = new Map<Npc, number>();
  private people: { n: Npc; info: FanInfo }[] = [];
  private chipT = 0;
  constructor(private c: LotFansCtx) {
    this.sound = new FanSound(c.volume);
    this.bubbles = new FanBubbles(c.camera, c.canvas, () => this.button.rect(), () => { const t = document.getElementById('tr'); const n = c.hud.notice; return Math.max(t ? t.getBoundingClientRect().bottom : 60, n && !n.foot ? n.bottom : 0); }, () => 3 - c.hud.slabs);
    c.scene.add(this.fx.root);
    const P = c.player;
    const room: FanRoom<Npc> = {
      venue: 'lot', player: P,
      facing: () => P.heading,
      allowed: () => this.allowed(),
      people: () => this.list(),
      clear: (x, z, n) => c.walkable(x, z) && !c.crowd().bodyNear(x, z, 0.55, n),
      route: (ax, az, bx, bz) => { const p = c.route(ax, az, bx, bz); return p ? p.map(([x, z]) => ({ x, z })) : null; },
      pace: 1.25,
      take: (n) => { c.crowd().fanOn(n); c.refreshPeople(); },
      ready: (n) => !n.p.rising?.(),
      alive: (n) => n.shown && !!n.fan && c.crowd().npcs.includes(n),
      move: (n, how) => c.crowd().fanMove(n, how),
      home: (n) => (n.seat && n.mode === 'seat' ? { x: n.seat.ax, z: n.seat.az, heading: n.seat.face } : { x: n.tx, z: n.tz, heading: n.th }),
      release: (n) => { c.crowd().fanOff(n); c.refreshPeople(); },
      hearts: (n, on) => { n.p.setExpression('hearts', on ? 1 : 0); this.viewHearts(n, on); if (!on) this.heartsT.delete(n); },
      look: (n, at) => c.crowd().partyLook(n, at === 'you' ? 'you' : null),
      say: (n, text, s) => { c.crowd().sayLine(n, text, s); this.bubbles.say(n.id, text, s, (out) => this.head(n, out)); },
      phone: (n, up) => { if (up) this.phones.add(n); else this.phones.delete(n); },
      flash: (n) => { this.sound.shutter(); if (!c.reduced()) this.fx.spot((out) => this.phoneAt(n, out), 'flash'); },
      chad: (m) => { this.move = m; this.moveT = 0; },
      chadSay: (text, s) => { this.bubbles.say(-1, text, s, (out) => this.chadHead(out)); },
      glint: () => {
        this.sound.chime();
        if (!c.reduced()) this.fx.spot((out) => this.sparkleAt(out), 'sparkle');
      },
      photos: (k) => { this.button.photos(k); this.chipT = 0; },
      done: (k) => { addLifetimePhotos(k); this.chipT = 4; },
    };
    this.club = new FanClub<Npc>(room, mulberry(hash32('fans', 57)));
    this.button.onPress = () => this.press();
    this.button.show(this.shown());
  }
  /** the button's press (and F) */
  press() {
    this.sound.wake();
    const r = this.club.press();
    if (r === 'start' && this.c.player.path) { this.c.player.path = null; }
    return r;
  }
  /** shown: the player is Chad, the gate is open, on foot at an open venue, not seated or in a talk */
  shown() { return this.c.isChad && fanClubGate.enabled; }
  private allowed() {
    const c = this.c, P = c.player, d = c.doings, hud = c.hud;
    return this.shown() && c.open() && !hud.paused && !hud.orderOpen && !P.seat && !d.joined && !d.pending && !d.greet.active && !d.party.withYou && !d.visits.speaker;
  }
  /** everyone who might be a fan, with what the venue knows (written into one list, reused) */
  private list() {
    const out = this.people; out.length = 0;
    const d = this.c.doings, C = this.c.crowd();
    for (const n of C.npcs) {
      if (!n.shown) continue;
      const w = womanOf(n), g = n.group;
      const staff = n.role !== 'regular' && n.role !== 'walker';
      const withYou = d.visits.visitor === n || d.visits.speaker === n || d.greet.speaker === n || d.party.guest === n || (!!g && !!g.talk && g.talk.stage !== 'done');
      const yourGroup = !!g && (g === d.joined || g === d.pending || g.you !== null);
      // free: a guest here (not a walker on the street), in her place, not walking in or out, not someone else's turn
      const free = n.role === 'regular' && !n.route && !n.away && !n.fan && n.placed && !!g && g.active && g.ready && g.party.state === 'here' && !g.hush && !n.closeUp;
      out.push({ n, info: { woman: w.woman, age: w.age, staff, withYou, yourGroup, free } });
    }
    return out;
  }
  private head(n: Npc, out: THREE.Vector3) { if (!n.shown) return false; n.p.eyes(out); out.y += 0.32; return true; }
  private chadHead(out: THREE.Vector3) {
    const p = this.c.avatar(), P = this.c.player;
    if (P.view === 'first' || !p) { out.set(P.x + Math.sin(P.yaw) * 1.4, P.y + 1.55, P.z + Math.cos(P.yaw) * 1.4); return true; }
    p.eyes(out); out.y += 0.35; return true;
  }
  private phoneAt(n: Npc, out: THREE.Vector3) { if (!n.shown || !handPoint(n.p, out)) return false; out.y += 0.2; out.x += Math.sin(n.heading) * 0.05; out.z += Math.cos(n.heading) * 0.05; return true; }
  /** the glint: on his right lens in third person; at the top of the view in first person */
  private sparkleAt(out: THREE.Vector3) {
    const P = this.c.player, p = this.c.avatar(), cam = this.c.camera;
    if (P.view === 'first' || !p) { out.set(0.12, 0.33, -1).applyMatrix4(cam.matrixWorld); return true; }
    p.eyes(out);
    const h = P.heading; out.x += Math.sin(h) * 0.12 - Math.cos(h) * 0.035; out.z += Math.cos(h) * 0.12 + Math.sin(h) * 0.035; out.y += 0.01;
    return true;
  }
  /** a woman who opens a talk with him or says hello as he walks by: a fan greeting with heart eyes (null: the normal
   *  one). `walkBy` applies the rate limits */
  greeting(members: readonly Npc[], by: Npc, walkBy: boolean): { by: Npc; line: string } | null {
    if (!this.shown()) return null;
    let who: Npc | null = womanOf(by).woman ? by : null;
    if (!who) for (const m of members) if (womanOf(m).woman && !m.fan) { who = m; break; }
    if (!who || who.fan) return null;
    if (walkBy && !this.hello.walkBy(who.id)) return null;
    who.p.setExpression('hearts', 1); this.heartsT.set(who, HELLO_HEARTS);
    return { by: who, line: this.hello.line() };
  }
  /**
   * Heart eyes on the crowd's own level-1 body. Diamond Boulevard draws a guest near you with a copy of their LOD 1
   * made off the main thread (crowdview.ts `m1`), which the Person's face rows don't reach (it never blinks or talks
   * either): its face decal's vertices (the ones in the atlas's top row) are moved to the hearts row and back here.
   * Each geometry is read once; nothing allocates after that.
   */
  private viewFaces = new WeakMap<THREE.BufferGeometry, { verts: Uint32Array; base: Float32Array; row: number }>();
  private viewHearts(n: Npc, on: boolean) {
    // (a guest's level-1 body shares their face's numbers with the far one, blocky/guest-faces.ts: nothing to move)
    const m = n.m1; if (!m || n.p.group.userData.faceU) return;
    const g = m.geometry, uv = g.attributes.uv as THREE.BufferAttribute | undefined; if (!uv) return;
    let f = this.viewFaces.get(g);
    if (!f) {
      const lim = 1 - ROW_V + 1e-4; let k = 0;
      for (let i = 0; i < uv.count; i++) if (uv.getY(i) > lim) k++;
      f = { verts: new Uint32Array(k), base: new Float32Array(k), row: 0 }; k = 0;
      for (let i = 0; i < uv.count; i++) { const y = uv.getY(i); if (y > lim) { f.verts[k] = i; f.base[k++] = y; } }
      this.viewFaces.set(g, f);
    }
    const row = on ? ROW.hearts : ROW.drawn;
    if (f.row === row || !f.verts.length) return;
    for (let i = 0; i < f.verts.length; i++) uv.setY(f.verts[i], f.base[i] - row * ROW_V);
    uv.needsUpdate = true; f.row = row;
  }
  /** the world's step (the page's worldStep: not while paused) */
  tick(dt: number) {
    this.club.tick(dt); this.hello.tick(dt);
    for (const [n, t] of this.heartsT) { const l = t - dt; if (l <= 0) { this.heartsT.delete(n); if (!n.fan) { n.p.setExpression('hearts', 0); this.viewHearts(n, false); } } else this.heartsT.set(n, l); }
  }
  /** after the avatar's and the crowd's animation: his move, the phones, the flashes, the bubbles, the button */
  post(dt: number) {
    const P = this.c.player, av = this.c.avatar();
    // his move: in third person only (first person skips the hand: the sparkle shows at the top of the view), and not with something
    // in that hand, which stayed behind in the air (2026-12-28)
    this.moveT += dt;
    const want = this.move && P.view === 'third' && P.speed < 0.3 && !this.c.doings.held ? 1 : 0;
    this.moveK += (want - this.moveK) * Math.min(1, dt * 7);
    if (av && this.moveK > 0.01 && this.move) chadPose(av, this.move, this.moveK);
    // (a level-1 body built after her hearts came on: the hearts on it too)
    for (const f of this.club.fans) if (f.stage !== 'gone') this.viewHearts(f.n, !!f.n.p.group.userData.hearts);
    for (const n of this.heartsT.keys()) this.viewHearts(n, true);
    // the phones up in the fans' hands
    let i = 0;
    for (const n of this.phones) { if (n.shown) phonePose(n.p, 1); i++; }
    const list = this.phoneList; list.length = 0; for (const n of this.phones) list.push(n);
    this.fx.phonesAt(list.length, (k, out) => { const n = list[k]; if (!n.shown || !handPoint(n.p, out)) return NaN; out.y += 0.13; out.x += Math.sin(n.heading) * 0.03; out.z += Math.cos(n.heading) * 0.03; return n.heading; });
    this.fx.setScale(this.c.canvas.clientHeight, this.c.camera.fov);
    this.fx.update(dt);
    this.bubbles.update(dt);
    // the button and its ring, the photo chip (kept up a few seconds after the end)
    const on = this.shown();
    this.button.show(on);
    if (on) {
      const r = this.club.ring; this.button.ring(r.kind, r.k);
      if (this.club.running) this.button.photos(this.club.photos);
      else if (this.chipT > 0) { this.chipT -= dt; if (this.chipT <= 0) this.button.photos(null); }
    }
    if (!fanClubGate.enabled && this.club.running) this.club.wrap('blocked');
    void i;
  }
  private phoneList: Npc[] = [];
  /** let everyone go at once (closing time, a rebuilt crowd) */
  cancel() { this.club.cancel(); this.phones.clear(); this.fx.clear(); this.bubbles.clear(); this.move = null; }
  report() {
    return { ...this.club.report(), shown: this.button.visible, allowed: this.allowed(), bubbles: this.bubbles.rects(), maxBubbles: this.bubbles.maxShown, phones: this.fx.phonesUp, flashesDrawn: this.fx.flashes, lit: this.fx.lit, phone0: this.fx.phoneProbe(), sparkles: this.fx.sparkles, sound: { ...this.sound.played }, move: this.move, moveK: +this.moveK.toFixed(2), hello: this.hello.report(), gate: fanClubGate.enabled };
  }
  /** for the checks: the people who could be fans now, in game-free local coordinates */
  eligibleNow() { return this.list().filter((p) => p.info.woman && p.info.free && !p.info.staff && !p.info.withYou && !p.info.yourGroup).map((p) => ({ id: p.n.id, name: p.n.name, x: p.n.x, z: p.n.z, seated: p.n.pose === 'sit' })); }
}
