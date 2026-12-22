// Independent authority-side allowlists. online-server compares these numbers
// to the current Free Drive tunes and checks the playable cast on every run.
export const SPEED_MPS = new Map<string,number>([
  ['rossini-gt',94.34212172942321 * 1.10], ['rossini-brio',90.0589894029074 * 1.10],
  ['rossini-corsa',103.50208354850093 * 1.10], ['vela-e',100.26359532733383 * 1.10],
  ['oc-hyper',150.32840133139635 * 1.10], ['rossini-scarlatta',150.32840133139635 * 1.10],
]);
export const CHARACTERS = new Set([
  'mateo-reyes', 'danny-tran', 'marcus-bell', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chad',
]);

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
export function validSnapshot(value:unknown): value is Snapshot {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value)!==Object.prototype ||
      Object.keys(value).length!==fields.length || !fields.every(k=>Object.prototype.hasOwnProperty.call(value,k))) return false;
  const p=value as Snapshot;
  return unsigned(p.seq,0x7fffffff) && between(p.t,0,Number.MAX_SAFE_INTEGER) &&
    between(p.x,-60000,60000) && between(p.z,-60000,60000) && between(p.y,-200,1500) &&
    between(p.h,-Math.PI,Math.PI) && between(p.travel,-Math.PI,Math.PI) && Number.isFinite(p.v) &&
    between(p.lift,0,p.car==='oc-hyper'?7.5:0) &&
    SPEED_MPS.has(p.car) && CHARACTERS.has(p.character) && unsigned(p.paint,0xffffff) &&
    typeof p.plate==='string' && p.plate.length===6 && /^OC[0-9]{4}$/.test(p.plate);
}

export function identity(previous:Relay|undefined, p:Snapshot) {
  if (!between(p.v,-38,SPEED_MPS.get(p.car)!)) return 'speed';
  if (previous) {
    if (p.seq<=previous.seq || p.t<=previous.t) return 'replay';
    if (previous.car!==p.car || previous.plate!==p.plate || previous.paint!==p.paint ||
        previous.character!==p.character) return 'appearance';
  }
}

const BANK_SECONDS = 2, STEP_SECONDS = .6, JITTER_SECONDS = .1;

export function motion(previous:Relay|undefined, p:Snapshot, now:number, balance:number) {
  const bad=identity(previous,p);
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
  if (next>.5+speed*JITTER_SECONDS || distance>.5+speed*dt ||
      Math.abs(p.y-a.y)>.5+25*dt || Math.abs(p.lift-a.lift)>.5+20*dt) return 'teleport';
  // Compare against the velocity vector, not the direction of the bonnet.
  const side=dx*Math.cos(a.travel)-dz*Math.sin(a.travel);
  const along=dx*Math.sin(a.travel)+dz*Math.cos(a.travel);
  if (Math.abs(side)>.5+14*dt || along*Math.sign(a.v+p.v)<-.5-5*dt) return 'teleport';
  // A wall impact may spend the last borrowed tick while stopping.
  // Scale the carry to the new speed so a stationary follow-up can settle.
  return Math.max(-after*BANK_SECONDS,Math.min(.5+after*JITTER_SECONDS,next));
}
