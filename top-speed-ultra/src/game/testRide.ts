// "Ride the loop track" (Settings > Testing): the owner's way to look at the Golden Ribbon without waiting for one. A Pursuit run
// at Heat 5 that the ribbon comes to at once and that counts for nothing (Game.rideLoop, Game.unpaid). It is in the owner's test
// build only: the constant folds it out of every public and app build, and the marked page and owner mode are asked as well.
import { IOS_APP } from '../platform';
import { ownerTestBuild } from './settings';
export const TEST_RIDE = typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && !IOS_APP;
export const canTestRide = (owner: boolean) => TEST_RIDE && owner && ownerTestBuild();
/** where it starts, and how fast: a road with room for the ribbon (in the ribbon's own lane), already at the chase's pace (m/s) */
export const RIDE_FROM = 'I-405 South', RIDE_AT = 60;
