// One room (PROJECT_OC_MULTIPLAYER.md, slice 1): who is in it, where, in which seat; what each may see; what a line
// says once filtered. Plain TypeScript with no Cloudflare in it: worker.ts hands it sockets and a clock. Everything a
// changed client could lie about is decided here: the cap, speed and bounds, seats, the filter, rate limits, blocks.
import { sanitise, mask, blockedWhy, RateLimit } from '../../../src/net/filter';
import { crowdTarget } from '../../../src/onfoot/venues/sportsbar/steady';
import { ANIMS, EMOTES, FILTER_FLOOR, TEXT_RADIUS_FOOT, type Anim, type ByeWhy, type ClientMsg, type RoomPlayer, type ServerMsg } from '../../../src/net/roomProtocol';

/** the venue as the server knows it (tools/rooms-export-venue.mjs writes it from the built page) */
export interface VenueData {
  cell: number; x0: number; z0: number; nx: number; nz: number;
  /** where you may stand at all, one bit a cell, row by row (base64) */
  region: string;
  seats: { id: number; x: number; z: number; ax: number; az: number }[];
  /** places the page itself may put you in one step (where you start, the door you are shown out of, your car) */
  anchors: { x: number; z: number }[];
  /** the fastest the page lets you move, m/s */
  jog: number;
}
export interface Conn { send(text: string): void; close(why: ByeWhy): void }
export interface Who { uid: string; sid: string; handle: string; ch: string; muted: boolean }
/** blocks as the database holds them: `blocker` hid `blocked` (the room hides each from the other) */
export interface BlockRow { ref: string; blocker: string; blocked: string; handle: string }
export interface RoomStore {
  block(blocker: string, blocked: string, handle: string): Promise<BlockRow | null>;
  unblock(blocker: string, ref: string): Promise<BlockRow | null>;
  /** files a report with the room's own copy of the lines; true when the target is now muted (three reporters in a day) */
  report(r: { reporter: string; target: string; targetHandle: string; room: string; why: string; lines: { t: number; text: string }[] }): Promise<boolean>;
}

const SPEED_MARGIN = 1.25;       // the page's top speed plus 25 %
const BUDGET_S = 2;              // distance saved up while still: at most this many seconds' worth
const SLACK_M = 0.3;
const SEAT_REACH_M = 2.5;
const ANCHOR_M = 2.5;
const STATE_DROP = 15, STATE_CLOSE = 30;   // messages a second: dropped past the first, the link closed at the second
const STRIKES = 5, STRIKE_MS = 60_000;
const SILENT_MS = 15_000;
const LINES_KEPT = 20, LINES_MS = 5 * 60_000;
const REPORT_GAP_MS = 10_000;
const MAX_MSG = 512;

interface P extends RoomPlayer {
  uid: string; conn: Conn; level: number; muted: boolean;
  placed: boolean; lastMove: number; budget: number; strikes: number[];
  heard: number; winAt: number; winN: number;
  text: RateLimit; emoteAt: number; reportAt: number;
  lines: { t: number; text: string }[];
  dirty: boolean;
}

export class Room {
  private ps = new Map<string, P>();            // by sid
  private byUid = new Map<string, P>();
  private seatOf = new Map<number, string>();   // seat id -> sid
  private pairs = new Set<string>();            // 'blocker>blocked' (account ids)
  private mine = new Map<string, BlockRow[]>(); // each account's own blocks, for its list
  private region: Uint8Array;
  private seats = new Map<number, VenueData['seats'][number]>();
  /** counts for the tests and the health page: nothing about any player */
  stats = { joins: 0, refusedFull: 0, fixes: 0, textsIn: 0, textsOut: 0, textsBlocked: 0, hiddenByBlock: 0, dropped: 0, reports: 0 };

