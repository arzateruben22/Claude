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
// - Heat 5 has a song of its own (owner, 2026-12-29: "a very upbeat edm fast paced soundtrack ... looped correctly so it can play
//   infinitely while being in heat 5"): heat5Track.ts. It comes in from its first beat when the shout and the driver's line are
//   done, the other two go under it, and it loops until Heat 5 is over. Not there (still loading, a file that fails): those two play on.
// - Never more held than is heard (owner, 2026-12-29: "it looked like it crashed after 5-7 minutes"): four decoded songs were 90 MB by Unstoppable
//   Heat. Once a heat song is all the way in, the chase's two are let go, and decoded again when it is over (it plays on until they are there).
// - Through the AudioEngine's context and its master volume (AudioEngine.scoreBus), under the engine and the siren. The
//   context is the one the player's Start tap unlocked; it is suspended by a pause, and the music with it.
// - A file that will not load or decode leaves silence: state 'failed', nothing thrown, nothing logged as an error.
import type { AudioEngine } from './AudioEngine';
import { bytesOf } from './bytes';

const FADE_S = 2;                    // the cross-fade
// each track's own level (Shadow Circuit is mastered about 7 dB hotter); 0.5 and 0.34 until 2026-12-07 (the owner: louder)
const LEVEL = [0.85, 0.58];
const HOT_LEVEL = 0.9;               // (measured: -13.1 LUFS as filed; about 1.5 dB over Shadow Circuit as it plays)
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
  /** Heat 5's song: wanted now, how far in it is (0..1), and what plays it */
  hot = false; h = 0;
  // (0 Heat 5's song, 1 Heat 6's faster one)
  private hotBufs: (AudioBuffer | null)[] = [null, null]; private hotLoops: [number, number][] = [[0, 0], [0, 0]];
  private hotJobs: (Promise<void> | null)[] = [null, null]; private hotFailed = [false, false]; private hotIs = 0;
  private hotSrc: AudioBufferSourceNode | null = null; private hotGain: GainNode | null = null;
  private bare = false;              // a heat song is all the way in and the chase's two are let go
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
  duck(k: number) { if (k === this.under) return; this.under = k; const ctx = this.engine.context; if (ctx && this.out) this.out.gain.setTargetAtTime(this.vol * k, ctx.currentTime, k < 1 ? 0.35 : 0.9); }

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

  /** Heat 5 is near: its song, fetched and decoded once (nothing at volume 0) */
  prepareHot(k = 0) {
    const ctx = this.engine.context;
    if (!ctx || this.vol <= 0 || this.hotBufs[k] || this.hotJobs[k] || this.hotFailed[k]) return;
    if (!k && this.hotSrc && this.hotIs === 1) return;              // (the last heat's song is on: Heat 5's is not coming back)
    const gen = this.gen;
    this.hotJobs[k] = (async () => {
      let buf: AudioBuffer, len = 0;
      if (this.fake) buf = this.fake(ctx, 2 + k);
      else {
        let url: string; if (k) { const m = await import('./heat6Track'); len = m.HEAT6_LOOP_S; url = m.HEAT6_TRACK; } else { const m = await import('./heat5Track'); len = m.HEAT5_LOOP_S; url = m.HEAT5_TRACK; }
        let dec: BaseAudioContext = ctx;
        try { const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext; if (OC) dec = new OC(2, 1, DECODE_HZ); } catch { /* the page's own */ }
        const bytes = await bytesOf(url);
        buf = await new Promise<AudioBuffer>((res, rej) => { const p = dec.decodeAudioData(bytes, res, rej); if (p && typeof p.then === 'function') p.then(res, rej); });
      }
      if (gen !== this.gen) return;
      const [a, b] = loopOf(buf);
      this.hotLoops[k] = len && a + len <= buf.duration ? [a, a + len] : [a, b];      // (its bars are the measure, not where a decoder's padding fades)
      this.hotBufs[k] = buf;
    })().then(() => { this.hotJobs[k] = null; }, () => { this.hotJobs[k] = null; this.hotFailed[k] = true; });
  }
  /** Heat 5 is on and nobody talks: its song from the first beat; false: back to the chase's two */
  setHot(on: boolean, k = 0) {
    this.hot = on;
    const ctx = this.engine.context, buf = this.hotBufs[k];
    if (!on || (this.hotSrc && this.hotIs === k) || this.state !== 'playing' || !ctx || !this.out) return;
    if (!buf) { this.prepareHot(k); return; }
    // (Heat 6 cuts in over Heat 5's song: the old one is gone in a tenth of a second)
    if (this.hotSrc && this.hotGain) { this.hotBufs[this.hotIs] = null; this.srcs = this.srcs.filter((q) => q !== this.hotSrc); this.hotGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); try { this.hotSrc.stop(ctx.currentTime + 0.25); } catch { /* it had ended */ } }
    const t = ctx.currentTime + 0.03, g = ctx.createGain(), s = ctx.createBufferSource(), [a, b] = this.hotLoops[k];
    g.gain.setValueAtTime(HOT_LEVEL, t); s.buffer = buf; s.loop = true; s.loopStart = a; s.loopEnd = b;
    s.connect(g); g.connect(this.out); s.start(t, a); this.hotSrc = s; this.hotGain = g; this.hotIs = k; this.srcs.push(s); if (!this.h) this.h = 0.001;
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
    this.bare = false;
    this.lay(ctx, this.out, t, true);
    this.fadeIn = 0.7;
    this.state = 'playing';
  }
  /** the chase's two, looping from the same instant */
  private lay(ctx: AudioContext, out: GainNode, t: number, rise: boolean) {
    for (let i = 0; i < 2; i++) {
      const g = ctx.createGain(), s = ctx.createBufferSource(), [a, b] = this.loop[i];
      g.gain.setValueAtTime(0, t); if (rise) g.gain.linearRampToValueAtTime(this.gainOf(i), t + 0.6);   // (in gently)
      s.buffer = this.bufs[i]; s.loop = true; s.loopStart = a; s.loopEnd = b;
      s.connect(g); g.connect(out); s.start(t, a);
      this.gains.push(g); this.srcs.push(s);
    }
  }
  private fadeIn = 0;
  private gainOf(i: number) { return LEVEL[i] * Math.cos(this.h * Math.PI / 2) * (i === 0 ? Math.cos(this.x * Math.PI / 2) : Math.sin(this.x * Math.PI / 2)); }

  /** which track the chase calls for: 0 the police far off, 1 closing in or the Busted meter rising */
  setIntensity(k: 0 | 1) { this.target = k; }
  /** each frame of the drive: the cross-fade moves toward its target, FADE_S from one track to the other, equal power */
  update(dt: number) {
    if (this.state !== 'playing') { this.x = this.target; return; }
    this.heat(dt);
    if (this.fadeIn > 0) { this.fadeIn -= dt; if (this.fadeIn > 0 && this.x === this.target) return; }
    if (this.x === this.target) return;
    const step = dt / FADE_S;
    this.x = this.x < this.target ? Math.min(this.target, this.x + step) : Math.max(this.target, this.x - step);
    const ctx = this.engine.context; if (!ctx) return;
    for (let i = 0; i < 2; i++) { const g = this.gains[i]?.gain; if (!g) continue; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(this.gainOf(i), ctx.currentTime, 0.04); }
  }

  /** Heat 5's song over the other two: they are gone in a third of a second as it hits; leaving Heat 5 it fades over FADE_S */
  private heat(dt: number) {
    const ctx = this.engine.context, to = this.hot && this.hotSrc ? 1 : 0; if (!ctx) return;
    if (this.h === to) { if (to) this.letGo(); return; }           // (back on before the two had begun to rise: they go again)
    if (!to && this.bare) { this.again(ctx); return; }              // (the heat song plays on until the two are back)
    this.h = to ? Math.min(1, this.h + dt / 0.35) : Math.max(0, this.h - dt / FADE_S);
    for (let i = 0; i < 2; i++) { const g = this.gains[i]?.gain; if (g) { g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(this.gainOf(i), ctx.currentTime, 0.04); } }
    if (this.h === 1) this.letGo();
    if (!to) this.hotGain?.gain.setTargetAtTime(HOT_LEVEL * Math.sin(this.h * Math.PI / 2), ctx.currentTime, 0.04);
    if (!to && this.h === 0 && this.hotSrc) { try { this.hotSrc.stop(ctx.currentTime + 0.3); } catch { /* it had ended */ } this.hotSrc = this.hotGain = null; }
  }

  /** the heat song is all the way in: the chase's two stop and their sound is let go */
  private letGo() {
    if (this.bare) return;
    this.bare = true;
    for (const s of this.srcs) if (s !== this.hotSrc) { try { s.stop(); s.disconnect(); } catch { /* it had ended */ } }
    for (const g of this.gains) g.disconnect();
    this.srcs = this.hotSrc ? [this.hotSrc] : []; this.gains = []; this.bufs = [null, null];
  }
  /** the heat song is over: the two decoded again, then playing silent, ready for the cross-fade */
  private again(ctx: AudioContext) {
    if (this.job) return;
    const gen = this.gen;
    const done = () => {
      this.job = null;
      if (gen !== this.gen) { if (this.want && this.state !== 'playing') this.prepare(); return; }
      const ok = !!this.bufs[0] && !!this.bufs[1];
      if (this.state !== 'playing' || !this.out) { this.state = ok ? 'ready' : 'failed'; if (ok && this.want) this.begin(); return; }   // (the run ended meanwhile)
      if (this.hot) { this.bufs = [null, null]; return; }           // (the heat came back meanwhile)
      this.bare = false;
      if (ok) this.lay(ctx, this.out, ctx.currentTime + 0.03, false);
    };
    this.job = this.load(ctx).then(done, done);
  }

  /** the run is over (or left): the music fades out over `fade` seconds and stops; the decoded tracks are kept for a retry */
  stop(fade = 0) {
    this.want = this.hot = false; this.target = 0;
    this.halt(fade);
    if (this.state === 'playing') this.state = this.bufs[0] && this.bufs[1] ? 'ready' : 'off';   // (let go during a heat song: decoded again for the retry)
    this.hotBufs[1] = null; this.bare = false;
  }
  private halt(fade: number) {
    const ctx = this.engine.context, out = this.out, srcs = this.srcs;
    this.out = null; this.srcs = []; this.gains = []; this.hotSrc = this.hotGain = null; this.h = 0;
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
    this.bufs = [null, null]; this.hotBufs = [null, null]; this.hot = false; this.hotFailed = [false, false]; this.want = false; this.x = 0; this.target = 0;
    if (this.state !== 'loading') this.state = 'off';
  }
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
