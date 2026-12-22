// A guest as the people builder's options (owner's brief, 2026-12-21, part 1: "Everybody is somebody"). A guest is named
// in their options the way a cast member is ('cast:<id>'): 'guest:<first name>:<take>:<venue>:<casting>:<staff>', and
// their whole look follows from that name (guests/wardrobe.ts guestLook), so the page, the build worker, the far cards
// and next week's visit all draw the same person from the same few words. Nothing else is stored.
//   - buildPerson (people/index.ts) hands anyone so named to the blocky guest builder (blocky/guest-person.ts);
//   - the options' own fields (skin, hair colour, outfit) are filled in from the look, for the code that reads them
//     (the hooks' lists, the checks); they are not what the body is built from;
//   - staff are guests in the venue's uniform (the name ends ':staff', as the cast's did): the eight characters are the
//     player's, so nobody who works here is one of them either.
import type { PersonOptions, Garment, GarmentKind } from '../people/params';
import { castPerson, castById, castOf } from '../cast';
import { hash32 } from '../engine/sim/rng';
import { readsAsAnySkin, colorDistance, FAR } from '../venues/sportsbar/dress';
import { guestLook, castGuest, type GuestLook, type Near } from './wardrobe';
import { NAME_INFO } from './names';

export type Venue = 'bar' | 'lot';
/** who a guest is: the first name, the take (wardrobe.ts) and the venue; a casting asked for by name (a jogger); staff;
 *  and, for the people of a car park who were seen from the car first, the skin and the shirt they had there */
export interface GuestId { name: string; take: number; venue: Venue; casting?: string; staff?: boolean; skin?: number; top?: number }

const hx = (c?: number) => (c === undefined ? '' : (c >>> 0).toString(16));
/** the options' name for a guest */
export const guestKey = (id: GuestId) => `guest:${id.name}:${id.take >>> 0}:${id.venue}:${id.casting ?? ''}:${id.staff ? 'staff' : ''}:${hx(id.skin)}:${hx(id.top)}`;
/** who these options name (null: not a guest) */
export function guestIdOf(o: Pick<PersonOptions, 'name'>): GuestId | null {
  const n = o.name ?? '';
  if (n.charCodeAt(0) !== 103 || !n.startsWith('guest:')) return null;
  const p = n.split(':');
  if (p.length < 4) return null;
  return { name: p[1], take: Number(p[2]) >>> 0, venue: p[3] === 'lot' ? 'lot' : 'bar', casting: p[4] || undefined, staff: p[5] === 'staff', skin: p[6] ? parseInt(p[6], 16) : undefined, top: p[7] ? parseInt(p[7], 16) : undefined };
}
export const isGuest = (o: Pick<PersonOptions, 'name'>) => (o.name ?? '').startsWith('guest:');

/** the venues' rule for what covers a body (venues/sportsbar/dress.ts, lot57/npcs.ts patioOutfit): nothing over the
 *  torso, the hips or the legs in a colour that reads as bare skin, the wearer's own or any light tone, under warm
 *  light. The night colours that stand furthest from every skin take its place, by the person's seed */
const APART = [0x161616, 0xf2efe8, 0x1d2a44, 0x7a1d24, 0x2f4a3a, 0x0f3550, 0x3a2f4f, 0x4a4a52];
function apart(g: GuestLook): GuestLook {
  const ok = APART.filter((c) => colorDistance(c, g.skin) >= FAR);
  let k = 0;
  const fix = (c: number) => (readsAsAnySkin(c, g.skin) ? ok[(g.seed + 7 * k++) % ok.length] : c);
  const top = fix(g.top.color), over = g.over ? fix(g.over.color) : 0, legs = fix(g.legs.color);
  if (!k) return g;
  return { ...g, top: { ...g.top, color: top }, over: g.over ? { ...g.over, color: over } : null, legs: { ...g.legs, color: legs } };
}

