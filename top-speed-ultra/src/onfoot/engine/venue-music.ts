// (owner, 2026-12-21 ~9:25 AM PT: "put a soft upbeat background track when ur inside diamond boulevard and a different
// track for Vega and vinnies") Each walkable venue's own background music, written here as notes and played on Web
// Audio oscillators and filtered noise: original, no samples, no recordings, nothing from a real song, and no download
// beyond this code.
//
//   - Diamond Boulevard ('lot'): soft and sunny, 96 BPM in D major: a warm electric-piano pad (sine and triangle, slow
//     attack), a round plucked bass, a brushed shaker and a rim click, and a light bell melody that comes and goes.
//   - Vega & Vinnie's ('bar'): a sports-bar groove, 118 BPM in A minor (dorian): a punchy filtered-saw bass, short
//     organ stabs on the off-beats, a four-on-the-floor kick with claps on 2 and 4, open hats, and a lead riff in the
//     chorus sections.
// Each loop is four sections of eight bars (32 bars: 80 s at 96 BPM, 65 s at 118), and every bar draws its own small
// changes (melody notes, a fill, a dropped hat) from a seeded hash of its bar number, so the 32-bar cycle doesn't
// sound like the same eight bars over and over. Played quietly (LEVEL), under the voices and the talk blips (about
// -18 dB under them), through whatever the venue routes it into (its Music level, its walls and doors), fading in over
// 2 s when it starts and out when it stops. Notes are scheduled a little ahead on a 100 ms timer, never per frame.
import {startBeat,stopBeat} from './dance-clock';
const LEVEL = 0.35;
export type MusicStyle = 'lot' | 'bar';

