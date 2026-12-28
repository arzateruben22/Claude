// (2026-12-28) A phone on its side, a guest at arm's length, and the panel you answer them on lies over their face. In first
// person the look tips down until the whole face stands over it, 17 degrees below level at most and never against your own
// hand; a second after the talk is over it comes back up as far as it went, unless you have looked about yourself since (a
// look left tipped has no room over a near guest's head for their bubble). Both venues' pages.
const LOWEST = -0.3, BACK = 1, EASE = 0.22;
export class LookTip {
  private hand = 0; private down = 0; private rest = 0; private was = NaN; private speed = 0;
  /** `over`: how many pixels of the face are under the panel (0: none); `scale`: the pixels a metre is at one metre; `talking`:
   *  the panel or the typing box is up, or your circle is still talking */
  step(p: { pitch: number }, dt: number, moved: boolean, first: boolean, over: number, scale: number, talking: boolean) {
    if (moved) { this.hand = 1.5; this.down = 0; this.speed = 0; } else this.hand = Math.max(0, this.hand - dt);
    this.rest = talking ? BACK : Math.max(0, this.rest - dt);
    if (!first || p.pitch !== this.was) this.down = this.speed = 0;   // (a seat, the car's walk or a view of its own has set the look since: nothing to give back)
    if (first) this.tip(p, dt, over, scale);
    this.was = p.pitch;
  }
  private tip(p: { pitch: number }, dt: number, over: number, scale: number) {
    if (over > 0 && this.hand <= 0 && p.pitch > LOWEST) this.ease(p, dt, Math.min(p.pitch - LOWEST, Math.atan(over / scale)));
    else if (this.down > 0 && this.rest <= 0) this.ease(p, dt, -this.down);
    else this.speed = 0;
  }
  /** `far` further down (up when negative): from rest, fastest in the middle, to rest, about half a second in all (a critically damped
   *  spring), so the picture is never thrown (it began at 90 degrees a second, 3 degrees in the first frame) */
  private ease(p: { pitch: number }, dt: number, far: number) {
    const w = 2 / EASE, x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), t = (this.speed - w * far) * dt; let d = far + (-far + t) * k; this.speed = (this.speed - w * t) * k;
    if ((far - d) * far <= 0 || Math.abs(far - d) < 0.0003) { d = far; this.speed = 0; }
    p.pitch -= d; this.down = Math.max(0, this.down + d);
  }
}
