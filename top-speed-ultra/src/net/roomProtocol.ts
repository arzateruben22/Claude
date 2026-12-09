// Live rooms, slice 1 (PROJECT_OC_MULTIPLAYER.md; owner, 2026-12-09 "Approve all"): the messages between the game and
// the room server (server/rooms/). One file both sides import, so the wire has one definition. JSON in slice 1 (at
// most 16 friends a room); a compact binary record comes before public rooms.
//
// Positions are the venue page's own local metres (player.x, player.z), headings radians. The server owns the clock,
// the seat map, who can see whom (blocks, both ways) and what a line of text says once it is filtered.

/** how a player on foot is moving */
export type Anim = 'idle' | 'walk' | 'sit';
export const ANIMS: readonly Anim[] = ['idle', 'walk', 'sit'];
export type Emote = 'wave' | 'cheer' | 'toast' | 'laugh';
export const EMOTES: readonly Emote[] = ['wave', 'cheer', 'toast', 'laugh'];

/** another player as the room describes them: `sid` is made for this room visit; no account id, email or address */
export interface RoomPlayer { sid: string; handle: string; ch: string; x: number; z: number; h: number; a: Anim; seat: number | null }

// ------------------------------------------------------------------------------------------- game -> room
export type ClientMsg =
  | { k: 's'; x: number; z: number; h: number; a: Anim; seat: number | null }   // my state: 10 a second moving, 1 a second still
  | { k: 't'; id: string; text: string }                                          // a line of text
  | { k: 'e'; e: Emote }
  | { k: 'lvl'; level: number }                                                   // my filter strictness (1-10)
  | { k: 'b'; sid: string }                                                       // block this player
  | { k: 'ub'; ref: string }                                                      // unblock (a ref from `hi.blocked`)
  | { k: 'r'; sid: string; why: string }                                          // report this player
  | { k: 'p'; c: number };                                                        // ping (c: my clock, echoed)

// ------------------------------------------------------------------------------------------- room -> game
export type ServerMsg =
  | { k: 'hi'; sid: string; room: string; cap: number; players: number; guests: number; t: number; list: RoomPlayer[]; blocked: { ref: string; handle: string }[]; muted: boolean }
  | { k: 'in'; p: RoomPlayer }
  | { k: 'out'; sid: string }
  | { k: 'u'; t: number; ps: [sid: string, x: number, z: number, h: number, a: Anim, seat: number | null][] }
  | { k: 'room'; players: number; guests: number }                                // guests = crowdTarget(players)
  | { k: 't'; id: string; from: string; handle: string; text: string }
  | { k: 'no'; id: string; why: 'blocked' | 'rate' | 'muted'; wait?: number }     // my line was not sent
  | { k: 'e'; sid: string; e: Emote }
  | { k: 'fix'; x: number; z: number; h: number; seat: number | null; why: 'speed' | 'bounds' | 'seat' }   // the server moved me back
  | { k: 'blocked'; list: { ref: string; handle: string }[] }
  | { k: 'ok'; what: 'report' }
  | { k: 'muted'; on: boolean }
  | { k: 'p'; c: number; t: number }
  | { k: 'bye'; why: ByeWhy };

/** why the room closed the link */
export type ByeWhy = 'full' | 'replaced' | 'flood' | 'moves' | 'ticket' | 'silent' | 'banned';
export const BYE_TEXT: Record<ByeWhy, string> = {
  full: 'That room is full.',
  replaced: 'You joined from another window, so this one left the room.',
  flood: 'The room closed the link: too many messages.',
  moves: 'The room closed the link: your position kept failing its checks.',
  ticket: 'The room did not accept the sign-in. Try joining again.',
  silent: 'The link went quiet, so the room let you go.',
  banned: 'This account cannot join rooms right now.',
};

/** POST /join's answer */
export type JoinReply = { ok: true; ticket: string; ws: string } | { ok: false; why: JoinWhy };
export type JoinWhy = 'signin' | 'age' | 'banned' | 'code' | 'rate' | 'server';
export const JOIN_TEXT: Record<JoinWhy, string> = {
  signin: 'Sign in first (the Store, Account). Online play needs an account.',
  age: 'Online play is for players 13 and over.',
  banned: 'This account cannot join rooms right now.',
  code: 'That invite code is not valid, or it has been used up.',
  rate: 'Too many tries. Wait a minute and try again.',
  server: 'The room server could not be reached. Try again in a moment.',
};

export const STATE_HZ = 10;          // my state while moving
export const STILL_HZ = 1;           // and while still (a heartbeat)
export const SNAPSHOT_HZ = 10;       // the room's bundled updates
export const INTERP_MS = 150;        // others are drawn this far in the past, between two known positions
export const EXTRAP_MS = 250;        // if updates stop: carry on this long, then stand still
export const TEXT_RADIUS_FOOT = 20;  // a line reaches players within 20 m in a venue (PROJECT_OC_CHAT.md)
export const FILTER_FLOOR = 4;       // online, the server masks at this level at least (owner, 2026-12-09, decision 4)
export const CAP_FRIENDS = 16;       // a friends room (decision 3)
export const CAP_VV = 45;            // Vega & Vinnie's public rooms: 60 - 15 (decision 3)
export const HANDLE_RE = /^[A-Za-z0-9]{2,16}$/;
export const CODE_RE = /^[A-Z0-9-]{4,32}$/;
