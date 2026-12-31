// Every sound is synthesized with the Web Audio API: there are no recordings to load.
// The engine is a V8 firing at 4 pulses per revolution: stacked saw and square voices through a soft clipper and a
// throttle-opened filter, with a lumpy idle, intake noise under load, pops on lift-off, a rev limiter and shift cuts.

import { pageAway, rest, rising, speaker, wake } from './pageSound';
import { clamp } from '../util';
import { PursuitSound, type Over, type PursuitHear } from './pursuitSound';

export interface AudioState {
  rpm: number; throttle: number; speed: number; slip: number; limiter: boolean; scrape: number; cockpit: boolean;
  reverse?: boolean;               // backing up (reverse gear, or rolling backwards)
}

// The engine's voice for one frame: what update() sends to the oscillators, filter and gains. `rev` is how far into
// reverse the sound is (0 forward, 1 reversing; update() eases it over about a third of a second).
// (owner, 2026-12-16: "fix the reverse sound to not sound so sharp when reversing") backing up is the brake held at a
// standstill, which drives the reverse gear at full throttle, so the engine ran to the redline with the filter wide
// open and the limiter chopping it 22 times a second. Reversing, the voice is about half the revs above idle, much
// darker, quieter and smooth at the limiter, with no turbo whine or exhaust pops. At rev 0 it is the forward voice
// exactly as before.
export function engineVoice(s: Pick<AudioState, 'rpm' | 'throttle' | 'limiter'>, rev = 0) {
  const r = clamp(rev, 0, 1);
  const rpm = s.rpm - r * (s.rpm - 1000) * 0.5;                 // the pitch: half the revs above idle
  const load = clamp(s.throttle, 0, 1) * (1 - r * 0.6);
  const f = (rpm / 60) * 4;                                       // V8 firing frequency
  const bright = 380 + s.rpm * 0.22 + load * 500;
  return {
    f, rpm, load,
    glide: 0.012 + r * 0.05,                                      // the pitch's time constant (s): softer in reverse
    filterHz: bright + (Math.min(bright, 260 + rpm * 0.16 + load * 500) - bright) * r,
    // (owner, 2026-12-21, "make the acceleration less loud", then "lower the acceleration volume still": the first cut took
    // only 2.4 dB off full throttle. Now about 10 dB off it and 7 off a cruise on a phone's speaker, so about half as loud:
    // the throttle's share of the level 0.24 -> 0.02, and the throttle opens the filter far less (3,600 -> 500 Hz), because
    // most of the loudness of a hard pull was its brightness, where a phone's speaker is strongest)
    gain: (0.15 + load * 0.02 + (rpm / 8000) * 0.06) * (1 - r * 0.35),
    chop: s.limiter && r < 0.5,                                   // the limiter's on-off bounce
    turbo: load * clamp((rpm - 2500) / 4000, 0, 1) * 0.012 * (1 - r),
    pops: r < 0.5,
  };
}

// The wind's and the tyres' level by speed (m/s). To 100 mph as they always were. Past it they climb gently, all the way to the
// fastest car's 402 mph (179.7 m/s). Until 2026-12-28 the wind went on as the square of the speed: over the engine from about
// 120 mph, 11 dB over it at 200 (tools/drive-loudness.mjs). The owner: "make the acceleration noise quieter when ur going like
// 200mph". (tests/reverse-sound.mjs holds both)
const KNEE = 44.7;
export function windLevel(v: number) {
  const a = clamp(v, 0, KNEE) / 90;
  return a * a * 0.42 + 0.03 * clamp((v - KNEE) / KNEE, 0, 1) + 0.02 * clamp((v - 2 * KNEE) / 90.3, 0, 1);
}
export function tyreLevel(v: number) { return clamp(v, 0, KNEE) / 90 * 0.32 + 0.02 * clamp((v - KNEE) / 135, 0, 1); }

