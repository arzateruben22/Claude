// The people of Lot 57 (PROJECT_OC_ON_FOOT.md, "NPCs", "Groups that look like they're talking", "Walkers, arrivals
// and staff", "Simulated crowds", "Talk"). Forty people, every one built by the people builder (src/onfoot/people,
// used through its exports only) and every one fictional: nobody here is a real person or another player.
//
//   - Guests, in parties (lot57/npcs.ts ROSTER): standing groups in talking circles (at barrel tables, on the lawn, by
//     the trucks) and seated groups (at the communal tables, a picnic table, the bar, the lawn chairs). How many
//     parties are here follows the simulated crowd curve (lot57/clock.ts: the day and the hour, never anything live).
//     Parties arrive at random from the lot or the Orangewood sidewalk, walk in, stay a while (log-normal, median about
//     75 minutes) and walk out again. When the clock is set (a test, the clock menu), the crowd settles at once.
//   - Staff in our patina green: the bartender and a cook in each truck (P1b: they serve you), a second bartender
//     working the back bar, a host at the gate, a busser making rounds of the tables, and a lot attendant waving cars
//     in on busy nights.
//   - Walkers on the Orangewood sidewalks, one of them jogging, whether Lot 57 is open or not (they're outside).
//
// A group is a small state machine. Formation: a circle round a shared centre (standing), or the seats round a table.
// Turns: one speaker at a time, 1 to 10 s (median about 3.5 s), 0.2 to 0.8 s pauses; the next speaker is usually
// whoever the last one was looking at. The speaker talks (the builder's talk gestures and mouth; seated, a hand that
// beats the words), listeners look at the speaker most of the time (seated ones turn a little on the bench), glance
// away now and then and nod in the pauses. Laughter is a group event about 1.5 times a minute. Idles: the builder's
// breathing and weight shifts, and a sip of whatever they hold every 40 to 90 s. When you join a standing group, the
// circle re-spaces to open a gap where you stand and a short conversation runs (talk.ts).
//
// How they're drawn inside the phone and desktop budgets (bodies near, impostors far, nothing behind walls) is
// lot57/crowdview.ts.
import { waves } from '../people/gesture';
import { finish, type Steps } from '../engine/slices';
import { CIRCLE, makeRoom, stepRound } from '../engine/circle';
import * as THREE from 'three';
import { buildPerson, Person, PersonOptions, LOD_RANGES } from '../people';
import type { Garment } from '../people';
import { castOf } from '../cast';
import { carryStep } from '../people/anim';
import { guestPerson, guestOf, seededGuest, staffGuest } from '../guests/guest';
import { castGuest, type Near } from '../guests/wardrobe';
import { LOT_NAMES } from '../guests/names';
import { hash32 } from '../engine/sim/rng';
import { Items, ItemId, formOf } from './items';
import { gripAt, holds } from '../blocky/grip';
import { holdArm } from '../engine/hold-pose';
import { Exchange, OPENERS, FOLLOWUPS, WRAPS, LATER, HELLO, pick, fill } from './talk';
import { rand, P2 } from './geom';
import type { Seat, SeatKind } from './venue';
import { PeopleView, Rep, Tier, ViewNpc } from './crowdview';
import { ClipLayer } from '../engine/sim/clips';

export type Role = 'regular' | 'bartender' | 'cook' | 'barback' | 'host' | 'busser' | 'attendant' | 'walker';
/** circle: standing in a group; seat: sitting with one; post: serving at a counter (P1b); crew: other staff; walker: the sidewalks */
export type Mode = 'circle' | 'seat' | 'post' | 'crew' | 'walker';
export type PeopleQuality = 'phone' | 'high';

export interface Npc extends ViewNpc {
  name: string; role: Role; mode: Mode;
  /** where they're going (a slot in the circle, a place along the bar) and which way they'll face there */
  tx: number; tz: number; th: number;
  hold: ItemId | null; held: THREE.Group | null;
  /** what they'll have in hand once they're settled (a party walks in and out empty-handed) */
  later: ItemId | null;
  acc: number; acc0: number; lod: 0 | 1 | 2;
  speaking: boolean; look: THREE.Vector3 | null;
  /** their own look target (another member's eyes); `look` points at it, at your eyes, or nowhere */
  lv: THREE.Vector3;
  /** whose eyes `lv` follows (filled in at the animation's rate, in animate(), not every frame); null when `look` is
   *  your eyes or nowhere */
  lookN: Npc | null;
  /** what the builder was last told to look at (the person, your eyes, or nothing) and how long ago, in their own
   *  animation time: it's told again only when that changes, or a few times a second to follow a moving head */
  lookSent: object | null; lookAge: number;
  noticeStart?: number; noticeEnd?: number; noticed?: boolean;
  notice?: THREE.Vector3;
  /** the bones the crowd poses on top of the builder's animation (looked up once) */
  bones: PoseBones;
  /** the frame their held item was last put in their hand */
  heldF: number;
  nodT: number; laughT: number; glanceT: number; anim: 'idle' | 'talk' | 'walk' | 'turn' | 'laugh' | 'sit';
  /** what the builder is playing (seated people keep 'sit' whatever they're doing) */
  playing: string;
  group: Group | null;
  /** the seat they sit in (seated groups), and how far they are through sitting down (0 standing .. 1 seated) */
  seat: Seat | null; sitK: number;
  /** a walk along a path (arriving, leaving, the sidewalks, the busser's rounds): waypoints, the next one, speed */
  route: P2[] | null; ri: number; spd: number; then: (() => void) | null;
  /** in their place (arrived) */
  placed: boolean;
  sipT: number; sipK: number; beat: number; waveT: number; wipeT: number; phase: number; greeted: boolean;
  /** (owner, 2026-12-16; engine/onfoot-social.ts) the party guest, out of their circle: walking (with the dance's arms),
   *  dancing in place, or walking home; null when they're with their group */
  away: 'walk' | 'dance' | 'home' | null;
  /** where their attention is for a moment: on you (a greeting), a glance at you, on the party guest; null: their group */
  att: Npc | 'you' | 'glance' | null;
  /** a line said outside their group's own talk (a greeting, a groan): the mouth and the talk gesture run this long */
  sayT: number;
  /** (2026-12-21, Chad's "Fan Club", lot57/fans.ts) out of her place as a fan: walking or standing (her `away` is set
   *  too, so her group, the greeting and the visits leave her be); undefined otherwise */
  fan?: 'walk' | 'stand';
}
const FAN_VISIT = 4;
/** a party of guests: when they're here and how long they stay */
export interface Party { roster: Npc[]; size: number; state: 'away' | 'in' | 'here' | 'out'; stay: number; from: 'lot' | 'street'; order: number; out: number }
export interface Group {
  id: number; label: string; cx: number; cz: number; r: number; table: boolean;
  /** The current conversation. The whole party, including a guest out dancing,
   *  still shares its arrival, departure, head count and places at the table. */
  members: Npc[];
  /** each member's angle round the centre now (radians, atan2(dx, dz)) and where they stand when you're not there */
  home: number[];
  speaker: number; turnT: number; pauseT: number; lookAt: number; lookT: number; laughT: number;
  /** who spoke last (listeners stay turned to them through the pause), -1 for nobody yet */
  prev: number;
  /** your slot's angle when you're in the circle */
  you: number | null;
  talk: Talk | null;
  active: boolean;
  seed: number;
  /** a seated group (at a table, the bar, the lawn chairs): not joined like a circle */
  seated: boolean;
  /** everyone's in place (their own talk runs only then) */
  ready: boolean;
  party: Party;
  /** (2026-12-16) their own talk paused: 1 while a greeting to you runs, 2 while the party guest crashes it, 4 during fan photos */
  hush: number;
}
/** the short conversation you're in (talk.ts) */
export interface Talk {
  stage: 'hello' | 'line' | 'reply' | 'you' | 'answer' | 'wrap' | 'done';
  t: number; n: number; ex: Exchange | null; by: Npc; choice: number; seed: number;
  /** what's on screen now (for the hooks) */
  caption: { who: string; text: string } | null;
  replies: [string, string] | null;
  log: { who: string; text: string }[];
  /** the answer to a line you typed (replyTyped), said in place of the exchange's own */
  typed?: string | null;
  /** (Fan Club) her fan greeting, said in place of the usual hello */
  fanHello?: string | null;
}

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** a line's reading time, for captions and the mouth */
const readS = (s: string) => clamp(1.0 + s.length * 0.055, 1.4, 5.5);
const BABBLE = ['so we took the long way round and the light was perfect', 'no, listen, that is not what happened', 'okay but the noodles though', 'I told her the left lane is for passing', 'he parked right under the tree again', 'honestly I would go back tomorrow', 'wait, which exit was it', 'we should do this every friday'];
/** how many guests the roster holds (the simulated crowd's share of the fictional 220 decides how many are here) */
export const GUESTS = 31;
const WALK = 1.25;
/** how often (s) a look at a moving target (a speaker's eyes, yours) is refreshed: the builder smooths the head onto it */
const LOOK_EVERY = 0.3;
/** a pose older than this (s) is stale for someone who has just become a body (a cut-out keeps no pose of its own) */
const STALE = 0.25;
/** the step a stale pose is brought up to date with (s): the most one animation step takes */
const POSE_STEP = 0.25;
/** a standing listener's body turns toward the speaker by this share of the angle, at most TURN_MAX (the head the
 *  rest), as people in a circle do; so a cut-out, which shows only the body's heading, faces the speaker too */
const TURN_K = 0.8, TURN_MAX = 40 * Math.PI / 180;

/**
 * The guests' parties (local metres, coords.ts). The first two are P1b's groups, unchanged (the same people, names and
 * places). `order` is when a party comes as the crowd grows: the first one alone on a quiet afternoon, everyone on a
 * packed Saturday night. Seated parties take the seats of `kind` nearest to (cx, cz).
 */
interface PartyDef { label: string; cx: number; cz: number; r: number; table: boolean; n: number; holds: (ItemId | null)[]; from: 'lot' | 'street'; order: number; sit?: SeatKind; at?: string }
// (the yard is where most people are on a busy night: four of its twelve tables and two of its barrel tables have
// people at them when it's packed, so the yard doesn't read empty under the chip's "Packed")
const ROSTER: PartyDef[] = [
  { label: 'by the barrel table in the yard', cx: 1.5, cz: -26, r: 0.98, table: true, n: 3, holds: ['pint', 'fizz', 'pint'], from: 'lot', order: 0 },
  { label: 'on the lawn by the bag toss', cx: 36.5, cz: -25.5, r: 0.8, table: false, n: 3, holds: ['jamaica', 'pint', null], from: 'street', order: 3 },
  { label: 'at the barrel table by the lawn', cx: 19, cz: -19, r: 0.95, table: true, n: 3, holds: ['pint', 'horchata', 'pint'], from: 'lot', order: 6 },
  { label: 'at a barrel table in the Shed', cx: -33.2, cz: -24.5, r: 0.95, table: true, n: 3, holds: ['pint', 'pint', null], from: 'street', order: 8 },
  { label: 'by the third truck slot', cx: 40, cz: 4.5, r: 0.62, table: false, n: 2, holds: ['birria', 'fizz'], from: 'lot', order: 9 },
  { label: 'at table 6 in the yard', cx: -3, cz: -19, r: 1.2, table: true, n: 4, holds: ['pint', 'pint', null, 'fizz'], from: 'lot', order: 5, sit: 'bench', at: 'table 6' },
  { label: 'at table 11 in the yard', cx: 6, cz: -5, r: 1.2, table: true, n: 3, holds: ['garlic', 'birria', 'fizz'], from: 'lot', order: 2, sit: 'bench', at: 'table 11' },
  { label: 'at a picnic table by the trucks', cx: 28.5, cz: 2.5, r: 1.0, table: true, n: 2, holds: ['birria', 'jamaica'], from: 'street', order: 4, sit: 'picnic' },
  { label: 'at the bar', cx: -43.9, cz: -22.6, r: 0.5, table: true, n: 2, holds: ['pint', 'pint'], from: 'street', order: 1, sit: 'stool', at: 'bar' },
  { label: 'on the lawn chairs', cx: 46, cz: -22, r: 1.25, table: true, n: 2, holds: [null, 'pint'], from: 'lot', order: 11, sit: 'lawn' },
  { label: 'at table 3 in the yard', cx: 6, cz: -33, r: 1.2, table: true, n: 2, holds: ['fizz', 'pint'], from: 'street', order: 7, sit: 'bench', at: 'table 3' },
  { label: 'at table 9 in the yard', cx: -12, cz: -5, r: 1.2, table: true, n: 2, holds: ['horchata', null], from: 'lot', order: 10, sit: 'bench', at: 'table 9' },
];

