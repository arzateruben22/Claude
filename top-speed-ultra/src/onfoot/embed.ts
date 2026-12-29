// Mounting an on-foot page (Lot 57, Stoppage Time) into a host: its own standalone page, or the driving game
// (PROJECT_OC_ON_FOOT.md, Phase 3a; PROJECT_OC_SPORTS_BAR.md, J1). Each page's main.ts exports mount(host, options),
// which sets the page's options, hands main() an Embed, and returns { ready, dispose }.
//
//   - Standalone (index.html, sportsbar.html): the markup is already in the document and the options come from the
//     address, as before; nothing is ever disposed.
//   - In the game: the page's own index.html (as text) is put into the host, its <style> into the head, and the game's
//     own stylesheets are switched off while the venue is up (the two share class names such as .panel and .pill;
//     each page keeps its look exactly as on its own). The font files are the one thing shared: the game's
//     <style data-fonts> stays on and the page's own is left out. dispose() takes everything off again: the frame loop stops,
//     the listeners the page put on window and document come off, the people, the scene's geometries, materials and
//     textures are released, the renderer is disposed and its context dropped, the hooks go, and the game's
//     stylesheets come back.
// Either way the chat boxes' glass goes in with the page (src/ui/chatGlass.css, the same file the drive's chat uses).
import * as THREE from 'three';
import type { CabinStep } from '../game/CabinStep';
import { dropPose } from './engine/sim/clips';
import { STILL } from './engine/slices';
import glassCss from '../ui/chatGlass.css?inline';
import { applyGlass, clearGlass, glassLight } from '../ui/chatGlass';

export type VenueQuality = 'low' | 'high' | 'ultra';
export interface MountOptions {
  crossing?: CabinStep;
  /** The host's restore registry. Dispose the registration with the venue. */
  onContextRestored?: (rebuild: () => void) => () => void;
  /** the car you drove there (a game car id) and its paint (a hex colour); else the page reads the game's profile */
  car?: string; paint?: number;
  houseMiles?: number;
  lotArrival?: import('../game/anaheim/VenueLots').LotArrival;
  /** how far the drive was drawing (its camera's far plane): the skyline on foot reaches as far (engine/night-city.ts) */
  far?: number;
  quality?: VenueQuality;
  weather?: Exclude<import('../game/env/Environment').Weather, 'changing'>;
  /** the venue's clock: the device's (live) or a set day (0 Sunday) and hour */
  clock?: { live: true } | { live?: false; day: number; hour: number };
  /** the drive's time of day: the walk keeps its light until the player sets a clock (Environment.setVenueTime) */
  sky?: import('../game/env/Environment').TimeOfDay;
  reducedMotion?: boolean;
  /** show the first-visit hint (default: the page decides) */
  hint?: boolean;
  /** "Drive" at your car's door: the game drives you away (without it the page says it's on its own page for now) */
  onDrive?: () => void;
  /** where the page's loading bar starts (0 to 1): a loading screen before it already ran the first part */
  loadFrom?: number;
  /** the page's index.html as text: put into the host (the game). Without it the markup is already in the document. */
  html?: string;
  /** your car's driver's door (Game: atelier carDoorKind) and its latch sound in the game's audio (2026-12-21) */
  doors?: 'swing' | 'butterfly';
  doorSound?: (open: boolean) => void;
  /** the card inside that door, from the cockpit you got out of (car-doors.ts card) */
  doorCard?: THREE.Group | null;
  /** the driving renderer's own 'dispose' listeners (Game.driveListeners): on the materials the game lends the page
   *  (your car's), release() leaves these on */
  keep?: ReadonlySet<unknown>;
  /** Cops & Robbers' Diamond Boulevard stash (game coordinates; Lot 57 only): a gold bag and beam while `live()` says
   *  it is there to take. The game decides when it is taken (it reads the walker's place from passport()). */
  stash?: { x: number; z: number; live: () => boolean };
  /** ... and the round itself, which goes on while you walk (src/game/footRound.ts) */
  round?: import('../game/footRound').FootRound;
  /** built out of sight: how many ms of a turn the page may take now (Game.walkPace: few while you drive, more standing still) */
  pace?: () => number;
  /** you are driving still: only what the drive's own frames do not feel, a frame's share at a time, nothing sent to the GPU but programs */
  rolling?: () => boolean;
  /** built while you are still driving here: `lotArrival` has the people in the lot, not yet where you stop (Mounted.place) */
  ahead?: boolean;
}
export interface Mounted {
  /** you have parked: your car, its door and you go to the place you stopped at, under the weather there is now */
  place(a: MountOptions['lotArrival'], weather?: MountOptions['weather'], keep?: Iterable<unknown>): void;
  present(): void; ready: Promise<void>; retireScene(): void; dispose(): void }

