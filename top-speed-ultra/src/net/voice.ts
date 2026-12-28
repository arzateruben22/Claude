// Proximity voice, step 1: WebRTC between tabs on one device, signalled over the ChatTransport (no outside server: no
// STUN, no TURN, iceServers is empty, so only this device's own addresses are tried). Each voice plays through a gain
// (its distance, proximity.ts voiceGain) and an HRTF PannerNode placed at the speaker's car relative to yours, so it
// comes from where they are and fades with distance.
//
// Safety defaults (brief item 4): the microphone is asked for only when the player turns voice on (enable); push-to-talk
// is the only mode (the track is muted unless talk(true)); nothing is recorded (the streams go straight to the speakers);
// at most MAX_VOICES voices; a muted or blocked player is silent (blocked: the connection is closed both ways).
//
// Online (the Fable voice design, PROJECT_OC_HANDOFF.md): an SFU with TURN replaces this peer-to-peer mesh (a mesh
// would expose players' IP addresses to each other, and it does not scale); the same gain and panner graph stays.

import { speaker, wake } from '../game/audio/pageSound';
import type { ChatTransport, Signal } from './transport';
import { RADII } from './proximity';

export const MAX_VOICES = RADII.maxNear;   // 8

export interface VoicePeer { x: number; y: number; z: number; gain: number }
interface Link {
  id: string; pc: RTCPeerConnection; offerer: boolean;
  el: HTMLAudioElement | null; src: MediaStreamAudioSourceNode | null;
  pre: AnalyserNode; gain: GainNode; panner: PannerNode; post: AnalyserNode;
  pending: RTCIceCandidateInit[]; target: number; inLevel: number; outLevel: number; state: string;
}

export class Voice {
  on = false;
  talking = false;
  error = '';
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;
  private ctx: AudioContext | null = null;
  private ownCtx = false;
  private bus: GainNode | null = null;
  private links = new Map<string, Link>();
  private buf = new Float32Array(512);
  private offSig: () => void;
  opened = 0;                                  // peer connections ever opened (the test hook reads it)

  constructor(private t: ChatTransport, private audio: () => AudioContext | null, private volume: () => number) {
    this.offSig = t.on('signal', (s) => { void this.onSignal(s); });
  }

