// Run the bar (owner, 2026-12-29: a business that "gets more progressive"; owner-refs/briefs/run-the-bar-2026-12-29.md): the rules and nothing
// else. No three.js, no DOM: the page draws this state (view.ts), and tests/bar-sim.mjs plays it. Metres; x to the right, z toward you.
//
// The loop: a maker fills its rack, you walk past and the glasses stack up on your tray, you drop them on that item's counter, the line pays,
// the cash piles up on its mat, you walk over it, and standing on a pad pours cash into the next thing.
//
// Two purses (owner, 2026-12-29: a house "should take a relatively long time but not an exaggerated amount either"). The TILL is the bar's own and pays
// for the pads, so nobody skips the bar with cash from the road; you take home a small `share` of what you collect as the game's cash, about 80 a minute at the
// end, a little under driving: about four and a half hours of it for the first house (22,000). Cash is never sold and never bet. Nothing earns while the
// game is closed or while nobody has touched it for AWAY seconds, and nothing here can be bought with money.
export type Item = 'soda' | 'wings' | 'bottle' | 'pizza' | 'mocktail';
export const PRICE: Record<Item, number> = { soda: 6, wings: 12, pizza: 17, mocktail: 22, bottle: 32 };
export type Room = 'bar' | 'kitchen' | 'stage' | 'vip' | 'arcade' | 'patio';
export interface Rect { x0: number; z0: number; x1: number; z1: number }
// (owner, 2026-12-29: "bigger space") six rooms, 32 m by 42 m: a street on the right for four of the lines, the beach walk on the left for the other two
export const ROOMS: Record<Room, Rect> = {
  bar: { x0: -9, z0: -7, x1: 9, z1: 7 }, kitchen: { x0: -23, z0: -7, x1: -9, z1: 7 }, stage: { x0: -9, z0: 7, x1: 9, z1: 21 },
  arcade: { x0: -23, z0: 7, x1: -9, z1: 21 }, vip: { x0: -9, z0: -21, x1: 9, z1: -7 }, patio: { x0: -23, z0: -21, x1: -9, z1: -7 },
};
/** the ways between rooms: `at` is the middle, `side` true where the wall runs along z (you go through it sideways) */
export interface Door { a: Room; b: Room; at: [number, number]; side: boolean }
export const DOORS: Door[] = [
  { a: 'bar', b: 'kitchen', at: [-9, 0], side: true }, { a: 'bar', b: 'stage', at: [-1.5, 7], side: false }, { a: 'bar', b: 'vip', at: [1.5, -7], side: false },
  { a: 'stage', b: 'arcade', at: [-9, 16.5], side: true }, { a: 'kitchen', b: 'arcade', at: [-12, 7], side: false }, { a: 'vip', b: 'patio', at: [-9, -11], side: true }, { a: 'kitchen', b: 'patio', at: [-12, -7], side: false },
];
export const DOOR = 1.9;
export interface MakerDef { id: string; item: Item; x: number; z: number; every: number; cap: number }
export const MAKERS: MakerDef[] = [
  { id: 'tap1', item: 'soda', x: -7, z: -5.8, every: 0.8, cap: 10 }, { id: 'tap2', item: 'soda', x: -4.3, z: -5.8, every: 0.8, cap: 10 },
  { id: 'fryer1', item: 'wings', x: -20.6, z: -5.8, every: 1.1, cap: 10 }, { id: 'fryer2', item: 'wings', x: -17.8, z: -5.8, every: 1.1, cap: 10 },
  { id: 'oven1', item: 'pizza', x: -20.6, z: 8.2, every: 1.2, cap: 10 }, { id: 'oven2', item: 'pizza', x: -17.8, z: 8.2, every: 1.2, cap: 10 },
  { id: 'cellar', item: 'bottle', x: -6.6, z: -19.8, every: 1.7, cap: 10 }, { id: 'tiki1', item: 'mocktail', x: -20.6, z: -19.8, every: 1.3, cap: 10 },
];
/** a counter: you drop on one side, its line stands on the other (`dir`: which way along x), its cash lands on the mat; `gate`: the way in beside it for
 *  the guests who stay */
