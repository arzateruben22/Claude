// What the chase sounds like (Pursuit, crazier, 2026-12-22; the brief's section 5). All of it is made here, by code: the
// sirens, one more of them with every heat; the helicopter from Heat 3, over you from Heat 4; the jets' roar that rises
// over the three seconds of their call and breaks as they pass; the nitro's rush; bare rims on the road; and the police
// radio: a click, a breath of static, a garbled voice (or the owner's own recording of the line), a click.
//
// Under the music and never sharp: the sirens keep to 500 to 1,500 Hz through a band-pass, everything fades with distance,
// and the sirens and the rotor step back while the radio talks. It goes through the ambient slider. The voices are built
// once as a run begins and only their levels move after that, so nothing is loaded or decoded while you drive.
//
// One thing is over everything: Heat 5's shouted warning (owner, 2026-12-27: "a super loud voice effect"; radio/heat5.mp3).
// It has a way out of its own, past the compressor that would hold it down, and all the rest (music, engine, sirens) steps
// back for it and comes back over a second. How loud it can get is fixed (`Over`, AudioEngine): the slider's end is its end.

import { clamp } from '../util';
import { bytesOf } from './bytes';
import { lengthOf, speak, SPEAKERS } from './radioVoice';

/** what it is told each frame */
export interface PursuitHear {
  heat: number; near: number; side: number;      // m to the nearest unit (-1 none); -1..1 left to right of you
  units: number; calm: boolean;                  // units out; a breath between waves
  light: number;                                 // 0 no searchlight, 1 it hunts, 2 on you
  jets: number;                                  // s to the pass once it is called, else -1
  flat: number; nitro: number; link: number; v: number;      // s left; the chain; m/s
  six?: boolean;                                 // Unstoppable Heat: the black planes hold over you
}
/** the shout's own way out, and the level of all the rest, which steps back for it */
export interface Over { to: AudioNode; rest: AudioParam }
interface Siren { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode; pan: StereoPannerNode | null; level: number; from: number }

/** the sirens by heat: from which heat, how it sings (Hz, how far, how often a second), its level, its place left to right */
export const SIRENS = [
  { from: 1, type: 'sawtooth' as OscillatorType, hz: 860, swing: 380, rate: 0.24, level: 0.05, pan: 0 },       // the wail of the unit on you
  { from: 2, type: 'sawtooth' as OscillatorType, hz: 930, swing: 300, rate: 2.3, level: 0.03, pan: 0.35 },     // a yelp beside it
  { from: 3, type: 'square' as OscillatorType, hz: 690, swing: 240, rate: 0.17, level: 0.02, pan: -0.55 },     // a slow deep one further back
  { from: 4, type: 'sawtooth' as OscillatorType, hz: 1010, swing: 330, rate: 0.31, level: 0.028, pan: -0.3 },  // a second wail, out of step
  { from: 5, type: 'square' as OscillatorType, hz: 780, swing: 260, rate: 1.7, level: 0.02, pan: 0.6 },        // and a second yelp: the whole county
] as const;
export const ROTOR = [0, 0, 0, 0.24, 0.95, 1.1] as const;     // the helicopter's level by heat (the news one far off at Heat 3)
const RADIO = 0.36;                        // the police radio's level
export const STEP_BACK = 0.2;              // what is left of everything else under the shout (-14 dB)
const ANSWER = 0.8, ANSWER_BACK = 0.35;     // the driver's line after it: its level, and what is left of everything else under it (-9 dB)
const HOT = 6;                             // how hard the made voice is driven when it has to shout
const ROTOR_HZ = 11.5;                     // blade beats a second
/** how loud a siren is this far away (m): full beside you, a third at 100 m, a murmur when none is in sight */
export const distance = (m: number) => (m < 0 ? 0.16 : clamp(1 / (1 + (m / 45) ** 1.5), 0.16, 1));

