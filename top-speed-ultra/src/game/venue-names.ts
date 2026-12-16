// The taproom's name on screen (owner, 2026-11-16: "The new name for this will be called 'Diamond Boulevard' instead
// of lot 57"; built 2026-12-14, owner-refs/briefs/brief-diamond.md item 1). Ids, files, modules and save keys stay
// `lot57`; the lot's aisle keeps its map label 'Lot 57' (the street graph matches on it) and is shown by this name.
// Search the name before a public release: it must not be a real Orange County taproom or brewery.
export const LOT57_NAME = 'Diamond Boulevard';
/** the aisle's label in the street data (src/data/anaheim/drive.json) */
export const LOT57_ROAD = 'Lot 57';
/** the Free Drive start's label, and the one saved before the rename */
export const LOT57_START = `Anaheim: ${LOT57_NAME}`, LOT57_START_OLD = 'Anaheim: Lot 57';
/** a street label as players see it */
export const shownRoad = (label: string) => (label === LOT57_ROAD ? LOT57_NAME : label);
/** (PROJECT_OC_HOUSE.md §16.2) the tyre shop's forecourt off South Dupont Drive: a short private apron the street graph
 *  adds (StreetGraph.ts), where your car is staged at the house. Like the lot's aisle it's no through street: no
 *  signals, no local traffic, no chase routes, no palms or lamps along it */
export const HOUSE_ROAD = "Mara's Tyres";
/** a private drive (the lot's aisle, the forecourt) rather than a street */
export const privateRoad = (label: string) => label === LOT57_ROAD || label === HOUSE_ROAD;
