// Two bits of social life on foot, for both walkable venues (owner, 2026-12-16; owner-refs/DECISIONS.md, the two
// newest entries; the reference is owner-refs/images/on-foot-2026-12-16/talking-couple-diamond-lot-2026-12-16.png):
//
//   - Greeter: a pair or group talking with each other notices you when you stand within about 4.5 m and look at them
//     (the group's centre within about 20 degrees of where you look) for about 1.2 s. The member facing you most turns
//     their head (and, standing, partly their body) and says one short hello; the partner glances over and sometimes
//     adds "Hey.". Two reply chips (and the chat button) answer it: one friendly follow-up, then they turn back to each
//     other. No reply in about 4 s, or you look or walk away, and they turn back and carry on ("Anyway..."). The same
//     people don't greet you again for 2 to 3 minutes, two greetings are at least 20 s apart, and nobody greets you
//     while another line, an approach or a talk is going on.
//   - PartyGuest: one guest a venue (an existing member of the crowd, never a new actor) dances through the crowd:
//     hops, arm pumps, spins and a little shuffle, from group to group, crashing their conversations with loud,
//     over-friendly lines; the others groan, roll their eyes and shake their heads ("Not again..."), then go back to
//     talking. Now and then (at most about once a minute) he comes over to you, stops short of you and steps round you,
//     and leaves if you ignore him. PG for 13+: loud, goofy and over-friendly; never drunk, rude, insulting or touching
//     anyone: he stops 1.4 m clear of everyone (the venue's own bodies, not only the group he's at), slides round people
//     on the way, and the venue keeps his fist pumps up, not forward, within 1.5 m of anyone. Reduced motion: a smaller
//     dance and no spins.
//
// Pure (no three.js, no DOM, no Math.random): each venue drives it through a small room interface (Lot 57:
// lot57/doings.ts; Vega & Vinnie's: venues/sportsbar/life.ts), and the node test (tests/onfoot-social.mjs) drives it
// with a fake one. Seeded draws, so a seeded test page's own Math.random sequence is never touched. No save keys,
// timers, meshes or extra people.
import { STRIDE } from './stride';
import { mulberry, hash32, type Rnd } from './sim/rng';

type Pt = { x: number; z: number };
/** someone in the room: where they are and which way they face (atan2(dx, dz)) */
export interface Body extends Pt { id: number; name: string; heading: number }
export type Chips = [string, string];
/** a talking group present now: its members here (two or more for the greeter; one, a stranger on their own, is fine
 *  for the party guest) and its centre */
export interface Circle<N> { id: number; members: readonly N[]; cx: number; cz: number }

const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = <T>(r: Rnd, l: readonly T[]) => l[Math.floor(r() * l.length) % l.length];

// ------------------------------------------------------------------------------------------------ the greeting
/** the greeting's numbers (the owner's brief): range, the look cone, the hold, the wait for a reply, the cooldowns */
export const GREET = {
  range: 4.5, cone: 20 * DEG, hold: 1.2, wait: 4.5, again: [120, 180] as const, gap: 20,
  /** they turn back if you walk this far off or look this far away */
  away: 6.5, lookAway: 45 * DEG,
  /** the scan's interval (s): five a second, never a scene scan every frame */
  scan: 0.2,
  /** the partner's "Hey." comes once the hello (2.6 s, its caption 3.0 s) has been read */
  hey: 3.0,
};
export const HELLO = ["Hey, what's up dude!", 'Yo! How’s it going?', 'Oh hey! You good?', "What's up, man!", 'Hey there!', 'Oh, hi! How’s your night going?'];
export const HELLO_LATE = ['Hey! Still going strong, huh?', 'Yo, night owl! What’s good?', 'Oh hey, the late crew!'];
export const HELLO_DAY = ['Hey! Nice day for it, huh?', 'Oh hey! Good afternoon!'];
export const HELLO_EVENING = ['Hey! Good to see you out tonight!', 'Yo! Nice night, right?'];
export const HELLO_BAR = ['Hey! You catching the game?', 'Yo! Pull up, we’re just talking.'];
export const HELLO_LOT = ['Hey! You try the birria yet?', 'Oh hey! Good night for the patio, huh?'];
/** the reply chips and each one's follow-up */
export const GREET_REPLIES: { chips: Chips; answers: Chips }[] = [
  { chips: ['Not much, you?', 'Just looking around'], answers: ['Same, just hanging out. Enjoy your night!', 'Cool, cool. It’s a fun spot. See you around!'] },
  { chips: ['Doing good!', 'Just passing by'], answers: ['Nice! Have a good one.', 'All good! Catch you later.'] },
  { chips: ['Hey! All good.', 'Just checking it out'], answers: ['Right on. Enjoy!', 'Take your time. The patio’s the best part!'] },
];
export const GREET_BACK = ['Anyway...', 'So, anyway...', 'Anyway, like I was saying...'];
/** the lines that suit the hour: "night" only from 5 PM to 6 AM, "afternoon" only from noon to 5 PM */
export function helloFits(lines: readonly string[], h: number) {
  const day = h >= 6 && h < 17;
  return lines.filter((l) => !(day && /night/i.test(l)) && !(/afternoon/i.test(l) && !(h >= 12 && h < 17)));
}

