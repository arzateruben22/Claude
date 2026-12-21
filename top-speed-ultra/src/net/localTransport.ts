// The stand-in link for proximity chat step 1: tabs of the same page on ONE device, through a BroadcastChannel (or,
// where a page has no BroadcastChannel, the `storage` event of localStorage). Nothing leaves the browser: no server, no
// network request. Each tab is a player with a random session id (transport.ts sessionId), kept in memory only.
//
// The car-only rooms enforce the same packet shape, rate and movement checks
// as the Realtime client. Local tabs cannot establish account identity or
// enforce a server-wide ban. Keep loopback restricted to the test harness.

import { ChatTransport, TransportEvents, Presence, TextLine, Signal, BlockNote, PRESENCE_HZ, DROP_MS, sessionId } from './transport';

import { DriveGate, exactFields, readDrive, validDriver, validRoom } from './driveProtocol';

// Presence rooms carry no text or signalling. Check the envelope before the
// tab bus retains a single value or hands it to any observer.
function validCarWire(w: Wire, from: string, gate?: DriveGate, at = 0) {
  if (!w || !validDriver(from)) return false;
  if (w.k === 'pres') return exactFields(w, ['k', 'p']) && !!(gate ? gate.accept(w.p, from, at) : readDrive(w.p, from));
  if (w.k === 'bye') return exactFields(w, ['k', 'from']) && w.from === from;
  return w.k === 'block' && exactFields(w, ['k', 'b']) && exactFields(w.b, ['from', 'to', 'on']) &&
    w.b.from === from && validDriver(w.b.to) && typeof w.b.on === 'boolean';
}

const CHANNEL = 'tsu.chat.v1';     // + ':' + room
const BUS_KEY = 'tsu.chat.bus';    // the storage fallback's one key (each write carries a nonce, so every write is an event)

type Wire =
  | { k: 'pres'; p: Presence }
  | { k: 'bye'; from: string }
  | { k: 'text'; m: TextLine }
  | { k: 'sig'; s: Signal }
  | { k: 'block'; b: BlockNote };
interface Envelope { v: 1; room: string; from: string; w: Wire; n?: number }

export class LocalTransport implements ChatTransport {
  readonly kind = 'local' as const;
  readonly id = sessionId();
  problem = '';
  /** which link this page uses: 'broadcast' (BroadcastChannel), 'storage' (the fallback) or 'none' */
  readonly via: 'broadcast' | 'storage' | 'none';
  private bc: BroadcastChannel | null = null;
  private room = '';
  private me: (() => Presence) | null = null;
  private timer = 0;
  private gate = new DriveGate();
  private seen = new Map<string, { p: Presence; at: number }>();
  private fns: { [K in keyof TransportEvents]: Set<TransportEvents[K]> } = { presence: new Set(), leave: new Set(), text: new Set(), signal: new Set(), block: new Set() };
  private nonce = 0;
  sent = 0; received = 0;          // message counts (the test hook reads them)

  constructor(private now: () => number = () => performance.now()) {
    // (the channel opens here, so constructing the transport is what "chat on" costs; nothing constructs it while chat is off)
    let via: LocalTransport['via'] = 'none';
    try {
      if (typeof BroadcastChannel === 'function') { this.bc = new BroadcastChannel(CHANNEL); via = 'broadcast'; }
    } catch { this.bc = null; }
    if (!this.bc) {
      try { localStorage.setItem(BUS_KEY + '.probe', '1'); localStorage.removeItem(BUS_KEY + '.probe'); via = 'storage'; } catch { via = 'none'; }
    }
    this.via = via;
    if (via === 'broadcast') this.bc!.onmessage = (e) => this.onWire(e.data as Envelope);
    else if (via === 'storage') addEventListener('storage', this.onStorage);
    else this.problem = 'This page cannot reach other tabs (no BroadcastChannel and no storage here), so the test link cannot run.';
  }

