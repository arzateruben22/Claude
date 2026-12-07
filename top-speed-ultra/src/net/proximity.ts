// Who is near, in Free Drive (proximity chat step 1). Pure functions: no DOM, no three.js, no audio, so the online
// version's server can run the same rules on validated positions (it decides delivery there; here each tab does).
//
// The radii come from the game's own scale (metres; PROJECT_OC_TECHNICAL_NOTES.md: lanes 3.66 m, a car about 4.6 m,
// traffic drawn out to about 1.6 km, Free Drive mostly 60-100 mph, i.e. 27-45 m/s):
// - TEXT 250 m: about eight seconds at 70 mph, the stretch of one freeway a group driving together spans. Past it
//   another car is a few pixels wide on a phone (1.8 m at 250 m is about 2-3 px across a 390 px portrait view), so a
//   name tag there would point at nothing you can see.
// - VOICE 60 m: the two-second following distance at 65 mph (58 m). Inside it you are driving "with" someone: the
//   next lanes, a few cars apart. Hang-up at 75 m (25 % past it), so a car riding the edge does not reconnect over and over.
// - FULL 8 m: side by side two lanes over (7.3 m) or nose to tail; inside it a voice is at full volume.
// - The falloff from 8 m: inverse distance (each doubling of distance halves the level, as sound in the open air
//   does: 6 dB per doubling), faded to nothing over the last quarter of the radius so it is exactly silent at 60 m.
// - At most the nearest 8 (players drawn, text recipients, voices): a phone's budget (the brief), and one InstancedMesh
//   draw per part whatever the count.

export const RADII = { text: 250, voice: 60, voiceFull: 8, voiceHangUp: 75, maxNear: 8 } as const;

export interface Pos { x: number; y: number; z: number }
export interface Placed extends Pos { id: string; mode?: string; voice?: boolean }
export interface Near { id: string; d: number }

export const dist = (a: Pos, b: Pos): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const smooth = (e0: number, e1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** a voice's level at distance d (0..1): 1 inside FULL, inverse distance after it, silent from VOICE on */
export function voiceGain(d: number, R = RADII): number {
  if (!(d >= 0)) return 0;
  if (d <= R.voiceFull) return 1;
  if (d >= R.voice) return 0;
  return (R.voiceFull / d) * (1 - smooth(R.voice * 0.75, R.voice, d));
}

/** the nearest players within `radius` of me (Free Drive only, blocked ones left out), nearest first, at most `max` */
export function nearest(me: Pos, others: readonly Placed[], radius: number = RADII.text, max: number = RADII.maxNear, skip?: (id: string) => boolean): Near[] {
  const out: Near[] = [];
  for (const o of others) {
    if (o.mode !== undefined && o.mode !== 'free') continue;
    if (skip && skip(o.id)) continue;
    const d = dist(me, o);
    if (d <= radius) out.push({ id: o.id, d });
  }
  out.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  return out.length > max ? out.slice(0, max) : out;
}

/** does a line sent from `at` reach a reader at `me`? */
export const textReaches = (at: Pos, me: Pos, R = RADII): boolean => dist(at, me) <= R.text;

/** the voices to keep connected: players with voice on, inside VOICE (or inside the hang-up distance while already
 * connected), the nearest `max` of them */
export function voiceSet(near: readonly Near[], voiceOn: (id: string) => boolean, connected: ReadonlySet<string>, R = RADII, max: number = RADII.maxNear): string[] {
  const out: string[] = [];
  for (const n of near) {   // (near is sorted nearest first)
    if (out.length >= max) break;
    if (!voiceOn(n.id)) continue;
    if (n.d <= R.voice || (connected.has(n.id) && n.d <= R.voiceHangUp)) out.push(n.id);
  }
  return out;
}

/** feet, for the nearby list (the HUD speaks feet and miles) */
export const feet = (m: number): string => (m >= 1609 ? (m / 1609.344).toFixed(1) + ' mi' : Math.max(10, Math.round((m * 3.281) / 10) * 10) + ' ft');
