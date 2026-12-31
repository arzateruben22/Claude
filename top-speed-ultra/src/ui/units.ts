// Every measure a player reads is in US units (owner, 2026-12-29: "use United States metric system for all types of units").
// The game itself still works in metres and kilograms.
/** a height: 188 -> 6'2" */
export const feetInches = (cm: number) => { const n = Math.round(cm / 2.54); return `${Math.floor(n / 12)}'${n % 12}"`; };
export const feet = (m: number) => Math.round(m * 3.28084);
/** a distance: feet up to a fifth of a mile, then miles */
export const distanceUS = (m: number) => (m < 322 ? `${feet(m)} ft` : `${(m / 1609.344).toFixed(1)} mi`);
export const pounds = (kg: number) => Math.round(kg * 2.20462 / 10) * 10;
