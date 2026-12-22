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
const BANK_SECONDS = 2, JITTER_SECONDS = .1;

export function motion(previous:Relay|undefined, p:Snapshot, now:number, balance:number, tune:Tune) {
  const bad=identity(previous,p,tune);
  if (bad) return bad;
  if (!previous) return 0;
  const a=previous;
  // Budget only server time. A late message can leave up to two seconds of
  // credit. An early one can borrow a single tick, not one tick per packet.
  // The half-metre quantisation tolerance is also cumulative, even at rest.
  const elapsed=Math.max(0,(now-a.at)/1000);
  const dt=Math.min(elapsed+JITTER_SECONDS,STEP_SECONDS);
  const before=Math.abs(a.v), after=Math.abs(p.v), speed=Math.max(before,after);
  // A wall hit can stop a car immediately. Accelerating away is still bounded.
  if (after-before>35*dt+.5) return 'speed';
  const dx=p.x-a.x, dz=p.z-a.z, distance=Math.hypot(dx,dz);
  const next=Math.max(-speed*BANK_SECONDS,balance+distance-speed*elapsed);
  // Messages held up together arrive with no time between them. A pose the phone skipped inside such a bunch is a longer
  // step, paid from the time already banked. The total above is unchanged, and so is the longest step.
  const step=Math.min(elapsed+JITTER_SECONDS+Math.max(0,-balance)/Math.max(speed,1),STEP_SECONDS);
  if (next>.5+speed*JITTER_SECONDS || distance>.5+speed*step ||
      Math.abs(p.y-a.y)>.5+25*dt || Math.abs(p.lift-a.lift)>.5+20*dt) return 'teleport';
  // Compare against the velocity vector, not the direction of the bonnet.
  const side=dx*Math.cos(a.travel)-dz*Math.sin(a.travel);
  const along=dx*Math.sin(a.travel)+dz*Math.cos(a.travel);
  if (Math.abs(side)>.5+14*dt || along*Math.sign(a.v+p.v)<-.5-5*dt) return 'teleport';
  // A wall impact may spend the last borrowed tick while stopping.
  // Scale the carry to the new speed so a stationary follow-up can settle.
  return Math.max(-after*BANK_SECONDS,Math.min(.5+after*JITTER_SECONDS,next));
}