/** a member of staff: their own person (guests/guest.ts; until 2026-12-21 one of the eight characters) in our
 *  patina-green top (the aprons are a garment the people builder doesn't make yet) */
function staffPerson(seed: number, sex: 'f' | 'm', top: Garment['kind']): PersonOptions {
  return staffGuest(seed, 'lot', { kind: top, color: 0x4f7f6a, sleeve: top === 'polo' ? 0.25 : 0.22 }, sex);
}

export interface StaffPost {
  role: 'bartender' | 'cook'; counter: 'bar' | 'tacos' | 'noodles';
  /** where they stand (local metres), the floor height, which way they face to serve, the stretch they can move along (z) */
  x: number; y: number; z: number; face: number; z0: number; z1: number;
  /** where and which way they turn to make an order (the taps, the flat-top) */
  workX: number; workFace: number;
  /** a point on your side of their counter, just clear of it (the view test: a cook stands inside the truck's
   *  collider and the bartender behind the bar, so the line is tested to here, not to them) */
  seeX: number;
}
/** what the crowd needs from the page: the seats, a path planner on the walk grid, the ground height, whose seat is yours */
export interface CrowdCtx {
  seats: Seat[];
  plan: (ax: number, az: number, bx: number, bz: number) => P2[] | null;
  height: (x: number, z: number) => number;
  yourSeat: () => Seat | null;
  /** the sidewalk routes for the walkers (from the data: the Orangewood sidewalks either side) */
  sidewalks: P2[][];
  /** the people standing about changed (re-plan the walk grid round them) */
  moved: () => void;
}

export class Crowd {
  visits?: import('../engine/guest-visits').GuestVisits<Npc>;
  npcs: Npc[] = []; groups: Group[] = []; staff: Npc[] = []; crew: Npc[] = []; walkers: Npc[] = [];
  readonly root = new THREE.Group();
  view: PeopleView;
  private r = rand(5701);
  private _v = new THREE.Vector3(); private _w = new THREE.Vector3(); private _q = new THREE.Quaternion(); private _ax = new THREE.Vector3();
  /** the page's callbacks: a caption to show (null clears it), reply chips (null hides them) */
  onCaption: (who: string | null, text: string, seconds: number) => void = () => {};
  onReplies: (r: [string, string] | null) => void = () => {};
  /** your eyes (world), for "they turn to you" */
  you = new THREE.Vector3();
  night = false; car = 'rossini-gt';
  buildMs = 0;
  /** the crowd now: open, the simulated share of capacity, the guests it calls for, and the walkers on the street */
  open = false; share = 0; target = 0; streetN = 2; busy = false;
  /** seats the guests are in or walking to (nobody else sits there) */
  readonly taken = new Set<number>();
  /** what happened (arrivals, departures), for the hooks */
  log: string[] = [];
  /** how many walks had no path on the grid (they're placed straight there instead) */
  routeFails = 0;
  private ctx: CrowdCtx | null = null;
  private simT = 0;
  /** frames stepped (update), for "already done this frame" */
  private frameN = 0;
  /** a group is in a conversation with you (worked out once a frame: the host greets you only when none is) */
  private talkAny = false;
  /** where the people's time went in the last frame (ms): their talk and the crowd's comings and goings, moving them,
   *  animating them (and how many), choosing how they're drawn, repainting cut-outs, the poses after that */
  readonly prof = { talk: 0, move: 0, anim: 0, animN: 0, allot: 0, pump: 0, post: 0, postN: 0, plan: 0, planN: 0 };
  /** (2026-12-16) the party guest's dance and the others' groans and head shakes: the bar's own pose layer
   *  (engine/sim/clips.ts) over the builder's animation, applied in animate() */
  readonly clips = new ClipLayer();
  raining=false;
  sheltered?: (x:number,z:number)=>boolean;
  private source=new THREE.Vector3();
  // A world event supplies its position in venue space. Don't invent
  // sounds or interrupt an existing exchange at a table.
  witness(kind:'pass'|'near'|'siren'|'helicopter',x:number,y:number,z:number) {
    if(this.reduced)return;
    this.source.set(x,y,z);
    const radius=kind==='near'?3.6:kind==='pass'?18:36;
    for(const n of this.npcs) {
      if(!n.shown||n.away||n.fan||n.speaking||n.att||n.pose==='sit'||n.group?.hush)continue;
      if(Math.hypot(n.x-x,n.z-z)>radius||this.sheltered?.(n.x,n.z))continue;
      const delay=kind==='near'?.05+.026*(n.id%5):.13+.057*(n.id%8);
      n.noticeStart=this.simT+delay;n.noticeEnd=n.noticeStart+1.87;
      n.notice=this.source;
      if(n.held)continue;
      if(kind==='near')n.p.gesture?.('startle',delay);
      else if(kind==='helicopter')n.p.gesture?.('look-up',delay);
      else if(kind==='siren'||n.id%3===0)n.p.gesture?.('cover-ear',delay);
      else if(n.id%3===1&&!n.moving)n.p.gesture?.('film-car',delay);
    }
  }
  /** reduced motion (the page's): the party guest's smaller dance */
  reduced = false;
  /** (repair) the party guest is crashing a group's talk or talking to you (doings.ts sets it a frame): his arms stay
   *  on the near pose */
  partyFacing = false;
  set occluded(f: ((ax: number, az: number, bx: number, bz: number) => boolean) | null) { this.view.occluded = f; }
  get occluded() { return this.view.occluded; }

  constructor(private items: Items, public quality: PeopleQuality, public ultra: boolean, renderer: THREE.WebGLRenderer, tier: Tier) {
    this.root.name = 'crowd';
    // 8 cells a person standing, 8 more for the seated
    const cells = 40 * 8 + ROSTER.reduce((s, d) => s + (d.sit ? d.n : 0), 0) * 8;
    this.view = new PeopleView(renderer, tier, cells);
    this.root.add(this.view.root);
  }

