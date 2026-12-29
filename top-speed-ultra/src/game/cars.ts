// The cars: our own fictional makes. They share one body for now (paint changes); what changes is the machine
// underneath: weight, power, torque, revs, drag, downforce, grip. They open by active miles driven (progress.ts
// CAR_MILES: the Brio at 50, the Vela E at 300), the OC Hypercar by Founders' Road (400 miles and a 4:00 Heat 5 chase, free, with no
// deadline) or the store (the regular one, or one of 333 Founder Editions). The Tempesta (the Corsa) comes only from After Hours Cases since 2026-12-21, with no guarantee since 2026-12-23
// (src/ultra/rules.ts TEMPESTA); saves that had it keep it. Never sold directly, for money, gems or credits.
// (price and level are the old credit gate, kept for the numbers; nothing reads them to sell a car. The Tempesta's
// price is 0: credits never buy it.)

import { SPEC, CarPhysics, TOP_EASE, TOP_KEEP } from './vehicle/Physics';
import { Path } from './world/Path';
import { MPH } from './util';
import type { TimeOfDay, Weather } from './settings';
import type { WheelStyle } from '../preview/car-wheel';
import { GLACIER_SILVER, type HypercarFrom } from './founder';
import { COSMETIC_PRICE, PASSPORT } from './progress';

export interface CarDef {
  id: string; name: string; blurb: string; price: number; level: number;
  mass: number; power: number; torque: number; redline: number; CdA: number; ClA: number; grip: number; paint: number;
  final: number;                     // final drive: shorter (bigger) is quicker off the line, lower at the top
  // `traction`: how much more its driven tyres hold along the road under power than across it (Physics SPEC.traction;
  // 1 when absent), the launch's and the low gears' share of the 2026-12-21 speed work
  traction?: number;
  // optional chassis fields (the hypercar's; an earnable car carries none and gets the physics' defaults)
  Cf?: number; Cr?: number; steerGain?: number; brakeG?: number; brakeBias?: number; halfL?: number; halfW?: number;
  track?: number; rollF?: number; loadSens?: number; kx?: number; IwF?: number; IwR?: number; Ieng?: number;
  driveFront?: number; vector?: number; steerRate?: number; csRate?: number; hbKick?: number;
  // the hypercar's race tune: what changes in the scored mode (Speed Survival); Free Drive runs the
  // Unleashed numbers above. A field set to undefined falls back to the physics' default.
  race?: Partial<CarDef>;
  founder?: boolean;                 // the OC Hypercar: never bought or sold for credits, and the one car with a Founder Edition
  pack?: string;                     // a car that comes only with a store pack (its sku): the Rossini Scarlatta
  // every car is its own atmosphere (owner, 2026-10-21): the time and weather the menu's attract drive runs in while
  // this car is chosen. A run keeps the player's own time and weather settings.
  atmosphere: { time: TimeOfDay; weather: Weather };
  // the car's own ability, part of a tune: the hypercar's Thrust Hop and Ground Lock ('hyper') come with
  // its Unleashed tune only, so its race tune clears it and the scored modes have no THRUST control
  ability?: 'hyper';
}

