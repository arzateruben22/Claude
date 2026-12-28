// One scheduler per visit. No save keys, timers or additional actors. The only movement we
// control is a standing guest's short excursion from a reserved spot, never the player's.
import type { ColliderSet } from '../lot57/collide';
import type { Bucket, Replies } from '../venues/sportsbar/chat';
import { strideStep, type Walker } from './stride';

type Point = { x: number; z: number };
type Guest = Point & { id: number; name: string; heading: number };
type Chips = [string, string];
type Topic = 'car' | 'outfit' | 'game' | 'drink' | 'tv' | 'banter' | 'call' | 'recall';
interface Line { topic: Topic; line: string; choices?: Chips; answers?: Chips }
interface Memory { typed?: string; bucket?: Bucket; choice?: string; declined?: boolean }
const followups: Partial<Record<Topic, Pick<Line, 'choices' | 'answers'>>> = {
  outfit: { choices: ['Try a jacket.', 'Keep that look.'], answers: ['You’re onto something.', 'That’s a relief. I love this one.'] },
  // (owner, 2026-12-21: one default answer, the accepting one first; the other is still reachable by typing it)
  game: { choices: ['I’m ready.', 'No warm-up?'], answers: ['That’s the spirit!', 'One practice round, then we count.'] },
  car: { choices: ['Freeway next.', 'City cruise.'], answers: ['Enjoy the open road.', 'Best way to see the lights.'] },
  drink: { choices: ['Extra lime!', 'Just soda.'], answers: ['Now we’re talking.', 'Got it, keeping it simple.'] },
  call: { choices: ['Show me around.', 'See you inside.'], answers: ['Try the patio. Best seats in the place.', 'I’ll be around.'] },
};
interface Room<N extends Guest> {
  player: Point;
  guests(): N[];
  set: ColliderSet;
  audible(n: N): boolean;
  standing(n: N): boolean;
  // A real activity and the programme actually on the screen in this room, when relevant.
  nearby(n: N): { game?: string; playing?: string; tv?: string };
  outfit: string;
  car: string;
  say(n: N, text: string, seconds: number): void;
  /** the guest has gone: this line of theirs goes with them (only while it is still the one shown) */
  hush?(n: N, text: string): void;
  you(text: string): void;
  chips(pair: Chips | null): void;
  busy(): boolean;
  voiceGain(): number;
}
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const replies: Partial<Record<Bucket, string>> = {
  game: 'You called it on the game. Still feeling confident?',
  car: 'Still thinking about what you said about your ride.',
  drinks: 'Back for that drink we talked about?',
  insult: 'Back for another roast? Let me warm up.',
  rude: 'Round two? Keep it clean this time.',
  joke: 'Still laughing at that one. Got another?',
  compliment: 'Hey, thanks for the kind words earlier.',
};
export class GuestVisits<N extends Guest> {
  private memory = new WeakMap<N, Memory>();
  private wait = 4;
  private quiet = 0;
  private still = 0;
  private px = NaN;
  private pz = NaN;
  private last?: Topic;
  private arrived = false;
  private chat: { n: N; text: Line; other?: N; time: number; answer?: string; turn: number; said?: string } | null = null;
  /** (2026-12-21) `way`: the walk's pace and the one point it heads for (engine/stride.ts): they turn to you, then come */
  private trip: { n: N; home: Guest; goal: Point; returning: boolean; way: Walker; to: [number, number][] } | null = null;
  private count = 0;
  private approaches = 0;
  constructor(private room: Room<N>, private random = Math.random) {}

