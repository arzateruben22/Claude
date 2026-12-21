// Private test fixture only. Nothing imports this from a menu or a solo frame.
// No account, handle, editable string, chat or voice fields on the wire.
import { mask, sanitise } from '../filter';
import { isCastId } from '../../onfoot/cast';

export type Vehicle = { car:string; paint:number; plate:string; character:string };
export type Motion = { x:number; y:number; z:number; h:number; v:number };
export type PeerPose = Motion & Vehicle & { id:string };
export type Snapshot = Vehicle & Motion & { seq:number; t:number };
type Relay = Snapshot & { id:string; at:number };
const CODE=/^[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}$/;
type Joined = { ok:true; id:string; code:string; chat:false };
type Track = { last:Relay; previous?:Relay; received:number };
const interval=100, timeout=3000, coast=450;
const signed=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const validID=(v:unknown):v is string=>typeof v==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
const cars=new Set(['rossini-gt','rossini-brio','rossini-corsa','vela-e','oc-hyper','rossini-scarlatta']);
function validAppearance(p:Vehicle) {
  if (!cars.has(p.car) || !isCastId(p.character) || !Number.isInteger(p.paint) || p.paint<0 || p.paint>0xffffff ||
      typeof p.plate!=='string' || !/^OC[0-9]{4}$/.test(p.plate)) return false;
  // Only the game plate can be displayed. Never substitute a profile or display name.
  const clean=sanitise(p.plate);
  return !clean.blocked && clean.text===p.plate && mask(clean.text,10)===p.plate;
}
const fields=['seq','t','car','paint','character','plate','x','y','z','v','h','id','at'];
function read(value:unknown):value is Relay {
  if (!value || typeof value!=='object' || Object.keys(value).length!==fields.length ||
      !fields.every(k=>Object.prototype.hasOwnProperty.call(value,k))) return false;
  const p=value as Relay;
  return validID(p.id) && Number.isSafeInteger(p.seq) && p.seq>=0 && validAppearance(p) &&
    [p.at,p.t,p.x,p.y,p.z,p.h,p.v].every(Number.isFinite) && p.at>=0 && p.t>=0 &&
    Math.max(Math.abs(p.x),Math.abs(p.z))<=60000 && p.y>=-200 && p.y<=1500 &&
    Math.abs(p.h)<=Math.PI && p.v>=-38 && p.v<=151;
}

// Align the local monotonic clock to the test authority using a ping echo.
// The sender's own time origin is never used for positioning another car.
export class DriveClient {
  private clockOffset=0;
  private trip=Infinity;
  private tracks=new Map<string,Track>();
  private member?:Joined;
  private next=0;
  private seq=0;
  private generation=0;
  private readonly vehicle:Vehicle;
  constructor(vehicle:Vehicle) {
    if (!validAppearance(vehicle)) throw new TypeError('Unsupported appearance');
    const {car,paint,character,plate}=vehicle;
    this.vehicle={car,paint,character,plate};
  }
  // Omitting the code hosts a room. Only the authority admits a member.
  // The injected test adapter supplies identity and policy out of band.
  async join(request:(code?:string)=>Promise<Joined|{ok:false}>, mode:string, testEnabled=false, code?:string) {
    if (this.member || testEnabled!==true || mode!=='free' ||
        (code!==undefined && (typeof code!=='string' || !CODE.test(code)))) return false;
    const op=++this.generation;
    const reply=await request(code);
    if (op!==this.generation || !reply?.ok || reply.chat!==false || !validID(reply.id) ||
        typeof reply.code!=='string' || !CODE.test(reply.code) || (code!==undefined && code!==reply.code)) return false;
    this.member={ok:true,id:reply.id,code:reply.code,chat:false};
    return true;
  }
  get code() { return this.member?.code; }
  ping(sent:number, authority:number, received:number) {
    const rtt=received-sent;
    if (!this.member || ![sent,authority,received].every(Number.isFinite) || rtt<0 || rtt>1000) return;
    if (rtt<=this.trip) {
      this.trip=rtt;
      this.clockOffset=authority-(sent+received)*.5;
    }
  }
  // At most one snapshot, even when a throttled tab wakes up.
  send(now:number, pose:Motion):Snapshot|undefined {
    if (!this.member || !Number.isFinite(now) || now+1e-6<this.next) return;
    this.next=Math.max(now,this.next)+interval;
    const {x,y,z,h,v}=pose;
    if (![x,y,z,h,v].every(Number.isFinite)) return;
    return {seq:++this.seq,t:now,...this.vehicle,x,y,z,h:signed(h),v};
  }
  receive(value:unknown, now:number) {
    if (!this.member || !Number.isFinite(now) || !Number.isFinite(this.trip) || !read(value) || value.id===this.member.id) return false;
    const age=now+this.clockOffset-value.at;
    if (age< -50 || age>coast) return false;
    this.expire(now);
    const last=this.tracks.get(value.id)?.last;
    if (last ? (value.seq<=last.seq || value.at<=last.at || value.car!==last.car ||
        value.paint!==last.paint || value.character!==last.character || value.plate!==last.plate) : this.tracks.size>=7) return false;
    this.tracks.set(value.id,{previous:last,last:{...value},received:now});
    return true;
  }
  private expire(now:number) {
    for (const [id,t] of this.tracks) if (now-t.received>=timeout) this.leave(id);
  }
  sample(now:number):PeerPose[] {
    if (!this.member || !Number.isFinite(now)) return [];
    this.expire(now);
    const out:PeerPose[]=[];
    for (const {previous:a,last:b,received} of this.tracks.values()) {
      const {id,car,paint,plate,character}=b;
      // Server stamped the packet at ingress. Estimate that upstream leg
      // from half the ping, assuming comparable, symmetric peers. Blend the
      // two forecasts at the SAME instant, avoiding a full packet of lag.
      const age=now+this.clockOffset-b.at+this.trip*.5;
      const lead=Math.min(coast,Math.max(0,age));
      const dt=lead/1000;
      let x=b.x+Math.sin(b.h)*b.v*dt, z=b.z+Math.cos(b.h)*b.v*dt, y=b.y, h=b.h;
      if (a) {
        const gap=b.at-a.at;
        const climb=Math.max(-25,Math.min(25,(b.y-a.y)*1000/gap));
        y+=climb*dt;
        const blend=1-Math.min(1,Math.max(0,now-received)/interval);
        if (gap+lead<=coast && blend>0) {
          const prior=(gap+lead)/1000;
          x+=(a.x+Math.sin(a.h)*a.v*prior-x)*blend;
          z+=(a.z+Math.cos(a.h)*a.v*prior-z)*blend;
          h=signed(h+signed(a.h-h)*blend);
        }
      }
      out.push({x,y,z,h,v:b.v,id,car,paint,plate,character});
    }
    return out;
  }
  leave(id:string) { this.tracks.delete(id); }
  close() {
    this.generation++;
    this.member=undefined;
    this.tracks.clear();
    this.seq=this.next=this.clockOffset=0;
    this.trip=Infinity;
  }
}
