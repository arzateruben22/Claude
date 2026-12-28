// Chad's "Fan Club" at Vega & Vinnie's (the rules: engine/fan-club.ts; the look and sound: engine/fan-club-view.ts;
// Diamond Boulevard's adapter is lot57/fans.ts). The adapter: who of the bar's guests may be a fan, and moving them the
// way the party guest is moved (crowd.ts fanOn/fanMove/fanOff: the sim leaves a fan alone, drawBodies plays her walk,
// stand or talk, what she held waits in her stash). A walking fan counts as a mover, so fillPeople gives her a body
// within 40 m. Back home she is put in her place (her seat, her spot) with her rest act and carries on.
// Also here: "heart eyes when they talk to him" (the opener when you join or talk, social.ts fanOpener; the walk-by
// hello, the greeting's `fan`), with the limits of engine/fan-club.ts FanHello.
import * as THREE from 'three';
import { FanClub, FanHello, fanClubGate, HELLO_HEARTS, type FanInfo, type FanRoom } from '../../engine/fan-club';
import { FanButton, FanBubbles, FanFx, FanSound, addLifetimePhotos, chadPose, phonePose, handPoint } from '../../engine/fan-club-view';
import { mulberry, hash32 } from '../../engine/sim/rng';
import { womanOf as whoIs } from '../../guests/guest';
import type { Npc } from './crowd';
import type { BarLife } from './life';
import type { BarPlayer } from './player';
import type { Person } from '../../people';

export interface BarFansCtx {
  life: BarLife; player: BarPlayer;
  camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; scene: THREE.Scene;
  isChad: boolean;
  avatar: () => Person | null;
  view: () => 'first' | 'third' | 'overhead';
  walkable: (x: number, z: number) => boolean;
  open: () => boolean;
  paused: () => boolean;
  /** a menu, a sheet, the order sheet, the chat box: the emote isn't offered */
  busy: () => boolean;
  reduced: () => boolean;
  volume: () => number;
  /** the top row's lower edge where a bubble's left is at x (hud.ts topAt) */
  top: (x: number) => number;
}

const womanOf = (n: Npc) => whoIs(n.opts);

