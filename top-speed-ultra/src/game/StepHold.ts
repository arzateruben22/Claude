// The step out of the car and back in, on HD and Ultra: one soft change of light between the two scenes (2026-12-27).
// Both draw the same place from the same point at the swap, but not in the same light: the asphalt and the open cabin beside
// you jumped a shade by day, and at night went from the street's blue to near black in one frame. (A grey lift over both used to
// hide it, and was itself seen.) So the last picture of the one stays over the first pictures of the other and lets go within
// HOLD seconds, in the last pass each of them has anyway (no program of its own). One copy of one frame, held for that long.
// Retro's scenes match and take none of this.
import { CanvasTexture, LinearFilter, type Texture } from 'three';

const HOLD = 0.12;   // (the view turns away fast: at 0.3 s the held car hung over the picture as a double exposure, seen from 0.08 s on)
export const STEP_HOLD_GLSL = 'uniform sampler2D uHold; uniform float uHoldK;';
/** after everything else in a last pass, in display colour; `c` the pass's colour */
export const stepHoldMix = (c: string) => `if ( uHoldK > 0.0 ) ${c} = mix( ${c}, texture2D( uHold, vUv ).rgb, uHoldK );`;

type Side = 'drive' | 'walk';
export const STEP_HOLD = {
  map: null as Texture | null, side: 'walk' as Side, t: 0,
  /** the held picture's share of `side`'s next frame */
  k(side: Side) { if (!this.map || side !== this.side) return 0; const x = Math.min(1, this.t / HOLD); return 1 - x * x * (3 - 2 * x); },
  /** right after a scene's last draw, in the same tick (its canvas still has the picture): kept for `side`'s first frames */
  take(from: HTMLCanvasElement, side: Side) {
    if (this.map && this.side === side) return;
    this.clear();
    const shot = document.createElement('canvas'); shot.width = from.width; shot.height = from.height;
    const g = shot.getContext('2d', { alpha: false }); if (!g) return;
    g.drawImage(from, 0, 0);
    const map = new CanvasTexture(shot);
    map.generateMipmaps = false; map.minFilter = map.magFilter = LinearFilter;
    map.onUpdate = () => { shot.width = shot.height = 0; };   // (on the graphics card now: the copy goes)
    this.map = map; this.side = side; this.t = 0;
  },
  /** after each frame `side` has drawn */
  shown(side: Side, dt: number) { if (!this.map || side !== this.side) return; this.t += Math.min(1 / 16, Math.max(1 / 144, dt)); if (this.t >= HOLD) this.clear(); },
  clear() { this.map?.dispose(); this.map = null; },
};
