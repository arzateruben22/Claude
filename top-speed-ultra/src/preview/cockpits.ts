// Which cockpit a car wears: one table of body and cockpit. A body with no line here gets its car's own (cockpit.ts), so
// the six cars' cockpits never change. The bodies are the prize cars' (ultra/atelier.ts, PlayerCar.setBodywork); a new
// one adds its line.
import { buildCockpit, type Cockpit, type CockpitOptions } from './cockpit';
import { buildVesperaCockpit } from './cockpit-vespera';

const COCKPITS: Record<string, (o: CockpitOptions) => Cockpit> = { oc_vespera: buildVesperaCockpit };
export const cockpitFor = (body: string | null | undefined, o: CockpitOptions): Cockpit => ((body && COCKPITS[body]) || buildCockpit)(o);