// The engines, the gearing and the driven tyres are the owner's of 2026-12-21 ("physics need to be faster when
// accelerating and make a higher speed limit"; owner-refs/briefs/speed-2026-12-21.md): every car about 1.6 times its old
// power, geared for its new top speed, 60 to 150 mph in 0.6 of the old time. The numbers below are the ones the physics
// drives with, and the garage card is worked out from them (figures()); before and after in PROJECT_OC_DYNAMICS.md 12.
export const CARS: CarDef[] = [
  { id: 'rossini-gt', name: 'Rossini GT', blurb: 'Where everyone starts: mid-engine, 1,170 hp, a seven-speed dual-clutch. Fast everywhere, honest at the limit.', price: 0, level: 1,
    mass: 1480, power: 872500, torque: 1580, redline: 8000, CdA: 0.65, ClA: 0.7, grip: 1, traction: 1.18, paint: 0xa80d10, final: 3.59, atmosphere: { time: 'sunset', weather: 'clear' } },
  { id: 'rossini-brio', name: 'Folata', blurb: 'Light and eager: 1,250 kg and 740 hp. Gives up top speed, gets it back in the curves.', price: 9000, level: 2,
    mass: 1250, power: 552000, torque: 980, redline: 8600, CdA: 0.6, ClA: 0.65, grip: 1.07, traction: 1.1, paint: 0x1d4f9c, final: 4.1, atmosphere: { time: 'sunset', weather: 'cloudy' } },   // the coast at dusk
  { id: 'rossini-corsa', name: 'Tempesta', blurb: 'The track-day one: 1,360 hp, real downforce, and it revs to 8,500.', price: 0, level: 5,
    mass: 1410, power: 1014000, torque: 1800, redline: 8500, CdA: 0.67, ClA: 0.85, grip: 1.06, traction: 1.18, paint: 0xf5c518, final: 3.4, atmosphere: { time: 'day', weather: 'clear' } },      // a track day
  { id: 'vela-e', name: 'Vela E', blurb: 'Electric and heavy: 1,730 hp and 2,350 Nm. The tyres cap the launch; after that it just keeps pulling.', price: 60000, level: 8,
    mass: 2150, power: 1290000, torque: 2350, redline: 9000, CdA: 0.61, ClA: 0.6, grip: 1.0, traction: 1.23, paint: 0xf3f1ec, final: 3.83, atmosphere: { time: 'sunrise', weather: 'mist' } },    // an electric dawn
  // The OC Hypercar Prototype 01, Founder Edition (PROJECT_OC_HYPERCAR.md section 5): Unleashed in Free Drive, the
  // fastest, best-gripping and best-braking car in the game (all-wheel drive, torque vectoring, fan-assisted
  // downforce, stiffer tyres, 3.2 g brakes); in every scored mode it runs the race tune, at or under the Corsa.
  { id: 'oc-hyper', name: 'OC Hypercar', blurb: 'Founder Edition. Unleashed in Free Drive: 3,220 hp, all-wheel drive and fan downforce. Pursuit runs its race tune, at the Tempesta\'s level.', price: 0, level: 1, founder: true,
    mass: 1690, power: 2401000, torque: 4100, redline: 9000, CdA: 0.595, ClA: 2.2, grip: 1.3, paint: GLACIER_SILVER.hex, final: 2.55,
    Cf: 225000, Cr: 333000, steerGain: 1.25, brakeG: 3.2, halfL: 2.36, halfW: 1.02, driveFront: 0.32, vector: 0.6, ability: 'hyper',
    atmosphere: { time: 'night', weather: 'clear' } },   // the owner's reference: the hypercar at night
];
// The Rovente (the Rossini Scarlatta until 2026-12-01, owner-refs/briefs/car-names-2026-12-01.md; its id is unchanged),
// the Chad & Chadaline pack's car (owner, 2026-12-01: "the chad package ... has the Scarletta
// car too"). Its tune is the owner's second paid-power exception, on the OC Hypercar's own terms
// (PROJECT_OC_MONETIZATION.md rule 3a; owner, 2026-12-01, asked whether it should get the hypercar's speed in Free
// Drive or stay at the Corsa's level: "yes get the OC hypercar speed"):
//   Free Drive   the OC Hypercar's Unleashed machine, read from its row here so the two cannot drift apart (mass,
//                power, torque, redline, aero, grip, gearing, tyres, steering, brakes, all-wheel drive and vectoring);
//                NOT its ability: no Thrust, no Ground Lock.
//   scored play  (Pursuit) its race tune: the Rossini Corsa's row, field for field, so there it is the Corsa.
// As for the hypercar, Free Drive's distance earnings are capped at the race tune's top speed (earnCapFor) and its
// Free Drive runs are marked Unleashed and kept on the Unleashed board (hasRaceTune). It keeps the Corsa's collision
// box in both (its shell is 6 cm longer at each end and 3 cm wider each side than that box). It comes with the pack
// alone (castPack.ts PACK_CAR): never by miles, cash or Road Points.
export const SCARLATTA_CRIMSON = { name: 'Rovente Crimson', hex: 0x9c0c1a };
{
  const corsa = CARS.find((c) => c.id === 'rossini-corsa')!, hyper = CARS.find((c) => c.id === 'oc-hyper')!;
  /** a car's machine: every number a tune sets (an earnable car carries no chassis fields: undefined, the physics' own) */
  const machine = (c: CarDef) => ({ mass: c.mass, power: c.power, torque: c.torque, redline: c.redline, CdA: c.CdA, ClA: c.ClA, grip: c.grip, final: c.final, traction: c.traction,
    Cf: c.Cf, Cr: c.Cr, steerGain: c.steerGain, brakeG: c.brakeG, driveFront: c.driveFront, vector: c.vector });
  // The original Hypercar race tune beat the Tempesta by 0.6 mph and stopped shorter.
  // Rule 3a calls for the Tempesta's machine in that case. Keep each shell's collision box.
  hyper.race = { ...machine(corsa), ability: undefined };
  CARS.push({ ...corsa, ...machine(hyper), race: machine(corsa), id: 'rossini-scarlatta', name: 'Rovente', pack: 'cast-pack-duo', price: 0, level: 1, paint: SCARLATTA_CRIMSON.hex,
    blurb: 'The Chad pack\'s car: candy crimson over carbon, an oxblood and bronze cabin. Unleashed in Free Drive, with the OC Hypercar\'s power and top speed; Pursuit runs its race tune, at the Tempesta\'s level.',
    atmosphere: { time: 'night', weather: 'clear' } });
}

