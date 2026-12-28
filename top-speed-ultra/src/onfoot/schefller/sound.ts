// The Schefller, inside: its sounds, all made here (no recordings): the lift's two-note bell, doors on their rails,
// the motor, a room's quiet, Mezz purring. The audio starts the first time you walk in and is closed when you leave.
import { pageAway, speaker, wake } from '../../game/audio/pageSound';
export class HouseSound {
  private ctx: AudioContext | null = null; private out: GainNode | null = null; private noise: AudioBuffer | null = null;
  private motor: { g: GainNode; o: OscillatorNode } | null = null; private room: GainNode | null = null; private purrG: GainNode | null = null;
  played: Record<string, number> = {};
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running') wake(this.ctx); return; }
    try {
      const c = this.ctx = new AudioContext(), out = this.out = c.createGain(); out.gain.value = 0; out.connect(speaker(c));
      const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.96 + (Math.random() * 2 - 1) * 0.28; d[i] = b; }
      const loop = (f: number, q: number, type: BiquadFilterType = 'lowpass') => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(l).connect(g).connect(out); s.start(); return g; };
      this.room = loop(210, 0.6);
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 58; const g = c.createGain(); g.gain.value = 0; o.connect(g).connect(out); o.start(); this.motor = { g, o };
      const p = loop(170, 2.4), am = c.createOscillator(), depth = c.createGain(); am.type = 'sawtooth'; am.frequency.value = 24; depth.gain.value = 0; am.connect(depth).connect(p.gain); am.start(); this.purrG = depth;
    } catch { this.ctx = null; }
  }
  private hit(name: string) { this.played[name] = (this.played[name] ?? 0) + 1; return this.ctx && this.out && !pageAway() ? this.ctx : null; }
  private tone(f: number, at: number, len: number, level: number) { const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.out!); o.start(t); o.stop(t + len + 0.05); }
  /** up: rising; down: falling */
  ding(up: boolean) { if (!this.hit('ding')) return; const [a, b] = up ? [659, 880] : [880, 659]; this.tone(a, 0, 1.1, 0.16); this.tone(a * 2.01, 0, 0.5, 0.04); this.tone(b, 0.22, 1.5, 0.15); this.tone(b * 2.01, 0.22, 0.6, 0.035); }
  press() { if (this.hit('press')) this.tone(1180, 0, 0.09, 0.07); }
  doors(heavy = false) { const c = this.hit('doors'); if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; f.type = 'bandpass'; f.frequency.setValueAtTime(heavy ? 300 : 620, t); f.frequency.linearRampToValueAtTime(heavy ? 190 : 900, t + 0.7); f.Q.value = 0.8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.12); g.gain.linearRampToValueAtTime(0, t + 0.78); s.connect(f).connect(g).connect(this.out!); s.start(t); s.stop(t + 0.85); }
  meow() { const c = this.hit('meow'); if (!c) return; const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.12); o.frequency.linearRampToValueAtTime(470, t + 0.42); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.16); f.frequency.linearRampToValueAtTime(800, t + 0.42); f.Q.value = 2.2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.06); g.gain.linearRampToValueAtTime(0, t + 0.45); o.connect(f).connect(g).connect(this.out!); o.start(t); o.stop(t + 0.5); }
  /** every frame: the master level (0 paused), the lift's speed (0..1), how near a purring cat is, whether you're in */
  update(volume: number, speed: number, purr: number, inside: boolean) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    this.out!.gain.setTargetAtTime(volume, t, 0.05); this.motor!.g.gain.setTargetAtTime(speed * 0.07, t, 0.12); this.motor!.o.frequency.setTargetAtTime(46 + speed * 34, t, 0.2); this.room!.gain.setTargetAtTime(inside ? 0.16 : 0, t, 0.4); this.purrG!.gain.setTargetAtTime(purr * 0.55, t, 0.15);
  }
  dispose() { const c = this.ctx; this.ctx = null; this.out = null; this.motor = null; this.room = null; this.purrG = null; this.noise = null; void c?.close().catch(() => {}); }
}
