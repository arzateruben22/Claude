// Getting out at a venue (PROJECT_OC_ON_FOOT.md Phase 3a, PROJECT_OC_SPORTS_BAR.md J1): the venue's own page, loaded
// only when you get out (its own chunks, so the game's boot is unchanged; scripts/single-file.mjs folds them into the
// single-file page), mounted over the paused game; and the fade between the two.
import type { MountOptions, Mounted } from '../onfoot/embed';
import type { VenueId } from './venues';

/** load the venue's code and its page, and mount it in host */
export async function mountVenue(id: VenueId, host: HTMLElement, o: MountOptions): Promise<Mounted> {
  // (each page boots itself on its own; mounted here, it waits for mount)
  (globalThis as { __onfootEmbed?: boolean }).__onfootEmbed = true;
  if (id === 'lot57') {
    const [m, page] = await Promise.all([import('../onfoot/main'), import('../onfoot/index.html?raw')]);
    return m.mount(host, { ...o, html: page.default });
  }
  const [m, page] = await Promise.all([import('../onfoot/venues/sportsbar/main'), import('../onfoot/sportsbar.html?raw')]);
  return m.mount(host, { ...o, html: page.default });
}

// the fade: one black layer over everything, styled inline (the game's stylesheets are off while a venue is up)
let veil: HTMLDivElement | null = null;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Keep the last parked frame on screen until the walk has actually drawn. Reuse
 *  the compositor surface, without a readback, snapshot or extra render target.
 *  The venue disables the game stylesheets, so this layer supplies its own layout. */
export function parkedView(canvas: HTMLCanvasElement, name: string) {
  const parent = canvas.parentElement!, css = canvas.style.cssText;
  const layer = document.createElement('div'), note = document.createElement('div');
  layer.dataset.arrival = '';
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#13181d;touch-action:none';
  note.setAttribute('role', 'status');
  note.textContent = 'Getting out at ' + name + '…';
  note.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);bottom:calc(28px + env(safe-area-inset-bottom));width:max-content;max-width:90%;padding:12px 16px;background:#15191ef2;color:#fff;font:600 15px system-ui;border-radius:12px';
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  document.body.appendChild(layer);
  layer.append(canvas, note);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    parent.appendChild(canvas);
    canvas.style.cssText = css;
    layer.remove();
  }
  async function reveal(reduced: boolean) {
    if (!reduced && !closed && layer.animate) {
      const anim = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-in-out', fill: 'forwards' });
      await anim.finished.catch(() => {});
    }
    close();
  }
  return { close, reveal };
}

export async function fade(on: boolean, ms = 360) {
  if (!veil) {
    veil = document.createElement('div');
    veil.setAttribute('aria-hidden', 'true');
    veil.dataset.veil = '';
    Object.assign(veil.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', zIndex: '2147483647', pointerEvents: 'none', transition: `opacity ${ms}ms ease` });
    document.body.appendChild(veil);
    void veil.offsetWidth;
  }
  veil.style.transition = `opacity ${ms}ms ease`;
  veil.style.pointerEvents = on ? 'auto' : 'none';
  veil.style.opacity = on ? '1' : '0';
  await wait(ms + 30);
}
