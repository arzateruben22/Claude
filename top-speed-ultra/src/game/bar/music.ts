// Run the bar's soundtrack (owner, 2026-12-29: "have a soundtrack to match the atmosphere"). Two loops: the groove from the start, and the dance
// floor's, which takes over once there is a DJ while you are on the dance floor or it is rush hour. A small bar is heard through its wall, muffled; every
// unlock opens it up. Its own small audio context (the page's sounds share it); nothing is fetched at volume 0.
import { bytesOf } from '../audio/bytes';

const LEVEL = 0.5, HZ = 32000;
export class BarMusic {
  private out: GainNode | null = null; private tone: BiquadFilterNode | null = null; private gains: Partial<Record<'lounge' | 'club', GainNode>> = {}; private srcs: AudioBufferSourceNode[] = []; private dead = false; private job: Promise<void> | null = null; now: 'lounge' | 'club' = 'lounge';
  state: 'off' | 'loading' | 'playing' | 'failed' = 'off';
  constructor(private readonly level: () => number) {}
  start(ac: AudioContext) { if (this.job || this.dead || this.level() <= 0) return; this.state = 'loading'; this.job = this.load(ac).then(() => { if (!this.dead) this.state = this.srcs.length ? 'playing' : 'failed'; }, () => { this.state = 'failed'; }); }
  private async load(ac: AudioContext) {
    const { BAR_TRACKS } = await import('../audio/barTrack'); if (this.dead) return;
    this.tone = ac.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 1400; this.tone.Q.value = 0.4; this.out = ac.createGain(); this.out.gain.value = 0; this.tone.connect(this.out).connect(ac.destination);
    for (const k of ['lounge', 'club'] as const) {
      const on = new OfflineAudioContext(2, 1, HZ), buf = await on.decodeAudioData(await bytesOf(BAR_TRACKS[k])); if (this.dead) return;
      // the sound's own ends (an encoder pads both)
      const d = buf.getChannelData(0), e = buf.getChannelData(1 % buf.numberOfChannels), loud = (i: number) => Math.abs(d[i]) > 1e-3 || Math.abs(e[i]) > 1e-3; let a = 0, b = d.length; while (a < b - 1 && !loud(a)) a++; while (b > a + 1 && !loud(b - 1)) b--;
      const g = ac.createGain(), s = ac.createBufferSource(); g.gain.value = k === this.now ? 1 : 0; s.buffer = buf; s.loop = true; s.loopStart = a / HZ; s.loopEnd = b / HZ; s.connect(g).connect(this.tone); s.start(ac.currentTime + 0.03, a / HZ); this.gains[k] = g; this.srcs.push(s);
      if (k === 'lounge') this.out.gain.setTargetAtTime(this.level() * LEVEL, ac.currentTime, 0.4);
    }
  }
  /** once a frame or so: how built the bar is (0 to 1), and whether it is the dance floor's turn */
  mix(built: number, club: boolean) {
    const o = this.out, t = o?.context.currentTime ?? 0; if (!o || !this.tone) return;
    o.gain.setTargetAtTime(this.level() * LEVEL, t, 0.2); this.tone.frequency.setTargetAtTime(1400 * 12 ** Math.min(1, built * 2.2), t, 0.5);
    const want = club && this.gains.club ? 'club' : 'lounge'; if (want === this.now) return; this.now = want; this.gains.lounge?.gain.setTargetAtTime(want === 'lounge' ? 1 : 0, t, 0.35); this.gains.club?.gain.setTargetAtTime(want === 'club' ? 0.8 : 0, t, 0.35);
  }
  end() { this.dead = true; for (const s of this.srcs) try { s.stop(); } catch { /* over */ } this.srcs = []; }
}
