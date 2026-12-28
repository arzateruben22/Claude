// (2026-12-28) A phone on its side, a guest at arm's length, and the panel you answer them on lies over their face. In first
// person the look tips down until the whole face stands over it, 17 degrees below level at most and never against your own
// hand; a second after the talk is over it comes back up as far as it went, unless you have looked about yourself since (a
// look left tipped has no room over a near guest's head for their bubble). Both venues' pages.
const LOWEST = -0.3, BACK = 1;
export class LookTip {
  private hand = 0; private down = 0; private rest = 0; private was = NaN;
  /** `over`: how many pixels of the face are under the panel (0: none); `scale`: the pixels a metre is at one metre; `talking`:
   *  the panel or the typing box is up, or your circle is still talking */
  step(p: { pitch: number }, dt: number, moved: boolean, first: boolean, over: number, scale: number, talking: boolean) {
    if (moved) { this.hand = 1.5; this.down = 0; } else this.hand = Math.max(0, this.hand - dt);
    this.rest = talking ? BACK : Math.max(0, this.rest - dt);
    if (!first || p.pitch !== this.was) this.down = 0;   // (a seat, the car's walk or a view of its own has set the look since: nothing to give back)
    if (first) this.tip(p, dt, over, scale);
    this.was = p.pitch;
  }
  private tip(p: { pitch: number }, dt: number, over: number, scale: number) {
    if (over > 0 && this.hand <= 0 && p.pitch > LOWEST) { const d = Math.atan(over / scale) * Math.min(1, dt * 6); p.pitch -= d; this.down += d; }
    else if (this.down > 0 && this.rest <= 0) { const d = Math.min(this.down, Math.max(0.0005, this.down * Math.min(1, dt * 6))); p.pitch += d; this.down -= d; }
  }
}
