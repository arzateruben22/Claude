// The police radio's one line under the heat stars (the brief's section 5), as a rule: at most `show` s on screen, at
// most one every `gap` s, a heat's own line may cut in, and nothing over the windscreen. The voice and the click come
// with the sounds; this is what is said and when.

import { CHASE } from './table';

export interface Line { from: string; text: string }
export const LINES = {
  heat1: { from: 'Unit 12', text: "I've got a speeder." },
  heat2: { from: 'Unit 12', text: "Suspect isn't stopping. Send backup." },
  heat3: { from: 'Unit 7', text: 'Spikes are going down. Everybody clear.' },
  heat4: { from: 'Air One', text: 'Eyes on the suspect.' },
  heat5: { from: 'Dispatch', text: 'Every unit in the county, move in.' },
  jets: { from: 'Dispatch', text: 'Falcon flight, cleared for a low pass.' },
  outran: { from: 'Dispatch', text: 'That car just beat the jets!' },
  spikes: { from: 'Unit 7', text: 'Spikes on the far left.' },
  lane: { from: 'Unit 7', text: 'Spikes in your lane.' },
  block: { from: 'Unit 20', text: 'Rolling roadblock ahead.' },
  truck: { from: 'Unit 40', text: 'Truck is in front.' },
  wedge: { from: 'Unit 31', text: 'Closing the wedge.' },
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

export class RadioLine {
  id: LineId | '' = '';
  left = 0;                      // s it still shows
  private quiet = 0;             // s until another may come
  private until = 0;             // s the line is kept free for (the jets' call must not be crowded out)
  log: { t: number; id: LineId; cut: boolean }[] = [];
  reset() { this.id = ''; this.left = this.quiet = this.until = 0; this.log = []; }
  get line(): Line | null { return this.id ? LINES[this.id] : null; }
  /** keep the next `s` s free for a line that must come on time */
  reserve(s: number) { this.until = Math.max(this.until, s); }
  /** s until a booked line could come */
  get wait() { return Math.max(0, this.quiet); }
  /** `cut`: a heat's own line, which may come inside the gap. `booked`: the line the air was kept free for. Anything else that can't come now is dropped rather than late */
  say(id: LineId, t: number, cut = false, booked = false) {
    if (!cut && (this.quiet > 0 || (this.until > 0 && !booked))) return false;
    this.id = id; this.left = CHASE.radio.show; this.quiet = CHASE.radio.gap; this.until = 0;
    this.log.push({ t, id, cut }); if (this.log.length > 60) this.log.shift();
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
