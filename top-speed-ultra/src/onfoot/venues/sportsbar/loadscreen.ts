// Vega & Vinnie's loading screen (owner brief vv-loading-hud-2026-12-09.md).
// The owner's original storefront, illustrated with our driver and blocky crowd.
// Keep the title and progress live so the artwork is independent of the build stage and viewport.
// The OC mark at the top left is traced in code from src/preview/oc-mark.ts.
import bg from './vv-loading-bg.webp';
import ultraBg from './vv-loading-ultra.webp';
import { OC_MARK, OC_MARK_BOX } from '../../../preview/oc-mark';

let reducedNow = false;
// where the bar starts (0 to 1): the V&V link's title screen hands over part-way, so one bar runs 0 to 100% (owner,
// 2026-12-16: "like the Roblox. Characters in the back and loading bar")
let base = 0, first = true;
export function setLoadBase(b: number) { base = Math.max(0, Math.min(0.95, b)); first = true; }

/** the art and the mark (once, at the start of the build) */
export function paintLoadScreen(reduced: boolean, ultra: boolean) {
  reducedNow = reduced;
  const el = document.getElementById('loading'); if (!el) return;
  el.classList.add('vvl');
  if (reduced) el.classList.add('vvl-rm');
  const art = el.querySelector<HTMLElement>('.vvl-art'); if (art) art.style.backgroundImage = `url("${ultra ? ultraBg : bg}")`;
  const mark = el.querySelector<HTMLElement>('.vvl-mark');
  if (mark && !mark.firstChild) {
    const B = OC_MARK_BOX, d = OC_MARK.map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');
    mark.innerHTML = `<svg viewBox="${B.x0} ${B.y0} ${B.x1 - B.x0} ${B.y1 - B.y0}" aria-hidden="true"><defs><linearGradient id="vvlChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".46" stop-color="#d9dee5"/><stop offset=".54" stop-color="#8d96a2"/><stop offset="1" stop-color="#eef1f5"/></linearGradient></defs><path d="${d}" fill="url(#vvlChrome)" fill-rule="nonzero"/></svg><span>ULTRA</span>`;
  }
}

/** a build step: the bar to frac (0 to 1), the step's words, the percent */
export function loadStep(frac: number, text: string) {
  // Even a title that handed over at 95% must leave the last percent for a rendered frame.
  const pct = frac >= 1 ? 100 : Math.min(99, Math.round((base + (1 - base) * Math.max(0, frac)) * 100));
  const fill = document.querySelector<HTMLElement>('#bar i'), st = document.getElementById('status'), pc = document.getElementById('pct');
  if (fill) { const jump = first && base > 0; if (reducedNow || jump) fill.style.transition = 'none'; fill.style.width = `${pct}%`; if (jump && !reducedNow) { void fill.offsetWidth; fill.style.transition = ''; } }
  first = false;
  if (st) st.textContent = text;
  if (pc) pc.textContent = `${pct}%`;
  const bar = document.getElementById('bar'); if (bar) bar.setAttribute('aria-valuenow', String(pct));
}