// Paints (U5, the garage's Paint tab): six per car, our own names (no carmaker's colour names), the first the car's own.
// A paint is only ever applied to a car whose list has it, so the hypercar's Glacier Silver (founder.ts) never reaches another car.
// A paint can carry a gate: `cash` (earned in-game cash, one price) or `legend` (a venue whose Local legend rung gives it).
export interface Paint { name: string; hex: number; cash?: number; legend?: string }
export const PAINTS: Record<string, Paint[]> = {
  'rossini-gt': [{ name: 'Rossini Red', hex: 0xa80d10 }, { name: 'Sunset Orange', hex: 0xe5620b }, { name: 'Laguna Blue', hex: 0x1d4f9c }, { name: 'Canyon Bronze', hex: 0x8a5a2b }, { name: 'Bianco', hex: 0xf1f0ec }, { name: 'Nero', hex: 0x111214 }],
  'rossini-brio': [{ name: 'Coast Blue', hex: 0x1d4f9c }, { name: 'Seafoam', hex: 0x2fa99a }, { name: 'Dune', hex: 0xd8c7a0 }, { name: 'Rossini Red', hex: 0xa80d10 }, { name: 'Pearl', hex: 0xeeeae2 }, { name: 'Nero', hex: 0x111214 }],
  'rossini-corsa': [{ name: 'Track Yellow', hex: 0xf5c518 }, { name: 'Pit Orange', hex: 0xff6a13 }, { name: 'Graphite', hex: 0x3a3d42 }, { name: 'Rossini Red', hex: 0xa80d10 }, { name: 'Bianco', hex: 0xf1f0ec }, { name: 'Matte Black', hex: 0x161616 }],
  'vela-e': [{ name: 'Glacier White', hex: 0xf3f1ec }, { name: 'Volt Violet', hex: 0x6a3fcf }, { name: 'Electric Blue', hex: 0x2a6fdc }, { name: 'Silver', hex: 0xb9bfc8 }, { name: 'Graphite', hex: 0x3a3d42 }, { name: 'Nero', hex: 0x111214 }],
  'oc-hyper': [{ name: GLACIER_SILVER.name, hex: GLACIER_SILVER.hex }, { name: 'Ice Blue', hex: 0x9cc8ff }, { name: 'Platinum', hex: 0xe6e8ea }, { name: 'Titanium', hex: 0x7d828a }, { name: 'Midnight', hex: 0x111a33 }, { name: 'Obsidian', hex: 0x0e1116 }],
  'rossini-scarlatta': [{ ...SCARLATTA_CRIMSON }, { name: 'Oxblood', hex: 0x4a0b12 }, { name: 'Burnt Bronze', hex: 0x7a4a22 }, { name: 'Avorio', hex: 0xe6dcc6 }, { name: 'Graphite', hex: 0x3a3d42 }, { name: 'Nero', hex: 0x111214 }],
};
// Extra paints on every car, not sold for money: Marina Teal costs earned cash, Lot 57 Amber and Vega Night come with a
// venue's Local legend rung (progress.ts PASSPORT).
export const MARINA_TEAL = { name: 'Marina Teal', hex: 0x1b8a8f, cash: COSMETIC_PRICE };
for (const id of Object.keys(PAINTS)) PAINTS[id].push({ ...MARINA_TEAL }, ...PASSPORT.map((v) => ({ name: v.legend.name, hex: v.legend.hex, legend: v.id })));
export const cosmeticId = (carId: string, hex: number) => `paint:${carId}:${hex}`;
// the paint a car wears: the saved choice if it is one of that car's paints, else the car's own
export function paintFor(c: CarDef, saved?: Record<string, number>) {
  const h = saved?.[c.id];
  return h !== undefined && (PAINTS[c.id] ?? []).some((p) => p.hex === h) ? h : c.paint;
}

