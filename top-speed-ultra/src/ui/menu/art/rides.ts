import x from './street.webp';
export type Ride = { pic: string; paint?: string; w: number; h: number };
export const RIDES: Record<string, Ride> = { 'rossini-gt': { pic: x, w: 4, h: 3 } };
export const RIDE_AS: Record<string, string> = {};