type Disposable = { dispose(): void } | null | undefined;

// What a page's renderer hangs its 'dispose' listeners on. Some of it outlives the page: the faces' sheet, the hands, the
// palms and other shared textures, geometries and materials are module caches the next visit draws too. One such listener
// kept the old renderer, its programs and, by its composer, the whole venue: 83 MB more at each Vega & Vinnie's trip
// (2026-12-22, tests/venue-memory.mjs). So they are noted while the page's renderer runs, and taken off at release.
interface Ref { deref(): THREE.EventDispatcher | undefined }
const WeakRefs = (globalThis as { WeakRef?: new (o: object) => Ref }).WeakRef;
type Held = Map<unknown, Ref[]>;                 // the listener (three keeps one a kind for each renderer) -> what it is on
let noting: Held | null = null, hooked = false;
function hook() {
  if (hooked) return; hooked = true;
  const proto = THREE.EventDispatcher.prototype as unknown as { addEventListener(type: string, f: unknown): void }, add = proto.addEventListener;
  proto.addEventListener = function (this: THREE.EventDispatcher, type, f) {
    if (noting && type === 'dispose') { const on = noting.get(f) ?? []; if (!on.length) noting.set(f, on); on.push(WeakRefs ? new WeakRefs(this) : { deref: () => this }); }
    return add.call(this, type, f);
  };
}

export { STILL } from './engine/slices';
/** what main() needs from the host: the hooks to stop, release and drive */
export class Embed {
  crossing?: CabinStep;
  dead = false;
  onDrive: (() => void) | null = null;
  paint: number | undefined;
  houseMiles?: number;
  lotArrival?: MountOptions['lotArrival'];
  far?: number;
  weather?: MountOptions['weather'];
  sky?: MountOptions['sky'];
  keep?: ReadonlySet<unknown>;
  stash?: MountOptions['stash'];
  round?: MountOptions['round'];
  pace?: MountOptions['pace'];
  /** no place yet: built while you drive here. main() sets onPlace once everything it moves exists, and calls it itself if you parked before */
  ahead = false;
  onPlace: (() => void) | null = null;
  private waiting: (() => void)[] = [];
  place(a: MountOptions['lotArrival'], weather?: MountOptions['weather'], keep: Iterable<unknown> = []) {
    if (this.dead || !this.ahead) return;
    this.ahead = false; this.lotArrival = a; this.weather = weather;
    this.keep = new Set([...(this.keep ?? []), ...keep]);
    for (const f of this.waiting.splice(0)) f();
    this.onPlace?.();
  }
  rolling: () => boolean = () => false;
  /** ms of this turn the hidden page may take */
  get share() { return this.crossing && !this.crossing.presented ? this.pace?.() ?? STILL : STILL; }
  doors?: 'swing' | 'butterfly';
  doorSound: ((open: boolean) => void) | null = null;
  doorCard: THREE.Group | null = null;
  /** set by main() once everything it builds exists: releases its scene, renderer, people and listeners */
  cleanup: (() => void) | null = null;
  private undo: (() => void)[] = [];
  onDispose(fn: () => void) { this.undo.push(fn); }