export interface CounterDef { id: string; item: Item; x: number; z: number; dir: 1 | -1; mat: [number, number]; cap: number; gate?: number }
export const COUNTERS: CounterDef[] = [
  { id: 'front', item: 'soda', x: 8.2, z: 0.6, dir: 1, mat: [6.8, 5.3], cap: 16, gate: 3.2 }, { id: 'window', item: 'wings', x: 8.2, z: -3.4, dir: 1, mat: [4.9, -5.2], cap: 16 },
  { id: 'floor', item: 'soda', x: 8.2, z: 12, dir: 1, mat: [6.8, 17.6], cap: 16, gate: 14.6 }, { id: 'slice', item: 'pizza', x: -22.2, z: 13, dir: -1, mat: [-20.8, 18.2], cap: 16, gate: 15.6 },
  { id: 'velvet', item: 'bottle', x: 8.2, z: -14, dir: 1, mat: [6.8, -9], cap: 12, gate: -11.4 }, { id: 'beach', item: 'mocktail', x: -22.2, z: -15, dir: -1, mat: [-20.8, -9.6], cap: 14, gate: -12.4 },
];
/** what stands in the rooms (nobody walks through it), and where a guest who stays goes: `dance` or stand about */
export interface Prop { id: 'table' | 'booth' | 'prep' | 'dj' | 'cabs' | 'pool' | 'sofa' | 'car' | 'fire' | 'palm'; room: Room; x: number; z: number; w: number; d: number; from?: string }
export const PROPS: Prop[] = [
  { id: 'table', room: 'bar', x: 3.2, z: 4.6, w: 0.9, d: 0.9 }, { id: 'table', room: 'bar', x: -6.8, z: 5.2, w: 0.9, d: 0.9 }, { id: 'prep', room: 'kitchen', x: -22.2, z: 0.5, w: 0.9, d: 6 }, { id: 'prep', room: 'kitchen', x: -17.5, z: 5.6, w: 5, d: 0.9 },
  { id: 'dj', room: 'stage', x: -7.6, z: 11, w: 1, d: 3, from: 'dj' }, { id: 'table', room: 'stage', x: 4.6, z: 18.8, w: 0.9, d: 0.9 }, { id: 'table', room: 'stage', x: -6.4, z: 18.7, w: 0.9, d: 0.9 },
  { id: 'cabs', room: 'arcade', x: -13.6, z: 10.8, w: 4.2, d: 0.9, from: 'games' }, { id: 'pool', room: 'arcade', x: -14.6, z: 18.6, w: 3.2, d: 1.7, from: 'games' }, { id: 'table', room: 'arcade', x: -10.9, z: 18.7, w: 0.9, d: 0.9 },
  { id: 'sofa', room: 'vip', x: -8, z: -15.6, w: 1, d: 3 }, { id: 'sofa', room: 'vip', x: -1.5, z: -20.2, w: 4, d: 1 }, { id: 'car', room: 'vip', x: 5.2, z: -18.6, w: 4.6, d: 2.2, from: 'neon' },
  { id: 'fire', room: 'patio', x: -13.4, z: -15.6, w: 1.6, d: 1.6 }, { id: 'palm', room: 'patio', x: -10.2, z: -19.8, w: 0.7, d: 0.7 }, { id: 'palm', room: 'patio', x: -15.8, z: -19.9, w: 0.7, d: 0.7 }, { id: 'palm', room: 'patio', x: -22.2, z: -8, w: 0.7, d: 0.7 },
];
export interface Spot { room: Room; x: number; z: number; face: number; dance?: boolean; from?: string }
const about = (room: Room, x: number, z: number, r: number, from?: string): Spot[] => [0.4, 2.5, 4.6].map((a) => ({ room, x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, face: a + Math.PI, from }));
export const SPOTS: Spot[] = [
  ...about('bar', 3.2, 4.6, 0.95), ...about('bar', -6.8, 5.2, 0.95), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Spot => ({ room: 'stage', x: -3.6 + (i % 4) * 2.1, z: 11.4 + Math.floor(i / 4) * 3.6 + (i % 2) * 0.8, face: i, dance: true })), ...about('stage', 4.6, 18.8, 0.95), ...about('stage', -6.4, 18.7, 0.95),
  ...[0, 1, 2].map((i): Spot => ({ room: 'arcade', x: -15 + i * 1.4, z: 11.9, face: Math.PI, from: 'games' })), ...[-1.4, 1.2].map((o): Spot => ({ room: 'arcade', x: -14.6 + o, z: 20, face: Math.PI, from: 'games' })), ...about('arcade', -10.9, 18.7, 0.95),
  { room: 'vip', x: -7, z: -16.4, face: 1.57 }, { room: 'vip', x: -7, z: -14.8, face: 1.57 }, { room: 'vip', x: -2.4, z: -19.2, face: 0 }, { room: 'vip', x: -0.6, z: -19.2, face: 0, dance: true }, ...about('patio', -13.4, -15.6, 1.7),
];
export interface PadDef { id: string; label: string; cost: number; x: number; z: number; needs: string[]; room: Room; up?: 'tray' | 'speed' | 'price' | 'pour' | 'crowd'; maker?: string; counter?: string; helper?: [string, string]; opens?: Room; cleaner?: boolean; ride?: boolean }
/** in the order they come up; at most three stand on the floor at once */
export const PADS: PadDef[] = [
  { id: 'tray1', label: 'Bigger tray', cost: 40, x: 0.4, z: 3.6, needs: [], room: 'bar', up: 'tray' },
  { id: 'tap2', label: 'Second soda tap', cost: 90, x: -4.3, z: -4.2, needs: ['tray1'], room: 'bar', maker: 'tap2' },
  { id: 'runner1', label: 'Hire a runner', cost: 160, x: -2, z: 1.2, needs: ['tap2'], room: 'bar', helper: ['tap1', 'front'] },
  { id: 'kitchen', label: 'Open the kitchen', cost: 280, x: -7, z: 0, needs: ['runner1'], room: 'bar', opens: 'kitchen', maker: 'fryer1', counter: 'window' },
  { id: 'shoes1', label: 'Faster feet', cost: 240, x: -4, z: 4.2, needs: ['runner1'], room: 'bar', up: 'speed' },
  { id: 'cook', label: 'Hire a cook', cost: 420, x: -16.6, z: 0.6, needs: ['kitchen'], room: 'kitchen', helper: ['fryer1', 'window'] },
  { id: 'tray2', label: 'Tower tray', cost: 480, x: -12, z: 3.4, needs: ['kitchen'], room: 'kitchen', up: 'tray' },
  { id: 'fryer2', label: 'Second fryer', cost: 560, x: -17.8, z: -4.2, needs: ['cook'], room: 'kitchen', maker: 'fryer2' },
  { id: 'cashier', label: 'Hire a cashier', cost: 620, x: 3.6, z: 1.4, needs: ['cook'], room: 'bar', cleaner: true },
  { id: 'stage', label: 'Open the dance floor', cost: 1200, x: -1.5, z: 5.2, needs: ['cashier'], room: 'bar', opens: 'stage', counter: 'floor' },
  { id: 'runner2', label: 'Second runner', cost: 1100, x: 4.4, z: 9.2, needs: ['stage'], room: 'stage', helper: ['tap2', 'floor'] },
  { id: 'dj', label: 'Book a DJ', cost: 1600, x: -5.4, z: 11, needs: ['stage'], room: 'stage', up: 'price' },
  { id: 'pour', label: 'Faster soda taps', cost: 1300, x: -4, z: 4.2, needs: ['runner2', 'shoes1'], room: 'bar', up: 'pour' },
  { id: 'arcade', label: 'Open the game room', cost: 2600, x: -7, z: 16.5, needs: ['dj', 'runner2'], room: 'stage', opens: 'arcade', maker: 'oven1', counter: 'slice' },
  { id: 'chef', label: 'Hire a pizza chef', cost: 2200, x: -17, z: 13.4, needs: ['arcade'], room: 'arcade', helper: ['oven1', 'slice'] },
  { id: 'games', label: 'Pool and arcade', cost: 2600, x: -12, z: 14.6, needs: ['arcade'], room: 'arcade', up: 'crowd' },
  { id: 'oven2', label: 'Second oven', cost: 2400, x: -17.8, z: 9.8, needs: ['chef'], room: 'arcade', maker: 'oven2' },
  { id: 'vip', label: 'Open the VIP room', cost: 4500, x: 1.5, z: -5, needs: ['games', 'chef'], room: 'bar', opens: 'vip', maker: 'cellar', counter: 'velvet' },
  { id: 'host', label: 'Hire a VIP host', cost: 3600, x: 0, z: -12.4, needs: ['vip'], room: 'vip', helper: ['cellar', 'velvet'] },
  { id: 'tray3', label: 'Legend tray', cost: 3400, x: 4.2, z: -10, needs: ['vip'], room: 'vip', up: 'tray' },
  { id: 'cashier2', label: 'Second cashier', cost: 3400, x: 3.6, z: 1.4, needs: ['vip'], room: 'bar', cleaner: true },
  { id: 'patio', label: 'Open the beach patio', cost: 7500, x: -7, z: -11, needs: ['host', 'tray3'], room: 'vip', opens: 'patio', maker: 'tiki1', counter: 'beach' },
  { id: 'mixer', label: 'Hire a mocktail pro', cost: 6000, x: -17, z: -14, needs: ['patio'], room: 'patio', helper: ['tiki1', 'beach'] },
  { id: 'shoes2', label: 'Lightning feet', cost: 5000, x: -12, z: -10, needs: ['patio'], room: 'patio', up: 'speed' },
  { id: 'lights', label: 'Laser light show', cost: 8000, x: 1, z: 18.6, needs: ['patio'], room: 'stage', up: 'price' },
  { id: 'neon', label: 'The big neon sign', cost: 12000, x: 0.8, z: -16.6, needs: ['mixer', 'lights'], room: 'vip', up: 'price' },
  { id: 'keys', label: 'The Rovente, one drive', cost: 12000, x: 5.2, z: -16, needs: ['neon'], room: 'vip', ride: true },
];
const pad = (id: string) => PADS.find((p) => p.id === id)!;
/** the share you take home: 3 in a hundred of a small bar, about 1 of the big one (it has a staff to pay) */
export const share = (unlocked: number) => 0.03 / (1 + unlocked * SHARE_FALL);
const SHARE_FALL = 0.065, AWAY = 45;
/** `rides`: drives in the Rovente won and not taken yet; `won`: how many so far (each costs more than the last) */
export interface Save { v: 1; done: string[]; paid: Record<string, number>; served: number; rides: number; won: number; till: number; home: number }
export const fresh = (): Save => ({ v: 1, done: [], paid: {}, served: 0, rides: 0, won: 0, till: 0, home: 0 });
/** the first drive is the price on the pad; the ones after it, twice that */
export const costOf = (p: PadDef, s: Save) => (p.ride && s.won ? p.cost * 2 : p.cost);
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
export interface Helper extends Body { id: string; from: string; to: string; job: 'load' | 'carry' | 'cash'; t: number; /** the mat this cashier is on the way to */ cleaner?: string }
export interface Guest { id: number; x: number; z: number; face: number; want: number; got: number; state: 'line' | 'go' | 'party'; look: number; tx: number; tz: number; moving: boolean; t: number; /** the ways left to walk before tx, tz */ via: [number, number][]; spot: number; /** a big spender: ten times the tip */ gold: boolean }
export interface Counter { def: CounterDef; stock: number; line: Guest[]; cash: number; next: number; serve: number }
export interface Maker { def: MakerDef; stock: number; t: number }
export type Ev = { k: 'pick' | 'drop' | 'serve' | 'pay' | 'cash' | 'pour' | 'done' | 'rush' | 'gold' | 'full'; x: number; z: number; tx?: number; tz?: number; item?: Item; n?: number; id?: string };
export const RUSH = { every: 95, secs: 22 };
const LINE = 6, GAP = 0.95, REACH = 1.45, CROWD = 58;
const near = (a: { x: number; z: number }, x: number, z: number, r: number) => (a.x - x) ** 2 + (a.z - z) ** 2 < r * r;