  /** which of the eight characters each person here is (null, everyone: guests, staff, crew and walkers are their own
   *  people since 2026-12-21), for the checks */
  castPool() { return [...this.npcs, ...this.staff, ...this.crew, ...this.walkers].map((n) => castOf(n.opts)); }
  /** build everyone (at load: a far body takes about a third of a second; the patio bodies come from the worker) */
  async build(posts: StaffPost[], ctx: CrowdCtx, progress: (k: number, n: number) => Promise<void> | void = () => {}, turn?: () => Promise<void> | void) {
    const t0 = performance.now();
    this.ctx = ctx;
    // (with no progress to show, nothing is awaited and the whole build runs straight through)
    const total = 40, step = async () => { const k = this.npcs.length; if (k % 4 === 0) { const w = progress(k, total); if (w) await w; } else if (turn) await rest(); };
    // (in the game, while you drive in: somewhere to leave it after every person, engine/slices.ts)
    const rest = async () => { const w = turn?.(); if (w) await w; };
    // (2026-12-21, "Everybody is somebody") each guest is their own person, cast by name against those already placed: the
    // nearer, the less alike (guests/wardrobe.ts castGuest). The roster, the names and the seeds don't change, so it's the
    // same 31 people every visit, whatever the hour
    const cast: { near: Near; x: number; z: number }[] = [];
    for (let gi = 0; gi < ROSTER.length; gi++) {
      const d = ROSTER[gi];
      const party: Party = { roster: [], size: d.n, state: 'away', stay: 0, from: d.from, order: d.order, out: 0 };
      const g: Group = { id: gi, label: d.label, cx: d.cx, cz: d.cz, r: d.r, table: d.table, members: party.roster, home: [], speaker: -1, prev: -1, turnT: 0, pauseT: 0.5 + gi, lookAt: 0, lookT: 0, laughT: 20 + gi * 13, you: null, talk: null, active: false, seed: 77 + gi * 31, seated: !!d.sit, ready: false, party, hush: 0 };
      const seats = d.sit ? this.pickSeats(ctx.seats, d) : [];
      for (let k = 0; k < d.n; k++) {
        const a = (k / d.n) * Math.PI * 2 + gi * 0.7;
        const st = seats[k] ?? null;
        const x = st ? st.x : d.cx + Math.sin(a) * d.r, z = st ? st.z : d.cz + Math.cos(a) * d.r;
        const who = cast.length, name = LOT_NAMES[who % LOT_NAMES.length];
        for (const c of cast) c.near.d = Math.hypot(c.x - d.cx, c.z - d.cz);
        const look = castGuest(name, hash32('lot-guest', who), cast.map((c) => c.near), 'lot');
        const o = guestPerson({ name, take: look.take, venue: 'lot' });
        cast.push({ near: { look: guestOf(o)!, d: 0 }, x, z });
        const n = this.add(o, 'regular', d.sit ? 'seat' : 'circle', name, x, 0, z, st ? st.face : wrap(a + Math.PI), !!st);
        n.group = g; g.members.push(n); g.home.push(a); n.seat = st;
        n.hold = d.holds[k] ?? null;
        await step();
      }
      this.groups.push(g);
    }
    posts.forEach((s, i) => {
      const o = staffPerson(900 + i * 17, i % 2 ? 'f' : 'm', s.role === 'bartender' ? 'polo' : 'tee');
      const n = this.add(o, s.role, 'post', s.role === 'bartender' ? 'Bartender' : 'Cook', s.x, s.y, s.z, s.face, false);
      n.tx = s.x; n.tz = s.z; n.th = s.face; n.seeX = s.seeX;
      (n as Npc & { post: StaffPost }).post = s;
      this.staff.push(n);
    });
    await step();
    // the rest of the staff: a second bartender on the back bar, the host at the gate, the busser, the lot attendant
    const bar = posts.find((p) => p.counter === 'bar');
    const crew: [Role, string, number, boolean, number, number, number][] = [
      ['barback', 'Bartender', 961, true, bar ? bar.x : -45.6, -20, bar ? bar.face : Math.PI / 2],
      ['host', 'Host', 977, false, 5.4, -45.75, Math.PI],
      ['busser', 'Busser', 983, true, -16, -26, Math.PI / 2],
      ['attendant', 'Lot attendant', 991, false, -45.5, 44.5, -Math.PI / 2],
    ];
    for (const [role, name, sd, f, x, z, h] of crew) {
      const n = this.add(staffPerson(sd, f ? 'f' : 'm', role === 'barback' ? 'polo' : 'tee'), role, 'crew', name, x, 0, z, h, false);
      n.tx = x; n.tz = z; n.th = h;
      if (role === 'barback' && bar) { (n as Npc & { post: StaffPost }).post = bar; n.seeX = bar.seeX; }
      this.crew.push(n);
      await step();
    }
    // two walkers on the Orangewood sidewalks (one jogs)
    for (let k = 0; k < 2; k++) {
      const o = seededGuest(410 + k * 7, 'lot', k ? { casting: 'gym', sex: 'm' } : {});
      const n = this.add(o, 'walker', 'walker', k ? 'Jogger' : 'Walker', 0, 0.15, -54, Math.PI / 2, false);
      n.spd = k ? 2.6 : 1.3;
      this.walkers.push(n);
    }
    // what they hold (castless: a cup's shadow is lost in its holder's)
    for (const n of this.npcs) if (n.hold) { this.giveHeld(n, n.hold); if (turn) await rest(); }
    // the impostors, painted from each person's own body, and the patio bodies ordered nearest the lot gate first
    if (turn && this.npcs.length) await this.view.prime(this.npcs[0]);
    for (const n of this.npcs) { this.view.add(n, Math.hypot(n.x + 5, n.z - 13) + (n.role === 'regular' ? 0 : 5)); if (turn) await rest(); }
    this.view.finishMips();
    this.buildMs = Math.round(performance.now() - t0);
  }
  private giveHeld(n: Npc, id: ItemId) {
    if (n.held) { n.held.removeFromParent(); n.held = null; }
    n.hold = id;
    n.held = this.items.make(id, `held-${n.id}`);
    n.held.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = false; });
    const cost = drawCost(n.held); n.heldCalls = cost.calls; n.heldTris = cost.tris;
    n.held.visible = false;
    this.root.add(n.held);
  }
  /** a guest on the move (walking in, walking out) has nothing in hand: what they hold waits until they're settled
   *  (as if ordered once they're in; left on the table when they go) */
  private stowHeld(n: Npc) {
    if (!n.hold) return;
    n.later = n.hold; n.hold = null; n.heldOn = false; n.heldCalls = 0; n.heldTris = 0;
    if (n.held) { n.held.removeFromParent(); n.held = null; }
  }
  private settleHeld(n: Npc) { if (n.later) { const id = n.later; n.later = null; this.giveHeld(n, id); } }
  /** P1b's staff take an item from the counter (doings.ts): it rides in their hand like a guest's */
  hand(n: Npc, id: ItemId) { this.giveHeld(n, id); }
  /** the seats of a seated party: of its kind, nearest its centre (the bar's: side by side); a pair sits across from
   *  each other where the seats allow it (the bench opposite, the lawn chair opposite), so they talk face to face */
  private pickSeats(all: Seat[], d: PartyDef) {
    const ok = all.filter((s) => s.kind === d.sit && (!d.at || s.at === d.at));
    ok.sort((a, b) => Math.hypot(a.x - d.cx, a.z - d.cz) - Math.hypot(b.x - d.cx, b.z - d.cz));
    if (d.n !== 2 || ok.length < 2) return ok.slice(0, d.n);
    const a = ok[0], cost = (s: Seat) => Math.hypot(s.x - a.x, s.z - a.z) + 2 * (1 + Math.cos(s.face - a.face));
    let b = ok[1];
    for (const s of ok) if (s !== a && cost(s) < cost(b) - 1e-6) b = s;
    return [a, b];
  }
  private add(o: PersonOptions, role: Role, mode: Mode, name: string, x: number, y: number, z: number, heading: number, canSit: boolean): Npc {
    const opts: PersonOptions = { ...o, quality: this.quality, lod: 2 };
    const p = buildPerson(opts);
    p.group.position.set(x, y, z); p.group.rotation.y = heading; p.group.visible = false;
    this.root.add(p.group);
    const id = this.npcs.length;
    const n: Npc = {
      id, name, role, mode, p, opts, x, y, z, heading, tx: x, tz: z, th: heading, ox: 0, oz: 0,
      // (each person's animation steps start at their own phase, so the 10 Hz and 5 Hz steps of the crowd spread over
      // frames rather than all landing on the same one)
      hold: null, held: null, later: null, heldOn: false, heldCalls: 0, heldTris: 0, acc: ((id * 0.618) % 1) / 10, acc0: 0, lod: 2, shown: false, closeUp: false,
      speaking: false, look: null, lv: new THREE.Vector3(), lookN: null, lookSent: null, lookAge: 0, bones: poseBones(p), heldF: -1, posedT: -Infinity,
      nodT: 0, laughT: 0, glanceT: 0, anim: 'idle', playing: 'idle', group: null,
      pose: 'stand', canSit, rep: 'off', dist: 0, m1: null, g2: null, tris1: 0, tris2: 0, cells: [-1, -1], paintedFrom: 2, shadow: false,
      occl: false, occlK: id, seeX: null,
      seat: null, sitK: 0, route: null, ri: 0, spd: WALK, then: null, placed: true,
      sipT: 40 + (id * 7.3) % 50, sipK: 0, beat: 0, waveT: 4 + (id % 5), wipeT: 0, phase: (id * 1.618) % (Math.PI * 2), greeted: false,
      away: null, att: null, sayT: 0,
    };
    p.play('idle');
    this.npcs.push(n);
    return n;
  }
  post(n: Npc) { return (n as Npc & { post: StaffPost }).post; }
  dispose() { for (const n of this.npcs) { this.root.remove(n.p.group); n.p.dispose(); } this.view.dispose(); this.npcs = []; this.groups = []; this.staff = []; this.crew = []; this.walkers = []; }

  // ------------------------------------------------------------------------------------------ the simulated crowd
  /**
   * The clock moved: open or not, the simulated share of the fictional capacity (clock.ts), night or day. `settle`
   * (the clock was set) puts the crowd straight at its level; otherwise (the live clock ticking on) parties arrive and
   * leave over the next minutes. Closed: nobody inside, the staff gone, the gate shut; the street keeps its walkers.
   */
  setCrowd(open: boolean, share: number, night: boolean, hour: number, settle: boolean) {
    this.open = open; this.share = open ? share : 0; this.night = night;
    this.target = open ? Math.round(GUESTS * this.share) : 0;
    this.busy = open && this.share >= 0.6 && night;
    // walkers: both by day and evening, one late, nobody in the small hours
    this.streetN = hour >= 7 && hour < 23 ? 2 : hour >= 1 && hour < 6 ? 0 : 1;
    if (settle || !open) this.settle();
    this.staffOn();
    for (let i = 0; i < this.walkers.length; i++) { const w = this.walkers[i], on = i < this.streetN; if (on !== w.shown) { if (on) this.startWalker(w, true); else { w.shown = false; w.route = null; } } }
    if (settle) this.prepose();
  }
  /** the parties that make up `target` guests, in their arrival order (each whole party, none over by more than one) */
  private wanted(): Set<Group> {
    const out = new Set<Group>();
    let sum = 0;
    for (const g of [...this.groups].sort((a, b) => a.party.order - b.party.order)) {
      if (sum + g.party.size > this.target + 1) continue;
      if (g.seated && g.members.some((m) => m.seat && this.ctx?.yourSeat() === m.seat)) continue;
      out.add(g); sum += g.party.size;
    }
    return out;
  }
  /** straight to the crowd's level: wanted parties in place, the rest gone (a circle you're in stays) */
  settle() {
    const want = this.wanted();
    for (const g of this.groups) {
      const keep = want.has(g) || g.you !== null || !!g.talk;
      if (keep) this.place(g); else this.away(g);
    }
    this.ctx?.moved();
  }
  /** a party in its place now: standing in its circle or sat in its seats */
  private place(g: Group) {
    g.members = g.party.roster;
    const P = g.party;
    if (P.state !== 'here') P.stay = this.stayS() * (0.2 + 0.8 * this.r());
    P.state = 'here'; g.active = true; g.ready = true; g.hush = 0;
    g.members.forEach((m, i) => {
      this.unparty(m);
      m.shown = true; m.route = null; m.then = null; m.placed = true; this.settleHeld(m);
      if (m.seat) { this.taken.add(m.seat.id); this.seatNow(m); }
      else if (g.you === null) { const a = g.home[i]; m.tx = g.cx + Math.sin(a) * g.r; m.tz = g.cz + Math.cos(a) * g.r; m.th = wrap(a + Math.PI); m.x = m.tx; m.z = m.tz; m.heading = m.th; m.y = 0; m.pose = 'stand'; this.setAnim(m, 'idle'); }
      // (2026-12-27) you're in their circle and the clock was set: one of them who was out (the party guest, a fan) is in
      // their place too, as everyone is then; they used to fly round the circle to it from wherever they were
      else if (Math.hypot(m.x - m.tx, m.z - m.tz) > 0.6) { m.x = m.tx; m.z = m.tz; m.ox = 0; m.oz = 0; m.heading = m.th; m.y = 0; m.pose = 'stand'; this.setAnim(m, 'idle'); this.lookYou(m); }
    });
  }
  private away(g: Group) {
    g.members = g.party.roster;
    g.party.state = 'away'; g.active = false; g.ready = false; g.speaker = -1; g.prev = -1; g.talk = null; g.you = null; g.hush = 0;
    for (const m of g.members) { this.unparty(m); m.shown = false; m.route = null; m.then = null; m.speaking = false; if (m.seat) this.taken.delete(m.seat.id); }
  }
  /** a stay: log-normal, median 75 minutes (seconds) */
  private stayS() { const z = Math.sqrt(-2 * Math.log(this.r() + 1e-9)) * Math.cos(2 * Math.PI * this.r()); return 75 * 60 * Math.exp(0.45 * z); }
  /** the staff the hour calls for */
  private staffOn() {
    const on = this.open;
    for (const n of this.staff) n.shown = on;
    for (const n of this.crew) {
      const want = on && (n.role === 'host' || (n.role === 'barback' && this.share >= 0.4) || (n.role === 'busser' && this.share >= 0.3) || (n.role === 'attendant' && this.busy));
      if (want && !n.shown) { n.x = n.tx; n.z = n.tz; n.heading = n.th; n.route = null; }
      const comes = want && !n.shown;
      n.shown = want;
      // (the busser's first leg is planned now, with the clock, not in the first frame after it: a path search
      // there took 0.4 to 14 ms, the long ones right after a clock change)
      if (comes && n.role === 'busser' && this.ctx) { n.wipeT = 0; this.busserLeg(n); }
    }
  }
  /** a party arrives: from a car in the lot or along the sidewalk, each member walking to their place */
  arrive1(g: Group) {
    g.members = g.party.roster;
    const P = g.party, C = this.ctx; if (!C) return;
    P.state = 'in'; g.active = true; g.ready = false; g.speaker = -1;
    const [sx, sz] = this.entry(P.from);
    this.log.push(`arrive ${g.id} from ${P.from}`);
    g.members.forEach((m, i) => {
      this.unparty(m);
      const ox = (i % 2 ? 1 : -1) * 0.55 * Math.ceil(i / 2), oz = (i % 3) * 0.45;
      m.shown = true; m.placed = false; m.speaking = false; this.lookOff(m); m.x = sx + ox; m.z = sz + oz; m.y = C.height(m.x, m.z); m.pose = 'stand'; m.sitK = 0;
      this.stowHeld(m);
      const done = () => { m.placed = true; this.settleHeld(m); if (m.seat && m.sitK < 1) m.sitK = 0.001; else { m.x = m.tx; m.z = m.tz; } if (g.members.every((k) => k.placed)) { P.state = 'here'; P.stay = this.stayS(); g.ready = true; g.pauseT = 1.5; this.ctx?.moved(); } };
      let tx: number, tz: number;
      if (m.seat) { this.taken.add(m.seat.id); tx = m.seat.ax; tz = m.seat.az; }
      else { const a = g.home[i]; tx = g.cx + Math.sin(a) * g.r; tz = g.cz + Math.cos(a) * g.r; m.tx = tx; m.tz = tz; m.th = wrap(a + Math.PI); }
      // (they set off a moment apart, so a party walks in as a party; with no way from there on the walk grid, they're
      // simply in their place, as when the clock is set)
      if (!this.walkTo(m, tx, tz, done, i * 0.7, this.gateWalk(P.from, i))) { if (m.seat) this.seatNow(m); else { m.x = m.tx; m.z = m.tz; m.heading = m.th; } done(); }
    });
  }
  /** a party leaves: back to the lot or the street, then gone */
  leave1(g: Group) {
    g.members = g.party.roster;
    const P = g.party; if (!this.ctx) return;
    P.state = 'out'; g.ready = false; g.speaker = -1; P.out = 0;
    this.log.push(`leave ${g.id} to ${P.from}`);
    const [ex, ez] = this.entry(P.from);
    g.hush = 0;
    g.members.forEach((m, i) => {
      this.unparty(m);
      m.speaking = false; this.lookOff(m); m.placed = false; this.stowHeld(m);
      if (m.seat) { this.standNow(m); this.taken.delete(m.seat.id); }
      const gone = () => { m.shown = false; P.out++; if (P.out >= g.members.length) { this.away(g); } };
      // (no way out on the walk grid: they're simply gone)
      if (!this.walkTo(m, ex + (i - 1) * 0.6, ez, gone, i * 0.5, this.gateWalk(P.from, i))) gone();
    });
    this.ctx.moved();
  }
  /** off the street, the way in is along the sidewalk to the entry walk and through the front gate (not across the
   *  verge and the planting beds): the point on the sidewalk in front of the walk, a little apart for each of them */
  private gateWalk(from: 'lot' | 'street', i: number): P2 | null { return from === 'street' ? [1.2 + (i % 2 ? 0.5 : -0.5), -54.1 + (i % 3) * 0.25] : null; }
  /** where a party comes from: by a car in the lot (an aisle) or along the Orangewood sidewalk */
  private entry(from: 'lot' | 'street'): P2 {
    // (the lot's two aisles, by the parked cars; not the planted median between the rows)
    if (from === 'lot') return [-30 + this.r() * 50, this.r() < 0.5 ? 27 : 46.5];
    const s = this.r() < 0.5 ? -1 : 1;
    return [s * (24 + this.r() * 30), -54.2];
  }
  /** the crowd over time: stays run out, parties come in at random (about one every two minutes while it's under its
   *  level) and leave early at the same rate when it's over */
  private tickParties(dt: number) {
    if (!this.open) return;
    let present = 0;
    for (const g of this.groups) if (g.party.state === 'in' || g.party.state === 'here') present += g.party.size;
    for (const g of this.groups) {
      const P = g.party;
      if (P.state !== 'here') continue;
      P.stay -= dt;
      if (P.stay <= 0) { if (g.you !== null || g.talk) P.stay = 300; else { this.leave1(g); present -= P.size; } }
    }
    const rate = dt / 120;
    if (present < this.target && this.r() < rate) {
      const g = [...this.groups].sort((a, b) => a.party.order - b.party.order).find((k) => k.party.state === 'away' && present + k.party.size <= this.target + 1 && !(k.seated && k.members.some((m) => m.seat && this.ctx?.yourSeat() === m.seat)));
      if (g) this.arrive1(g);
    } else if (present > this.target + 1 && this.r() < rate) {
      const g = [...this.groups].sort((a, b) => b.party.order - a.party.order).find((k) => k.party.state === 'here' && k.you === null && !k.talk);
      if (g) this.leave1(g);
    }
  }
  /** the next party to leave now and the next to come in (for the hooks and the screenshots of people walking in) */
  turnover(): { left: number | null; arriving: number | null } {
    const here = [...this.groups].filter((g) => g.party.state === 'here' && g.you === null && !g.talk).sort((a, b) => b.party.order - a.party.order)[0] ?? null;
    if (here) this.leave1(here);
    const away = [...this.groups].filter((g) => g.party.state === 'away' && g !== here).sort((a, b) => a.party.order - b.party.order)[0] ?? null;
    if (away) this.arrive1(away);
    return { left: here?.id ?? null, arriving: away?.id ?? null };
  }

  // ------------------------------------------------------------------------------------------ walking and sitting
  /** walk to (x, z) by a path on the walk grid, then `then`; false (and no walk) when the grid has no way there:
   *  nobody ever walks a straight line through a wall */
  private walkTo(n: Npc, x: number, z: number, then: (() => void) | null, delay = 0, via: P2 | null = null): boolean {
    // (by way of a point first, when given: along the sidewalk to the entry walk, then in through the gate)
    const t0 = performance.now();
    const C = this.ctx, a = via ? C?.plan(n.x, n.z, via[0], via[1]) ?? null : null, b = via && a ? C!.plan(via[0], via[1], x, z) : null;
    const p = via ? (a && b ? [...a, ...b.slice(1)] : null) : C?.plan(n.x, n.z, x, z) ?? null;
    this.prof.plan += performance.now() - t0; this.prof.planN++;
    if (!p) { this.routeFails++; this.log.push(`no path ${n.name} ${n.x.toFixed(1)},${n.z.toFixed(1)} to ${x.toFixed(1)},${z.toFixed(1)}`); return false; }
    const route: P2[] = [...p];
    const last = route[route.length - 1];
    // (the last step onto the exact spot: a slot in a circle or a seat's approach, a few centimetres from the grid's
    // free cell the path ends on)
    if (Math.hypot(last[0] - x, last[1] - z) > 0.05) route.push([x, z]);
    n.route = route; n.ri = 1; n.then = then; n.wipeT = -delay;
    if (n.mode !== 'walker') n.spd = WALK * (0.92 + this.r() * 0.16);
    return true;
  }
  /** a seated guest in their seat now */
  private seatNow(m: Npc) { const s = m.seat!; m.x = s.x; m.z = s.z; m.heading = s.face; m.th = s.face; m.y = Math.max(-0.1, s.y - 0.47); m.pose = 'sit'; m.sitK = 1; this.setAnim(m, 'sit'); }
  private standNow(m: Npc) { const s = m.seat!; m.x = s.ax; m.z = s.az; m.y = 0; m.pose = 'stand'; m.sitK = 0; this.setAnim(m, 'idle'); }
  /** where a person looks: at another person's eyes (filled in at the animation's rate, animate()), at your eyes, or
   *  straight ahead */
  private lookTo(m: Npc, t: Npc) { m.lookN = t; m.look = m.lv; }
  private lookYou(m: Npc) { m.lookN = null; m.look = this.you; }
  private lookOff(m: Npc) { m.lookN = null; m.look = null; }
  /** what a person does with their body: seated people keep sitting whatever they're doing */
  private setAnim(m: Npc, a: Npc['anim']) {
    m.anim = a;
    const real = m.pose === 'sit' && a !== 'walk' ? 'sit' : a === 'sit' ? 'idle' : a;
    if (real !== m.playing) { m.playing = real; m.p.play(real as 'idle'); }
  }
  /** a walker along their sidewalk: from one end to the other (back the other way next time) */
  private startWalker(w: Npc, anywhere: boolean) {
    const C = this.ctx; if (!C) return;
    const k = this.walkers.indexOf(w);
    // the south sidewalk (the venue's side) for the walker, the north one for the jogger
    const zz = k === 0 ? -54.2 : -86;
    const dir = (w.phase += 1) % 2 < 1 ? 1 : -1;
    // (each end on the mapped sidewalk nearest to it, so the walk stays on the walk)
    const [ax, az] = this.onWalk(-dir * 140, zz), [bx, bz] = this.onWalk(dir * 140, zz);
    const p = C.plan(ax, az, bx, bz);
    w.shown = true; w.pose = 'stand'; w.y = 0.15;
    if (!p || p.length < 2) { this.routeFails++; this.log.push(`no sidewalk path for ${w.name}`); w.shown = false; w.wipeT = -10; return; }
    w.route = p;
    w.ri = 1;
    // (the first time, part of the way along already)
    if (anywhere) { const t = this.r(); const i = Math.max(1, Math.floor(t * (w.route.length - 1))); const a = w.route[i - 1], b = w.route[i]; w.x = a[0] + (b[0] - a[0]) * 0.5; w.z = a[1] + (b[1] - a[1]) * 0.5; w.ri = i; }
    else { w.x = w.route[0][0]; w.z = w.route[0][1]; }
    w.then = () => { w.shown = false; w.wipeT = -(8 + this.r() * 20); w.route = null; };
    this.setAnim(w, 'walk');
  }
  /** the nearest point of a mapped sidewalk to (x, z) */
  private onWalk(x: number, z: number): P2 {
    let best: P2 = [x, z], bd = Infinity;
    for (const sw of this.ctx?.sidewalks ?? []) for (let i = 1; i < sw.length; i++) {
      const [ax, az] = sw[i - 1], [bx, bz] = sw[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const t = L > 1e-9 ? clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1) : 0, px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = [px, pz]; }
    }
    return best;
  }
  /** move along a route; true while walking */
  private stepRoute(n: Npc, dt: number, player: { x: number; z: number }): boolean {
    if (!n.route) return false;
    if (n.wipeT < 0) { n.wipeT += dt; if (n.wipeT < 0) { this.setAnim(n, 'idle'); return true; } }
    const [wx, wz] = n.route[n.ri];
    const dx = wx - n.x, dz = wz - n.z, d = Math.hypot(dx, dz);
    // (they slow for you rather than walk through you)
    const px = player.x - n.x, pz = player.z - n.z, pd = Math.hypot(px, pz), ahead = d > 1e-3 && (px * dx + pz * dz) / d > 0;
    const shelter=this.raining&&!this.reduced&&!this.sheltered?.(n.x,n.z);
    const sp = n.spd * (shelter&&n.spd<1.8?1.11+.012*(n.id%5):1) * (ahead && pd < 1.1 ? 0.25 : 1);
    const k = d > 1e-6 ? Math.min(1, (sp * dt) / d) : 1;
    n.x += dx * k; n.z += dz * k;
    if (d > 0.05) { const h = Math.atan2(dx, dz), dh = wrap(h - n.heading); n.heading += dh * Math.min(1, dt * 6); }
    n.y = this.ctx ? this.ctx.height(n.x, n.z) : n.y;
    this.setAnim(n, 'walk');
    if (k >= 1) {
      n.ri++;
      if (n.ri >= n.route.length) { n.route = null; const t = n.then; n.then = null; this.setAnim(n, 'idle'); t?.(); return false; }
    }
    return true;
  }

  /** the circles a planner should walk round (members in place where they'll stand; not your own slot) */
  blockers(out: { x: number; z: number; r: number }[] = []) {
    out.length = 0;
    // (repair, 2026-12-16: the party guest's place is free to walk through while he's out dancing; doings.ts refreshes
    // the grid when he goes and when he's back)
    for (const g of this.groups) if (g.active && !g.seated) for (const m of g.members) if (m.placed && !m.away) out.push({ x: m.tx, z: m.tz, r: 0.28 });
    for (const n of this.crew) if (n.shown && (n.role === 'host' || n.role === 'attendant')) out.push({ x: n.x, z: n.z, r: 0.28 });
    return out;
  }
  /** (repair, 2026-12-16) the nearest body (anyone shown here, standing or seated, staff too; never `not`) within r of
   *  (x, z), or null: the party guest's stand-off and walk check everyone, not only the group he's at */
  bodyNear(x: number, z: number, r: number, not: Npc | null) {
    let best: Npc | null = null, bd = r;
    for (const m of this.npcs) {
      if (!m.shown || m === not) continue;
      const d = Math.hypot(m.x + m.ox - x, m.z + m.oz - z);
      if (d < bd) { bd = d; best = m; }
    }
    return best ? { x: best.x + best.ox, z: best.z + best.oz } : null;
  }
  /** the soft bodies you ease past (everyone on their feet where they are now): written into `out`'s own objects
   *  every frame, new ones only when the count grows */
  soft(out: { x: number; z: number; r: number }[] = []) {
    let k = 0;
    for (const m of this.npcs) {
      if (!m.shown || m.pose === 'sit' || m.mode === 'post' || m.role === 'barback') continue;
      const o = out[k] ?? (out[k] = { x: 0, z: 0, r: 0.26 });
      o.x = m.x + m.ox; o.z = m.z + m.oz; o.r = 0.26; k++;
    }
    out.length = k;
    return out;
  }

  // ------------------------------------------------------------------------------------------ joining
  /** where you'd stand to join a group from (px, pz): the free side nearest to you that can be stood on. They keep their
   *  places (engine/circle.ts); one who's out dancing keeps his too */
  slotFor(g: Group, px: number, pz: number, free: (x: number, z: number) => boolean = () => true) {
    // you stand a step outside their ring, so the whole circle is in view in first person
    const r = g.r + CIRCLE.out, at = (a: number) => ({ x: g.cx + Math.sin(a) * r, z: g.cz + Math.cos(a) * r });
    const { a, to } = makeRoom(g.r, g.party.roster.map((m) => Math.atan2(m.tx - g.cx, m.tz - g.cz)), Math.atan2(px - g.cx, pz - g.cz), (b) => { const p = at(b); return free(p.x, p.z); });
    return { a, to, ...at(a) };
  }
  /** you're coming to stand at `s`: they turn to you where they stand (listenFace); only someone in your way there
   *  gives you room, a step round the outside of the circle */
  join(g: Group, s: { a: number; to: number[] }) {
    g.you = s.a;
    g.party.roster.forEach((m, i) => { if (Math.abs(wrap(s.to[i] - Math.atan2(m.tx - g.cx, m.tz - g.cz))) > 1e-3) { g.home[i] = s.to[i]; this.slot(g, m, s.to[i]); } });
    g.speaker = -1; g.pauseT = 99;
    // (repair, 2026-12-16) the party guest out dancing isn't in your talk till he's back in his place (doings.ts calls
    // him home): his own looks and dance carry on meanwhile
    for (const m of g.members) { if (m.away) continue; this.lookYou(m); m.p.setExpression('smile', 0.7); m.speaking = false; this.setAnim(m, 'idle'); }
  }
  private slot(g: Group, m: Npc, a: number) { m.tx = g.cx + Math.sin(a) * g.r; m.tz = g.cz + Math.cos(a) * g.r; m.th = wrap(a + Math.PI); }
  /** you're in your slot: the conversation starts (talk.ts) */
  arrive(g: Group) {
    // the host, across the circle from you, starts (on Ultra, the one built up close)
    let by = g.members.find((m) => !m.away) ?? this.facing(g);
    const fan = this.fanOpener?.(g, by) ?? null;
    if (fan) by = fan.by;
    g.talk = { stage: 'hello', t: 0.5, n: 0, ex: null, by, choice: -1, seed: g.seed + Math.floor(this.r() * 1000), caption: null, replies: null, log: [], fanHello: fan?.line ?? null };
  }
  /** the member most nearly across the circle from you (who speaks first) */
  private facing(g: Group) {
    let best = g.members[0], bd = -Infinity;
    for (const m of g.members) { const a = Math.atan2(m.tx - g.cx, m.tz - g.cz), d = Math.abs(wrap(a - (g.you ?? 0))); if (d > bd) { bd = d; best = m; } }
    return best;
  }
  /** your reply (0 or 1) */
  reply(g: Group, i: 0 | 1) {
    const t = g.talk; if (!t || t.stage !== 'reply' || !t.ex) return false;
    t.choice = i; t.stage = 'you'; t.t = readS(t.ex.replies[i]) * 0.8;
    this.say(g, null, t.ex.replies[i], t.t);
    t.replies = null; this.onReplies(null);
    for (const m of g.members) if (!m.away) this.lookYou(m);
    return true;
  }
  /** your own typed line, in place of a reply chip: they answer it (the answer from the chat box's keyword buckets) */
  replyTyped(g: Group, text: string, answer: string) {
    const t = g.talk; if (!t || t.stage !== 'reply' || !t.ex) return false;
    t.choice = 0; t.typed = answer; t.stage = 'you'; t.t = readS(text) * 0.8;
    this.say(g, null, text, t.t);
    t.replies = null; this.onReplies(null);
    for (const m of g.members) if (!m.away) this.lookYou(m);
    return true;
  }
  /** you step out: the circle closes up again; mid-conversation, someone says goodbye */
  leave(g: Group) {
    const t = g.talk, bye = !!t && t.stage !== 'done';
    if (bye) this.say(g, t!.by, LATER[t!.seed % LATER.length], 1.6);
    else this.onCaption(null, '', 0);
    // (they stay where they stand: the place you had is simply free again)
    g.talk = null; g.you = null; this.onReplies(null);
    for (const m of g.party.roster) { if (m.away) continue; this.lookOff(m); if (!(bye && m === t!.by)) m.p.setExpression('neutral', 1); }
    // their own talk picks up after the goodbye has been said (one speaker at a time)
    g.pauseT = bye ? 2.0 : 1.2; g.speaker = -1;
  }
  /** someone in the circle says a line (or you do: by null); a question waiting for your reply stays on screen */
  private say(g: Group, by: Npc | null, text: string, seconds: number, hold = false) {
    const who = by ? by.name : 'You';
    if (g.talk) { g.talk.caption = { who, text }; g.talk.log.push({ who, text }); }
    this.onCaption(who, text, hold ? 1e9 : seconds + 0.6);
    for (const m of g.members) { if (m.away) continue; m.speaking = m === by; if (m === by) { this.setAnim(m, 'talk'); m.p.setExpression('talking', 0.75); m.p.say(text, seconds); this.lookYou(m); } else if (m.anim === 'talk') { this.setAnim(m, 'idle'); m.p.setExpression('smile', 0.5); } }
    if (by) for (const m of g.members) if (m !== by && !m.away) { this.lookTo(m, by); m.p.hear?.(seconds); }
  }
  private stepTalk(g: Group, dt: number) {
    const t = g.talk!; t.t -= dt;
    if (t.t > 0) return;
    const quietAll = () => { for (const m of g.members) if (m.anim === 'talk' && !m.away) { this.setAnim(m, 'idle'); m.speaking = false; m.p.setExpression('smile', 0.6); } };
    switch (t.stage) {
      case 'hello': { const s = t.fanHello ?? HELLO[t.seed % HELLO.length]; this.say(g, t.by, s, t.fanHello ? 2.0 : 1.1); t.stage = 'line'; t.t = t.fanHello ? 2.4 : 1.5; t.ex = pick(OPENERS, this.night, t.seed); break; }
      case 'line': {
        // the opener (or a follow-up, from another member)
        const ex = t.ex!, text = fill(ex.line, this.car), s = readS(text);
        this.say(g, t.by, text, s, true); t.stage = 'reply'; t.t = s; t.replies = ex.replies;
        this.onReplies(ex.replies);
        break;
      }
      case 'reply': quietAll(); for (const m of g.members) if (!m.away) this.lookYou(m); t.t = 1e9; break;   // waiting for you
      case 'you': {
        const a = t.typed ?? t.ex!.answers[t.choice], s = readS(a); t.typed = null;
        this.say(g, t.by, a, s); t.stage = 'answer'; t.t = s + 0.4; t.n++;
        // a laugh at the answer, now and then
        if ((t.seed + t.n) % 3 === 0) for (const m of g.members) if (!m.away) m.laughT = 0.1 + this.r() * 0.3;
        break;
      }
      case 'answer': {
        quietAll();
        if (t.n < 2) {
          // the second exchange comes from someone else in the circle
          // (repair, 2026-12-16: never the party guest while he's out dancing, 10 m off)
          const others = g.members.filter((m) => m !== t.by && !m.away); t.by = others[(t.seed + t.n) % others.length] ?? t.by;
          t.ex = pick(FOLLOWUPS, this.night, t.seed + t.n * 7); t.stage = 'line'; t.t = 0.7;
        } else { const w = WRAPS[t.seed % WRAPS.length]; this.say(g, t.by, w, readS(w)); t.stage = 'wrap'; t.t = readS(w) + 0.3; }
        break;
      }
      case 'wrap': quietAll(); t.stage = 'done'; t.caption = null; this.onCaption(null, '', 0); g.pauseT = 1.0; g.speaker = -1; for (const m of g.members) if (!m.away) this.lookOff(m); break;
      case 'done': break;
    }
  }

  // ------------------------------------------------------------------------------------------ the group's own talk
  private stepGroup(g: Group, dt: number) {
    if (g.talk && g.talk.stage !== 'done') { this.stepTalk(g, dt); return; }
    const M = g.members, n = M.length;
    if (n < 2) return;
    // Pause their conversation during a greeting, a visit from the dancer or fan photos.
    if (g.hush) {
      if (g.speaker >= 0) { const s = M[g.speaker]; s.speaking = false; if (s.anim === 'talk') this.setAnim(s, 'idle'); g.prev = g.speaker; g.speaker = -1; }
      g.pauseT = Math.max(g.pauseT, 0.6);
    } else if (g.speaker < 0) {
      g.pauseT -= dt;
      if (g.pauseT <= 0) {
        // the next speaker: usually whoever the last one looked at
        const next = this.r() < 0.75 ? g.lookAt : Math.floor(this.r() * n);
        g.speaker = next % n;
        const s = M[g.speaker];
        // whoever spoke last (a goodbye, a line to you) has finished
        for (const m of M) if (m !== s && m.speaking) { m.speaking = false; if (m.anim === 'talk') this.setAnim(m, 'idle'); }
        // a turn of 1 to 10 s, median about 3.5 s (log-normal)
        const z = Math.sqrt(-2 * Math.log(this.r() + 1e-9)) * Math.cos(2 * Math.PI * this.r());
        g.turnT = clamp(3.5 * Math.exp(0.6 * z), 1, 10);
        s.speaking = true; this.setAnim(s, 'talk'); s.p.setExpression('talking', 0.7);
        s.p.say(BABBLE[Math.floor(this.r() * BABBLE.length)], g.turnT);
        g.lookAt = (g.speaker + 1 + Math.floor(this.r() * (n - 1))) % n; g.lookT = 1.5 + this.r() * 1.5;
        // Once, as the circle first settles. A free listener can
        // acknowledge the speaker, but never on the same frame.
        const other = M[g.lookAt];
        if (g.prev<0 && !g.seated && !s.away && !other.away &&
            !s.held && !other.held && !s.fan && !other.fan && g.turnT>2) {
          this.lookTo(s,other);
          this.lookTo(other,s);
          s.p.gesture?.(waves[(s.id+g.id)%waves.length]);
          other.p.gesture?.(other.id%2?'lazy-wave':'small-wave',.32+.075*(other.id%6));
        }
        for (const m of M) if (m !== s) { m.p.hear?.(g.turnT); m.p.setExpression(this.r() < 0.5 ? 'listen' : 'smile', 0.5 + this.r() * 0.3); m.glanceT = 2 + this.r() * 4; }
      }
    } else {
      const s = M[g.speaker];
      g.turnT -= dt; g.lookT -= dt;
      if (g.lookT <= 0) { g.lookAt = (g.speaker + 1 + Math.floor(this.r() * (n - 1))) % n; g.lookT = 1.5 + this.r() * 1.5; }
      if (g.turnT <= 0) {
        s.speaking = false; this.setAnim(s, 'idle'); s.p.setExpression('smile', 0.4);
        g.prev = g.speaker; g.speaker = -1; g.pauseT = 0.2 + this.r() * 0.6;
        // listeners nod in the pause
        for (const m of M) if (m !== s && this.r() < 0.6) m.nodT = 0.6;
        // laughter: a group event, about 1.5 a minute (one turn in eight or so)
        if (this.r() < 0.12) for (const m of M) m.laughT = (m === s ? 0.01 : 0.1 + this.r() * 0.2);
      }
    }
    // where everyone looks: the speaker at a listener (or at you), listeners at the speaker, with glances
    for (let i = 0; i < n; i++) {
      const m = M[i];
      if (m.fan) continue; // The photo routine owns her gaze until she returns.
      if (m.att) { if (m.att === 'you' || m.att === 'glance') { if (m.look !== this.you) this.lookYou(m); } else if (m.lookN !== m.att) this.lookTo(m, m.att); continue; }
      if (g.speaker === i) { if (g.you !== null && g.lookT > 2.6) this.lookYou(m); else this.lookTo(m, M[g.lookAt]); continue; }
      m.glanceT -= dt;
      if (g.speaker >= 0) {
        // a glance away (at another member, or at you when you're in the circle) for about 0.7 s, then back
        if (m.glanceT < 0) { if (m.glanceT < -0.7) m.glanceT = 2 + this.r() * 5; else if (m.glanceT > -dt * 1.5) { if (g.you !== null) this.lookYou(m); else { const o = M[(i + 1 + Math.floor(this.r() * (n - 1))) % n]; this.lookTo(m, o); } } }
        else this.lookTo(m, M[g.speaker]);
      } else if (g.hush && m.look === this.you) this.lookOff(m);
    }
  }

  // ------------------------------------------------------------------------------------------ social (2026-12-16)
  // The greeting and the party guest (engine/onfoot-social.ts, driven from doings.ts): a member's attention for a
  // moment, a line outside their group's talk, a group's talk paused, and the party guest out of their circle (moved by
  // the engine, posed here), all through the crowd's own animation and look paths. Nothing here draws a new person.
  /** someone's attention: on you, a glance at you, on another person (the party guest), or back on their group */
  attend(n: Npc, to: Npc | 'you' | 'glance' | null) {
    n.att = to;
    if (to === null) { if (n.look === this.you) this.lookOff(n); }
    else if (to === 'you' || to === 'glance') this.lookYou(n); else this.lookTo(n, to);
  }
  /** Pause or resume one reason independently of the others. */
  hush(g: Group, bit: number, on: boolean) { g.hush = on ? g.hush | bit : g.hush & ~bit; if (!g.hush) g.pauseT = Math.min(g.pauseT, 0.5); }
  /** a line said outside their group's talk: the mouth and (standing) the talk gesture for its length */
  sayLine(n: Npc, text: string, seconds: number) {
    n.p.say(text, seconds); n.p.setExpression('talking', 0.75); n.sayT = seconds;
    if (n.pose !== 'sit' && n.anim !== 'walk' && !n.away) this.setAnim(n, 'talk');
  }
  /** a reaction clip (the party guest's crash): a groan or an eye-roll head shake; a seated or holding person keeps
   *  their legs and their drink (the head shake for anyone with something in hand) */
  react(n: Npc, kind: 'groan' | 'shake') {
    const k = kind === 'groan' && n.held ? 'shake' : kind;
    this.clips.play(n.p, k, { upper: true });
  }
  /** the party guest: out of their circle, their drink set down till they're back */
  partyOn(n: Npc) {
    const g = n.group;
    if (g) {
      // Keep the dancer in the party but out of the conversation. Otherwise
      // speakers keep addressing the empty spot and cue nods and laughs
      // on a guest dancing across the yard. Preserve the other guests' turn.
      const speaker = g.members[g.speaker], prev = g.members[g.prev], listener = g.members[g.lookAt];
      g.members = g.party.roster.filter(m => m !== n);
      g.speaker = g.members.indexOf(speaker);
      g.prev = g.members.indexOf(prev);
      if (g.members.length < 2 && g.speaker >= 0) {
        speaker.speaking = false;
        this.setAnim(speaker, 'idle');
        g.speaker = -1;
      }
      if (g.speaker < 0) g.pauseT = 0.4;
      g.lookAt = listener === n ? (g.speaker + 1) % g.members.length : Math.max(0, g.members.indexOf(listener));
      for (const m of g.members) if (m.lookN === n) this.lookOff(m);
    }
    n.away = 'dance'; n.speaking = false; n.att = null; this.stowHeld(n); this.lookOff(n);
    n.x += n.ox; n.z += n.oz; n.ox = 0; n.oz = 0;
    if (n.anim === 'talk' || n.anim === 'laugh') this.setAnim(n, 'idle');
    this.clips.play(n.p, this.reduced ? 'party-small' : 'party', { jump: this.reduced ? 0 : 0.06 });
  }
  /** what the party guest's body does: walking (the dance's arms over the walk), dancing in place, walking home */
  partyMove(n: Npc, how: 'walk' | 'dance' | 'home') {
    if (!n.away) return;
    n.away = how;
    const clip = how === 'home' ? null : this.reduced ? 'party-small' : 'party';
    if (!clip) this.clips.stop(n.p);
    else if (this.clips.playing(n.p) !== clip || how === 'walk') this.clips.play(n.p, clip, { upper: how === 'walk', jump: this.reduced || how === 'walk' ? 0 : 0.06 });
    this.setAnim(n, how === 'dance' ? 'idle' : 'walk');
  }
  /** back in their place (the engine walked them there): the circle has them again */
  partyOff(n: Npc) {
    if (!n.away) return;
    // recruitParty borrows the last member, so returning them keeps the
    // current speaker and listener indices intact.
    if (n.group) n.group.members = n.group.party.roster;
    n.away = null; this.clips.stop(n.p); this.setAnim(n, 'idle'); this.settleHeld(n);
    n.x = n.tx; n.z = n.tz; n.heading = n.th; n.ox = 0; n.oz = 0;
    // (repair) back while you're talking with his circle: he looks at you with the rest
    if (n.group?.you !== null && n.group?.you !== undefined) this.lookYou(n);
    else if (n.group) n.group.pauseT = Math.min(n.group.pauseT, 0.8);
  }
  // ------------------------------------------------------------------------------------------ Fan Club (2026-12-21)
  /** a fan (lot57/fans.ts): out of her circle or her seat (her seat stays hers), her drink set down till she's back;
   *  the engine moves her body and the crowd animates it here (update(): the `away` branch) */
  fanOn(n: Npc) {
    // Keep the seats and the dancer's return slot. More than one member
    // can leave for the same photo, and they may return in any order.
    if (n.group) {
      this.hush(n.group, FAN_VISIT, true);
      for (const m of n.group.members) if (!m.fan && m.lookN === n) this.lookOff(m);
    }
    n.away = 'dance'; n.fan = 'stand'; n.speaking = false; n.att = null; n.sayT = 0; this.stowHeld(n); this.lookOff(n);
    n.x += n.ox; n.z += n.oz; n.ox = 0; n.oz = 0;
    if (n.pose === 'sit' && n.seat) { const s = n.seat; n.x = s.ax; n.z = s.az; n.y = this.ctx ? this.ctx.height(n.x, n.z) : 0; n.pose = 'stand'; n.sitK = 0; }
    this.setAnim(n, 'idle');
  }
  fanMove(n: Npc, how: 'walk' | 'stand') { if (!n.fan) return; n.fan = how; n.away = how === 'walk' ? 'walk' : 'dance'; this.setAnim(n, how === 'walk' ? 'walk' : 'idle'); }
  /** back in her place: her circle slot, or her seat (she sits down again); her drink back in hand */
  fanOff(n: Npc) {
    if (!n.fan) return;
    n.away = null; n.fan = undefined; n.sayT = 0; this.lookOff(n); this.settleHeld(n);
    if (n.group && !n.group.party.roster.some(m => m.fan)) this.hush(n.group, FAN_VISIT, false);
    if (n.mode === 'seat' && n.seat) this.seatNow(n);
    else { n.x = n.tx; n.z = n.tz; n.heading = n.th; n.ox = 0; n.oz = 0; this.setAnim(n, 'idle'); }
    n.p.setExpression('smile', 0.5);
    if (n.group) n.group.pauseT = Math.min(n.group.pauseT, 0.8);
  }
  /** (Fan Club) who opens your talk when you join a circle, and with which line: a woman's fan greeting with heart eyes
   *  when the player is Chad (lot57/fans.ts greeting); null for the usual opener */
  fanOpener: ((g: Group, by: Npc) => { by: Npc; line: string } | null) | null = null;

  /** the party guest's look: at you, at someone, or ahead */
  partyLook(n: Npc, to: Npc | 'you' | null) { if (to === 'you') this.lookYou(n); else if (to) this.lookTo(n, to); else this.lookOff(n); }
  /** out of the social pieces at once (their party arrived, left or was placed by the clock) */
  private unparty(m: Npc) {
    if (m.away) { m.away = null; this.clips.stop(m.p); }
    if (m.fan) { m.fan = undefined; m.p.setExpression('hearts', 0); }
    m.att = null; m.sayT = 0;
  }

  // ------------------------------------------------------------------------------------------ staff at work
  private stepCrew(n: Npc, dt: number, player: { x: number; z: number }) {
    if (this.stepRoute(n, dt, player)) return;
    n.wipeT -= dt;
    if (n.role === 'barback') {
      // the back bar: the taps, then a stretch of counter to wipe, clear of the other bartender
      if (n.wipeT > 0) return;
      const post = this.post(n), main = this.staff[0];
      let z = post.z0 + this.r() * (post.z1 - post.z0);
      for (let k = 0; k < 6 && main && Math.abs(z - main.tz) < 2.2; k++) z = post.z0 + this.r() * (post.z1 - post.z0);
      const taps = this.r() < 0.5;
      n.tx = taps ? post.workX : post.x; n.tz = z; n.th = taps ? post.workFace : post.face;
      n.route = [[n.x, n.z], [n.tx, n.tz]]; n.ri = 1; n.spd = 1.0;
      n.then = () => {
        n.heading=n.th;n.wipeT=5+this.r()*6;
        if(!this.reduced)this.clips.play(n.p,taps?'pour':'wipe',{upper:true,seconds:taps?2.8:n.wipeT-.3});
      };
    } else if (n.role === 'busser') {
      if (n.wipeT > 0) return;
      this.busserLeg(n);
    } else if (n.role === 'host' || n.role === 'attendant') {
      // the host turns to whoever comes in; the attendant waves now and then
      n.heading += wrap(n.th - n.heading) * Math.min(1, dt * 3);
      if (n.role === 'host' && !n.greeted && Math.hypot(player.x - n.x, player.z - n.z) < 3.2 && !this.talkAny) {
        n.greeted = true; this.setAnim(n, 'talk'); n.p.setExpression('smile', 0.8); n.p.say('Welcome to Diamond Boulevard. Grab any open seat.', 2.4); n.speaking = true;
        if(!this.reduced)this.clips.play(n.p,'admit',{upper:true});
        this.onCaption(n.name, 'Welcome to Diamond Boulevard. Grab any open seat.', 3); n.wipeT = 2.6;
      } else if (n.speaking && n.wipeT <= 0) { n.speaking = false; this.setAnim(n, 'idle'); }
    }
  }

  /** the busser's rounds of the yard: the end of a table, a few seconds' wiping, the next table */
  private busserLeg(n: Npc) {
    const tables = [[-12, -33], [-3, -33], [6, -33], [15, -33], [15, -19], [6, -19], [-3, -19], [-12, -19], [-12, -5], [-3, -5], [6, -5], [15, -5]];
    const k = (Math.floor(n.phase) + 1) % tables.length; n.phase = k;
    const [cx, cz] = tables[k], end = this.r() < 0.5 ? -1 : 1;
    const x = cx + (this.r() - 0.5) * 0.5, z = cz + end * 2.05;
    if (!this.walkTo(n, x, z, () => { n.heading = Math.atan2(cx - n.x, cz - n.z); n.th = n.heading; n.wipeT = 3 + this.r() * 4; })) n.wipeT = 1;
  }

  // ------------------------------------------------------------------------------------------ the frame
  /** move, animate and choose how everyone is drawn; `total` is what the renderer drew in the last frame */
  update(dt: number, camera: THREE.Camera | null, player: { x: number; z: number }) {
    this.simT += dt; this.frameN++;
    const P = this.prof, t0 = performance.now();
    P.plan = 0; P.planN = 0;
    let talk = false;
    for (let i = 0; i < this.groups.length && !talk; i++) { const t = this.groups[i].talk; talk = !!t && t.stage !== 'done'; }
    this.talkAny = talk;
    this.tickParties(dt);
    for (const g of this.groups) if (g.active && g.ready) this.stepGroup(g, dt);
    for (const w of this.walkers) if (!w.shown && w.wipeT < 0 && this.walkers.indexOf(w) < this.streetN) { w.wipeT += dt; if (w.wipeT >= 0) this.startWalker(w, false); }
    const t1 = performance.now(); P.talk = t1 - t0;
    for (const n of this.npcs) {
      if (!n.shown) continue;
      if (n.mode === 'walker') { this.stepRoute(n, dt, player); }
      else if (n.mode === 'crew') this.stepCrew(n, dt, player);
      else if (n.away) {
        // the party guest (engine/onfoot-social.ts moves them): on the ground, the walk or the dance
        if (this.ctx) n.y = this.ctx.height(n.x, n.z);
        // (Fan Club: a fan walks or stands; the talk gesture while she says her line)
        if (n.fan) { const w = n.fan === 'walk' ? 'walk' : n.sayT > 0 ? 'talk' : 'idle'; if (n.anim !== w) this.setAnim(n, w); }
        else {
        const want = n.away === 'dance' ? 'idle' : 'walk';
        if (n.anim !== want && n.anim !== 'laugh') this.setAnim(n, want);
        // (repair: never touching anyone) while he's at a group or with you, and within about 1.5 m of anyone (you too),
        // the fist pumps go up, not forward
        const was = this.clips.nearing(n.p), r = was ? 1.8 : 1.5;
        this.clips.near(n.p, this.partyFacing || !!this.bodyNear(n.x, n.z, r, n) || Math.hypot(this.you.x - n.x, this.you.z - n.z) < r);
        }
      }
      else if (n.route) this.stepRoute(n, dt, player);
      else if (n.mode === 'seat') this.stepSeat(n, dt);
      else if (this.visits?.visitor === n && n.group?.you === null) {
        // Keep the original circle slot reserved for their return.
        const clip = this.visits.walking(n) ? 'walk' : 'talk';
        if (n.anim !== clip) this.setAnim(n, clip);
        if (this.ctx) n.y = this.ctx.height(n.x, n.z);
      }
      else {
        // walking to a slot (little side-steps), stepping aside for you; staff along their counter
        const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
        const moving = d > 0.03;
        // (the regulars side-step into a slot at 0.75 m/s; staff walk along the counter at an ordinary 1.2 m/s, the pace
        // the builder's walk cycle is tuned for)
        // (2026-12-27: a guest goes round the outside of their circle, never across it: the table is in the middle)
        if (moving && n.role === 'regular' && n.group) stepRound(n, n.group.cx, n.group.cz, n.tx, n.tz, 0.75 * dt);
        else if (moving) { const k = Math.min(1, ((n.role === 'regular' ? 0.75 : 1.2) * dt) / d); n.x += dx * k; n.z += dz * k; }
        if (n.role === 'regular') {
          const px = player.x - (n.x + n.ox), pz = player.z - (n.z + n.oz), pd = Math.hypot(px, pz);
          const want = pd < 0.62 && n.group?.you === null ? 0.3 : 0;
          const ax = want ? (-px / (pd || 1)) * want : 0, az = want ? (-pz / (pd || 1)) * want : 0;
          n.ox += (ax - n.ox) * Math.min(1, dt * 3); n.oz += (az - n.oz) * Math.min(1, dt * 3);
        }
        // the body turns toward its facing (staff turn to work and back); staff walking face the way they go; a
        // standing listener turns part of the way toward whoever is speaking (the head does the rest), more slowly
        const listen = n.role === 'regular' && !moving;
        const face = n.role !== 'regular' ? (d > 0.25 ? Math.atan2(dx, dz) : n.th) : listen ? this.listenFace(n) : n.th;
        const dh = wrap(face - n.heading); n.heading += dh * Math.min(1, dt * (listen ? 2.5 : 5));
        if (n.role !== 'regular') {
          const want = d > 0.25 ? 'walk' : moving || Math.abs(dh) > 0.35 ? 'turn' : n.speaking ? 'talk' : 'idle';
          if (want !== n.anim) this.setAnim(n, want);
        } else {
          // (little steps while the body comes round: the builder's 'turn')
          const turning = Math.abs(dh) > (n.anim === 'turn' ? 0.08 : 0.3);
          if ((moving || turning) && n.anim !== 'turn' && n.anim !== 'talk' && n.anim !== 'laugh') this.setAnim(n, 'turn');
          else if (!moving && !turning && n.anim === 'turn') this.setAnim(n, 'idle');
        }
      }
      // a line said outside their group's talk (a greeting, a groan) has run its length
      if (n.sayT > 0) { n.sayT -= dt; if (n.sayT <= 0) { n.sayT = 0; if (n.anim === 'talk' && !n.speaking) this.setAnim(n, 'idle'); n.p.setExpression('smile', 0.5); } }
      // laughter (seated people laugh with their face and shoulders: the builder's laugh is a standing one)
      if (n.laughT > 0) { n.laughT -= dt; if (n.laughT <= 0) { if (n.pose === 'sit') n.p.setExpression('smile', 1); else { n.p.setExpression('laugh', 1); n.anim = 'laugh'; n.playing = 'laugh'; } n.laughT = -1.4; } }
      else if (n.laughT < 0) { n.laughT += dt; if (n.laughT >= 0) { n.laughT = 0; n.p.setExpression('smile', 0.6); this.setAnim(n, n.speaking ? 'talk' : 'idle'); } }
      n.p.group.position.set(n.x + n.ox, n.y, n.z + n.oz); n.p.group.rotation.y = n.heading;
      // (2026-12-21, "npcs aren't gliding") moving now? (held half a second after they stop, for the last step)
      { const gx = n.x + n.ox, gz = n.z + n.oz, d = n.mx === undefined ? 0 : Math.hypot(gx - n.mx, gz - n.mz!);
        n.mx = gx; n.mz = gz; n.moving = d > 1e-4 && d < 1 ? 0.5 : Math.max(0, (n.moving ?? 0) - dt); }
    }
    const t2 = performance.now(); P.move = t2 - t1;
    // Animate nearby bodies at 30 Hz, then 10 Hz to 40 m and 5 Hz beyond. Ultra also draws moving
    // bodies out to 75 m. Keep those walkers at 30 Hz so each foot keeps up with its moving root.
    let k = 0;
    for (const n of this.npcs) {
      if (!n.shown) continue;
      // (2026-12-21) anyone moving within 40 m at 30 Hz on every preset: at 10 Hz the body ran on between poses and the
      // planted foot slid with it, then snapped back (the walking check, tests/onfoot-talkwalk.mjs)
      const hz = n.dist < 15 || (n.moving && n.dist < 40) || (this.ultra && n.anim === 'walk') ? 30 : n.dist < 40 ? 10 : 5;
      n.acc += dt;
      if (isBody(n.rep) || !camera) {
        if (n.acc >= 1 / hz - 1e-4) { this.animate(n); k++; }
        else if (n.moving) carryStep(n.p.group,dt);
      }
    }
    P.anim = performance.now() - t2; P.animN = k;
  }
  /** one step of a person's animation (their accumulated time, at most a quarter second), then the overlays */
  private animate(n: Npc) {
    const step = Math.min(n.acc, 0.25);
    this.aim(n, step);
    const hints = n.p.group.userData;
    hints.footHeight = this.ctx?.height;
    hints.raining=this.raining&&!this.reduced&&n.pose!=='sit'&&!n.away&&!n.fan&&!this.sheltered?.(n.x,n.z);
    hints.witness=n.notice===this.source&&this.simT<(n.noticeEnd??0);
    hints.carrying = n.held ? n.hold : null;
    hints.party = !!n.away;
    hints.passing = 0;
    if (this.you && n.moving && n.dist < 3) {
      const dx = this.you.x-n.x, dz = this.you.z-n.z;
      const x = dx*Math.cos(n.heading) - dz*Math.sin(n.heading);
      const z = dx*Math.sin(n.heading) + dz*Math.cos(n.heading);
      if (z > -.5 && z < 1.6 && Math.abs(x) < 1.2) {
        hints.passing = Math.sign(x)*clamp((1.2-Math.abs(x))*2,0,1)*clamp(1.6-z,0,1);
      }
    }
    if (n.group) {
      n.p.group.userData.restSlot = n.group.members.indexOf(n);
      n.p.group.userData.restTime = this.simT + n.group.id*3.57;
    }
    n.p.group.userData.seatKind = n.seat?.stepOver ? 'stepOver' : n.seat?.kind;
    if (n.pose === 'sit') n.p.group.userData.floor = this.ctx ? this.ctx.height(n.x, n.z) : 0;
    n.p.update(step);
    n.acc0 = step; n.acc = 0; n.posedT = this.simT;
    // (2026-12-16) the party guest's dance and the others' reactions, over the builder's pose, under the held drink's
    this.clips.apply(n.p, step);
    this.pose(n, step);
  }
  /**
   * Tell the builder where a person looks, at the animation's rate: when the target changes (another person, your
   * eyes, nothing), and a few times a second while it stays the same, to follow a head that moves (the builder
   * smooths the head onto it). Another person's eyes are read here, not every frame.
   */
  private aim(n: Npc, step: number) {
    // The standalone route replay has walkers and no observer. There
    // is no player to notice or step around in that view.
    if(this.you&&!this.reduced&&!n.speaking&&!n.away&&!n.fan&&!n.att&&n.pose!=='sit'&&!n.group?.hush) {
      const dx=this.you.x-n.x,dz=this.you.z-n.z,d2=dx*dx+dz*dz;
      if(d2>13)n.noticed=false;
      if(!n.noticed&&d2<6.25&&dx*Math.sin(n.heading)+dz*Math.cos(n.heading)>0&&
          (n.noticeEnd??0)<this.simT&&(n.mode==='circle'||n.mode==='walker')) {
        n.noticed=true;n.notice=this.you;
        const wait=.11+.064*(n.id%7);
        n.noticeStart=this.simT+wait;n.noticeEnd=n.noticeStart+.64+.095*(n.id%5);
        if(!n.held&&!n.moving&&n.id%4===2)n.p.gesture?.('lazy-wave',wait);
      }
      if(n.notice&&this.simT>=(n.noticeStart??0)&&this.simT<(n.noticeEnd??0)){
        n.lookAge+=step;
        if(n.lookSent!==n.notice||n.lookAge>=LOOK_EVERY) {
          n.p.lookAt(n.notice);n.lookSent=n.notice;n.lookAge=0;
        }
        return;
      }
    }
    const viaN = n.lookN !== null && n.look === n.lv;
    const key: object | null = viaN ? n.lookN : n.look === n.lv ? null : n.look;
    n.lookAge += step;
    if (key === n.lookSent && (key === null || n.lookAge < LOOK_EVERY)) return;
    if (viaN) n.lookN!.p.eyes(n.lv);
    n.p.lookAt(key === null ? null : n.look);
    n.lookSent = key; n.lookAge = 0;
  }
  /** everyone out now in their pose at once (the clock was set): not every new body in the first frame after it */
  private prepose() {
    for (const n of this.npcs) {
      if (!n.shown || this.simT - n.posedT <= STALE) continue;
      n.p.group.position.set(n.x + n.ox, n.y, n.z + n.oz); n.p.group.rotation.y = n.heading;
      n.acc = Math.max(n.acc, POSE_STEP); this.animate(n);
      // (and back to their own phase, so their next steps don't all land on the same frame)
      n.acc = ((n.id * 0.618) % 1) / 10;
    }
  }
  /** put what they hold in their hand (once a frame at most) */
  private hold(n: Npc) {
    if (!n.held) return;
    placeHeld(n.p, n.held, n.heading, this._v, this._w, n.bones);
    n.heldF = this.frameN;
  }
  /**
   * How everyone is drawn this frame (lot57/crowdview.ts), once the camera is placed for it: `total` is what the
   * renderer drew in the last frame. Anyone who has just become a body is posed now, so nobody shows a stale pose.
   */
  draw(camera: THREE.Camera, total: { calls: number; tris: number }) {
    const l0 = LOD_RANGES[this.quality][0];
    for (const n of this.npcs) this.wasBody[n.id] = isBody(n.rep) ? 1 : 0;
    const P = this.prof, t0 = performance.now();
    camera.updateMatrixWorld();
    this.view.allot(this.npcs, camera, total, l0 + 0.5);
    const t1 = performance.now(); P.allot = t1 - t0;
    this.view.pump();
    const t2 = performance.now(); P.pump = t2 - t1;
    let k = 0;
    for (const n of this.npcs) {
      n.lod = n.rep === 'm0' ? 0 : n.rep === 'm1' ? 1 : 2;
      if (!n.shown || !isBody(n.rep)) continue;
      // (a body whose pose is stale: just turned from a cut-out, which keeps no pose of its own, and not posed lately;
      // or repainted, which leaves the painting pose on the bones)
      // (with a quarter-second step, so the head is already most of the way onto whoever they look at: the builder
      // smooths the head toward its target, and from a stale aim a 1/30 s step left it looking elsewhere)
      if (n.posedT === -Infinity || (!this.wasBody[n.id] && this.simT - n.posedT > STALE)) { n.acc = Math.max(n.acc, POSE_STEP); this.animate(n); k++; }
      // (what they hold, for those whose animation step didn't already put it in their hand this frame)
      else if (n.held && n.heldOn && n.heldF !== this.frameN) this.hold(n);
    }
    P.post = performance.now() - t2; P.postN = k;
  }
  private wasBody: number[] = [];
  /** where a standing guest faces: their place in the circle, turned part of the way toward whoever of the others is
   *  speaking in their own talk, or spoke last (through the pause); when you're talking with them, their places */
  private listenFace(n: Npc) {
    const g = n.group;
    // (2026-12-16) turned partly toward you while they greet you (the head the rest), or toward the party guest
    const at = n.att;
    if (at === 'you' || (at && at !== 'glance')) {
      const tx = at === 'you' ? this.you.x : at.x + at.ox, tz = at === 'you' ? this.you.z : at.z + at.oz;
      const a = Math.atan2(tx - (n.x + n.ox), tz - (n.z + n.oz)), lim = at === 'you' ? 70 * DEG : TURN_MAX;
      return n.th + clamp(wrap(a - n.th) * 0.75, -lim, lim);
    }
    // (2026-12-27) with you in the circle: turned to whoever of the others is speaking, else to your place in it. They
    // keep their own places when you join, so the ones beside you turn further than when everyone was spread evenly
    if (g && g.you !== null && g.ready) {
      const s = g.members.find((m) => m.speaking && m !== n && !m.away), r = g.r + CIRCLE.out;
      const tx = s ? s.x : g.cx + Math.sin(g.you) * r, tz = s ? s.z : g.cz + Math.cos(g.you) * r;
      return n.th + clamp(wrap(Math.atan2(tx - n.x, tz - n.z) - n.th) * 0.7, -55 * DEG, 55 * DEG);
    }
    if (!g || !g.ready || (g.talk && g.talk.stage !== 'done')) return n.th;
    const k = g.speaker >= 0 ? g.speaker : g.prev;
    if (k < 0) return n.th;
    const s = g.members[k];
    if (!s || s === n) return n.th;
    const a = Math.atan2(s.x + s.ox - (n.x + n.ox), s.z + s.oz - (n.z + n.oz));
    return n.th + clamp(wrap(a - n.th) * TURN_K, -TURN_MAX, TURN_MAX);
  }
  /** a seated guest: sitting down after the walk in, then turning a little on the seat toward whoever they listen to */
  private stepSeat(n: Npc, dt: number) {
    const s = n.seat; if (!s) return;
    if (n.sitK > 0 && n.sitK < 1) {
      // sitting down: onto the seat at once; the animator carries the body there, turns it and lowers it
      n.sitK = 1;
      if (n.pose !== 'sit') { n.pose = 'sit'; this.setAnim(n, 'sit'); }
      const k = n.sitK;
      n.x = s.ax + (s.x - s.ax) * k; n.z = s.az + (s.z - s.az) * k; n.y = Math.max(-0.1, s.y - 0.47) * k;
      n.heading += wrap(s.face - n.heading) * Math.min(1, dt * 8);
      return;
    }
    if (n.sitK === 0) return;
    // (a seated listener's hips turn on the seat, up to 25 degrees, toward the speaker; the head does the rest)
    let want = s.face;
    // (toward the person they look at, where they are now; or toward your eyes)
    const L = n.lookN, lx = L ? L.x + L.ox : n.look ? n.look.x : 0, lz = L ? L.z + L.oz : n.look ? n.look.z : 0;
    if (L || n.look) { const a = Math.atan2(lx - n.x, lz - n.z); want = s.face + clamp(wrap(a - s.face) * 0.6, -25 * DEG, 25 * DEG); }
    n.heading += wrap(want - n.heading) * Math.min(1, dt * 2.5);
  }
  /**
   * Ultra: the first of P1b's two groups gets the builder's close-up body (LOD 0: separate eyes, lashes, teeth,
   * clothes), shown within a few metres, so the person who talks to you when you join is the most detailed one on
   * screen. It takes seconds per person, so the page calls this at load or behind a toast, never mid-conversation.
   */
  buildCloseUps() {
    const t0 = performance.now(); finish(this.closeUps());
    return Math.round(performance.now() - t0);
  }
  *closeUps(): Steps {
    for (const g of this.groups.slice(0, 2)) { const m = g.members[0]; if (!m || m.closeUp) continue; yield; m.p.setLod(0); m.p.setLod(2); m.closeUp = true; m.rep = 'off'; m.p.group.visible = false; }
  }

  /** after the builder's animation: a sip, a held drink in the right hand, a nod, a seated speaker's hand, a laugh's
   *  shoulders, the attendant's wave, the busser's wipe; then put the held item in the hand */
  pose(n: Npc, dt: number) {
    const b = n.bones;
    // a nod: 8 to 12 degrees at about 2 Hz for 0.6 s
    if (n.nodT > 0) { if (b.head) { this._q.setFromAxisAngle(this._ax.set(1, 0, 0), Math.abs(Math.sin((0.6 - n.nodT) * Math.PI * 2)) * 10 * DEG); b.head.quaternion.multiply(this._q); } n.nodT -= dt; }
    // a seated laugh: the shoulders bounce, the head tips back
    if (n.pose === 'sit' && n.laughT < 0) {
      const w = Math.sin(-n.laughT / 1.4 * Math.PI);
      if (b.chest) b.chest.quaternion.multiply(this._q.setFromAxisAngle(this._ax.set(1, 0, 0), -Math.abs(Math.sin(n.laughT * 14)) * 4 * DEG * w));
      if (b.head) b.head.quaternion.multiply(this._q.setFromAxisAngle(this._ax.set(1, 0, 0), -9 * DEG * w));
    }
    // a seated speaker beats the words with the free hand
    if (n.pose === 'sit' && n.sitK >= 1) {
      n.beat += ((n.speaking ? 1 : 0) - n.beat) * Math.min(1, dt * 4);
      if (n.beat > 0.02) { n.phase += dt * 2.3; armPose(n.p, n.held ? 'L' : 'R', n.beat * (0.35 + 0.3 * Math.abs(Math.sin(n.phase))), 55 + 25 * Math.abs(Math.sin(n.phase * 1.7)), 18, this._q, this._ax, b); }
    }
    if (n.role === 'attendant' && n.shown) {
      n.waveT -= dt;
      if (n.waveT < 0) {
        // Acknowledge the approaching player, with a lower gesture for
        // a guest already at the door. Wait for the next opportunity
        // rather than waving into an empty driveway.
        if (n.dist < 12 && !n.held && !n.speaking) {
          this.lookYou(n);
          n.p.gesture?.(n.dist<3?'lazy-wave':n.dist<7?'wave':'high-wave');
        }
        n.waveT = 8.2 + (n.id % 4);
      }
    }
    if ((n.role === 'busser' || n.role === 'barback') && !n.route && n.wipeT > 0 && !this.clips.playing(n.p)) armPose(n.p, 'R', 0.8, 70 + 12 * Math.sin(this.simT * 5), 30 + 10 * Math.sin(this.simT * 5 + 1), this._q, this._ax, b);
    if (!n.held) return;
    // a sip every 40 to 90 s: the cup comes up to the mouth for about a second and a half
    n.sipT -= dt;
    if (n.sipT < 0 && !n.speaking) { n.sipK = Math.min(1, -n.sipT / 0.4) * (n.sipT > -1.1 ? 1 : Math.max(0, (1.5 + n.sipT) / 0.4)); if (n.sipT < -1.5) { n.sipT = 40 + ((n.id * 37) % 50); n.sipK = 0; } }
    else if (n.sipT < 0) n.sipT = 3;
    holdPose(n.p, n.anim === 'laugh' ? 0.6 : 1, this._q, this._ax, n.sipK, b);
    if (n.heldOn) this.hold(n);
  }

  // ------------------------------------------------------------------------------------------ queries
  /** the person a ray from the camera hits first (a capsule round each one drawn), within maxT */
  hit(ray: THREE.Ray, maxT: number): { npc: Npc; t: number } | null {
    let best: { npc: Npc; t: number } | null = null;
    for (const n of this.npcs) {
      if (!n.shown || n.rep === 'off') continue;
      const top = n.pose === 'sit' ? 1.3 : 1.7;
      const a = this._v.set(n.x + n.ox, n.y + 0.25, n.z + n.oz), b = this._w.set(n.x + n.ox, n.y + top, n.z + n.oz);
      const t = rayCapsule(ray, a, b, 0.32);
      if (t !== null && t < maxT && (!best || t < best.t)) best = { npc: n, t };
    }
    return best;
  }
  stats() {
    const act = this.npcs.filter((n) => n.shown), v = this.view.stats;
    const inside = (n: Npc) => n.x > -48 && n.x < 52 && n.z > -48 && n.z < 10;
    return {
      npcs: act.length, guests: act.filter((n) => n.role === 'regular').length, inside: act.filter(inside).length,
      groups: this.groups.filter((g) => g.active).length, talking: this.groups.filter((g) => g.active && g.ready && g.members.length > 1).length,
      seated: act.filter((n) => n.pose === 'sit').length,
      walkers: act.filter((n) => !!n.route && n.wipeT >= 0).length, street: act.filter((n) => n.role === 'walker').length,
      staff: act.filter((n) => n.mode === 'post' || n.mode === 'crew').length,
      drawn: act.filter((n) => n.rep !== 'off').length, bodies: v.meshes, impostors: v.imps, lod0: v.lod0, lod1: v.lod1, lod2: v.lod2, shadows: v.shadows, heldDrawn: v.held,
      tris: v.npcTris, calls: v.npcCalls, venueTris: v.venueTris, venueCalls: v.venueCalls,
      buildMs: this.buildMs, workerMs: v.workerMs.slice(-12), workerErrors: this.view.errors.slice(-3), workers: this.view.workers, lod1Built: v.lod1Built, lod1Pending: this.view.lod1Pending, paintMs: Math.round(v.paintMs), atlas: v.atlas,
      target: this.target, share: +this.share.toFixed(3), routeFails: this.routeFails, taken: this.taken.size,
    };
  }
}

