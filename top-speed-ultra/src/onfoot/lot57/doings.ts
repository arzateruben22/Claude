// Things to do at Lot 57 (PROJECT_OC_ON_FOOT.md, "What you can do" and "Controls"): the context actions that appear
// when you're in range (Sit and Stand, Order and Pick up, Join and Leave, Drive), the order-and-pick-up beat with a
// held item afterwards, and joining a group's circle. One action button shows the best thing to do where you are;
// a second, smaller one appears when two make sense (Order and Sit at the bar).
//
// Nothing can be done through a wall: every action needs a clear line from you to what it acts on, tested in 2D
// against the walls, fences, gates, glass, doors, trucks, tanks and buildings (the colliders), as well as being in
// range. The test hooks can stretch the ranges (`reach`) to show that the line test, not only the distance, holds.
import { ChatBox, Replies, maskLine, CHAT_MAX } from '../venues/sportsbar/chat';
import { TYPED, CAR_NAMES } from './talk';
import { GuestVisits } from '../engine/guest-visits';
import { Greeter, PartyGuest, type Circle } from '../engine/onfoot-social';
import { mulberry, hash32 } from '../engine/sim/rng';
import * as THREE from 'three';
import type { Player } from './player';
import type { Venue, Seat, CounterSpot } from './venue';
import type { ColliderSet } from './collide';
import type { Hud } from './hud';
import { Items, ItemId, MENUS, Counter, itemName, isDrink, formOf } from './items';
import { Crowd, Group, Npc, holdPose, placeHeld, poseBones, type PoseBones } from './npcs';
import { blocksSight } from './sight';
import { bring } from '../engine/hold-pose';
import type { Person } from '../people';

export type ActLabel = 'Studio' | 'Decorate' | 'Pick up' | 'Leave' | 'Stand' | 'Drive' | 'Order' | 'Join' | 'Sit';

export { blocksSight };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const RANGE = { seat: 1.4, counter: 1.5, join: 2.2, pick: 1.8 };

interface Order {
  c: CounterSpot; menu: Counter; stage: 'choosing' | 'making' | 'ready'; item: ItemId | null; t: number; dur: number; z: number; served: THREE.Group | null; doneT: number;
  /** the staff member has reached the taps or the flat-top and started on it (the 4 to 8 s count from here) */
  started: boolean; waitT: number;
}
interface Held { id: ItemId; fp: THREE.Group; tp: THREE.Group }

export interface DoCtx {
  player: Player; venue: Venue; set: ColliderSet; items: Items; hud: Hud;
  scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  crowd: () => Crowd;
  door: { x: number; z: number };
  /** re-plan the walk grid round the people (after a circle re-spaces) */
  refreshPeople: () => void;
  /** movement and look on or off (while the order sheet is up) */
  inputEnabled: (on: boolean) => void;
  focusView: () => void;
  rand: () => number;
  open: () => boolean;
  outfit: string;
  voiceGain: () => number;
  /** a finger or a mouse button is on the view now */
  viewHeld: () => boolean;
  /** (2026-12-16, the greeting and the party guest) the clock's hour, reduced motion, a short walk on the walk grid
   *  (straight when it's clear) and whether a spot is free to stand on */
  hour: () => number;
  reduced: () => boolean;
  route: (ax: number, az: number, bx: number, bz: number) => [number, number][] | null;
  walkable: (x: number, z: number) => boolean;
}

export class Doings {
  reach = 1;
  order: Order | null = null;
  held: Held | null = null;
  /** the group you're in, and the one you're walking to join */
  joined: Group | null = null; pending: Group | null = null;
  /** what the buttons offer now and what each acts on */
  readonly avail: [ActLabel | null, ActLabel | null] = [null, null];
  target: { seat: Seat | null; counter: CounterSpot | null; group: Group | null } = { seat: null, counter: null, group: null };
  /** what was done, for the hooks */
  log: string[] = [];
  private staffTalkT: number[] = [];
  private _v = new THREE.Vector3(); private _w = new THREE.Vector3(); private _q = new THREE.Quaternion(); private _ax = new THREE.Vector3();
  private bob = 0;
  /** the order chip as last written (the HUD is touched only when its text or its progress step changes) */
  private chipKind = ''; private chipId: ItemId | null = null; private chipFor: Order | null = null; private chipStep = -1;
  /** how many of the pair available() has filled */
  private availK = 0;