const looks = new Map<string, GuestLook>();
/** a guest's look from their id (kept: the same object for the same person, so a venue can compare by identity) */
export function lookOf(id: GuestId): GuestLook {
  const k = `${id.name}:${id.take >>> 0}:${id.venue}:${id.casting ?? ''}:${hx(id.skin)}:${hx(id.top)}`;
  let g = looks.get(k);
  if (!g) {
    g = guestLook(id.name, id.take >>> 0, id.venue, id.casting ? { casting: id.casting } : {});
    if (id.skin !== undefined) g = { ...g, skin: id.skin };
    g = apart(g);
    // (someone the driver saw from the car keeps the plain shirt they were seen in, nothing over it)
    if (id.top !== undefined) g = { ...g, over: null, top: { ...g.top, color: id.top, pattern: 'plain' } };
    if (looks.size > 600) looks.clear();
    looks.set(k, g);
  }
  return g;
}

const BY_SEX: Record<'f' | 'm', string[]> = { f: [], m: [] };
for (const [n, i] of NAME_INFO) if (i.sex !== 'x') BY_SEX[i.sex].push(n);
/** a first name from a seed, for someone the venue has none for (a walker, the people of the car park, the staff): a
 *  woman's or a man's when asked */
export function nameFor(seed: number, sex?: 'f' | 'm'): string {
  const h = hash32('name', seed), l = BY_SEX[sex ?? (h & 1 ? 'f' : 'm')];
  return l[(h >>> 1) % l.length];
}
/** someone for the crowd from a seed alone */
export function seededGuest(seed: number, venue: Venue, o: { sex?: 'f' | 'm'; casting?: string; skin?: number; top?: number } = {}): PersonOptions {
  return guestPerson({ name: nameFor(seed, o.sex), take: hash32('seeded', seed), venue, casting: o.casting, skin: o.skin, top: o.top });
}
/** a member of staff from a seed: their own person in the venue's uniform */
export function staffGuest(seed: number, venue: Venue, uniform: StaffUniform, sex?: 'f' | 'm'): PersonOptions {
  return guestPerson({ name: nameFor(seed, sex), take: hash32('staff', seed), venue }, uniform);
}
/** someone from a seed, cast against whoever is already near (wardrobe.ts castGuest) */
export function castSeeded(seed: number, venue: Venue, near: readonly Near[], sex?: 'f' | 'm'): PersonOptions {
  const name = nameFor(seed, sex);
  return guestPerson({ name, take: castGuest(name, hash32('seeded', seed), near, venue).take, venue });
}
/** a woman, and her age: a guest's from their look, one of the eight's from the character (Chad's fans) */
export function womanOf(o: Pick<PersonOptions, 'name'>): { woman: boolean; age: number } {
  const g = guestOf(o); if (g) return { woman: !g.man, age: g.age };
  const c = castById(castOf(o as PersonOptions)); return { woman: c?.presentation === 'f', age: c?.age ?? 0 };
}
/** the look these options name (null: not a guest) */
export function guestOf(o: Pick<PersonOptions, 'name'>): GuestLook | null { const id = guestIdOf(o); return id ? lookOf(id) : null; }

export interface StaffUniform { kind: Garment['kind']; color: number; sleeve?: number; neck?: Garment['neck']; accent?: number; trousers?: number }
const TOP_KIND: Record<GuestLook['top']['id'], GarmentKind> = { tee: 'tee', tank: 'tank', polo: 'polo', shirt: 'shirt', hoodie: 'henley', sweater: 'henley', jersey: 'tee', blouse: 'blouse', crop: 'fitted', offShoulder: 'blouse', dress: 'dress', western: 'shirt', guayabera: 'shirt', turtleneck: 'fitted', overalls: 'tee' };
const OVER_KIND: Record<NonNullable<GuestLook['over']>['id'], GarmentKind> = { denim: 'jacket', leather: 'leather', bomber: 'bomber', varsity: 'bomber', flannel: 'overshirt', blazer: 'blazer', cardigan: 'cardigan', vest: 'jacket', track: 'jacket' };
const LEGS_KIND: Record<GuestLook['legs']['id'], GarmentKind> = { jeans: 'jeans', slim: 'jeans', chinos: 'trousers', cargo: 'cargo', joggers: 'trousers', wide: 'trousers', leggings: 'trousers', shorts: 'shorts', longShorts: 'chinoShorts', mini: 'skirt', midi: 'skirt', maxi: 'skirt' };
const SHOE_KIND: Record<GuestLook['shoes']['id'], GarmentKind> = { sneakers: 'sneakers', chunky: 'sneakers', hiTops: 'sneakers', boots: 'boots', cowboy: 'boots', oxfords: 'loafers', slides: 'flats', sandals: 'flats', heels: 'heels', flats: 'flats' };