/**
 * Hold something in the right hand: the forearm comes up to about waist height, steady (it stops swinging with the
 * walk and the talk gestures on that side). Rotations are about the bones' rest-frame axes, after the builder's
 * animation has written them (the builder's own files are unchanged). `sip` (0..1) brings it up to the mouth.
 */
export function holdPose(p: Person, k: number, q: THREE.Quaternion, ax: THREE.Vector3, sip = 0, b: PoseBones = poseBones(p)) {
  holdArm(p, 'R', k, q, ax, sip, b.armR, b.foreR, b.handR);
}
/**
 * An arm raised for a gesture, a wave or a wipe, on either side: the upper arm lifted `lift` degrees forward from the
 * builder's stance and the elbow bent `elbow` degrees, blended in by k. Same rest-frame axes as holdPose; the left
 * side is its mirror image.
 */
export function armPose(p: Person, side: 'L' | 'R', k: number, elbow: number, lift: number, q: THREE.Quaternion, ax: THREE.Vector3, b: PoseBones = poseBones(p)) {
  const arm = side === 'R' ? b.armR : b.armL, fore = side === 'R' ? b.foreR : b.foreL;
  if (!arm || !fore || k <= 0) return;
  const a = p.rig.armAngle, s = side === 'R' ? 1 : -1;
  _t.setFromAxisAngle(ax.set(0, 0, 1), s * (a - 10 * DEG) * 0.8).multiply(q.setFromAxisAngle(ax.set(1, 0, 0), -lift * DEG)).multiply(q.setFromAxisAngle(ax.set(0, 1, 0), s * 12 * DEG));
  if (lift > 100 && k > 0.4 && side === 'R') holds(b.handR, 'open');
  arm.quaternion.slerp(_t, clamp(k, 0, 1));
  _t.setFromAxisAngle(ax.set(Math.cos(a), -s * Math.sin(a), 0), -elbow * DEG);
  fore.quaternion.slerp(_t, clamp(k, 0, 1));
}
/**
 * Put a held item in the right hand: between the wrist and the fingers, upright, facing the way the body faces. Only
 * the chain from the scene down to the hand and its fingers is brought up to date (not the whole body's tree: the
 * renderer does that once for everyone).
 */
