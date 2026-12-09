// The online link (live rooms, slice 1: PROJECT_OC_MULTIPLAYER.md; owner, 2026-12-09 "Approve all"): ChatTransport
// over one WebSocket to the room server (server/rooms/). It drops in where LocalTransport stands. What it adds behind
// the same interface: a ticket from the player's sign-in, and a server that decides: the cap, positions (speed, bounds,
// seats), which lines arrive and what they say once filtered, and blocks in both directions.
//
// Nothing here runs unless a build names a room server (VITE_ROOMS_URL) and the player joins a room. The default
// builds name none, so they open no connection.
import { ChatTransport, TransportEvents, Presence, TextLine, Signal, BlockNote } from './transport';
import { BYE_TEXT, JOIN_TEXT, STATE_HZ, STILL_HZ, type ByeWhy, type ClientMsg, type Emote, type JoinReply, type RoomPlayer, type ServerMsg } from './roomProtocol';

/** what the room tells the page beyond ChatTransport's events */
export interface RoomEvents {
  room: (r: { players: number; guests: number; cap: number }) => void;
  /** the server moved you back (a refused move or seat) */
  correction: (f: { x: number; z: number; h: number; seat: number | null; why: string }) => void;
  /** the link closed: the words to show */
  closed: (why: string) => void;
  emote: (sid: string, e: Emote) => void;
  blocked: (list: { ref: string; handle: string }[]) => void;
  muted: (on: boolean) => void;
  /** your own line was not sent */
  refused: (r: { id: string; why: 'blocked' | 'rate' | 'muted'; wait?: number }) => void;
  reported: () => void;
}
export interface JoinOptions { token: string; venue: string; code: string; handle: string; ch: string }

const toPresence = (p: RoomPlayer, t: number): Presence => ({ id: p.sid, handle: p.handle, x: p.x, y: 0, z: p.z, h: p.h, v: 0, car: '', mode: 'other', voice: false, talking: false, t, kind: 'foot', ch: p.ch, seat: p.seat, anim: p.a });

export class OnlineTransport implements ChatTransport {
  readonly kind = 'online' as const;
  id = '';
  problem = '';
  room = ''; cap = 0; players = 0; guests = 0;
  muted = false;
  blockedList: { ref: string; handle: string }[] = [];
  /** the room's clock minus this page's, from the last message that carried one (ms) */
  clockOffset = 0;
  sent = 0; received = 0;
  private ws: WebSocket | null = null;
  private me: (() => Presence) | null = null;
  private timer = 0;
  private last = { x: NaN, z: NaN, h: NaN, a: '', seat: -2 as number | null, at: 0 };
  private seen = new Map<string, RoomPlayer>();
  private fns: { [K in keyof TransportEvents]: Set<TransportEvents[K]> } = { presence: new Set(), leave: new Set(), text: new Set(), signal: new Set(), block: new Set() };
  private rfns: { [K in keyof RoomEvents]: Set<RoomEvents[K]> } = { room: new Set(), correction: new Set(), closed: new Set(), emote: new Set(), blocked: new Set(), muted: new Set(), refused: new Set(), reported: new Set() };
  private bye: ByeWhy | '' = '';
  private left = false;

