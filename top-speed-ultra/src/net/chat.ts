// Proximity chat, step 1: the session that ties the pieces together (owner-refs/briefs/proximity-chat-local-2026-12-06.md).
//   transport.ts / localTransport.ts   the link (tabs of this page on this device; the online link plugs in here)
//   proximity.ts                       who is near (radii, falloff, the nearest 8)
//   filter.ts                          the owner's 1-10 filter, contact details out, length cap, send rate
//   voice.ts                           push-to-talk voice, WebRTC between the tabs, HRTF at each car
//   remoteCars.ts                      the other cars on the road, name tags and speech bubbles
// The UI is src/ui/ProximityChat.tsx; both are one lazy chunk, loaded only when the owner turns "Proximity chat (test)"
// on in an owner-test build and starts Free Drive. Nothing here runs, and no channel is opened, while it is off.
//
// Saved on this device: the filter strictness (localStorage tsu.chat.prefs) and reports (tsu.chat.reports, only when the
// player presses Report). Kept only in this tab's memory or session: the session id, the handle, mutes and blocks. Never
// stored or recorded: the chat's lines (beyond the few on screen) and every voice.

import type * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Settings } from '../game/settings';
import { playableCharacter } from '../game/castPack';
import { ageState } from '../store/account';
import { LocalTransport } from './localTransport';
import { ChatTransport, Presence, TextLine, ROOM_FREE_DRIVE } from './transport';
import { RADII, nearest, textReaches, voiceSet, voiceGain, Near } from './proximity';
import { mask, sanitise, blockedWhy, RateLimit, FILTER_DEFAULT, MAX_LEN } from './filter';
import { Voice, VoicePeer } from './voice';
import { RemoteCars, Shown } from './remoteCars';

// (the regression suite's "chat off costs nothing" check: this module has run only if this is set)
(globalThis as { __tsuChatLoaded?: number }).__tsuChatLoaded = ((globalThis as { __tsuChatLoaded?: number }).__tsuChatLoaded ?? 0) + 1;

export const LABEL = 'Test: only between tabs on this device. Nothing goes online.';
const PREFS = 'tsu.chat.prefs', REPORTS = 'tsu.chat.reports', HANDLE = 'tsu.chat.handle';
// The same age gate applies to typed nicknames, the dock and the test hooks.
const textAllowed = () => ageState() === 'ok';
const LOG_MAX = 40;
const bubbleMs = (text: string) => Math.min(8000, 3000 + 60 * text.length);

export interface LogLine { key: string; from: string; handle: string; text: string; mine: boolean; t: number }
export interface NearRow { id: string; handle: string; d: number; muted: boolean; voice: boolean; talking: boolean }
export interface ChatView {
  id: string; handle: string; level: number; via: string; problem: string;
  near: NearRow[]; log: LogLine[]; blocked: { id: string; handle: string }[];
  voice: { on: boolean; talking: boolean; error: string; count: number; asking: boolean };
  muteAll: boolean; notice: string; noticeAt: number;
}

/** the session's game hooks (Game.chatFrame, Game.adopt), read through this so the chat never reaches into the game */
type GameLike = Pick<Game, 'phys' | 'carId' | 'camera' | 'renderer' | 'audio'> & { chatFrame: ((dt: number) => void) | null; adopt(o: THREE.Object3D, on: boolean): void };

const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off: not kept */ } },
};
const ss = {
  get(k: string): string | null { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { sessionStorage.setItem(k, v); } catch { /* fine */ } },
};

export class ChatSession {
  readonly t: ChatTransport & { close?: () => void; via?: string; sent?: number; received?: number };
  readonly voice: Voice;
  private cars: RemoteCars;
  private layer: HTMLDivElement;
  private others = new Map<string, { p: Presence; at: number }>();
  private nearL: Near[] = [];
  private muted = new Set<string>();
  private blocked = new Map<string, string>();   // id -> handle (I blocked them)
  private blockedBy = new Set<string>();         // they blocked me (both ways: I stop seeing them too)
  private bubbles = new Map<string, { text: string; until: number }>();
  private theirLines = new Map<string, string[]>();   // the last few lines from each player, for a report
  private log: LogLine[] = [];
  private lineN = 0;
  private limit = new RateLimit();
  private timer = 0;
  private fns = new Set<() => void>();
  private cache: ChatView | null = null;
  private sig = '';
  handle: string;
  level: number;
  muteAll = false;
  asking = false;
  notice = ''; noticeAt = 0;
  // what the suite reads (window.__tsuChat.state)
  stats = { far: 0, mutedHidden: 0, blockedHidden: 0, frames: 0, frameMs: 0, maxFrameMs: 0, texts: 0 };