  // The parked car and the passers-by come from the same lot as the driving view.
  parked(say: (s: string) => void) {
    if (this.arrived || this.chat || this.room.busy()) return;
    this.arrived = true;
    say(`Nice ${this.room.car}! Save me a ride sometime.`);
    this.wait = 24; this.quiet = 0;
  }
  choice(n: N, choice: string) {
    this.memory.set(n, { ...this.memory.get(n), choice });
    this.wait = Math.max(12, this.wait); this.quiet = 0;
  }
  // Only masked chat reaches this function. Store the last line per guest so a repeat or
  // "remember?" gets a personal answer. Never interpolate free text back into NPC dialogue.
  typed(n: N, masked: string, lines: Replies) {
    const m = this.memory.get(n), r = lines.pick(masked);
    const key = masked.toLowerCase().trim();
    this.wait = Math.max(12, this.wait); this.quiet = 0;
    const decline = /^(no|nope|nah|later)\b/.test(key);
    if (r.bucket !== 'insult' && r.bucket !== 'rude') {
      if (/\b(remember|what did i say)\b/.test(key)) {
        if (m?.choice) r.line = `Of course. You said “${m.choice}”`;
        else if (m?.bucket) r.line = replies[m.bucket] ?? 'Yeah, I remember you. Glad you came back.';
        return r;
      }
      if (m?.typed === key) { r.line = 'Twice now! You really mean it, huh?'; return r; }
      if (this.chat?.n === n && this.chat.text.answers) {
        if (/^(yes|yeah|sure|ok|okay|i'm in)\b/.test(key)) r.line = this.chat.text.answers[0];
        if (decline) r.line = this.chat.text.answers[1];
      } else if (m?.bucket && /^(yeah|yes|why|really|what else|tell me more)\b/.test(key)) {
        r.line = replies[m.bucket] ?? 'For real. Ask anyone in here.';
      }
    }
    this.memory.set(n, { ...m, typed: key, bucket: r.bucket, declined: m?.declined || decline });
    return r;
  }

  get canReact() { return this.quiet >= 24; }
  get speaker() { return this.chat?.n; }
  get offering() { return !!this.chat?.text.choices && !this.chat.answer; }
  get visitor() { return this.trip?.n; }
  walking(n: N) { return this.trip?.n === n && (this.trip.returning || !this.chat); }
  /** Advance the conversation clock only in the paused frame inspector. */
  report(seconds = 0) {
    for (let i = 0; i < Math.round(seconds * 30); i++) this.tick(1 / 30, true);
    const t = this.trip;
    return { count: this.count, approaches: this.approaches, topic: this.chat?.text.topic, choices: this.offering,
      speaker: this.speaker?.name, guest: t?.n.id, x: t?.n.x, z: t?.n.z,
      phase: !t ? this.chat ? 'call' : 'quiet' : t.returning ? 'return' : this.chat ? 'talk' : 'approach' };
  }
  reply(i: 0 | 1) {
    const c = this.chat;
    if (!c?.text.choices || !c.text.answers || !this.offering) return false;
    const choice = c.text.choices[i];
    this.choice(c.n, choice);
    if (i === 1 && c.turn === 0 && (c.text.topic === 'drink' || c.text.topic === 'game')) this.memory.get(c.n)!.declined = true;
    this.respond(choice, c.text.answers[i], i === 0 && c.turn === 0);
    return true;
  }
  respond(text: string, answer: string, follow = true) {
    const c = this.chat; if (!c) return;
    this.room.chips(null);
    this.room.you(text);
    if (/^(no|nope|nah|later)\b/i.test(text)) follow = false;
    c.answer = answer; c.time = 1.25;
    c.turn = follow ? c.turn + 1 : 2;
  }
  /** (owner, 2026-12-21) the panel closed while they wait on you: "not now" (a drink or a game offer remembered as
   *  declined, as the old second chip did), then they head back as when nobody answers */
  dismiss() {
    const c = this.chat; if (!c || !this.offering) return false;
    if (c.turn === 0 && (c.text.topic === 'drink' || c.text.topic === 'game')) this.memory.set(c.n, { ...this.memory.get(c.n), declined: true });
    this.interrupt();
    return true;
  }
  /** they have gone, or you walked off: what they said last leaves the screen with them (a question's line is up for
   *  7 s, and stayed there with nobody beside it) */
  private gone() {
    const c = this.chat;
    this.interrupt();
    if (c?.said) this.room.hush?.(c.n, c.said);
  }
  interrupt() {
    if (this.offering) this.room.chips(null);
    this.chat = null;
    if (this.trip) this.trip.returning = true;
  }

  // Test the whole corridor to the conversation spot, including shoulders and bystanders.
  private destination(n: N, guests: N[]) {
    const p = this.room.player, d = dist(n, p);
    if (d < 2.35 || d > 4.6 || !this.room.standing(n)) return;
    const ux = (p.x - n.x) / d, uz = (p.z - n.z) / d, len = d - 1.65;
    const x = n.x + ux * len, z = n.z + uz * len;
    for (const f of [0, -0.25, 0.25]) {
      if (this.room.set.ray(n.x + uz*f, n.z - ux*f, x + uz*f, z - ux*f) < 1) return;
    }
    for (const m of guests) {
      if (m === n || dist(n, m) > len + 0.55) continue;
      const a = Math.max(0, Math.min(len, (m.x - n.x) * ux + (m.z - n.z) * uz));
      if (Math.hypot(n.x + a*ux - m.x, n.z + a*uz - m.z) < 0.55) return;
    }
    return { x, z };
  }

  private choose(n: N, other?: N): Line {
    const room = this.room, near = room.nearby(n), m = this.memory.get(n);
    const pool: Line[] = [
      { topic: 'outfit', line: `Okay, that ${room.outfit} goes hard. Pick it yourself?`, choices: ['All me.', 'Had help.'], answers: ['Knew it. You got an eye.', 'Put me in touch. I need help too.'] },
      { topic: 'call', line: this.random() < .5 ? 'Hey! You made it. First time here?' : 'Hey, new face! You from around here?', choices: ['Yeah!', 'Nope.'], answers: ['Then I know who’s picking the music next.', 'Well, now you know somebody here.'] },
    ];
    if (!this.arrived && room.car) pool.push({ topic: 'car', line: `That your ${room.car} outside? Clean!`, choices: ['That’s mine.', 'Borrowed it.'], answers: ['Knew it. You parked it like a pro.', 'Somebody really trusts you.'] });
    if (!m?.declined) {
      pool.push({ topic: 'drink', line: 'Heading to the bar. Want a lime soda?', choices: ['I’m in.', 'Not now.'], answers: ['Meet you by the taps. Extra lime?', 'All good. Catch you later.'] });
      if (near.game) pool.push({ topic: 'game', line: `You in for a round of ${near.game}?`, choices: ['Game on.', 'I’ll watch.'], answers: ['Alright, you’re up first!', 'Keep score for me, then.'] });
    }
    if (near.playing) pool.push({ topic: 'game', line: near.playing });
    if (near.tv) pool.push({ topic: 'tv', line: near.tv });
    if (other) pool.push({ topic: 'banter', line: `${other.name}, was that luck or skill?` });
    if (m?.choice || (m?.bucket && replies[m.bucket])) pool.push({ topic: 'recall', line: m.choice ? `“${m.choice}” I’m holding you to that.` : replies[m.bucket!]! });
    // A guest who made a special trip asks a question. A TV reaction can carry from their table.
    const fresh = pool.filter(a => a.topic !== this.last && (!this.trip || !!a.choices));
    return fresh[Math.floor(this.random() * fresh.length)];
  }
  private start(n: N, other?: N) {
    const text = this.choose(n, other);
    if (text.topic === 'car') this.arrived = true;
    this.last = text.topic; this.count++; this.quiet = 0;
    this.chat = { n, text, other: text.topic === 'banter' ? other : undefined, time: text.choices ? 7 : 3.4, turn: 0, said: text.line };
    this.room.say(n, text.line, this.chat.time);
    if (text.topic === 'tv' || (text.topic === 'game' && !text.choices)) localReaction(text.line, this.room.voiceGain());
    if (text.choices) this.room.chips(text.choices);
  }
  private next() {
    const c = this.chat!;
    if (c.answer) {
      const second = c.turn === 1 && followups[c.text.topic];
      this.room.say(c.n, c.answer, second ? 6 : 3.7);
      c.said = c.answer; c.time = second ? 6 : 3.7; c.answer = undefined;
      c.text = { topic: c.text.topic, line: '', ...second || {} };
      if (c.text.choices) this.room.chips(c.text.choices);
    } else if (c.other && this.room.audible(c.other)) {
      this.room.say(c.other, 'Skill, obviously. Don’t ask me to do it twice.', 3.5);
      c.other = undefined; c.time = 3.5;
    } else this.interrupt();
  }

  // A result or the screen the player chose to watch can prompt a cheer, never a modal
  // conversation or an approach. These share the same quiet period as chance encounters.
  reaction(line: string, topic: 'tv' | 'game') {
    if (this.quiet < 24 || this.trip || this.chat || this.room.busy()) return false;
    const near = this.room.guests().filter(n => this.room.audible(n));
    if (!near.length) return false;
    this.last = topic; this.quiet = 0; this.count++; this.wait = 24 + this.random() * 20;
    this.room.say(near[Math.floor(this.random() * near.length)], line, 3.5);
    localReaction(line, this.room.voiceGain());
    return true;
  }

  tick(dt: number, available: boolean) {
    const r = this.room, p = r.player;
    if (dt <= 0) return;
    this.quiet += dt;
    this.still = Math.hypot(p.x - this.px, p.z - this.pz) < dt * .15 ? this.still + dt : 0;
    this.px = p.x; this.pz = p.z;
    if (this.chat && (!available || !r.audible(this.chat.n))) this.gone();
    if (this.trip) {
      const t = this.trip, n = t.n;
      // The venue owns departures, reseating and explicit joins. Never compete with those.
      if (!r.standing(n)) { this.gone(); this.trip = null; return; }
      if (!t.returning && (!available || !r.audible(n) || dist(t.goal, p) > 2.35 || dist(t.goal, p) < 1.15)) this.gone();
      const to = t.returning ? t.home : t.goal, w = t.way, e = t.to[0];
      if (e[0] !== to.x || e[1] !== to.z) { e[0] = to.x; e[1] = to.z; w.pi = 0; w.pace = 0; }
      if (dist(n, to) > .001) {
        w.x = n.x; w.z = n.z; w.heading = n.heading;
        const there = strideStep(w, t.to, 1.12, dt);
        n.x = w.x; n.z = w.z; n.heading = w.heading;
        if (!there) return;
      }
      if (t.returning) { n.heading = t.home.heading; this.trip = null; return; }
      n.heading = Math.atan2(p.x - n.x, p.z - n.z);
      if (!this.chat) { if (r.busy()) this.interrupt(); else this.start(n); return; }
    }
    if (this.chat) { this.chat.time -= dt; if (this.chat.time <= 0) this.next(); return; }
    // No scene scans, rays or allocations during the cooldown.
    if (!available || (this.wait -= dt) > 0) return;
    this.wait = 2;
    if (r.busy()) return;
    const guests = r.guests(), near = guests.filter(n => r.audible(n));
    if (!near.length) return;
    const at = Math.floor(this.random() * near.length);
    this.wait = 24 + this.random() * 20;
    if (this.still > 1 && (this.approaches === 0 || this.random() < .55)) {
      for (let i = 0; i < near.length; i++) {
        const n = near[(at + i) % near.length], goal = this.destination(n, guests);
        if (!goal) continue;
        this.trip = { n, goal, home: { id: n.id, name: n.name, x: n.x, z: n.z, heading: n.heading }, returning: false, way: { x: n.x, z: n.z, heading: n.heading, pace: 0, pi: 0 }, to: [[goal.x, goal.z]] };
        this.approaches++; return;
      }
    }
    const n = near[at];
    this.start(n, near.find(m => m !== n && dist(n, m) < 3.5));
  }
}

export function outfitName(items?: readonly {kind: string}[]) {
  for (const {kind} of items ?? []) {
    if (/jacket|leather|bomber/i.test(kind)) return 'jacket';
    if (/^(dress|tee|shirt|polo|blouse|overshirt|cardigan|blazer|henley)$/.test(kind)) return kind;
  }
  return 'outfit';
}

// Never let the browser pick an online/default voice. A device without an installed
// English voice still gets the same timed captions and character performance.
export function localReaction(line: string, gain: number) {
  if (!(gain > 0) || typeof speechSynthesis === 'undefined' || document.hidden) return;
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) return;
    const voice = speechSynthesis.getVoices().find(v => v.localService && /^en[-_]/i.test(v.lang));
    if (!voice) return;
    const u = new SpeechSynthesisUtterance(line);
    u.voice = voice; u.lang = voice.lang; u.rate = 1.05; u.volume = Math.min(.45, gain * .6);
    speechSynthesis.speak(u);
  } catch { /* speech isn't available in every embedded view */ }
}
