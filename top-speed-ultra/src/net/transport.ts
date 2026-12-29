// Proximity chat, step 1 (owner, 2026-12-06: "can you be building a live proximity chat in the meantime with what you
// can work with ?"; brief: owner-refs/briefs/proximity-chat-local-2026-12-06.md). The link between players.
//
// ChatTransport is the one seam between the chat and the network. Today's only implementation is LocalTransport
// (localTransport.ts): tabs of the same page on one device, nothing leaves the browser. The online version (the Fable
// design in PROJECT_OC_HANDOFF.md, "Fable prompt: live proximity chat") implements this same interface over its presence
// server: the chat (chat.ts), the proximity rules, the filter, the voice and the drawing of the other cars do not change.
// What the online one adds behind it: sign-in tickets in join(), the server's own checks (positions validated, text
// delivered only within range, rate limits, blocks enforced on the server), and a TURN/SFU path for voice.
//
// Nothing here is loaded unless the owner turns "Proximity chat (early)" on (src/ui/ProximityChat.tsx is a lazy chunk).

/** what a player shares about 4 times a second (PRESENCE_HZ) */
export interface Presence {
  id: string;              // the session id: random per tab (online: the server's anonymous session ticket)
  handle: string;          // the name others see (the character's first name and a number, editable)
  x: number; y: number; z: number;   // world metres (x east, z south, y height), as Game.phys
  h: number;               // heading: forward is (sin h, cos h)
  v: number;               // forward speed, m/s
  car: string;             // car id (cars.ts), so others draw the right kind of car later
  mode: 'free' | 'other';  // only Free Drive takes part in step 1
  voice: boolean;          // voice is on (the microphone was granted and the player has not turned it off)
  talking: boolean;        // push-to-talk is held
  t: number;               // the sender's clock (ms), for ordering; never compared across devices
  // on foot in a venue (live rooms, slice 1: PROJECT_OC_MULTIPLAYER.md). Absent for a car
  kind?: 'car' | 'foot';
  ch?: string;             // character id (cast.ts)
  seat?: number | null;    // the seat sat in (the room grants or refuses it)
  anim?: 'idle' | 'walk' | 'sit';
}

/** one line of text. Delivered only to players within TEXT_RADIUS of `at` (the sender's position when sent): each reader
 * checks it against their own position here; online, the server checks it before delivering */
export interface TextLine {
  id: string;              // unique per line (sender id + counter)
  from: string;
  handle: string;
  text: string;            // already sanitised by the sender (filter.ts sanitise); each reader masks it at their own level
  at: { x: number; y: number; z: number };
  t: number;
}

/** point-to-point signalling for voice (WebRTC offer / answer / ICE candidates, and hang-up) */
export interface Signal {
  from: string;
  to: string;
  kind: 'offer' | 'answer' | 'ice' | 'bye';
  data?: unknown;
}

/** a block notice: the sender blocked `to` (both ways: the blocked player's client hides the blocker too). Online, the
 * server records it and stops delivery in both directions; the notice is then only a courtesy to the client */
export interface BlockNote { from: string; to: string; on: boolean }

export interface TransportEvents {
  presence: (p: Presence) => void;
  leave: (id: string) => void;
  text: (m: TextLine) => void;
  signal: (s: Signal) => void;
  block: (b: BlockNote) => void;
}

export interface ChatTransport {
  readonly kind: 'local' | 'online';
  readonly id: string;
  /** why the link cannot work in this page ('' when it can) */
  readonly problem: string;
  /** join a room; `me` is read at PRESENCE_HZ while joined */
  join(room: string, me: () => Presence): void;
  /** leave the room (others drop this player at once instead of after DROP_MS) */
  leave(): void;
  sendText(m: TextLine): void;
  signal(s: Signal): void;
  block(b: BlockNote): void;
  /** the players present now (heard from within DROP_MS), not including this one */
  peers(): Presence[];
  on<K extends keyof TransportEvents>(ev: K, fn: TransportEvents[K]): () => void;
}

export const PRESENCE_HZ = 4;      // positions about 4 times a second (the brief; the online design's rate too)
export const DROP_MS = 3000;       // a player silent for 3 s drops out
export const ROOM_FREE_DRIVE = 'free-drive';

/** a random session id (not stored anywhere but this tab's memory) */
export function sessionId(): string {
  const a = new Uint8Array(8);
  try { crypto.getRandomValues(a); } catch { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}
