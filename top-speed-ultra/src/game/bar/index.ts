// Run the bar: the page around it. One thumb anywhere moves you; the arrow keys and WASD do too. openBar() puts it over whatever is on the screen and
// close() takes it all away again: its own canvas, its own small renderer, its own sounds.
import * as THREE from 'three';
import { Bar, PADS, readSave } from './sim';
import { View } from './view';
import { BarMusic } from './music';
import css from './bar.css?raw';

export const BAR_KEY = 'tsu.bar';
export interface BarHandle { close(): void; readonly bar: Bar; readonly view: View; readonly music: BarMusic; /** tests: run it on, with a thumb */ run(secs: number, stick?: () => { x: number; z: number }): void }
export interface BarOptions { /** the game's cash you take home */ pay: (n: number) => void; load?: () => unknown; keep?: (s: unknown) => void; onClose?: () => void; /** take the drive you won now (from the menu); without it, it waits there */ onDrive?: () => void; ownsRide?: boolean; sound?: () => number; /** the soundtrack's volume */ music?: () => number; reduced?: boolean; me?: Partial<View['me']>; dpr?: number }

class Sfx {
  private ac: AudioContext | null = null; private last = 0; private run = 0;
  constructor(private readonly level: () => number) {}
  wake() { try { this.ac ??= new AudioContext(); void this.ac.resume(); } catch { this.ac = null; } return this.ac; }
  private note(f: number, dur: number, type: OscillatorType, gain: number, at = 0, to = f) { const a = this.ac, v = this.level() * gain; if (!a || a.state !== 'running' || v <= 0) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02); }
  play(k: string, n = 0) {
    const now = performance.now(); if (k === 'pick' || k === 'drop') { this.run = now - this.last < 350 ? Math.min(14, this.run + 1) : 0; this.last = now; const f = (k === 'pick' ? 420 : 620) * 2 ** ((k === 'pick' ? this.run : -this.run) / 12); this.note(f, 0.07, 'triangle', 0.16, 0, f * 1.3); }
    if (k === 'serve') this.note(1500, 0.05, 'sine', 0.05); if (k === 'pour') this.note(300 + (n % 20) * 22, 0.05, 'square', 0.035);
    if (k === 'cash') { this.note(1320, 0.09, 'triangle', 0.14); this.note(1980, 0.22, 'triangle', 0.14, 0.07); } if (k === 'done') [523, 659, 784, 1047, 1319].forEach((f, i) => this.note(f, 0.3, 'triangle', 0.15, i * 0.07)); if (k === 'rush') [392, 392, 587].forEach((f, i) => this.note(f, 0.16, 'sawtooth', 0.07, i * 0.13));
  }
  rest() { void this.ac?.suspend(); }
  end() { void this.ac?.close().catch(() => {}); this.ac = null; }
}

