// The eight as blocky toy figures (owner, 2026-12-06; brief owner-refs/briefs/blocky-cast-build-2026-12-06.md, notes
// control/blocky-cast/README.md). people/index.ts's buildPerson hands every cast member here (options named 'cast:<id>',
// cast.ts castPerson, crowdPerson and staffPerson), so the venues, the crowd, the picker's turntable and the tests get
// the blocky figure through the same call and the same Person interface. Anything not from the cast (the people
// builder's own test presets) is still built by the realistic builder, which stays in the code (people/person.ts) until
// the owner has seen the blocky cast: BLOCKY = false puts the realistic cast back.
import type { PersonOptions } from '../people/params';
import { castOf } from '../cast';
import { LOOKS } from './spec';
import type { FaceId } from './faces';
import { buildBlocky as buildToy } from './person';
import { buildLuna } from './luna';
import { buildLeila } from './leila';
import { lunaWears } from './luna-cloth';
import type { Person } from '../people/person';
export { atlasSpecs } from './person';
export { lunaReady } from './luna-paint';
export { LOOKS } from './spec';
export { facesReady, keepFaces } from './faces';

export const BLOCKY = true;

/** Luna (2026-12-22) is sculpted whole, like nobody else of the cast, and has no column in the faces' atlas (luna.ts) */
export type FigureId = FaceId | 'luna';
export const buildBlocky = (o: PersonOptions, id: FigureId): Person => (id === 'luna' ? buildLuna(o) : id === 'leila-farahani' && !/:(crowd|staff)/.test(o.name ?? '') && !lunaWears(o.wardrobe) ? buildLeila(o) : buildToy(o, id));

/** which of the cast these options build as one of these figures (null: the realistic builder) */
export function blockyFor(o: PersonOptions): FigureId | null {
  if (!BLOCKY) return null;
  const id = castOf(o);
  if (id === 'luna') return id;
  return id && id in LOOKS ? (id as FaceId) : null;
}
