// What a month of rooms costs, from counts alone. Cloudflare's Workers Paid list prices, checked 2026-12-21: look again
// before a bigger step (developers.cloudflare.com/durable-objects/platform/pricing). Supabase Pro is a flat fee.
export const PRICE = {
  workers: 5, supabase: 25,                       // USD a month, whatever happens
  perMillionRequests: 0.15, freeRequests: 1e6,    // object calls, plus one for every 20 messages a player sends
  perMillionGBs: 12.5, freeGBs: 4e5,              // memory time: an awake object counts as 128 MB
};
export const MONTH_DAYS = 30.4, OBJECT_GB = 0.128, MESSAGES_PER_REQUEST = 20;
/** a room's directory report, s; the directory object is awake whenever any room is */
export const BEAT_S = 10;

export interface Usage { requests:number; messages:number; awakeS:number }
/** the month's bill in USD, Supabase included */
export function monthCost({requests,messages,awakeS}:Usage) {
  const calls=requests+messages/MESSAGES_PER_REQUEST;
  return PRICE.workers+PRICE.supabase+
    Math.max(0,calls-PRICE.freeRequests)*PRICE.perMillionRequests/1e6+
    Math.max(0,awakeS*OBJECT_GB-PRICE.freeGBs)*PRICE.perMillionGBs/1e6;
}
/** Measured in the load run (tests/online-load.mjs): object calls for each join, and messages a second from a phone at 60
 *  frames a second. No phone sends more than 10.2. */
export const CALLS_PER_JOIN = 4, MESSAGES_A_SECOND = 9.24;
/** `players` driving for `hours` a day all month, `perRoom` to a room, each sending `rate` messages a second and joining
 *  every ten minutes. An awake room costs the same with two in it as with eight, so small rooms are what makes it dear. */
export function planned(players:number, hours=24, perRoom=8, rate=10.2):Usage {
  const s=hours*3600*MONTH_DAYS, rooms=Math.ceil(players/perRoom);
  return {requests:rooms*s/BEAT_S+players*s/600*CALLS_PER_JOIN, messages:players*rate*s, awakeS:(rooms+(rooms?1:0))*s};
}