/** Unstoppable Heat's effects: their levels, and s from the slam to the voice */
export const SIX = { cut: 0.9, slam: 0.75, riser: 0.28, fly: 0.5, planes: 0.13, wait: 0.5 };
/** `b`, its last 0.7 s faded into its first: a loop with no seam (the encoder's silence at both ends left out) */
export function round(ctx: BaseAudioContext, b: AudioBuffer) {
  const sr = b.sampleRate, a = Math.round(0.06 * sr), x = Math.round(0.7 * sr), n = b.length - 2 * a - x, out = ctx.createBuffer(b.numberOfChannels, n, sr);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const s = b.getChannelData(c), d = out.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = i < x ? s[a + i] * Math.sin((i / x) * Math.PI / 2) + s[a + n + i] * Math.cos((i / x) * Math.PI / 2) : s[a + i];
  }
  return out;
}

export class PursuitSound {
  readonly out: GainNode;
  private readonly sirens: Siren[] = []; private readonly sirenBus: GainNode;
  private readonly rotor: GainNode; private readonly rotorF: BiquadFilterNode;
  private readonly roar: GainNode; private readonly roarF: BiquadFilterNode;
  private readonly rush: GainNode; private readonly rushF: BiquadFilterNode;
  private readonly rims: GainNode;
  private readonly hum: OscillatorNode; private readonly humG: GainNode;                       // the boom's body, the nitro's thump
  private readonly voice: OscillatorNode; private readonly voiceG: GainNode; private readonly form1: BiquadFilterNode; private readonly form2: BiquadFilterNode;
  private readonly hiss: GainNode; private readonly stat: GainNode; private readonly radio: GainNode; private readonly shout: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly clips = new Map<string, AudioBuffer>(); private playing: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private quiet = true; private talk = 0; private boomed = 0; private wasNear = -1; private rel = 0;
  dead = false;
  /** who is driving, for the answer to Heat 5's shout (owner, 2026-12-29: "a very cool, cocky, confident way of saying ... Pa Que Sepan",
   *  then "just for Chad", then dropped for now): with a radio/heat5-<driver>.mp3 it plays, right after the radio's own, over the rest of the mix. No file: no line */
  driver = '';
  private answer: { src: AudioBufferSourceNode; gain: GainNode; end: number } | null = null;
  /** s until the driver has said it (0: nobody is) */
  get answering() { return this.answer ? Math.max(0, this.answer.end - this.ctx.currentTime) : 0; }
  /** s until the shout, and the driver's answer if there is one, are over: Heat 5's song waits for it */
  get shouting() { return Math.max(this.answering, this.shoutEnd - this.ctx.currentTime, 0); }
  private shoutEnd = 0;
  private reply(at: number) {
    const clip = this.clips.get('heat5-' + this.driver); if (!clip) return;
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), R = this.over.rest, end = at + clip.duration;
    gain.gain.value = ANSWER; src.buffer = clip; src.connect(gain); gain.connect(this.over.to); src.start(at); this.answer = { src, gain, end };
    R.setTargetAtTime(ANSWER_BACK, at - 0.05, 0.05); R.setTargetAtTime(1, end, 0.12);
  }
  private hushAnswer() {
    const a = this.answer, t = this.ctx.currentTime; this.answer = null; if (!a || a.end < t) return;
    a.gain.gain.setTargetAtTime(0, t, 0.012); try { a.src.stop(t + 0.1); } catch { /* it had ended */ }
  }
  said: { id: string; clip: boolean; secs: number; shout: boolean }[] = [];     // (tests)

  constructor(private readonly ctx: BaseAudioContext, bus: AudioNode, noise: AudioBuffer, private readonly over: Over) {
    const G = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const F = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
    const O = (type: OscillatorType, hz: number, to: AudioNode | AudioParam) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to as AudioNode); o.start(); this.sources.push(o); return o; };
    const N = (rate: number, to: AudioNode) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, rate * 0.7 % 1.5); this.sources.push(s); return s; };
    this.out = G(1, bus);
    this.sirenBus = G(1, this.out);
    for (const s of SIRENS) {
      const pan = 'createStereoPanner' in ctx ? ctx.createStereoPanner() : null; if (pan) { pan.pan.value = s.pan; pan.connect(this.sirenBus); }
      const gain = G(0, pan ?? this.sirenBus), f = F('bandpass', 1050, 0.8, F('lowpass', 1900, 0.5, gain));
      const osc = O(s.type, s.hz, f), depth = ctx.createGain(); depth.gain.value = s.swing; depth.connect(osc.frequency);
      const lfo = O(s.rate > 1 ? 'triangle' : 'sine', s.rate, depth);
      this.sirens.push({ osc, lfo, gain, pan, level: s.level, from: s.from });
    }
    // the rotor: noise and a low tone, opened by each blade (a sawtooth's fall, so it slaps and dies away)
    this.rotor = G(0, this.out); this.rotorF = F('lowpass', 900, 0.6, this.rotor);
    const blade = G(0.42, this.rotorF); const beat = ctx.createGain(); beat.gain.value = 0.42; beat.connect(blade.gain); O('sawtooth', -ROTOR_HZ, beat);
    N(0.55, F('bandpass', 420, 0.7, blade)); O('triangle', 58, G(0.5, blade)); O('triangle', 187, G(0.035, this.rotorF));
    // the jets and the nitro: two rushes of air; the rims: a grinding band
    this.roar = G(0, this.out); this.roarF = F('bandpass', 300, 0.6, this.roar); N(0.8, this.roarF);
    this.rush = G(0, this.out); this.rushF = F('bandpass', 900, 0.7, this.rush); N(1.15, this.rushF);
    this.rims = G(0, this.out); N(1.4, F('bandpass', 2300, 3, this.rims)); O('square', 71, F('bandpass', 560, 4, G(0.5, this.rims)));
    this.humG = G(0, this.out); this.hum = O('sine', 46, this.humG);
    // the radio: buzz and hiss through two formants, then the little speaker: thin, clipped, narrow
    this.radio = G(RADIO, this.out); this.shout = G(0, over.to);
    const W = (drive: number) => { const c = new Float32Array(257), w = ctx.createWaveShaper(); for (let i = 0; i < 257; i++) c[i] = Math.tanh((i / 128 - 1) * drive); w.curve = c; return w; }, clip = W(3.2);
    // (the made voice shouting, when there is no recording: driven hard, which is also what keeps it inside the ceiling)
    const hot = W(HOT); this.radio.connect(hot); hot.connect(this.shout);
    clip.connect(F('highpass', 480, 0.7, F('lowpass', 2900, 0.8, this.radio)));
    this.voiceG = G(0, clip); this.form1 = F('bandpass', 500, 5, this.voiceG); this.form2 = F('bandpass', 1500, 7, this.voiceG);
    this.voice = O('sawtooth', 120, this.form1); this.voice.connect(this.form2);
    this.hiss = G(0, clip); N(1.6, F('bandpass', 2400, 0.9, this.hiss));
    this.stat = G(0, F('bandpass', 1700, 0.5, this.radio)); N(1.3, this.stat);
  }

  /** the recordings, decoded while the run is being prepared; a line without one keeps the made voice */
  async load(clips: Record<string, string>, id: (path: string) => string) {
    for (const [path, url] of Object.entries(clips)) {
      try { const b = await this.ctx.decodeAudioData(await bytesOf(url)); if (this.dead) return; this.clips.set(id(path), b); } catch { /* the made voice, then */ }
    }
  }

  /** once a frame while the run is on */
  update(dt: number, h: PursuitHear) {
    if (this.dead) return;
    const t = this.ctx.currentTime; this.quiet = false;
    this.hold(!!h.six); this.talk = Math.max(0, this.talk - dt); this.boomed = Math.max(0, this.boomed - dt);
    // (how fast the nearest one closes: its siren sings a little higher coming, lower going)
    if (h.near >= 0 && this.wasNear >= 0 && dt > 0) this.rel += (clamp((this.wasNear - h.near) / dt, -30, 30) - this.rel) * Math.min(1, dt * 3);
    this.wasNear = h.near;
    const duck = this.talk > 0 ? 0.5 : 1, d = distance(h.near), room = h.calm ? 0.65 : 1;
    this.sirenBus.gain.setTargetAtTime(duck * room, t, 0.15);
    for (let i = 0; i < this.sirens.length; i++) {
      const s = this.sirens[i], on = h.heat >= s.from && h.units > 0;
      s.gain.gain.setTargetAtTime(on ? s.level * (i === 0 ? d : 0.35 + 0.65 * d) : 0, t, on ? 0.5 : 0.9);
      s.osc.detune.setTargetAtTime(clamp(this.rel * 5, -120, 120) * (i < 2 ? 1 : 0.4), t, 0.2);
    }
    this.sirens[0].pan?.pan.setTargetAtTime(clamp(h.side, -1, 1) * 0.6, t, 0.2);
    const air = ROTOR[h.six ? 3 : clamp(h.heat, 0, 5)] * (h.light === 2 ? 1.15 : h.light === 1 || h.heat === 3 ? 1 : 0.7);
    this.rotor.gain.setTargetAtTime(air * 0.17 * duck, t, 0.7);
    this.rotorF.frequency.setTargetAtTime(h.heat <= 3 ? 520 : h.light === 2 ? 1500 : 1150, t, 0.4);
    // the jets come: a low roar that rises and opens over the call's three seconds
    if (this.boomed <= 0) {
      const u = h.jets >= 0 ? clamp(1 - h.jets / 3, 0, 1) : 0;
      this.roar.gain.setTargetAtTime(u * u * 0.3, t, 0.12); this.roarF.frequency.setTargetAtTime(240 + 900 * u * u, t, 0.12);
    }
    const n = h.nitro > 0 ? Math.min(1, h.nitro * 2) * (0.8 + 0.12 * clamp(h.link, 1, 3)) : 0;
    this.rush.gain.setTargetAtTime(n * 0.15, t, n ? 0.05 : 0.3); this.rushF.frequency.setTargetAtTime(700 + 700 * n + 6 * h.v, t, 0.15);
    this.rims.gain.setTargetAtTime(h.flat > 0 ? 0.075 * clamp(h.v / 25, 0, 1) * Math.min(1, h.flat * 2) : 0, t, 0.05);
  }

  /** the pass: the sky breaks, and the roar goes off after them */
  boom() {
    if (this.dead) return; const t = this.ctx.currentTime; this.boomed = 3;
    const g = this.roar.gain, f = this.roarF.frequency; g.cancelScheduledValues(t); f.cancelScheduledValues(t);
    g.setTargetAtTime(0.5, t, 0.03); g.setTargetAtTime(0, t + 0.35, 0.75); f.setTargetAtTime(1500, t, 0.04); f.setTargetAtTime(170, t + 0.2, 0.7);
    this.thud(0.5, 58, 30, 0.5);
  }
  // ---- Unstoppable Heat (owner, 2026-12-29). Its page and voice have the air, so the cut, the slam and the riser take the shout's way out,
  // each at a level that leaves the voice its room under the ceiling; the jets and the planes are part of the mix, like the helicopter
  asked = false;                             // (its recordings are on their way)
  private shots: { src: AudioBufferSourceNode; gain: GainNode }[] = []; private planes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private shot(id: string, to: AudioNode, level: number, at: number, from = 0) {
    const clip = this.clips.get(id); if (!clip) return;
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), one = { src, gain }; gain.gain.value = level; src.buffer = clip; src.connect(gain); gain.connect(to); src.start(at, from);
    this.shots.push(one); src.onended = () => { const i = this.shots.indexOf(one); if (i >= 0) this.shots.splice(i, 1); };
  }
  /** the line is cut (its snap is 0.8 s into the file), and the page slams down on it */
  six() { if (this.dead) return; const t = this.ctx.currentTime, to = this.over.to; this.shot('brake-line-cut', to, SIX.cut, t, 0.74); this.shot('comic-slam', to, SIX.slam, t + 0.02, 0.2); }
  /** the jets come over you from behind */
  flyover() { if (!this.dead) this.shot('fighter-flyover', this.out, SIX.fly, this.ctx.currentTime, 0.1); }
  /** the planes overhead: the recording's end laid over its own start, so it goes round without a seam */
  private hold(on: boolean) {
    const t = this.ctx.currentTime;
    if (!on) { const p = this.planes; this.planes = null; if (p) { p.gain.gain.setTargetAtTime(0, t, 0.4); try { p.src.stop(t + 2); } catch { /* it had ended */ } } return; }
    const clip = this.clips.get('spyplane-overhead'); if (this.planes || !clip) return;
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = round(this.ctx, clip); src.loop = true; gain.gain.value = 0; src.connect(gain); gain.connect(this.out); src.start();
    gain.gain.setTargetAtTime(SIX.planes, t, 1.2); this.planes = { src, gain };
  }
  /** a nitro fires: a thump under the rush, harder in a chain */
  fire(link: number) { this.thud(0.22 + 0.05 * clamp(link, 1, 3), 96, 48, 0.16); }
  /** the strip: four tyres at once */
  burst() { this.thud(0.4, 130, 52, 0.1); }
  private thud(level: number, from: number, to: number, fall: number) {
    if (this.dead) return; const t = this.ctx.currentTime, g = this.humG.gain, f = this.hum.frequency;
    g.cancelScheduledValues(t); f.cancelScheduledValues(t); f.setTargetAtTime(from, t, 0.002); f.setTargetAtTime(to, t + 0.02, fall * 0.6); g.setTargetAtTime(level, t, 0.006); g.setTargetAtTime(0, t + 0.05, fall);
  }

  /** a recording, through a level of its own, so it can be faded out by itself */
  private play(clip: AudioBuffer, to: AudioNode, at: number) {
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(); src.buffer = clip; src.connect(gain); gain.connect(to); src.start(at);
    this.playing = { src, gain }; return src;
  }
  /** the recording that plays is over: faded in a few hundredths of a second, never cut dead (that ticks) */
  private cut() {
    const p = this.playing, t = this.ctx.currentTime; this.playing = null; if (!p) return;
    p.gain.gain.setTargetAtTime(0, t, 0.012); try { p.src.stop(t + 0.1); } catch { /* it had ended */ }
  }
  /** the shout has the air for `secs` s: everything else steps back at once, and comes back over a second. 0: no shout, or it is over now */
  private clear(secs: number) {
    const t = this.ctx.currentTime, S = this.shout.gain, R = this.over.rest; S.cancelScheduledValues(t); R.cancelScheduledValues(t);
    if (secs) { S.setTargetAtTime(1, t, 0.003); R.setTargetAtTime(STEP_BACK, t, 0.02); }
    S.setTargetAtTime(0, t + secs, 0.02); R.setTargetAtTime(1, t + secs, 0.35);
  }
  /** the radio says a line: at most `show` s of it, clicks and all; `shout`: over everything, `wait` s from now (the page's sound is still coming up). Returns how long it talks (s). */
  say(id: string, from: string, text: string, show: number, shout = false, wait = 0) {
    if (this.dead || (!shout && this.answering > 0)) return 0;      // (the driver is talking: the line is on the screen)
    this.hushAnswer();
    const t = this.ctx.currentTime, V = this.voiceG.gain, H = this.hiss.gain, S = this.stat.gain, P = this.voice.frequency, A = this.form1.frequency, B = this.form2.frequency;
    for (const p of [V, H, S, P, A, B]) p.cancelScheduledValues(t);
    V.setTargetAtTime(0, t, 0.005); H.setTargetAtTime(0, t, 0.005);
    this.cut();
    const clip = this.clips.get(id), done = (secs: number) => {
      this.talk = secs; this.clear(shout ? secs : 0); this.shoutEnd = shout ? t + secs : 0; this.said.push({ id, clip: !!clip, secs, shout }); if (this.said.length > 40) this.said.shift();
      return secs;
    };
    if (clip && shout) {     // (it has its own clicks and static, so it starts now, with the fifth star)
      S.setTargetAtTime(0, t, 0.005);
      if (id === 'heat6') { wait += SIX.wait; this.shot('heat6-riser', this.over.to, SIX.riser, t + wait - 0.3); }      // (the snap and the slam first; the riser swells under it)
      this.play(clip, this.shout, t + wait);
      const secs = done(wait + clip.duration); if (id === 'heat5') this.reply(t + secs + 0.3); return secs;
    }
    const open = 0.16; let secs = 0;
    if (clip) {
      this.radio.gain.setTargetAtTime(RADIO, t, 0.01);
      this.play(clip, this.radio, t + open).stop(t + open + show * 1.5); secs = Math.min(clip.duration, show * 1.5);
    } else {
      const line = speak(text, SPEAKERS[from] ?? SPEAKERS.Dispatch, show - open - 0.14), a = t + open; secs = lengthOf(line);
      for (const s of line) {
        const at = a + s.at; P.setTargetAtTime(s.hz, at, 0.02); A.setTargetAtTime(s.f1, at, 0.016); B.setTargetAtTime(s.f2, at, 0.016);
        V.setTargetAtTime(s.loud * 0.9, at, 0.01); H.setTargetAtTime(s.hiss * 0.2, at, 0.006);
      }
      // (one voice as loud as the next: a high one came out twice as loud, and Heat 3's line drowned Heat 4's helicopter)
      this.radio.gain.setTargetAtTime((shout ? 1 : RADIO) * (SPEAKERS[from] ?? SPEAKERS.Dispatch).level, t, 0.01);
      V.setTargetAtTime(0, a + secs, 0.02); H.setTargetAtTime(0, a + secs, 0.02);
    }
    // the key goes down (a click, static), the static sinks under the voice, the key comes up
    S.setTargetAtTime(0.42, t, 0.002); S.setTargetAtTime(0.1, t + 0.02, 0.012); S.setTargetAtTime(0.05, t + open, 0.03);
    S.setTargetAtTime(0.34, t + open + secs + 0.02, 0.004); S.setTargetAtTime(0, t + open + secs + 0.07, 0.014);
    return done(open + secs + 0.1);
  }

  /** everything down to nothing (a pause, the run's end); the next update brings it back */
  hush() {
    if (this.quiet || this.dead) return; this.quiet = true; this.talk = this.boomed = 0; const t = this.ctx.currentTime;
    for (const s of this.sirens) { s.gain.gain.cancelScheduledValues(t); s.gain.gain.setTargetAtTime(0, t, 0.08); }
    for (const g of [this.rotor, this.roar, this.rush, this.rims, this.humG, this.voiceG, this.hiss, this.stat]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.06); }
    this.hold(false); for (const s of this.shots) { s.gain.gain.setTargetAtTime(0, t, 0.02); try { s.src.stop(t + 0.15); } catch { /* it had ended */ } } this.shots = [];
    this.cut(); this.hushAnswer(); this.shoutEnd = 0; this.clear(0);
  }
  /** the run is left: its voices stop, so a menu or Free Drive pays nothing for them */
  dispose() {
    if (this.dead) return; this.hush(); this.clear(0); this.dead = true;
    const end = this.ctx.currentTime + 0.4; for (const s of this.sources) { try { s.stop(end); } catch { /* not started */ } }
    setTimeout(() => { try { this.out.disconnect(); this.shout.disconnect(); } catch { /* gone */ } }, 600);
  }
}
