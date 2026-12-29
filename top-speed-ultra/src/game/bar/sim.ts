// Run the bar (owner, 2026-12-29: a business that "gets more progressive"; owner-refs/briefs/run-the-bar-2026-12-29.md): the rules and nothing
// else. No three.js, no DOM: the page draws this state (view.ts), and tests/bar-sim.mjs plays it. Metres; x to the right, z toward you.
//
// The loop: a maker fills its rack, you walk past and the glasses stack up on your tray, you drop them on that item's counter, the line pays,
// the cash piles up on its mat, you walk over it, and standing on a pad pours cash into the next thing.
//
// Two purses (owner, 2026-12-29: a house "should take a relatively long time but not an exaggerated amount either"). The TILL is the bar's own and pays
// for the pads, so nobody skips the bar with cash from the road; you take home TAKE of what you collect as the game's cash, about 75 a minute at the
// end, a little under driving: about five hours of it for the first house (22,000). Cash is never sold and never bet. Nothing earns while the
// game is closed or while nobody has touched it for AWAY seconds, and nothing here can be bought with money.
export type Item = 'beer' | 'wings' | 'bottle';
export const PRICE: Record<Item, number> = { beer: 6, wings: 12, bottle: 32 };
export type Room = 'bar' | 'kitchen' | 'stage' | 'vip';
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const ROOMS: Record<Room, Rect> = {
  bar: { x0: -6, z0: -5, x1: 6, z1: 5 }, kitchen: { x0: -16, z0: -5, x1: -6, z1: 5 }, stage: { x0: -6, z0: 5, x1: 6, z1: 14 }, vip: { x0: -6, z0: -15, x1: 6, z1: -5 },
};
/** the ways between rooms, each as wide as four people */
export const DOORS: { a: Room; b: Room; r: Rect }[] = [
  { a: 'bar', b: 'kitchen', r: { x0: -7, z0: -1.8, x1: -5, z1: 1.8 } }, { a: 'bar', b: 'stage', r: { x0: -3.4, z0: 4, x1: 0.4, z1: 6 } }, { a: 'bar', b: 'vip', r: { x0: -1.8, z0: -6, x1: 1.8, z1: -4 } },
];
export interface MakerDef { id: string; item: Item; x: number; z: number; every: number; cap: number }
export const MAKERS: MakerDef[] = [
  { id: 'tap1', item: 'beer', x: -4.6, z: -3.9, every: 0.8, cap: 10 }, { id: 'tap2', item: 'beer', x: -2.2, z: -3.9, every: 0.8, cap: 10 },
  { id: 'fryer1', item: 'wings', x: -14.4, z: -3.9, every: 1.1, cap: 10 }, { id: 'fryer2', item: 'wings', x: -11.8, z: -3.9, every: 1.1, cap: 10 },
  { id: 'cellar', item: 'bottle', x: -4.6, z: -13.9, every: 1.7, cap: 8 },
];
/** a counter: you drop on one side, its line stands on the other (along +x), its cash lands on the mat */
export interface CounterDef { id: string; item: Item; x: number; z: number; mat: [number, number]; cap: number }
export const COUNTERS: CounterDef[] = [
  { id: 'front', item: 'beer', x: 5.2, z: 0.6, mat: [4.2, 3.6], cap: 16 }, { id: 'window', item: 'wings', x: 5.2, z: -3.2, mat: [2.6, -3.6], cap: 16 },
  { id: 'floor', item: 'beer', x: 5.2, z: 9.4, mat: [4.2, 12.4], cap: 16 }, { id: 'velvet', item: 'bottle', x: 5.2, z: -10, mat: [4.2, -7.2], cap: 12 },
];
export interface PadDef { id: string; label: string; cost: number; x: number; z: number; needs: string[]; room: Room; up?: 'tray' | 'speed' | 'price' | 'pour'; maker?: string; counter?: string; helper?: [string, string]; opens?: Room; cleaner?: boolean; ride?: boolean }
/** in the order they come up; at most three stand on the floor at once */
export const PADS: PadDef[] = [
  { id: 'tray1', label: 'Bigger tray', cost: 40, x: -1.6, z: 3.8, needs: [], room: 'bar', up: 'tray' },
  { id: 'tap2', label: 'Second tap', cost: 90, x: -2.2, z: -3.4, needs: ['tray1'], room: 'bar', maker: 'tap2' },
  { id: 'runner1', label: 'Hire a runner', cost: 160, x: -1.4, z: 1.6, needs: ['tap2'], room: 'bar', helper: ['tap1', 'front'] },
  { id: 'kitchen', label: 'Open the kitchen', cost: 280, x: -4.6, z: 0, needs: ['runner1'], room: 'bar', opens: 'kitchen', maker: 'fryer1', counter: 'window' },
  { id: 'shoes1', label: 'Faster feet', cost: 240, x: -4.4, z: 3.4, needs: ['runner1'], room: 'bar', up: 'speed' },
  { id: 'cook', label: 'Hire a cook', cost: 420, x: -12.6, z: 1.6, needs: ['kitchen'], room: 'kitchen', helper: ['fryer1', 'window'] },
  { id: 'tray2', label: 'Tower tray', cost: 480, x: -8.4, z: 3.4, needs: ['kitchen'], room: 'kitchen', up: 'tray' },
  { id: 'cashier', label: 'Hire a cashier', cost: 700, x: 2.2, z: 3.4, needs: ['cook'], room: 'bar', cleaner: true },
  { id: 'fryer2', label: 'Second fryer', cost: 620, x: -11.8, z: -3.4, needs: ['cook'], room: 'kitchen', maker: 'fryer2' },
  { id: 'stage', label: 'Open the dance floor', cost: 1000, x: -1.5, z: 3.5, needs: ['cashier'], room: 'bar', opens: 'stage', counter: 'floor' },
  { id: 'runner2', label: 'Second runner', cost: 900, x: -4.2, z: 7.4, needs: ['stage'], room: 'stage', helper: ['tap2', 'floor'] },
  { id: 'dj', label: 'Book a DJ', cost: 1300, x: -3.6, z: 12, needs: ['stage'], room: 'stage', up: 'price' },
  { id: 'pour', label: 'Faster taps', cost: 1100, x: -4.4, z: 3.4, needs: ['runner2', 'shoes1'], room: 'bar', up: 'pour' },
  { id: 'vip', label: 'Open the VIP room', cost: 2400, x: 0, z: -3.4, needs: ['dj', 'runner2'], room: 'bar', opens: 'vip', maker: 'cellar', counter: 'velvet' },
  { id: 'host', label: 'Hire a VIP host', cost: 1800, x: -1.6, z: -8.4, needs: ['vip'], room: 'vip', helper: ['cellar', 'velvet'] },
  { id: 'tray3', label: 'Legend tray', cost: 1600, x: -4.4, z: -7.4, needs: ['vip'], room: 'vip', up: 'tray' },
  { id: 'neon', label: 'The big neon sign', cost: 3000, x: 1.6, z: -13, needs: ['host', 'tray3'], room: 'vip', up: 'price' },
  { id: 'keys', label: 'The Rovente, one drive', cost: 2500, x: 2, z: -13, needs: ['neon'], room: 'vip', ride: true },
];
const pad = (id: string) => PADS.find((p) => p.id === id)!;
export const TAKE = 0.03, AWAY = 45;
/** `rides`: drives in the Rovente won and not taken yet; `won`: how many so far (each costs more than the last) */
export interface Save { v: 1; done: string[]; paid: Record<string, number>; served: number; rides: number; won: number; till: number; home: number }
export const fresh = (): Save => ({ v: 1, done: [], paid: {}, served: 0, rides: 0, won: 0, till: 0, home: 0 });
/** the first drive is the price on the pad; the ones after it, four times that */
export const costOf = (p: PadDef, s: Save) => (p.ride && s.won ? p.cost * 4 : p.cost);
/** a save as it was kept, or a fresh one: an unknown pad or a bad number is dropped, never trusted */
export function readSave(raw: unknown): Save {
  const s = fresh(), r = (raw ?? {}) as Partial<Save>; if (r.v !== 1) return s;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  if (Array.isArray(r.done)) for (const p of PADS) if (r.done.includes(p.id) && !p.ride && p.needs.every((k) => s.done.includes(k))) s.done.push(p.id);
  for (const p of PADS) { const v = n(r.paid?.[p.id]); if (v && !s.done.includes(p.id)) s.paid[p.id] = Math.min(v, p.cost - 1); }
  s.served = n(r.served); s.rides = Math.min(9, n(r.rides)); s.won = Math.max(s.rides, n(r.won)); s.till = Math.min(1e6, n(r.till)); s.home = typeof r.home === 'number' && r.home > 0 && r.home < 1 ? r.home : 0; return s;
}
export interface Purse { cash(): number; add(n: number): void; spend(n: number): boolean }
export interface Body { x: number; z: number; face: number; moving: boolean; stack: Item[]; cap: number; speed: number }
export interface Helper extends Body { id: string; from: string; to: string; job: 'load' | 'carry' | 'cash'; t: number }
export interface Guest { id: number; x: number; z: number; face: number; want: number; got: number; state: 'line' | 'go' | 'party'; look: number; tx: number; tz: number; moving: boolean; t: number }
export interface Counter { def: CounterDef; stock: number; line: Guest[]; cash: number; next: number; serve: number }
export interface Maker { def: MakerDef; stock: number; t: number }
export type Ev = { k: 'pick' | 'drop' | 'serve' | 'pay' | 'cash' | 'pour' | 'done' | 'rush' | 'full'; x: number; z: number; tx?: number; tz?: number; item?: Item; n?: number; id?: string };
export const RUSH = { every: 95, secs: 22 };
const LINE = 6, GAP = 0.95, REACH = 1.35;
const near = (a: { x: number; z: number }, x: number, z: number, r: number) => (a.x - x) ** 2 + (a.z - z) ** 2 < r * r;

