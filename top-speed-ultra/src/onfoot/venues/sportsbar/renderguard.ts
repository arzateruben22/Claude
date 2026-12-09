// (2026-12-09) The render guard: no silent black screen at HD or Ultra. The owner's iPhone (live v51, 2026-12-08) drew
// the bar black after choosing HD: one non-finite pixel in the HDR frame (the pendant cones' pow() on Apple GPUs, see
// look.ts ConeShader) is spread over the whole picture by the bloom's blur, and the tone map turns it black. look.ts
// fixes that shader; this is the net for whatever else a device can't draw at a preset:
//   - a shader program that fails to compile or link (three's debug.onShaderError),
//   - a post-chain target the device can't render into (no float colour buffers, or an incomplete framebuffer),
//   - a lost WebGL context (on a phone, usually memory),
//   - a frame that comes out black through the post chain while the same view drawn straight to the screen isn't.
// Any of them steps the page down one preset (Ultra to HD, HD to Low) and says so in a toast (main.ts does the step).
// The frame test is cheap: every 1.5 s at HD or Ultra three one-pixel rows of the drawn frame are read back (a few KB);
// only if they're near black is the view drawn again without post to compare (one extra render, then the frame again).
import * as THREE from 'three';

export type GuardReason = 'shader' | 'target' | 'context' | 'black';
export const REASON_TEXT: Record<GuardReason, string> = {
  shader: 'a shader failed to build', target: 'its render targets are not supported', context: 'the graphics context was lost', black: 'the picture came out black',
};

export class RenderGuard {
  /** what the guard saw (test hook): checks run, the last rows' and direct frame's near-black shares, step-downs */
  readonly log = { checks: 0, confirms: 0, lastRows: -1, lastDirect: -1, shaderErrors: 0, steps: [] as { from: string; reason: GuardReason; t: number }[] };
  private pending: GuardReason | null = null;
  private nextAt = 0;
  private rowBuf = new Uint8Array(0);

  constructor(private renderer: THREE.WebGLRenderer, private post: () => boolean) {
    renderer.debug.checkShaderErrors = true;
    // (three logs nothing itself once this is set, so the log is kept here)
    renderer.debug.onShaderError = (g, program, vs, fs) => {
      this.log.shaderErrors++;
      const info = (sh: WebGLShader) => (g.getShaderParameter(sh, g.COMPILE_STATUS) ? '' : g.getShaderInfoLog(sh) ?? '');
      console.error('THREE.WebGLProgram: shader error', g.getError(), 'link', g.getProgramParameter(program, g.LINK_STATUS), g.getProgramInfoLog(program), info(vs), info(fs));
      this.flag('shader');
    };
  }

  /** a problem seen; the page acts on it at the end of the frame (take() hands it over once) */
  flag(r: GuardReason) { if (!this.pending) this.pending = r; }
  take(): GuardReason | null { const r = this.pending; this.pending = null; return r; }

  /** can this device render into the post chain's half-float targets? (WebGL2 needs one of the two extensions turned on) */
  floatTargets() { const e = this.renderer.extensions; return e.has('EXT_color_buffer_float') || e.has('EXT_color_buffer_half_float'); }

  /** after a preset is applied: the post chain's target complete? (renders nothing; restores the bound target) */
  checkTarget(rt: THREE.WebGLRenderTarget | null) {
    if (!rt) return true;
    if (!this.floatTargets() && rt.texture.type !== THREE.UnsignedByteType) { this.flag('target'); return false; }
    const r = this.renderer, gl = r.getContext(), prev = r.getRenderTarget();
    r.setRenderTarget(rt); const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER); r.setRenderTarget(prev);
    if (st !== gl.FRAMEBUFFER_COMPLETE) { this.flag('target'); return false; }
    return true;
  }

  /** soon after a preset is applied or the page starts: check the very next frames */
  soon() { this.nextAt = 0; }

  /** near-black share of three one-pixel rows of what was just drawn (25%, 50% and 75% up the frame) */
  private rows() {
    const gl = this.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (this.rowBuf.length !== w * 4) this.rowBuf = new Uint8Array(w * 4);
    let black = 0, n = 0;
    for (const f of [0.25, 0.5, 0.75]) {
      gl.readPixels(0, Math.floor(h * f), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.rowBuf);
      for (let i = 0; i < this.rowBuf.length; i += 4) { const y = 0.2126 * this.rowBuf[i] + 0.7152 * this.rowBuf[i + 1] + 0.0722 * this.rowBuf[i + 2]; if (y < 6) black++; n++; }
    }
    return n ? black / n : 0;
  }

  /** right after the frame is drawn (same task, before it's shown). `direct` draws the view straight to the screen with
   *  no post chain; `redraw` draws the frame again as it should be. Returns true when the post chain made it black. */
  afterRender(now: number, direct: () => void, redraw: () => void, force = false) {
    if (!this.post() || (!force && now < this.nextAt)) return false;
    this.nextAt = now + 1500; this.log.checks++;
    const r = this.renderer; r.setRenderTarget(null);
    const a = this.rows(); this.log.lastRows = +a.toFixed(3);
    if (a < 0.9) return false;
    this.log.confirms++;
    direct(); const b = this.rows(); this.log.lastDirect = +b.toFixed(3);
    redraw();
    if (b < 0.6) { this.flag('black'); return true; }
    return false;
  }
}
