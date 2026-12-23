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
export { buildBlocky, atlasSpecs } from './person';
export { LOOKS } from './spec';
export { facesReady, keepFaces } from './faces';

export const BLOCKY = true;

/** which of the eight these options build as a blocky figure (null: the realistic builder) */
export function blockyFor(o: PersonOptions): FaceId | null {
  if (!BLOCKY) return null;
  const id = castOf(o);
  return id && id in LOOKS ? (id as FaceId) : null;
}