  join(room: string, me: () => Presence) {
    this.leave();
    this.room = room; this.me = me;
    addEventListener('pagehide', this.onHide);
    this.timer = window.setInterval(this.tick, 1000 / PRESENCE_HZ);
    this.tick();
  }
  leave() {
    if (!this.room) return;
    this.post({ k: 'bye', from: this.id });
    clearInterval(this.timer); this.timer = 0;
    removeEventListener('pagehide', this.onHide);
    for (const id of [...this.seen.keys()]) this.drop(id);
    this.gate.clear(); this.room = ''; this.me = null;
  }
  /** leave and close the channel for good */
  close() {
    this.leave();
    if (this.bc) { this.bc.onmessage = null; this.bc.close(); this.bc = null; }
    removeEventListener('storage', this.onStorage);
  }
  sendText(m: TextLine) { this.post({ k: 'text', m }); }
  signal(s: Signal) { this.post({ k: 'sig', s }); }
  block(b: BlockNote) { this.post({ k: 'block', b }); }
  peers(): Presence[] { const out: Presence[] = []; for (const v of this.seen.values()) out.push(v.p); return out; }
  on<K extends keyof TransportEvents>(ev: K, fn: TransportEvents[K]): () => void {
    (this.fns[ev] as Set<TransportEvents[K]>).add(fn);
    return () => { (this.fns[ev] as Set<TransportEvents[K]>).delete(fn); };
  }

  private emit<K extends keyof TransportEvents>(ev: K, ...a: Parameters<TransportEvents[K]>) {
    for (const f of this.fns[ev]) (f as (...x: Parameters<TransportEvents[K]>) => void)(...a);
  }
  private tick = () => {
    if (this.me) this.post({ k: 'pres', p: this.me() });
    const t = this.now();
    for (const [id, v] of this.seen) if (t - v.at > DROP_MS) this.drop(id);
  };
  private drop(id: string) { this.gate.leave(id); if (this.seen.delete(id)) this.emit('leave', id); }
  private onHide = () => { this.post({ k: 'bye', from: this.id }); };
  private post(w: Wire) {
    if (!this.room || (validRoom(this.room) && !validCarWire(w, this.id))) return;
    const env: Envelope = { v: 1, room: this.room, from: this.id, w };
    try {
      if (this.bc) this.bc.postMessage(env);
      else if (this.via === 'storage') localStorage.setItem(BUS_KEY, JSON.stringify({ ...env, n: ++this.nonce }));
      this.sent++;
    } catch { /* a full or closed bus: this message is lost, as a dropped packet would be */ }
  }
  private onStorage = (e: StorageEvent) => {
    if (e.key !== BUS_KEY || !e.newValue || (validRoom(this.room) && e.newValue.length > 768)) return;
    try { this.onWire(JSON.parse(e.newValue) as Envelope); } catch { /* not ours */ }
  };
  private onWire(env: Envelope) {
    if (!env || env.v !== 1 || env.room !== this.room || env.from === this.id || !this.room) return;
    const w = env.w;
    if (!w) return;
    if (validRoom(this.room)) {
      const keys = ['v', 'room', 'from', 'w'];
      if (env.n !== undefined && Number.isSafeInteger(env.n)) keys.push('n');
      if (!exactFields(env, keys) || !validCarWire(w, env.from, this.gate, this.now())) return;
    }
    this.received++;
    switch (w.k) {
      case 'pres': {
        if (!w.p || w.p.id !== env.from) return;
        this.seen.set(w.p.id, { p: w.p, at: this.now() });
        this.emit('presence', w.p);
        return;
      }
      case 'bye': this.drop(env.from); return;
      case 'text': if (w.m && w.m.from === env.from) this.emit('text', w.m); return;
      case 'sig': if (w.s && w.s.from === env.from && w.s.to === this.id) this.emit('signal', w.s); return;
      case 'block': if (w.b && w.b.from === env.from && w.b.to === this.id) this.emit('block', w.b); return;
    }
  }
}
