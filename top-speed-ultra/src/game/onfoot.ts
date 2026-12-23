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
    : Promise.all([import('../onfoot/venues/sportsbar/main'), import('../onfoot/sportsbar.html?raw')]);
}

export async function mountVenue(id: VenueId, host: HTMLElement, o: MountOptions): Promise<Mounted> {
  const [m, page] = await prepareVenue(id);
  // Drive on may have removed this hidden host while its chunks were loading.
  if (!host.isConnected) throw new Error('disposed while loading');
  return m.mount(host, { ...o, html: page.default });
}
