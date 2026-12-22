// Chad's own emote, "Fan Club" (owner, 2026-12-21: "he has a unique emote (that's also seamless on the hud menu) that
// has girls like 4-7 and say omgggg can I get a picture etc and have heart eyes when they talk to him"; the brief is
// owner-refs/briefs/chad-fans-2026-12-21.md, Part 2). The press: Chad touches his sunglasses, the lens glints, and four
// to seven women among the venue's guests light up with heart eyes, hurry over to an arc in front of him, say a line
// each, hold up their phones and take a picture; on the timer, when he walks off or on a second press he says "Alright,
// gotta run.", they wave him off and walk back to what they were doing. A look and a gag: no credits, XP, gems, score
// or anything that changes a result.
//
// This file is the shared core for both walkable venues and is pure (no three.js, no DOM, no Math.random): who can be a
// fan, who is picked, the places on the arc, the timeline, the lines without repeats, the endings and the cooldown. Each
// venue drives it through a small room interface (Diamond Boulevard: lot57/fans.ts; Vega & Vinnie's:
// venues/sportsbar/fans.ts) that moves its own people with its own walk and animation paths and puts them back where
// they were; tests/chad-fans.mjs drives it with a fake room as well. Nobody is ever spawned for it.
//
// The gate for the modes that must not have it (a Cops and Robbers round or stash run, any timed on-foot task):
// `fanClubGate` below. A mode blocks it with one line, `fanClubGate.block('cops-round', true)` (and false to lift it);
// while anything blocks it the button is hidden, a running emote wraps up, and the walk-by hellos are the normal ones.
import { mulberry, hash32, type Rnd } from './sim/rng';

type Pt = { x: number; z: number };
/** someone at the venue: where they are and which way they face (atan2(dx, dz)) */
export interface FanBody extends Pt { id: number; name: string; heading: number }

const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------------------------------------ the gate
/**
 * The one switch for the modes (the brief's "Off where it could change a result"). Anything may block it by a reason
 * of its own; it's on again once nothing blocks it. Read by both venues every frame (the button, the emote, the
 * walk-by hellos). Not saved anywhere.
 */
export const fanClubGate = {
  reasons: new Set<string>(),
  /** block (on) or unblock (off) the emote for a reason, e.g. fanClubGate.block('cops-round', true) */
  block(reason: string, on: boolean) { if (on) this.reasons.add(reason); else this.reasons.delete(reason); },
  get enabled() { return this.reasons.size === 0; },
};

// ------------------------------------------------------------------------------------------------ the numbers
export const FAN = {
  /** who comes: within 18 m, widened to 35 m when fewer than four are near; four to seven */
  near: 18, wide: 35, min: 4, max: 7,
  /** the arc in front of him (m) and the spacing; nobody nearer than 1.1 m */
  arc0: 1.4, arc1: 2.1, apart: 0.7, closest: 1.1,
  /** the arc spans at most this either side of where he faces: the back half stays open (never every way out) */
  spread: 78 * DEG,
  /** the beats (s from the press) */
  glint: 0.9, pick: 0.4, go: 0.8,
  /** they hurry: this times the venue's walking pace */
  hurry: 1.5,
  /** a line each on arrival, 0.7 to 1.2 s apart; a bubble lasts this long; at most three up at once */
  gap: [0.7, 1.2] as const, bubble: 1.9, bubbles: 3,
  /** the phone goes up after the line, the flash after that; at most three flashes a second; another picture now and
   *  then while they stand there */
  phoneAfter: 0.35, flashAfter: 0.55, flashes: 3, again: [2.6, 4.2] as const,
  /** the wrap-up: on the timer, when he walks this far, or the button again; hearts stay on this long afterwards */
  timer: 14, walkAway: 5, heartsAfter: 6,
  /** the goodbyes, this far apart (bubbles: still at most three at once) */
  byeGap: 0.65,
  /** a walk that waits on the body standing up gives up waiting after this (s) */
  rise: 3,
  /** a walk that takes longer than this is given up (she's put in her place) */
  walkMax: 30,
  /** then the cooldown (s) */
  cool: 40,
};

