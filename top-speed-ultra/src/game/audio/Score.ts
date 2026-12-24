// Pursuit's music (owner, 2026-12-07: the two tracks in owner-refs/audio/pursuit-music-2026-12-07/, "Goated songs in
// my opinion"). Pursuit only: "Shadow Briefing" while the police are far off or not yet on you, an equal-power
// cross-fade of about 2 s to "Shadow Circuit" as they close in or the Busted meter rises, and back when you get clear.
// - The files (music/*.m4a, made by tools/pursuit-music.py: 119 s loops, 96 kbps AAC) are in a chunk of their own
//   (pursuitTracks.ts), imported the first time a Pursuit run wants music: nothing of them is fetched, decoded or held
//   on the menu, in Free Drive, on foot, or with the Music volume at 0.
// - Both are decoded once and play together as two looping buffers from the same instant (the quiet one at gain 0), so
//   a cross-fade is two gains and neither restarts. The loop's ends are found in the decoded sound (the first and last
//   samples that are not silence), so whatever padding an AAC decoder leaves at either end is outside the loop.
//   Decoded at 32 kHz where the browser can (an OfflineAudioContext): two thirds of the memory of 48 kHz.
// - Through the AudioEngine's context and its master volume (AudioEngine.scoreBus), under the engine and the siren. The
//   context is the one the player's Start tap unlocked; it is suspended by a pause, and the music with it.
// - A file that will not load or decode leaves silence: state 'failed', nothing thrown, nothing logged as an error.
import type { AudioEngine } from './AudioEngine';

const FADE_S = 2;                    // the cross-fade
// each track's own level (Shadow Circuit is mastered about 7 dB hotter); 0.5 and 0.34 until 2026-12-07 (the owner: louder)
const LEVEL = [0.85, 0.58];
const DECODE_HZ = 32000;

export type ScoreState = 'off' | 'loading' | 'ready' | 'playing' | 'failed';

export class Score {
  state: ScoreState = 'off';
  /** (tests) how many times the tracks' chunk was asked for, and tracks decoded */
  loads = 0; decoded = 0;
  /** (tests) stands in for the two files: a buffer per track, made in the page */
  fake: ((ctx: BaseAudioContext, track: number) => AudioBuffer) | null = null;
  vol = 0.5;
  /** the mix now (0: Shadow Briefing, 1: Shadow Circuit) and where it is heading */
  x = 0; target = 0;
  private bufs: (AudioBuffer | null)[] = [null, null];
  private loop: [number, number][] = [[0, 0], [0, 0]];
  private srcs: AudioBufferSourceNode[] = [];
  private gains: GainNode[] = [];
  private out: GainNode | null = null;
  private want = false;              // a Pursuit run is on and its music should be playing
  private job: Promise<void> | null = null;
  private gen = 0;

  constructor(private engine: AudioEngine) {}

  /** (tests) the two tracks' gains as last set, and the loop found in each decoded track (s) */
  get levels() { return { a: this.gains[0]?.gain.value ?? 0, b: this.gains[1]?.gain.value ?? 0, out: this.out?.gain.value ?? 0, loop: this.loop, held: this.bufs.filter(Boolean).length }; }

  /** the Music volume (Settings, 0..1), live. At 0 the music stops and what was decoded is let go. */
  setVolume(v: number) {
    this.vol = v;
    const ctx = this.engine.context;
    if (ctx && this.out) this.out.gain.setTargetAtTime(v * this.under, ctx.currentTime, 0.08);
    if (v <= 0) { const w = this.want; this.stop(); this.free(); this.want = w; }
    else if (this.want && this.state !== 'playing') { this.prepare(); this.play(); }
  }

  /** quieter under something else (the Golden Ribbon's own music): `k` 0..1 of the volume */
  private under = 1;
  duck(k: number) { this.under = k; const ctx = this.engine.context; if (ctx && this.out) this.out.gain.setTargetAtTime(this.vol * k, ctx.currentTime, k < 1 ? 0.35 : 0.9); }

  /** a Pursuit run is starting: fetch and decode the two tracks (once), unless the Music volume is 0 */
  prepare() {
    if (this.vol <= 0 || this.job || this.state === 'ready' || this.state === 'playing') return;
    const ctx = this.engine.context;
    if (!ctx) return;
    const gen = this.gen;
    this.state = 'loading';
    this.job = this.load(ctx).then(() => {
      this.job = null;
      if (gen !== this.gen) { if (this.state === 'loading') this.state = 'off'; return; }
      this.state = this.bufs[0] && this.bufs[1] ? 'ready' : 'failed';
      if (this.state === 'ready' && this.want) this.begin();
    }, () => { this.job = null; this.state = 'failed'; });
  }
  private async load(ctx: AudioContext) {
    const gen = this.gen;
    let urls: string[] = [];
    if (!this.fake) { this.loads++; urls = (await import('./pursuitTracks')).TRACKS; }
    // (a context of its own at 32 kHz decodes to 32 kHz; a buffer plays in any context)
    let dec: BaseAudioContext = ctx;
    try { const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext; if (OC) dec = new OC(2, 1, DECODE_HZ); } catch { /* the page's own */ }
    for (let i = 0; i < 2; i++) {
      if (gen !== this.gen) return;
      let buf: AudioBuffer | null = null;
      try {
        if (this.fake) buf = this.fake(ctx, i);
        else {
          const bytes = await bytesOf(urls[i]);
          buf = await new Promise<AudioBuffer>((res, rej) => { const p = dec.decodeAudioData(bytes, res, rej); if (p && typeof p.then === 'function') p.then(res, rej); });
        }
      } catch { buf = null; }                                      // (a codec this browser lacks, a damaged file: silence)
      if (gen !== this.gen) return;
      if (!buf || buf.length < 2) { this.bufs = [null, null]; return; }
      this.bufs[i] = buf; this.loop[i] = loopOf(buf); this.decoded++;
    }
  }

