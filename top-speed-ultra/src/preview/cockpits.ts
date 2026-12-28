// Which cockpit a car wears: one table of body and cockpit. A body with no line here gets its car's own (cockpit.ts), so
// the six cars' cockpits never change. The bodies are the prize cars' (ultra/atelier.ts, PlayerCar.setBodywork); a new
// one adds its line.
import { buildCockpit, type Cockpit, type CockpitOptions } from './cockpit';
import { buildVesperaCockpit } from './cockpit-vespera';
import { buildHaloCockpit } from './cockpit-halo';
import { buildMonarchCockpit } from './cockpit-monarch';

const COCKPITS: Record<string, (o: CockpitOptions) => Cockpit> = { oc_vespera: buildVesperaCockpit };
// (the OC Halo is in the owner's test build alone, as ultra/atelier.ts PRIVATE_BUILD: a public build folds this away and
// the import with it. tests/halo-cockpit.mjs reads the bundles)
if (typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__) COCKPITS.oc_halo = buildHaloCockpit;
if (typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__) COCKPITS.oc_monarch = buildMonarchCockpit;   // (the same: tests/monarch-cockpit.mjs)
export const cockpitFor = (body: string | null | undefined, o: CockpitOptions): Cockpit => ((body && COCKPITS[body]) || buildCockpit)(o);
/** the rim the driver's arms close round in a body's own cockpit (onfoot/blocky/arms.ts `rim`); undefined: the car's own */
export const rimFor = (body: string | null | undefined): 'thin' | undefined => (body && COCKPITS[body] ? 'thin' : undefined);
