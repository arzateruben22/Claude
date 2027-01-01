import type { AudioEngine } from './audio/AudioEngine';
import { clamp } from './util';

// Original two-bar groove. The AudioContext keeps time between video frames.
// Use the engine's noise and short, self-terminating voices. No decoded clips.
const bass = [98, 0, 0, 147, 0, 0, 196, 0, 116.54, 0, 0, 174.61, 0, 146.83, 0, 0];
const pluck = [0, 0, 587, 0, 0, 784, 0, 698, 0, 0, 523, 587, 0, 0, 466, 0];

export class TagBeat {
  private next = 0;
  private step = 0;
  private tempo = 108;
  private out?: GainNode;
  private level = 0;

  stop() {
    if (this.out) {
      const bus = this.out;
      bus.gain.setTargetAtTime(0, bus.context.currentTime, .012);
      this.out = undefined;
    }
    this.step = this.next = this.level = 0;
  }

  tick(engine: AudioEngine, distance: number, volume: number) {
    const ctx = engine.context, bus = engine.scoreBus;
    if (!ctx || !bus || ctx.state !== 'running' || !volume || !engine.vol.master) {
      if (this.out) this.stop();
      return;
    }
    const now = ctx.currentTime;
    if (this.out?.context !== ctx) {
      this.out = ctx.createGain(); this.out.connect(bus); this.out.gain.value = 0;
      this.next = now + .01; this.level = 0;
    }
    if (this.level !== volume) {
      this.level = volume;
      this.out.gain.setTargetAtTime(volume, now, .06);
    }
    if (this.next < now) this.next = now + .005; // no catch-up flurry after a pause
    const close = clamp(1 - (distance - 7) / 65, 0, 1);
    while (this.next < now + .12) {
      const i = this.step++ % 16, t = this.next;
      this.tempo += (106 + 35 * close - this.tempo) * .32;
      this.next += 30 / this.tempo;
      if (i % 4 === 0 || i === 7 || i === 13) this.tone(ctx, t, 155, .18, .21, 54);
      if (bass[i]) this.tone(ctx, t + .025, bass[i], .19, .105);
      if (pluck[i]) this.tone(ctx, t + .008, pluck[i], .11, .038 + .018 * close);
      const clap = i % 4 === 2;
      if (clap || i % 2 || close > .7) {
        const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
        noise.buffer = engine.noiseBuffer;
        filter.type = clap ? 'bandpass' : 'highpass'; filter.frequency.value = clap ? 1550 : 7100;
        noise.connect(filter).connect(this.envelope(ctx, t, clap ? .12 : .055, clap ? .18 : .043));
        noise.start(t); noise.stop(t + .14);
      }
    }
  }

  private tone(ctx: AudioContext, t: number, hz: number, length: number, peak: number, fall?: number) {
    const o = ctx.createOscillator();
    o.type = fall ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(hz, t);
    if (fall) o.frequency.exponentialRampToValueAtTime(fall, t + .085);
    o.connect(this.envelope(ctx, t, length, peak));
    o.start(t); o.stop(t + length);
  }

  private envelope(ctx: AudioContext, t: number, length: number, peak: number) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + .005);
    env.gain.exponentialRampToValueAtTime(.0001, t + length);
    env.connect(this.out!);
    return env;
  }
}