/** what the greeting needs from a venue */
export interface GreetRoom<N extends Body> {
  player: Pt;
  /** where you look: the camera's forward in first person, your character's facing in third (atan2(dx, dz)) */
  facing(): number;
  /** the talking groups present now (you aren't in them; the party guest isn't counted) */
  groups(): readonly Circle<N>[];
  /** you're on foot and not in a talk, a menu, a game, a seat or the chat box */
  free(): boolean;
  /** nothing else is being said to you: no caption, no reply chips, no visit or approach under way */
  quiet(): boolean;
  /** a clear line from you to (x, z) */
  sees(x: number, z: number): boolean;
  venue: 'bar' | 'lot';
  /** the venue's clock hour (0-24) */
  hour(): number;
  /** a line: to you (captioned and read out) or not (a soft one, its bubble only where the venue has bubbles) */
  say(n: N, text: string, seconds: number, toYou: boolean): void;
  you(text: string): void;
  chips(pair: Chips | null): void;
  /** where someone's attention is: on you (head, and body partly round when standing: the venue knows who is
   *  seated), a glance (the head only), or back on their group (null) */
  attend(n: N, to: 'you' | 'glance' | null): void;
  /** the group's own talk pauses (on) or picks up again (off) */
  hush(id: number, on: boolean): void;
  /** Optional body cue after the turn towards you and before the first word. */
  welcome?(by: N, partner: N | null): void;
  /** (Fan Club) who greets and with which line, when a woman greets Chad (heart eyes are the venue's); null or absent:
   *  the usual greeting */
  fan?(members: readonly N[], by: N): { by: N; line: string } | null;
}
interface Greeting<N> {
  id: number; members: N[]; cx: number; cz: number; by: N; partner: N | null;
  phase: 'hello' | 'follow' | 'back'; t: number; replies: { chips: Chips; answers: Chips }; offering: boolean;
  hey: number; answer: string | null; answered: boolean; said: boolean;
}

export class Greeter<N extends Body> {
  private t = 0;
  private scanIn = 0;
  private lastScan = 0;
  private hold = 0; private holdId = -1;
  /** no greeting before this (the gap between any two) */
  private next = 0;
  /** each person's next allowed greeting (the same group isn't greeted again for 2 to 3 minutes) */
  private cool = new Map<number, number>();
  private g: Greeting<N> | null = null;
  private recent: string[] = [];
  /** greetings started, replies, and what happened (the hooks and the test) */
  count = 0; replies = 0; timeouts = 0;
  log: { t: number; kind: string; who: string; text: string }[] = [];
  constructor(private room: GreetRoom<N>, private random: Rnd = mulberry(hash32('greet', 1))) {}

  get active() { return !!this.g; }
  get offering() { return !!this.g?.offering; }
  get speaker() { return this.g?.by ?? null; }
  /** the group being greeted (its id), or -1 */
  get group() { return this.g?.id ?? -1; }
  /** seconds until the next greeting may start (the 20 s gap) */
  get gapLeft() { return Math.max(0, this.next - this.t); }
  cooling(id: number) { return (this.cool.get(id) ?? -1) > this.t; }

  private note(kind: string, who: string, text: string) { this.log.push({ t: +this.t.toFixed(2), kind, who, text }); if (this.log.length > 60) this.log.shift(); }
  private hello() {
    const r = this.random, h = this.room.hour(), all = [...HELLO];
    if (h >= 23 || h < 4) all.push(...HELLO_LATE); else if (h >= 6 && h < 17) all.push(...HELLO_DAY); else all.push(...HELLO_EVENING);
    all.push(...(this.room.venue === 'bar' ? HELLO_BAR : HELLO_LOT));
    // (repair: every line suits the hour: no "night" by day, no "afternoon" in the morning)
    const pool = helloFits(all, h);
    // (varied: not one of the last three said)
    const fresh = pool.filter((l) => !this.recent.includes(l));
    const line = pick(r, fresh.length ? fresh : pool);
    this.recent.push(line); if (this.recent.length > 3) this.recent.shift();
    return line;
  }
  /** the group you're looking at, in range, in sight and not cooling down; the nearest to the middle of your look */
  private candidate(): Circle<N> | null {
    const R = this.room, p = R.player, f = R.facing();
    let best: Circle<N> | null = null, bo = Infinity;
    for (const c of R.groups()) {
      if (c.members.length < 2) continue;
      const d = Math.hypot(c.cx - p.x, c.cz - p.z);
      if (d > GREET.range || d < 0.6) continue;
      const off = Math.abs(wrap(Math.atan2(c.cx - p.x, c.cz - p.z) - f));
      if (off > GREET.cone || off >= bo) continue;
      if (c.members.some((m) => this.cooling(m.id))) continue;
      if (!R.sees(c.cx, c.cz)) continue;
      best = c; bo = off;
    }
    return best;
  }
  /** a reply chip (0 or 1): false when no greeting is waiting for one */
  reply(i: 0 | 1) {
    const g = this.g; if (!g?.offering) return false;
    this.respond(g.replies.chips[i], g.replies.answers[i]);
    return true;
  }
  /** a reply of yours (a chip's, or a typed line's with its answer): one friendly follow-up, then back to their talk */
  respond(text: string, answer: string) {
    const g = this.g; if (!g || g.phase !== 'hello') return false;
    if (g.offering) { g.offering = false; this.room.chips(null); }
    this.room.you(text); this.note('you', 'You', text);
    g.phase = 'follow'; g.t = 0; g.answer = answer; g.answered = true; this.replies++;
    return true;
  }
  /** end the greeting now (the venue opened a talk, a menu, or rebuilt its crowd) */
  cancel() { if (this.g) this.back(false); }
  /** (owner, 2026-12-21: one default answer and "Type your own"; declining is closing the panel or walking off) the
   *  panel closed while they wait on you: the same "not now" as no reply or walking away, they turn back to their talk */
  dismiss() {
    const g = this.g; if (!g?.offering || g.phase !== 'hello') return false;
    this.note('nothing', '', 'closed'); this.back(true);
    return true;
  }