interface Style {
  name: string; bpm: number; bars: number; root: number;
  /** each section's chords: 8 bars, each [root semitone above the key, quality] */
  sections: [number, 'M' | 'm' | 'M7' | 'm7' | '7'][][];
  scale: number[];
}
const STYLES: Record<MusicStyle, Style> = {
  // D major: I - vi - IV - V and friends (D = MIDI 62 / 50 for the bass)
  lot: { name: 'Diamond Boulevard: Patio Lights', bpm: 96, bars: 32, root: 62, scale: [0, 2, 4, 7, 9],
    sections: [
      [[0, 'M7'], [9, 'm7'], [5, 'M7'], [7, '7'], [0, 'M7'], [9, 'm7'], [5, 'M7'], [7, '7']],
      [[0, 'M7'], [4, 'm7'], [5, 'M7'], [7, '7'], [9, 'm7'], [4, 'm7'], [2, 'm7'], [7, '7']],
      [[5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm7'], [2, 'm7'], [7, '7'], [0, 'M7'], [0, 'M7']],
      [[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7'], [5, 'M7'], [4, 'm7'], [2, 'm7'], [7, '7']],
    ] },
  // A minor (dorian): i - IV - i - v with a VII lift (A = MIDI 57 / 45 for the bass)
  bar: { name: "Vega & Vinnie's: Halftime Strut", bpm: 118, bars: 32, root: 57, scale: [0, 3, 5, 7, 10],
    sections: [
      [[0, 'm7'], [0, 'm7'], [5, '7'], [5, '7'], [0, 'm7'], [0, 'm7'], [10, 'M'], [7, 'm']],
      [[0, 'm7'], [5, '7'], [0, 'm7'], [5, '7'], [3, 'M'], [10, 'M'], [7, 'm'], [7, 'm']],
      [[5, '7'], [5, '7'], [0, 'm7'], [0, 'm7'], [10, 'M'], [10, 'M'], [7, 'm'], [0, 'm7']],
      [[0, 'm7'], [0, 'm7'], [5, '7'], [10, 'M'], [3, 'M'], [10, 'M'], [7, 'm'], [7, 'm']],
    ] },
};
const QUAL: Record<string, number[]> = { M: [0, 4, 7], m: [0, 3, 7], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10] };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** live instances (a check reads it: none in the drive, one a venue on foot) */
const live = new Set<VenueMusic>();
if (typeof window !== 'undefined') (window as unknown as { __venueMusic?: () => number }).__venueMusic = () => live.size;

export class VenueMusic {
  readonly style: Style;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private next = 0; private step = 0;
  /** notes scheduled so far, and the distinct pitches used (the checks compare the two venues) */
  notes = 0;
  private pitches = new Set<number>();
  playing = false;
  constructor(private ctx: AudioContext, private dest: AudioNode, readonly kind: MusicStyle) { this.style = STYLES[kind]; }

  /** start (after a user gesture: the context is already running), fading in over `fade` seconds */
  start(fade = 2) {
    if (this.playing) return;
    const c = this.ctx, t = c.currentTime;
    this.out = c.createGain(); this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(LEVEL, t + fade); this.out.connect(this.dest);
    if (!this.noise) { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; }
    this.playing = true; live.add(this);
    this.next = t + 0.08;
    this.pump();
    startBeat(this);
    this.timer = window.setInterval(this.pump, 100);
  }
  /** fade out over `fade` seconds and let the nodes go */
  stop(fade = 1) {
    if (!this.playing) return;
    this.playing = false; live.delete(this); stopBeat(this);
    clearInterval(this.timer); this.timer = 0;
    const o = this.out; this.out = null;
    if (!o) return;
    const t = this.ctx.currentTime;
    try { o.gain.cancelScheduledValues(t); o.gain.setValueAtTime(o.gain.value, t); o.gain.linearRampToValueAtTime(0, t + Math.max(0.05, fade)); } catch { /* closed */ }
    setTimeout(() => { try { o.disconnect(); } catch { /* gone */ } }, (fade + 0.5) * 1000);
  }
  get bpm(){return this.style.bpm}
  get beat(){
    if(!this.playing||this.ctx.state!=='running')return NaN;
    return this.step*.25+(this.ctx.currentTime-this.next)*this.style.bpm/60;
  }
  report() {
    return { name: this.style.name, kind: this.kind, bpm: this.style.bpm, playing: this.playing, gain: this.out ? +this.out.gain.value.toFixed(4) : 0, level: LEVEL,
      loopS: +(this.style.bars * 4 * 60 / this.style.bpm).toFixed(1), notes: this.notes, pitches: [...this.pitches].sort((a, b) => a - b) };
  }

  // ---- the sequencer: sixteenth notes, scheduled up to 0.4 s ahead
  private pump = () => {
    const c = this.ctx; if (!this.out || c.state === 'closed') return;
    const six = 60 / this.style.bpm / 4;
    // (the page slept: pick up from now, not a burst of everything missed)
    if (this.next < c.currentTime - 0.2) { this.step += Math.ceil((c.currentTime - this.next) / six); this.next = c.currentTime + 0.05; }
    while (this.next < c.currentTime + 0.4) { this.play(this.step, this.next, six); this.step++; this.next += six; }
  };
  private play(step: number, t: number, six: number) {
    const S = this.style, bar = Math.floor(step / 16) % S.bars, s = step % 16, sec = Math.floor(bar / 8), [cr, cq] = S.sections[sec][bar % 8];
    const r = (k: number) => hash(bar + 1, k + s * 7);
    const chord = QUAL[cq].map((i) => S.root + cr + i);
    if (this.kind === 'lot') {
      // pad: the chord on the bar, held (a soft electric piano)
      if (s === 0) for (const n of chord) this.keys(n - 12 + (n - 12 < S.root - 7 ? 12 : 0), t, six * 15, 0.09);
      if (s === 8 && r(1) < 0.5) for (const n of chord.slice(1)) this.keys(n, t, six * 7, 0.05);
      // bass: root on 1, fifth on the and of 2, a walk-up now and then
      if (s === 0) this.bass(S.root - 24 + cr, t, six * 5, 0.3, 'triangle', 900);
      if (s === 6) this.bass(S.root - 24 + cr + 7, t, six * 3, 0.22, 'triangle', 900);
      if (s === 10) this.bass(S.root - 24 + cr + (r(2) < 0.5 ? 12 : 7), t, six * 3, 0.24, 'triangle', 900);
      if (s === 14 && r(3) < 0.35) this.bass(S.root - 24 + cr + 5, t, six * 2, 0.18, 'triangle', 900);
      // shaker on every eighth, accented on the off-beat; a rim click on 2 and 4
      if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.05 : 0.028, 0.05, 7000);
      if (s === 4 || s === 12) this.rim(t, 0.07);
      // the bell melody: sections 2 and 4, notes of the scale over the chord, gaps left in
      if ((sec === 1 || sec === 3) && s % 2 === 0 && r(4) < 0.42) {
        const deg = S.scale[Math.floor(r(5) * S.scale.length)];
        this.bell(S.root + 12 + deg, t, six * 3, 0.05);
      }
    } else {
      // kick four on the floor (a soft one: a bar under the talk), claps on 2 and 4
      if (s % 4 === 0) this.kick(t, 0.32);
      if (s === 4 || s === 12) this.clap(t, 0.09);
      // open hat on the off-beats, a closed one between; a dropped hat now and then
      if (s % 4 === 2 && r(1) > 0.08) this.hat(t, 0.05, 0.16, 6000);
      else if (s % 2 === 1) this.hat(t, 0.022, 0.04, 9000);
      // bass: a syncopated root-octave line, filtered saw
      const bl = [0, -1, -1, 12, -1, -1, 0, -1, 0, -1, 7, -1, -1, 10, 12, -1][s];
      if (bl >= 0) this.bass(S.root - 24 + cr + bl, t, six * 1.6, 0.26, 'sawtooth', 700);
      // organ stabs on the and of each beat
      if (s % 4 === 2) for (const n of chord) this.organ(n, t, six * 1.2, 0.045);
      // the lead riff in sections 2 and 4 (and a fill at a section's end)
      if (((sec === 1 || sec === 3) && (s === 0 || s === 3 || s === 6 || s === 10)) || (bar % 8 === 7 && s >= 12 && s % 2 === 0)) {
        const deg = S.scale[(Math.floor(r(6) * 5) + s) % S.scale.length];
        this.lead(S.root + 12 + deg, t, six * 1.8, 0.04);
      }
    }
  }
  private note(m: number) { this.notes++; this.pitches.add(Math.round(m)); }
  private env(t: number, a: number, peak: number, d: number) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, d / 3); g.connect(this.out!); return g; }
  private osc(type: OscillatorType, f: number, t: number, end: number, to: AudioNode, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); return o; }
  private keys(m: number, t: number, dur: number, v: number) {
    this.note(m); const g = this.env(t, 0.03, v, dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(g);
    this.osc('sine', hz(m), t, t + dur + 0.6, lp); this.osc('triangle', hz(m), t, t + dur + 0.6, lp, 6);
  }
  private bell(m: number, t: number, dur: number, v: number) { this.note(m); const g = this.env(t, 0.005, v, dur); this.osc('sine', hz(m), t, t + dur + 0.4, g); this.osc('sine', hz(m) * 3, t, t + dur * 0.5, g); }
  private bass(m: number, t: number, dur: number, v: number, type: OscillatorType, cut: number) {
    this.note(m); const g = this.env(t, 0.008, v, dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = type === 'sawtooth' ? 6 : 0.7;
    lp.frequency.setValueAtTime(cut * 2, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.5, t + dur); lp.connect(g);
    this.osc(type, hz(m), t, t + dur + 0.3, lp);
  }
  private organ(m: number, t: number, dur: number, v: number) {
    this.note(m); const g = this.env(t, 0.004, v, dur);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(g);
    this.osc('square', hz(m), t, t + dur + 0.2, lp); this.osc('sawtooth', hz(m) * 2, t, t + dur + 0.2, lp, -8);
  }
  private lead(m: number, t: number, dur: number, v: number) {
    this.note(m); const g = this.env(t, 0.01, v, dur);
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = hz(m) * 2; bp.Q.value = 1.2; bp.connect(g);
    this.osc('sawtooth', hz(m), t, t + dur + 0.3, bp);
  }
  private noiseHit(t: number, v: number, dur: number, type: BiquadFilterType, f: number, q = 0.8) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = this.env(t, 0.002, v, dur); src.connect(fl).connect(g); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.1);
  }
  private hat(t: number, v: number, dur: number, f: number) { this.noiseHit(t, v, dur, 'highpass', f); }
  private rim(t: number, v: number) { this.noiseHit(t, v, 0.04, 'bandpass', 1800, 4); }
  private clap(t: number, v: number) { this.noiseHit(t, v, 0.12, 'bandpass', 1400, 1.4); this.noiseHit(t + 0.012, v * 0.7, 0.1, 'bandpass', 1100, 1.4); }
  private kick(t: number, v: number) {
    const c = this.ctx, g = this.env(t, 0.002, v, 0.22), o = c.createOscillator();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); o.connect(g); o.start(t); o.stop(t + 0.35);
  }
}
