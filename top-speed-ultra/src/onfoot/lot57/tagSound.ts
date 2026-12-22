// The paint's toy sounds on the walking page (the drive's own audio sleeps while you walk): a round "bloop" as the mitt
// tosses a ball, a wet "splat" where it lands (climbing a step for each that counts toward the bag), the bag popping
// loose, and a bright four notes when it is yours. The same figures as AudioEngine.bloop, splat and pop3.
type Bus = { ctx: AudioContext; out: AudioNode } | null;

function glide({ ctx, out }: NonNullable<Bus>, from: number, to: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.03);
}
export function tagSound(bus: Bus, kind: 'bloop' | 'splat' | 'pop' | 'win', k = 1, count = 0) {
  if (!bus) return;
  if (kind === 'bloop') { glide(bus, 210, 520, 0.13, 0.22 * k); glide(bus, 420, 1040, 0.1, 0.05 * k, 'triangle', 0.02); }
  else if (kind === 'splat') {
    glide(bus, 300, 90, 0.16, 0.26 * k); glide(bus, 900, 180, 0.09, 0.09 * k, 'triangle');
    if (count) { const f = 523 * [1, 1.26, 1.5][Math.min(2, count - 1)]; glide(bus, f, f * 1.03, 0.24, 0.12, 'triangle', 0.05); }
  } else if (kind === 'pop') { glide(bus, 140, 60, 0.3, 0.3); glide(bus, 523, 330, 0.25, 0.12, 'triangle'); }
  else [523, 659, 784, 1047].forEach((f, i) => glide(bus, f, f * 1.01, 0.22, 0.13, 'triangle', i * 0.06));
}
