// Optional, car-only Supabase Realtime transport. Only the authenticated server
// can write to these private inboxes. No SDK, keys or socket in the offline game.
import { DRIVE_CAP, DriveGate, exactFields, readDrive, safeHandle, validRoom } from './driveProtocol';
import { DROP_MS, PRESENCE_HZ } from './transport';
import type { BlockNote, ChatTransport, Presence, TransportEvents } from './transport';

// Supply these methods from a signed-in Supabase client after owner setup.
// No local Store user or editable profile can mint a ticket.
interface Inbox {
  on(type: 'broadcast', filter: { event: string }, receive: (event: unknown) => void): unknown;
  subscribe(status: (s: string) => void): unknown;
}
export interface RealtimeOptions {
  enabled: boolean;
  /** False on sign-out, account change, disabled social access or end of Free Drive. */
  isCurrent(): boolean;
  client: {
    rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
    channel(topic: string, config: { config: { private: true } }): Inbox;
    removeChannel(channel: Inbox): PromiseLike<unknown>;
  };
}

const EVENT = 'oc-drive';
const ticket = (v: unknown): v is string => typeof v === 'string' && v.length === 36 &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const fields = (v: unknown, keys: string[]): v is Record<string, unknown> =>
  exactFields(v, keys);

/** An absent adapter is normal. Do not request a ticket or load a client on startup. */
export async function createRealtimeDrive(options?: RealtimeOptions): Promise<RealtimeTransport | null> {
  if (options?.enabled !== true || !options.isCurrent()) return null;
  try {
    const { data, error } = await options.client.rpc('oc_drive_ticket', {});
    if (error || options.enabled !== true || !options.isCurrent() || !fields(data, ['id', 'handle']) ||
        !ticket(data.id) || !data.handle || safeHandle(data.handle) !== data.handle) return null;
    return new RealtimeTransport(options, data.id, data.handle);
  } catch { return null; } // A missing service leaves the offline drive intact.
}

type Report = 'abuse' | 'safety' | 'spam';
type Visit = { room: string; lease: number; box: Inbox; timer?: number; pending: boolean; me: () => Presence };

class RealtimeTransport implements ChatTransport {
  readonly kind = 'online' as const;
  problem = '';
  private closed = false;
  private lease = 0;
  private visit?: Visit;
  private readonly gate = new DriveGate();
  private readonly seen = new Map<string, { pose: Presence; at: number }>();
  private readonly events: { [K in keyof TransportEvents]: Set<TransportEvents[K]> } = {
    presence: new Set(), leave: new Set(), block: new Set(), text: new Set(), signal: new Set(),
  };

  constructor(private readonly opts: RealtimeOptions, readonly id: string, readonly handle: string) {}

  on<K extends keyof TransportEvents>(event: K, listener: TransportEvents[K]) {
    this.events[event].add(listener);
    return () => { this.events[event].delete(listener); };
  }
  peers() { return Array.from(this.seen.values(), e => e.pose); }
  sendText() {} // No message path or signalling on this channel.
  signal() {}

  private current() { return this.opts.enabled === true && this.opts.isCurrent(); }
  private drop(id: string) {
    if (!this.seen.delete(id)) return;
    this.gate.leave(id);
    for (const notify of this.events.leave) notify(id);
  }

  private receive(v: Visit, raw: unknown) {
    if (this.visit !== v || !this.current()) return;
    // Supabase may also carry a server message id. Never accept replayed
    // broadcasts, free-form strings, a different room or nested extra fields.
    if (!fields(raw, ['type', 'event', 'payload']) &&
        !(fields(raw, ['type', 'event', 'payload', 'meta']) && fields(raw.meta, ['id']) &&
          typeof raw.meta.id === 'string' && raw.meta.id.length <= 64)) return;
    if (raw.type !== 'broadcast' || raw.event !== EVENT) return;
    const msg = raw.payload;
    if (!fields(msg, ['op', 'room', 'from', 'data']) || msg.room !== v.room ||
        !ticket(msg.from) || msg.from === this.id) return;
    const id = msg.from;
    if (msg.op === 'leave' && msg.data === null) return this.drop(id);
    if (msg.op === 'block' && typeof msg.data === 'boolean') {
      for (const notify of this.events.block) notify({ from: id, to: this.id, on: msg.data });
      if (msg.data) this.drop(id);
      return;
    }
    if (msg.op !== 'pose' || (!this.seen.has(id) && this.seen.size >= DRIVE_CAP - 1)) return;
    const at = performance.now();
    const pose = this.gate.accept(msg.data, id, at);
    if (!pose) return;
    this.seen.set(id, { pose, at });
    for (const notify of this.events.presence) notify(pose);
  }