  constructor(private game: GameLike, private settings: () => Settings, host: HTMLElement, transport?: ChatTransport) {
    this.t = transport ?? new LocalTransport();
    const first = playableCharacter(settings())?.first ?? 'Driver';
    this.handle = ss.get(HANDLE) || `${first}${10 + Math.floor(Math.random() * 90)}`;
    ss.set(HANDLE, this.handle);
    const lv = ls.get<{ level?: number }>(PREFS, {}).level;
    this.level = typeof lv === 'number' && lv >= 1 && lv <= 10 ? Math.round(lv) : FILTER_DEFAULT;
    this.layer = document.createElement('div'); this.layer.className = 'pc-layer'; this.layer.setAttribute('aria-hidden', 'true');
    host.appendChild(this.layer);
    this.cars = new RemoteCars(this.layer);
    this.voice = new Voice(this.t, () => this.game.audio.context, () => this.settings().master);
    this.voice.setAllow((id) => !this.hidden(id) && this.nearL.some((n) => n.id === id && n.d <= RADII.voiceHangUp));
    this.t.on('presence', (p) => { this.others.set(p.id, { p, at: performance.now() }); });
    this.t.on('leave', (id) => { this.others.delete(id); this.bubbles.delete(id); this.tick(); });
    this.t.on('text', (m) => this.onText(m));
    this.t.on('block', (b) => { if (b.on) this.blockedBy.add(b.from); else this.blockedBy.delete(b.from); this.tick(); });
  }

  start() {
    if (this.t.problem) { this.say(this.t.problem); return; }
    this.t.join(ROOM_FREE_DRIVE, this.me);
    this.game.adopt(this.cars.group, true);
    this.game.chatFrame = this.frame;
    this.timer = window.setInterval(this.tick, 250);
    this.tick();
  }
  dispose() {
    clearInterval(this.timer); this.timer = 0;
    if (this.game.chatFrame === this.frame) this.game.chatFrame = null;
    this.game.adopt(this.cars.group, false);
    this.cars.dispose();
    this.voice.dispose();
    this.t.leave(); this.t.close?.();
    this.layer.remove();
    this.fns.clear();
  }

  // ------------------------------------------------------------------------------------------ presence and proximity
  private me = (): Presence => {
    const p = this.game.phys;
    return { id: this.t.id, handle: textAllowed() ? this.handle : 'Driver', x: p.x, y: p.y, z: p.z, h: p.psi, v: p.vx, car: this.game.carId, mode: 'free', voice: this.voice.on, talking: this.voice.talking, t: performance.now() };
  };
  private hidden = (id: string) => this.blocked.has(id) || this.blockedBy.has(id);
  /** 4 times a second: who is near, which voices to keep, bubbles that ran out; the UI is told when anything it shows changed */
  private tick = () => {
    if ((this.log.length || this.bubbles.size) && !textAllowed()) {
      this.log.length = 0; this.bubbles.clear(); this.theirLines.clear(); this.changed();
    }
    const me = this.me(), list = [...this.others.values()].map((o) => o.p);
    this.nearL = nearest(me, list, RADII.text, RADII.maxNear, this.hidden);
    if (this.voice.on) {
      const conn = new Set(this.voice.ids());
      this.voice.sync(voiceSet(this.nearL, (id) => !!this.others.get(id)?.p.voice, conn));
    }
    const now = performance.now();
    for (const [id, b] of this.bubbles) if (b.until <= now) this.bubbles.delete(id);
    // (the voices' distances here too, not only in frames: a slow frame must not hold a voice at an old distance)
    if (this.voice.on) this.voice.place({ x: me.x, y: me.y, z: me.z, h: me.h }, this.voicePeers());
    const sig = this.nearL.map((n) => `${n.id}:${Math.round(n.d / 3)}:${this.others.get(n.id)?.p.talking ? 1 : 0}:${this.others.get(n.id)?.p.handle}`).join('|') + `#${this.voice.on}${this.voice.count}${this.blockedBy.size}`;
    if (sig !== this.sig) { this.sig = sig; this.changed(); }
  };