// ------------------------------------------------------------------------------------------------ the lines (PG)
export const ARRIVE = [
  'OMGGGG can I get a picture?!', 'Wait. Is that CHAD?', 'One selfie, pleeease!', 'I told you it was him!',
  'Hold on, my hair. Okay, go!', 'You\'re even taller in person!', 'Can you do the sunglasses thing?',
  'My group chat is going to lose it.', 'Just one! Okay, two.', 'Smile! Or don\'t, that works too.',
  'Say \'Diamond Boulevard\'!', 'Is this real life right now?', 'Okay I\'m shaking, you take it.', 'Best. Night. Ever.',
];
/** line 11 at Vega & Vinnie's */
export const ARRIVE_BAR_11 = 'Say \'Vinnie\'s\'!';
export const BYES = ['Byeee, Chad!', 'Thank youuu!', 'Posting this immediately.', 'He waved at me. He WAVED.', 'Okay, I can go home now.'];
/** the talk openers and walk-by hellos of women who meet him */
export const GREETS = ['Oh my gosh, hi. You\'re Chad, right?', 'Sorry. I\'m being normal. I\'m normal.', 'Hi! Wow. Hi.', 'I love the suit. Sorry. Hi.', 'You\'re him. You\'re actually him.', 'Do you come here a lot? Please say yes.'];
export const CHAD_BYE = 'Alright, gotta run.';
export const CHAD_SOLO = '…Tough crowd.';
export const arriveLines = (venue: 'lot' | 'bar') => ARRIVE.map((l, i) => (i === 10 && venue === 'bar' ? ARRIVE_BAR_11 : l));

// ------------------------------------------------------------------------------------------------ who can be a fan
/** what a venue knows about one of its people */
export interface FanInfo {
  /** a woman (the cast's presentation) */
  woman: boolean;
  /** her age (the cast entry's: every character is an adult, 24 to 38) */
  age: number;
  /** on staff (a bartender, a server, the greeter, security, a cook, the busser) */
  staff: boolean;
  /** in a talk with you now */
  withYou: boolean;
  /** in the group you've joined */
  yourGroup: boolean;
  /** free to move: standing, walking, or seated and able to stand (not arriving, leaving, in a game, dancing, out of
   *  sight in the back, on a visit to you, or someone else's emote) */
  free: boolean;
}
/** who can be a fan: a woman among the guests, an adult, free to move; never staff, never someone talking with you,
 *  never one of the group you've joined */
export const eligible = (f: FanInfo) => f.woman && f.age >= 21 && !f.staff && !f.withYou && !f.yourGroup && f.free;

/** the nearest eligible people: within 18 m; fewer than four there, within 35 m; still fewer, who there is. `want` is
 *  how many to take (four to seven, drawn by the caller); the list comes nearest first */
export function pickFans<N extends FanBody>(people: readonly { n: N; info: FanInfo }[], at: Pt, want: number): { fans: N[]; radius: number } {
  const ok: { n: N; d: number }[] = [];
  for (const p of people) if (eligible(p.info)) { const d = dist(p.n, at); if (d <= FAN.wide) ok.push({ n: p.n, d }); }
  ok.sort((a, b) => a.d - b.d || a.n.id - b.n.id);
  let near = 0; for (const o of ok) if (o.d <= FAN.near) near++;
  const radius = near >= FAN.min ? FAN.near : FAN.wide;
  const pool = ok.filter((o) => o.d <= radius);
  const k = Math.max(0, Math.min(pool.length, Math.max(FAN.min, Math.min(FAN.max, want))));
  return { fans: pool.slice(0, k).map((o) => o.n), radius };
}

// ------------------------------------------------------------------------------------------------ the places on the arc
/**
 * Places for `k` fans on an arc in front of him: 1.4 to 2.1 m away, at least 0.7 m apart, inside 78 degrees either side
 * of where he faces (the back half stays open), in two rows when there are six or seven (the front row nearer, the back
 * row in its gaps). Each place must be walkable and clear of the venue's bodies (`clear`). Every place faces him.
 * Fewer than k when the floor has no room; the caller sends home whoever has none.
 */
