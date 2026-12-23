// What a car may claim. Speeds, lifts and the cast come from one file made from the game (limits.mjs); the page reads it too.
import { CAR_LIMITS, CAST_IDS, type Tune } from '../../src/net/driveLimits.ts';
export type { Tune };

/** the 10% is for a long downhill, on top of the car's speed on the flat */
export const maxSpeed = (car:string, tune:Tune) => CAR_LIMITS[car].top[tune]*1.10;
export const CHARACTERS = new Set(CAST_IDS);

export interface Snapshot {
  seq:number; t:number;
  // y is the shared road deck. Lift is relative to it, never part of a road
  // lookup. Nose and actual travel can diverge during a slide.
  x:number; y:number; z:number; h:number; travel:number; lift:number; v:number;
  car:string; paint:number; plate:string; character:string;
}
export type Relay = Snapshot & { id:string; at:number; label:string };
const fields = ['seq','t','x','y','z','h','travel','lift','v','car','paint','plate','character'] as const;
const between = (n:number, low:number, high:number) => Number.isFinite(n) && n>=low && n<=high;
const unsigned = (n:number, high:number) => Number.isInteger(n) && between(n,0,high);

// Only parse capped JSON. No name, editable plate, text or voice fields.
// The game supplies an OC plus four digit plate, never a user string.
export function validSnapshot(value:unknown, tune:Tune): value is Snapshot {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value)!==Object.prototype ||
      Object.keys(value).length!==fields.length || !fields.every(k=>Object.prototype.hasOwnProperty.call(value,k))) return false;
  const p=value as Snapshot;
  return unsigned(p.seq,0x7fffffff) && between(p.t,0,Number.MAX_SAFE_INTEGER) &&
    between(p.x,-60000,60000) && between(p.z,-60000,60000) && between(p.y,-200,1500) &&
    between(p.h,-Math.PI,Math.PI) && between(p.travel,-Math.PI,Math.PI) && Number.isFinite(p.v) &&
    typeof p.car==='string' && Object.hasOwn(CAR_LIMITS,p.car) && between(p.lift,0,CAR_LIMITS[p.car].lift[tune]) &&
    CHARACTERS.has(p.character) && unsigned(p.paint,0xffffff) &&
    typeof p.plate==='string' && p.plate.length===6 && /^OC[0-9]{4}$/.test(p.plate);
}

export function identity(previous:Relay|undefined, p:Snapshot, tune:Tune) {
  if (!between(p.v,-38,maxSpeed(p.car,tune))) return 'speed';
  if (previous) {
    if (p.seq<=previous.seq || p.t<=previous.t) return 'replay';
    if (previous.car!==p.car || previous.plate!==p.plate || previous.paint!==p.paint ||
        previous.character!==p.character) return 'appearance';
  }
}

export const STEP_SECONDS = .6;
/** the time a car may have in hand, s: as long as a line may be silent (hub.ts) */
export const BANK_SECONDS = 3;
const JITTER_SECONDS = .1;

/** What a car has in hand, or owes, on the server's clock */
export interface Budget {
  /** below 0: seconds in hand, for messages a bad line held back and now brings together. Above 0: metres ahead of its time */
  road:number;
  /** above 0: m/s ahead of what the car can have gained by now. Below 0: what it may still catch up. Never more of that
   *  than its seconds in hand are worth, so a car that is simply driving has none */
  pull:number;
}
export const NOTHING:Budget={road:0,pull:0};
/** Traffic can shove a slow or standing car. That is no engine: it takes nobody past a fast truck's speed, m/s */
export const SHOVE_SPEED=40;

/** The car's budget after this move, or why not. `late` is time the last message is now known to have lost on the way.
 *  `shoved` is true when a shove by traffic may explain it (hub.ts allows one every few seconds). */
export function motion(previous:Relay|undefined, p:Snapshot, now:number, had:Budget, tune:Tune, late=0, shoved=false):Budget|string {
  const bad=identity(previous,p,tune);
  if (bad) return bad;
  if (!previous) return NOTHING;
  const a=previous, balance=had.road;
  // Budget only server time. An early message can borrow a single tick, not one tick per packet.
  // The half-metre quantisation tolerance is also cumulative, even at rest.
  const elapsed=Math.max(0,(now-a.at)/1000);
  const before=Math.abs(a.v), after=Math.abs(p.v), speed=Math.max(before,after);
  const dx=p.x-a.x, dz=p.z-a.z, distance=Math.hypot(dx,dz), travelled=Math.max(0,balance)+distance;
  // Time in hand is kept as time. Kept as metres at the speed of the moment, a car that hit a wall or pulled away while
  // its line was held up had none left, and its next honest messages were refused.
  const have=elapsed+Math.max(0,-balance)+late, over=travelled-speed*have;
  // A pose the phone skipped inside a held-up bunch is a longer step, paid from the time in hand.
  const dt=Math.min(Math.max(elapsed,speed>0 ? Math.min(have,distance/speed) : 0)+JITTER_SECONDS,STEP_SECONDS);
  // A wall hit can stop a car immediately. Speeding up is paid for in time, like distance: braking earns nothing, and the
  // jitter is lent once, not with every message.
  const rate=CAR_LIMITS[p.car].pull[tune], ahead=had.pull+Math.max(0,after-before)-rate*(elapsed+late);
  const excess=ahead>.5+rate*JITTER_SECONDS;
  if (excess && !(shoved && after<=SHOVE_SPEED)) return 'speed';
  if (over>.5+speed*JITTER_SECONDS || distance>.5+speed*dt ||
      Math.abs(p.y-a.y)>.5+25*dt || Math.abs(p.lift-a.lift)>.5+20*dt) return 'teleport';
  // Compare against the velocity vector, not the direction of the bonnet.
  const side=dx*Math.cos(a.travel)-dz*Math.sin(a.travel);
  const along=dx*Math.sin(a.travel)+dz*Math.cos(a.travel);
  if (Math.abs(side)>.5+14*dt || along*Math.sign(a.v+p.v)<-.5-5*dt) return 'teleport';
  // A wall impact may spend the last borrowed tick while stopping.
  // Scale the carry to the new speed so a stationary follow-up can settle.
  const road=over>0 ? Math.min(.5+after*JITTER_SECONDS,over) : -Math.min(BANK_SECONDS,have-(speed>0 ? travelled/speed : 0));
  return {road,pull:excess ? 0 : Math.max(rate*Math.min(0,road),ahead)};
}