  /** A parked build can be cancelled at any yield. Never resume it on a
   * later visit's canvas or register another animation loop. */
  async buildFrame() {
    // Visible loading steps should always get a paint. While parked the new
    // scene is hidden. Prefer the next paint there too, but a busy GPU may
    // delay it for many scheduler turns. Allow one more slice after 50 ms
    // without queuing up callbacks or advancing either world's clock.
    await new Promise<void>(resolve => {
      if (!this.crossing || this.crossing.presented || document.hidden || this.rolling()) {
        requestAnimationFrame(() => resolve());
        return;
      }
      const frame = requestAnimationFrame(() => { clearTimeout(task); resolve(); });
      const task = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 50);
    });
    this.since = performance.now();
    if (this.dead) throw new Error('disposed while loading');
  }
  /** between two pieces of the build (engine/slices.ts): goes straight on while this turn has time left, else waits for the next.
   *  Standing still the rest of a frame is no use to anybody: the next turn comes with the frame or a few ms later */
  turn(): Promise<void> | void {
    if (this.dead) throw new Error('disposed while loading');
    const hidden = !!this.crossing && !this.crossing.presented, share = this.share;
    if (performance.now() - this.since < share) return;
    if (!hidden || this.rolling() || document.hidden) return this.buildFrame();
    return new Promise<void>((resolve, reject) => {
      const go = () => { clearTimeout(task); cancelAnimationFrame(frame); this.since = performance.now(); if (this.dead) reject(new Error('disposed while loading')); else resolve(); };
      const frame = requestAnimationFrame(go), task = setTimeout(go, 4);
    });
  }
  private since = performance.now();

  /** run f (a constructor that puts listeners on window or document), keeping each listener so dispose takes it off */
  track<T>(f: () => T): T {
    const targets: EventTarget[] = [window, document], undo = this.undo, self = this;
    const own = targets.map((t) => Object.prototype.hasOwnProperty.call(t, 'addEventListener'));
    const orig = targets.map((t) => t.addEventListener);
    targets.forEach((t, i) => {
      t.addEventListener = function (this: EventTarget, type: string, l: EventListenerOrEventListenerObject | null, o?: boolean | AddEventListenerOptions) {
        if (l) undo.push(() => t.removeEventListener(type, l, o));
        // (while you still drive, the keys and the taps are the drive's alone: the page hears them from Park on)
        if (l && self.ahead && /^(key|pointer|touch|mouse|click|wheel)/.test(type)) { let off = false; undo.push(() => { off = true; }); self.waiting.push(() => { if (!off) orig[i].call(t, type, l, o); }); return; }
        return orig[i].call(t, type, l, o);
      } as EventTarget['addEventListener'];
    });
    try { return f(); }
    finally { targets.forEach((t, i) => { if (own[i]) t.addEventListener = orig[i]; else delete (t as { addEventListener?: unknown }).addEventListener; }); }
  }
  /** a listener added by main() itself, taken off on dispose */
  listen(t: EventTarget, type: string, l: EventListener) { t.addEventListener(type, l); this.undo.push(() => t.removeEventListener(type, l)); }

  private held: Held = new Map();
  /** note every 'dispose' listener this page's renderer adds, from its first frame to release() */
  watch(renderer: THREE.WebGLRenderer) {
    hook();
    const r = renderer as unknown as Record<string, (...a: unknown[]) => unknown>, held = this.held;
    for (const k of ['render', 'compile', 'compileAsync', 'initTexture', 'setRenderTarget', 'copyTextureToTexture', 'copyFramebufferToTexture']) {
      const f = r[k]; if (typeof f !== 'function') continue;
      r[k] = function (this: unknown, ...a: unknown[]) { const was = noting; noting = held; try { return f.apply(this, a); } finally { noting = was; } };
    }
  }

  /**
   * Release what the page built: its own disposables (the people, the parked cars, the composer) first, then every
   * geometry, material and texture still in the scene (which takes the renderer's listeners off the shared ones, the
   * game's palms and car materials among them, so nothing keeps the old renderer alive), then the renderer and its
   * context. The HUD objects' callbacks are blanked, so a stray key on a listener that outlived us reaches nothing.
   */
  release(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, parts: Disposable[] = [], huds: object[] = []) {
    for (const p of parts) { try { p?.dispose(); } catch { /* already gone */ } }
    disposeTree(scene, this.keep);
    const sc = scene as THREE.Scene;
    for (const t of [sc.environment, sc.background]) if (t && (t as THREE.Texture).isTexture) (t as THREE.Texture).dispose();
    for (const h of huds) for (const k of Object.keys(h)) {
      const r = h as Record<string, unknown>;
      if (/^on[A-Z]/.test(k) && typeof r[k] === 'function') r[k] = () => {};
      if (k === 'paused' || k === 'orderOpen') r[k] = false;
    }
    try { renderer.renderLists.dispose(); } catch { /* fine */ }
    renderer.dispose();
    for (const [f, on] of this.held) for (const r of on) (r.deref() as unknown as { removeEventListener(type: string, f: unknown): void } | undefined)?.removeEventListener('dispose', f);
    this.held.clear();
    scene.clear(); dropPose();                    // (a bone or a prop held somewhere no longer leads up to the whole venue)
    // Dropping the context at once waited for the GPU to finish this page's last frames, inside the first driving
    // frame back: 603 ms of the 667 ms frame at Lot 57 Ultra on the suite's software GPU, the loss itself 21 ms
    // (a pixel read timed just before it, 2026-12-17). The scene's GPU objects are already released above, so the
    // drawing buffer is all that is left. Don't clear a final visible frame.
    // Shrink it at unmount, then drop the context once those frames are done.
    this.onDispose(() => {
      const canvas = renderer.domElement;
      try { canvas.width = canvas.height = 1; } catch { /* fine */ }
      setTimeout(() => { try { renderer.forceContextLoss(); } catch { /* fine */ } }, 1000);
    });
  }

  /** Drop the scene once. The host and its canvas survive until the return draw. */
  retireScene() {
    const release = this.cleanup;
    this.cleanup = null;
    release?.();
  }

  /** stop: the loop sees dead, main's cleanup releases, the tracked listeners come off */
  stop() {
    if (this.dead) return;
    this.dead = true;
    try { this.retireScene(); } finally {
      this.onDrive = null;
      for (const u of this.undo.splice(0).reverse()) { try { u(); } catch { /* fine */ } }
    }
  }
}