  private async command(v: Visit, op: string, data: object = {}) {
    const r = await this.opts.client.rpc('oc_drive', {
      p_id: this.id, p_room: v.room, p_lease: v.lease, p_op: op, p_data: data,
    });
    if (r.error || r.data !== true) throw new Error('Drive unavailable');
  }

  private fail(v: Visit) {
    if (this.visit !== v) return;
    this.problem = 'The test drive room is unavailable.';
    this.leave();
  }
  private tick(v: Visit) {
    if (this.visit !== v) return;
    if (!this.current()) return this.close();
    const now = performance.now();
    for (const [id, e] of this.seen) if (now - e.at >= DROP_MS) this.drop(id);
    if (v.pending) return; // no backlog of stale positions on a slow connection
    const pose = readDrive(v.me(), this.id);
    if (!pose || pose.handle !== this.handle) return this.fail(v);
    const { x, y, z, h, v: speed, t, car, paint, seq } = pose;
    v.pending = true;
    void this.command(v, 'pose', { x, y, z, h, v: speed, t, car, paint, seq })
      .catch(() => this.fail(v)).finally(() => { v.pending = false; });
  }

  join(room: string, me: () => Presence) {
    this.leave();
    if (this.closed || !this.current() || !validRoom(room)) return;
    this.problem = '';
    const lease = ++this.lease;
    const box = this.opts.client.channel(EVENT + ':' + this.id + ':' + lease, { config: { private: true } });
    const v: Visit = { room, lease, box, pending: false, me };
    this.visit = v;
    window.addEventListener('pagehide', this.hide);
    void this.command(v, 'join').then(() => {
      if (this.visit !== v) return;
      if (!this.current()) return this.close();
      box.on('broadcast', { event: EVENT }, raw => this.receive(v, raw));
      box.subscribe(state => {
        if (this.visit !== v) return;
        if (state !== 'SUBSCRIBED') return this.fail(v);
        if (v.timer !== undefined) return;
        v.timer = window.setInterval(() => this.tick(v), 1000 / PRESENCE_HZ);
        this.tick(v);
      });
    }).catch(() => this.fail(v));
  }

  block(b: BlockNote) {
    const v = this.visit;
    if (!v || !this.current() || b.from !== this.id || !ticket(b.to) ||
        b.to === this.id || typeof b.on !== 'boolean') return;
    if (b.on) this.drop(b.to);
    void this.command(v, 'block', { to: b.to, on: b.on }).catch(() => this.fail(v));
  }
  report(id: string, reason: Report) {
    const v = this.visit;
    if (!v || !this.current() || !ticket(id) || id === this.id ||
        !['abuse', 'safety', 'spam'].includes(reason)) return;
    void this.command(v, 'report', { to: id, reason }).catch(() => this.fail(v));
  }

  private hide = () => this.leave();
  leave() {
    const v = this.visit;
    if (!v) return;
    this.visit = undefined;
    window.removeEventListener('pagehide', this.hide);
    window.clearInterval(v.timer);
    if (this.current()) void this.command(v, 'leave').catch(() => {}); // 3 s server timeout
    void Promise.resolve(this.opts.client.removeChannel(v.box)).catch(() => {});
    for (const id of this.seen.keys()) this.drop(id);
    this.gate.clear();
  }
  close() {
    this.closed = true;
    this.leave();
    for (const set of Object.values(this.events)) set.clear();
  }
}
export type { RealtimeTransport };