  private start(c: Circle<N>) {
    const R = this.room, p = R.player, r = this.random;
    // who greets: the member facing you most (the nearest of those about level)
    let by = c.members[0], bs = -Infinity;
    for (const m of c.members) {
      const s = Math.cos(wrap(Math.atan2(p.x - m.x, p.z - m.z) - m.heading)) - 0.15 * dist(m, p);
      if (s > bs) { bs = s; by = m; }
    }
    // (2026-12-21, Chad's "Fan Club": a woman in the group greets him with a fan line and heart eyes, when the venue says
    // so: engine/fan-club.ts FanHello keeps it to once a guest a visit, one every 20 s)
    const fan = R.fan?.(c.members, by) ?? null;
    if (fan) by = fan.by;
    let partner: N | null = null, pd = Infinity;
    for (const m of c.members) if (m !== by && dist(m, by) < pd) { pd = dist(m, by); partner = m; }
    const replies = pick(r, GREET_REPLIES), line = fan ? fan.line : this.hello();
    this.g = { id: c.id, members: [...c.members], cx: c.cx, cz: c.cz, by, partner, phase: 'hello', t: 0, replies, offering: true, hey: partner && r() < 0.45 ? GREET.hey : -1, answer: null, answered: false, said: false };
    this.count++;
    R.hush(c.id, true);
    R.attend(by, 'you');
    if (partner) R.attend(partner, 'glance');
    R.welcome?.(by,partner);
    R.say(by, line, 2.6, true); this.note('hello', by.name, line);
    R.chips(replies.chips);
    this.hold = 0; this.holdId = -1;
  }
  /** they turn back to each other: heads and bodies, the group's talk picks up (and a soft "Anyway..." now and then) */
  private back(soft: boolean) {
    const g = this.g!, R = this.room;
    if (g.offering) { g.offering = false; R.chips(null); }
    for (const m of g.members) R.attend(m, null);
    R.hush(g.id, false);
    if (soft && this.random() < 0.6) { const by = g.partner ?? g.by, l = pick(this.random, GREET_BACK); R.say(by, l, 1.4, false); this.note('back', by.name, l); }
    const span = GREET.again[1] - GREET.again[0];
    for (const m of g.members) this.cool.set(m.id, this.t + GREET.again[0] + this.random() * span);
    this.next = this.t + GREET.gap;
    this.g = null;
  }
  tick(dt: number) {
    if (!(dt > 0)) return;
    this.t += dt;
    const R = this.room, g = this.g;
    if (g) {
      g.t += dt;
      if (g.phase === 'hello') {
        if (g.hey > 0 && g.t >= g.hey && g.partner) { g.hey = -1; R.say(g.partner, 'Hey.', 1.2, true); this.note('hey', g.partner.name, 'Hey.'); }
        const p = R.player, away = Math.hypot(g.cx - p.x, g.cz - p.z) > GREET.away;
        const off = Math.abs(wrap(Math.atan2(g.cx - p.x, g.cz - p.z) - R.facing())) > GREET.lookAway;
        if (g.t >= GREET.wait || !R.free() || away || off) { if (g.t >= GREET.wait) this.timeouts++; this.note('nothing', '', g.t >= GREET.wait ? 'no reply' : away ? 'walked away' : off ? 'looked away' : 'busy'); this.back(true); }
      } else if (g.phase === 'follow') {
        if (!g.said && g.t >= 0.9) { g.said = true; R.say(g.by, g.answer!, 2.4, true); this.note('follow', g.by.name, g.answer!); }
        if (g.t >= 3.3) this.back(false);
      }
      return;
    }
    if ((this.scanIn -= dt) > 0) return;
    this.scanIn = GREET.scan;
    // (a long night: the cooldowns that have run out are forgotten, so the map stays the size of who's cooling now)
    if (this.cool.size > 48) for (const [id, until] of this.cool) if (until <= this.t) this.cool.delete(id);
    const since = this.t - this.lastScan; this.lastScan = this.t;
    if (this.t < this.next || !R.free() || !R.quiet()) { this.hold = 0; this.holdId = -1; return; }
    const c = this.candidate();
    if (!c) { this.hold = 0; this.holdId = -1; return; }
    if (c.id !== this.holdId) { this.holdId = c.id; this.hold = 0; return; }
    this.hold += since;
    if (this.hold >= GREET.hold - 1e-6) this.start(c);
  }
  report() {
    const g = this.g;
    return { count: this.count, replies: this.replies, timeouts: this.timeouts, active: !!g, phase: g ? g.phase : 'quiet', group: g?.id ?? null,
      by: g?.by.name ?? null, with: g ? g.members.map((m) => m.id) : [], offering: !!g?.offering, hold: +this.hold.toFixed(2), gapLeft: +this.gapLeft.toFixed(1), cooling: this.cool.size, log: this.log.slice(-8) };
  }
}

