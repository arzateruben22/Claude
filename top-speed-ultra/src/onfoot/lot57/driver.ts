import { saved } from '../../ultra/wardrobe/outfits';
// Your driver as the avatar (PROJECT_OC_ON_FOOT.md, "Camera": archetype, male or female version, skin tone, and the
// cosmetics from drivers.ts). The game keeps the choice in its settings on this device; this page reads them if
// they're there (or ?driver=closer|ace|wrench&pres=m|f&skin=0..4), and builds the person with the people builder.
// (2026-11-11) With a character chosen (Settings.character, or ?char=<cast id>), the avatar is that character from
// the cast catalog (src/onfoot/cast.ts), the same one the cockpit's arms show; without one, the archetype look below,
// exactly as before. Both venues (in the game and on their own pages) read it here.
import { DRIVERS, SKINS, lookFor, DriverId, Presentation } from '../../game/drivers';
import { baseBody, baseLook, defaultFace, HAIR_COLORS, IRIS_COLORS } from '../people/params';
import type { PersonOptions, Garment, Accessories } from '../people';
import { playable, castPerson, castById, CastId } from '../cast';

// On foot, a save with no character, or one it may not play, walks as the default. Chad from 2026-12-01 ("switch it
// immediately to our default chad for right now"); Tyrone since the owner, 2026-12-09: "choose Tyrone as default"
// (settings.ts DEFAULT_CHARACTER; an old save still holding '' would otherwise have walked as Chad).
// Jordy since the owner, 2026-12-21 (settings.ts DEFAULT_CHARACTER)
export const DEFAULT_ON_FOOT: CastId = 'mateo-reyes';
import { packUnlocked, caseUnlocked } from '../../game/castPack';

export interface DriverChoice { id: DriverId; pres: Presentation; skin: number; car: string; name: string; character: CastId | null }

export function readDriver(q: URLSearchParams): DriverChoice {
  let s: { driver?: string; presentation?: string; skin?: number; character?: string; packTest?: boolean } = {}, car = 'rossini-gt';
  try { s = JSON.parse(localStorage.getItem('tsu.settings') ?? '{}') ?? {}; } catch { /* a convenience */ }
  try { car = JSON.parse(localStorage.getItem('tsu.profile') ?? '{}')?.car ?? car; } catch { /* a convenience */ }
  const id = (q.get('driver') ?? s.driver ?? 'closer') as DriverId;
  const pres = (q.get('pres') ?? s.presentation ?? 'm') as Presentation;
  const skin = Math.max(0, Math.min(SKINS.length - 1, Number(q.get('skin') ?? s.skin ?? 1) || 0));
  const def = DRIVERS.find((d) => d.id === id) ?? DRIVERS[0];
  const carQ = q.get('car');
  // (a pack character only while the pack is unlocked: the store's entitlement, or in a test-mode build the saved TEST
  // unlock, or on these pages ?pack=test, which a live build ignores as well; else the look without a character)
  const ch = playable(q.get('char') ?? s.character ?? '', packUnlocked({ packTest: s.packTest === true || q.get('pack') === 'test' }), caseUnlocked) ?? castById(DEFAULT_ON_FOOT);
  return { id: def.id, pres: ch ? ch.presentation : pres === 'f' ? 'f' : 'm', skin, car: carQ ?? car, name: ch ? ch.name : def.name, character: ch ? ch.id : null };
}

const GOLD = 0xc9a65a, STEEL = 0xb9bcc0, DARK = 0x161616;