export function placeHeld(p: Person, item: THREE.Object3D, heading: number, v: THREE.Vector3, w: THREE.Vector3, b: PoseBones = poseBones(p)) {
  const hand = b.handR, fing = b.fingR;
  if (!hand || !fing) return;
  hand.updateWorldMatrix(true, false); fing.updateWorldMatrix(false, false);
  v.setFromMatrixPosition(hand.matrixWorld); w.setFromMatrixPosition(fing.matrixWorld);
  const cupish = !HELD_LOW.has(item.userData.item as ItemId);
  v.lerp(w, 0.55);
  // into the palm (toward the body's midline and a little forward), the base below the grip
  const fx = Math.sin(heading), fz = Math.cos(heading), lx = Math.cos(heading), lz = -Math.sin(heading);
  item.position.set(v.x + fx * 0.025 + lx * 0.035, v.y - (cupish ? 0.07 : 0.035), v.z + fz * 0.025 + lz * 0.035);
  item.rotation.set(0, heading, 0);
  // (a sculpted hand's own fingers close round it: blocky/grip.ts)
  const form = formOf(item.userData.item as ItemId), cup = form === 'cup';
  if (gripAt(hand, cup ? 'cup' : 'bowl', cup ? 0.039 : 0.035, v)) item.position.set(v.x, v.y - (cup ? 0.07 : 0.035), v.z);
}