// ------------------------------------------------------------------------------------------------ the party guest
export const PARTY = {
  /** walking pace (m/s), how near they stop to a group (past its edge) and to you, how near you can come before they
   *  step round you */
  walk: 1.1, groupGap: 1.4, room: 1.4, youStop: 1.6, personal: 0.95,
  /** (repair) how near he passes anyone on the way (m, body centre to body centre): closer, he slides round them */
  pass: 0.6,
  /** walking home: you're on his place this near its middle; he waits for you to step off it from this near (m) */
  onPlace: 0.75, waitNear: 1.8,
  /** you: not in the first 40 s on foot, then at most once a minute (plus a little) */
  youFirst: 40, youEvery: [60, 90] as const, youRange: 14, youGiveUp: 18, youWait: 5,
  /** a group crashed isn't crashed again for this long (s) */
  regroup: 45,
  /** a walk that takes longer than this is given up */
  walkMax: 25,
  /** a crash's beats (s): the line, the others' reaction, the goodbye, gone */
  react: 1.4, bye: 3.4, done: 4.4,
};
export const PARTY_GROUP = ['Ayyy! Who’s ready to party?!', 'My people! Watch this move!', 'You gotta see this!', 'Is this the fun table? It is now!', 'Party’s over here, everybody!', 'Who wants to see my signature spin?!'];
export const PARTY_YOU = ['Ayyy! My guy! Watch this move!', 'Hey hey! You gotta see this!', 'Who’s ready to party?! You are!', 'Look at this footwork! Come on!'];
export const PARTY_CHIPS: Chips = ['Nice moves!', 'Not right now'];
export const PARTY_ANSWERS: Chips = ['You get it! Okay, gotta spread the love!', 'Fair, fair! Catch you on the dance floor!'];
export const PARTY_IGNORED = ['Tough crowd! Okay, I’m out!', 'Alright, alright, I’ll be over there!'];
export const PARTY_BYE = ['Okay, okay! I’ll find my dance floor!', 'Alright, keep it real! Bye!', 'Don’t miss me too much!', 'Party’s moving on! Later!'];
export const PARTY_GROANS = ['Not again...', 'Okay, bye.', 'Oh no, here we go again.', 'We were kind of in the middle of something.', 'Hi. And bye.'];

/** what the party guest needs from a venue */
export interface PartyRoom<N extends Body> {
  player: Pt;
  venue: 'bar' | 'lot';
  /** open, with crowd enough to dance through (the venue's density settings: a quiet hour has no party guest) */
  lively(): boolean;
  /** take a guest to be the party guest (standing, here, not in a talk with you), or null */
  recruit(): N | null;
  /** still theirs: here, live, not leaving, the crowd not rebuilt */
  alive(n: N): boolean;
  /** where their place is (they walk back there before they're handed back) */
  home(n: N): Pt & { heading: number };
  /** hand them back, in their place again */
  release(n: N): void;
  /** the groups (and strangers on their own) to dance up to: not yours, not one being greeted */
  groups(): readonly Circle<N>[];
  /** a way on foot from a to b (the walk grid), or null */
  route(ax: number, az: number, bx: number, bz: number): Pt[] | null;
  /** a spot they can stand on (for stepping round you) */
  walkable(x: number, z: number): boolean;
  /** (repair) the nearest other body (anyone on the floor but him and you: guests, standing or seated, and staff)
   *  within r of (x, z), or null: the stand-off and the walk check everyone, not only the group he's at */
  bodyNear(x: number, z: number, r: number, not: N): Pt | null;
  free(): boolean;
  quiet(): boolean;
  /** you're answering him in the chat box (his wait holds): a chat box that's open to him, not any chat box */
  typing(): boolean;
  reduced(): boolean;
  /** the body: walking (with the dance's arms), dancing in place, or walking home (no dance) */
  move(n: N, how: 'walk' | 'dance' | 'home'): void;
  look(n: N, to: 'you' | N | null): void;
  say(n: N, text: string, seconds: number, toYou: boolean): void;
  /** a group member's reaction: a groan (hands to the head), an eye-roll head shake, or watching the party guest
   *  (null: back to their own group) */
  react(m: N, kind: 'groan' | 'shake' | 'watch' | null, guest: N): void;
  you(text: string): void;
  chips(pair: Chips | null): void;
  hush(id: number, on: boolean): void;
}
type PartyPhase = 'off' | 'dance' | 'walk' | 'crash' | 'you' | 'home';
interface Crash<N> { id: number; members: N[]; cx: number; cz: number; groaned: boolean; bye: boolean }

