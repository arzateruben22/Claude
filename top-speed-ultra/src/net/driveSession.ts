// Owner test only. The ghosts are a scene decoration. They never enter the
// traffic, collision, police, progression or account systems.
import type { Game } from '../game/Game';
import { ageState } from '../store/account';
import { onStoreChange } from '../store/bus';
import css from '../ui/proximityChat.css?raw';
import { DRIVE_CAP, driveRoom, exactFields, readDrive, DriveTrack, safeHandle, type DrivePacket } from './driveProtocol';
import { LocalTransport } from './localTransport';
import { createRealtimeDrive, type RealtimeOptions } from './realtimeTransport';
import { dist, RADII } from './proximity';
import { RemoteCars, type Shown } from './remoteCars';
import { DROP_MS, type ChatTransport } from './transport';

type Reason = 'abuse' | 'safety' | 'spam';
type Link = ChatTransport & { close(): void; report?(id: string, reason: Reason): void };
export type DriveAccess = { fixture: { handle: string } } | { realtime: RealtimeOptions };
type Source = {
  eligible(): boolean;
  route(): string | null;
  car(): { car: string; paint: number };
};

export class DriveSession {
  private room = '';
  private seq = 0;
  private received = 0;
  private peers = new Map<string, DriveTrack>();
  private blocked = new Set<string>();
  private byThem = new Set<string>();
  private notified = new Set<string>();
  private shown: Shown[] = [];
  private layer = document.createElement('div');
  private cars = new RemoteCars(this.layer);
  private off: (() => void)[];
  private closed = false;

  static async open(game: Game, source: Source, access: DriveAccess) {
    if (!source.eligible() || ageState() !== 'ok') return;
    const local = 'fixture' in access;
    if (local && !exactFields(access.fixture, ['handle'])) return;
    const link = local ? null : await createRealtimeDrive(access.realtime);
    // Local test pages supply a mock account. Online identity always comes
    // from the authenticated ticket, never a nickname, email or local save.
    const handle = safeHandle(local ? access.fixture.handle : link?.handle);
    if (!handle || !source.eligible() || ageState() !== 'ok') { link?.close(); return; }
    const transport = link ?? new LocalTransport();
    if (transport.problem) { transport.close(); return; }
    return new DriveSession(game, source, transport, handle);
  }

  private constructor(private game: Game, private source: Source, readonly t: Link, readonly handle: string) {
    this.layer.className = 'pc-layer drive-peers';
    this.layer.setAttribute('aria-hidden', 'true');
    const sheet = document.createElement('style'); sheet.textContent = css;
    this.layer.append(sheet); document.body.append(this.layer);
    this.cars.group.name = 'free-drive-peers';
    this.game.adopt(this.cars.group, true);
    const checkAccess = () => {
      if (ageState() !== 'ok' || !source.eligible()) this.dispose();
    };
    window.addEventListener('storage', checkAccess);
    this.off = [
      onStoreChange(checkAccess),
      () => window.removeEventListener('storage', checkAccess),
      t.on('presence', raw => {
        if (raw.id === t.id || this.byThem.has(raw.id)) return;
        // Reassert a local block once if the same tab returns to the room.
        if (this.blocked.has(raw.id)) {
          if (t.kind === 'local' && !this.notified.has(raw.id)) this.block(raw.id);
          return;
        }
        const now = performance.now(), packet = readDrive(raw, raw.id);
        if (!packet) return;
        const track = this.peers.get(raw.id) ?? new DriveTrack();
        track.push(packet, now); this.peers.set(raw.id, track); this.received++;
      }),
      t.on('leave', id => { this.drop(id); this.notified.delete(id); this.byThem.delete(id); }),
      t.on('block', b => {
        if (b.to !== t.id) return;
        if (!b.on) this.byThem.delete(b.from);
        else if (this.byThem.size < DRIVE_CAP - 1) { this.byThem.add(b.from); this.drop(b.from); }
      }),
    ];
    this.frame(0);
  }
  private drop(id: string) { this.peers.delete(id); }
  private pose = (): DrivePacket => {
    const p = this.game.phys;
    return {
      id: this.t.id, handle: this.handle, mode: 'free', voice: false, talking: false, ...this.source.car(),
      x: p.x, y: p.y, z: p.z, h: Math.atan2(Math.sin(p.psi), Math.cos(p.psi)), v: p.vx,
      seq: ++this.seq, t: performance.now(),
    };
  };

  frame(dt: number) {
    if (this.closed) return;
    if (!this.source.eligible() || this.t.problem) return this.dispose();
    const room = driveRoom(this.source.route(), this.game.inAnaheim);
    if (room !== this.room) {
      this.t.leave(); this.peers.clear(); this.notified.clear(); this.byThem.clear();
      this.room = room;
      if (room) this.t.join(room, this.pose);
    }
    const now = performance.now();
    this.shown.length = 0;
    for (const [id, track] of this.peers) {
      const age = now - track.at;
      if (age >= DROP_MS) { this.drop(id); continue; }
      const pos = track.sample(now), d = dist(this.game.phys, pos);
      if (d > RADII.text) continue;
      const { handle, car, paint } = track.last;
      this.shown.push({ ...pos, id, handle, car, paint, age: age / 1000, d, sampled: true, bubble: '', talking: false, muted: false });
    }
    this.cars.update(this.shown, dt, this.game.camera, this.game.renderer.domElement.getBoundingClientRect());
  }

  block(id: string, on = true) {
    if (this.closed || !(this.peers.has(id) || this.blocked.has(id)) || typeof on !== 'boolean') return false;
    if (on) { this.blocked.add(id); this.notified.add(id); this.drop(id); }
    else { this.blocked.delete(id); this.notified.delete(id); }
    this.t.block({ from: this.t.id, to: id, on });
    return true;
  }
  report(id: string, reason: Reason) {
    if (this.closed || !(this.peers.has(id) || this.blocked.has(id)) || !['abuse', 'safety', 'spam'].includes(reason)) return false;
    if (this.t.report) this.t.report(id, reason);
    else {
      // Loopback reports stay on this device, with no message or handle.
      try {
        const key = 'tsu.drive.reports', rows = JSON.parse(localStorage.getItem(key) ?? '[]');
        localStorage.setItem(key, JSON.stringify([...rows.slice(-49), { id, reason, at: Date.now() }]));
      } catch { return false; }
    }
    return true;
  }
  state() {
    return { room: this.room, id: this.t.id, handle: this.handle, sent: this.seq, received: this.received,
      drawn: this.cars.drawn, tags: this.cars.tagsShown, peers: this.shown.map(p => ({ ...p, age: p.age * 1000 })) };
  }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    if (this.game.driveSession === this) this.game.driveSession = undefined;
    for (const off of this.off) off();
    this.t.close(); this.peers.clear(); this.notified.clear(); this.byThem.clear(); this.shown.length = 0;
    this.game.adopt(this.cars.group, false); this.cars.dispose(); this.layer.remove();
  }
}