// the garage card's blurb: only a Founder Edition says so. A player without the car reads about the one they can earn
export function blurbFor(c: CarDef, from: HypercarFrom) {
  return c.id === 'oc-hyper' && from !== 'founder' ? c.blurb.replace('Founder Edition. ', from === 'earned' ? "Earned on Founders' Road. " : '') : c.blurb;
}
// the paint a car wears for an edition of the hypercar: the standard car (earned, or the regular one bought) never wears
// Glacier Silver, which stays the Founder Edition's; it wears Platinum instead. A player without the car (null) is shown the
// one they can earn, so it wears Platinum too
export function paintForEdition(c: CarDef, saved: Record<string, number> | undefined, edition: 'founder' | 'standard' | null) {
  const h = paintFor(c, saved);
  return c.id === 'oc-hyper' && edition !== 'founder' && h === GLACIER_SILVER.hex ? 0xe6e8ea : h;
}

// Wheels (U5, the garage's Wheels tab): two rim styles per car, the first the car's own (car-shape.ts), the second a
// style that suits it (car-wheel.ts builds all seven). Our own names.
export interface WheelOpt { name: string; style: WheelStyle; note: string }
export const WHEELS: Record<string, WheelOpt[]> = {
  'rossini-gt': [{ name: 'Forged Twin', style: 'twin5', note: 'twin five-spoke, machined faces' }, { name: 'Cross Lace', style: 'mesh', note: 'twenty spokes laced in pairs' }],
  'rossini-brio': [{ name: 'Classic Five', style: 'five', note: 'five-spoke, gloss white' }, { name: 'Cross Lace', style: 'mesh', note: 'twenty spokes laced in pairs' }],
  'rossini-corsa': [{ name: 'Centre Lock Ten', style: 'cl10', note: 'ten spokes, centre-lock hub' }, { name: 'Turbine Blade', style: 'blade', note: 'seven swept blades' }],
  'vela-e': [{ name: 'Aero Disc', style: 'aero', note: 'a dished cover with turbine slots' }, { name: 'Turbine Blade', style: 'blade', note: 'seven swept blades' }],
  'oc-hyper': [{ name: 'Split Five', style: 'multi', note: 'five spokes forking to ten' }, { name: 'Aero Disc', style: 'aero', note: 'a dished cover with turbine slots' }],
  'rossini-scarlatta': [{ name: 'Dark Chrome Blade', style: 'blade', note: 'seven swept blades in dark chrome' }, { name: 'Split Five', style: 'multi', note: 'five spokes forking to ten' }],
};
// the rim a car wears: the saved choice if it is one of that car's, else its own (undefined: the car-shape default)
export function wheelFor(c: CarDef, saved?: Record<string, string>): WheelStyle | undefined {
  const list = WHEELS[c.id] ?? [], h = saved?.[c.id];
  return list.find((w) => w.style === h)?.style ?? list[0]?.style;
}