export class PartyGuest<N extends Body> {
  guest: N | null = null;
  phase: PartyPhase = 'off';
  private t = 0;           // its own clock (s)
  private pt = 0;          // time in the phase
  private dur = 0;
  private recruitIn = 3;
  private path: Pt[] | null = null; private pi = 0;
  private goal: { kind: 'group'; c: Circle<N> } | { kind: 'you' } | null = null;
  private crash: Crash<N> | null = null;
  private youNext = PARTY.youFirst;
  private youT: { offering: boolean; answered: boolean; answer: string | null; said: boolean; byeAt: number } | null = null;
  private crashed = new Map<number, number>();
  private spinIn = 4; private spin = -1; private spinFrom = 0;
  private lookTo: 'you' | N | null = null; private lookIn = 0;
  private replanIn = 0;
  /** (repair) walking home, he waits beside his place while you stand on it */
  private homeWait = false;
  /** counts and a log (the hooks and the test) */
  visits = 0; youVisits = 0; reactions = 0; ignored = 0; answered = 0; spins = 0; stepAsides = 0; passes = 0; recalls = 0;
  /** every crash: which group, and the time */
  crashes: { t: number; group: number }[] = [];
  /** every approach to you: the time */
  approaches: number[] = [];
  log: { t: number; kind: string; who: string; text: string }[] = [];
  constructor(private room: PartyRoom<N>, private random: Rnd = mulberry(hash32('party', 1))) {}

  get withYou() { return this.phase === 'you' || (this.phase === 'walk' && this.goal?.kind === 'you'); }
  get offering() { return !!this.youT?.offering; }
  /** the group being crashed (its id), or -1 */
  get crashing() { return this.crash?.id ?? -1; }
  private note(kind: string, who: string, text: string) { this.log.push({ t: +this.t.toFixed(2), kind, who, text }); if (this.log.length > 80) this.log.shift(); }

  /** a reply chip (0 or 1) to his "watch this": false when he isn't waiting on one */
  reply(i: 0 | 1) {
    if (!this.youT?.offering) return false;
    this.respond(PARTY_CHIPS[i], PARTY_ANSWERS[i]);
    return true;
  }
  respond(text: string, answer: string) {
    const y = this.youT; if (!y || y.answered || this.phase !== 'you') return false;
    if (y.offering) { y.offering = false; this.room.chips(null); }
    this.room.you(text); this.note('you', 'You', text);
    y.answered = true; y.answer = answer; this.pt = Math.min(this.pt, PARTY.youWait); this.answered++;
    y.byeAt = this.pt + 0.9;
    return true;
  }
  /** (owner, 2026-12-21) the panel closed while he waits on you: the same as walking off, he dances on */
  dismiss() {
    const y = this.youT, n = this.guest; if (!y?.offering || y.answered || this.phase !== 'you' || !n) return false;
    y.offering = false; this.room.chips(null); this.note('you-left', n.name, 'closed'); this.leaveYou(n);
    return true;
  }
  /** (repair) his friends want him back (you joined his circle): he dances off home now, his place the one the circle
   *  keeps for him, and is handed back there */
  recall() { const n = this.guest; if (!n || this.phase === 'home' || this.phase === 'off') return false; this.note('recall', n.name, ''); this.recalls++; this.goHome(n); return true; }
  /** let them go at once (the venue closed, the crowd was rebuilt): no walk home */
  drop() {
    if (this.crash) this.endCrash();
    if (this.youT?.offering) this.room.chips(null);
    this.youT = null; this.goal = null; this.path = null;
    this.guest = null; this.phase = 'off'; this.recruitIn = 8; this.lookTo = null;
  }

  private setPhase(p: PartyPhase, dur = 0) { this.phase = p; this.pt = 0; this.dur = dur; }
  private dance(n: N, seconds: number) { this.setPhase('dance', seconds); this.room.move(n, 'dance'); this.look(null); }
  private look(to: 'you' | N | null) { this.lookTo = to; this.lookIn = 0; if (this.guest) this.room.look(this.guest, to); }

