// Test-only Free Drive. This validator runs at the server boundary, independently
// of the browser. tests/online-server.mjs checks the allowlists against the game.
export const SPEED_MPS = new Map([
  ['rossini-gt',95], ['rossini-brio',91], ['rossini-corsa',104],
  ['vela-e',101], ['oc-hyper',151], ['rossini-scarlatta',151],
]);
export const CHARACTERS = new Set([
  'mateo-reyes', 'danny-tran', 'marcus-bell', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chad',
]);

export interface Snapshot {
  seq:number; t:number;
  x:number; y:number; z:number; h:number; v:number;
  car:string; paint:number; plate:string; character:string;
}
export type Relay = Snapshot & { id:string; at:number };
const fields = ['seq','t','x','y','z','h','v','car','paint','plate','character'] as const;
const between = (n:number, low:number, high:number) => Number.isFinite(n) && n>=low && n<=high;
const unsigned = (n:number, high:number) => Number.isInteger(n) && between(n,0,high);

// Input is a decoded JSON value. Cap the byte size before parsing in a transport.
// There is no name, editable plate, text or voice field. Even appearance is a
// closed set of ids, a 24-bit colour and the game's OC + four digit format.
export function validSnapshot(value:unknown): value is Snapshot {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value)!==Object.prototype ||
      Object.keys(value).length!==fields.length || !fields.every(k=>Object.prototype.hasOwnProperty.call(value,k))) return false;
  const p=value as Snapshot;
  return unsigned(p.seq,0x7fffffff) && between(p.t,0,Number.MAX_SAFE_INTEGER) &&
    between(p.x,-60000,60000) && between(p.z,-60000,60000) && between(p.y,-200,1500) &&
    between(p.h,-Math.PI,Math.PI) && Number.isFinite(p.v) &&
    SPEED_MPS.has(p.car) && CHARACTERS.has(p.character) && unsigned(p.paint,0xffffff) &&
    typeof p.plate==='string' && p.plate.length===6 && /^OC[0-9]{4}$/.test(p.plate);
}

export function motion(previous:Relay|undefined, p:Snapshot, now:number, excess:number) {
  if (!between(p.v,-38,SPEED_MPS.get(p.car)!)) return 'speed';
  if (!previous) return 0;
  const a=previous;
  if (p.seq<=a.seq || p.t<=a.t) return 'replay';
  if (a.car!==p.car || a.plate!==p.plate || a.paint!==p.paint || a.character!==p.character) return 'appearance';

  // Sequence and sender timestamps can reject, never buy extra travel. After
  // more than five lost updates the driver cannot bank up seconds of motion.
  const dt=Math.min((now-a.at)/1000,0.6);
  if (Math.abs(p.v-a.v)>35*dt+0.5) return 'speed';
  const dx=p.x-a.x, dz=p.z-a.z;
  // Half a metre of position quantisation *in total*. Carry over any excess
  // instead of forgiving half a metre every packet (5 m/s at 10 Hz).
  const budget=Math.max(Math.abs(a.v),Math.abs(p.v))*dt;
  const overrun=Math.max(0,excess + Math.hypot(dx,dz) - budget);
  if (overrun>0.5 || Math.abs(p.y-a.y)>0.5+25*dt) return 'teleport';
  // Forward is (sin(h), cos(h)). Allow slip and reversing, but reject a
  // sideways lane jump financed by a high longitudinal speed.
  const side=dx*Math.cos(a.h)-dz*Math.sin(a.h);
  const along=dx*Math.sin(a.h)+dz*Math.cos(a.h);
  if (Math.abs(side)>0.5+14*dt || along*Math.sign(a.v+p.v)< -0.5-5*dt) return 'teleport';
  return overrun;
}
