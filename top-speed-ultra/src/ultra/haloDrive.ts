// Which car the OC Halo drives as (owner, 2026-12-23: "it starts at the starter car's speed, then gets the Vela E's speed once
// they've earned that car. Nobody waits, and nobody pays for speed."). There is no Halo in the physics and none in cars.ts: with
// it on, the car driven IS the Rossini GT, or the Vela E for a player who has earned that one. So its power, gears, sound,
// collision box, records and boards are that car's by construction, in every mode, and no setting can make it anything else.
// Its body is worn in Free Drive only, as the OC Vespera's is (Game.applyCarChoice, atelier.ts `fitted`): in Pursuit and every other mode the
// player drives that car in its own body.
//   the player's choice   the ordinary chosen car (profile.ts `car`) with the Halo in the wallet's `body` slot
//   earned in a drive     the run ends in the car it began in; the next one is the Vela E's (carry, Game.earnedCars)
//   lent by owner mode    not earned: owner mode lends every car, and the Halo still goes by the profile's own cars
import { HALO } from './rules';
import { ultraSlot } from './bridge';

/** the car it drives as for a player with these cars */
export const haloCar = (vehicles: readonly string[]): string => (vehicles.includes(HALO.after) ? HALO.after : HALO.before);
/** it is in the wallet, equipped, and in the game */
export const haloFitted = (): boolean => HALO.on && ultraSlot('body') === HALO.item;
// the car on the road that may wear it: set each time a car is put on the road (Game.applyCarChoice), so earning the Vela E in the
// middle of a drive takes no body off the car being driven
let road: string = HALO.before;
export function haloRoad(vehicles: readonly string[]) { road = haloCar(vehicles); }
// ... and whether it is on the road now. The walking pages park the shell's own car (Game `shell`), the Vela E it was made on
let worn = false;
export function haloWorn(on: boolean) { worn = on; }
/** does this car, on the road or parked, wear it? */
export const haloOn = (car: string): boolean => haloFitted() && (car === road || (worn && car === HALO.after));
/** the chosen car once these cars have been earned: a player in the Halo stays in it, at the Vela E's speed from the next drive */
export const carry = (car: string, was: readonly string[], now: readonly string[]): string =>
  haloFitted() && car === haloCar(was) ? haloCar(now) : car;

/** how it drives for this player, said the same way wherever it is shown: whose speed it has now, what changes that, and where its body is seen */
export function haloSpeed(vehicles: readonly string[], name: (id: string) => string, miles: Readonly<Record<string, number>>): { now: string; head: string; next: string; where: string } {
  const has = name(haloCar(vehicles)), later = name(HALO.after), where = `You see it in Free Drive. In Pursuit you drive the ${has} in its own body.`;
  return vehicles.includes(HALO.after)
    ? { now: `It drives like the ${has}`, head: 'Its speed', next: `You earned the ${later}, so it has that car’s speed.`, where }
    : { now: `It drives like the ${has}`, head: 'What changes its speed', next: `Earn the ${later} at ${miles[HALO.after]} active miles and it drives like the ${later}. Only driving changes its speed.`, where };
}