  readonly visits: GuestVisits<Npc>;
  /** (owner, 2026-12-16) talking groups notice you, and the party guest (engine/onfoot-social.ts) */
  readonly greet: Greeter<Npc>;
  readonly party: PartyGuest<Npc>;
  /** (2026-12-21, Chad's "Fan Club", lot57/fans.ts) the walk-by hello's fan greeting, and the emote running (the
   *  greeting, the party guest and the visits wait while it does) */
  fanHello: ((members: readonly Npc[], by: Npc) => { by: Npc; line: string } | null) | null = null;
  fanBusy: () => boolean = () => false;
  constructor(private c: DoCtx) {
    const { player, hud } = c;
    this.visits = new GuestVisits<Npc>({
      player, set: c.set, guests: () => c.crowd().npcs,
      audible: n => n.shown && n.role === 'regular' && !!n.group?.ready && n.group.active && !n.away &&
        Math.hypot(player.x - n.x, player.z - n.z) < 4.8 && this.canSee(n.x, n.z),
      standing: n => n.mode === 'circle' && n.placed && n.shown && !n.route && !n.away &&
        n.group?.you === null && !n.group.talk && c.crowd().npcs.includes(n),
      busy: () => !!hud.captionText || hud.repliesShown || hud.orderOpen || !!this.joined || !!this.pending || this.greet.active || this.party.withYou,
      nearby: n => {
        const lawn = c.venue.spots.some(s => s.kind === 'game' && Math.hypot(s.x - n.x, s.z - n.z) < 9);
        return { game: 'bag toss', playing: lawn ? 'Off the back of the board counts for style, right?' : undefined,
          tv: lawn ? undefined : 'Look at that Pursuit shot on the TV. Think you could lose them?' };
      },
      voiceGain: c.voiceGain, outfit: c.outfit, car: CAR_NAMES[c.crowd().car] ?? 'ride',
      say: (n, line, time) => { n.p.say(line, time); hud.caption(n.name, line, time); },
      hush: (n, line) => hud.hushCaption(n.name, line),
      you: line => hud.caption('You', line, 1.25),
      chips: pair => hud.replies(pair),
    });
    const crowd = () => c.crowd();
    const groupOf = (id: number) => crowd().groups.find((g) => g.id === id);
    // (the seeds are their own: nothing here draws from the page's Math.random or the crowd's generator)
    this.greet = new Greeter<Npc>({
      player, venue: 'lot',
      facing: () => (player.view === 'third' ? player.heading : player.yaw),
      groups: () => this.circles(false),
      free: () => this.socialFree(),
      quiet: () => !hud.captionText && !hud.repliesShown && !this.visits.speaker && !this.visits.visitor && !this.party.withYou,
      sees: (x, z) => this.canSee(x, z),
      hour: c.hour,
      say: (n, text, s, toYou) => this.socialSay(n, text, s, toYou),
      you: (line) => hud.caption('You', line, 1.25),
      chips: (pair) => hud.replies(pair),
      attend: (n, to) => crowd().attend(n, to),
      hush: (id, on) => { const g = groupOf(id); if (g) crowd().hush(g, 1, on); },
      fan: (members, by) => this.fanHello?.(members, by) ?? null,
    }, mulberry(hash32('greet', 57)));
    this.party = new PartyGuest<Npc>({
      player, venue: 'lot',
      lively: () => { if (!c.open()) return false; let k = 0; for (const g of crowd().groups) if (g.active && g.ready) k++; return k >= 3; },
      recruit: () => this.recruitParty(),
      alive: (n) => n.shown && !!n.away && !!n.group?.active && crowd().npcs.includes(n),
      home: (n) => ({ x: n.tx, z: n.tz, heading: n.th }),
      release: (n) => { crowd().partyOff(n); c.refreshPeople(); },
      groups: () => this.circles(true),
      route: (ax, az, bx, bz) => { const p = c.route(ax, az, bx, bz); return p ? p.map(([x, z]) => ({ x, z })) : null; },
      walkable: c.walkable,
      bodyNear: (x, z, r, not) => crowd().bodyNear(x, z, r, not),
      free: () => this.socialFree(),
      quiet: () => !hud.captionText && !hud.repliesShown && !this.visits.speaker && !this.visits.visitor && !this.greet.active,
      // (repair: a chat box open to him, not any chat box)
      typing: () => !!this.chat?.open && this.typingTo === this.party.guest,
      reduced: c.reduced,
      move: (n, how) => crowd().partyMove(n, how),
      look: (n, to) => crowd().partyLook(n, to),
      say: (n, text, s, toYou) => this.socialSay(n, text, s, toYou),
      react: (m, kind, guest) => { if (kind === 'groan' || kind === 'shake') crowd().react(m, kind); else crowd().attend(m, kind === 'watch' ? guest : null); },
      you: (line) => hud.caption('You', line, 1.25),
      chips: (pair) => hud.replies(pair),
      hush: (id, on) => { const g = groupOf(id); if (g) crowd().hush(g, 2, on); },
    }, mulberry(hash32('party', 57)));
    c.hud.onOrderPick = (id) => this.pick(id);
    c.hud.onOrderClose = () => this.closeSheet();
    c.hud.onReply = (i) => this.reply(i);
    c.hud.onType = () => this.openType();
    c.hud.onDismiss = () => this.dismiss();
    c.player.onArrive = (g) => {
      if (g.join !== undefined) this.arriveJoin(g.join);
      else if (g.counter) { const cs = this.c.venue.counters.find((k) => k.id === g.counter); if (cs && this.inRange(cs)) this.startOrder(cs); }
    };
  }