/** the bones the crowd poses on top of the builder's animation (the builder's skeleton: the same objects at every
 *  level of detail), looked up once per person rather than by a walk of the whole tree each time */
export interface PoseBones { head: THREE.Object3D | null; chest: THREE.Object3D | null; armL: THREE.Object3D | null; armR: THREE.Object3D | null; foreL: THREE.Object3D | null; foreR: THREE.Object3D | null; handR: THREE.Object3D | null; fingR: THREE.Object3D | null }
export function poseBones(p: Person): PoseBones {
  const f = (name: string) => p.group.getObjectByName(name) ?? null;
  return { head: f('head'), chest: f('chest'), armL: f('armL'), armR: f('armR'), foreL: f('foreL'), foreR: f('foreR'), handR: f('handR'), fingR: f('fingR') };
}
/**
 * What a group costs to draw, as the renderer draws it: a call per mesh, and two for a transparent double-sided one
 * (three.js draws its back faces, then its front: a cup's glass), with its triangles twice.
 */
export function drawCost(o: THREE.Object3D) {
  let calls = 0, tris = 0;
  o.traverse((c) => {
    const m = c as THREE.Mesh; if (!m.isMesh) return;
    const mat = m.material as THREE.Material, g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const k = mat.transparent && mat.side === THREE.DoubleSide && !mat.forceSinglePass ? 2 : 1;
    calls += k; tris += t * k;
  });
  return { calls, tris };
}
const _t = new THREE.Quaternion();
const isBody = (r: Rep) => r === 'm0' || r === 'm1' || r === 'm2';
/** food held low in the palm (a boat, a box, a bowl); everything else is held as a cup */
const HELD_LOW = new Set<ItemId>(['pretzel', 'birria', 'asada', 'dumplings', 'garlic', 'cukes']);
/** the first hit of a ray on a vertical capsule (a to b, radius r), or null */
function rayCapsule(ray: THREE.Ray, a: THREE.Vector3, b: THREE.Vector3, r: number): number | null {
  // closest approach between the ray and the segment, then a sphere test there
  const d = ray.direction, o = ray.origin;
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z;
  const A = d.x * d.x + d.y * d.y + d.z * d.z, B = d.x * ux + d.y * uy + d.z * uz, C = ux * ux + uy * uy + uz * uz;
  const D = d.x * wx + d.y * wy + d.z * wz, E = ux * wx + uy * wy + uz * wz, den = A * C - B * B;
  let s = den > 1e-9 ? (B * E - C * D) / den : 0, u = den > 1e-9 ? (A * E - B * D) / den : 0;
  u = clamp(u, 0, 1); s = Math.max(0, (B * u - D) / A);
  const px = o.x + d.x * s - (a.x + ux * u), py = o.y + d.y * s - (a.y + uy * u), pz = o.z + d.z * s - (a.z + uz * u);
  const dist = Math.hypot(px, py, pz);
  if (dist > r) return null;
  return Math.max(0, s - Math.sqrt(r * r - dist * dist));
}
export type { Rep };