  constructor(readonly name: string, readonly cap: number, private V: VenueData, private now: () => number, private store: RoomStore) {
    const bin = atob(V.region); this.region = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) this.region[i] = bin.charCodeAt(i);
    for (const s of V.seats) this.seats.set(s.id, s);
  }
  get size() { return this.ps.size; }

  // ------------------------------------------------------------------------------------------- joining and leaving
  /** a ticket was good: let them in, or say why not. `blocks`: every block row either side of this account */
  join(conn: Conn, who: Who, blocks: BlockRow[]): boolean {
    const old = this.byUid.get(who.uid);
    if (old) { this.drop(old, 'replaced'); }
    if (this.ps.size >= this.cap) { this.stats.refusedFull++; this.sendTo(conn, { k: 'bye', why: 'full' }); conn.close('full'); return false; }
    for (const b of blocks) this.pairs.add(b.blocker + '>' + b.blocked);
    this.mine.set(who.uid, blocks.filter((b) => b.blocker === who.uid));
    const a = this.V.anchors[0] ?? { x: 0, z: 0 }, t = this.now();
    const p: P = {
      sid: who.sid, uid: who.uid, handle: who.handle, ch: who.ch, conn, x: a.x, z: a.z, h: 0, a: 'idle', seat: null, level: 6, muted: who.muted,
      placed: false, lastMove: t, budget: 0, strikes: [], heard: t, winAt: t, winN: 0,
      text: new RateLimit(this.now), emoteAt: 0, reportAt: -1e12, lines: [], dirty: false,
    };
    this.ps.set(p.sid, p); this.byUid.set(p.uid, p); this.stats.joins++;
    const n = this.ps.size;
    this.send(p, { k: 'hi', sid: p.sid, room: this.name, cap: this.cap, players: n, guests: crowdTarget(n), t, list: this.visibleTo(p).map(pub), blocked: this.listOf(p.uid), muted: p.muted });
    for (const o of this.ps.values()) if (o !== p) { if (!this.hidden(o, p)) this.send(o, { k: 'in', p: pub(p) }); this.send(o, { k: 'room', players: n, guests: crowdTarget(n) }); }
    return true;
  }
  leave(sid: string) { const p = this.ps.get(sid); if (p) this.remove(p); }
  private drop(p: P, why: ByeWhy) { this.send(p, { k: 'bye', why }); try { p.conn.close(why); } catch { /* gone already */ } this.remove(p); }
  private remove(p: P) {
    if (!this.ps.delete(p.sid)) return;
    if (this.byUid.get(p.uid) === p) this.byUid.delete(p.uid);
    if (p.seat !== null && this.seatOf.get(p.seat) === p.sid) this.seatOf.delete(p.seat);
    const n = this.ps.size;
    for (const o of this.ps.values()) { if (!this.hidden(o, p)) this.send(o, { k: 'out', sid: p.sid }); this.send(o, { k: 'room', players: n, guests: crowdTarget(n) }); }
  }

  // ------------------------------------------------------------------------------------------- who sees whom
  private hidden(a: P, b: P) { return this.pairs.has(a.uid + '>' + b.uid) || this.pairs.has(b.uid + '>' + a.uid); }
  private visibleTo(p: P) { const out: P[] = []; for (const o of this.ps.values()) if (o !== p && !this.hidden(o, p)) out.push(o); return out; }
  private listOf(uid: string) { return (this.mine.get(uid) ?? []).map((b) => ({ ref: b.ref, handle: b.handle })); }

  // ------------------------------------------------------------------------------------------- messages
  message(sid: string, raw: string) {
    const p = this.ps.get(sid); if (!p) return;
    const t = this.now(); p.heard = t;
    if (typeof raw !== 'string' || raw.length > MAX_MSG) { this.stats.dropped++; return; }
    let m: ClientMsg; try { m = JSON.parse(raw) as ClientMsg; } catch { this.stats.dropped++; return; }
    if (!m || typeof m !== 'object') return;
    switch (m.k) {
      case 's': return this.onState(p, m, t);
      case 't': return this.onText(p, m);
      case 'e': if (EMOTES.includes(m.e) && t - p.emoteAt >= 1000) { p.emoteAt = t; for (const o of this.visibleTo(p)) this.send(o, { k: 'e', sid: p.sid, e: m.e }); } return;
      case 'lvl': if (Number.isFinite(m.level)) p.level = Math.min(10, Math.max(1, Math.round(m.level))); return;
      case 'b': return void this.onBlock(p, String(m.sid));
      case 'ub': return void this.onUnblock(p, String(m.ref));
      case 'r': return void this.onReport(p, String(m.sid), String(m.why ?? '').slice(0, 40), t);
      case 'p': return this.send(p, { k: 'p', c: Number(m.c) || 0, t });
    }
  }

  private onState(p: P, m: Extract<ClientMsg, { k: 's' }>, t: number) {
    if (t - p.winAt >= 1000) { p.winAt = t; p.winN = 0; }
    p.winN++;
    if (p.winN > STATE_CLOSE) return this.drop(p, 'flood');
    if (p.winN > STATE_DROP) { this.stats.dropped++; return; }
    if (![m.x, m.z, m.h].every(Number.isFinite) || !ANIMS.includes(m.a)) return;
    const seat = m.seat === null || m.seat === undefined ? null : Number(m.seat);
    const x = Math.round(m.x * 100) / 100, z = Math.round(m.z * 100) / 100, h = Math.round(m.h * 1000) / 1000;
    const dt = Math.max(0, (t - p.lastMove) / 1000), vmax = this.V.jog * SPEED_MARGIN;
    p.budget = Math.min(vmax * BUDGET_S, p.budget + vmax * dt); p.lastMove = t;

    if (seat !== p.seat) {
      if (seat === null) {                                   // standing up: to within reach of the seat left
        const s = this.seats.get(p.seat!)!;
        if (!this.inRegion(x, z) || Math.min(Math.hypot(x - s.x, z - s.z), Math.hypot(x - s.ax, z - s.az)) > SEAT_REACH_M) return this.fix(p, 'seat');
        this.seatOf.delete(p.seat!); p.seat = null; this.set(p, x, z, h, m.a === 'sit' ? 'idle' : m.a); p.budget = 0;
        return;
      }
      const s = this.seats.get(seat), holder = s ? this.seatOf.get(seat) : undefined;
      if (!s || (holder && holder !== p.sid) || Math.min(Math.hypot(p.x - s.x, p.z - s.z), Math.hypot(p.x - s.ax, p.z - s.az)) > SEAT_REACH_M || !p.placed) return this.fix(p, 'seat');
      if (p.seat !== null) this.seatOf.delete(p.seat);
      this.seatOf.set(seat, p.sid); p.seat = seat; this.set(p, s.x, s.z, h, 'sit');
      return;
    }
    if (p.seat !== null) { if (h !== p.h) this.set(p, p.x, p.z, h, 'sit'); return; }   // seated: only the head turns
    if (!this.inRegion(x, z)) return this.fix(p, 'bounds');
    if (!p.placed) { p.placed = true; p.budget = 0; this.set(p, x, z, h, m.a === 'sit' ? 'idle' : m.a); return; }
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > p.budget + SLACK_M) {
      if (!this.V.anchors.some((a) => Math.hypot(x - a.x, z - a.z) <= ANCHOR_M)) return this.fix(p, 'speed');
      p.budget = 0;                                          // the page's own one-step moves (shown out at closing, to your car)
    } else p.budget = Math.max(0, p.budget - d);
    this.set(p, x, z, h, m.a === 'sit' ? 'idle' : m.a);
  }
  private set(p: P, x: number, z: number, h: number, a: Anim) { if (p.x !== x || p.z !== z || p.h !== h || p.a !== a) p.dirty = true; p.x = x; p.z = z; p.h = h; p.a = a; p.dirty = true; }
  /** a refused move: the player is told where they really are; five in a minute closes the link */
  private fix(p: P, why: 'speed' | 'bounds' | 'seat') {
    this.stats.fixes++;
    const t = this.now(); p.strikes = p.strikes.filter((s) => t - s < STRIKE_MS); p.strikes.push(t);
    if (p.strikes.length >= STRIKES) return this.drop(p, 'moves');
    this.send(p, { k: 'fix', x: p.x, z: p.z, h: p.h, seat: p.seat, why });
  }
  private inRegion(x: number, z: number) {
    const V = this.V, i0 = Math.floor((x - V.x0) / V.cell), j0 = Math.floor((z - V.z0) / V.cell);
    // (a cell's width of tolerance: the page lets a body's centre sit on the edge cells)
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      if (i < 0 || j < 0 || i >= V.nx || j >= V.nz) continue;
      const k = j * V.nx + i; if (this.region[k >> 3] & (1 << (k & 7))) return true;
    }
    return false;
  }

  private onText(p: P, m: Extract<ClientMsg, { k: 't' }>) {
    const id = String(m.id ?? '').slice(0, 24);
    this.stats.textsIn++;
    if (p.muted) return this.send(p, { k: 'no', id, why: 'muted' });
    const s = sanitise(String(m.text ?? ''));              // the server's own pass: a client that skipped it gains nothing
    if (!s.text) return;
    if (s.blocked) { this.stats.textsBlocked++; return this.send(p, { k: 'no', id, why: 'blocked' }); }
    const wait = p.text.take();
    if (wait > 0) return this.send(p, { k: 'no', id, why: 'rate', wait });
    const t = this.now();
    p.lines.push({ t, text: s.text }); while (p.lines.length > LINES_KEPT || (p.lines.length && t - p.lines[0].t > LINES_MS)) p.lines.shift();
    this.send(p, { k: 't', id, from: p.sid, handle: p.handle, text: mask(s.text, Math.max(FILTER_FLOOR, p.level)) });
    for (const o of this.ps.values()) {
      if (o === p) continue;
      if (this.hidden(o, p)) { this.stats.hiddenByBlock++; continue; }
      if (Math.hypot(o.x - p.x, o.z - p.z) > TEXT_RADIUS_FOOT) continue;
      this.stats.textsOut++;
      this.send(o, { k: 't', id, from: p.sid, handle: p.handle, text: mask(s.text, Math.max(FILTER_FLOOR, o.level)) });
    }
  }

  private async onBlock(p: P, sid: string) {
    const o = this.ps.get(sid); if (!o || o === p) return;
    const was = this.hidden(p, o);
    this.pairs.add(p.uid + '>' + o.uid);                   // at once, before the database answers
    if (!was) { this.send(p, { k: 'out', sid: o.sid }); this.send(o, { k: 'out', sid: p.sid }); }
    const row = (await this.store.block(p.uid, o.uid, o.handle).catch(() => null)) ?? { ref: 'm:' + o.uid.slice(0, 8) + ':' + this.now().toString(36), blocker: p.uid, blocked: o.uid, handle: o.handle };
    const list = this.mine.get(p.uid) ?? []; if (!list.some((b) => b.blocked === o.uid)) list.push(row); this.mine.set(p.uid, list);
    this.send(p, { k: 'blocked', list: this.listOf(p.uid) });
  }
  private async onUnblock(p: P, ref: string) {
    const list = this.mine.get(p.uid) ?? [], row = list.find((b) => b.ref === ref); if (!row) return;
    this.mine.set(p.uid, list.filter((b) => b !== row));
    this.pairs.delete(p.uid + '>' + row.blocked);
    await this.store.unblock(p.uid, ref).catch(() => null);
    this.send(p, { k: 'blocked', list: this.listOf(p.uid) });
    const o = this.byUid.get(row.blocked);
    if (o && this.ps.has(p.sid) && !this.hidden(p, o)) { this.send(p, { k: 'in', p: pub(o) }); this.send(o, { k: 'in', p: pub(p) }); }
  }
  private async onReport(p: P, sid: string, why: string, t: number) {
    const o = this.ps.get(sid); if (!o || o === p || t - p.reportAt < REPORT_GAP_MS) return;
    p.reportAt = t; this.stats.reports++;
    const lines = o.lines.filter((l) => t - l.t <= LINES_MS).map((l) => ({ t: l.t, text: l.text }));
    const muted = await this.store.report({ reporter: p.uid, target: o.uid, targetHandle: o.handle, room: this.name, why, lines }).catch(() => false);
    this.send(p, { k: 'ok', what: 'report' });
    if (muted && !o.muted) { o.muted = true; this.send(o, { k: 'muted', on: true }); }
  }

  // ------------------------------------------------------------------------------------------- the 10 Hz update
  tick() {
    const t = this.now();
    for (const p of [...this.ps.values()]) if (t - p.heard > SILENT_MS) this.drop(p, 'silent');
    const moved: P[] = []; for (const p of this.ps.values()) if (p.dirty) moved.push(p);
    if (!moved.length) return;
    const noBlocks = this.pairs.size === 0;
    const all = noBlocks ? moved.map(row) : null;
    for (const o of this.ps.values()) {
      const ps = all ? all.filter((r) => r[0] !== o.sid) : moved.filter((p) => p !== o && !this.hidden(o, p)).map(row);
      if (ps.length) this.send(o, { k: 'u', t, ps });
    }
    for (const p of moved) p.dirty = false;
  }
  private send(p: P, m: ServerMsg) { this.sendTo(p.conn, m); }
  private sendTo(c: Conn, m: ServerMsg) { try { c.send(JSON.stringify(m)); } catch { /* a closing socket */ } }
}
const pub = (p: P): RoomPlayer => ({ sid: p.sid, handle: p.handle, ch: p.ch, x: p.x, z: p.z, h: p.h, a: p.a, seat: p.seat });
const row = (p: P): [string, number, number, number, Anim, number | null] => [p.sid, p.x, p.z, p.h, p.a, p.seat];
export { blockedWhy };
