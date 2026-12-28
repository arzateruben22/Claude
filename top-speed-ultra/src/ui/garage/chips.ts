// The colour a paint's chip is drawn in, where the paint's own hex would show another colour than the car. Under the Garage's
// lights a red-to-orange paint turns redder (its candy coat, preview/car.ts candyFor) and Afterglow bluer. Each value here is what
// was measured on the lit bodywork, at about the brightness the chip had (control/words-colours-2026-12-27/chips.json); every other
// paint's hex already looks like its car. For chips and swatches only: what is saved, sold and painted on the car stays the hex.
// tests/paint-chips.mjs holds every chip to its car.
const CHIP: Record<number, number> = {
  0xc4561c: 0xbc3214,   // Solar Flare, every car
  0x3a1670: 0x30206c,   // Afterglow, every car
  0xe5620b: 0xd84410,   // Sunset Orange, Rossini GT
  0xff6a13: 0xea4610,   // Pit Orange, Tempesta
  0x7a4a22: 0x74452a,   // Burnt Bronze, Rovente
  0xc4613f: 0xc25038,   // Club 9 wrap, every car, as the two under it
  0xdc7353: 0xdc674c,   // Sunset Pier wrap
  0xb45537: 0xb2462e,   // Coastal Copper wrap
};
export const chipCss = (paint: number) => '#' + (CHIP[paint] ?? paint).toString(16).padStart(6, '0');
/** the same for a store paint's '#RRGGBB' */
export const chipOf = (paint: string) => chipCss(parseInt(paint.slice(1), 16));
