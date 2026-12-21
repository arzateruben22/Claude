// (2026-12-09) The render guard: no silent black screen at HD or Ultra. The owner's iPhone (live v51, 2026-12-08) drew
// the bar black after choosing HD: one non-finite pixel in the HDR frame (the pendant cones' pow() on Apple GPUs, see
// look.ts ConeShader) is spread over the whole picture by the bloom's blur, and the tone map turns it black. look.ts
// fixes that shader; this is the net for whatever else a device can't draw at a preset:
//   - a shader program that fails to compile or link (three's debug.onShaderError),
//   - a post-chain target the device can't render into (no float colour buffers, or an incomplete framebuffer),
//   - a lost WebGL context (on a phone, usually memory),
//   - a frame that comes out black through the post chain while the same view drawn straight to the screen isn't.
// Any of them steps the page down one preset (Ultra to HD, HD to Low) and says so in a toast (main.ts does the step).
// The frame test is cheap: every 1.5 s at HD or Ultra three one-pixel rows of the drawn frame are read back (a few KB),
// through a pixel buffer and a fence so the page never waits for the GPU (2026-12-20);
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

  /** near-black share of three one-pixel rows (25%, 50% and 75% up the frame), `w` pixels each, in `buf` */
  private share(buf: Uint8Array, w: number) {
    let black = 0, n = 0;
    for (let i = 0; i < w * 12; i += 4) { const y = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; if (y < 6) black++; n++; }
    return n ? black / n : 0;
  }
  /** the three rows of what was just drawn, read at once: this waits for the GPU to finish the frame (the rare confirm,
   *  and a context with no pixel buffers) */
  private rows() {
    const gl = this.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (this.rowBuf.length !== w * 12) this.rowBuf = new Uint8Array(w * 12);
    const row = new Uint8Array(w * 4);
    [0.25, 0.5, 0.75].forEach((f, k) => { gl.readPixels(0, Math.floor(h * f), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row); this.rowBuf.set(row, k * w * 4); });
    return this.share(this.rowBuf, w);
  }
  // (2026-12-20) The routine check no longer waits for the GPU. readPixels into client memory blocks until the frame
  // just drawn has finished: a whole frame of raster on the suite's software GPU (570 to 700 ms of one tick at Ultra,
  // tests/_park-trace.mjs, the tick the walk's step out of the car ended on), and a stall of up to a frame on a phone
  // every 1.5 s. The rows are now copied into a pixel buffer on the GPU's own time behind a fence; a later frame
  // collects them once the fence has passed, without waiting. A black frame is caught a frame or two later than before.
  private pbo: WebGLBuffer | null = null;
  private fence: WebGLSync | null = null;
  private fenceW = 0;
  private gl2() { const gl = this.renderer.getContext() as WebGL2RenderingContext; return typeof gl.fenceSync === 'function' ? gl : null; }
  /** start the copy of the three rows (WebGL2); false when it has to be read at once instead */
  private begin() {
    const gl = this.gl2(); if (!gl) return false;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (this.pbo && !gl.isBuffer(this.pbo)) this.pbo = null;   // (a restored context: the old buffer went with the lost one)
    this.pbo ??= gl.createBuffer();
    if (!this.pbo) return false;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, w * 12, gl.STREAM_READ);
    [0.25, 0.5, 0.75].forEach((f, k) => gl.readPixels(0, Math.floor(h * f), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, k * w * 4));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.fenceW = w;
    gl.flush();
    return !!this.fence;
  }
  /** the rows' near-black share once the GPU has copied them; -1 while it hasn't (or the read was lost) */
  private collect() {
    const gl = this.gl2(), fence = this.fence;
    if (!gl || !fence) return -1;
    if (gl.isContextLost()) { this.fence = null; this.pbo = null; return -1; }
    const st = gl.clientWaitSync(fence, 0, 0);
    if (st === gl.TIMEOUT_EXPIRED) return -1;
    gl.deleteSync(fence); this.fence = null;
    if (st === gl.WAIT_FAILED) return -1;
    const w = this.fenceW;
    if (this.rowBuf.length !== w * 12) this.rowBuf = new Uint8Array(w * 12);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.rowBuf);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return this.share(this.rowBuf, w);
  }
  /** is a read still on its way? (test hook) */
  get reading() { return !!this.fence; }

  /** right after the frame is drawn (same task, before it's shown). `direct` draws the view straight to the screen with
   *  no post chain; `redraw` draws the frame again as it should be. Returns true when the post chain made it black.
   *  The rows of one frame are judged on a later one; only a near-black result draws and reads at once to confirm. */
  afterRender(now: number, direct: () => void, redraw: () => void, force = false) {
    if (!this.post()) return false;
    let a = -1;
    if (this.fence) { a = this.collect(); if (a < 0 && this.fence) return false; }   // (still copying: nothing new yet)
    if (a < 0) {
      if (!force && now < this.nextAt) return false;
      this.nextAt = now + 1500; this.log.checks++;
      const r = this.renderer; r.setRenderTarget(null);
      if (this.begin()) return false;
      a = this.rows();
    }
    this.log.lastRows = +a.toFixed(3);
    if (a < 0.9) return false;
    this.log.confirms++;
    this.renderer.setRenderTarget(null);
    direct(); const b = this.rows(); this.log.lastDirect = +b.toFixed(3);
    redraw();
    if (b < 0.6) { this.flag('black'); return true; }
    return false;
  }
}