  /** the music should be playing from now (the intro's second shot, or control): at once if it is ready, else when it is */
  play() {
    this.want = true;
    if (this.vol <= 0) return;
    if (this.state === 'ready') this.begin(); else if (this.state === 'off') this.prepare();
  }
  private begin() {
    const ctx = this.engine.context, bus = this.engine.scoreBus;
    if (!ctx || !bus || !this.bufs[0] || !this.bufs[1]) return;
    this.halt(0);
    const t = ctx.currentTime + 0.03;
    this.out = ctx.createGain(); this.out.gain.value = this.vol * this.under; this.out.connect(bus);
    this.x = this.target; this.gains = []; this.srcs = [];
    for (let i = 0; i < 2; i++) {
      const g = ctx.createGain(), s = ctx.createBufferSource(), [a, b] = this.loop[i];
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.gainOf(i), t + 0.6);   // (in gently)
      s.buffer = this.bufs[i]; s.loop = true; s.loopStart = a; s.loopEnd = b;
      s.connect(g); g.connect(this.out); s.start(t, a);
      this.gains.push(g); this.srcs.push(s);
    }
    this.fadeIn = 0.7;
    this.state = 'playing';
  }
  private fadeIn = 0;
  private gainOf(i: number) { return LEVEL[i] * (i === 0 ? Math.cos(this.x * Math.PI / 2) : Math.sin(this.x * Math.PI / 2)); }

  /** which track the chase calls for: 0 the police far off, 1 closing in or the Busted meter rising */
  setIntensity(k: 0 | 1) { this.target = k; }
  /** each frame of the drive: the cross-fade moves toward its target, FADE_S from one track to the other, equal power */
  update(dt: number) {
    if (this.state !== 'playing') { this.x = this.target; return; }
    if (this.fadeIn > 0) { this.fadeIn -= dt; if (this.fadeIn > 0 && this.x === this.target) return; }
    if (this.x === this.target) return;
    const step = dt / FADE_S;
    this.x = this.x < this.target ? Math.min(this.target, this.x + step) : Math.max(this.target, this.x - step);
    const ctx = this.engine.context; if (!ctx) return;
    for (let i = 0; i < 2; i++) { const g = this.gains[i].gain; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(this.gainOf(i), ctx.currentTime, 0.04); }
  }

  /** the run is over (or left): the music fades out over `fade` seconds and stops; the decoded tracks are kept for a retry */
  stop(fade = 0) {
    this.want = false; this.target = 0;
    this.halt(fade);
    if (this.state === 'playing') this.state = 'ready';
  }
  private halt(fade: number) {
    const ctx = this.engine.context, out = this.out, srcs = this.srcs;
    this.out = null; this.srcs = []; this.gains = [];
    if (!ctx || !out) return;
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + Math.max(0.03, fade));
    for (const s of srcs) { try { s.stop(t + Math.max(0.05, fade) + 0.05); } catch { /* never started */ } }
    setTimeout(() => { try { out.disconnect(); } catch { /* gone */ } }, (Math.max(0.05, fade) + 0.3) * 1000);
  }
  /** back on the menu: the decoded tracks are let go (the next Pursuit run decodes them again) */
  free() {
    this.gen++;
    this.halt(0);
    this.bufs = [null, null]; this.want = false; this.x = 0; this.target = 0;
    if (this.state !== 'loading') this.state = 'off';
  }
}

// the file's bytes: the single-file page carries it as a data URI (decoded here: no request at all), a hosted build as a file
async function bytesOf(url: string): Promise<ArrayBuffer> {
  const m = /^data:[^;,]*;base64,/.exec(url);
  if (!m) return (await fetch(url)).arrayBuffer();
  const s = atob(url.slice(m[0].length)), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
// the loop inside a decoded track: from its first sample that is not silence to its last (seconds)
function loopOf(buf: AudioBuffer): [number, number] {
  const n = buf.length, TH = 1e-3;
  let a = 0, b = n;
  const chans: Float32Array[] = []; for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  const loud = (i: number) => chans.some((d) => Math.abs(d[i]) > TH);
  while (a < n - 1 && !loud(a)) a++;
  while (b > a + 1 && !loud(b - 1)) b--;
  if (b - a < buf.sampleRate) { a = 0; b = n; }                    // (all but silent: the whole buffer)
  return [a / buf.sampleRate, b / buf.sampleRate];
}
