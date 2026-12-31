// The people builder: NPCs and the player character for the on-foot hangout. See PROJECT_OC_ON_FOOT.md.
// (2026-12-06, the blocky cast) buildPerson builds the eight characters (every cast member: cast.ts castPerson,
// crowdPerson, staffPerson) as blocky toy figures (src/onfoot/blocky) behind this same Person interface; anything else
// (the builder's own presets and random people) is built by the realistic builder as before, which stays in the code
// (person.ts, exported here as buildRealistic) until the owner has seen the blocky cast.
import { buildPerson as buildRealistic } from './person';
import type { Person } from './person';
import type { PersonOptions } from './params';
import { blockyFor, buildBlocky } from '../blocky';
import { buildGuest } from '../blocky/guest-person';
import {previewChad} from '../chad/preview';
import { guestOf } from '../guests/guest';

export function buildPerson(o: PersonOptions): Person {
  // (2026-12-21, "Everybody is somebody") a guest or a member of staff: their own person (guests/guest.ts)
  const g = guestOf(o);
  if (g) return buildGuest(o, g);
  const id = blockyFor(o);
  if(id==='chad')return previewChad(o)??buildBlocky(o,id);
  return id ? buildBlocky(o, id) : buildRealistic(o);
}
export { buildRealistic };
export type { Person } from './person';
export { randomPerson, preset, PRESETS } from './params';
export type { PersonOptions, PresetName, BodyShape, FaceShape, Look, Garment, Accessories, Quality } from './params';
export type { AnimName } from './anim';
export { lodFor, LOD_RANGES } from './budget';