export function openBar(host: HTMLElement, o: BarOptions): BarHandle {
  const bar = new Bar(readSave(o.load?.()), o.pay, Math.floor(Math.random() * 1e9)), view = new View(bar), sfx = new Sfx(o.sound ?? (() => 1)), music = new BarMusic(o.music ?? (() => 0.75)), wake = () => { const ac = sfx.wake(); if (ac) music.start(ac); }; view.reduced = !!o.reduced; bar.ownsRide = !!o.ownsRide; Object.assign(view.me, o.me);
  const root = document.createElement('div'); root.className = 'bar-game'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Run the bar');
  root.innerHTML = `<style>${css}</style><canvas aria-hidden="true"></canvas><div class="bg-top"><p class="bg-cash"><i aria-hidden="true"></i><b>0</b><small>Bar till</small></p><button type="button" class="bg-exit">Leave</button></div><p class="bg-home">You take home <b>0</b> cash</p><p class="bg-next"></p><div class="bg-built" aria-hidden="true"><i></i></div><p class="bg-rush" hidden>Rush hour <span>tips up 50%</span></p><p class="bg-say" role="status"></p><div class="bg-thumb" hidden><i></i></div><button type="button" class="bg-drive" hidden>Drive the Rovente</button><p class="bg-hint">Drag anywhere to move</p>`;
  host.appendChild(root);
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!, canvas = $<HTMLCanvasElement & HTMLElement>('canvas'), cash = $('.bg-cash b'), next = $('.bg-next'), rush = $('.bg-rush'), say = $('.bg-say'), thumb = $('.bg-thumb'), knob = $('.bg-thumb i'), hint = $('.bg-hint'), home = $('.bg-home b'), built = $('.bg-built i'), drive = $('.bg-drive');
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); gl.setPixelRatio(o.dpr ?? Math.min(2, devicePixelRatio)); gl.toneMapping = THREE.NoToneMapping;
  const size = () => { gl.setSize(root.clientWidth, root.clientHeight, false); view.size(root.clientWidth, root.clientHeight); }; size(); const ro = new ResizeObserver(size); ro.observe(root);
  let id = -1, x0 = 0, y0 = 0, sx = 0, sy = 0, sayT = 0, shown = -1, keepT = 0, took = 0, level = -1, words = ''; const keys = new Set<string>();
  const keep = () => o.keep?.(bar.save), tell = (t: string) => { say.textContent = t; say.classList.remove('on'); void say.offsetWidth; say.classList.add('on'); sayT = 2.2; };
  const down = (e: PointerEvent) => { if (id >= 0 || (e.target as HTMLElement).closest('button')) return; wake(); id = e.pointerId; root.setPointerCapture(id); x0 = e.clientX; y0 = e.clientY; sx = sy = 0; thumb.hidden = false; thumb.style.transform = `translate(${x0}px,${y0}px)`; knob.style.transform = ''; hint.classList.add('gone'); };
  const move = (e: PointerEvent) => { if (e.pointerId !== id) return; let dx = e.clientX - x0, dy = e.clientY - y0; const l = Math.hypot(dx, dy), R = 52; if (l > R) { x0 += dx * (1 - R / l); y0 += dy * (1 - R / l); dx *= R / l; dy *= R / l; thumb.style.transform = `translate(${x0}px,${y0}px)`; } sx = dx / R; sy = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; };
  const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; sx = sy = 0; thumb.hidden = true; };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); close(); return; } const k = e.key.toLowerCase(); if (!/^(arrow(up|down|left|right)|[wasd])$/.test(k)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') { keys.add(k); wake(); hint.classList.add('gone'); } else keys.delete(k); };
  root.addEventListener('pointerdown', down); root.addEventListener('pointerup', wake);  root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); addEventListener('keydown', key, true); addEventListener('keyup', key, true); const hide = () => { if (document.hidden) { keep(); keys.clear(); sfx.rest(); } else wake(); }; document.addEventListener('visibilitychange', hide);
  const thumbNow = () => { const h = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0), kx = h('arrowright', 'd') - h('arrowleft', 'a'), ky = h('arrowdown', 's') - h('arrowup', 'w'); return view.stick(sx || kx, sy || ky); };
  const tick = (dt: number, stick: { x: number; z: number }) => {
    bar.step(dt, stick); if (bar.events.length) { const heard = new Set<string>(); for (const e of bar.events) {
      view.event(e); if (!heard.has(e.k)) { heard.add(e.k); sfx.play(e.k, e.n ?? 0); }
      if (e.k === 'done') { const p = PADS.find((q) => q.id === e.id)!; keep(); tell(p.ride ? (o.onDrive ? 'You won a drive in the Rovente' : 'You won a drive in the Rovente. Take it from the main menu') : p.label + ': done'); }
      if (e.k === 'rush') tell('Rush hour!'); if (e.k === 'gold') tell('Big spender in line: 10x the tip');
      if (e.k === 'pay' && e.id === 'gold') { tell(`Big spender: $${e.n!.toLocaleString('en-US')}`); sfx.play('done'); }
    } bar.events.length = 0; }
  };
  const hud = (dt: number) => {
    const n = Math.floor(bar.purse.cash()); if (n !== shown) { cash.textContent = n.toLocaleString('en-US'); shown = n; } if (bar.took !== took) { took = bar.took; home.textContent = took.toLocaleString('en-US'); } drive.hidden = !o.onDrive || !bar.save.rides; rush.hidden = bar.rush <= 0; if (sayT > 0 && (sayT -= dt) <= 0) say.classList.remove('on');
    const p = bar.pads()[0], w = p ? (n >= bar.left(p) ? `Go stand on: ${p.label}` : `Next: ${p.label} · $${bar.left(p).toLocaleString('en-US')}`) : 'The whole bar is yours'; if (w !== words) next.textContent = words = w; next.classList.toggle('can', !!p && n >= bar.left(p)); music.mix(bar.save.done.length / (PADS.length - 1), bar.save.done.includes('dj') && (bar.rush > 0 || bar.you.z > 7)); const st = Math.round((bar.save.done.length / (PADS.length - 1)) * 100); if (st !== level) { level = st; built.style.width = st + '%'; } if ((keepT += dt) > 10) { keepT = 0; keep(); }
  };
  let raf = 0, last = performance.now(), open = true; document.documentElement.dataset.bar = 'on'; const loop = (t: number) => { if (!open) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; tick(dt, thumbNow()); view.frame(dt); hud(dt); gl.render(view.scene, view.camera); };
  raf = requestAnimationFrame(loop); $('.bg-exit').addEventListener('click', () => close()); drive.addEventListener('click', () => { close(); o.onDrive?.(); });
  function close() { if (!open) return; open = false; delete document.documentElement.dataset.bar; cancelAnimationFrame(raf); keep(); ro.disconnect(); removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); document.removeEventListener('visibilitychange', hide); view.dispose(); gl.dispose(); gl.forceContextLoss(); music.end(); sfx.end(); root.remove(); o.onClose?.(); }
  wake();     // (where a page may sound by itself; else at the first touch)
  return { close, bar, view, music, run(secs, stick) { for (let t = 0; t < secs; t += 1 / 30) { tick(1 / 30, stick?.() ?? { x: 0, z: 0 }); view.frame(1 / 30); } hud(1 / 30); gl.render(view.scene, view.camera); } };
}
