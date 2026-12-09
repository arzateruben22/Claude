// Vega & Vinnie's loading screen (owner, 2026-12-09, owner-refs/images/vv-loading-2026-12-09/loading-screen-ref.png;
// brief owner-refs/briefs/vv-loading-hud-2026-12-09.md): shown while the bar builds, both when you get out of the car
// in the game and on the page's own link. The owner's own art behind it (the ref cropped to the storefront, without its
// baked text and bar: vv-loading-bg.webp, 480 x 690, about 34 KB, inlined by the build), darkened toward the foot; the
// OC mark at the top left (traced in code from the mask, src/preview/oc-mark.ts: no image); the street in small ice-blue
// italic caps, the name huge and heavy, the line under it; a slanted ice-blue bar driven by the real build steps, the
// step's own words on the left and the percent on the right. The markup is in sportsbar.html (it reads without JS);
// this paints the art and the mark and moves the bar. Reduced motion: the bar jumps, no fade (doneLoading).
import bg from './vv-loading-bg.webp';
import { OC_MARK, OC_MARK_BOX } from '../../../preview/oc-mark';

let reducedNow = false;

/** the art and the mark (once, at the start of the build) */
export function paintLoadScreen(reduced: boolean) {
  reducedNow = reduced;
  const el = document.getElementById('loading'); if (!el) return;
  el.classList.add('vvl');
  if (reduced) el.classList.add('vvl-rm');
  const art = el.querySelector<HTMLElement>('.vvl-art'); if (art) art.style.backgroundImage = `url("${bg}")`;
  const mark = el.querySelector<HTMLElement>('.vvl-mark');
  if (mark && !mark.firstChild) {
    const B = OC_MARK_BOX, d = OC_MARK.map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');
    mark.innerHTML = `<svg viewBox="${B.x0} ${B.y0} ${B.x1 - B.x0} ${B.y1 - B.y0}" aria-hidden="true"><defs><linearGradient id="vvlChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".46" stop-color="#d9dee5"/><stop offset=".54" stop-color="#8d96a2"/><stop offset="1" stop-color="#eef1f5"/></linearGradient></defs><path d="${d}" fill="url(#vvlChrome)" fill-rule="nonzero"/></svg><span>ULTRA</span>`;
  }
}

/** a build step: the bar to frac (0 to 1), the step's words, the percent */
export function loadStep(frac: number, text: string) {
  const pct = Math.round(Math.max(0, Math.min(1, frac)) * 100);
  const fill = document.querySelector<HTMLElement>('#bar i'), st = document.getElementById('status'), pc = document.getElementById('pct');
  if (fill) { if (reducedNow) fill.style.transition = 'none'; fill.style.width = `${pct}%`; }
  if (st) st.textContent = text;
  if (pc) pc.textContent = `${pct}%`;
  const bar = document.getElementById('bar'); if (bar) bar.setAttribute('aria-valuenow', String(pct));
}