  // ------------------------------------------------------------------------------------------ line of sight, range
  /** a clear line from you to (x, z): no wall, fence, glass, door, truck or building between */
  canSee(x: number, z: number, from?: { x: number; z: number }) {
    const p = from ?? this.c.player;
    return this.c.set.ray(p.x, p.z, x, z, blocksSight) >= 1;
  }
  /** the nearest point of a counter's serving edge to you */
  counterPoint(cs: CounterSpot, at?: { x: number; z: number }) { const p = at ?? this.c.player; return { x: cs.x, z: clamp(p.z, cs.z0, cs.z1) }; }
  inRange(cs: CounterSpot, at?: { x: number; z: number }) {
    const p = at ?? this.c.player, q = this.counterPoint(cs, p);
    if ((p.x - cs.x) * cs.side < -0.05) return false;                         // you're on the staff's side of it
    return Math.hypot(p.x - q.x, p.z - q.z) <= RANGE.counter * this.reach && this.canSee(q.x + cs.side * 0.12, q.z, p);
  }
  nearCounter(at?: { x: number; z: number }) { for (const cs of this.c.venue.counters) if (this.inRange(cs, at)) return cs; return null; }
  nearSeat(at?: { x: number; z: number }) {
    const p = at ?? this.c.player;
    let best: Seat | null = null, bd = RANGE.seat * this.reach;
    const taken = this.c.crowd().taken;
    for (const s of this.c.venue.seats) {
      // (not your own, and not one a guest is in or walking to)
      if (this.c.player.seat === s || taken.has(s.id)) continue;
      const d = Math.min(Math.hypot(s.ax - p.x, s.az - p.z), Math.hypot(s.x - p.x, s.z - p.z) + 0.2);
      if (d < bd && this.canSee(s.x, s.z, p)) { bd = d; best = s; }
    }
    return best;
  }
  nearGroup(at?: { x: number; z: number }) {
    const p = at ?? this.c.player;
    let best: Group | null = null, bd = RANGE.join * this.reach;
    for (const g of this.c.crowd().groups) {
      // (standing circles that are all here: a seated group stays at its table, a party walking in isn't one yet)
      if (!g.active || g.seated || !g.ready || !g.members.some(m => !m.away)) continue;
      const d = Math.hypot(p.x - g.cx, p.z - g.cz) - g.r;
      if (d < bd && this.canSee(g.cx, g.cz, p)) { bd = d; best = g; }
    }
    return best;
  }
  canPick(at?: { x: number; z: number }) {
    const o = this.order, p = at ?? this.c.player;
    if (!o || o.stage !== 'ready' || !o.served) return false;
    return Math.hypot(p.x - o.served.position.x, p.z - o.served.position.z) <= RANGE.pick * this.reach && this.canSee(o.served.position.x, o.served.position.z, p);
  }
  private nearCar() { return Math.hypot(this.c.door.x - this.c.player.x, this.c.door.z - this.c.player.z) < 1.8; }

  /** what the buttons offer here (the shared pair, rewritten each call) */
  available(): [ActLabel | null, ActLabel | null] {
    // (called every frame: the pair is written in place, the first two that apply, nothing allocated)
    const P = this.c.player;
    this.avail[0] = null; this.avail[1] = null; this.availK = 0;
    this.target.seat = null; this.target.counter = null; this.target.group = null;
    if (this.canPick()) this.put('Pick up');
    if (this.joined) this.put('Leave');
    else if (P.seat) {
      // seated: Stand first; on a bar stool, Order as the second, smaller button (the bartender comes to you)
      this.put('Stand');
      const cs = this.availK < 2 && P.seat.at === 'bar' && !this.order ? this.nearCounter() : null;
      if (cs) { this.target.counter = cs; this.put('Order'); }
    } else if (this.nearCar()) this.put('Drive');
    else {
      // (with an order waiting elsewhere, Order still shows here: pressing it says where yours is)
      const cs = this.nearCounter();
      if (cs && (!this.order || this.order.c !== cs)) { this.target.counter = cs; this.put('Order'); }
      const g = this.availK < 2 && !this.pending ? this.nearGroup() : null;
      if (g) { this.target.group = g; this.put('Join'); }
      const s = this.availK < 2 ? this.nearSeat() : null;
      if (s) { this.target.seat = s; this.put('Sit'); }
    }
    return this.avail;
  }
  private put(l: ActLabel) { if (this.availK < 2) this.avail[this.availK++] = l; }

  /** do what a button says; returns what was done (for the hooks), or null */
  act(label: ActLabel | null): string | null {
    if (!label) return null;
    const P = this.c.player;
    switch (label) {
      case 'Studio': case 'Decorate': return null; // local view handles the walk and the print book
      case 'Pick up': return this.pickUp() ? 'pickup' : null;
      case 'Leave': return this.leave() ? 'leave' : null;
      case 'Stand': if (!P.seat) return null; P.stand(); return 'stand';
      case 'Drive': this.c.hud.toast('To drive, open Diamond Boulevard from the game.', 4.5); return 'drive';
      case 'Order': { const cs = this.target.counter ?? this.nearCounter(); return cs && this.startOrder(cs) ? 'order' : null; }
      case 'Join': { const g = this.target.group ?? this.nearGroup(); return g && this.join(g) ? 'join' : null; }
      case 'Sit': { const s = this.target.seat ?? this.nearSeat(); if (!s) return null; P.sit(s); this.c.hud.fadeHint(); return 'sit'; }
    }
    return null;
  }