// (owner, 2026-12-07: "make the soundtrack louder and engine noise quieter") the engine's bus sits about 5 dB under
// what the Engine slider says; the music's own levels went up by about as much (Score.ts, MenuMusic.ts); 0.55 -> 0.46 with
// the owner's third ask, 2026-12-21
const ENGINE_TRIM = 0.46;
// the radio's bus: what the Radio volume slider is scaled by (0.55 until the owner's Sunday list, 2026-12-17: "make the
// music more louder"; with the radio default at 0.85, settings.ts SOUND_DEFAULTS, the radio sits about 6 dB higher)
export const MUSIC_BUS = 0.8;
// Pursuit's shout (pursuitSound.ts) by the sliders: SHOUT is as loud as it ever gets, reached at the sliders' defaults and
// never passed, so nothing turned up makes it louder in a pair of headphones; from there down it falls with them, to nothing.
// 0.55 is 7 to 8 dB over the mix around it, as loud as a loud song. 0.85 is 11 dB over it, and the most there is room for under
// -1 dBFS (both measured: tests/heat5-shout.mjs)
export const SHOUT = 0.55;
const shoutLevel = (v: { master: number; ambient: number }) => SHOUT * Math.min(1, v.master * v.ambient / 0.56);
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode; private engineBus!: GainNode; private ambientBus!: GainNode;
  private voices: { osc: OscillatorNode; mult: number }[] = [];
  private lfo!: OscillatorNode; private lfoDepth!: GainNode; private am!: GainNode;
  private eng!: GainNode; private engFilter!: BiquadFilterNode; private cabin!: BiquadFilterNode;
  private intake!: BiquadFilterNode; private intakeGain!: GainNode;
  private turbo!: OscillatorNode; private turboGain!: GainNode;
  private roll!: GainNode; private rollF!: BiquadFilterNode;
  private screech!: GainNode; private wind!: GainNode; private windF!: BiquadFilterNode;
  private scrapeG!: GainNode;
  private noise!: AudioBuffer;
  private rainG: GainNode | null = null;
  // the OC Hypercar's systems: Ground Lock's fan whine, the compressor's hum (THRUST is the jump only: its hop has its
  // own whoosh, hop(); the held thrust's hiss and roar went with Cold Thrust on 2026-11-16)
  private fanG: GainNode | null = null; private fanOsc: OscillatorNode | null = null; private fanNoiseF: BiquadFilterNode | null = null; private fanNoiseG: GainNode | null = null;
  private compG: GainNode | null = null;
  private thrustQuiet = true;      // the last values setThrust applied were all zero (so every other car costs nothing)
  private muffleF: BiquadFilterNode | null = null;
  musicBus: GainNode | null = null;
  private shoutBus!: GainNode; private over!: Over;
  scoreBus: GainNode | null = null;    // Pursuit's music (Score.ts): follows the master volume, outside the muffle
  get context() { return this.ctx; }
  get noiseBuffer() { return this.noise; }
  // 20 kHz is open; lower is muffled (Ultra Realism at speed)
  setMuffle(hz: number) { if (this.ctx && this.muffleF) this.muffleF.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.25); }
  // Ultra Realism's heartbeat (owner, 2026-12-29: "a heavy heartbeat in the background"): two low thumps, past the muffle, faster and harder as k
  // goes from 0 to 1. Called each frame of a drive: the next beat is set down only when its time comes, so a pause stops it.
  private beatAt = 0; private beats = 0;
  get heartbeats() { return this.beats; }
  heart(k: number) {
    const ctx = this.ctx, to = this.scoreBus; if (!ctx || !to || k < 0.03) { this.beatAt = 0; return; }
    const now = ctx.currentTime; if (now < this.beatAt) return;
    this.beatAt = now + 60 / (84 + 40 * k); this.beats++;
    const thump = (at: number, hz: number, vol: number, len: number) => {
      const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; f.connect(g); g.connect(to);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.016); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      // (the triangle an octave up is what a phone's small speaker can play of it)
      for (const [type, m, v] of [['sine', 1, 1], ['triangle', 2.02, 0.55]] as [OscillatorType, number, number][]) { const o = ctx.createOscillator(), a = ctx.createGain(); a.gain.value = v; o.type = type; o.frequency.setValueAtTime(hz * m * 1.7, at); o.frequency.exponentialRampToValueAtTime(hz * m, at + 0.07); o.connect(a); a.connect(f); o.start(at); o.stop(at + len + 0.02); if (m > 2) o.onended = () => { f.disconnect(); g.disconnect(); }; }
    };
    const v = 0.55 + 0.75 * k; thump(now + 0.01, 52, v, 0.24); thump(now + 0.01 + 0.2 - 0.04 * k, 44, v * 0.72, 0.3);
  }
  setMusicVolume(v: number) { if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(v * MUSIC_BUS, this.ctx.currentTime, 0.1); }
  setRain(w: number) { if (this.ctx && this.rainG) this.rainG.gain.setTargetAtTime(w * 0.16, this.ctx.currentTime, 0.4); }
  private lastThrottle = 0; private popT = 0; private limT = 0;
  rev = 0;                           // 0 forward .. 1 reversing, eased (engineVoice)
  vol = { master: 0.8, engine: 0.6, ambient: 0.7 };   // settings.ts defaults() / SOUND_DEFAULTS set these
  get ready() { return !!this.ctx; }

  // must be called from a click or key press (browsers only start audio on a gesture)
  start() {
    if (this.ctx) { wake(this.ctx); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    // (Pursuit's shout goes past the compressor, and what comes out of it steps back for the shout: pursuitSound.ts)
    const rest = ctx.createGain(); comp.connect(rest); rest.connect(speaker(ctx));
    this.shoutBus = ctx.createGain(); this.shoutBus.gain.value = shoutLevel(this.vol); this.shoutBus.connect(speaker(ctx)); this.over = { to: this.shoutBus, rest: rest.gain };
    // Ultra Realism's muffling: everything outside the radio goes through this
    this.muffleF = ctx.createBiquadFilter(); this.muffleF.type = 'lowpass'; this.muffleF.frequency.value = 20000; this.muffleF.Q.value = 0.5; this.muffleF.connect(comp);
    this.master = ctx.createGain(); this.master.connect(this.muffleF);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.5; this.musicBus.connect(comp);
    this.scoreBus = ctx.createGain(); this.scoreBus.gain.value = this.vol.master; this.scoreBus.connect(comp);
    this.engineBus = ctx.createGain(); this.engineBus.connect(this.master);
    this.ambientBus = ctx.createGain(); this.ambientBus.connect(this.master);
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2.2; }
    this.noise = buf;
    // engine
    this.cabin = ctx.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 6000; this.cabin.connect(this.engineBus);
    this.eng = ctx.createGain(); this.eng.gain.value = 0; this.eng.connect(this.cabin);
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.Q.value = 0.9; this.engFilter.connect(this.eng);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.4); }
    shaper.curve = curve; shaper.connect(this.engFilter);
    this.am = ctx.createGain(); this.am.gain.value = 0.8; this.am.connect(shaper);
    const mix: [OscillatorType, number, number][] = [['sawtooth', 1, 0.34], ['sawtooth', 2.003, 0.12], ['square', 0.5, 0.2], ['sine', 0.25, 0.34], ['triangle', 3.01, 0.05]];
    for (const [type, mult, gain] of mix) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 60 * mult;
      const g = ctx.createGain(); g.gain.value = gain; o.connect(g); g.connect(this.am); o.start();
      this.voices.push({ osc: o, mult });
    }
    this.lfo = ctx.createOscillator(); this.lfo.type = 'triangle'; this.lfo.frequency.value = 8;
    this.lfoDepth = ctx.createGain(); this.lfoDepth.gain.value = 0.25; this.lfo.connect(this.lfoDepth); this.lfoDepth.connect(this.am.gain); this.lfo.start();
    const loop = (filter: BiquadFilterNode, bus: AudioNode, gain = 0) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const g = ctx.createGain(); g.gain.value = gain; src.connect(filter); filter.connect(g); g.connect(bus); src.start(); return g;
    };
    this.intake = ctx.createBiquadFilter(); this.intake.type = 'bandpass'; this.intake.Q.value = 1.3;
    this.intakeGain = loop(this.intake, this.am);
    this.turbo = ctx.createOscillator(); this.turbo.type = 'sine'; this.turbo.frequency.value = 3000;
    this.turboGain = ctx.createGain(); this.turboGain.gain.value = 0; this.turbo.connect(this.turboGain); this.turboGain.connect(this.engineBus); this.turbo.start();
    // tyres, wind, freeway
    this.rollF = ctx.createBiquadFilter(); this.rollF.type = 'lowpass'; this.rollF.frequency.value = 500; this.roll = loop(this.rollF, this.ambientBus);
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1900; sf.Q.value = 5; this.screech = loop(sf, this.ambientBus);
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 600; this.windF.Q.value = 0.5; this.wind = loop(this.windF, this.ambientBus);
    const scf = ctx.createBiquadFilter(); scf.type = 'bandpass'; scf.frequency.value = 2600; scf.Q.value = 1.5; this.scrapeG = loop(scf, this.ambientBus);
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 220; loop(hf, this.ambientBus, 0.05);   // the freeway's low hum
    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500; this.rainG = loop(rf, this.ambientBus, 0);   // rain on the roof
    this.applyVolumes();
  }

  // the OC Hypercar's sounds, built the first time setThrust has something to play (so no other car pays for them):
  // Ground Lock, a whine that rises with the fans' spin, with a breath of noise; the compressor, a faint hum while it
  // recharges
  private buildThrust(ctx: AudioContext) {
    const loop = (filter: BiquadFilterNode, bus: AudioNode) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(filter); filter.connect(g); g.connect(bus); src.start(); return g;
    };
    this.fanOsc = ctx.createOscillator(); this.fanOsc.type = 'sawtooth'; this.fanOsc.frequency.value = 400;
    const ff = ctx.createBiquadFilter(); ff.type = 'lowpass'; ff.frequency.value = 1800; ff.Q.value = 2;
    this.fanG = ctx.createGain(); this.fanG.gain.value = 0; this.fanOsc.connect(ff); ff.connect(this.fanG); this.fanG.connect(this.engineBus); this.fanOsc.start();
    this.fanNoiseF = ctx.createBiquadFilter(); this.fanNoiseF.type = 'bandpass'; this.fanNoiseF.frequency.value = 900; this.fanNoiseF.Q.value = 1.2; this.fanNoiseG = loop(this.fanNoiseF, this.engineBus);
    const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 120; cf.Q.value = 3; this.compG = loop(cf, this.engineBus);
  }
  // whether the hypercar's sound nodes exist yet (for the tests)
  get thrustBuilt() { return !!this.fanG; }

  // Founder Fire (vehicle/FounderFire.ts): a low roar under the engine while it burns, two bands of the shared noise (a
  // deep one that is the body of it, a breathy one that opens with the speed) with a slow flutter, built the first time
  // it lights. Quiet: it sits under the engine's own voice. No Math.random (the game's draws stay the same with it off)
  private fireG: GainNode | null = null; private fireLowF: BiquadFilterNode | null = null; private fireAirG: GainNode | null = null; private fireAirF: BiquadFilterNode | null = null;
  private fireQuiet = true;
  fires = 0;                         // (tests) the whooshes asked for
  private buildFire(ctx: AudioContext) {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.engineBus);
    const band = (type: BiquadFilterType, hz: number, q: number, rate: number, at: number) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.noise; src.loop = true; src.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q;
      src.connect(f); f.connect(g); g.connect(out); src.start(0, at); return { f, g };
    };
    const low = band('lowpass', 130, 0.8, 0.5, 0.31), air = band('bandpass', 620, 0.7, 0.8, 1.07);
    low.g.gain.value = 1; air.g.gain.value = 0;
    // the flutter: the roar breathing about four times a second, a third of its level
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.type = 'triangle'; lfo.frequency.value = 4.3; depth.gain.value = 0.3; lfo.connect(depth); depth.connect(low.g.gain); lfo.start();
    this.fireG = out; this.fireLowF = low.f; this.fireAirF = air.f; this.fireAirG = air.g;
  }
  // level: 0 out .. 1 whole; grow: 0 at 150 mph .. 1 at 260; every frame while driving (nothing is sent once it is out)
  setFire(level: number, grow: number, throttle: number) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const l = clamp(level, 0, 1), g = clamp(grow, 0, 1), quiet = l === 0;
    if (quiet && this.fireQuiet) return;
    if (!this.fireG) this.buildFire(ctx);
    this.fireQuiet = quiet;
    const t = ctx.currentTime;
    this.fireG!.gain.setTargetAtTime(l * (0.16 + 0.12 * g) * (0.8 + 0.2 * clamp(throttle, 0, 1)), t, quiet ? 0.12 : 0.08);
    this.fireLowF!.frequency.setTargetAtTime(110 + 120 * g, t, 0.2);
    this.fireAirF!.frequency.setTargetAtTime(480 + 520 * g, t, 0.2); this.fireAirG!.gain.setTargetAtTime(0.10 + 0.22 * g, t, 0.2);
  }
  // it lights: a low whoosh, noise swept up and away over a soft thud
  fireWhoosh() {
    this.fires++;
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; src.playbackRate.value = 0.7; f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(140, t); f.frequency.exponentialRampToValueAtTime(760, t + 0.2); f.frequency.exponentialRampToValueAtTime(190, t + 0.75);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.14); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    src.connect(f); f.connect(g); g.connect(this.engineBus); src.start(t, 0.6); src.stop(t + 0.85);
    this.tone(54, 0.4, 0.3, 'sine', this.engineBus);
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.scoreBus?.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.engineBus.gain.setTargetAtTime(this.engineOff ? 0 : this.vol.engine * ENGINE_TRIM, t, 0.05);
    this.ambientBus.gain.setTargetAtTime(this.vol.ambient, t, 0.05);
    this.shoutBus.gain.setTargetAtTime(shoutLevel(this.vol), t, 0.05);
  }

  // Pursuit's own sounds (pursuitSound.ts): the sirens by heat, the helicopter, the jets, the nitro, the rims, the radio.
  // Built as a run begins (the radio's recordings, where there are any, are decoded then), gone as it is left
  pursuit: PursuitSound | null = null;
  beginPursuit() {
    this.endPursuit(); if (!this.ctx) return;
    const p = this.pursuit = new PursuitSound(this.ctx, this.ambientBus, this.noise, this.over);
    void import('./radioClips').then((m) => p.load(m.CLIPS, m.clipId)).catch(() => undefined);
  }
  endPursuit() { this.pursuit?.dispose(); this.pursuit = null; }
  chaseSound(what: 'burst' | 'fire' | 'boom' | 'six' | 'flyover', link = 1) { if (what === 'fire') this.pursuit?.fire(link); else this.pursuit?.[what](); }
  /** Unstoppable Heat's own sounds, decoded while Heat 5 is held, so nothing is as it begins */
  prepareSix() { const p = this.pursuit; if (!p || p.asked) return; p.asked = true; void import('./radioClips').then((m) => p.load(m.SIX, m.clipId)).catch(() => undefined); }
  radioSay(id: string, from: string, text: string, show: number, shout = false) { return this.pursuit?.say(id, from, text, show, shout && shoutLevel(this.vol) > 0, this.rise) ?? 0; }
  hearPursuit(dt: number, h: PursuitHear | null) { if (h) this.pursuit?.update(dt, h); else this.pursuit?.hush(); }

  private held = false;
  suspend() { this.held = true; if (this.ctx) rest(this.ctx); }
  resume() { this.held = false; if (this.ctx) wake(this.ctx); }
  /** there to be played on, without waking it: a station picked in a pause's settings is heard once you drive on */
  tunable() { if (this.ctx && this.held) return; this.start(); if (this.held) this.suspend(); }
  /** s until the sound is up again after you had left the page */
  get rise() { return this.ctx ? rising(this.ctx) : 0; }
  // the engine's level off (getting out: the engine stops as the door opens) or back (Drive on), eased so it never
  // cuts in or out (2026-12-21, "super smooth")
  private engineOff = false;
  engineFade(on: boolean) {
    if (!this.ctx || this.engineOff === !on) return;
    this.engineOff = !on;
    const t = this.ctx.currentTime, g = this.engineBus.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.setTargetAtTime(on ? this.vol.engine * ENGINE_TRIM : 0, t, on ? 0.45 : 0.18);
  }
  // the driver's door's latch, synthesized (no audio files): a short click and a low knock as it shuts; opening, the
  // click alone. A butterfly door adds the gas strut's soft hiss. While the walk holds the game's sound (suspend), the
  // latch plays on its own small context (repair round, 2026-12-21: waking the game's context for it let the radio,
  // the freeway hum, the rain and the Pursuit score play for 0.9 s and cut off): the held context stays suspended.
  private fx: { ctx: AudioContext; out: GainNode } | null = null;
  private fxIdle = 0;
  latch(open: boolean, kind: 'swing' | 'butterfly' = 'swing') {
    if (!this.ctx || pageAway()) return;
    let ctx: AudioContext = this.ctx, out: AudioNode = this.ambientBus;
    if (this.held) {
      if (!this.fx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const c = new AC(), g = c.createGain(); g.gain.value = this.vol.master * this.vol.ambient; g.connect(speaker(c));
        this.fx = { ctx: c, out: g };
      }
      ctx = this.fx.ctx; out = this.fx.out;
      wake(ctx, true);
      clearTimeout(this.fxIdle);
      this.fxIdle = window.setTimeout(() => { if (this.fx) rest(this.fx.ctx); }, 2000);
      this.latches++;
    }
    this.burst(0.05, 'highpass', 3200, open ? 0.1 : 0.14, 1.2, undefined, out, ctx);
    if (!open) { this.tone(110, 0.16, 0.22, 'sine', out, ctx); this.burst(0.12, 'lowpass', 700, 0.18, 0.8, undefined, out, ctx); }
    if (kind === 'butterfly') this.burst(open ? 0.7 : 0.5, 'bandpass', open ? 900 : 1400, 0.05, 1.4, open ? 1500 : 800, out, ctx);
  }
  private latches = 0;
  /** test hook: the game's context (suspended while the walk holds it), the latch's own, and how many latches it played */
  state() { return { held: this.held, game: this.ctx?.state ?? null, latch: this.fx?.ctx.state ?? null, latches: this.latches }; }
  silence() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    for (const g of [this.eng, this.roll, this.screech, this.wind, this.scrapeG, this.turboGain, this.intakeGain, this.fanG, this.fanNoiseG, this.compG, this.fireG]) g?.gain.setTargetAtTime(0, t, 0.05);
    this.thrustQuiet = true; this.fireQuiet = true; this.endPursuit();
  }

  // the hypercar's systems, every frame while driving: the fans' spin (0..1) and whether the compressor is filling the
  // tank. All zero again after all zero (every car but the hypercar in Free Drive, and the hypercar idling full):
  // nothing is sent, and nothing is built until there is
  setThrust(fan: number, charging: boolean) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const fn = clamp(Number.isFinite(fan) ? fan : 0, 0, 1);
    const quiet = fn === 0 && !charging;
    if (quiet && this.thrustQuiet) return;
    if (!this.fanG) this.buildThrust(ctx);
    this.thrustQuiet = quiet;
    const t = ctx.currentTime;
    this.fanOsc!.frequency.setTargetAtTime(400 + fn * 800, t, 0.12);
    this.fanG!.gain.setTargetAtTime(fn * 0.035, t, 0.08);
    this.fanNoiseF!.frequency.setTargetAtTime(600 + fn * 900, t, 0.12);
    this.fanNoiseG!.gain.setTargetAtTime(fn * 0.06, t, 0.08);
    this.compG!.gain.setTargetAtTime(charging ? 0.03 : 0, t, 0.3);
  }
  // the tank reaching full: a soft tick
  tankFull() { this.tone(1900, 0.05, 0.05, 'sine', this.engineBus); }
  // a Pursuit pickup taken (pickups.ts): a short two-note chime
  // Pursuit's intro: a patrol car's siren, made here (two detuned oscillators through a band-pass), rising over `rise`
  // seconds and wailing once before it fades. One at a time; sirenStop() fades it at once (a skipped intro).
  private sirenG: GainNode | null = null;
  sirens = 0;                        // (tests) how many were asked for
  siren(rise = 1.4, dur = 2.6, level = 1) {
    this.sirens++;
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    this.sirenStop();
    const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.9;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * level, t + rise * 0.6); g.gain.linearRampToValueAtTime(0.075 * level, t + rise);
    g.gain.setValueAtTime(0.075 * level, t + dur - 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g); g.connect(this.ambientBus);
    for (const [type, mult] of [['sawtooth', 1], ['square', 1.006]] as [OscillatorType, number][]) {
      const o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(480 * mult, t); o.frequency.exponentialRampToValueAtTime(1280 * mult, t + rise);
      o.frequency.exponentialRampToValueAtTime(720 * mult, t + rise + (dur - rise) * 0.55); o.frequency.exponentialRampToValueAtTime(1180 * mult, t + dur);
      const og = ctx.createGain(); og.gain.value = 0.5; o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
    this.sirenG = g;
    setTimeout(() => { if (this.sirenG === g) this.sirenG = null; try { g.disconnect(); } catch { /* gone */ } }, (dur + 0.2) * 1000);
  }
  sirenStop() {
    const g = this.sirenG, ctx = this.ctx; if (!g || !ctx) return;
    this.sirenG = null;
    g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
  }
  pickup() { this.tone(1320, 0.12, 0.07, 'sine', this.engineBus); this.tone(1980, 0.2, 0.045, 'triangle', this.engineBus); }
  // Cops & Robbers' paint: a soft round "bloop" as the mitt tosses a ball, a wet "splat" where it lands (`count` 1..3
  // climbs a step for each splash that counts toward the bag), and the bag popping loose. Toy sounds, all of them.
  private glide(from: number, to: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    const ctx = this.ctx; if (!ctx || !this.engineBus || pageAway()) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.engineBus); o.start(t); o.stop(t + dur + 0.03);
  }
  bloop(k = 1) { this.glide(210, 520, 0.13, 0.22 * k); this.glide(420, 1040, 0.1, 0.05 * k, 'triangle', 0.02); }
  splat(k = 1, count = 0) {
    this.burst(0.2, 'lowpass', 1500, 0.4 * k, 0.8, 260, this.engineBus); this.glide(300, 90, 0.16, 0.24 * k);
    if (count) this.glide(523 * [1, 1.26, 1.5][Math.min(2, count - 1)], 540 * [1, 1.26, 1.5][Math.min(2, count - 1)], 0.24, 0.12, 'triangle', 0.05);
  }
  // the round's big moments (the fun pass, 2026-12-22): the bag is yours, the bag is gone, the Cop shaken off; the Cop's
  // breath on your neck (a low double beat, quicker as it closes) and the last seconds' ticks. All synthesized
  tagSting(up: boolean) { (up ? [523, 659, 784] : [392, 294]).forEach((f, i) => this.glide(f, f * 1.01, up ? 0.2 : 0.3, 0.16, 'triangle', i * (up ? 0.07 : 0.14))); }
  shook() { this.glide(330, 990, 0.28, 0.16, 'triangle'); this.burst(0.3, 'bandpass', 900, 0.2, 0.8, 3200, this.engineBus!); }
  beat(k: number) { this.glide(92, 58, 0.11, 0.2 + 0.18 * k); this.glide(78, 50, 0.12, 0.14 + 0.12 * k, 'sine', 0.13); }
  tick(k = 0) { this.glide(1180 + 240 * k, 1100 + 240 * k, 0.05, 0.09, 'triangle'); }
  pop3() { [523, 659, 784, 1047].forEach((f, i) => this.glide(f, f * 1.01, 0.22, 0.13, 'triangle', i * 0.06)); this.glide(140, 60, 0.3, 0.3); }
  // the Autopilot (pursuit/Drops.ts): taking the wheel, three clear notes climbing over a soft swell of air; handing it back, the
  // same three falling to a chime that hangs
  autopilot(takes: boolean) {
    if (takes) this.burst(0.7, 'bandpass', 500, 0.28, 0.8, 2600, this.engineBus);
    const n = takes ? [659.26, 987.77, 1318.5] : [1318.5, 987.77, 1567.98];
    n.forEach((f, i) => { this.bell(f, takes ? 0.5 : i === 2 ? 1.3 : 0.6, 0.09, i * (takes ? 0.075 : 0.16)); });
  }
  // a gem taken: a bright double ping, a step higher for each in the line (a pentatonic, so any order sings); silver, lower and short
  gem(k: number, gold: boolean) {
    const f = (gold ? 1046.5 : 698.46) * Math.pow(2, [0, 2, 4, 7, 9][(k - 1) % 5] / 12);
    this.bell(f, gold ? 0.55 : 0.25, 0.085, 0); if (gold) this.bell(f * 1.5, 0.7, 0.06, 0.07);
  }
  // a struck note that keeps its pitch
  private bell(freq: number, dur: number, gain: number, wait: number) {
    const ctx = this.ctx; if (!ctx || pageAway()) return;
    const t = ctx.currentTime + wait;
    for (const [m, k] of [[1, 1], [2.76, 0.22]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq * m; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (m > 1 ? 0.4 : 1));
      o.connect(g); g.connect(this.engineBus); o.start(t); o.stop(t + dur + 0.02);
    }
  }
  // a pickup used (owner's Sunday list, 2026-12-17: effects you can feel): an original sting, all synthesized here, one
  // per item: a rising three-note figure on two detuned voices (a fifth over its root) through a filter that opens, over
  // a low swell and an air whoosh. Clear Path climbs bright and quick, Focus Time is lower and slower with a falling
  // tail (the world slowing), Locked In is a short hard double hit. On the music's bus side of the mix (it plays over
  // the engine); returns the notes played (the suite reads them)
  abilitySting(id: 'clear' | 'focus' | 'grip'): number[] {
    const ctx = this.ctx; if (!ctx || pageAway()) return [];
    const t0 = ctx.currentTime, out = this.scoreBus ?? this.master;
    const shape = id === 'clear' ? { root: 523.25, steps: [0, 4, 7, 12], gap: 0.055, len: 0.32, sweep: 5200, type: 'sawtooth' as OscillatorType }
      : id === 'focus' ? { root: 392, steps: [0, 7, 3, -5], gap: 0.11, len: 0.6, sweep: 2200, type: 'triangle' as OscillatorType }
      : { root: 466.16, steps: [0, 12, 0, 12], gap: 0.07, len: 0.22, sweep: 3600, type: 'square' as OscillatorType };
    const bus = ctx.createGain(); bus.gain.value = 0.16; bus.connect(out);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(600, t0); f.frequency.exponentialRampToValueAtTime(shape.sweep, t0 + shape.gap * shape.steps.length + 0.05); f.connect(bus);
    const notes: number[] = [];
    shape.steps.forEach((st, i) => {
      const hz = shape.root * Math.pow(2, st / 12), t = t0 + i * shape.gap; notes.push(+hz.toFixed(2));
      for (const [mult, det, g0] of [[1, -6, 0.5], [1.5, 7, 0.22]] as const) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = shape.type; o.frequency.setValueAtTime(hz * mult, t); o.detune.value = det;
        if (id === 'focus' && i === shape.steps.length - 1) o.frequency.exponentialRampToValueAtTime(hz * mult * 0.7, t + shape.len);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + shape.len);
        o.connect(g); g.connect(f); o.start(t); o.stop(t + shape.len + 0.03);
      }
    });
    // the low swell and the whoosh under it
    this.tone(id === 'focus' ? 55 : 82.4, 0.45, 0.22, 'sine', bus);
    if (id === 'grip') { this.tone(116.5, 1.6, 0.12, 'sawtooth', bus); this.burst(0.18, 'bandpass', 2600, 0.5, 9, 1900, bus); }      // (the tyres bite, and a hum that settles)
    if (id === 'clear') { this.tone(41.2, 0.9, 0.5, 'sine', bus); this.burst(1.1, 'lowpass', 300, 0.55, 0.7, 2600, bus); }           // (the wave goes out)
    this.burst(0.4, 'bandpass', 500, 0.5, 1.2, id === 'focus' ? 260 : 3200, bus);
    return notes;
  }
  // Clear Path: a car thrown aside ahead of you: its tyres, softer the further off, one every tenth of a second at most
  private squealT = 0;
  spinOut(away: number) {
    const t = this.ctx?.currentTime ?? 0; if (t - this.squealT < 0.1) return; this.squealT = t;
    const k = clamp(1 - away / 260, 0.12, 1);
    this.burst(0.75, 'bandpass', 1500 + Math.random() * 500, 0.2 * k, 7, 780, this.engineBus); this.burst(0.3, 'lowpass', 520, 0.3 * k, 0.8, 140, this.engineBus);
  }
  // Thrust Hop: the jets' whoosh at take-off; the landing: a thump through the springs and a tyre chirp
  hop() { this.burst(0.55, 'bandpass', 700, 0.55, 0.7, 180, this.engineBus); this.tone(48, 0.25, 0.4, 'sine', this.engineBus); }
  land(vz: number, speed: number) {
    const k = clamp(vz / 8, 0.2, 1);
    this.tone(70, 0.22, 0.55 * k); this.burst(0.18, 'lowpass', 900, 0.5 * k, 0.8);
    if (speed > 3) this.burst(0.22, 'bandpass', 1900, clamp(0.12 + speed / 200, 0.12, 0.4) * k, 5);
  }

  update(dt: number, s: AudioState) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, k = 0.03;
    this.rev += ((s.reverse ? 1 : 0) - this.rev) * (1 - Math.exp(-dt / 0.12));
    const ev = engineVoice(s, this.rev), f = ev.f, load = ev.load;
    for (const v of this.voices) v.osc.frequency.setTargetAtTime(f * v.mult, t, ev.glide);
    this.lfo.frequency.setTargetAtTime(f / 4, t, 0.02);
    this.lfoDepth.gain.setTargetAtTime(0.28 * (1 - load * 0.7) * clamp(2500 / ev.rpm, 0.2, 1), t, k);
    this.engFilter.frequency.setTargetAtTime(ev.filterHz, t, k);
    let gain = ev.gain;
    // the limiter bounces the engine on and off (not in reverse: there it was the sharp buzz)
    if (ev.chop) { this.limT += dt; gain *= Math.floor(this.limT * 22) % 2 ? 0.25 : 1; }
    this.eng.gain.setTargetAtTime(gain, t, 0.015);
    this.intake.frequency.setTargetAtTime(f * 2.6, t, k);
    this.intakeGain.gain.setTargetAtTime(0.03 + load * 0.02, t, k);
    this.turbo.frequency.setTargetAtTime(1800 + ev.rpm * 0.55, t, 0.08);
    this.turboGain.gain.setTargetAtTime(ev.turbo, t, 0.1);
    this.cabin.frequency.setTargetAtTime(s.cockpit ? 4200 : 9000, t, 0.2);
    // lift off from high revs: pops and crackles in the exhaust
    if (ev.pops && this.lastThrottle > 0.6 && s.throttle < 0.1 && s.rpm > 4200) this.popT = 0.9;
    if (!ev.pops) this.popT = 0;
    this.lastThrottle = s.throttle;
    if (this.popT > 0) { this.popT -= dt; if (Math.random() < dt * 14) this.pop(0.1 + Math.random() * 0.16); }
    const v = s.speed;
    this.roll.gain.setTargetAtTime(tyreLevel(v), t, 0.1);
    this.rollF.frequency.setTargetAtTime(240 + v * 9, t, 0.1);
    this.screech.gain.setTargetAtTime(clamp((s.slip - 0.09) * 4, 0, 1) * clamp(v / 15, 0, 1) * 0.3, t, 0.05);
    this.wind.gain.setTargetAtTime(windLevel(v), t, 0.1);
    this.windF.frequency.setTargetAtTime(300 + v * 14, t, 0.1);
    this.scrapeG.gain.setTargetAtTime(clamp(s.scrape, 0, 1) * 0.55, t, 0.03);
  }

  private burst(dur: number, filterType: BiquadFilterType, freq: number, gain: number, q = 1, sweepTo?: number, bus?: AudioNode, on?: AudioContext) {
    const ctx = on ?? this.ctx; if (!ctx || pageAway()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const fl = ctx.createBiquadFilter(); fl.type = filterType; fl.frequency.setValueAtTime(freq, t); fl.Q.value = q;
    if (sweepTo) fl.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(bus || this.ambientBus);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', bus?: AudioNode, on?: AudioContext) {
    const ctx = on ?? this.ctx; if (!ctx || pageAway()) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.ambientBus); o.start(t); o.stop(t + dur + 0.02);
  }

  pop(level: number) { this.burst(0.05, 'bandpass', 900 + Math.random() * 900, level, 1.2, undefined, this.engineBus); }
  shift() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.eng.gain.cancelScheduledValues(t); this.eng.gain.setValueAtTime(0.12, t);
    this.tone(70, 0.09, 0.25, 'sine', this.engineBus);
    this.pop(0.25);
  }
  // the automatic's own change under power (Game.speedFeel, 2026-12-21: "a small thump on each shift"): the engine's level
  // drops by a quarter for the moment the drive is cut (update() brings it back in a few hundredths) and a soft, low thud
  // goes with it: a third of a paddle shift's tone (0.08 against 0.25) and none of its crack. On the engine's bus, so the
  // Engine slider and ENGINE_TRIM hold it too; the engine itself is never raised. `k`: 0..1, how hard the car was pulling
  gearThump(k: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.eng.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value * 0.75, t);
    this.tone(66, 0.08, 0.08 * k, 'sine', this.engineBus);
    this.burst(0.05, 'lowpass', 380, 0.03 * k, 0.7, undefined, this.engineBus);
  }
  passBy(rel: number, lateral: number, big: boolean) {
    const level = clamp((Math.abs(rel) / 40) * (3 / Math.max(1.5, lateral)), 0, 1) * 0.5;
    if (level < 0.03) return;
    this.burst(big ? 0.9 : 0.6, 'bandpass', big ? 900 : 1600, level, 0.8, big ? 220 : 380);
  }
  crash(intensity: number) {
    const k = clamp(intensity / 25, 0.15, 1);
    this.burst(0.7, 'lowpass', 2400, 0.9 * k, 0.7);
    this.tone(55, 0.35, 0.8 * k);
    for (const fq of [420, 690, 1130, 1790]) this.tone(fq * (0.9 + Math.random() * 0.2), 0.9, 0.06 * k, 'triangle');
  }
  thump(intensity: number) { this.tone(80, 0.15, clamp(intensity / 10, 0.05, 0.4)); this.burst(0.25, 'bandpass', 2600, clamp(intensity / 12, 0.05, 0.4), 1.5); }
}
