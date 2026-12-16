// The house's economy core (PROJECT_OC_HOUSE.md, slice 1): pure TypeScript, no DOM, no Three.js, no store products.
// The game holds one HouseBook and calls attachHouse(progress, profile, house) once; nothing is wired into Game.ts in
// slice 1, so players see no change. Everything numeric is in data.json (tests/house-sim.mjs reads the same file).
export { HouseBook, type HouseOpts, type Baseline } from './HouseBook';
export { attachHouse, orangewood } from './hooks';
export { D as HOUSE_DATA, CARDS, cardDef, crateDef, liveFromData, ALL_LIVE, maxCopies, type Live } from './config';
export { levelOf, copiesToNext, style, copyStyle, maxStyle, openPool, drawCard, addCopies, levelUp } from './cards';
export { seal, earnCrate, advanceBench, refill, openCrate, driveCrate, maraTick, slotsCount } from './crates';
export { gatesFor, nextRoomTier, livedCount, seasonOf, tierReward, type Gates, type GateKey } from './house';
export { offers as counterOffers, type Offer } from './counter';
export { money, priceText, copyPrice, timePrice, LICENCE } from './gems';
export { allowed, ageBandOf, rowFor, capFor, setCap, spent30, pauseDue, whyNotPack, FEATURES, PAID, type Feature, type PolicyCtx } from './policy';
export { pickRarity, oddsSheet, yourOdds, expectedValue, oddsVersion, pctText, type OddsRow, type YourOdds, type Worth, type CardOdds } from './odds';
export { rng, hash32 } from './rng';
export { HOUSE_KEY, GEMS_KEY, HOUSE_VERSION, GEMS_VERSION } from './save';
export type * from './types';