  constructor(private url: string, private now: () => number = () => performance.now()) {
    this.url = url.replace(/\/+$/, '');
    if (!/^https:\/\//.test(this.url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(this.url)) this.problem = 'No room server is set for this build.';
    else if (typeof WebSocket !== 'function') this.problem = 'This browser cannot open a live link.';
  }

  /** ask for a ticket with the player's sign-in, open the link and wait for the room's hello. '' when in, else why not */
  async open(o: JoinOptions): Promise<string> {
    if (this.problem) return this.problem;
    let reply: JoinReply;
    try {
      const r = await fetch(this.url + '/join', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + o.token }, body: JSON.stringify({ venue: o.venue, code: o.code, handle: o.handle, ch: o.ch }) });
      reply = (await r.json()) as JoinReply;
    } catch { return JOIN_TEXT.server; }
    if (!reply.ok) return JOIN_TEXT[reply.why] ?? JOIN_TEXT.server;
    return new Promise<string>((done) => {
      let settled = false; const end = (why: string) => { if (!settled) { settled = true; clearTimeout(to); done(why); } };
      const to = setTimeout(() => { end(JOIN_TEXT.server); try { this.ws?.close(); } catch { /* never opened */ } }, 15000);
      let ws: WebSocket;
      try { ws = new WebSocket(reply.ws + '?t=' + encodeURIComponent(reply.ticket)); } catch { return end(JOIN_TEXT.server); }
      this.ws = ws; this.left = false; this.bye = '';
      ws.onmessage = (e) => { if (typeof e.data !== 'string') return; let m: ServerMsg; try { m = JSON.parse(e.data) as ServerMsg; } catch { return; } this.received++; if (m.k === 'hi') { this.onHi(m); end(''); } else if (m.k === 'bye' && !settled) { this.bye = m.why; end(BYE_TEXT[m.why] ?? JOIN_TEXT.server); } else this.onMsg(m); };
      ws.onerror = () => end(JOIN_TEXT.server);
      ws.onclose = () => { end(this.bye ? BYE_TEXT[this.bye] : JOIN_TEXT.server); this.onClose(); };
    });
  }

  // ------------------------------------------------------------------------------------------- ChatTransport
  join(_room: string, me: () => Presence) {
    this.me = me;
    clearInterval(this.timer);
    this.timer = window.setInterval(this.tick, 1000 / STATE_HZ);
    addEventListener('pagehide', this.onHide);
    this.tick();
  }
  leave() {
    this.left = true;
    clearInterval(this.timer); this.timer = 0; this.me = null;
    removeEventListener('pagehide', this.onHide);
    try { this.ws?.close(1000); } catch { /* closed */ }
    this.ws = null;
    for (const id of [...this.seen.keys()]) { this.seen.delete(id); this.emit('leave', id); }
  }
  sendText(m: TextLine) { this.post({ k: 't', id: m.id, text: m.text }); }
  /** voice signalling: slice 3 (an SFU). Nothing is sent */
  signal(_s: Signal) { /* not in slice 1 */ }
  block(b: BlockNote) { if (b.on) this.post({ k: 'b', sid: b.to }); }
  peers(): Presence[] { const t = this.now(); return [...this.seen.values()].map((p) => toPresence(p, t)); }
  on<K extends keyof TransportEvents>(ev: K, fn: TransportEvents[K]): () => void { (this.fns[ev] as Set<TransportEvents[K]>).add(fn); return () => { (this.fns[ev] as Set<TransportEvents[K]>).delete(fn); }; }

  // ------------------------------------------------------------------------------------------- the room's extras
  onRoom<K extends keyof RoomEvents>(ev: K, fn: RoomEvents[K]): () => void { (this.rfns[ev] as Set<RoomEvents[K]>).add(fn); return () => { (this.rfns[ev] as Set<RoomEvents[K]>).delete(fn); }; }
  others(): RoomPlayer[] { return [...this.seen.values()]; }
  unblock(ref: string) { this.post({ k: 'ub', ref }); }
  report(sid: string, why: string) { this.post({ k: 'r', sid, why }); }
  emote(e: Emote) { this.post({ k: 'e', e }); }
  level(n: number) { this.post({ k: 'lvl', level: n }); }
  get connected() { return !!this.ws && this.ws.readyState === 1; }

  private emit<K extends keyof TransportEvents>(ev: K, ...a: Parameters<TransportEvents[K]>) { for (const f of this.fns[ev]) (f as (...x: Parameters<TransportEvents[K]>) => void)(...a); }
  private remit<K extends keyof RoomEvents>(ev: K, ...a: Parameters<RoomEvents[K]>) { for (const f of this.rfns[ev]) (f as (...x: Parameters<RoomEvents[K]>) => void)(...a); }
  private post(m: ClientMsg) { if (!this.ws || this.ws.readyState !== 1) return; try { this.ws.send(JSON.stringify(m)); this.sent++; } catch { /* closing */ } }
  private onHide = () => { try { this.ws?.close(1000); } catch { /* closed */ } };
  /** my state: every tick while it changes, once a second while it does not (the room's heartbeat) */
  private tick = () => {
    if (!this.me) return;
    const p = this.me(), L = this.last, t = this.now(), seat = p.seat ?? null, a = p.anim ?? 'idle';
    const same = Math.abs(p.x - L.x) < 0.005 && Math.abs(p.z - L.z) < 0.005 && Math.abs(p.h - L.h) < 0.01 && a === L.a && seat === L.seat;
    if (same && t - L.at < 1000 / STILL_HZ) return;
    L.x = p.x; L.z = p.z; L.h = p.h; L.a = a; L.seat = seat; L.at = t;
    this.post({ k: 's', x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: +p.h.toFixed(3), a, seat });
  };
  /** the next state goes out at once (after a correction, so the room and the page agree again) */
  resend() { this.last.at = 0; this.last.x = NaN; }
  private onHi(m: Extract<ServerMsg, { k: 'hi' }>) {
    this.id = m.sid; this.room = m.room; this.cap = m.cap; this.players = m.players; this.guests = m.guests; this.muted = m.muted; this.blockedList = m.blocked;
    this.clockOffset = m.t - Date.now();
    const t = this.now();
    for (const p of m.list) { this.seen.set(p.sid, p); this.emit('presence', toPresence(p, t)); }
    this.remit('room', { players: m.players, guests: m.guests, cap: m.cap });
  }
  private onMsg(m: ServerMsg) {
    const t = this.now();
    switch (m.k) {
      case 'u':
        this.clockOffset = m.t - Date.now();
        for (const [sid, x, z, h, a, seat] of m.ps) { const p = this.seen.get(sid); if (!p) continue; p.x = x; p.z = z; p.h = h; p.a = a; p.seat = seat; this.emit('presence', toPresence(p, t)); }
        return;
      case 'in': this.seen.set(m.p.sid, m.p); this.emit('presence', toPresence(m.p, t)); return;
      case 'out': if (this.seen.delete(m.sid)) this.emit('leave', m.sid); return;
      case 'room': this.players = m.players; this.guests = m.guests; this.remit('room', { players: m.players, guests: m.guests, cap: this.cap }); return;
      case 't': { const p = m.from === this.id ? null : this.seen.get(m.from); this.emit('text', { id: m.id, from: m.from, handle: m.handle, text: m.text, at: { x: p?.x ?? 0, y: 0, z: p?.z ?? 0 }, t }); return; }
      case 'no': this.remit('refused', { id: m.id, why: m.why, wait: m.wait }); return;
      case 'e': this.remit('emote', m.sid, m.e); return;
      case 'fix': this.remit('correction', m); this.resend(); return;
      case 'blocked': this.blockedList = m.list; this.remit('blocked', m.list); return;
      case 'ok': this.remit('reported'); return;
      case 'muted': this.muted = m.on; this.remit('muted', m.on); return;
      case 'bye': this.bye = m.why; return;
      case 'p': return;
    }
  }
  private onClose() {
    clearInterval(this.timer); this.timer = 0;
    const was = !!this.id;
    for (const id of [...this.seen.keys()]) { this.seen.delete(id); this.emit('leave', id); }
    this.ws = null;
    if (was && !this.left) this.remit('closed', this.bye ? BYE_TEXT[this.bye] : 'The link to the room dropped.');
  }
}
