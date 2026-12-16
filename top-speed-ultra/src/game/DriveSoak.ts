// Intervals between presented game frames. Stop on interruption so a suspended tab can't look like heat.
export const ROUTE = 'I-405 North';
const MIN = 60000;
function bucket() {
  return { frames: 0, ms: 0, calls: 0, maxCalls: 0, maxFrame: 0, slow: 0, traffic: 0, minScale: Infinity, maxScale: 0 };
}
type Bucket = ReturnType<typeof bucket>;
function mean(b: Bucket[]) {
  return b.reduce((a, x) => a + x.ms, 0) / b.reduce((a, x) => a + x.frames, 0);
}
export class DriveSoak {
  readonly minutes = Array.from({ length: 10 }, bucket);
  elapsed = 0;
  reason = '';
  metres = 0;
  memory?: { total: number; peak: number; lost: number };
  constructor(readonly setup: string) {}
  // Repeat the identical cruise schedule in every minute, including both comparison windows.
  get cruise() { return [23, 28, 31][Math.floor(this.elapsed % MIN / 20000)]; }
  get complete() { return this.elapsed >= 10 * MIN; }
  get done() { return this.complete || !!this.reason; }
  stop(reason: string) { if (!this.done) this.reason = reason; }
  frame(ms: number, calls: number, traffic: number, scale: number, distance: number) {
    if (this.done || !Number.isFinite(ms) || ms <= 0) return;
    const b = this.minutes[Math.floor(this.elapsed / MIN)];
    b.frames++; b.ms += ms; b.calls += calls; b.traffic += traffic;
    b.maxFrame = Math.max(b.maxFrame, ms);
    b.maxCalls = Math.max(b.maxCalls, calls);
    b.minScale = Math.min(b.minScale, scale); b.maxScale = Math.max(b.maxScale, scale);
    if (ms > 50) b.slow++;
    this.metres = distance;
    this.elapsed += ms;
  }
  get hint() {
    const first = mean(this.minutes.slice(0, 2)), last = mean(this.minutes.slice(8));
    if (!this.complete || !this.minutes.every(b => b.frames >= 2)) return 'Heat hint unavailable until 10 full minutes';
    const drift = Math.round((last / first - 1) * 100);
    return 'Frame time ' + (drift >= 0 ? '+' : '') + drift + '% · ' +
      (drift >= 15 ? 'possible heat or heavier scene' : 'no large slowdown');
  }
  report() {
    const mem = this.memory, rows = this.minutes.filter(b => b.frames);
    return [
      'Top Speed OC · ' + (this.complete ? 'completed' : 'INCOMPLETE · ' + (this.reason || 'in progress')),
      ROUTE + ' · moderate traffic requested · 23/28/31 m/s cruise targets, 20 s each',
      this.setup, (this.elapsed / 1000).toFixed(1) + ' s · ' + Math.round(this.metres) + ' m travelled',
      mem ? 'Estimated WebGL MB current ' + mem.total + ', peak ' + mem.peak + ', context losses ' + mem.lost : 'WebGL estimate unavailable',
      this.hint, 'First vs last two minutes. Workload and adaptive quality affect this. No temperature sensor.',
      'Minute | frames | mean/max ms | >50 ms | avg/max calls | avg cars | pixel ratio',
      ...rows.map((b) => [this.minutes.indexOf(b) + 1, b.frames, (b.ms / b.frames).toFixed(1) + '/' + b.maxFrame.toFixed(1),
        b.slow, Math.round(b.calls / b.frames) + '/' + b.maxCalls, Math.round(b.traffic / b.frames),
        b.minScale.toFixed(2) + '–' + b.maxScale.toFixed(2)].join(' | '))
    ].join('\n');
  }
}
