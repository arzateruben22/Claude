// Private test fixture only. Nothing imports this from a menu or a solo frame.
// No account, handle, editable string, chat or voice fields on the wire.
import { mask, sanitise } from '../filter';
import { isCastId } from '../../onfoot/cast';
import { CAR_LIMITS, type Tune } from '../driveLimits';

export type Vehicle = { car:string; paint:number; plate:string; character:string };
export type Motion = { x:number; y:number; z:number; h:number; travel:number; v:number; lift:number };
export type PeerPose = Motion & Vehicle & { id:string; label:string };
export type Snapshot = Vehicle & Motion & { seq:number; t:number };
export type Relay = Snapshot & { id:string; label:string; at:number };
const CODE=/^[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}$/;
export type Joined = { ok:true; id:string; label:string; host:boolean; code:string; chat:false; tune:Tune };
export type Admission = (code?:string)=>Promise<Joined|{ok:false}>;
const seat=(label:unknown):label is string=>typeof label==='string' && /^Driver [1-8]$/.test(label);
type Track = { last:Relay; previous?:Relay; received:number };
const interval=100, timeout=3000, coast=450;
const signed=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const validID=(v:unknown):v is string=>typeof v==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
function validAppearance(p:Vehicle) {
  if (!Object.prototype.hasOwnProperty.call(CAR_LIMITS,p.car) || !isCastId(p.character) || !Number.isInteger(p.paint) || p.paint<0 || p.paint>0xffffff ||
      typeof p.plate!=='string' || !/^OC[0-9]{4}$/.test(p.plate)) return false;
  // Only the game plate can be displayed. Never substitute a profile or display name.
  const clean=sanitise(p.plate);
  return !clean.blocked && clean.text===p.plate && mask(clean.text,10)===p.plate;
}
const fields=['seq','t','car','paint','character','plate','x','y','z','v','h','travel','lift','id','label','at'];
function read(value:unknown,tune:Tune):value is Relay {
  if (!value || typeof value!=='object' || Object.keys(value).length!==fields.length ||
      !fields.every(k=>Object.prototype.hasOwnProperty.call(value,k))) return false;
  const p=value as Relay;
  return validID(p.id) && seat(p.label) && Number.isSafeInteger(p.seq) && p.seq>=0 && validAppearance(p) &&
    [p.at,p.t,p.x,p.y,p.z,p.h,p.travel,p.v,p.lift].every(Number.isFinite) && p.at>=0 && p.t>=0 &&
    Math.max(Math.abs(p.x),Math.abs(p.z))<=60000 && p.y>=-200 && p.y<=1500 &&
    Math.abs(p.h)<=Math.PI && Math.abs(p.travel)<=Math.PI && p.v>=-38 && p.v<=CAR_LIMITS[p.car].top[tune]*1.1 &&
    p.lift>=0 && p.lift<=CAR_LIMITS[p.car].lift[tune];
}