  /** turn voice on: asks for the microphone now (never before), push-to-talk, the track muted until talk(true) */
  async enable(): Promise<boolean> {
    if (this.on) return true;
    this.error = '';
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no microphone access here.');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      this.track = this.stream.getAudioTracks()[0] ?? null;
      if (!this.track) throw new Error('No microphone found.');
      this.track.enabled = false;                // push-to-talk: silent until held
      this.ctx = this.audio();
      if (!this.ctx) { this.ctx = new AudioContext(); this.ownCtx = true; }
      if (this.ctx.state !== 'running') wake(this.ctx);
      this.bus = this.ctx.createGain(); this.bus.gain.value = this.volume(); this.bus.connect(speaker(this.ctx));
      this.on = true;
      return true;
    } catch (e) {
      const n = (e as DOMException)?.name;
      this.error = n === 'NotAllowedError' || n === 'SecurityError' ? 'The microphone was not allowed, so voice stays off.' : String((e as Error)?.message || e);
      this.stopMic();
      return false;
    }
  }
  /** voice off: every connection closed, the microphone released */
  disable() {
    for (const id of [...this.links.keys()]) this.hangUp(id, true);
    this.stopMic();
    this.bus?.disconnect(); this.bus = null;
    if (this.ownCtx) void this.ctx?.close();
    this.ctx = null; this.ownCtx = false;
    this.on = false; this.talking = false;
  }
  dispose() { this.disable(); this.offSig(); }
  private stopMic() { this.stream?.getTracks().forEach((k) => k.stop()); this.stream = null; this.track = null; }

  /** push-to-talk: the microphone's track is live only while held */
  talk(on: boolean) {
    this.talking = this.on && on;
    if (this.track) this.track.enabled = this.talking;
  }

  /** keep connections to exactly these players (nearest first; at most MAX_VOICES). The lower session id offers, so
   * two tabs never both offer at once */
  sync(want: readonly string[]) {
    if (!this.on) return;
    const keep = new Set(want.slice(0, MAX_VOICES));
    for (const id of [...this.links.keys()]) if (!keep.has(id)) this.hangUp(id, true);
    for (const id of keep) if (!this.links.has(id) && this.t.id < id) void this.call(id);
  }

  /** every frame: the listener at your car, each voice at theirs, its gain from its distance (0: muted, blocked, far) */
  place(me: { x: number; y: number; z: number; h: number }, peers: ReadonlyMap<string, VoicePeer>) {
    const c = this.ctx; if (!c || !this.bus) return;
    const now = c.currentTime, L = c.listener, fx = Math.sin(me.h), fz = Math.cos(me.h);
    if (L.forwardX) {
      L.positionX.setValueAtTime(0, now); L.positionY.setValueAtTime(0, now); L.positionZ.setValueAtTime(0, now);
      L.forwardX.setValueAtTime(fx, now); L.forwardY.setValueAtTime(0, now); L.forwardZ.setValueAtTime(fz, now);
      L.upX.setValueAtTime(0, now); L.upY.setValueAtTime(1, now); L.upZ.setValueAtTime(0, now);
    } else { L.setPosition(0, 0, 0); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    this.bus.gain.setTargetAtTime(this.volume(), now, 0.1);
    for (const k of this.links.values()) {
      const p = peers.get(k.id);
      k.target = p ? p.gain : 0;
      k.gain.gain.setTargetAtTime(k.target, now, 0.05);
      if (p) {
        const dx = p.x - me.x, dy = p.y + 1.1 - (me.y + 1.1), dz = p.z - me.z;   // (head height on both: the difference)
        if (k.panner.positionX) { k.panner.positionX.setValueAtTime(dx, now); k.panner.positionY.setValueAtTime(dy, now); k.panner.positionZ.setValueAtTime(dz, now); }
        else k.panner.setPosition(dx, dy, dz);
      }
    }
  }

  /** each voice's level (peak, 0..1) before and after its distance gain, for the speaking rings and the tests */
  levels(): { id: string; inLevel: number; outLevel: number; gain: number; applied: number; state: string }[] {
    const out = [];
    for (const k of this.links.values()) {
      k.inLevel = Math.max(this.peak(k.pre), k.inLevel * 0.6);
      k.outLevel = Math.max(this.peak(k.post), k.outLevel * 0.6);
      out.push({ id: k.id, inLevel: k.inLevel, outLevel: k.outLevel, gain: k.target, applied: k.gain.gain.value, state: k.state });
    }
    return out;
  }
  /** the suite's measurement: every voice's level before and after its distance gain, read together every few ms for
   * `ms` (a short sound is caught whenever it comes): the peaks, and the median of after / before while sound arrives,
   * which is the share of it the listener hears */
  measure(ms: number): Promise<{ id: string; inMax: number; outMax: number; ratio: number; heard: number; applied: number }[]> {
    const acc = new Map<string, { inMax: number; outMax: number; r: number[] }>();
    return new Promise((done) => {
      const t0 = performance.now();
      const i = window.setInterval(() => {
        for (const k of this.links.values()) {
          const a = acc.get(k.id) ?? { inMax: 0, outMax: 0, r: [] }; acc.set(k.id, a);
          const pi = this.peak(k.pre), po = this.peak(k.post);
          a.inMax = Math.max(a.inMax, pi); a.outMax = Math.max(a.outMax, po);
          if (pi > 0.02) a.r.push(po / pi);
        }
        if (performance.now() - t0 < ms) return;
        clearInterval(i);
        done([...this.links.values()].map((k) => {
          const a = acc.get(k.id) ?? { inMax: 0, outMax: 0, r: [] }, r = a.r.sort((x, y) => x - y);
          return { id: k.id, inMax: a.inMax, outMax: a.outMax, ratio: r.length ? r[r.length >> 1] : 0, heard: r.length, applied: k.gain.gain.value };
        }));
      }, 4);
    });
  }
  get count() { return this.links.size; }
  ids() { return [...this.links.keys()]; }
  private peak(a: AnalyserNode) {
    a.getFloatTimeDomainData(this.buf);
    let m = 0; for (let i = 0; i < this.buf.length; i++) { const v = Math.abs(this.buf[i]); if (v > m) m = v; }
    return m;
  }

  // ------------------------------------------------------------------------------------------ connections
  private link(id: string, offerer: boolean): Link {
    const c = this.ctx!;
    const pc = new RTCPeerConnection({ iceServers: [] });   // this device only: no STUN, no TURN, no outside server
    this.opened++;
    if (this.stream && this.track) pc.addTrack(this.track, this.stream);
    const pre = c.createAnalyser(); pre.fftSize = 512;
    const gain = c.createGain(); gain.gain.value = 0;
    const panner = new PannerNode(c, { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0, refDistance: 1, maxDistance: 10000 });
    const post = c.createAnalyser(); post.fftSize = 512;
    gain.connect(panner); panner.connect(this.bus!); gain.connect(post);
    const k: Link = { id, pc, offerer, el: null, src: null, pre, gain, panner, post, pending: [], target: 0, inLevel: 0, outLevel: 0, state: 'new' };
    pc.onicecandidate = (e) => { if (e.candidate) this.t.signal({ from: this.t.id, to: id, kind: 'ice', data: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { k.state = pc.connectionState; if (pc.connectionState === 'failed') this.hangUp(id, true); };
    pc.ontrack = (e) => {
      const s = e.streams[0] ?? new MediaStream([e.track]);
      // (Chromium plays a remote WebRTC stream into Web Audio only while a media element also holds it: a muted one)
      const el = new Audio(); el.muted = true; el.srcObject = s; void el.play().catch(() => {});
      k.el = el;
      k.src?.disconnect();
      k.src = c.createMediaStreamSource(s); k.src.connect(pre); k.src.connect(gain);
    };
    this.links.set(id, k);
    return k;
  }
  private async call(id: string) {
    const k = this.link(id, true);
    try {
      const o = await k.pc.createOffer();
      await k.pc.setLocalDescription(o);
      this.t.signal({ from: this.t.id, to: id, kind: 'offer', data: { type: o.type, sdp: o.sdp } });
    } catch { this.hangUp(id, true); }
  }
  private hangUp(id: string, tell: boolean) {
    const k = this.links.get(id); if (!k) return;
    this.links.delete(id);
    if (tell) this.t.signal({ from: this.t.id, to: id, kind: 'bye' });
    try { k.pc.close(); } catch { /* closed */ }
    k.src?.disconnect(); k.gain.disconnect(); k.panner.disconnect();
    if (k.el) { k.el.srcObject = null; k.el = null; }
  }
  /** the other side's signalling. An offer from a player we are not keeping (out of range on our side, muted or blocked
   * is decided by sync) is answered with bye */
  private allow: (id: string) => boolean = () => true;
  setAllow(f: (id: string) => boolean) { this.allow = f; }
  private async onSignal(s: Signal) {
    if (s.kind === 'bye') { this.hangUp(s.from, false); return; }
    if (!this.on) { if (s.kind === 'offer') this.t.signal({ from: this.t.id, to: s.from, kind: 'bye' }); return; }
    try {
      if (s.kind === 'offer') {
        if (!this.allow(s.from) || (this.links.size >= MAX_VOICES && !this.links.has(s.from))) { this.t.signal({ from: this.t.id, to: s.from, kind: 'bye' }); return; }
        this.hangUp(s.from, false);
        const k = this.link(s.from, false);
        await k.pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        for (const c of k.pending.splice(0)) await k.pc.addIceCandidate(c).catch(() => {});
        const a = await k.pc.createAnswer();
        await k.pc.setLocalDescription(a);
        this.t.signal({ from: this.t.id, to: s.from, kind: 'answer', data: { type: a.type, sdp: a.sdp } });
      } else if (s.kind === 'answer') {
        const k = this.links.get(s.from); if (!k || !k.offerer) return;
        await k.pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        for (const c of k.pending.splice(0)) await k.pc.addIceCandidate(c).catch(() => {});
      } else if (s.kind === 'ice') {
        const k = this.links.get(s.from); if (!k) return;
        if (k.pc.remoteDescription) await k.pc.addIceCandidate(s.data as RTCIceCandidateInit).catch(() => {});
        else k.pending.push(s.data as RTCIceCandidateInit);
      }
    } catch { this.hangUp(s.from, true); }
  }
}