  /** where to stand by a group: just past its edge, on the side toward the guest (a few tries round it) */
  private spotBy(c: Circle<N>, n: N): Pt | null {
    let r = 0.5; for (const m of c.members) r = Math.max(r, Math.hypot(m.x - c.cx, m.z - c.cz));
    const a0 = Math.atan2(n.x - c.cx, n.z - c.cz), R = r + PARTY.groupGap;
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const x = c.cx + Math.sin(a0 + da) * R, z = c.cz + Math.cos(a0 + da) * R;
      // well clear of every one of them and of everyone else there (a bystander too), so the dance never touches anyone
      if (this.room.walkable(x, z) && c.members.every((m) => Math.hypot(m.x - x, m.z - z) >= PARTY.room) && !this.room.bodyNear(x, z, PARTY.room, n)) return { x, z };
    }
    return null;
  }
  private walkTo(n: N, to: Pt) {
    if (dist(n, to) < 0.3) { this.path = [to]; this.pi = 0; return true; }
    const p = this.room.route(n.x, n.z, to.x, to.z);
    if (!p || !p.length) return false;
    this.path = p; this.pi = 0;
    const last = p[p.length - 1]; if (dist(last, to) > 0.05) this.path.push({ x: to.x, z: to.z });
    return true;
  }
  /** the next thing to do after a dance: you (when it's time), else the nearest group not crashed lately */
  private next(n: N) {
    const R = this.room, p = R.player;
    if (!R.lively()) return this.goHome(n);
    // (a long night: crashes older than the regroup wait are forgotten, so the map stays small)
    if (this.crashed.size > 48) for (const [id, at] of this.crashed) if (at <= this.t - PARTY.regroup) this.crashed.delete(id);
    if (this.t >= this.youNext && R.free() && R.quiet() && dist(n, p) < PARTY.youRange) {
      const to = this.youSpot(n);
      if (to && this.walkTo(n, to)) { this.goal = { kind: 'you' }; this.setPhase('walk'); R.move(n, 'walk'); this.look('you'); this.replanIn = 1; this.note('to-you', n.name, ''); return; }
    }
    let best: Circle<N> | null = null, bd = Infinity;
    for (const c of R.groups()) {
      if (!c.members.length || c.members.includes(n)) continue;
      if (c.members.some((m) => (this.crashed.get(m.id) ?? -1e9) > this.t - PARTY.regroup)) continue;
      // (nearest first, with a little chance in it so he doesn't ping-pong between the same two)
      const d = Math.hypot(c.cx - n.x, c.cz - n.z) * (0.7 + 0.6 * this.random());
      if (d < bd && d < 30) { bd = d; best = c; }
    }
    if (best) {
      const to = this.spotBy(best, n);
      if (to && this.walkTo(n, to)) { this.goal = { kind: 'group', c: best }; this.setPhase('walk'); R.move(n, 'walk'); this.look(null); this.replanIn = 0.5; this.note('to-group', n.name, String(best.id)); return; }
      // (no way there: leave them be for a while)
      for (const m of best.members) this.crashed.set(m.id, this.t);
    }
    this.dance(n, 2 + this.random() * 2);
  }
  /** where to stop for you: short of you, on the line from you to him */
  private youSpot(n: N): Pt | null {
    const p = this.room.player, d = dist(n, p);
    const ux = d > 1e-3 ? (n.x - p.x) / d : 0, uz = d > 1e-3 ? (n.z - p.z) / d : 1;
    for (const da of [0, 0.4, -0.4, 0.8, -0.8]) {
      const c = Math.cos(da), s = Math.sin(da), x = p.x + (ux * c + uz * s) * PARTY.youStop, z = p.z + (uz * c - ux * s) * PARTY.youStop;
      if (this.room.walkable(x, z) && !this.room.bodyNear(x, z, PARTY.room, n)) return { x, z };
    }
    return null;
  }
  private goHome(n: N) {
    if (this.crash) this.endCrash();
    if (this.youT?.offering) this.room.chips(null);
    this.youT = null; this.goal = null;
    const h = this.room.home(n);
    if (!this.walkTo(n, h)) { n.x = h.x; n.z = h.z; this.path = null; }
    this.setPhase('home'); this.room.move(n, 'home'); this.look(null); this.replanIn = 0.5; this.homeWait = false;
  }
  private endCrash() {
    const c = this.crash!, n = this.guest;
    for (const m of c.members) if (n) this.room.react(m, null, n);
    this.room.hush(c.id, false);
    for (const m of c.members) this.crashed.set(m.id, this.t);
    this.crash = null;
  }
  /** along the path; true on arrival. He slows right down when you're just ahead of him (and steps round you) */
  private stepPath(n: N, dt: number) {
    const p = this.room.player, w0 = this.path?.[this.pi];
    let slow = 1;
    if (w0) {
      const px = p.x - n.x, pz = p.z - n.z, pd = Math.hypot(px, pz), wx = w0.x - n.x, wz = w0.z - n.z, wd = Math.hypot(wx, wz);
      if (pd < 1.4 && wd > 1e-3 && (px * wx + pz * wz) / wd > 0.2 * pd && this.goal?.kind !== 'you') slow = 0.35;
      // (he faces the way before he's at his pace, as every other guest does, engine/stride.ts: setting off backwards swept both feet round)
      if (wd > 0.02) {
        const way = Math.atan2(wx, wz); n.heading += wrap(way - n.heading) * Math.min(1, dt * 8);
        const k = Math.max(0, Math.min(1, (Math.abs(wrap(way - n.heading)) - STRIDE.a0) / (STRIDE.a1 - STRIDE.a0))); slow *= 1 - k * k * (3 - 2 * k);
      }
    }
    let left = PARTY.walk * slow * dt;
    while (left > 0 && this.path) {
      const w = this.path[this.pi], dx = w.x - n.x, dz = w.z - n.z, d = Math.hypot(dx, dz);
      if (d <= left) { n.x = w.x; n.z = w.z; left -= d; this.pi++; if (this.pi >= this.path.length) { this.path = null; return true; } }
      else { n.x += (dx / d) * left; n.z += (dz / d) * left; left = 0; }
    }
    this.passBy(n, dt);
    return !this.path;
  }
  /** (repair) never through anyone: a body closer than PARTY.pass on the way and he slides round it, to the side of
   *  where he's going (a straight walk crosses the floor, not the people on it) */
  private passBy(n: N, dt: number) {
    const b = this.room.bodyNear(n.x, n.z, PARTY.pass, n); if (!b) return;
    const d = dist(n, b), ux = d > 1e-3 ? (n.x - b.x) / d : 1, uz = d > 1e-3 ? (n.z - b.z) / d : 0;
    const w = this.path?.[this.pi];
    let sx = uz, sz = -ux;
    if (w && (w.x - n.x) * sx + (w.z - n.z) * sz < 0) { sx = -sx; sz = -sz; }
    const k = Math.min(PARTY.pass - d, Math.max(0.02, dt * 3));
    for (const [ax, az] of [[ux * 0.7 + sx * 0.7, uz * 0.7 + sz * 0.7], [ux, uz], [sx, sz]]) {
      const x = n.x + ax * k, z = n.z + az * k;
      if (this.room.walkable(x, z)) { n.x = x; n.z = z; this.passes++; return; }
    }
  }
  /** never in your way: when you're within arm's length he steps round you (away and to the side, the side he's going) */
  private stepAside(n: N, dt: number) {
    const p = this.room.player, d = dist(n, p);
    if (d >= PARTY.personal) return;
    const ux = d > 1e-3 ? (n.x - p.x) / d : 1, uz = d > 1e-3 ? (n.z - p.z) / d : 0;
    const k = Math.min(1, dt * 6) * (PARTY.personal - d) + 0.2 * dt;
    // (round you, on the side of where he's walking to, else straight away; the other side when that's a wall)
    const w = this.path?.[this.pi];
    let sx = uz, sz = -ux;
    if (w && (w.x - n.x) * sx + (w.z - n.z) * sz < 0) { sx = -sx; sz = -sz; }
    const r = w ? 0.6 : 1, t = w ? 0.8 : 0;
    for (const [ax, az] of [[ux * r + sx * t, uz * r + sz * t], [ux, uz], [uz, -ux], [-uz, ux]]) {
      const x = n.x + ax * k, z = n.z + az * k;
      if (this.room.walkable(x, z)) { n.x = x; n.z = z; this.stepAsides++; return; }
    }
  }
  private faceTo(n: N, x: number, z: number, dt: number) { n.heading += wrap(Math.atan2(x - n.x, z - n.z) - n.heading) * Math.min(1, dt * 6); }

  tick(dt: number) {
    if (!(dt > 0)) return;
    this.t += dt;
    const R = this.room, n = this.guest;
    if (!n) {
      if ((this.recruitIn -= dt) > 0 || !R.lively()) return;
      this.recruitIn = 5;
      const g = R.recruit(); if (!g) return;
      this.guest = g; this.spinIn = 2 + this.random() * 2; this.note('recruit', g.name, '');
      this.dance(g, 2 + this.random() * 2);
      return;
    }
    if (!R.alive(n)) { this.note('gone', n.name, ''); this.drop(); return; }
    this.pt += dt;
    // where he looks: refreshed a few times a second to follow a moving head
    if (this.lookTo && (this.lookIn -= dt) <= 0) { this.lookIn = 0.3; R.look(n, this.lookTo); }
    // (repair: on the way home too; he never walks into you)
    this.stepAside(n, dt);
    switch (this.phase) {
      case 'dance': {
        // a spin every 2.5 to 4 s of dancing (none under reduced motion)
        if (this.spin >= 0) {
          this.spin += dt / 0.8;
          n.heading = this.spinFrom + Math.PI * 2 * Math.min(1, this.spin);
          if (this.spin >= 1) { this.spin = -1; n.heading = wrap(n.heading); }
        } else if ((this.spinIn -= dt) <= 0 && !R.reduced()) { this.spin = 0; this.spinFrom = n.heading; this.spinIn = 2.5 + this.random() * 1.5; this.spins++; }
        if (this.pt >= this.dur && this.spin < 0) this.next(n);
        break;
      }
      case 'walk': {
        const goal = this.goal;
        if (goal?.kind === 'you') {
          const p = R.player;
          if (!R.free() || !R.quiet() || dist(n, p) > PARTY.youGiveUp) { this.goal = null; this.youNext = this.t + 20; this.note('you-off', n.name, ''); this.dance(n, 2); break; }
          // (you moved: a new spot short of you, once a second)
          if ((this.replanIn -= dt) <= 0) { this.replanIn = 1; const to = this.youSpot(n); if (to && this.path) { const last = this.path[this.path.length - 1]; if (dist(last, to) > 0.6) this.walkTo(n, to); } }
          if (dist(n, p) <= PARTY.youStop + 0.15) this.path = null;
        } else if (goal?.kind === 'group' && (this.replanIn -= dt) <= 0) {
          // (the group broke up or moved on: dance instead; checked twice a second)
          this.replanIn = 0.5;
          const c = R.groups().find((k) => k.id === goal.c.id);
          if (!c || !c.members.length) { this.goal = null; this.dance(n, 1.5); break; }
          goal.c = c;
        }
        if (this.pt > PARTY.walkMax) { this.goal = null; this.path = null; this.dance(n, 2); break; }
        if (this.path && !this.stepPath(n, dt)) break;
        this.arrive(n);
        break;
      }
      case 'crash': {
        const c = this.crash!;
        this.faceTo(n, c.cx, c.cz, dt);
        if (!c.groaned && this.pt >= PARTY.react) {
          c.groaned = true;
          const ms = c.members, a = ms[Math.floor(this.random() * ms.length) % ms.length];
          const line = pick(this.random, PARTY_GROANS);
          R.say(a, line, 2, false); R.react(a, 'groan', n); this.reactions++; this.note('groan', a.name, line);
          for (const m of ms) if (m !== a) { R.react(m, 'shake', n); this.reactions++; this.note('shake', m.name, ''); }
        }
        if (!c.bye && this.pt >= PARTY.bye) { c.bye = true; const l = pick(this.random, PARTY_BYE); R.say(n, l, 1.8, false); this.note('bye', n.name, l); }
        if (this.pt >= PARTY.done) { this.endCrash(); this.dance(n, 1.5 + this.random() * 2); }
        break;
      }
      case 'you': {
        const y = this.youT!, p = R.player;
        this.faceTo(n, p.x, p.z, dt);
        // (you're typing him an answer: he waits)
        if (y.offering && R.typing()) { this.pt -= dt; break; }
        if (!y.answered) {
          if (dist(n, p) > 4 || !R.free()) { if (y.offering) { y.offering = false; R.chips(null); } this.note('you-left', n.name, ''); this.leaveYou(n); break; }
          if (this.pt >= PARTY.youWait) {
            if (y.offering) { y.offering = false; R.chips(null); }
            const l = pick(this.random, PARTY_IGNORED); R.say(n, l, 2, true); this.note('ignored', n.name, l); this.ignored++;
            y.answered = true; y.said = true; y.byeAt = this.pt + 1.6;
          }
        } else {
          if (!y.said && y.answer && this.pt >= y.byeAt) { y.said = true; R.say(n, y.answer, 2.2, true); this.note('answer', n.name, y.answer); y.byeAt = this.pt + 2.3; }
          else if (y.said && this.pt >= y.byeAt) this.leaveYou(n);
        }
        break;
      }
      case 'home': {
        const h = R.home(n), p = R.player;
        // (repair) his place moved (the circle re-spaced round you): a new walk there, checked twice a second
        if ((this.replanIn -= dt) <= 0) { this.replanIn = 0.5; const last = this.path?.[this.path.length - 1]; if (last && dist(last, h) > 0.3) this.walkTo(n, h); }
        // (repair) you're standing on his place: he dances beside it till you step off, never onto you. (2026-12-27)
        // only once he's there himself, and only when you really stand on it: in his own circle you're beside it, a
        // metre off, and he used to stop wherever he was, 12 to 47 m away, till you left
        if (dist(p, h) < PARTY.onPlace + (this.homeWait ? 0.1 : 0) && dist(n, h) < PARTY.waitNear + (this.homeWait ? 0.5 : 0)) {
          if (!this.homeWait) { this.homeWait = true; this.path = null; R.move(n, 'dance'); this.note('home-wait', n.name, ''); }
          this.faceTo(n, h.x, h.z, dt);
          break;
        }
        if (this.homeWait) { this.homeWait = false; R.move(n, 'home'); this.walkTo(n, h); }
        if (this.path && !this.stepPath(n, dt)) break;
        // (stepped round you on the way: the last bit again, then into his place)
        if (dist(n, h) > 0.35 && this.pt < PARTY.walkMax * 2) { if (!this.walkTo(n, h)) this.path = null; else break; }
        n.x = h.x; n.z = h.z; n.heading = h.heading;
        R.release(n); this.note('home', n.name, '');
        this.guest = null; this.phase = 'off'; this.recruitIn = 20; this.lookTo = null;
        break;
      }
      case 'off': break;
    }
  }
  private leaveYou(n: N) {
    this.youT = null; this.goal = null;
    this.youNext = this.t + PARTY.youEvery[0] + this.random() * (PARTY.youEvery[1] - PARTY.youEvery[0]);
    this.dance(n, 1 + this.random());
  }
  private arrive(n: N) {
    const R = this.room, goal = this.goal; this.goal = null;
    if (goal?.kind === 'you') {
      if (!R.free() || !R.quiet()) { this.youNext = this.t + 20; this.dance(n, 2); return; }
      this.setPhase('you'); R.move(n, 'dance'); this.look('you');
      const l = pick(this.random, PARTY_YOU);
      R.say(n, l, 2.6, true); R.chips(PARTY_CHIPS); this.note('you', n.name, l);
      this.youT = { offering: true, answered: false, answer: null, said: false, byeAt: 0 };
      this.youVisits++; this.approaches.push(+this.t.toFixed(2));
      return;
    }
    if (goal?.kind === 'group') {
      const c = goal.c;
      this.crash = { id: c.id, members: [...c.members], cx: c.cx, cz: c.cz, groaned: false, bye: false };
      this.setPhase('crash'); R.move(n, 'dance'); this.look(c.members[0] ?? null);
      R.hush(c.id, true);
      for (const m of c.members) R.react(m, 'watch', n);
      const l = pick(this.random, PARTY_GROUP);
      R.say(n, l, 2.4, false); this.note('crash', n.name, l);
      this.visits++; this.crashes.push({ t: +this.t.toFixed(2), group: c.id });
      return;
    }
    this.dance(n, 2);
  }
  report() {
    const n = this.guest;
    return { guest: n ? { id: n.id, name: n.name, x: +n.x.toFixed(2), z: +n.z.toFixed(2) } : null, phase: this.phase,
      visits: this.visits, youVisits: this.youVisits, reactions: this.reactions, ignored: this.ignored, answered: this.answered, spins: this.spins,
      stepAsides: this.stepAsides, passes: this.passes, recalls: this.recalls, crashing: this.crashing, crashWith: this.crash ? this.crash.members.map((m) => m.id) : [], crashedKept: this.crashed.size, offering: this.offering, youNext: +Math.max(0, this.youNext - this.t).toFixed(1),
      approaches: this.approaches.slice(-6), crashes: this.crashes.slice(-8), log: this.log.slice(-10) };
  }
}
