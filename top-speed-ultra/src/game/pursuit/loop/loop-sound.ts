// The Golden Ribbon's own music, played by the game itself: no file, no sample, nobody's tune. Four slow chords, a bass, a rising
// figure of bells over them and a soft pulse; it opens up as the ribbon lifts you, thins out for the flight and swells into the dive.
// Its eight voices are made behind the loading screen of a run that may meet it and only ever change pitch and level while driving;
// they stop for good once it has faded out, or with the run. As loud as the Music setting says (Settings, as Score.ts).
import { SOUND_DEFAULTS } from '../../settings';
const BEAT = 0.25;                                   // s a step: 120 to the minute, eight to a chord
const CHORDS = [[174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 329.63], [220, 261.63, 329.63, 493.88], [164.81, 246.94, 293.66, 392]];   // F maj7, G 6, A minor 9, E minor 7
const FIGURE = [0, 1, 2, 3, 2, 3, 1, 2];

export class LoopSound {
  private ctx: BaseAudioContext | null = null;
  private bus!: GainNode; private out!: GainNode; private vol: number = SOUND_DEFAULTS.pursuitMusic; private lift1!: BiquadFilterNode;
  private pads: OscillatorNode[] = []; private padG!: GainNode; private bass!: OscillatorNode; private bassG!: GainNode;
  private bells: { o: OscillatorNode; g: GainNode }[] = []; private pulse!: OscillatorNode; private pulseG!: GainNode;
  private on = false; private n = 0; private next = 0; private high = false; private air = 0;

  make(ctx: BaseAudioContext | null | undefined, bus: AudioNode | null) {
    if (!ctx || !bus || this.ctx === ctx) return;
    this.free(); this.ctx = ctx;
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const voice = (type: OscillatorType, to: AudioNode, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.detune.value = detune; o.connect(to); o.start(); return o; };
    this.bus = gain(this.vol / SOUND_DEFAULTS.pursuitMusic, bus); this.out = gain(0, this.bus);
    this.lift1 = ctx.createBiquadFilter(); this.lift1.type = 'lowpass'; this.lift1.frequency.value = 500; this.lift1.Q.value = 0.8; this.lift1.connect(this.out);
    this.padG = gain(0.052, this.lift1); this.pads = [0, 1, 2, 3].map((i) => voice('sawtooth', this.padG, i % 2 ? 7 : -7));
    this.bassG = gain(0, this.out); this.bass = voice('triangle', this.bassG);
    this.bells = [0, 1].map(() => { const g = gain(0, this.out); return { o: voice('sine', g), g }; });
    this.pulseG = gain(0, this.out); this.pulse = voice('sine', this.pulseG);
  }
  /** the Music setting (0..1), live: silent at 0 */
  setVolume(v: number) { this.vol = v; const c = this.ctx; if (c) this.bus.gain.setTargetAtTime(v / SOUND_DEFAULTS.pursuitMusic, c.currentTime, 0.08); }
  /** it comes: the radio is music now */
  play() {
    const c = this.ctx; if (!c) return;
    this.on = true; this.n = 0; this.high = false; this.air = 0; this.next = c.currentTime + 0.05;
    this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(0.62, c.currentTime, 0.5);
    this.lift1.frequency.setTargetAtTime(700, c.currentTime, 0.5);
  }
  /** the ribbon has you: it opens */
  lift() { const c = this.ctx; if (!c || !this.on) return; this.high = true; this.lift1.frequency.setTargetAtTime(3400, c.currentTime, 1.6); this.out.gain.setTargetAtTime(0.95, c.currentTime, 0.8); }
  push() { const c = this.ctx; if (c && this.on) this.lift1.frequency.setTargetAtTime(5200, c.currentTime, 0.7); }
  /** in the air: only the bells and the chord are left, for the length of it */
  fly(slow: number) { const c = this.ctx; if (!c || !this.on) return; this.air = c.currentTime + 1.3 / slow; this.lift1.frequency.setTargetAtTime(900, c.currentTime, 0.2); this.lift1.frequency.setTargetAtTime(6000, this.air, 0.4); }
  /** it fades out over `fade` s, and its voices end with it */
  stop(fade: number) { const c = this.ctx; if (!c || !this.on) return; this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(0, c.currentTime, fade / 3); this.end(c.currentTime + fade * 1.6); }
  /** once a frame: the next steps, a little ahead of time */
  update() {
    const c = this.ctx; if (!c || !this.on || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;                    // (the page was away)
    while (this.next < c.currentTime + 0.18) {
      const t = this.next, k = this.n % 8, chord = CHORDS[(this.n >> 3) % 4], flying = t < this.air;
      if (k === 0) { for (let i = 0; i < this.pads.length; i++) this.pads[i].frequency.setTargetAtTime(chord[i], t, 0.03); this.bass.frequency.setTargetAtTime(chord[0] / 2, t, 0.01); }
      if (this.high && !flying && k % 2 === 0) { this.bassG.gain.setTargetAtTime(k % 4 ? 0.15 : 0.24, t, 0.012); this.bassG.gain.setTargetAtTime(0.03, t + 0.16, 0.08); }
      if (this.high || k % 2 === 0) {
        const b = this.bells[this.n % 2], f = chord[FIGURE[k]] * (this.high ? 4 : 2) * (k === 3 && this.high ? 1.5 : 1);
        b.o.frequency.setValueAtTime(f, t); b.g.gain.setTargetAtTime(this.high ? 0.085 : 0.06, t, 0.004); b.g.gain.setTargetAtTime(0, t + 0.03, flying ? 0.3 : 0.13);
      }
      if (this.high && !flying && k % 4 === 0) { this.pulse.frequency.setValueAtTime(120, t); this.pulse.frequency.exponentialRampToValueAtTime(44, t + 0.11); this.pulseG.gain.setTargetAtTime(0.42, t, 0.003); this.pulseG.gain.setTargetAtTime(0, t + 0.09, 0.05); }
      this.n++; this.next += BEAT;
    }
  }
  /** the run is over: silence, at once */
  free() { if (this.ctx) this.end(0); }
  private end(at: number) {
    const last = this.bus;
    this.pulse.onended = () => last.disconnect();
    for (const o of [...this.pads, this.bass, ...this.bells.map((b) => b.o), this.pulse]) o.stop(at);
    if (!at) last.disconnect();
    this.pads = []; this.bells = []; this.ctx = null; this.on = false;
  }
}