export class Bar {
  readonly you: Body = { x: -1, z: 1.6, face: 0, moving: false, stack: [], cap: 4, speed: 5.6 };
  makers: Maker[] = []; counters: Counter[] = []; helpers: Helper[] = []; guests: Guest[] = [];
  rooms = new Set<Room>(['bar']); solids: Rect[] = []; events: Ev[] = [];
  time = 0; rush = 0; price = 1; pour = 1; crowd = 1; private taken = new Set<number>(); private untilGold = 40; earned = 0; /** the game's cash taken home this visit */ took = 0; /** seconds since anybody touched it */ away = 0; /** they own the Rovente: no pad for a drive in it */ ownsRide = false;
  readonly purse: Purse = { cash: () => this.save.till, add: (n) => { this.save.till += n; }, spend: (n) => { if (n > this.save.till) return false; this.save.till -= n; return true; } };
  private untilRush = RUSH.every; private ids = 0; private hand = 0; private pourT = 0; private stood = 0; private seed: number;
  constructor(readonly save: Save, private readonly home: (n: number) => void, seed = 7) { this.seed = seed; this.add('tap1'); this.addCounter('front'); for (const id of save.done) this.apply(pad(id)); this.walls(); for (const c of this.counters) for (let i = 0; i < 3; i++) this.arrive(c, true); }
  private rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  private add(id: string) { this.makers.push({ def: MAKERS.find((m) => m.id === id)!, stock: 3, t: 0 }); }
  private addCounter(id: string) { this.counters.push({ def: COUNTERS.find((c) => c.id === id)!, stock: 0, line: [], cash: 0, next: 0.5, serve: 0 }); }
  private apply(p: PadDef) {
    if (p.maker) this.add(p.maker); if (p.counter) this.addCounter(p.counter); if (p.opens) this.rooms.add(p.opens);
    if (p.up === 'tray') this.you.cap += 4; if (p.up === 'speed') this.you.speed += 1.2; if (p.up === 'price') this.price += 0.2; if (p.up === 'pour') this.pour = 0.6; if (p.up === 'crowd') this.crowd = 0.8;
    if (p.helper) { const m = MAKERS.find((k) => k.id === p.helper![0])!; this.helpers.push({ id: p.id, from: p.helper[0], to: p.helper[1], x: m.x, z: m.z + 1.6, face: 0, moving: false, stack: [], cap: 5, speed: 3.7, job: 'load', t: 0 }); }
    if (p.cleaner) this.helpers.push({ id: p.id, from: '', to: '', x: 2, z: 2, face: 0, moving: false, stack: [], cap: 0, speed: 4.4, job: 'cash', t: 0 });
  }
  private walls() {
    this.solids = [...this.makers.map((m) => ({ x0: m.def.x - 0.9, x1: m.def.x + 0.9, z0: m.def.z - 1.1, z1: m.def.z - 0.1 })), ...PROPS.filter((p) => this.rooms.has(p.room) && (!p.from || this.save.done.includes(p.from))).map((p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 })), ...this.counters.map((c) => ({ x0: c.def.x - (c.def.dir > 0 ? 0.35 : 0.8), x1: c.def.x + (c.def.dir > 0 ? 0.8 : 0.35), z0: c.def.z - 1.3, z1: c.def.z + 1.3 }))];
  }
  /** the pads on the floor now */
  pads(): PadDef[] { const d = this.save.done; return PADS.filter((p) => !(p.ride && this.ownsRide) && !d.includes(p.id) && p.needs.every((n) => d.includes(n))).slice(0, 3); }
  cost(p: PadDef) { return costOf(p, this.save); }
  left(p: PadDef) { return this.cost(p) - (this.save.paid[p.id] ?? 0); }
  /** is this point on the floor of an open room (or in a door between two)? */
  inside(x: number, z: number, r = 0.35) {
    for (const k of this.rooms) { const q = ROOMS[k]; if (x > q.x0 + r && x < q.x1 - r && z > q.z0 + r && z < q.z1 - r) return true; }
    for (const d of DOORS) if (this.rooms.has(d.a) && this.rooms.has(d.b)) { const [cx, cz] = d.at, w = DOOR - r; if (d.side ? Math.abs(x - cx) < 1 && Math.abs(z - cz) < w : Math.abs(z - cz) < 1 && Math.abs(x - cx) < w) return true; }
    return false;
  }
  private free(x: number, z: number) { return this.inside(x, z) && !this.solids.some((s) => x > s.x0 - 0.35 && x < s.x1 + 0.35 && z > s.z0 - 0.35 && z < s.z1 + 0.35); }
  private walk(b: Body, dx: number, dz: number, dt: number) {
    const l = Math.hypot(dx, dz); b.moving = l > 0.05; if (!b.moving) return;
    const k = Math.min(1, l), sx = (dx / l) * k * b.speed * dt, sz = (dz / l) * k * b.speed * dt; b.face = Math.atan2(dx, dz);
    if (this.free(b.x + sx, b.z + sz)) { b.x += sx; b.z += sz; } else if (Math.abs(sx) > 1e-6 && this.free(b.x + sx, b.z)) b.x += sx; else if (Math.abs(sz) > 1e-6 && this.free(b.x, b.z + sz)) b.z += sz; else if (!this.free(b.x, b.z)) { b.x += (0 - b.x) * dt; b.z += (1.6 - b.z) * dt; }
  }
  private roomAt(x: number, z: number): Room { for (const k of this.rooms) { const q = ROOMS[k]; if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return k; } return 'bar'; }
  /** the door to take from room `a` for room `t`: the first of the fewest */
  private door(a: Room, t: Room): Door | null {
    const from = new Map<Room, Door | null>([[t, null]]), q: Room[] = [t];
    for (let r = q.shift(); r; r = q.shift()) for (const d of DOORS) { const n = d.a === r ? d.b : d.b === r ? d.a : null; if (n && this.rooms.has(n) && !from.has(n)) { from.set(n, d); if (n === a) return d; q.push(n); } }
    return null;
  }
  /** a way there on foot: straight and round what stands in it, or by the doors between */
  way(b: { x: number; z: number }, x: number, z: number): [number, number] {
    const a = this.roomAt(b.x, b.z), t = this.roomAt(x, z), d = a === t ? null : this.door(a, t); if (!d) return this.round(b, x, z);
    const [cx, cz] = d.at, m = ROOMS[a], on = d.side ? Math.sign((m.x0 + m.x1) / 2 - cx) : Math.sign((m.z0 + m.z1) / 2 - cz), off = d.side ? Math.abs(b.z - cz) : Math.abs(b.x - cx), deep = d.side ? Math.abs(b.x - cx) : Math.abs(b.z - cz);
    if (off > 1.2 && (off > 1.5 || deep > 0.7)) return this.round(b, d.side ? cx + on * 1.3 : cx, d.side ? cz : cz + on * 1.3);
    return deep > 1.6 ? this.round(b, d.side ? cx + on * 1.3 : cx, d.side ? cz : cz + on * 1.3) : [d.side ? cx - on * 1.3 : cx, d.side ? cz : cz - on * 1.3];
  }
  /** straight there, or first to the corner of the first thing in between */
  private round(b: { x: number; z: number }, x: number, z: number): [number, number] {
    const g = 0.42, hit = (s: Rect, ax: number, az: number, bx: number, bz: number) => { let t0 = 0, t1 = 1; for (const [p, q, lo, hi] of [[ax, bx - ax, s.x0 - g, s.x1 + g], [az, bz - az, s.z0 - g, s.z1 + g]]) { if (Math.abs(q) < 1e-6) { if (p <= lo || p >= hi) return -1; } else { const u = (lo - p) / q, v = (hi - p) / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } } return t0 < t1 ? t0 : -1; };
    let first: Rect | null = null, at = 2; for (const s of this.solids) { if (x > s.x0 - g && x < s.x1 + g && z > s.z0 - g && z < s.z1 + g) continue; const t = hit(s, b.x, b.z, x, z); if (t >= 0 && t < at) { at = t; first = s; } }
    if (!first) return [x, z]; const s = first, e = g + 0.3, len = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]), to: [number, number] = [x, z];
    // the shorter way round it, counted to the end (one corner or two): the choice stays the same all the way, so nobody dithers at a corner
    const cs = ([[s.x0 - e, s.z0 - e], [s.x1 + e, s.z0 - e], [s.x1 + e, s.z1 + e], [s.x0 - e, s.z1 + e]] as [number, number][]).map((p) => ({ p, ok: this.free(p[0], p[1]), on: hit(s, p[0], p[1], x, z) < 0 })); let best = to, least = 1e9;
    cs.forEach((c, i) => {
      const l = len([b.x, b.z], c.p); if (!c.ok || l < 0.25 || hit(s, b.x, b.z, c.p[0], c.p[1]) >= 0) return;
      let rest = c.on ? len(c.p, to) : 1e6; if (!c.on) for (const k of [1, 3]) { const n = cs[(i + k) % 4]; if (n.ok && n.on) rest = Math.min(rest, len(c.p, n.p) + len(n.p, to)); }
      if (l + rest < least) { least = l + rest; best = c.p; }
    });
    return best;
  }
  private arrive(c: Counter, there = false) {
    const i = c.line.length, bottle = c.def.item === 'bottle', gold = !there && this.untilGold <= 0; if (gold) this.untilGold = 45 + this.rnd() * 25;
    const g: Guest = { id: ++this.ids, x: there ? this.lineX(c, i) : c.def.x + c.def.dir * (9 + this.rnd() * 2), z: c.def.z, face: -c.def.dir * Math.PI / 2, want: gold ? 4 : 1 + Math.floor(this.rnd() * (bottle ? 2 : 3)), got: 0, state: 'line', look: Math.floor(this.rnd() * 1e6), tx: 0, tz: 0, moving: false, t: 0, via: [], spot: -1, gold };
    if (gold) this.events.push({ k: 'gold', x: g.x, z: g.z });
    c.line.push(g); this.guests.push(g);
  }
  private lineX(c: Counter, i: number) { return c.def.x + c.def.dir * (1.5 + i * GAP); }
  /** `stick`: your thumb, up to 1 long, in the floor's own directions */
  step(dt: number, stick: { x: number; z: number }) {
    this.time += dt; this.away = stick.x || stick.z ? 0 : this.away + dt; const you = this.you; this.walk(you, stick.x, stick.z, dt); this.hand -= dt;
    // the late crowd
    if (this.rush > 0) this.rush = Math.max(0, this.rush - dt); else if ((this.untilRush -= dt) <= 0) { this.untilRush = RUSH.every; this.rush = RUSH.secs; this.events.push({ k: 'rush', x: 0, z: 0 }); }
    if (this.save.done.length > 2) this.untilGold -= dt;
    for (const m of this.makers) if (m.stock < m.def.cap && (m.t += dt) >= m.def.every * (m.def.item === 'soda' ? this.pour : 1)) { m.t = 0; m.stock++; }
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
      if (c.stock < c.def.cap && near(b, c.def.x - c.def.dir, c.def.z, REACH + 0.2)) { const i = b.stack.lastIndexOf(c.def.item); if (i >= 0) { b.stack.splice(i, 1); c.stock++; this.hand = beat; this.events.push({ k: 'drop', x: c.def.x, z: c.def.z, item: c.def.item }); return; } }
      if (c.cash > 0 && near(b, c.def.mat[0], c.def.mat[1], 1.3)) this.collect(c, b);
    }
  }
  private collect(c: Counter, b: Body) { const n = c.cash; c.cash = 0; this.purse.add(n); this.earned += n;
    if (this.away < AWAY) { const h = this.save.home + n * share(this.save.done.length), w = Math.floor(h); this.save.home = h - w; if (w) { this.took += w; this.home(w); } } 
    this.events.push({ k: 'cash', x: c.def.mat[0], z: c.def.mat[1], tx: b.x, tz: b.z, n }); }
  private runCounter(c: Counter, dt: number) {
    if ((c.next -= dt) <= 0) { c.next = (this.rush > 0 ? 0.7 : 1.7 * this.crowd) + this.rnd() * 0.6; if (c.line.length < LINE && this.guests.length < CROWD) this.arrive(c); }
    const g = c.line[0]; if (!g || g.moving || (c.serve -= dt) > 0 || !c.stock) return;
    c.stock--; g.got++; c.serve = 0.22; this.events.push({ k: 'serve', x: c.def.x, z: c.def.z, tx: g.x, tz: g.z, item: c.def.item });
    if (g.got < g.want) return;
    const n = Math.round(g.want * PRICE[c.def.item] * this.price * (this.rush > 0 ? 1.5 : 1) * (g.gold ? 10 : 1)); c.cash += n; c.line.shift(); this.save.served++; this.events.push({ k: 'pay', x: g.x, z: g.z, tx: c.def.mat[0], tz: c.def.mat[1], n, id: g.gold ? 'gold' : undefined });
    // off they go: in by the way beside the counter to a free place in the room, or home
    const { dir, x, gate } = c.def, room = this.roomAt(x - dir, c.def.z), spots = gate === undefined ? [] : SPOTS.map((p, i) => ({ p, i })).filter(({ p, i }) => p.room === room && !this.taken.has(i) && (!p.from || this.save.done.includes(p.from))), to = spots[Math.floor(this.rnd() * spots.length)];
    if (to && this.guests.length < CROWD - 6) { g.state = 'party'; g.spot = to.i; this.taken.add(to.i); g.t = 16 + this.rnd() * 14; g.via = [[x + dir * 1.9, gate!], [x - dir * 1.2, gate!]]; g.tx = to.p.x; g.tz = to.p.z; }
    else { g.state = 'go'; g.via = [[g.x, g.z + (c.def.id === 'window' ? -1.5 : 1.3)]]; g.tx = g.x + dir * 10; g.tz = g.via[0][1]; }
  }
  private runGuest(g: Guest, dt: number) {
    if (g.state === 'line') { const c = this.counters.find((q) => q.line.includes(g)); if (!c) return; g.tx = this.lineX(c, c.line.indexOf(g)); g.tz = c.def.z; }
    const [ax, az] = g.via[0] ?? [g.tx, g.tz], [px, pz] = g.via.length ? [ax, az] : g.state === 'party' || (g.state === 'go' && this.inside(g.x, g.z, 0)) ? this.round(g, ax, az) : [ax, az];
    const dx = px - g.x, dz = pz - g.z, l = Math.hypot(dx, dz); g.moving = l > 0.08;
    if (!g.moving) {
      if (g.via.length) { g.via.shift(); return; }
      if (g.state === 'line') g.face = Math.sign(g.x) * -Math.PI / 2;
      if (g.state === 'party') { g.face = SPOTS[g.spot].face; if ((g.t -= dt) <= 0) { const c = COUNTERS.find((q) => q.gate !== undefined && this.roomAt(q.x - q.dir, q.z) === SPOTS[g.spot].room)!; this.taken.delete(g.spot); g.state = 'go'; g.via = [[c.x - c.dir * 1.2, c.gate!], [c.x + c.dir * 1.9, c.gate!]]; g.tx = c.x + c.dir * 11; g.tz = c.gate!; } }
      return;
    }
    const k = Math.min(l, 3.2 * dt); g.x += (dx / l) * k; g.z += (dz / l) * k; g.face = Math.atan2(dx, dz);
  }
  private runHelper(h: Helper, dt: number) {
    h.t -= dt; let tx = h.x, tz = h.z;
    if (h.job === 'cash') { const c = this.counters.filter((q) => !this.helpers.some((o) => o !== h && o.job === 'cash' && o.cleaner === q.def.id)).reduce((a, b) => (b.cash > a.cash ? b : a)); if (c.cash > 0 && (c.cash > 20 || !this.helpers.some((q) => q !== h && q.cleaner === c.def.id))) { h.cleaner = c.def.id; [tx, tz] = c.def.mat; if (near(h, tx, tz, 0.6)) { this.collect(c, h); tx = h.x; tz = h.z; } } }
    else {
      const m = this.makers.find((q) => q.def.id === h.from)!, c = this.counters.find((q) => q.def.id === h.to); if (!m || !c) return;
      if (h.job === 'load') { tx = m.def.x + 0.5; tz = m.def.z + 0.75; if (near(h, tx, tz, 0.45)) { if (h.stack.length >= h.cap) h.job = 'carry'; else if (h.t <= 0 && m.stock > 0) { m.stock--; h.stack.push(m.def.item); h.t = 0.28; } tx = h.x; tz = h.z; } }
      else { tx = c.def.x - c.def.dir * 1.1; tz = c.def.z - 0.6; if (near(h, tx, tz, 0.45)) { if (!h.stack.length) h.job = 'load'; else if (h.t <= 0 && c.stock < c.def.cap) { h.stack.pop(); c.stock++; h.t = 0.2; } tx = h.x; tz = h.z; } }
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