/** three r160 keeps an EventDispatcher's listeners in _listeners (not typed) */
const disposeListeners = (o: THREE.EventDispatcher) => ((o as unknown as { _listeners?: Record<string, unknown[]> })._listeners?.dispose ?? []).slice();

/** dispose every geometry, material and texture under root (each once); listeners in keep stay on the materials */
export function disposeTree(root: THREE.Object3D, keep?: ReadonlySet<unknown>) {
  const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>(), texs = new Set<THREE.Texture>();
  const tex = (v: unknown) => { if (v && (v as THREE.Texture).isTexture) texs.add(v as THREE.Texture); };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    const ms = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mt of ms) mats.add(mt);
    const sk = o as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh && sk.skeleton) sk.skeleton.dispose();
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) { try { im.dispose(); } catch { /* fine */ } }
    const l = o as THREE.Light & { shadow?: THREE.LightShadow };
    if ((l as THREE.Light).isLight && l.shadow?.map) l.shadow.map.dispose();
  });
  for (const mt of mats) {
    for (const v of Object.values(mt)) tex(v);
    const u = (mt as THREE.ShaderMaterial).uniforms;
    if (u) for (const k of Object.keys(u)) { const v = u[k]?.value; if (Array.isArray(v)) v.forEach(tex); else tex(v); }
  }
  for (const g of geos) g.dispose();
  for (const mt of mats) {
    // The game lends the page your car's materials, which still carry the
    // driving renderer's listener. Firing it too dropped the drive's programs
    // (paint, stipple, honeycomb...), linked again inside the first driving
    // frame back (about 80 ms on the suite's software GPU). Fire only this
    // page's renderer. Textures and geometries need no such care: the drive
    // let go of its own while you walked (Game.parkGpu).
    const held = keep?.size ? disposeListeners(mt).filter((f) => keep.has(f)) : [];
    const on = mt as unknown as { addEventListener(type: string, f: unknown): void; removeEventListener(type: string, f: unknown): void };
    for (const f of held) on.removeEventListener('dispose', f);
    try { mt.dispose(); } finally {
      for (const f of held) on.addEventListener('dispose', f);   // (back on even if dispose throws: codex/drive-lots 8129c63ea)
    }
  }
  for (const t of texs) t.dispose();
}

/**
 * Mount a page's main(embed) in host. With options.html, the page's markup and styles go into the host and the
 * document's other stylesheets are switched off until dispose. The returned ready resolves once the page reports
 * window.__onfoot.ready (its first frames drawn), or rejects with the page's error.
 */