// Align the local monotonic clock to the test authority using a ping echo.
// The sender's own time origin is never used for positioning another car.
export class DriveClient {
  private clockOffset=0;
  private trip=Infinity;
  private tracks=new Map<string,Track>();
  private member?:Joined;
  private anchor?:Relay;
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
  async join(request:Admission, mode:string, testEnabled=false, code?:string) {
    if (this.member || testEnabled!==true || mode!=='free' ||
        (code!==undefined && (typeof code!=='string' || !CODE.test(code)))) return false;
    const op=++this.generation;
    const reply=await request(code);
    if (op!==this.generation || !reply?.ok || reply.chat!==false || !validID(reply.id) || !seat(reply.label) || typeof reply.host!=='boolean' ||
        (reply.tune!=='race' && reply.tune!=='unleashed') ||
        typeof reply.code!=='string' || !CODE.test(reply.code) || (code!==undefined && code!==reply.code)) return false;
    this.member={ok:true,id:reply.id,label:reply.label,host:reply.host,code:reply.code,chat:false,tune:reply.tune};
    return true;
  }
  get code() { return this.member?.code; }
  get tune() { return this.member?.tune; }
  get host() { return this.member?.host===true; }
  get correction() { return this.anchor; }
  // Ignore a refused update. Keep a trusted anchor for diagnosis and reset,
  // never write an incoming pose into the local driving simulation.
  refused(correction:unknown, disconnect:boolean) {
    if (disconnect) this.close();
    else if (this.member && read(correction,this.member.tune) && correction.id===this.member.id &&
      correction.label===this.member.label) this.anchor={...correction};
  }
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
    const {x,y,z,h,travel,v,lift}=pose;
    if (![x,y,z,h,travel,v,lift].every(Number.isFinite)) return;
    return {seq:++this.seq,t:now,...this.vehicle,x,y,z,h:signed(h),travel:signed(travel),v,lift};
  }
  receive(value:unknown, now:number, reset=false) {
    if (!this.member || !Number.isFinite(now) || !Number.isFinite(this.trip) || !read(value,this.member.tune) || value.id===this.member.id || value.label===this.member.label) return false;
    const age=now+this.clockOffset-value.at;
    if (age< -50 || age>coast) return false;
    this.expire(now);
    const last=this.tracks.get(value.id)?.last;
    if (last ? (value.seq<=last.seq || value.t<=last.t || value.at<last.at || value.label!==last.label || value.car!==last.car ||
        value.paint!==last.paint || value.character!==last.character || value.plate!==last.plate) : this.tracks.size>=7) return false;
    if (!last && [...this.tracks.values()].some(t=>t.last.label===value.label)) return false;
    this.tracks.set(value.id,{previous:reset?undefined:last,last:{...value},received:now});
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
      const {id,label,car,paint,plate,character}=b;
      // Server stamped the packet at ingress. Estimate that upstream leg
      // from half the ping, assuming comparable, symmetric peers. Blend the
      // two forecasts at the SAME instant, avoiding a full packet of lag.
      const age=now+this.clockOffset-b.at+this.trip*.5;
      const lead=Math.min(coast,Math.max(0,age));
      const dt=lead/1000;
      let x=b.x+Math.sin(b.travel)*b.v*dt, z=b.z+Math.cos(b.travel)*b.v*dt, y=b.y, h=b.h;
      if (a) {
        const gap=b.at-a.at;
        // Use signed velocity in the travel direction, independently of body
        // yaw. Estimate banked turns only from plausible physics intervals.
        const span=(b.t-a.t)/1000;
        const yaw=span>=.05 && span<=.35 ? signed(b.travel-a.travel)/span : 0;
        if (Math.abs(yaw)<1.5 && Math.abs(yaw)>.001) {
          const end=b.travel+yaw*dt;
          x=b.x+b.v*(Math.cos(b.travel)-Math.cos(end))/yaw;
          z=b.z+b.v*(Math.sin(end)-Math.sin(b.travel))/yaw;
        }
        const climb=Math.max(-25,Math.min(25,(b.y-a.y)/Math.max(.05,span)));
        y+=climb*dt;
        const blend=1-Math.min(1,Math.max(0,now-received)/interval);
        if (gap+lead<=coast && blend>0) {
          const prior=(gap+lead)/1000;
          x+=(a.x+Math.sin(a.travel)*a.v*prior-x)*blend;
          z+=(a.z+Math.cos(a.travel)*a.v*prior-z)*blend;
          h=signed(h+signed(a.h-h)*blend);
        }
      }
      out.push({x,y,z,h,travel:b.travel,v:b.v,lift:b.lift,id,label,car,paint,plate,character});
    }
    return out;
  }
  leave(id:string) { this.tracks.delete(id); }
  close() {
    this.generation++;
    this.member=undefined;
    this.anchor=undefined;
    this.tracks.clear();
    this.seq=this.next=this.clockOffset=0;
    this.trip=Infinity;
  }
}
