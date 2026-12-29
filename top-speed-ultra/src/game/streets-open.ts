// Which of Anaheim's streets are open (owner, 2026-12-29: "Basically I just want Vega and vinnies accessible and the the very few
// streets surrounding it", "Can we put like roadblocks and say under construction?"; owner-refs/DECISIONS.md). Everything else in
// town is closed until its buildings are redone: it is still there to see, behind striped roadblocks (anaheim/Roadblocks.ts), and
// no exit, start, activity, route or traffic uses it. Diamond Boulevard, Harbor Blvd and the house are closed with it.
//
// `false` here opens all of it again, everywhere. Our own tests of the whole town set globalThis.__allStreets before they load.
export const STREETS_CLOSED: boolean = (globalThis as { __allStreets?: boolean }).__allStreets !== true;
/** the open streets (places in src/data/anaheim/drive.json's roads): South Claudina Way and its court, and the block round them:
 *  Katella Avenue, Anaheim Way and Anaheim Boulevard */
const OPEN = new Set([698, 751, 747, 746, 963, 748, 750, 749, 881, 745, 744, 714, 716, 725, 726, 727, 733, 736, 737, 738, 739, 740, 743, 741, 962]);
/** the piece of Manchester Avenue that only leads to the I-5 South ramp: the town's own traffic keeps off it */
const RAMP_ONLY = new Set([741, 962]);
/** the ways in and out: the I-5's two exits for Vega & Vinnie's, and the I-5 North and South on-ramps */
const EXITS = new Set([124, 573]), ENTRANCES = new Set([1101, 1135]);
export const streetClosed = (id: number) => STREETS_CLOSED && !OPEN.has(id);
export const rampOnly = (id: number) => STREETS_CLOSED && RAMP_ONLY.has(id);
export const exitClosed = (ramp: number) => STREETS_CLOSED && !EXITS.has(ramp);
export const entranceClosed = (ramp: number) => STREETS_CLOSED && !ENTRANCES.has(ramp);