export function arcPlaces(at: Pt, facing: number, k: number, clear: (x: number, z: number) => boolean): (Pt & { heading: number })[] {
  const out: (Pt & { heading: number })[] = [];
  if (k <= 0) return out;
  const rows: { r: number; n: number }[] = k >= 6 ? [{ r: 1.5, n: Math.ceil(k / 2) + (k === 7 ? 0 : 0) }, { r: 2.05, n: Math.floor(k / 2) }] : [{ r: 1.55, n: k }];
  if (k === 7) { rows[0].n = 4; rows[1].n = 3; }
  // the wanted angles: each row spread evenly across the middle of the arc, the back row in the front row's gaps
  const wanted: { r: number; a: number }[] = [];
  for (let ri = 0; ri < rows.length; ri++) {
    const { r, n } = rows[ri];
    // (the angle between neighbours is their spacing on the arc: never under 0.7 m apart along the row, a little more)
    const step = Math.max(2 * Math.asin(Math.min(1, (FAN.apart + 0.12) / (2 * r))), (ri ? 30 : 26) * DEG);
    for (let i = 0; i < n; i++) wanted.push({ r, a: (i - (n - 1) / 2) * step });
  }
  // each wanted place, or the nearest that works: a little round the arc, a little in or out, never past the spread
  const tries: { dr: number; da: number }[] = [];
  for (const da of [0, 8, -8, 16, -16, 24, -24, 34, -34, 46, -46]) for (const dr of [0, 0.2, -0.1, 0.4]) tries.push({ dr, da: da * DEG });
  for (const w of wanted) {
    let got: (Pt & { heading: number }) | null = null;
    for (const t of tries) {
      const r = Math.min(FAN.arc1, Math.max(FAN.arc0, w.r + t.dr)), a = w.a + t.da;
      if (Math.abs(a) > FAN.spread) continue;
      const x = at.x + Math.sin(facing + a) * r, z = at.z + Math.cos(facing + a) * r;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < FAN.apart)) continue;
      if (!clear(x, z)) continue;
      got = { x, z, heading: Math.atan2(at.x - x, at.z - z) };
      break;
    }
    if (got) out.push(got);
  }
  return out;
}
/** who goes to which place: nearest first, each to the free place nearest her (so the paths don't cross much) */
export function assign<N extends Pt>(fans: readonly N[], places: readonly Pt[]): (number)[] {
  const out = fans.map(() => -1), used = new Set<number>();
  const order = fans.map((_, i) => i);
  for (const i of order) {
    let best = -1, bd = Infinity;
    for (let j = 0; j < places.length; j++) { if (used.has(j)) continue; const d = dist(fans[i], places[j]); if (d < bd) { bd = d; best = j; } }
    if (best >= 0) { used.add(best); out[i] = best; }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the room
/** what the emote needs from a venue */
export interface FanRoom<N extends FanBody> {
  venue: 'lot' | 'bar';
  /** where Chad stands (a live reference: read every tick) */
  player: Pt;
  /** where he faces (atan2(dx, dz)) */
  facing(): number;
  /** may it run now (the player is Chad, the gate is open, he's on his feet and not in a talk, a menu or a game) */
  allowed(): boolean;
  /** everyone at the venue who might be picked, with what the venue knows about them */
  people(): readonly { n: N; info: FanInfo }[];
  /** a spot a fan may stand on: walkable and clear of the venue's own bodies (other fans are checked here) */
  clear(x: number, z: number, n: N | null): boolean;
  /** a way on foot from a to b (the walk grid), or null */
  route(ax: number, az: number, bx: number, bz: number): Pt[] | null;
  /** the venue's walking pace (m/s) */
  pace: number;
  /** take her out of what she's doing (her place kept for her; standing up if seated) */
  take(n: N): void;
  /** her body can walk now (not still getting up off a seat) */
  ready(n: N): boolean;
  /** still hers to move: here, not rebuilt, not leaving */
  alive(n: N): boolean;
  /** the body: walking (the walk cycle), or standing (idle, the talk gesture while she speaks) */
  move(n: N, how: 'walk' | 'stand'): void;
  /** where her place is: she walks back there before she's handed back */
  home(n: N): Pt & { heading: number };
  /** hand her back, in her place, doing what she did */
  release(n: N): void;
  hearts(n: N, on: boolean): void;
  look(n: N, at: 'you' | null): void;
  /** a line in a speech bubble over her head (and her mouth moving) */
  say(n: N, text: string, seconds: number): void;
  phone(n: N, up: boolean): void;
  /** her phone's flash (the venue draws it unless reduced motion; the shutter sound either way) */
  flash(n: N): void;
  /** Chad's own move: touch the sunglasses, the lapel, point, or stand easy (null) */
  chad(move: 'glasses' | 'lapel' | 'point' | null): void;
  chadSay(text: string, seconds: number): void;
  /** the lens glint: the sparkle (not under reduced motion) and the chime */
  glint(): void;
  /** this emote's picture count changed */
  photos(n: number): void;
  /** the emote is over: its pictures (the lifetime count is the venue's to keep) */
  done(photos: number): void;
}

type Phase = 'idle' | 'glint' | 'run' | 'wrap' | 'cool';
interface Fan<N> {
  n: N; place: (Pt & { heading: number }) | null;
  stage: 'wait' | 'rise' | 'walk' | 'here' | 'home' | 'gone';
  path: Pt[] | null; pi: number; walkT: number; riseT: number;
  /** when her line, phone and flash are due (emote time), -1 when not yet set */
  lineAt: number; phoneAt: number; flashAt: number; said: string | null; phoneUp: boolean; flashes: number;
  byeAt: number;
}

export class FanClub<N extends FanBody> {
  phase: Phase = 'idle';
  /** the emote's own clock (s since the press) and the cooldown left (s) */
  t = 0; coolLeft = 0;
  fans: Fan<N>[] = [];
  /** pictures in this emote; in all emotes since the page opened */
  photos = 0; photosAll = 0;
  /** the solo ending happened ("…Tough crowd.") */
  solo = false;
  /** how it ended: 'timer', 'walked', 'button', 'blocked' */
  endedBy: string | null = null;
  private start: Pt = { x: 0, z: 0 };
  private lines: string[] = [];
  private lineNext = 0;
  private flashTimes: number[] = [];
  private bubbleUntil: number[] = [];
  private poseK = 0;
  private wrapT = 0;
  private soloAt = -1;
  /** counts for the checks */
  log: { t: number; kind: string; who: string; text: string }[] = [];
  runs = 0;
  constructor(private room: FanRoom<N>, private random: Rnd = mulberry(hash32('fans', 1))) {}

  get running() { return this.phase === 'glint' || this.phase === 'run'; }
  get busy() { return this.phase !== 'idle' && this.phase !== 'cool'; }
  /** the button's ring: draining while it runs (1 to 0 over the timer), refilling in the cooldown (0 to 1) */
  get ring(): { kind: 'idle' | 'run' | 'cool'; k: number } {
    if (this.phase === 'glint' || this.phase === 'run') return { kind: 'run', k: Math.max(0, 1 - this.t / FAN.timer) };
    if (this.phase === 'wrap' || this.phase === 'cool') return { kind: 'cool', k: Math.min(1, 1 - this.coolLeft / FAN.cool) };
    return { kind: 'idle', k: 1 };
  }
  private note(kind: string, who: string, text: string) { this.log.push({ t: +this.t.toFixed(2), kind, who, text }); if (this.log.length > 120) this.log.shift(); }

  /** the button (or F): start it, or wrap it up while it runs; false when it can't start (cooling, not allowed) */
  press(): 'start' | 'wrap' | 'cooling' | 'off' {
    if (this.running) { this.wrap('button'); return 'wrap'; }
    if (this.phase === 'wrap' || this.phase === 'cool') return 'cooling';
    if (!fanClubGate.enabled || !this.room.allowed()) return 'off';
    const R = this.room;
    this.phase = 'glint'; this.t = 0; this.fans = []; this.photos = 0; this.solo = false; this.endedBy = null; this.soloAt = -1;
    this.start = { x: R.player.x, z: R.player.z };
    this.flashTimes.length = 0; this.bubbleUntil.length = 0; this.poseK = 0; this.lineNext = 0;
    // the arriving lines, shuffled for this emote: none twice
    const l = arriveLines(R.venue);
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    this.lines = l;
    this.runs++;
    R.chad('glasses'); R.glint(); R.photos(0);
    this.note('press', 'Chad', '');
    return 'start';
  }
  /** the wrap-up: he says his line, they say goodbye and walk back (hearts on a while longer) */
  wrap(why: 'timer' | 'walked' | 'button' | 'blocked') {
    if (!this.running) return;
    const R = this.room;
    this.endedBy = why; this.phase = 'wrap'; this.wrapT = this.t; this.coolLeft = FAN.cool;
    R.chad(null);
    if (!this.solo) R.chadSay(CHAD_BYE, 2.2);
    this.note('wrap', 'Chad', why);
    let k = 0;
    for (const f of this.fans) {
      if (f.stage === 'gone') continue;
      if (f.phoneUp) { f.phoneUp = false; R.phone(f.n, false); }
      // (those who got here say goodbye; one still on her way turns round)
      f.byeAt = f.stage === 'here' ? this.t + 0.5 + FAN.byeGap * k++ : -1;
      this.goHome(f, f.stage === 'here' ? 1.2 + 0.2 * k : 0);
    }
    R.done(this.photos);
  }
  /** let everyone go at once (the crowd rebuilt, closing time, the page left): each put back in her place */
  cancel() {
    for (const f of this.fans) if (f.stage !== 'gone') this.finish(f, true);
    this.fans = [];
    if (this.running) this.room.done(this.photos);
    if (this.phase !== 'idle') { this.phase = 'cool'; if (!this.coolLeft) this.coolLeft = FAN.cool; }
    this.room.chad(null);
  }

  private pick() {
    const R = this.room;
    const want = FAN.min + Math.floor(this.random() * (FAN.max - FAN.min + 1));
    const { fans, radius } = pickFans(R.people(), R.player, want);
    this.note('pick', '', `${fans.length} within ${radius} m`);
    if (!fans.length) { this.solo = true; this.soloAt = this.t + 0.6; return; }
    const places = arcPlaces(R.player, R.facing(), fans.length, (x, z) => R.clear(x, z, null) && Math.hypot(x - R.player.x, z - R.player.z) >= FAN.closest);
    const who = assign(fans, places);
    for (let i = 0; i < fans.length; i++) {
      const n = fans[i], place = who[i] >= 0 ? places[who[i]] : null;
      if (!place) continue;   // (no room on the floor for her: she stays where she is)
      const f: Fan<N> = { n, place, stage: 'wait', path: null, pi: 0, walkT: 0, riseT: 0, lineAt: -1, phoneAt: -1, flashAt: -1, said: null, phoneUp: false, flashes: 0, byeAt: -1 };
      this.fans.push(f);
      R.take(n); R.hearts(n, true); R.look(n, 'you');
      this.note('fan', n.name, `${dist(n, R.player).toFixed(1)} m`);
    }
    if (!this.fans.length) { this.solo = true; this.soloAt = this.t + 0.6; }
  }
  private walkTo(f: Fan<N>, to: Pt) {
    const n = f.n;
    if (dist(n, to) < 0.25) { f.path = [{ x: to.x, z: to.z }]; f.pi = 0; return true; }
    const p = this.room.route(n.x, n.z, to.x, to.z);
    if (!p || !p.length) return false;
    f.path = p.map((q) => ({ x: q.x, z: q.z })); f.pi = 0;
    const last = f.path[f.path.length - 1]; if (dist(last, to) > 0.05) f.path.push({ x: to.x, z: to.z });
    return true;
  }
  private goHome(f: Fan<N>, delay: number) {
    f.stage = 'home'; f.walkT = -delay; f.path = null;
    const h = this.room.home(f.n);
    if (!this.walkTo(f, h)) { this.finish(f, true); return; }
  }
  /** she's back in her place (or put there): hearts off once the six seconds are up, handed back to the venue */
  private finish(f: Fan<N>, snap: boolean) {
    const R = this.room, n = f.n;
    if (f.phoneUp) { f.phoneUp = false; R.phone(n, false); }
    if (snap && R.alive(n)) { const h = R.home(n); n.x = h.x; n.z = h.z; n.heading = h.heading; }
    R.hearts(n, false); R.look(n, null);
    if (R.alive(n)) R.release(n);
    f.stage = 'gone';
  }
  /** along the path at `speed`; true on arrival. Never through him: within 0.8 m of him she steps round (sideways) */
  private stepPath(f: Fan<N>, dt: number, speed: number) {
    const n = f.n, P = this.room.player;
    let left = speed * dt;
    while (left > 0 && f.path) {
      const w = f.path[f.pi], dx = w.x - n.x, dz = w.z - n.z, d = Math.hypot(dx, dz);
      if (d > 0.02) n.heading += wrap(Math.atan2(dx, dz) - n.heading) * Math.min(1, dt * 9);
      if (d <= left) { n.x = w.x; n.z = w.z; left -= d; f.pi++; if (f.pi >= f.path.length) { f.path = null; return true; } }
      else { n.x += (dx / d) * left; n.z += (dz / d) * left; left = 0; }
    }
    const px = n.x - P.x, pz = n.z - P.z, pd = Math.hypot(px, pz);
    if (pd < 0.8 && pd > 1e-3) { const x = P.x + (px / pd) * 0.8, z = P.z + (pz / pd) * 0.8; if (this.room.clear(x, z, n)) { n.x = x; n.z = z; } }
    return !f.path;
  }
  private bubblesUp() { let k = 0; for (let i = 0; i < this.bubbleUntil.length; i++) if (this.bubbleUntil[i] > this.t) k++; return k; }
  private sayLine(n: N, text: string, seconds: number) {
    // (old bubbles off the list, so it stays short)
    let w = 0; for (let i = 0; i < this.bubbleUntil.length; i++) if (this.bubbleUntil[i] > this.t) this.bubbleUntil[w++] = this.bubbleUntil[i];
    this.bubbleUntil.length = w; this.bubbleUntil.push(this.t + seconds);
    this.room.say(n, text, seconds);
  }
  private flashOk() {
    let w = 0; for (let i = 0; i < this.flashTimes.length; i++) if (this.flashTimes[i] > this.t - 1) this.flashTimes[w++] = this.flashTimes[i];
    this.flashTimes.length = w;
    return w < FAN.flashes;
  }

  tick(dt: number) {
    if (!(dt > 0)) return;
    const R = this.room;
    if (this.phase === 'idle') return;
    if (this.phase === 'cool') { this.coolLeft -= dt; if (this.coolLeft <= 0) { this.coolLeft = 0; this.phase = 'idle'; } return; }
    this.t += dt;
    // the fans the venue lost (a rebuilt crowd, someone leaving): forgotten, not moved
    for (const f of this.fans) if (f.stage !== 'gone' && !R.alive(f.n)) { f.stage = 'gone'; }
    if (this.running) {
      if (!fanClubGate.enabled || !R.allowed()) this.wrap('blocked');
      else if (Math.hypot(R.player.x - this.start.x, R.player.z - this.start.z) > FAN.walkAway) this.wrap('walked');
      else if (this.t >= FAN.timer) this.wrap('timer');
    }
    if (this.phase === 'glint') {
      if (this.t >= FAN.pick && !this.fans.length && !this.solo) this.pick();
      if (this.t >= FAN.glint) { this.phase = 'run'; if (!this.solo) R.chad(null); }
    }
    if (this.solo && this.soloAt >= 0 && this.t >= this.soloAt) {
      this.soloAt = -1; R.chadSay(CHAD_SOLO, 2.2); this.note('solo', 'Chad', CHAD_SOLO);
    }
    if (this.solo && this.running && this.t >= 3.2) { this.wrap('timer'); }
    const P = R.player;
    let stillOut = 0;
    for (const f of this.fans) {
      const n = f.n;
      if (f.stage === 'gone') continue;
      stillOut++;
      if (f.stage === 'wait') {
        if (this.t >= FAN.go + 0.1 * this.fans.indexOf(f)) f.stage = 'rise';
        else { n.heading += wrap(Math.atan2(P.x - n.x, P.z - n.z) - n.heading) * Math.min(1, dt * 2); }
      }
      if (f.stage === 'rise') {
        f.riseT += dt;
        if (R.ready(n) || f.riseT > FAN.rise) {
          if (f.place && this.walkTo(f, f.place)) { f.stage = 'walk'; f.walkT = 0; R.move(n, 'walk'); }
          else { this.note('no-way', n.name, ''); this.goHome(f, 0); }
        }
      } else if (f.stage === 'walk') {
        f.walkT += dt;
        // (he's moved since the places were made: her place goes with him, kept in front of him)
        if (f.walkT > FAN.walkMax) { this.goHome(f, 0); continue; }
        if (this.stepPath(f, dt, R.pace * FAN.hurry)) {
          f.stage = 'here'; R.move(n, 'stand');
          // her line 0.7 to 1.2 s after the last one said (and while three bubbles are up, a little later)
          const gap = FAN.gap[0] + (FAN.gap[1] - FAN.gap[0]) * this.random();
          f.lineAt = Math.max(this.t + 0.15, this.lineNext);
          this.lineNext = f.lineAt + gap;
          this.note('here', n.name, `${dist(n, P).toFixed(2)} m`);
        }
      } else if (f.stage === 'here') {
        // she faces him (he may turn a little or step about while they're there)
        n.heading += wrap(Math.atan2(P.x - n.x, P.z - n.z) - n.heading) * Math.min(1, dt * 6);
        if (this.running) {
          if (f.lineAt >= 0 && this.t >= f.lineAt && !f.said) {
            if (this.bubblesUp() >= FAN.bubbles) { f.lineAt = this.t + 0.2; this.lineNext = Math.max(this.lineNext, f.lineAt + FAN.gap[0]); }
            else {
              const text = this.lines.shift() ?? 'Hi!';
              f.said = text; this.sayLine(n, text, FAN.bubble); this.note('line', n.name, text);
              f.phoneAt = this.t + FAN.phoneAfter; f.flashAt = this.t + FAN.phoneAfter + FAN.flashAfter;
            }
          }
          if (f.phoneAt >= 0 && this.t >= f.phoneAt && !f.phoneUp) { f.phoneUp = true; R.phone(n, true); }
          if (f.flashAt >= 0 && this.t >= f.flashAt) {
            if (this.flashOk()) {
              this.flashTimes.push(this.t); f.flashes++; this.photos++; this.photosAll++;
              R.flash(n); R.photos(this.photos); this.note('flash', n.name, String(this.photos));
              // his pose on each of the first three, then easy
              this.poseK++;
              R.chad(this.poseK === 1 ? 'glasses' : this.poseK === 2 ? 'lapel' : this.poseK === 3 ? 'point' : null);
              if (this.poseK === 3) this.poseEasyAt = this.t + 1.2;
              f.flashAt = this.t + FAN.again[0] + (FAN.again[1] - FAN.again[0]) * this.random();
            } else f.flashAt = this.t + 0.12;
          }
        } else if (f.byeAt >= 0 && this.t >= f.byeAt) {
          if (this.bubblesUp() >= FAN.bubbles) f.byeAt = this.t + 0.2;
          else { const b = BYES[Math.floor(this.random() * BYES.length) % BYES.length]; f.byeAt = -1; this.sayLine(n, b, 1.6); this.note('bye', n.name, b); }
        }
      } else if (f.stage === 'home') {
        if (f.byeAt >= 0 && this.t >= f.byeAt) {
          if (this.bubblesUp() >= FAN.bubbles) f.byeAt = this.t + 0.2;
          else { const b = BYES[Math.floor(this.random() * BYES.length) % BYES.length]; f.byeAt = -1; this.sayLine(n, b, 1.6); this.note('bye', n.name, b); }
        }
        if (f.walkT < 0) { f.walkT += dt; n.heading += wrap(Math.atan2(P.x - n.x, P.z - n.z) - n.heading) * Math.min(1, dt * 6); if (f.walkT >= 0) R.move(n, 'walk'); continue; }
        f.walkT += dt;
        if (this.stepPath(f, dt, R.pace) || f.walkT > FAN.walkMax) this.finish(f, f.walkT > FAN.walkMax);
      }
      // hearts off six seconds into the wrap-up, wherever she is by then
      if (this.phase === 'wrap' && this.t >= this.wrapT + FAN.heartsAfter && (f.stage as string) !== 'gone') R.hearts(n, false);
    }
    if (this.poseEasyAt >= 0 && this.t >= this.poseEasyAt) { this.poseEasyAt = -1; if (this.running) R.chad(null); }
    if (this.phase === 'wrap' && stillOut === 0) { this.phase = 'cool'; this.fans = []; }
    if (this.phase === 'wrap') this.coolLeft = Math.max(0, this.coolLeft - dt);
  }
  private poseEasyAt = -1;
  /** her hearts should be on now (a venue that rebuilds a body puts them back on) */
  heartsOn(f: { stage: string }) { return f.stage !== 'gone' && !(this.phase === 'wrap' && this.t >= this.wrapT + FAN.heartsAfter); }

  report() {
    const P = this.room.player;
    return {
      phase: this.phase, t: +this.t.toFixed(2), cool: +this.coolLeft.toFixed(1), photos: this.photos, photosAll: this.photosAll, solo: this.solo, endedBy: this.endedBy, runs: this.runs,
      ring: this.ring,
      fans: this.fans.map((f) => ({ id: f.n.id, name: f.n.name, stage: f.stage, x: +f.n.x.toFixed(2), z: +f.n.z.toFixed(2), d: +dist(f.n, P).toFixed(2),
        facing: +Math.abs(wrap(Math.atan2(P.x - f.n.x, P.z - f.n.z) - f.n.heading) / DEG).toFixed(1), said: f.said, phone: f.phoneUp, flashes: f.flashes,
        place: f.place ? { x: +f.place.x.toFixed(2), z: +f.place.z.toFixed(2) } : null })),
      log: this.log.slice(-60),
    };
  }
}

// ------------------------------------------------------------------------------------------------ hearts when they meet him
/**
 * "Heart eyes when they talk to him": a woman who opens a talk with Chad, or says hello as he walks by, says one of the
 * fan greetings with heart eyes. The walk-by hello is rate limited: at most once a guest a visit, at most one every
 * 20 s in all. (The talk opener has no limit: you opened it.)
 */
export class FanHello {
  private t = 0; private last = -1e9;
  private met = new Set<number>();
  private recent: string[] = [];
  count = 0;
  constructor(private random: Rnd = mulberry(hash32('fan-hello', 1))) {}
  tick(dt: number) { if (dt > 0) this.t += dt; }
  /** a greeting line, not one of the last three */
  line() {
    const fresh = GREETS.filter((l) => !this.recent.includes(l)), pool = fresh.length ? fresh : GREETS;
    const l = pool[Math.floor(this.random() * pool.length) % pool.length];
    this.recent.push(l); if (this.recent.length > 3) this.recent.shift();
    return l;
  }
  /** may this guest give the walk-by hello now (and if so it's counted) */
  walkBy(id: number) {
    if (this.met.has(id) || this.t - this.last < 20) return false;
    this.met.add(id); this.last = this.t; this.count++;
    return true;
  }
  report() { return { count: this.count, met: this.met.size, since: +(this.t - this.last).toFixed(1) }; }
}
/** the hearts on a fan greeting last this long (s) */
export const HELLO_HEARTS = 2.5;