export class BarFans {
  readonly club: FanClub<Npc>;
  readonly hello = new FanHello(mulberry(hash32('fan-hello', 7)));
  readonly fx = new FanFx();
  readonly button = new FanButton();
  readonly bubbles: FanBubbles;
  readonly sound: FanSound;
  private move: 'glasses' | 'lapel' | 'point' | null = null; private moveK = 0;
  private phones = new Set<Npc>();
  private phoneList: Npc[] = [];
  private heartsT = new Map<Npc, number>();
  private people: { n: Npc; info: FanInfo }[] = [];
  private chipT = 0;
  constructor(private c: BarFansCtx) {
    this.sound = new FanSound(c.volume);
    this.bubbles = new FanBubbles(c.camera, c.canvas, () => this.button.rect(), c.top, () => 3 - c.life.slabs(), (x, y, w, h) => c.life.speech.over(x, y, w, h));
    c.scene.add(this.fx.root);
    const P = c.player, L = c.life;
    const room: FanRoom<Npc> = {
      venue: 'bar', player: P,
      facing: () => (c.view() === 'third' ? P.heading : P.yaw),
      allowed: () => this.allowed(),
      people: () => this.list(),
      clear: (x, z, n) => c.walkable(x, z) && !L.crowd.bodyNear(x, z, 0.55, n),
      route: (ax, az, bx, bz) => { const p = L.crowd.partyRoute(ax, az, bx, bz); return p ? p.map(([x, z]) => ({ x, z })) : null; },
      pace: 1.25,
      take: (n) => L.crowd.fanOn(n),
      ready: (n) => L.crowd.fanReady(n),
      alive: (n) => !!n.fan && n.mode === 'live' && !n.party.leaving && L.crowd.byId(n.id) === n,
      move: (n, how) => L.crowd.fanMove(n, how),
      home: (n) => L.crowd.fanHome(n),
      release: (n) => L.crowd.fanOff(n),
      hearts: (n, on) => { n.p?.setExpression('hearts', on ? 1 : 0); if (!on) this.heartsT.delete(n); },
      look: (n, at) => L.crowd.social.lookFor(n, at === 'you' ? 'you' : null),
      say: (n, text, s) => { n.p?.say(text, s); n.sayTill = performance.now() / 1000 + s; this.bubbles.say(n.id, text, s, (out) => this.head(n, out)); },
      phone: (n, up) => { if (up) this.phones.add(n); else this.phones.delete(n); },
      flash: (n) => { this.sound.shutter(); if (!c.reduced()) this.fx.spot((out) => this.phoneAt(n, out), 'flash'); },
      chad: (m) => { this.move = m; },
      chadSay: (text, s) => { this.bubbles.say(-1, text, s, (out) => this.chadHead(out)); },
      glint: () => { this.sound.chime(); if (!c.reduced()) this.fx.spot((out) => this.sparkleAt(out), 'sparkle'); },
      photos: (k) => { this.button.photos(k); this.chipT = 0; },
      done: (k) => { addLifetimePhotos(k); this.chipT = 4; },
    };
    this.club = new FanClub<Npc>(room, mulberry(hash32('fans', 7)));
    this.button.onPress = () => this.press();
    this.button.show(this.shown());
    L.fanHello = (members, by) => this.greeting(members, by, true);
    L.fanBusy = () => this.club.busy;
    L.fanLines = () => this.bubbles.shown;
    L.crowd.social.fanOpener = (n, members) => this.greeting(members, n, false);
  }
  press() {
    this.sound.wake();
    const r = this.club.press();
    if (r === 'start' && this.c.player.path) this.c.player.path = null;
    return r;
  }
  shown() { return this.c.isChad && fanClubGate.enabled; }
  private allowed() {
    const c = this.c, P = c.player, L = c.life, S = L.crowd.social;
    // (a game you're playing is a timed on-foot task: no emote; nor in a talk, a visit, the party guest's dance with you)
    return this.shown() && c.open() && !c.paused() && !c.busy() && c.view() !== 'overhead' && !P.seat && !L.games.mine && !L.gameCamOn &&
      !S.exchange && !S.youIn && !S.walkingUp && !L.greet.active && !L.party.withYou && !L.visits.speaker && !L.visits.visitor;
  }
  private list() {
    const out = this.people; out.length = 0;
    const L = this.c.life, S = L.crowd.social;
    for (const n of L.crowd.npcs) {
      if (n.mode !== 'live') continue;
      const w = womanOf(n);
      const withYou = L.visits.visitor === n || L.visits.speaker === n || L.greet.speaker === n || L.party.guest === n || S.exchangeWith === n || S.heldByYou(n);
      const yourGroup = !!n.grp && n.grp === S.youIn;
      const free = !n.path && !n.partying && !n.fan && !n.party.leaving && !n.hiddenUntil && n.act?.stage === 'do' && n.act.action !== 'game' && !!n.slot;
      out.push({ n, info: { woman: w.woman, age: w.age, staff: false, withYou, yourGroup, free } });
    }
    return out;
  }
  private head(n: Npc, out: THREE.Vector3) {
    if (n.p && n.p.group.visible) { n.p.eyes(out); out.y += 0.32; } else out.set(n.x, n.y + 2.0, n.z);
    return true;
  }
  private chadHead(out: THREE.Vector3) {
    const p = this.c.avatar(), P = this.c.player;
    if (this.c.view() !== 'third' || !p) { out.set(P.x + Math.sin(P.yaw) * 1.4, P.y + 1.55, P.z + Math.cos(P.yaw) * 1.4); return true; }
    p.eyes(out); out.y += 0.35; return true;
  }
  private phoneAt(n: Npc, out: THREE.Vector3) { if (!n.p || !n.p.group.visible || !handPoint(n.p, out)) return false; out.y += 0.2; out.x += Math.sin(n.heading) * 0.05; out.z += Math.cos(n.heading) * 0.05; return true; }
  private sparkleAt(out: THREE.Vector3) {
    const P = this.c.player, p = this.c.avatar(), cam = this.c.camera;
    if (this.c.view() !== 'third' || !p) { out.set(0.12, 0.33, -1).applyMatrix4(cam.matrixWorld); return true; }
    p.eyes(out);
    const h = P.heading; out.x += Math.sin(h) * 0.12 - Math.cos(h) * 0.035; out.z += Math.cos(h) * 0.12 + Math.sin(h) * 0.035; out.y += 0.01;
    return true;
  }
  /** a woman who opens a talk with him or says hello as he walks by: a fan greeting with heart eyes (null: the usual) */
  greeting(members: readonly Npc[], by: Npc, walkBy: boolean): { by: Npc; line: string } | null {
    if (!this.shown()) return null;
    let who: Npc | null = womanOf(by).woman ? by : null;
    if (!who) for (const m of members) if (womanOf(m).woman && !m.fan) { who = m; break; }
    if (!who || who.fan) return null;
    if (walkBy && !this.hello.walkBy(who.id)) return null;
    who.p?.setExpression('hearts', 1); this.heartsT.set(who, HELLO_HEARTS);
    return { by: who, line: this.hello.line() };
  }
  /** after the crowd's bodies are drawn (life.update): the emote's step (not while paused), his move, the phones,
   *  the flashes, the bubbles, the button */
  update(dt: number) {
    const paused = this.c.paused(), P = this.c.player, av = this.c.avatar();
    if (!paused) {
      this.club.tick(dt); this.hello.tick(dt);
      for (const [n, t] of this.heartsT) { const l = t - dt; if (l <= 0) { this.heartsT.delete(n); if (!n.fan) n.p?.setExpression('hearts', 0); } else this.heartsT.set(n, l); }
    }
    // (a body built after her hearts came on: the hearts on it too)
    for (const f of this.club.fans) if (f.n.p && !f.n.p.group.userData.hearts && this.club.heartsOn(f)) f.n.p.setExpression('hearts', 1);
    // (his move is the right arm's: not with a glass in that hand, which stayed behind in the air, 2026-12-28)
    const want = this.move && this.c.view() === 'third' && P.speed < 0.3 && !this.c.life.held.drink ? 1 : 0;
    this.moveK += (want - this.moveK) * Math.min(1, dt * 7);
    if (av && this.moveK > 0.01 && this.move) chadPose(av, this.move, this.moveK);
    const list = this.phoneList; list.length = 0;
    for (const n of this.phones) { if (n.p && n.p.group.visible) { phonePose(n.p, 1); list.push(n); } }
    this.fx.phonesAt(list.length, (k, out) => { const n = list[k]; if (!n.p || !handPoint(n.p, out)) return NaN; out.y += 0.13; out.x += Math.sin(n.heading) * 0.03; out.z += Math.cos(n.heading) * 0.03; return n.heading; });
    this.fx.setScale(this.c.canvas.clientHeight, this.c.camera.fov);
    this.fx.update(paused ? 0 : dt);
    this.bubbles.update(paused ? 0 : dt);
    const on = this.shown();
    this.button.show(on);
    if (on) {
      const r = this.club.ring; this.button.ring(r.kind, r.k);
      if (this.club.running) this.button.photos(this.club.photos);
      else if (this.chipT > 0) { this.chipT -= dt; if (this.chipT <= 0) this.button.photos(null); }
    }
    if (!fanClubGate.enabled && this.club.running) this.club.wrap('blocked');
  }
  cancel() { this.club.cancel(); this.phones.clear(); this.fx.clear(); this.bubbles.clear(); this.move = null; }
  report() {
    return { ...this.club.report(), shown: this.button.visible, allowed: this.allowed(), bubbles: this.bubbles.rects(), maxBubbles: this.bubbles.maxShown, phones: this.fx.phonesUp, flashesDrawn: this.fx.flashes, lit: this.fx.lit, phone0: this.fx.phoneProbe(), sparkles: this.fx.sparkles, sound: { ...this.sound.played }, move: this.move, moveK: +this.moveK.toFixed(2), hello: this.hello.report(), gate: fanClubGate.enabled };
  }
  eligibleNow() { return this.list().filter((p) => p.info.woman && p.info.free && !p.info.staff && !p.info.withYou && !p.info.yourGroup).map((p) => ({ id: p.n.id, name: p.n.name, x: p.n.x, z: p.n.z, seated: this.c.life.crowd.seatedAt(p.n) })); }
}