  /** each nearby voice's position and gain (0: muted, all muted, or past the voice radius) */
  private voicePeers() {
    const peers = new Map<string, VoicePeer>();
    for (const n of this.nearL) {
      const p = this.others.get(n.id)?.p; if (!p) continue;
      peers.set(n.id, { x: p.x, y: p.y, z: p.z, gain: this.muted.has(n.id) || this.muteAll ? 0 : voiceGain(n.d) });
    }
    return peers;
  }
  /** every frame (Game.chatFrame, after the camera moved, before the frame is drawn): the cars, their tags, the voices */
  private frame = (dt: number) => {
    const t0 = performance.now();
    const shown: Shown[] = [];
    for (const n of this.nearL) {
      const o = this.others.get(n.id); if (!o) continue;
      const p = o.p, muted = this.muted.has(n.id);
      const b = this.bubbles.get(n.id);
      shown.push({ id: n.id, handle: mask(p.handle, this.level), x: p.x, y: p.y, z: p.z, h: p.h, v: p.v, age: (t0 - o.at) / 1000, d: n.d, bubble: b && !muted && b.until > t0 ? b.text : '', talking: p.talking, muted });
    }
    this.cars.update(shown, dt, this.game.camera, this.game.renderer.domElement.getBoundingClientRect());
    if (this.voice.on) { const ph = this.game.phys; this.voice.place({ x: ph.x, y: ph.y, z: ph.z, h: ph.psi }, this.voicePeers()); }
    const ms = performance.now() - t0;
    this.stats.frames++; this.stats.frameMs += ms; this.stats.maxFrameMs = Math.max(this.stats.maxFrameMs, ms);
  };

  // ------------------------------------------------------------------------------------------ text
  private onText(m: TextLine) {
    if (!textAllowed()) return;
    if (this.hidden(m.from)) { this.stats.blockedHidden++; return; }
    if (!textReaches(m.at, this.me())) { this.stats.far++; return; }
    const known = this.nearL.some((n) => n.id === m.from);
    if (!known && this.nearL.length >= RADII.maxNear) { this.stats.far++; return; }
    const lines = this.theirLines.get(m.from) ?? []; lines.push(m.text.slice(0, MAX_LEN)); if (lines.length > 5) lines.shift(); this.theirLines.set(m.from, lines);
    if (this.muted.has(m.from)) { this.stats.mutedHidden++; return; }
    const text = mask(m.text.slice(0, MAX_LEN + 1), this.level);
    this.stats.texts++;
    this.push({ key: m.id, from: m.from, handle: mask(m.handle, this.level), text, mine: false, t: Date.now() });
    this.bubbles.set(m.from, { text, until: performance.now() + bubbleMs(text) });
    this.changed();
  }
  /** send a line: '' when sent, otherwise why not */
  send(raw: string): string {
    if (!textAllowed()) return 'Text chat is for players 13 and over.';
    const s = sanitise(raw);
    if (!s.text) return 'Nothing to send.';
    if (s.blocked) { this.say(s.blocked === 'threat' ? 'Not sent: threats are blocked in this chat.' : 'Not sent: that word is blocked in this chat.'); return this.notice; }
    const wait = this.limit.take();
    if (wait > 0) { this.say(`Slow down: you can send again in ${(wait / 1000).toFixed(1)} s.`); return this.notice; }
    const p = this.me();
    const m: TextLine = { id: `${this.t.id}.${++this.lineN}`, from: this.t.id, handle: this.handle, text: s.text, at: { x: p.x, y: p.y, z: p.z }, t: Date.now() };
    this.t.sendText(m);
    this.push({ key: m.id, from: m.from, handle: this.handle, text: mask(s.text, this.level), mine: true, t: m.t });
    if (s.removed.length) this.say(`Removed: ${s.removed.join(', ')} (no links or contact details in this chat).`);
    else if (s.cut) this.say(`Cut to ${MAX_LEN} characters.`);
    this.changed();
    return '';
  }
  private push(l: LogLine) { this.log.push(l); if (this.log.length > LOG_MAX) this.log.shift(); }
  private say(text: string) { this.notice = text; this.noticeAt = Date.now(); this.changed(); }

