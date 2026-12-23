// The room spills through open doors. The tire wash follows the pavement outside,
// strongest on Orangewood and next to the two legs of Dupont.
import { PLAN } from './coords';
import { VenueMusic } from '../engine/venue-music';

export function roomMix(x: number, z: number, open: boolean, share: number, night: number) {
  const S = PLAN.shed;
  const outside = Math.hypot(Math.max(S.x0 - x, 0, x - S.x1), Math.max(S.z0 - z, 0, z - S.z1));
  const yard = Math.max(0, Math.min(1, (x - S.x1 + 1) / 4)) * Math.max(0, Math.min(1, (27 - x) / 7, (12 - z) / 6, (z + 48) / 6));
  const doors = Math.min(Math.hypot(x + 35, z - S.z0), Math.hypot(x + 41, z - S.z1),
    Math.hypot(x - S.x1, Math.max(0, -38.2 - z, z + 11.2)));
  const spill = open ? Math.max(1 / (1 + doors * .16), 1 / (1 + outside * .65)) : 0;
  const road = Math.min(Math.abs(z + 55), Math.abs(x - PLAN.dupontWestKerb), Math.abs(x - PLAN.dupontEastKerb));
  return {
    voices: open ? Math.sqrt(share) * Math.max(spill, .78 * yard) : 0,
    music: spill, cutoff: 550 + 4500 * spill,
    street: (.2 + .8 * Math.min(1, outside / 2)) * (1 - .39 * night) / (1 + road * .055),
  };
}

type Mix = ReturnType<typeof roomMix>;

// Audio only starts after input. All the sources are synthesized locally, including the venue's own music (owner,
// 2026-12-21: "a soft upbeat background track when ur inside diamond boulevard"; engine/venue-music.ts), which
// replaced the game's Coast station here: one music at a time, heard from the Shed and its doors. No new downloads or voices created on a frame tick.
export class PatioSound {
  private ctx?: AudioContext;
  private tune?: VenueMusic;
  private live = false;
  private next = 0;
  private voices!: GainNode;
  private road!: GainNode;
  private music!: GainNode;
  private wall!: BiquadFilterNode;
  private master!: GainNode;
  private mix?: Mix;
  private muted = false;
  private ambient = .7;
  private station = .6;
  private volume = .8;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem('tsu.settings') ?? '{}');
      const level = (v: unknown, d: number) => typeof v === 'number' ? Math.max(0, Math.min(1, v)) : d;
      this.ambient = level(s.ambient, this.ambient);
      this.station = level(s.music, this.station);
      this.volume = level(s.master, this.volume);
    } catch { /* default levels on the standalone page */ }
    if (!this.volume || (!this.ambient && !this.station) || !window.AudioContext) return;
    window.addEventListener('pointerdown', this.start, true);
    window.addEventListener('keydown', this.start, true);
    document.addEventListener('visibilitychange', this.visibility);
  }

  /** (2026-12-21, Chad's "Fan Club") the level for a sound effect: the game's master sound slider (0 when muted) */
  effectsVolume() { return this.muted ? 0 : this.volume; }
  guestVolume() { return !this.muted && this.ctx?.state === 'running' ? this.ambient * this.volume : 0; }

  /** where a one-off sound on this page goes (Cops & Robbers on foot); null until there is sound */
  get bus() { return this.ctx?.state === 'running' && !this.muted ? { ctx: this.ctx, out: this.master } : null; }

  private start = () => {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !this.muted) void this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const c = this.ctx = new AudioContext();
      this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
      const gain = () => { const g = c.createGain(); g.gain.value = 0; g.connect(this.master); return g; };
      this.road = gain(); this.voices = gain(); this.music = gain();
      const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const loop = (frequency: number, pan: number, output: GainNode, period: number) => {
        const src = c.createBufferSource(); src.buffer = noise; src.loop = true;
        const filter = c.createBiquadFilter(); filter.type = 'bandpass';
        filter.frequency.value = frequency; filter.Q.value = output === this.road ? .65 : 5;
        const level = c.createGain(); level.gain.value = .58;
        const mod = c.createOscillator(), depth = c.createGain();
        mod.frequency.value = 1 / period; depth.gain.value = .4;
        mod.connect(depth).connect(level.gain); mod.start();
        const side = c.createStereoPanner(); side.pan.value = pan;
        src.connect(filter).connect(level).connect(side).connect(output); src.start(0, 2 + pan);
      };
      if (this.ambient) {
        loop(190, -.26, this.road, 7.1); loop(530, .36, this.road, 4.3);
        loop(360, -.48, this.voices, 1.17); loop(540, .33, this.voices, .86); loop(1160, -.1, this.voices, .59);
      }
      this.wall = c.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.connect(this.music);
      const source = c.createGain(); source.connect(this.wall);
      this.tune = new VenueMusic(c, source, 'lot');
      void c.resume().catch(() => {});
    } catch { this.dispose(); } // contexts can be unavailable in an embedded browser
  };

  private visibility = () => {
    if (this.ctx && document.hidden) void this.ctx.suspend().catch(() => {});
    else if (this.ctx && !this.muted) void this.ctx.resume().catch(() => {});
  };

  update(x: number, z: number, open: boolean, share: number, night: number, paused: boolean) {
    const c = this.ctx;
    if (!c || document.hidden) return;
    const t = c.currentTime;
    if (t < this.next && this.muted === paused && this.live === (open && this.station > 0)) return;
    this.next = t + .16; this.muted = paused;
    const mix = this.mix = roomMix(x, z, open, share, night);
    this.master.gain.setTargetAtTime(paused ? 0 : this.volume, t, .06);
    this.road.gain.setTargetAtTime(mix.street * this.ambient * .36, t, .42);
    this.voices.gain.setTargetAtTime(mix.voices * this.ambient * .27, t, .35);
    this.music.gain.setTargetAtTime(mix.music * this.station * .19, t, .3);
    this.wall.frequency.setTargetAtTime(mix.cutoff, t, .22);
    if (this.live !== (open && this.station > 0)) {
      this.live = open && this.station > 0;
      if (this.live) this.tune?.start(2);
      else this.tune?.stop(1.5);
    }
  }

  stats() { return { state: this.ctx?.state, playing: this.live, mix: this.mix, music: this.tune ? { ...this.tune.report(), heard: this.music ? +this.music.gain.value.toFixed(4) : 0, master: this.master ? +this.master.gain.value.toFixed(3) : 0 } : null }; }
  dispose() {
    window.removeEventListener('pointerdown', this.start, true);
    window.removeEventListener('keydown', this.start, true);
    document.removeEventListener('visibilitychange', this.visibility);
    // (back in the car: the music fades out, then the context goes; the drive's own radio never plays over it)
    const c = this.ctx;
    this.tune?.stop(0.6); this.tune = undefined;
    if (c) setTimeout(() => void c.close().catch(() => {}), 700);
    this.ctx = undefined;
  }
}