/** what a guest wears, as the people builder's garments (for the code that reads an outfit; the body is the look's) */
export function outfitOf(g: GuestLook): Garment[] {
  const out: Garment[] = [{ kind: TOP_KIND[g.top.id], color: g.top.color, fabric: 'cotton', sleeve: g.top.sleeve === 'long' ? 1 : g.top.sleeve === 'short' ? 0.25 : 0, neck: 'crew', accent: g.top.second }];
  if (g.top.id !== 'dress') out.push({ kind: LEGS_KIND[g.legs.id], color: g.legs.color, fabric: g.legs.id === 'jeans' || g.legs.id === 'slim' ? 'denim' : 'cotton' });
  if (g.over) out.push({ kind: OVER_KIND[g.over.id], color: g.over.color, fabric: g.over.id === 'leather' ? 'leather' : g.over.id === 'denim' ? 'denim' : 'cotton', sleeve: g.over.id === 'vest' ? 0 : 1, open: true });
  out.push({ kind: SHOE_KIND[g.shoes.id], color: g.shoes.color, fabric: 'leather', accent: g.shoes.sole });
  return out;
}

/** a guest's options: built as themselves by buildPerson, the same at every level of detail, on the page or in a worker */
export function guestPerson(id: GuestId, uniform?: StaffUniform): PersonOptions {
  const g = lookOf(id), base = castPerson(g.man ? 'mateo-reyes' : 'kate-morgan', g.seed % 100000);
  const outfit: Garment[] = uniform
    ? [
      { kind: uniform.kind, color: uniform.color, fabric: 'cotton', sleeve: uniform.sleeve ?? 0.25, neck: uniform.neck ?? (uniform.kind === 'polo' ? 'collar' : 'crew'), accent: uniform.accent },
      { kind: 'trousers', color: uniform.trousers ?? 0x22252a, fabric: 'cotton' },
      { kind: 'sneakers', color: 0x161616, fabric: 'leather', accent: 0xf2f2f0 },
    ]
    : outfitOf(g);
  return {
    seed: g.seed % 100000, name: guestKey({ ...id, staff: !!uniform }),
    body: { ...base.body, height: g.build.H }, face: { ...base.face },
    look: { ...base.look, skin: g.skin, hairColor: g.hair.color, grey: 0 },
    outfit, acc: { ...base.acc, hoops: g.extras.hoops ?? null, studs: g.extras.studs ?? null, chain: g.extras.chain ?? null, watch: g.extras.watch ?? null, sunglassesUp: null, hairTie: null },
  };
}

/** a guest for the hooks and the checks: the key their whole look follows from, what's told of it, and the mood on their
 *  face now (the parts' numbers their bodies share) */
export function guestCard(o: PersonOptions, p?: { group: { userData: Record<string, unknown> } } | null) {
  const g = guestOf(o); if (!g) return { guest: null, cast: castOf(o) };
  const U = p?.group.userData.faceU as { a: { value: { x: number; y: number; z: number; w: number } }; o: { value: number } } | undefined;
  return {
    guest: o.name!, cast: castOf(o), named: guestIdOf(o)!.name, staff: !!guestIdOf(o)!.staff, man: g.man, age: g.age, roots: g.roots, casting: g.casting, skin: g.skin,
    hair: g.hair.id, hairColor: g.hair.color, hat: g.hat?.id ?? null, hatColor: g.hat?.color ?? null,
    top: g.over?.id ?? g.top.id, topColor: g.over?.color ?? g.top.color, legs: g.legs.id, legsColor: g.legs.color, shoes: g.shoes.id,
    face: [g.face.brow, g.face.eyes, g.face.mouth, g.face.under, g.face.over], mood: U ? [U.a.value.x, U.a.value.y, U.a.value.z, U.a.value.w, U.o.value] : null,
  };
}
