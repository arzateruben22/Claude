// The taproom's name on screen (owner, 2026-11-16: "The new name for this will be called 'Diamond Boulevard' instead
// of lot 57"; built 2026-12-14, owner-refs/briefs/brief-diamond.md item 1). Ids, files, modules and save keys stay
// `lot57`; the lot's aisle keeps its map label 'Lot 57' (the street graph matches on it) and is shown by this name.
// Search the name before a public release: it must not be a real Orange County taproom or brewery.
export const LOT57_NAME = 'Diamond Boulevard';
/** the aisle's label in the street data (src/data/anaheim/drive.json) */
export const LOT57_ROAD = 'Lot 57';
/** The mapped cantina parking aisle beside the reserved bay, approached from Claudina Way. */
export const BAR_ROAD = 'Claudina Court';
export const BAR_AISLE = { x:-6609.875, z:-9374.95, h:-Math.PI/2 };
export const isVenueRoad = (label:string) => label === LOT57_ROAD || label === BAR_ROAD;
/** the Free Drive start's label, and the one saved before the rename */
export const LOT57_START = `Anaheim: ${LOT57_NAME}`, LOT57_START_OLD = 'Anaheim: Lot 57';
/** a street label as players see it */
export const shownRoad = (label: string) => (label === LOT57_ROAD ? LOT57_NAME : label);