  // ------------------------------------------------------------------------------------------ ordering
  private staffOf(cs: CounterSpot): Npc | null { return this.c.crowd().staff[this.c.venue.counters.indexOf(cs)] ?? null; }
  private staffSay(cs: CounterSpot, text: string, caption = true) {
    const n = this.staffOf(cs); if (!n) return;
    const s = clamp(1 + text.length * 0.055, 1.3, 4);
    n.speaking = true; n.p.setExpression('talking', 0.7); n.p.say(text, s);
    this.staffTalkT[this.c.venue.counters.indexOf(cs)] = s;
    const P = this.c.player;
    if (caption && Math.hypot(P.x - cs.x, P.z - (cs.z0 + cs.z1) / 2) < 14) this.c.hud.caption(cs.id === 'bar' ? 'Bartender' : 'Cook', text, s + 0.8);
  }
  startOrder(cs: CounterSpot): boolean {
    if (!this.c.crowd().staff.length) return false;
    if (this.order && this.order.stage !== 'choosing') { this.c.hud.toast(this.order.stage === 'ready' ? `Your ${itemName(this.order.item!)} is waiting at ${this.where(this.order.c)}.` : `Your ${itemName(this.order.item!)} is on its way.`, 3); return false; }
    const n = this.staffOf(cs), post = n ? this.c.crowd().post(n) : null;
    const z = clamp(this.c.player.z, post ? post.z0 : cs.z0, post ? post.z1 : cs.z1);
    this.order = { c: cs, menu: MENUS[cs.id], stage: 'choosing', item: null, t: 0, dur: 0, z, served: null, doneT: 0, started: false, waitT: 0 };
    if (n && post) { n.tx = post.x; n.tz = z; n.th = post.face; n.look = this.c.crowd().you; }
    this.c.hud.openOrder(this.order.menu, cs.id === 'bar' ? 'Bartender' : 'Cook');
    this.c.inputEnabled(false);
    this.staffSay(cs, this.order.menu.hello, false);
    this.log.push(`order ${cs.id}`);
    return true;
  }
  private where(cs: CounterSpot) { return cs.id === 'bar' ? 'the bar' : cs.label; }
  /** an item picked on the sheet: the staff make it (4 to 8 s) */
  pick(id: ItemId): boolean {
    const o = this.order; if (!o || o.stage !== 'choosing' || !o.menu.items.some((i) => i.id === id)) return false;
    o.item = id; o.stage = 'making'; o.t = 0; o.dur = 4 + this.c.rand() * 4; o.started = false; o.waitT = 0;
    this.c.hud.closeOrder(); this.c.inputEnabled(true); this.c.focusView();
    const n = this.staffOf(o.c), post = n ? this.c.crowd().post(n) : null;
    if (n && post) { n.tx = post.workX; n.tz = o.z; n.th = post.workFace; n.look = null; }
    this.staffSay(o.c, o.c.id === 'bar' ? 'Coming right up.' : 'You got it.');
    const avatar=this.c.player;
    if(!this.held&&!avatar.reducedMotion&&!avatar.seat)avatar.person?.gesture?.('pay');
    this.log.push(`pick ${id}`);
    return true;
  }
  closeSheet() {
    const o = this.order; if (!o || o.stage !== 'choosing') { this.c.hud.closeOrder(); return; }
    this.c.hud.closeOrder(); this.c.inputEnabled(true); this.c.focusView();
    this.staffSay(o.c, 'No rush.');
    this.goHome(o.c);
    this.order = null;
  }
  private goHome(cs: CounterSpot) { const n = this.staffOf(cs); if (!n) return; const post = this.c.crowd().post(n); n.tx = post.x; n.tz = post.z; n.th = post.face; n.look = null; }
  private pickupAge=2;
  private readonly counterItem=new THREE.Vector3();
  private readonly gripGoal=new THREE.Vector3();
  private heldBy: Person|null=null;
  private heldBones?: PoseBones;
  pickUp(): boolean {
    const o = this.order; if (!o || !this.canPick() || !o.item) return false;
    if (o.served) { this.counterItem.copy(o.served.position); o.served.removeFromParent(); }
    this.hold(o.item);
    const avatar=this.c.player;
    const dx=this.counterItem.x-avatar.x,dz=this.counterItem.z-avatar.z;
    // A remote interaction stays instant. Never pull an arm across a
    // table or delay a player who is already leaving.
    if(!avatar.reducedMotion&&!avatar.seat&&avatar.person?.gesture&&avatar.speed<.04&&
       Math.hypot(dx,dz)<.72&&dx*Math.sin(avatar.heading)+dz*Math.cos(avatar.heading)>.13) {
      avatar.person.gesture('tray');
      this.pickupAge=0;
    }
    this.staffSay(o.c, isDrink(o.item) ? 'Cheers.' : 'Enjoy.', false);
    o.doneT = 2.5; o.stage = 'ready'; o.served = null;
    const c = o.c; this.order = null;
    setTimeout(() => { if (!this.order || this.order.c !== c) this.goHome(c); }, 2500);
    this.log.push(`pickup ${o.item}`);
    return true;
  }
  /** hold an item: a copy in the corner of the first-person view, another in your avatar's right hand */
  hold(id: ItemId | null) {
    this.pickupAge=2; this.heldBy=null; this.heldBones=undefined;
    if (this.held) { this.held.fp.removeFromParent(); this.held.tp.removeFromParent(); this.held = null; }
    if (!id) return;
    const fp = this.c.items.make(id, 'held-first'), tp = this.c.items.make(id, 'held-third');
    // the first-person copy never casts a shadow (it'd darken the view) and draws over nothing it shouldn't
    fp.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = false; m.frustumCulled = false; } });
    this.c.camera.add(fp); this.c.scene.add(tp);
    this.held = { id, fp, tp };
  }

  // ------------------------------------------------------------------------------------------ joining
  join(g: Group): boolean {
    if (!g.members.some(m => !m.away)) return false;
    const P = this.c.player, crowd = this.c.crowd();
    if (P.seat) P.stand();
    const s = crowd.slotFor(g, P.x, P.z, this.c.walkable);
    crowd.join(g, s);
    // (repair, 2026-12-16) his circle's party guest is out dancing: his friends call him back. He dances home to the
    // place the circle keeps for him (and isn't in your talk till he's there)
    if (this.party.guest?.group === g) this.party.recall();
    this.c.refreshPeople();
    // (pending before the walk: if you're already on the spot, the arrival comes inside goTo)
    this.pending = g;
    this.log.push(`join ${g.id}`);
    const path = P.goTo(s.x, s.z, { join: g.id });
    // (the first words as soon as with the straight walk in: a longer way round to the free side comes off the pause before them)
    if (path) { let L = 0, x = P.x, z = P.z; for (const [a, b] of path) { L += Math.hypot(a - x, b - z); x = a; z = b; } this.wayRound = Math.max(0, L - Math.max(0, Math.hypot(P.x - g.cx, P.z - g.cz) - g.r - 0.35)) / 1.4; }
    if (!path) { this.pending = null; crowd.leave(g); this.c.refreshPeople(); this.c.hud.toast("Can't get to them from here.", 2.5); return false; }
    return true;
  }
  private wayRound = 0;
  private arriveJoin(id: number) {
    const g = this.c.crowd().groups[id], P = this.c.player;
    if (!g || this.pending !== g) return;
    this.pending = null; this.joined = g;
    this.c.crowd().arrive(g);
    g.talk!.t = Math.max(0.05, g.talk!.t - this.wayRound); this.wayRound = 0;
    // face the middle of the circle, turned most of the way to whoever speaks first (they may stand beside you, and an
    // upright phone's view is narrow)
    const mid = Math.atan2(g.cx - P.x, g.cz - P.z), by = g.talk!.by, off = Math.atan2(by.x - P.x, by.z - P.z) - mid;
    P.yaw = mid + Math.atan2(Math.sin(off), Math.cos(off)) * 0.7; P.heading = P.yaw; P.pitch = -0.06; this.yawWas = P.yaw; this.handT = 0;
  }
  /** (2026-12-27) in a circle, first person: a line from someone near or past the edge of the picture turns the view softly
   *  to them (half a second; at once with reduced motion). Never against your own hand: a view you're turning, or
   *  turned a moment ago, stays yours, and moving it stops a turn */
  private turn: { from: number; by: number; t: number } | null = null;
  private heard: object | null = null; private yawWas = 0; private handT = 0;
  private facingTick(dt: number) {
    const P = this.c.player, g = this.joined, cap = g?.talk?.caption ?? null;
    this.handT = this.c.viewHeld() || (P.yaw !== this.yawWas && !!g) ? 1.2 : Math.max(0, this.handT - dt);
    if (cap !== this.heard) {
      this.heard = cap;
      const by = cap ? g!.members.find((m) => m.speaking && !m.away) : undefined;
      if (by) {
        // how far off the middle they are, as a share of the half picture
        const mid = P.yaw, off = Math.atan2(by.x - P.x, by.z - P.z) - mid, d = Math.atan2(Math.sin(off), Math.cos(off));
        const cam = this.c.camera, half = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect / cam.zoom, edge = Math.atan(half * (2 / 3));
        this.turn = P.view === 'first' && !P.seat && !P.path && this.handT === 0 && Math.abs(d) > edge ? { from: mid, by: d - Math.sign(d) * Math.atan(half * 0.3), t: 0 } : null;
      }
    }
    if (this.turn && (!g || this.handT > 0 || P.path || P.view !== 'first')) this.turn = null;
    const T = this.turn;
    if (T) {
      T.t = this.c.reduced() ? 1 : Math.min(1, T.t + dt / 0.5);
      const y = T.from + T.by * T.t * T.t * (3 - 2 * T.t);
      P.yaw = Math.atan2(Math.sin(y), Math.cos(y)); P.heading = P.yaw;
      if (T.t >= 1) this.turn = null;
    }
    this.yawWas = P.yaw;
  }
  reply(i: 0 | 1): boolean {
    const g = this.joined; if (!g) return this.greet.reply(i) || this.party.reply(i) || this.visits.reply(i);
    const t = g.talk, choice = t?.replies?.[i];
    const ok = this.c.crowd().reply(g, i);
    if (ok && t && choice) this.visits.choice(t.by, choice);
    if (ok) this.log.push(`reply ${i}`);
    return ok;
  }
  /** (owner, 2026-12-21: one default answer and "Type your own"; declining is closing the panel or walking off) the
   *  panel closed: in a circle you joined, you leave it (they say goodbye); a greeting, the party guest or a visit's
   *  question get the same "not now" as no reply */
  dismiss(): boolean {
    if (this.joined) { this.log.push('dismiss'); return this.leave(); }
    const ok = this.greet.dismiss() || this.party.dismiss() || this.visits.dismiss();
    if (ok) this.log.push('dismiss');
    return ok;
  }
  /** the "Type your own" chip: the one-line box (venues/sportsbar/chat.ts ChatBox); movement is off while it's up */
  private chat: ChatBox | null = null;
  /** who the open chat box answers (the party guest's wait holds only for a chat box open to him) */
  private typingTo: Npc | null = null;
  private typedReplies = new Replies(TYPED);
  lastTyped: { text: string; masked: number; answer: string; shown: boolean } | null = null;
  openType(): boolean {
    const t = this.joined?.talk;
    const who = t?.stage === 'reply' ? t.by : this.offeredBy();
    if (!who) return false;
    if (!this.chat) {
      this.chat = new ChatBox();
      this.chat.onSend = (raw) => this.sayTyped(raw);
      this.chat.onClose = () => { this.c.inputEnabled(true); this.c.hud.typing(false); this.typingTo = null; };
    }
    this.c.inputEnabled(false); this.c.hud.typing(true);
    this.typingTo = who;
    this.chat.show(who.name);
    this.log.push('type');
    return true;
  }
  /** a typed line: masked, said as yours, and answered */
  sayTyped(raw: string): boolean {
    const g = this.joined, text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
    const n = g?.talk?.stage === 'reply' ? g.talk.by : this.offeredBy();
    if (!n || !text) return false;
    const m = maskLine(text), a = this.visits.typed(n, m.text, this.typedReplies).line;
    const shown = g ? this.c.crowd().replyTyped(g, m.text, a) : true;
    // (2026-12-16) a greeting's or the party guest's question answered in your own words: their follow-up is the answer
    if (!g) { if (this.greet.offering && this.greet.speaker === n) this.greet.respond(m.text, a); else if (this.party.offering && this.party.guest === n) this.party.respond(m.text, a); else this.visits.respond(m.text, a); }
    this.lastTyped = { text: m.text, masked: m.masked, answer: a, shown };
    if (shown) this.log.push('typed');
    return shown;
  }
  leave(): boolean {
    const g = this.joined ?? this.pending; if (!g) return false;
    const P = this.c.player, crowd = this.c.crowd();
    crowd.leave(g);
    this.joined = null; this.pending = null;
    this.c.refreshPeople();
    // step back out of the circle: when Leave is pressed standing still, or on the way in to join; already walking
    // somewhere else (a tap on another group, a seat, the ground), you keep going there
    if (!P.path || P.pathGoal?.join === g.id) {
      const a = Math.atan2(P.x - g.cx, P.z - g.cz), d = g.r + 1.1;
      P.goTo(g.cx + Math.sin(a) * d, g.cz + Math.cos(a) * d);
    }
    this.log.push(`leave ${g.id}`);
    return true;
  }
  /** closing time, a rebuilt crowd: drop the order and the circle (you keep what you hold) */
  cancelAll() {
    if (this.order?.served) this.order.served.removeFromParent();
    if (this.order?.stage === 'choosing') { this.c.hud.closeOrder(); this.c.inputEnabled(true); }
    this.order = null;
    if (this.joined || this.pending) { const g = this.joined ?? this.pending!; this.c.crowd().leave(g); this.joined = null; this.pending = null; this.c.refreshPeople(); }
    this.greet.cancel(); this.dropParty();
    this.c.hud.replies(null); this.c.hud.caption(null, '');
  }
  /** the party guest let go at once (closing time, a rebuilt crowd): back in their place if they're still here */
  dropParty() { const n = this.party.guest; this.party.drop(); if (n && this.c.crowd().npcs.includes(n)) { this.c.crowd().partyOff(n); this.c.refreshPeople(); } }

  // ------------------------------------------------------------------------------------------ social (2026-12-16)
  /** who is waiting on your reply chips, outside a circle you've joined: a visit's guest, a greeting, the party guest */
  private offeredBy(): Npc | null {
    return this.visits.offering ? this.visits.speaker ?? null : this.greet.offering ? this.greet.speaker : this.party.offering ? this.party.guest : null;
  }
  /** whoever you are answering (the panel is up): the one who spoke last in your circle, or who offered you the chips */
  answering(): Npc | null {
    if (!this.c.hud.repliesShown) return null;
    const who = this.joined?.talk?.caption?.who; return this.joined ? this.joined.members.find((m) => m.name === who && !m.away) ?? null : this.offeredBy();
  }
  /** on foot and free: not in a circle (or on the way to one), walking to a spot you tapped, a seat, the order sheet,
   *  the pause sheet or the chat box */
  private socialFree() {
    const P = this.c.player;
    return !this.fanBusy() && this.c.open() && !this.c.hud.paused && !this.c.hud.orderOpen && !this.joined && !this.pending && !P.path && !P.seat && !this.chat?.open;
  }
  /** a greeting's or the party guest's line: the mouth always; the caption when it's said to you, or near you (8 m, in
   *  sight) with the caption free (Lot 57 has no bubbles over heads) */
  private socialSay(n: Npc, text: string, seconds: number, toYou: boolean) {
    this.c.crowd().sayLine(n, text, seconds);
    const P = this.c.player, hud = this.c.hud;
    if (toYou || (!hud.captionText && !hud.repliesShown && Math.hypot(P.x - n.x, P.z - n.z) < 8 && this.canSee(n.x, n.z))) hud.caption(n.name, text, seconds + 0.4);
  }
  /** the talking groups here now, with where their members stand (not yours, not one the other piece has paused) */
  private circles(party: boolean): Circle<Npc>[] {
    const out: Circle<Npc>[] = [];
    for (const g of this.c.crowd().groups) {
      if (!g.active || !g.ready || g.you !== null || (g.talk && g.talk.stage !== 'done') || g === this.joined || g === this.pending) continue;
      if (g.hush & (party ? 1 : 2)) continue;
      // (the party guest dances off to other people, not back to his own friends)
      if (party && g === this.party?.guest?.group) continue;
      const ms = g.members.filter((m) => m.shown && !m.away && !m.route && m.placed && m.role === 'regular');
      if (ms.length < (party ? 1 : 2)) continue;
      let cx = 0, cz = 0; for (const m of ms) { cx += m.x + m.ox; cz += m.z + m.oz; }
      out.push({ id: g.id, members: ms, cx: cx / ms.length, cz: cz / ms.length });
    }
    return out;
  }
  /** the party guest: one of a standing circle (a circle of three keeps talking without him; P1b's first group, where a
   *  visit's guest comes from, only when there's no other), the last of its members (not the host, who speaks first) */
  private recruitParty(): Npc | null {
    const C = this.c.crowd(), P = this.c.player;
    let best: Npc | null = null, bs = -Infinity;
    for (const g of C.groups) {
      if (!g.active || !g.ready || g.seated || g.you !== null || g.talk || g.hush || g.members.length < 2 || g === this.joined || g === this.pending) continue;
      const m = g.members[g.members.length - 1];
      if (!m.shown || m.route || m.away || !m.placed || this.visits.visitor === m) continue;
      const sc = (g.members.length >= 3 ? 2 : 0) - (g.id === 0 ? 5 : 0) - Math.hypot(m.x - P.x, m.z - P.z) / 100;
      if (sc > bs) { bs = sc; best = m; }
    }
    // (his place frees up on the walk grid while he's out)
    if (best) { C.partyOn(best); this.c.refreshPeople(); }
    return best;
  }
  /** the hooks: the greeting's and the party guest's state; frozen, their clocks run `seconds` first (at 30 Hz) */
  socialReport(seconds = 0) {
    for (let i = 0; i < Math.round(seconds * 30); i++) { this.greet.tick(1 / 30); this.party.tick(1 / 30); }
    return { greet: this.greet.report(), party: this.party.report(), circles: this.circles(false).map((c) => ({ id: c.id, n: c.members.length, x: c.cx, z: c.cz })) };
  }

  // ------------------------------------------------------------------------------------------ the frame
  tick(dt: number) {
    if(this.pickupAge<2) {
      this.pickupAge+=dt;
      if(this.c.player.speed>.07||this.c.player.seat)this.pickupAge=Math.max(this.pickupAge,1.14);
    }
    const P = this.c.player;
    this.facingTick(dt);
    if (!this.chat?.open) this.visits.tick(dt, !this.fanBusy() && this.c.open() && !this.c.hud.paused && !this.c.hud.orderOpen &&
      !this.joined && !this.pending && !P.path && !P.seat && !this.order);
    // (2026-12-16) the greeting (held while you type your answer) and the party guest
    const C = this.c.crowd(); C.reduced = this.c.reduced(); C.partyFacing = this.party.phase === 'crash' || this.party.phase === 'you';
    if (!this.chat?.open) this.greet.tick(dt);
    this.party.tick(dt);
    // staff mouths: speaking only for the line's length
    for (let i = 0; i < this.staffTalkT.length; i++) {
      const t = this.staffTalkT[i];
      if (t > 0) { this.staffTalkT[i] = t - dt; if (t - dt <= 0) { const n = this.c.crowd().staff[i]; if (n) { n.speaking = false; n.p.setExpression('smile', 0.5); } } }
    }
    // walking to a circle: given up (the stick moved, the path was blocked) means not joining after all
    if (this.pending && !P.path) { const g = this.pending; this.pending = null; this.c.crowd().leave(g); this.c.refreshPeople(); }
    // in a circle and walked off: you've left
    if (this.joined) { const g = this.joined; if (Math.hypot(P.x - g.cx, P.z - g.cz) > g.r + 1.4 || P.seat) this.leave(); }
    const o = this.order;
    if (o && o.stage === 'making') {
      const n = this.staffOf(o.c), post = n ? this.c.crowd().post(n) : null;
      // the 4 to 8 s start once they're at the taps or the flat-top (from the far end of the bar that's a walk of
      // several metres first), so it's never ready on the counter before they're there to make it
      if (!o.started) { o.waitT += dt; if (!n || !post || Math.hypot(n.x - post.workX, n.z - o.z) < 0.5 || o.waitT > 20) o.started = true; }
      if(o.started&&o.t===0&&n&&!C.reduced&&n.role==='bartender')C.clips.play(n.p,'pour',{upper:true});
      if (o.started) o.t += dt;
      if (n && post && o.t > o.dur - 1.4 && n.tx !== post.x) {
        // back to the counter with it in hand
        n.tx = post.x; n.th = post.face; n.look = this.c.crowd().you;
        if (o.item && !n.held) this.c.crowd().hand(n, o.item);
        if(!C.reduced)C.clips.play(n.p,'serve',{upper:true});
      }
      if (o.t >= o.dur) {
        o.stage = 'ready';
        if (n?.held) { n.held.removeFromParent(); n.held = null; n.hold = null; }
        const item = this.c.items.make(o.item!, 'served');
        // the printed side toward you (the sleeve's print is centred on the item's +x and -x)
        item.position.set(o.c.setX, o.c.setY, o.z); item.rotation.y = o.c.side > 0 ? 0.25 : Math.PI + 0.25;
        this.c.scene.add(item); o.served = item;
        this.staffSay(o.c, o.menu.ready.replace('{item}', itemName(o.item!)));
        if (!this.canPick()) this.c.hud.toast(`Your ${itemName(o.item!)} is ready at ${this.where(o.c)}.`, 3.5);
        this.log.push(`ready ${o.item}`);
      }
    }
    // the chip: what's being made, what's ready, what you hold (rewritten only when it changes: the progress ring in
    // 2% steps)
    if (o && o.stage === 'making' && o.item) this.chip('making', o.item, o, Math.min(50, Math.floor((o.t / o.dur) * 50)));
    else if (o && o.stage === 'ready' && o.item) this.chip('ready', o.item, o, 50);
    else if (this.held) this.chip('hold', this.held.id, null, 50);
    else this.chip('', null, null, -1);
  }
  private chip(kind: '' | 'making' | 'ready' | 'hold', id: ItemId | null, o: Order | null, step: number) {
    // (the text is built only when what it says changes: the stage, the item, the order, or the ring's step)
    if (kind === this.chipKind && id === this.chipId && o === this.chipFor && step === this.chipStep) return;
    this.chipKind = kind; this.chipId = id; this.chipFor = o; this.chipStep = step;
    if (!kind || !id) { this.c.hud.status(null); return; }
    const text = kind === 'making' ? `${o!.menu.making} · ${itemName(id)}` : kind === 'ready' ? `Ready at ${this.where(o!.c)} · ${itemName(id)}` : `Holding · ${itemName(id)}`;
    this.c.hud.status(text, kind, step / 50);
  }

  /** place the held item each frame: the first-person copy in the lower right of the view, with a little sway */
  placeFirst(show: boolean, reduced: boolean, dt: number) {
    const h = this.held; if (!h) return;
    h.fp.visible = show;
    if (!show) return;
    // (farther off in portrait, where the view is narrow and tall, so it stays a corner of the view)
    const cam = this.c.camera, portrait = cam.aspect < 1, d = portrait ? 0.56 : 0.42, hh = d * Math.tan((cam.fov * Math.PI) / 360), hw = hh * cam.aspect;
    const form = formOf(h.id);
    const P = this.c.player, sp = Math.min(1, P.speed / 1.4);
    this.bob += dt * (reduced ? 0 : 1) * (5.5 + 3 * sp);
    const by = reduced ? 0 : Math.sin(this.bob * 2) * 0.004 * sp, bx = reduced ? 0 : Math.sin(this.bob) * 0.003 * sp;
    // a cup stands in the lower right, cut by the edge of the view; food sits a little lower and tips toward you
    const cup = form === 'cup';
    // (in portrait the bottom of the view holds the order chip and the map credit: the item sits just above them)
    const x = portrait ? hw * 0.22 : Math.min(hw * (cup ? 0.5 : 0.42), 0.17), y = -hh * (cup ? (portrait ? 0.56 : 0.82) : (portrait ? 0.56 : 0.74));
    h.fp.position.set(x + bx, y + by - (cup ? 0.06 : 0.0), cup ? -d : -d - 0.06);
    // (a cup turned so its printed sleeve faces you: the print is centred on the item's +x)
    h.fp.rotation.set(cup ? 0.12 : 0.5, cup ? -Math.PI / 2 + 0.3 : -0.35, cup ? 0.04 : 0);
  }
  /** after the avatar's animation: the right hand holds the item (third person, and its shadow in first) */
  poseAvatar(p: Person, heading: number, show: boolean) {
    const h = this.held; if (!h) return;
    // The grip follows the reaching arm. Blend back into the travelling
    // carry without interrupting a thumb movement or delaying collection.
    if(this.heldBy!==p){this.heldBy=p;this.heldBones=poseBones(p)}
    const f=clamp((this.pickupAge-1.13)/.56,0,1);
    const k=Math.max(f*f*(3-2*f),clamp(this.c.player.speed/1.15,0,1));
    holdPose(p,k,this._q,this._ax,0,this.heldBones);
    h.tp.visible = show;
    if (!show)return;
    const b=this.heldBones;
    placeHeld(p,h.tp,heading,this._v,this._w,b);
    if(this.pickupAge<1.1&&b?.armR&&b.foreR&&b.handR){
      // Close the fingers on the actual served item. Move the grip first,
      // then carry the prop with it. Keep the glass level.
      const t=this.pickupAge;
      const reach=clamp((t-.18)/.40,0,1),lift=clamp((t-.67)/.43,0,1);
      const w=reach*reach*(3-2*reach)*(1-lift*lift*(3-2*lift));
      this.gripGoal.subVectors(this.counterItem,h.tp.position).multiplyScalar(w);
      this.gripGoal.y+=.055*Math.sin(Math.PI*lift);
      b.handR.getWorldPosition(this._v);
      bring(b.armR,b.foreR,b.handR,this.gripGoal.add(this._v));
      placeHeld(p,h.tp,heading,this._v,this._w,b);
      h.tp.position.lerp(this.counterItem,1-reach*reach*(3-2*reach));
    }
  }

  /** the hooks' view of an order */
  state() {
    const o = this.order;
    return {
      order: o ? { counter: o.c.id, stage: o.stage, item: o.item, t: +o.t.toFixed(2), dur: +o.dur.toFixed(2), served: o.served ? { x: o.served.position.x, y: o.served.position.y, z: o.served.position.z } : null } : null,
      held: this.held ? { id: this.held.id, name: itemName(this.held.id), first: this.held.fp.visible, third: this.held.tp.visible } : null,
      joined: this.joined ? this.joined.id : null, pending: this.pending ? this.pending.id : null,
      sheet: this.c.hud.orderOpen,
    };
  }
}
