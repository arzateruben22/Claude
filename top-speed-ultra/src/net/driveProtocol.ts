// Free Drive presence is a closed schema. Transport identities are scoped to a
// session. Contact information, account IDs, chat, voice and scores never travel.
import { DROP_MS, PRESENCE_HZ, type Presence } from './transport';
import { mask, sanitise } from './filter';

export const DRIVE_CAP = 9; // the local car and at most eight ghosts
export const DRIVE_CARS = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'rossini-scarlatta', 'vela-e', 'oc-hyper'];
const ROOMS = new Set(['anaheim', 'i-5', 'i-405', 'ca-91', 'ca-55', 'ca-57', 'ca-22', 'ca-73', 'ca-133', 'ca-241', 'ca-261'].map(s => 'drive:' + s));
export const validRoom = (room: unknown): room is string => typeof room === 'string' && ROOMS.has(room);
export const validDriver = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(id);
export function driveRoom(route: string | null, anaheim: boolean): string {
  if (anaheim) return 'drive:anaheim';
  const room = 'drive:' + (route || '').toLowerCase().replace(/^sr-/, 'ca-');
  return validRoom(room) ? room : '';
}
export function safeHandle(s: unknown): string {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(s)) return '';
  const clean = sanitise(s);
  return clean.text === s && !clean.blocked && mask(s, 10) === s ? s : '';
}

export type DrivePacket = Presence & { mode: 'free'; voice: false; talking: false; paint: number; seq: number };
const range = (x: number, a: number, b: number) => Number.isFinite(x) && x >= a && x <= b;
const uint = (x: number, max: number) => Number.isInteger(x) && x >= 0 && x <= max;
// The 14 scalar fields, all bounded ASCII or finite numbers, have a maximum
// serialized size below 512 bytes. Do not stringify arbitrary inbound objects.
const KEYS = ['id','handle','mode','voice','talking','car','paint','seq','t','x','z','y','h','v'];
export const exactFields = (value: unknown, keys: string[]) => !!value && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).length === keys.length &&
  keys.every(k => Object.prototype.hasOwnProperty.call(value, k));
export function readDrive(value: unknown, sender: string): DrivePacket | null {
  if (!validDriver(sender) || !exactFields(value, KEYS)) return null;
  const p = value as DrivePacket;
  if (p.id !== sender || !safeHandle(p.handle) || p.mode !== 'free' || p.voice !== false || p.talking !== false ||
      !DRIVE_CARS.includes(p.car) || !uint(p.paint, 0xffffff) || !uint(p.seq, 0x7fffffff) || !p.seq ||
      !range(p.t, 0, Number.MAX_SAFE_INTEGER) || !range(p.x, -60000, 60000) || !range(p.z, -60000, 60000) ||
      !range(p.y, -200, 1500) || !range(p.h, -Math.PI, Math.PI) || !range(p.v, -40, 170)) return null;
  return p;
}

type Track = { p: DrivePacket; at: number; tokens: number };
export class DriveGate {
  private tracks = new Map<string, Track>();
  leave(id: string) { this.tracks.delete(id); }
  clear() { this.tracks.clear(); }
  accept(value: unknown, sender: string, now: number): DrivePacket | null {
    if (!Number.isFinite(now)) return null;
    for (const [id, t] of this.tracks) if (now - t.at > DROP_MS) this.leave(id);
    const prev = this.tracks.get(sender);
    if (!prev && this.tracks.size >= DRIVE_CAP - 1) return null;
    const elapsed = prev ? (now - prev.at) / 1000 : 0;
    const tokens = prev ? Math.min(3, prev.tokens + elapsed * PRESENCE_HZ) : 3;
    if (tokens < 1 || elapsed < 0) return null;
    const p = readDrive(value, sender);
    if (!p) return null;
    if (prev) {
      const a = prev.p;
      if (a.seq >= p.seq || a.t >= p.t || a.handle !== p.handle || a.car !== p.car) return null;
      // Clock origins can differ. Neither sender timestamps nor a burst after
      // throttling can enlarge the allowed displacement without elapsed time.
      const dt = Math.min((p.t - a.t) / 1000, elapsed + 0.1);
      const speed = Math.min(170, Math.abs(a.v) + 8 + 20 * dt);
      if (Math.abs(p.v - a.v) > 8 + 50 * dt) return null;
      if (Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) > 2 + speed * dt || Math.abs(p.y - a.y) > 2 + 35 * dt) return null;
    }
    this.tracks.set(sender, { p: { ...p }, at: now, tokens: tokens - 1 });
    return p;
  }
}

// Play 125 ms behind. Interpolate the short arc around ±pi. On a missing
// update coast for up to half a second, then hold until timeout or recovery.
const DELAY = 500 / PRESENCE_HZ;
const signed = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export type DrivePose = Pick<DrivePacket, 'x' | 'y' | 'z' | 'h' | 'v'>;
export class DriveTrack {
  private samples: DrivePacket[] = [];
  private offset = 0;
  private targetOffset = 0;
  private shown?: DrivePose;
  private sampled = 0;
  at = 0;
  push(p: DrivePacket, now: number) {
    // Reception time includes scheduling jitter. Correct the playback clock
    // gradually, even when a fresh packet beats the previous transit record.
    this.targetOffset = now - p.t;
    if (!this.samples.length) this.offset = this.targetOffset;
    this.at = now;
    this.samples.push(p);
    if (this.samples.length > 4) this.samples.shift();
  }
  get last() { return this.samples[this.samples.length - 1]; }
  sample(now: number): DrivePose {
    const slew = Math.min(50, Math.max(0, now - this.sampled)) * 0.01;
    this.offset += Math.max(-slew, Math.min(slew, this.targetOffset - this.offset));
    const t = now - this.offset - DELAY;
    while (this.samples.length > 1 && this.samples[1].t <= t) this.samples.shift();
    const [a, b] = this.samples;
    let x = a.x, y = a.y, z = a.z, h = a.h, v = a.v;
    if (b) {
      const w = Math.max(0, (t - a.t) / (b.t - a.t));
      x += (b.x - x) * w; y += (b.y - y) * w; z += (b.z - z) * w;
      h = signed(h + signed(b.h - h) * w); v += (b.v - v) * w;
    } else {
      const lead = Math.min(0.5, Math.max(0, (t - a.t) / 1000));
      x += Math.sin(h) * v * lead; z += Math.cos(h) * v * lead;
    }
    // Rejoin a stream smoothly after a throttled tab wakes, including when
    // the real car has turned away from its dead-reckoned heading.
    const old = this.shown;
    if (old) {
      const dt = Math.min(0.05, Math.max(0, (now - this.sampled) / 1000));
      const d = Math.hypot(x - old.x, y - old.y, z - old.z);
      const max = dt * Math.min(170, 12 + 1.4 * Math.max(Math.abs(v), Math.abs(old.v)));
      if (d > max) {
        x = old.x + (x - old.x) * max / d; y = old.y + (y - old.y) * max / d; z = old.z + (z - old.z) * max / d;
      }
      h = signed(old.h + Math.max(-8 * dt, Math.min(8 * dt, signed(h - old.h))));
    }
    this.sampled = now;
    return this.shown = { x, y, z, h, v };
  }
}