const BASE = { ...SPEC };
export function carById(id: string) { return CARS.find((c) => c.id === id) ?? CARS[0]; }
export const slotsFor = (level: number) => Math.min(6, 1 + Math.floor(level / 4));
// what the garage lists: every car. (The Vela E was hidden until owned, owner 2026-10-16; the miles ladder of 2026-11-19
// lists it with its "Unlocks at 300 mi" card, so nothing is hidden now.) Owner mode lists every car.
export const GARAGE_HIDDEN: string[] = [];
// In order of top speed, slowest first (owner, 2026-12-07 ~9:15 AM PT: "switch the order of available cars to play to
// make the slowest car first then to fastest"): the top speed the garage card shows (figures(), Free Drive's numbers):
// Folata 240, Rossini GT 255, Vela E 271, Tempesta 286, Rovente 402, OC Hypercar 402 mph. The two at 402 share one
// machine; the OC Hypercar, whose numbers the Rovente borrows, goes last. CARS itself keeps its order (CARS[0], the
// Rossini GT, is still the car everyone starts with).
// (The menu's row of cars shows this order. The Garage's own row is then put in order of rarity, and keeps this order within a
// rank: ui/garage/badges.ts byRank; owner, 2026-12-28, "let's display these in order of rarity".)
const BY_SPEED = CARS.map((c, i) => ({ c, i, top: Math.round(topSpeed(c) * MPH) })).sort((a, b) => a.top - b.top || +!!a.c.founder - +!!b.c.founder || a.i - b.i).map((x) => x.c);
export function garageCars(owner: boolean, owned: string[]) {
  return BY_SPEED.filter((c) => owner || owned.includes(c.id) || !GARAGE_HIDDEN.includes(c.id));
}

// put a car's numbers into the physics (one car drives at a time)
// the tune a run uses: the hypercar's race tune in Speed Survival (the scored mode), its Unleashed numbers in Free Drive (and on the
// menu's attract drive); every other car has one tune
/** a car with two tunes (a `race` tune for scored play): the OC Hypercar and the Rossini Scarlatta. Their Free Drive
 *  runs are the Unleashed ones: marked on the HUD, the run card and the boards, their distance earnings capped */
export const hasRaceTune = (id: string) => !!CARS.find((c) => c.id === id)?.race;
export function tuneFor(c: CarDef, mode?: string): CarDef { return c.race && mode && mode !== 'free' ? { ...c, ...c.race } : c; }
export function applyCar(car: CarDef, mode?: string) {
  const c = tuneFor(car, mode);
  Object.assign(SPEC, BASE);
  SPEC.mass = c.mass; SPEC.power = c.power; SPEC.peakTorque = c.torque;
  SPEC.redline = c.redline; SPEC.limiter = c.redline + 150;
  SPEC.CdA = c.CdA; SPEC.ClA = c.ClA; SPEC.final = c.final;
  // yaw inertia scales with mass
  SPEC.Iz = BASE.Iz * (c.mass / BASE.mass);
  // the optional chassis fields, or the base values
  SPEC.Cf = c.Cf ?? BASE.Cf; SPEC.Cr = c.Cr ?? BASE.Cr; SPEC.steerGain = c.steerGain ?? BASE.steerGain;
  SPEC.brakeG = c.brakeG ?? BASE.brakeG; SPEC.brakeBias = c.brakeBias ?? BASE.brakeBias;
  SPEC.halfL = c.halfL ?? BASE.halfL; SPEC.halfW = c.halfW ?? BASE.halfW;
  SPEC.track = c.track ?? BASE.track; SPEC.rollF = c.rollF ?? BASE.rollF; SPEC.loadSens = c.loadSens ?? BASE.loadSens;
  SPEC.kx = c.kx ?? BASE.kx; SPEC.IwF = c.IwF ?? BASE.IwF; SPEC.IwR = c.IwR ?? BASE.IwR; SPEC.Ieng = c.Ieng ?? BASE.Ieng;
  SPEC.driveFront = c.driveFront ?? BASE.driveFront; SPEC.vector = c.vector ?? BASE.vector;
  SPEC.steerRate = c.steerRate ?? BASE.steerRate; SPEC.csRate = c.csRate ?? BASE.csRate; SPEC.hbKick = c.hbKick ?? BASE.hbKick;
  SPEC.traction = c.traction ?? BASE.traction;
  return c.grip;
}

