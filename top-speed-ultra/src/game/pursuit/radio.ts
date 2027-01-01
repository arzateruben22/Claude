// The police radio's one line under the heat stars (the brief's section 5), as a rule: at most `show` s on screen, at
// most one every `gap` s, a heat's own line may cut in, and nothing over the windscreen. The voice and the click come
// with the sounds; this is what is said and when. One line is shouted (owner, 2026-12-27: "make a super loud voice effect
// ... when heat level 5 appears"): Heat 5's, once as it comes; back within `again` s of the last shout it is said, not shouted.
// A pause ends whatever is being said; the shout alone starts over after it (`resume`), so a call or a locked phone never costs it.

import { CHASE } from './table';

export interface Line { from: string; text: string; shout?: boolean; show?: number }     // show: s on screen when it is said, if not the table's
export const LINES = {
  heat1: { from: 'Unit 12', text: "I've got a speeder." },
  heat2: { from: 'Unit 12', text: "Suspect isn't stopping. Send backup." },
  heat3: { from: 'Unit 7', text: 'Spikes are going down. Everybody clear.' },
  heat4: { from: 'Air One', text: 'Eyes on the suspect.' },
  heat5: { from: 'Command', text: 'Heat five! SWAT is moving in!', shout: true, show: 2.8 },     // (said, its recording talks for 2.75 s)
  heat6: { from: 'OC', text: "Unstoppable heat. There's no going back.", shout: true, show: 4.8 },     // (Chase.six: not the police: the game's own voice)
  jets: { from: 'Dispatch', text: 'Falcon flight, cleared for a low pass.' },
  outran: { from: 'Dispatch', text: 'That car just beat the jets!' },
  spikes: { from: 'Unit 7', text: 'Spikes on the far left.' },
  lane: { from: 'Unit 7', text: 'Spikes in your lane.' },
  block: { from: 'Unit 20', text: 'Rolling roadblock ahead.' },
  truck: { from: 'Unit 40', text: 'Truck is in front.' },
  wedge: { from: 'Unit 31', text: 'Closing the wedge.' },
  cut: { from: 'Unit 33', text: "Going around. I'll box them in." },             // (Cutter.ts)
  charge: { from: 'Unit 9', text: 'Wrong way units. Head on.' },           // (Parked.ts: the first of them in a run)
  strip: { from: 'Unit 7', text: 'Spikes across the lanes.' },
  hit: { from: 'Unit 7', text: 'Tires are gone. Move in.' },
  losing: { from: 'Dispatch', text: "We're losing the suspect." },
  lost: { from: 'Dispatch', text: 'Lost visual. Spread out.' },
  dark: { from: 'Air One', text: 'Lost the light.' },
  pilot: { from: 'Unit 12', text: 'Nobody drives like that.' },             // (the Autopilot has the wheel)
  down: { from: 'Air One', text: 'It came down again. Go, go.' },            // (off the Golden Ribbon, back on the freeway)
  street: { from: 'Unit 12', text: 'Suspect is on the surface streets.' },
  wall: { from: 'SWAT One', text: 'SWAT wall, far left.' },                 // (Wall.ts: five seconds before you are there)
} satisfies Record<string, Line>;
export type LineId = keyof typeof LINES;
// the ones the cards say already, better (the lanes, the count, the tyres, the tail): heard, not written (owner, 2026-12-27)
const ON_CARD = new Set<LineId>(['spikes', 'lane', 'block', 'truck', 'wedge', 'strip', 'hit', 'losing', 'wall']);
/** the words of a line for the top-left card ('': the cards say it already); `short` without a sentence too many */
export const written = (id: LineId | '') => (id && !ON_CARD.has(id) ? LINES[id].text : '');

export class RadioLine {
  id: LineId | '' = '';
  left = 0;                      // s it still shows
  private quiet = 0;             // s until another may come
  private until = 0;             // s the line is kept free for (the jets' call must not be crowded out)
  private shouted = -1e9;        // the run's time at the last shout
  log: { t: number; id: LineId; cut: boolean; shout: boolean }[] = [];
  reset() { this.id = ''; this.left = this.quiet = this.until = 0; this.shouted = -1e9; this.log = []; }
  get line(): Line | null { return this.id ? LINES[this.id] : null; }
  /** keep the next `s` s free for a line that must come on time */
  reserve(s: number) { this.until = Math.max(this.until, s); }
  /** s until a booked line could come */
  get wait() { return Math.max(0, this.quiet); }
  /** back from a pause that cut the shout off: it has its time again, from the start (false: it was not on, or its words were out); `wait`: s until it is heard */
  resume(wait = 0) {
    if (!this.log[this.log.length - 1]?.shout || this.left < 0.3) return false;
    this.left = (this.id === 'heat6' ? LINES.heat6.show : CHASE.radio.shout) + (wait || 0); this.quiet = Math.max(this.quiet, this.left); return true;
  }
  /** `cut`: a heat's own line, which may come inside the gap. `booked`: the line the air was kept free for. Anything else that can't come now is dropped rather than late */
  say(id: LineId, t: number, cut = false, booked = false) {
    if (!cut && (this.quiet > 0 || (this.until > 0 && !booked))) return false;
    const line: Line = LINES[id], shout = !!line.shout && (id === 'heat6' || t - this.shouted > CHASE.radio.again); if (shout) this.shouted = t;
    this.id = id; this.left = shout && id !== 'heat6' ? CHASE.radio.shout : line.show ?? CHASE.radio.show; this.quiet = CHASE.radio.gap; this.until = 0;
    this.log.push({ t, id, cut, shout }); if (this.log.length > 60) this.log.shift();
    return true;
  }
  /** after a line that comes every half a minute: the next may come `s` s after it began */
  ease(s: number) { this.quiet = Math.min(this.quiet, s); }
  tick(dt: number) {
    if (this.quiet > 0) this.quiet -= dt;
    if (this.until > 0) this.until -= dt;
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.id = ''; } }
  }
}