export function mountPage(host: HTMLElement, o: MountOptions, run: (e: Embed) => Promise<void>): Mounted {
  const e = new Embed();
  e.crossing = o.crossing;
  let present = () => {};
  e.onDrive = o.onDrive ?? null; e.paint = o.paint;
  e.houseMiles = o.houseMiles;
  e.pace = o.pace; e.ahead = !!o.ahead; if (o.rolling) e.rolling = o.rolling;
  e.lotArrival = o.lotArrival; e.far = o.far; e.weather = o.weather; e.sky = o.sky; e.keep = o.keep; e.stash = o.stash; e.round = o.round;
  e.doors = o.doors; e.doorSound = o.doorSound ?? null; e.doorCard = o.doorCard ?? null;
  let restore: (() => void) | null = null;
  applyGlass(clearGlass());
  if (!o.html) { const st = document.createElement('style'); st.dataset.glass = ''; st.textContent = glassCss; document.head.appendChild(st); }
  else {
    const doc = new DOMParser().parseFromString(o.html, 'text/html');
    const off: (HTMLStyleElement | HTMLLinkElement)[] = [];
    for (const s of Array.from(document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]'))) if (!s.disabled && s.dataset.fonts === undefined && !host.contains(s)) off.push(s);   // (what the game put in the host itself, as a round's strip and SPLASH button, stays on)
    const style = document.createElement('style'); style.dataset.onfoot = '';
    style.textContent = [...Array.from(doc.querySelectorAll('style:not([data-fonts])')).map((s) => s.textContent ?? ''), glassCss].join('\n');
    document.head.appendChild(style);
    const staged = !!o.crossing;
    // Stage under the game's active styles. The two stylesheets are never
    // enabled together across a paint (both define .panel, .pill, etc.).
    if (staged) {
      style.disabled = true;
      host.hidden = host.inert = true;
      // The walking input also listens on window. A held accelerator or
      // camera key must not move the new player while the lot is staging.
      const gate = (event: Event) => { if (e.crossing?.active && !e.crossing.held) event.stopImmediatePropagation(); };
      for (const name of ['keydown','keyup','pointerdown','touchstart']) {
        window.addEventListener(name, gate, true);
        e.onDispose(() => window.removeEventListener(name, gate, true));
      }
    } else for (const s of off) s.disabled = true;
    present = () => {
      if (!staged || e.dead) return;
      for (const s of off) s.disabled = true;
      style.disabled = false;
      host.querySelector<HTMLElement>('#loading')?.style.setProperty('display','none','important');
      host.hidden = host.inert = false;
      host.querySelector<HTMLElement>('#view')?.focus({ preventScroll: true });
    };
    for (const n of Array.from(doc.body.childNodes)) {
      if (n.nodeType === 1 && /^(SCRIPT|NOSCRIPT)$/.test((n as Element).tagName)) continue;
      host.appendChild(document.importNode(n, true));
    }
    const bodyClass = document.body.className, title = document.title;
    restore = () => {
      host.replaceChildren(); style.remove(); glassLight(false);
      for (const s of off) s.disabled = false;
      document.body.className = bodyClass; document.title = title;
    };
  }
  const w = window as Window & { __onfoot?: Record<string, unknown>; __onfootError?: string };
  w.__onfootError = undefined;
  // (the page's own boot keeps its old behaviour: ready is main() itself)
  const ready = !o.html ? run(e) : run(e).then(() => new Promise<void>((res, rej) => {
    let t0 = performance.now();
    const poll = () => {
      if (e.crossing?.held) t0 = performance.now();     // built ahead while parked: the clock starts at Get out
      if (e.dead) { rej(new Error('disposed while loading')); return; }
      if (w.__onfoot?.ready) { res(); return; }
      if (w.__onfootError) { rej(new Error(w.__onfootError)); return; }
      if (performance.now() - t0 > 600000) { rej(new Error('the venue took over 10 minutes to load')); return; }
      setTimeout(poll, 50);
    };
    poll();
  }));
  return {
    ready, present,
    place(a, weather, keep) { e.place(a, weather, keep); },
    retireScene() { e.retireScene(); },
    dispose() {
      if (e.dead) return;
      try { e.stop(); } finally {
        delete w.__onfoot;
        restore?.(); restore = null;
      }
    },
  };
}

/** the options as the address a standalone page reads (its own ?quality=, ?day=, ?hour=, ?car=, ?motion=, ?hint=) */
export function optionsToParams(o: MountOptions, base = ''): URLSearchParams {
  const q = new URLSearchParams(base);
  if (o.quality) q.set('quality', o.quality);
  if (o.car) q.set('car', o.car);
  if (o.clock && !o.clock.live) { q.set('day', String(o.clock.day)); q.set('hour', String(o.clock.hour)); }
  else if (o.clock?.live) { q.delete('day'); q.delete('hour'); }
  if (o.reducedMotion !== undefined) q.set('motion', o.reducedMotion ? 'reduced' : 'full');
  if (o.hint !== undefined) q.set('hint', o.hint ? '1' : '0');
  return q;
}
