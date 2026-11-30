// The GLB car's manager: the flag, which tier is wanted, the load in the background, and when the car may change.
//
// The rule that keeps the drive smooth: nothing about the car changes while the player is driving.
//  - Getting a tier ready is CPU work only, off the frame's critical path: the bytes are decoded in slices, the glTF is
//    parsed by promises (the meshopt decode is a few milliseconds, the images decode off the main thread), and nothing
//    touches the GPU. It may run at any time.
//  - The swap (the code-built car out, the GLB car in) happens only at a safe moment, which the host names (`safe()`:
//    the menu's attract drive, a pause, a loading screen). The code-built car's buffers are freed first and the GLB's
//    buffers and textures are uploaded by the next frame's draw, so the two cars are never on the GPU together (no
//    peak above either), and the upload's and the shader compile's cost lands on a frame nobody is steering through.
//    On High and Ultra the game's own warm-up then runs as after any rebuild.
//  - Leaving is the same in reverse and can never fail: the code-built car is built from code, synchronously.
//
// States: off (flag off, or this build has no asset) -> idle -> loading -> ready (a model waiting for a safe moment)
// -> live (PlayerCar wears it). failed (with `why`): the code-built car stays, and the tier isn't tried again this
// session. One model at most exists; choosing another car, another tier or losing the WebGL context drops it.
import { CAR3D_BUDGET, car3dFlag, saveCar3dFlag } from './budget';
import type { Car3dTier } from './budget';
import { car3dManifest } from './assets';
import type { Car3dManifest } from './assets';
import type { Car3dModel } from './model';
import type { LoadLog } from './load';

export type Car3dState = 'off' | 'idle' | 'loading' | 'ready' | 'live' | 'failed';
export interface Car3dReport { state: Car3dState; on: boolean; asset: boolean; tier: Car3dTier | null; lod: Car3dTier | null; why: string; swaps: number; load: LoadLog | null; stats: Car3dModel['stats'] | null; budget: (typeof CAR3D_BUDGET)[Car3dTier] | null }

export class Car3d {
  private on = car3dFlag();
  private manifest: Car3dManifest | null = null;
  private asked = false;
  private state: Car3dState = 'off';
  private why = '';
  private want: Car3dTier | null = null;        // the tier the hypercar should wear now (null: another car is chosen)
  private model: Car3dModel | null = null;
  private modelFor_: Car3dTier | null = null;   // the tier the model was loaded for (the file may be the next one down)
  private job = 0;                              // the load in flight (a newer want or a drop makes an older one moot)
  private failed = new Set<Car3dTier>();
  private denied = '';                          // set for the session after a memory loss
  private log: { last: LoadLog | null } = { last: null };
  swaps = 0;
  /** called when a model has become ready (the host swaps at its next safe moment) */
  onReady: (() => void) | null = null;

  get enabled() { return this.on && !this.denied; }
  get report(): Car3dReport {
    return { state: this.state, on: this.on, asset: !!this.manifest, tier: this.want, lod: this.model?.tier ?? null, why: this.why, swaps: this.swaps, load: this.log.last, stats: this.model?.stats ?? null, budget: this.want === null ? null : CAR3D_BUDGET[this.want] };
  }

  /** the flag, live (tests, and a future Settings switch); the host reconfigures the car after it */
  setFlag(on: boolean) { this.on = on; saveCar3dFlag(on); if (!on) { this.drop('the flag is off'); this.state = 'off'; } else if (this.state === 'off') { this.state = 'idle'; this.why = ''; this.failed.clear(); } }

  /**
   * The model the hypercar should wear now, or null for the code-built car. `tier` null: another car is chosen.
   * `safe`: the car may change now. A model that is ready is handed over only when safe; one already live stays
   * live whatever `safe` says (a repaint mid-drive keeps the car it has).
   */
  modelFor(tier: Car3dTier | null, safe: boolean): Car3dModel | null {
    if (!this.enabled) { this.want = null; if (this.model) this.drop(this.denied || 'the flag is off'); this.state = 'off'; return null; }
    if (tier === null) { this.want = null; if (this.model || this.state === 'loading') this.drop(''); this.state = 'idle'; return null; }
    if (this.model && this.modelFor_ !== tier) this.drop('');
    this.want = tier;
    if (this.model) {
      if (this.state === 'live') return this.model;
      if (safe) { this.state = 'live'; this.swaps++; return this.model; }
      return null;                                                // ready, waiting for its moment
    }
    if (this.failed.has(tier)) { this.state = 'failed'; return null; }
    if (this.asked && !this.manifest) { this.state = 'off'; return null; }   // this build carries no GLB car
    if (this.state !== 'loading') void this.load(tier);
    return null;
  }
  /** a model is ready and waiting for a safe moment */
  get waiting() { return this.state === 'ready'; }
  /** resolves when the load in flight (if any) has settled, or after `ms` */
  settle(ms: number): Promise<void> {
    if (this.state !== 'loading') return Promise.resolve();
    return new Promise((res) => { const t0 = performance.now(); const poll = () => (this.state !== 'loading' || performance.now() - t0 > ms ? res() : setTimeout(poll, 50)); poll(); });
  }

  private async load(tier: Car3dTier) {
    const job = ++this.job;
    this.state = 'loading'; this.why = '';
    try {
      if (!this.asked) { this.asked = true; this.manifest = await car3dManifest(); }
      if (job !== this.job) return;
      // the tier's own file, or the nearest one down that this build carries (never one up: the budget is the wanted tier's)
      const lod = [...(this.manifest?.lods ?? [])].sort((a, b) => a.tier - b.tier).find((l) => l.tier >= tier);
      if (!this.manifest || this.manifest.car !== 'oc-hyper') { this.state = 'off'; this.why = 'this build carries no GLB car'; return; }
      if (!lod) throw new Error(`the asset has no tier ${tier} or lower`);
      const { loadCar3d } = await import('./load');
      if (job !== this.job) return;
      const model = await loadCar3d(lod, this.log);
      if (job !== this.job) { model.dispose(); return; }           // the car, the tier or the flag changed meanwhile
      model.onDispose = () => { if (this.model === model) { this.model = null; if (this.state === 'live' || this.state === 'ready') this.state = this.enabled ? 'idle' : 'off'; } };
      this.model = model; this.modelFor_ = tier; this.state = 'ready';
      this.onReady?.();
    } catch (e) {
      if (job !== this.job) return;
      this.failed.add(tier); this.state = 'failed'; this.why = e instanceof Error ? e.message : String(e);
      console.warn('car3d: the code-built car stays.', this.why);
    }
  }

  /** PlayerCar could not wear the model: the code-built car stays, and this tier isn't tried again */
  reject(model: Car3dModel, why: string) {
    this.failed.add(model.tier); this.state = 'failed'; this.why = why;
    if (this.model === model) this.model = null;
    console.warn('car3d: the code-built car stays.', why);
  }
  /** let go of the model and any load in flight (the host has already taken the model off the car, or does so next) */
  drop(why: string) {
    this.job++;
    const m = this.model; this.model = null;
    if (m) { m.onDispose = null; m.dispose(); }
    if (this.state !== 'off' && this.state !== 'failed') this.state = 'idle';
    if (why) this.why = why;
  }
  /** the WebGL context was lost. `memory`: the game put it down to graphics memory (no GLB car again this session) */
  contextLost(memory: boolean) {
    if (memory) this.denied = 'graphics memory ran out earlier this session';
    this.drop(memory ? this.denied : 'the graphics context was reset');
  }
}