  // ------------------------------------------------------------------------------------------ the player's controls
  setLevel(n: number) { this.level = Math.min(10, Math.max(1, Math.round(n))); ls.set(PREFS, { level: this.level }); this.changed(); }
  /** a new handle: '' when taken, otherwise why not */
  get canType() { return textAllowed(); }
  setHandle(raw: string): string {
    if (!textAllowed()) return 'Text chat is for players 13 and over.';
    const h = String(raw ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if (h.length < 2) return 'Use 2 to 16 letters or numbers.';
    if (mask(h, 4) !== h || blockedWhy(h)) return 'Pick another name.';
    this.handle = h; ss.set(HANDLE, h); this.changed();
    return '';
  }
  mute(id: string, on: boolean) { if (on) this.muted.add(id); else this.muted.delete(id); this.sig = ''; this.tick(); }
  setMuteAll(on: boolean) { this.muteAll = on; this.changed(); }
  block(id: string, on: boolean) {
    const h = this.others.get(id)?.p.handle ?? this.blocked.get(id) ?? 'a player';
    if (on) this.blocked.set(id, h); else this.blocked.delete(id);
    this.t.block({ from: this.t.id, to: id, on });
    this.bubbles.delete(id);
    this.say(on ? `${h} is blocked: you won't see or hear each other.` : `${h} is unblocked.`);
    this.sig = ''; this.tick();
  }
  /** a report, kept on this device only (nothing is sent anywhere in this test) */
  report(id: string): string {
    const h = this.others.get(id)?.p.handle ?? 'a player';
    const list = ls.get<unknown[]>(REPORTS, []);
    list.push({ at: new Date().toISOString(), handle: h, session: id, lines: this.theirLines.get(id) ?? [], where: 'Free Drive, proximity chat test' });
    ls.set(REPORTS, list.slice(-50));
    this.say(`Report on ${h} saved on this device only. Nothing is sent anywhere in this test.`);
    return this.notice;
  }
  async voiceOn(on: boolean): Promise<boolean> {
    if (!on) { this.voice.disable(); this.changed(); return false; }
    this.asking = true; this.changed();
    const ok = await this.voice.enable();
    this.asking = false;
    if (!ok) this.say(this.voice.error);
    this.sig = ''; this.tick(); this.changed();
    return ok;
  }
  talk(on: boolean) { if (on === this.voice.talking) return; this.voice.talk(on); this.changed(); }

  // ------------------------------------------------------------------------------------------ for the UI
  subscribe(fn: () => void) { this.fns.add(fn); return () => { this.fns.delete(fn); }; }
  private changed() { this.cache = null; for (const f of this.fns) f(); }
  view(): ChatView {
    if (this.cache) return this.cache;
    const near: NearRow[] = this.nearL.map((n) => {
      const p = this.others.get(n.id)?.p;
      return { id: n.id, handle: mask(p?.handle ?? '?', this.level), d: n.d, muted: this.muted.has(n.id), voice: !!p?.voice, talking: !!p?.talking };
    });
    this.cache = {
      id: this.t.id, handle: this.handle, level: this.level, via: this.t.via ?? this.t.kind, problem: this.t.problem,
      near, log: this.log.slice(-8), blocked: [...this.blocked].map(([id, handle]) => ({ id, handle })),
      voice: { on: this.voice.on, talking: this.voice.talking, error: this.voice.error, count: this.voice.count, asking: this.asking },
      muteAll: this.muteAll, notice: this.notice, noticeAt: this.noticeAt,
    };
    return this.cache;
  }
  /** the suite's view of everything (window.__tsuChat.state()) */
  state() {
    return {
      id: this.t.id, via: this.t.via, handle: this.handle, level: this.level,
      near: this.nearL.map((n) => ({ id: n.id, d: Math.round(n.d * 10) / 10, handle: this.others.get(n.id)?.p.handle })),
      present: this.others.size, drawn: this.cars.drawn, tags: this.cars.tagsShown,
      log: this.log.map((l) => ({ from: l.from, handle: l.handle, text: l.text, mine: l.mine })),
      bubbles: [...this.bubbles].map(([id, b]) => ({ id, text: b.text })),
      muted: [...this.muted], blocked: [...this.blocked.keys()], blockedBy: [...this.blockedBy],
      voice: { on: this.voice.on, talking: this.voice.talking, count: this.voice.count, opened: this.voice.opened, error: this.voice.error, levels: this.voice.levels() },
      sent: this.t.sent ?? 0, received: this.t.received ?? 0, ...this.stats,
    };
  }
}