export class Bar {
  readonly you: Body = { x: 0, z: 2.6, face: 0, moving: false, stack: [], cap: 4, speed: 4.6 };
  makers: Maker[] = []; counters: Counter[] = []; helpers: Helper[] = []; guests: Guest[] = [];
  rooms = new Set<Room>(['bar']); solids: Rect[] = []; events: Ev[] = [];
  time = 0; rush = 0; price = 1; pour = 1; earned = 0; /** the game's cash taken home this visit */ took = 0; /** seconds since anybody touched it */ away = 0; /** they own the Rovente: no pad for a drive in it */ ownsRide = false;
  readonly purse: Purse = { cash: () => this.save.till, add: (n) => { this.save.till += n; }, spend: (n) => { if (n > this.save.till) return false; this.save.till -= n; return true; } };
  private untilRush = RUSH.every; private ids = 0; private hand = 0; private pourT = 0; private stood = 0; private seed: number;
  constructor(readonly save: Save, private readonly home: (n: number) => void, seed = 7) { this.seed = seed; this.add('tap1'); this.addCounter('front'); for (const id of save.done) this.apply(pad(id)); this.walls(); for (const c of this.counters) for (let i = 0; i < 3; i++) this.arrive(c, true); }
  private rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  private add(id: string) { this.makers.push({ def: MAKERS.find((m) => m.id === id)!, stock: 3, t: 0 }); }
  private addCounter(id: string) { this.counters.push({ def: COUNTERS.find((c) => c.id === id)!, stock: 0, line: [], cash: 0, next: 0.5, serve: 0 }); }
  private apply(p: PadDef) {
    if (p.maker) this.add(p.maker); if (p.counter) this.addCounter(p.counter); if (p.opens) this.rooms.add(p.opens);
    if (p.up === 'tray') this.you.cap += 4; if (p.up === 'speed') this.you.speed += 1.2; if (p.up === 'price') this.price += 0.25; if (p.up === 'pour') this.pour = 0.6;
    if (p.helper) { const m = MAKERS.find((k) => k.id === p.helper![0])!; this.helpers.push({ id: p.id, from: p.helper[0], to: p.helper[1], x: m.x, z: m.z + 1.6, face: 0, moving: false, stack: [], cap: 4, speed: 3, job: 'load', t: 0 }); }
    if (p.cleaner) this.helpers.push({ id: p.id, from: '', to: '', x: 2, z: 2, face: 0, moving: false, stack: [], cap: 0, speed: 3.2, job: 'cash', t: 0 });
  }
  private walls() {
    this.solids = [...this.makers.map((m) => ({ x0: m.def.x - 0.9, x1: m.def.x + 0.9, z0: m.def.z - 1.1, z1: m.def.z - 0.1 })), ...this.counters.map((c) => ({ x0: c.def.x - 0.35, x1: c.def.x + 0.8, z0: c.def.z - 1.3, z1: c.def.z + 1.3 }))];
  }
  /** the pads on the floor now */
  pads(): PadDef[] { const d = this.save.done; return PADS.filter((p) => !(p.ride && this.ownsRide) && !d.includes(p.id) && p.needs.every((n) => d.includes(n))).slice(0, 3); }
  cost(p: PadDef) { return costOf(p, this.save); }
  left(p: PadDef) { return this.cost(p) - (this.save.paid[p.id] ?? 0); }
  /** is this point on the floor of an open room (or in a door between two)? */
  inside(x: number, z: number, r = 0.35) {
    for (const k of this.rooms) { const q = ROOMS[k]; if (x > q.x0 + r && x < q.x1 - r && z > q.z0 + r && z < q.z1 - r) return true; }
    for (const d of DOORS) if (this.rooms.has(d.a) && this.rooms.has(d.b) && x > d.r.x0 && x < d.r.x1 && z > d.r.z0 && z < d.r.z1 && (d.b === 'kitchen' ? z > d.r.z0 + r && z < d.r.z1 - r : x > d.r.x0 + r && x < d.r.x1 - r)) return true;
    return false;
  }
  private free(x: number, z: number) { return this.inside(x, z) && !this.solids.some((s) => x > s.x0 - 0.35 && x < s.x1 + 0.35 && z > s.z0 - 0.35 && z < s.z1 + 0.35); }
  private walk(b: Body, dx: number, dz: number, dt: number) {
    const l = Math.hypot(dx, dz); b.moving = l > 0.05; if (!b.moving) return;
    const k = Math.min(1, l), sx = (dx / l) * k * b.speed * dt, sz = (dz / l) * k * b.speed * dt; b.face = Math.atan2(dx, dz);
    if (this.free(b.x + sx, b.z + sz)) { b.x += sx; b.z += sz; } else if (Math.abs(sx) > 1e-6 && this.free(b.x + sx, b.z)) b.x += sx; else if (Math.abs(sz) > 1e-6 && this.free(b.x, b.z + sz)) b.z += sz; else if (!this.free(b.x, b.z)) { b.x += (0 - b.x) * dt; b.z += (2.6 - b.z) * dt; }
  }
  /** a way there on foot: straight, or by the doors between */
  way(b: { x: number; z: number }, x: number, z: number): [number, number] {
    const room = (px: number, pz: number): Room => (pz < -5 ? 'vip' : pz > 5 ? 'stage' : px < -6 ? 'kitchen' : 'bar'), a = room(b.x, b.z), t = room(x, z); if (a === t) return [x, z];
    const d = DOORS.find((q) => q.b === (a === 'bar' ? t : a))!, cx = (d.r.x0 + d.r.x1) / 2, cz = (d.r.z0 + d.r.z1) / 2, side = d.b === 'kitchen', out = a === 'bar' ? 1 : -1, s = d.b === 'stage' ? 1 : -1;
    if (side ? Math.abs(b.z - cz) > 1.1 : Math.abs(b.x - cx) > 1.1) return side ? [cx - s * out * -1.2 * -1, cz] : [cx, cz - s * out * 1.2];
    return side ? [cx + s * out * 1.6, cz] : [cx, cz + s * out * 1.6];
  }
  private arrive(c: Counter, there = false) {
    const i = c.line.length, g: Guest = { id: ++this.ids, x: there ? this.lineX(c, i) : c.def.x + 9 + this.rnd() * 2, z: c.def.z, face: -Math.PI / 2, want: 1 + Math.floor(this.rnd() * (c.def.item === 'bottle' ? 2 : 3)), got: 0, state: 'line', look: Math.floor(this.rnd() * 1e6), tx: 0, tz: 0, moving: false, t: 0 };
    c.line.push(g); this.guests.push(g);
  }
  private lineX(c: Counter, i: number) { return c.def.x + 1.5 + i * GAP; }
  /** `stick`: your thumb, up to 1 long, in the floor's own directions */
  step(dt: number, stick: { x: number; z: number }) {
    this.time += dt; this.away = stick.x || stick.z ? 0 : this.away + dt; const you = this.you; this.walk(you, stick.x, stick.z, dt); this.hand -= dt;
    // the late crowd
    if (this.rush > 0) this.rush = Math.max(0, this.rush - dt); else if ((this.untilRush -= dt) <= 0) { this.untilRush = RUSH.every; this.rush = RUSH.secs; this.events.push({ k: 'rush', x: 0, z: 0 }); }
    for (const m of this.makers) if (m.stock < m.def.cap && (m.t += dt) >= m.def.every * (m.def.item === 'beer' ? this.pour : 1)) { m.t = 0; m.stock++; }
    if (this.hand <= 0) this.touch(you, 0.085);
    for (const c of this.counters) this.runCounter(c, dt);
    for (const h of this.helpers) this.runHelper(h, dt);
    for (const g of this.guests) this.runGuest(g, dt);
    this.guests = this.guests.filter((g) => g.state !== 'go' || Math.hypot(g.x - g.tx, g.z - g.tz) > 0.2);
    this.standOnPad(dt);
  }
  /** what a body beside a rack, a counter or a mat does */
  private touch(b: Body, beat: number) {
    for (const m of this.makers) if (m.stock > 0 && b.stack.length < b.cap && near(b, m.def.x, m.def.z + 0.5, REACH)) { m.stock--; b.stack.push(m.def.item); this.hand = beat; this.events.push({ k: 'pick', x: m.def.x, z: m.def.z, item: m.def.item }); return; }
    for (const c of this.counters) {
      if (c.stock < c.def.cap && near(b, c.def.x - 1, c.def.z, REACH + 0.2)) { const i = b.stack.lastIndexOf(c.def.item); if (i >= 0) { b.stack.splice(i, 1); c.stock++; this.hand = beat; this.events.push({ k: 'drop', x: c.def.x, z: c.def.z, item: c.def.item }); return; } }
      if (c.cash > 0 && near(b, c.def.mat[0], c.def.mat[1], 1.1)) this.collect(c, b);
    }
  }
  private collect(c: Counter, b: Body) { const n = c.cash; c.cash = 0; this.purse.add(n); this.earned += n;
    if (this.away < AWAY) { const h = this.save.home + n * TAKE, w = Math.floor(h); this.save.home = h - w; if (w) { this.took += w; this.home(w); } } 
    this.events.push({ k: 'cash', x: c.def.mat[0], z: c.def.mat[1], tx: b.x, tz: b.z, n }); }
  private runCounter(c: Counter, dt: number) {
    if ((c.next -= dt) <= 0) { c.next = (this.rush > 0 ? 0.7 : 1.7) + this.rnd() * 0.6; if (c.line.length < LINE) this.arrive(c); }
    const g = c.line[0]; if (!g || g.moving || (c.serve -= dt) > 0 || !c.stock) return;
    c.stock--; g.got++; c.serve = 0.22; this.events.push({ k: 'serve', x: c.def.x, z: c.def.z, tx: g.x, tz: g.z, item: c.def.item });
    if (g.got < g.want) return;
    const n = Math.round(g.want * PRICE[c.def.item] * this.price * (this.rush > 0 ? 1.5 : 1)); c.cash += n; c.line.shift(); this.save.served++; this.events.push({ k: 'pay', x: g.x, z: g.z, tx: c.def.mat[0], tz: c.def.mat[1], n });
    // off they go: onto the dance floor once there is one, or out
    const dance = c.def.id === 'floor' && this.guests.filter((q) => q.state === 'party').length < 14;
    g.state = dance ? 'party' : 'go'; g.t = 14 + this.rnd() * 10; g.tx = dance ? 8 + this.rnd() * 5 : g.x + 9; g.tz = dance ? 11.5 + this.rnd() * 3.5 : g.z + (c.def.id === 'window' ? -1.6 : 1.6);
  }
  private runGuest(g: Guest, dt: number) {
    if (g.state === 'line') { const c = this.counters.find((q) => q.line.includes(g)); if (!c) return; g.tx = this.lineX(c, c.line.indexOf(g)); g.tz = c.def.z; }
    if (g.state === 'party' && (g.t -= dt) <= 0) { g.state = 'go'; g.tx = 16; g.tz = g.z; }
    const dx = g.tx - g.x, dz = g.tz - g.z, l = Math.hypot(dx, dz); g.moving = l > 0.08; if (!g.moving) { if (g.state === 'line') g.face = -Math.PI / 2; return; }
    const k = Math.min(l, 3.2 * dt); g.x += (dx / l) * k; g.z += (dz / l) * k; g.face = Math.atan2(dx, dz);
  }
  private runHelper(h: Helper, dt: number) {
    h.t -= dt; let tx = h.x, tz = h.z;
    if (h.job === 'cash') { const c = this.counters.reduce((a, b) => (b.cash > a.cash ? b : a)); if (c.cash > 0) { [tx, tz] = c.def.mat; if (near(h, tx, tz, 0.6)) { this.collect(c, h); tx = h.x; tz = h.z; } } }
    else {
      const m = this.makers.find((q) => q.def.id === h.from)!, c = this.counters.find((q) => q.def.id === h.to); if (!m || !c) return;
      if (h.job === 'load') { tx = m.def.x + 0.5; tz = m.def.z + 0.75; if (near(h, tx, tz, 0.45)) { if (h.stack.length >= h.cap) h.job = 'carry'; else if (h.t <= 0 && m.stock > 0) { m.stock--; h.stack.push(m.def.item); h.t = 0.28; } tx = h.x; tz = h.z; } }
      else { tx = c.def.x - 1.1; tz = c.def.z - 0.6; if (near(h, tx, tz, 0.45)) { if (!h.stack.length) h.job = 'load'; else if (h.t <= 0 && c.stock < c.def.cap) { h.stack.pop(); c.stock++; h.t = 0.2; } tx = h.x; tz = h.z; } }
    }
    const [wx, wz] = this.way(h, tx, tz), dx = wx - h.x, dz = wz - h.z, l = Math.hypot(dx, dz); h.moving = false; if (l > 0.12) this.walk(h, dx / Math.max(l, 0.3), dz / Math.max(l, 0.3), dt);
  }
  private standOnPad(dt: number) {
    const p = this.pads().find((q) => near(this.you, q.x, q.z, 0.95)); if (!p || (this.you.moving && !this.stood)) { this.stood = 0; return; }
    this.stood += dt; if (this.stood < 0.18) return;
    // it pours faster the longer you stand: a big one never takes over about three seconds
    this.pourT += dt; if (this.pourT < 0.04) return; this.pourT = 0;
    const left = this.left(p), n = Math.min(left, Math.floor(this.purse.cash()), Math.max(2, Math.ceil(this.cost(p) / 60))); if (n <= 0) return;
    if (!this.purse.spend(n)) return;
    this.save.paid[p.id] = (this.save.paid[p.id] ?? 0) + n; this.events.push({ k: 'pour', x: this.you.x, z: this.you.z, tx: p.x, tz: p.z, n, id: p.id });
    if (this.left(p) > 0) return;
    delete this.save.paid[p.id]; this.stood = 0;
    if (p.ride) { this.save.rides = Math.min(9, this.save.rides + 1); this.save.won++; } else { this.save.done.push(p.id); this.apply(p); this.walls(); }
    this.events.push({ k: 'done', x: p.x, z: p.z, id: p.id });
    if (!this.free(this.you.x, this.you.z)) for (let r = 0.3; r < 3; r += 0.3) for (let a = 0; a < 6.28; a += 0.5) if (this.free(this.you.x + Math.sin(a) * r, this.you.z + Math.cos(a) * r)) { this.you.x += Math.sin(a) * r; this.you.z += Math.cos(a) * r; return; }
  }
}
