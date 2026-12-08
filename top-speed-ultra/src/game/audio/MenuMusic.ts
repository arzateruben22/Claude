// The home screen's music (owner, 2026-12-07: "I kind of like the faster paced best for the police chase so If we can
// mimics the same style for the Home Screen as well", then the track "Midnight Grid",
// owner-refs/audio/menu-music-2026-12-07/). One 119 s loop (tools/pursuit-music.py), on the menu and its screens only:
// it fades out when a run starts and comes back with the menu. A browser plays nothing before a touch or a key, so it
// starts on the first one (Game.menuTouch). Same Music slider as Pursuit's tracks (Settings, pursuitMusic); at 0 it is
// never fetched. Through AudioEngine.scoreBus, like Score.ts, whose decoding and loop-finding it follows.
import type { AudioEngine } from './AudioEngine';

const LEVEL = 0.36, DECODE_HZ = 32000, IN_S = 1.2;
export type MenuMusicState = 'off' | 'loading' | 'ready' | 'playing' | 'failed';

export class MenuMusic {
  state: MenuMusicState = 'off';
  /** (tests) how many times the chunk was asked for; a stand-in for the file */
  loads = 0;
  fake: ((ctx: BaseAudioContext) => AudioBuffer) | null = null;
  vol = 0.5;
  private buf: AudioBuffer | null = null;
  private loop: [number, number] = [0, 0];
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  private want = false;
  private job: Promise<void> | null = null;
  private gen = 0;
  constructor(private engine: AudioEngine) {}

  /** (tests) the gain as last set, the loop found, whether a decoded track is held */
  get levels() { return { out: this.out?.gain.value ?? 0, loop: this.loop, held: !!this.buf, want: this.want }; }

  setVolume(v: number) {
    this.vol = v;
    const ctx = this.engine.context;
    if (v <= 0) { const w = this.want; this.free(); this.want = w; return; }
    if (ctx && this.out) this.out.gain.setTargetAtTime(v * LEVEL, ctx.currentTime, 0.08);
    if (this.want && this.state !== 'playing') this.play();
  }
  /** the menu is up and the player has touched the page: play (after fetching and decoding it, the first time) */
  play() {
    this.want = true;
    if (this.vol <= 0 || this.state === 'playing' || this.job) return;
    if (this.buf) { this.begin(); return; }
    const ctx = this.engine.context; if (!ctx) return;
    const gen = this.gen;
    this.state = 'loading';
    this.job = this.load(ctx).then(() => {
      this.job = null;
      if (gen !== this.gen) { if (this.state === 'loading') this.state = 'off'; if (this.want) this.play(); return; }
      this.state = this.buf ? 'ready' : 'failed';
      if (this.buf && this.want) this.begin();
    }, () => { this.job = null; this.state = 'failed'; });
  }
  private async load(ctx: AudioContext) {
    const gen = this.gen;
    let buf: AudioBuffer | null = null;
    try {
      if (this.fake) buf = this.fake(ctx);
      else {
        this.loads++;
        const url = (await import('./menuTrack')).TRACK;
        let dec: BaseAudioContext = ctx;
        try { const OC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext; if (OC) dec = new OC(2, 1, DECODE_HZ); } catch { /* the page's own */ }
        const bytes = await bytesOf(url);
        buf = await new Promise<AudioBuffer>((res, rej) => { const p = dec.decodeAudioData(bytes, res, rej); if (p && typeof p.then === 'function') p.then(res, rej); });
      }
    } catch { buf = null; }
    if (gen !== this.gen || !buf || buf.length < 2) return;
    this.buf = buf; this.loop = loopOf(buf);
  }
  private begin() {
    const ctx = this.engine.context, bus = this.engine.scoreBus;
    if (!ctx || !bus || !this.buf) return;
    this.halt(0);
    const t = ctx.currentTime + 0.03, [a, b] = this.loop;
    this.out = ctx.createGain(); this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(this.vol * LEVEL, t + IN_S); this.out.connect(bus);
    const s = ctx.createBufferSource(); s.buffer = this.buf; s.loop = true; s.loopStart = a; s.loopEnd = b; s.connect(this.out); s.start(t, a);
    this.src = s; this.state = 'playing';
  }
  /** a run is starting (or the walk): fade out over `fade` seconds; the decoded track is let go (a run needs the memory) */
  stop(fade = 0) {
    this.want = false; this.gen++;
    this.halt(fade); this.buf = null;
    if (this.state !== 'loading') this.state = 'off';
  }
  private halt(fade: number) {
    const ctx = this.engine.context, out = this.out, s = this.src;
    this.out = null; this.src = null;
    if (!ctx || !out) return;
    const t = ctx.currentTime, f = Math.max(0.03, fade);
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + f);
    try { s?.stop(t + f + 0.05); } catch { /* never started */ }
    setTimeout(() => { try { out.disconnect(); } catch { /* gone */ } }, (f + 0.3) * 1000);
  }
  free() { const w = this.want; this.stop(0); this.want = w; }
}

async function bytesOf(url: string): Promise<ArrayBuffer> {
  const m = /^data:[^;,]*;base64,/.exec(url);
  if (!m) return (await fetch(url)).arrayBuffer();
  const s = atob(url.slice(m[0].length)), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
function loopOf(buf: AudioBuffer): [number, number] {
  const n = buf.length, TH = 1e-3;
  let a = 0, b = n;
  const chans: Float32Array[] = []; for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  const loud = (i: number) => chans.some((d) => Math.abs(d[i]) > TH);
  while (a < n - 1 && !loud(a)) a++;
  while (b > a + 1 && !loud(b - 1)) b--;
  if (b - a < buf.sampleRate) { a = 0; b = n; }
  return [a / buf.sampleRate, b / buf.sampleRate];
}