export function driverPerson(c: DriverChoice): PersonOptions {
  if (c.character) return { ...castPerson(c.character), wardrobe: saved(c.character), seed: 9900 };
  const look = lookFor(c.id, c.pres, c.skin), f = c.pres === 'f';
  // a driver's build: lean and upright, no belly (with the base body's apple and softness, a fitted shirt hung from the
  // shoulders as a lumpy bell in third person), the shoulders a little broader on the male version
  // (the male version's shoulders, jaw and brow are pushed past the builder's defaults: at third-person distance in a
  // fitted white shirt, the default male frame read narrow and soft-faced)
  const body = { ...baseBody(f ? 'f' : 'm'), age: f ? 31 : 36, height: f ? 1.67 : 1.79, fat: f ? 0.22 : 0.24, muscle: f ? 0.4 : 0.66, apple: f ? -0.2 : 0, soft: 0.1, shoulders: f ? 0 : 0.55, waist: f ? -0.2 : 0.12 };
  const face = { ...defaultFace(f ? 'f' : 'm'), ...(f ? {} : { jaw: 1.17, chin: 1.14, brow: 1.3, cheekbones: 1.05 }) };
  const lk = { ...baseLook(), skin: look.skin, iris: IRIS_COLORS[c.skin >= 3 ? 0 : 2] };
  const acc: Accessories = { hoops: null, studs: null, chain: null, watch: null, bracelet: null, ring: null, bag: 'none', bagColor: 0x111111 };
  if (look.watch) acc.watch = look.watch === 'gold' ? GOLD : look.watch === 'steel' ? STEEL : DARK;
  if (look.ring) acc.ring = look.watch === 'gold' ? GOLD : STEEL;
  if (look.bracelet) acc.bracelet = GOLD;
  let outfit: Garment[];
  if (c.id === 'closer') {
    // pressed shirt, heavy gold watch, never late. On foot the shirt is cut close (the builder's 'fitted' shell with a
    // collar): its loose 'shirt' drape hung from the shoulder blades as a bell and read lumpy from behind in third person
    outfit = [
      f ? { kind: 'blouse', color: look.sleeve ?? 0xe9e4da, fabric: 'satin', sleeve: 0.95, neck: 'v' } : { kind: 'fitted', color: look.sleeve ?? 0xf2f2f0, fabric: 'cotton', sleeve: 1, neck: 'collar' },
      { kind: 'trousers', color: 0x2a2c30, fabric: 'wool' },
      { kind: f ? 'flats' : 'loafers', color: 0x2a1c14, fabric: 'leather' },
    ];
    Object.assign(lk, f ? { hair: 'bob', hairColor: HAIR_COLORS.darkBrown, lipstick: 0x8e2a2e, liner: 0.5 } : { hair: 'short', hairColor: HAIR_COLORS.black, facialHair: 'stubble' });
    if (f) acc.studs = GOLD;
  } else if (c.id === 'ace') {
    // the racer: black jacket open over a dark top (the gloves stay in the car)
    outfit = [
      f ? { kind: 'fitted', color: 0x1d1f22, fabric: 'knit', sleeve: 0.95, neck: 'crew' } : { kind: 'tee', color: 0x1d1f22, fabric: 'cotton', sleeve: 0.25, neck: 'crew' },
      { kind: 'leather', color: look.sleeve ?? 0x1b1b1d, fabric: 'leather', sleeve: 1, open: true },
      { kind: 'jeans', color: 0x1f2a40, fabric: 'denim' },
      { kind: 'boots', color: 0x111111, fabric: 'leather' },
    ];
    Object.assign(lk, f ? { hair: 'ponytail', hairColor: HAIR_COLORS.black, liner: 0.7 } : { hair: 'buzz', hairColor: HAIR_COLORS.black, facialHair: 'stubble' });
  } else {
    // the engineer: sleeves rolled, a smart watch
    outfit = [
      { kind: 'tee', color: f ? 0x4a5a46 : 0x56646c, fabric: 'cotton', sleeve: 0.22, neck: 'crew' },
      { kind: 'jeans', color: 0x3c5070, fabric: 'denim' },
      { kind: f ? 'sneakers' : 'boots', color: f ? 0xf0eee8 : 0x5a3a22, fabric: 'leather', accent: 0xffffff },
    ];
    Object.assign(lk, f ? { hair: 'ponytail', hairColor: HAIR_COLORS.auburn, freckles: c.skin < 2 ? 0.3 : 0 } : { hair: 'short', hairColor: HAIR_COLORS.brown, facialHair: 'beard' });
  }
  return { seed: 9000 + DRIVERS.findIndex((d) => d.id === c.id) * 10 + (f ? 1 : 0) + c.skin * 100, name: 'you', body, face, look: lk, outfit, acc };
}

/** eye height for the first-person camera, from the driver's height */
export const eyeHeight = (o: PersonOptions) => Math.max(1.5, Math.min(1.7, o.body.height * 0.935));