// the car's top speed on the flat in m/s, as the physics gives it (within half a mph of tests/dynamics.mjs): where drag
// and rolling resistance meet the power that reaches the road, or where top gear runs out of revs (the engine eases off
// over the last of them, Physics TOP_EASE), less the little the driven tyres slip to push that hard
export function topSpeed(c: CarDef) {
  const rho = 1.225, L = BASE.a + BASE.b, W = c.mass * 9.81, df = c.driveFront ?? BASE.driveFront;
  const load = (v: number) => 0.5 * rho * c.CdA * v * v + BASE.crr * W;                   // what holds it back (N)
  const slip = (v: number) => {                                                           // the rear tyres' at that load
    const down = 0.5 * rho * c.ClA * v * v;
    return (load(v) * (1 - df)) / ((c.kx ?? BASE.kx) * ((W * BASE.a) / L + 0.58 * down));
  };
  let v = 60;
  for (let i = 0; i < 80; i++) v *= Math.cbrt((c.power * BASE.eff) / (load(v) * v * (1 + slip(v))));
  const wheel = (rpm: number) => ((rpm * Math.PI) / 30) * BASE.wheelR / (BASE.gears[BASE.gears.length - 1] * c.final);
  let g = wheel(c.redline);
  for (let i = 0; i < 12; i++) g = wheel(c.redline - TOP_KEEP - TOP_EASE * Math.min(1, (load(g) * g) / (c.power * BASE.eff))) / (1 + slip(g));
  return Math.min(v, g);
}
// The Free Drive earnings cap (PROJECT_OC_HYPERCAR.md 5.5, item 10): while the hypercar runs Unleashed, the distance
// that pays XP and credits is counted at no more than the race tune's top speed (about 128 m/s, 286 mph), so the paid car
// earns no faster than the best earnable car can. 0: no cap (every other car, and the hypercar's race tune).
export function earnCapFor(c: CarDef, mode?: string) { return c.race && mode === 'free' ? topSpeed(tuneFor(c, 'race')) : 0; }

// 0-60 mph in seconds as the car really does it: the physics' own standing start, the pedal flat, on a flat dry road in
// Arcade (settings.ts PROFILES), the profile a new player starts in. The car being driven is put back untouched
const ARCADE = 0.15, sixties = new Map<string, number>();
let flat: Path | null = null;
function zeroSixty(c: CarDef) {
  const key = [c.id, c.mass, c.power, c.torque, c.final, c.grip, c.traction].join();
  let t = sixties.get(key);
  if (t !== undefined) return t;
  flat ??= new Path(-9, 'm', 2, new Float64Array([0, 0, 0, 0, 200, 0, 0, 400, 0, 0, 600, 0]));
  const keep = { ...SPEC }, p = new CarPhysics();
  const pedal = { throttle: 1, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 };
  try {
    p.grip = applyCar(c); p.handling = ARCADE;
    p.placeAt(flat, 5, flat.laneCenter(0), 0);
    for (t = 0; p.vx < 60 / MPH && t < 20; t += 1 / 120) p.step(1 / 120, pedal, flat, NO_WALLS);
  } finally { Object.assign(SPEC, keep); }
  sixties.set(key, t);
  return t;
}
const NO_WALLS = { wallsNear(_x: number, _z: number, _y: number, _r: number, out: unknown[]) { out.length = 0; return out as never; } };

// the figures on the garage card: what the car measures, not a formula of its own. Its power, its top speed (topSpeed)
// and 0-60 (the physics' own launch)
export function figures(c: CarDef) {
  return { topMph: Math.round(topSpeed(c) * MPH), zeroSixty: Math.round(zeroSixty(c) * 10) / 10, hp: Math.round(c.power / 745.7) };
}
