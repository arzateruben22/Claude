// Getting out at a venue (PROJECT_OC_ON_FOOT.md Phase 3a, PROJECT_OC_SPORTS_BAR.md J1): the venue's own page, loaded
// on approach or at the door (scripts/single-file.mjs folds the chunks into the
// single-file page), mounted over the paused game. Only the automatic trips to and from ramps use a blackout.
import type { MountOptions, Mounted } from '../onfoot/embed';
import type { VenueId } from './venues';

// Fetch and evaluate the offline chunks on approach. Defer constructing
// a second scene and committing a guest pass until the driver gets out.
export function prepareVenue(id: VenueId) {
  (globalThis as { __onfootEmbed?: boolean }).__onfootEmbed = true;
  return id === 'lot57'
    ? Promise.all([import('../onfoot/main'), import('../onfoot/index.html?raw')])
    : id === 'house'
      ? Promise.all([import('../onfoot/venues/house/main'), import('../onfoot/house.html?raw')])
      : Promise.all([import('../onfoot/venues/sportsbar/main'), import('../onfoot/sportsbar.html?raw')]);
}

export async function mountVenue(id: VenueId, host: HTMLElement, o: MountOptions): Promise<Mounted> {
  const [m, page] = await prepareVenue(id);
  return m.mount(host, { ...o, html: page.default });
}

// the fade: one black layer over everything, styled inline (the game's stylesheets are off while a venue is up)
let veil: HTMLDivElement | null = null;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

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
