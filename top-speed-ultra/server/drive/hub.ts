// The rules of a private Free Drive room: who may sit in it, what a car may claim, who sees whom, when it ends. Online,
// each room's own object holds one of these with that one room in it (server/rooms/src/drive.ts); the total across rooms
// is the directory's (directory.ts). A trusted socket adapter supplies account id, age band, social permission and block
// list. A snapshot never can.
import { BANK_SECONDS, NOTHING, identity, motion, validSnapshot, type Budget, type Relay, type Tune } from './protocol.ts';
import type { Roads } from './roads.ts';

export interface Principal {
  accountId:string;
  ageBand:'13-17'|'18+';
  social:boolean;
}
export const SEATS=8;
const MAX_ROOMS=32, MAX_ACCOUNTS=512;
const DAY_MS=86_400_000;
const SILENT_MS=3000, SOLO_MS=10*60_000;
const SHOVE_MS=5000; // another car can shove this one so often, and no oftener
const IDLE_M=10; // a car that has not moved this far is parked
export const RESERVE_MS=5*60_000; // how long a dropped driver's seat waits
const ALPHABET='BCDFGHJKLMNPQRSTVWXYZ23456789';
export const CODE=/^[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}$/;
export function makeCode() {
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes,b=>ALPHABET[b%ALPHABET.length]).join('');
}

/** So many messages in any second. A phone line that was held up lets go of everything it kept at once, so each tenth of a
 *  second a message is overdue lets one more through later (three seconds' worth at most), as long as the last eight seconds together
 *  stay within the same rate. So nobody can send more over time this way, and ten a second always fit. */
export class Meter {
  private times:number[]=[];
  private owed=0;
  private last:number;
  private max:number;
  constructor(max:number,now:number) { this.max=max; this.last=now; }
  take(now:number) {
    const gap=now-this.last, {times,max}=this;
    this.last=now;
    if (gap>120) this.owed=Math.min(SILENT_MS/100,this.owed+gap/100-1);
    while (times.length && now-times[0]>=8000) times.shift();
    if (times.length>=max && now-times[times.length-max]<1000) {
      if (this.owed<1 || times.length>=8*max) return false;
      this.owed--;
    }
    times.push(now);
    return true;
  }
}

interface Member {
  accountId:string;
  code:string;
  id:string;
  label:string;
  host:boolean;
  active:number;
  // Where the car was when it last got anywhere, and when.
  parked:{x:number;z:number;since:number};
  live:boolean;
  meter:Meter;
  refusals:number;
  lastReset:number;
  budget:Budget;
  lastShove:number;
  // The quickest message so far, phone clock to server clock in ms, and the time given for slower ones before it, s.
  quickest:number;
  given:number;
  last?:Relay;
  airborneAt?:number;
  restarting?:boolean;
}
interface Room {
  owner:string;
  soloSince:number;
  seats:Set<Member>;
  banned:Set<string>;
  blocks:Map<string,Set<string>>;
  // Who reported whom, and when. It belongs to the room, not the seat: leaving and coming back is no fresh start.
  reports:Map<string,{at:number;targets:Map<string,number>}>;
}
/** a room as its object keeps it through a restart: seats, removals and blocks, never a position or a sign-in */
export interface SavedRoom {
  code:string; owner:string; banned:string[]; blocks:[string,string[]][]; seats:{accountId:string;label:string}[];
  reports?:[string,number,[string,number][]][];
  /** when the last driver dropped out; 0 while somebody is driving */
  asleep:number;
}
export interface HubOptions {
  /** 'race' puts the paid cars on their race tune, so nobody paid to be faster. 'unleashed' allows their Free Drive tune */
  tune?:Tune;
  /** a car that stays put this long is dropped back to solo */
  idleMs?:number;
}
interface Failure {ok:false;reason:string;correction?:Relay;disconnect?:true}
const fail=(reason:string):Failure=>({ok:false,reason});
type RoadsForDrive=Pick<Roads,'covers'|'permits'> & Partial<Pick<Roads,'reset'>>;

export class DriveHub {
  private enabled=false;
  private rooms=new Map<string,Room>();
  private players=new Map<string,Member>();
  private attempts=new Map<string,{since:number;count:number;resume:number}>();
  private roads:RoadsForDrive;
  private clock:()=>number;
  readonly tune:Tune;
  private idleMs:number;
  /** why the last sweep ended each driver it returned: 'silent' keeps the seat, 'idle' and 'solo' give it up */
  readonly ended=new Map<string,'silent'|'idle'|'solo'>();

  constructor(roads:RoadsForDrive, clock=()=>performance.now(), {tune='race',idleMs=10*60_000}:HubOptions={}) {
    this.roads=roads;
    this.clock=clock;
    this.tune=tune;
    this.idleMs=idleMs;
  }

  setEnabled(on:boolean) {
    this.enabled=on===true;
    if (!this.enabled) {
      this.players.clear();
      this.rooms.clear();
      this.attempts.clear();
    }
  }

  get hasRooms() { return this.rooms.size>0; }
  get accounts() { return [...this.players.keys()]; }
  get live() { let n=0; for (const p of this.players.values()) if (p.live) n++; return n; }

  /** the directory chose this code and its host */
  open(code:string,owner:string) {
    if (this.enabled && !this.rooms.has(code)) this.rooms.set(code,this.newRoom(owner));
  }
  private newRoom(owner:string):Room {
    return {owner,seats:new Set(),banned:new Set(),blocks:new Map(),reports:new Map(),soloSince:this.clock()};
  }
  save(code:string):SavedRoom|undefined {
    const room=this.rooms.get(code);
    return room && {code,owner:room.owner,banned:[...room.banned],blocks:[...room.blocks].map(([id,set])=>[id,[...set]]),
      seats:[...room.seats].map(({accountId,label})=>({accountId,label})),
      reports:[...room.reports].map(([id,{at,targets}])=>[id,at,[...targets]]),
      asleep:this.live?0:Math.max(0,...[...room.seats].map(s=>s.active))};
  }
  /** after a restart: every seat waits for its driver, from the moment the room fell asleep, or from now if it was cut
   *  off with somebody driving */
  restore(saved:SavedRoom) {
    this.open(saved.code,saved.owner);
    const room=this.rooms.get(saved.code);
    if (!room || room.seats.size) return;
    for (const id of saved.banned) room.banned.add(id);
    for (const [id,others] of saved.blocks) room.blocks.set(id,new Set(others));
    for (const [id,at,targets] of saved.reports??[]) room.reports.set(id,{at,targets:new Map(targets)});
    for (const {accountId,label} of saved.seats) {
      const seat=this.newSeat(accountId,saved.code,label,accountId===room.owner);
      seat.live=false;
      seat.active=saved.asleep||seat.active;
      this.players.set(accountId,seat);
      room.seats.add(seat);
    }
  }
  private newSeat(accountId:string,code:string,label:string,host:boolean):Member {
    const now=this.clock();
    return {accountId,code,id:crypto.randomUUID(),label,host,active:now,parked:{x:NaN,z:NaN,since:now},live:true,
      meter:new Meter(15,now),refusals:0,lastReset:-Infinity,budget:NOTHING,lastShove:-Infinity,quickest:Infinity,given:0};
  }

  join(principal:Principal, code?:string, blocked:readonly string[]=[]) {
    if (!this.enabled) return fail('disabled');
    if (!principal || !['13-17','18+'].includes(principal.ageBand) || principal.social!==true ||
        typeof principal.accountId!=='string' || !/^[A-Za-z0-9_-]{1,64}$/.test(principal.accountId)) return fail('policy');
    const {accountId}=principal, now=this.clock();
    this.sweep();
    // Count unsuccessful code guesses and refused reconnects too.
    let counter=this.attempts.get(accountId);
    if (!counter) {
      if (this.attempts.size>=MAX_ACCOUNTS) return fail('busy');
      counter={since:now,count:0,resume:0};
      this.attempts.set(accountId,counter);
    }
    if (now<counter.resume || ++counter.count>5) return fail('rate');
    const old=this.players.get(accountId);
    if (old && (old.live || old.code!==code)) return fail('joined');
    if (code===undefined) {
      if (this.rooms.size>=MAX_ROOMS) return fail('busy');
      do { code=makeCode(); } while (this.rooms.has(code));
      this.rooms.set(code,this.newRoom(accountId));
    }
    const room=typeof code==='string' && code.length===6 && this.rooms.get(code);
    if (!room || room.banned.has(accountId)) return fail('code');
    if (!old && room.seats.size>=SEATS) return fail('full');

    // A reserved room with nobody driving does not spend its solo time.
    // Count from the last accepted pose, even if a delayed sweep just
    // noticed the silence. Reconnecting never grants ten fresh minutes.
    const others=[...room.seats];
    if (others.length && !others.some(s=>s.live)) {
      const silentSince=Math.max(room.soloSince,...others.map(s=>s.active));
      room.soloSince+=Math.max(0,now-silentSince);
    }
    let user=old;
    if (!user) {
      const labels=new Set([...room.seats].map(s=>s.label));
      let seat=1;
      while (labels.has('Driver '+seat)) seat++;
      user=this.newSeat(accountId,code!,'Driver '+seat,accountId===room.owner);
      this.players.set(accountId,user);
      room.seats.add(user);
    } else {
      // Keep the seat and permissions, rotate the ephemeral relay id. A
      // rapid reconnect must not buy another free starting position.
      user.id=crypto.randomUUID();
      if (now-user.active>=SILENT_MS) {
        user.last=undefined; user.budget=NOTHING; user.given=0; user.refusals=0; user.airborneAt=undefined;
      } else if (user.last) {
        user.last={...user.last,id:user.id};
        user.restarting=true;
      }
      user.active=now;
      user.parked={x:NaN,z:NaN,since:now};
      user.live=true;
    }
    if (others.some(s=>s!==user && s.live)) room.soloSince=now;
    this.rememberBlocks(room,accountId,blocked);
    return {ok:true as const, code, id:user.id, label:user.label,host:user.host,chat:false as const,tune:this.tune};
  }

  private rememberBlocks(room:Room,accountId:string,ids:readonly string[]) {
    if (!ids.length) return;
    let set=room.blocks.get(accountId);
    if (!set) room.blocks.set(accountId,set=new Set());
    for (const id of ids) set.add(id);
  }

  // This lookup is only for server-side socket ownership and persistence.
  peer(id:string) {
    for (const user of this.players.values()) {
      if (user.id===id) {
        const {accountId,code,label,host,live}=user;
        return {id,accountId,code,label,host,live};
      }
    }
  }
  peers(accountId:string) {
    const user=this.players.get(accountId);
    if (!user?.live) return [];
    const room=this.rooms.get(user.code)!;
    return [...room.seats].filter(v=>v!==user && v.live &&
      !room.blocks.get(accountId)?.has(v.accountId) && !room.blocks.get(v.accountId)?.has(accountId))
      .map(({id,label,host})=>({id,label,host}));
  }

  submit(accountId:string, value:unknown) {
    return this.position(accountId,value,false);
  }
  reset(accountId:string, value:unknown) {
    return this.position(accountId,value,true);
  }
  private position(accountId:string, value:unknown, reset:boolean) {
    if (!this.enabled) return fail('disabled');
    const user=this.players.get(accountId), now=this.clock();
    if (!user?.live || now-user.active>=SILENT_MS) return fail('session');
    const reject=(reason:string):Failure=>{
      const result=fail(reason);
      if (user.last) result.correction=user.last;
      if (++user.refusals>=5) {
        this.disconnect(accountId);
        result.disconnect=true;
      }
      return result;
    };
    // Counted before parsing the pose or looking up the road.
    if (!user.meter.take(now)) return reject('rate');
    if (!validSnapshot(value,this.tune)) return reject('packet');
    const packet=Object.freeze({...value,id:user.id,label:user.label,at:now});
    // A new socket starts numbering again. Retain the trusted physical
    // anchor and previous valid sequence on corrections until it succeeds.
    const previous=user.restarting && user.last ? {...user.last,seq:-1,t:-1} : user.last;
    let budget=NOTHING, late=0, shoved=false;
    if (reset) {
      const bad=identity(previous,packet,this.tune);
      if (bad) return reject(bad);
      if (now-user.lastReset<3000) return reject('rate');
      // A client cannot grant itself a warp. Only a valid recenter or a
      // terminal-to-on-ramp pair from the authority's bake can restart.
      if (!user.last || packet.lift!==0 || packet.v<0 || packet.v>25 ||
          !this.roads.covers(packet) || !this.roads.reset?.(user.last,packet)) return reject('reset');
      user.lastReset=now;
    } else {
      // Two messages' own times show when the earlier one was held up on its way: a drive that starts on a bad line. The
      // phone's clock is only a claim, so all of it together never comes to more than the time a car may have in hand.
      if (previous && !user.restarting) late=Math.min(BANK_SECONDS-user.given,Math.max(0,user.quickest-now+packet.t)/1000);
      let result=motion(previous,packet,now,user.budget,this.tune,late);
      if (result==='speed' && now-user.lastShove>=SHOVE_MS) {
        result=motion(previous,packet,now,user.budget,this.tune,late,true);
        shoved=typeof result!=='string';
      }
      if (typeof result==='string') return reject(result);
      if (!this.roads.covers(packet) || (user.last && !this.roads.permits(user.last,packet))) return reject('road');
      budget=result;
    }
    // Never treat a sustained airborne position as a road. The longest
    // legitimate hop is 2.5 s plus a tick for uneven delivery.
    if (packet.lift>0) {
      user.airborneAt??=now;
      if (now-user.airborneAt>2600) return reject('lift');
    } else user.airborneAt=undefined;
    user.active=now;
    user.quickest=Math.min(user.restarting||!user.last ? Infinity : user.quickest,now-packet.t);
    user.given+=late;
    user.restarting=false;
    user.refusals=0;
    user.budget=budget;
    if (shoved) user.lastShove=now;
    user.last=packet;
    if (!(Math.hypot(packet.x-user.parked.x,packet.z-user.parked.z)<IDLE_M)) user.parked={x:packet.x,z:packet.z,since:now};
    const recipients=this.peers(accountId).map(v=>v.id);
    return {ok:true as const,packet,recipients};
  }

  // Moderation resolves an ephemeral id only in the actor's own room. This
  // result contains a server-only id for the trusted block/report writer.
  private pair(accountId:string,id:string) {
    const actor=this.players.get(accountId);
    if (!actor?.live) return;
    const room=this.rooms.get(actor.code)!;
    const target=[...room.seats].find(u=>u.id===id && u!==actor);
    if (target) return {actor,room,target};
  }
  block(accountId:string,id:string) {
    const pair=this.pair(accountId,id);
    if (!pair) return fail('peer');
    const target=pair.target.accountId;
    this.rememberBlocks(pair.room,accountId,[target]);
    return {ok:true as const,id,accountId:target};
  }
  report(accountId:string,id:string,why:string) {
    const pair=this.pair(accountId,id);
    if (!pair) return fail('peer');
    if (!['abuse','cheating','other'].includes(why)) return fail('reason');
    const now=this.clock(), target=pair.target.accountId, {reports}=pair.room;
    const mine=reports.get(accountId) ?? {at:-Infinity,targets:new Map<string,number>()};
    if (now-mine.at<10_000) return fail('rate');
    if (now-(mine.targets.get(target)??-Infinity)<DAY_MS) return fail('reported');
    mine.at=now;
    mine.targets.set(target,now);
    reports.set(accountId,mine);
    return {ok:true as const,id,accountId:target};
  }
  /** it could not be written down: the same report may be tried again, after the ten seconds */
  unreported(accountId:string,target:string,code:string) { this.rooms.get(code)?.reports.get(accountId)?.targets.delete(target); }
  /** the accounts this room's host put out */
  removed(code:string) { return [...this.rooms.get(code)?.banned??[]]; }
  /** blocks made elsewhere since these people joined */
  blocked(code:string,pairs:readonly {blocker:string;blocked:string}[]) {
    const room=this.rooms.get(code);
    if (room) for (const p of pairs) this.rememberBlocks(room,p.blocker,[p.blocked]);
  }
  remove(accountId:string,id:string) {
    const pair=this.pair(accountId,id);
    if (!pair) return fail('peer');
    if (!pair.actor.host) return fail('host');
    const target=pair.target.accountId;
    pair.room.banned.add(target);
    this.leave(target);
    return {ok:true as const,id,accountId:target};
  }

  // A dropped socket hides its ghost but retains the seat for five minutes.
  disconnect(accountId:string) {
    const member=this.players.get(accountId);
    if (!member?.live) return;
    member.live=false;
    return member.id;
  }

  // Keep an account out until a time: a fresh start is never a way round a motion check or a flood limit.
  private hold(accountId:string,until:number) {
    let counter=this.attempts.get(accountId);
    if (!counter) this.attempts.set(accountId,counter={since:this.clock(),count:0,resume:0});
    counter.resume=Math.max(counter.resume,until);
  }
  /** a socket that flooded the room loses its place for a minute; its seat waits like any other dropped one */
  flood(accountId:string) {
    this.disconnect(accountId);
    this.hold(accountId,this.clock()+60_000);
  }
  /** the account wants a seat in another room: only a seat nobody is driving can be given up */
  giveUp(accountId:string) {
    if (this.players.get(accountId)?.live) return false;
    this.leave(accountId);
    return true;
  }

  leave(accountId:string) {
    const member=this.players.get(accountId);
    if (!member) return;
    // Explicit exit frees the seat. Do not allow it to reset a motion check.
    const resume=member.active+SILENT_MS;
    if (member.last && resume>this.clock()) this.hold(accountId,resume);
    this.players.delete(accountId);
    const room=this.rooms.get(member.code)!;
    room.seats.delete(member);
    if (!room.seats.size) this.rooms.delete(member.code);
    return member.id;
  }

  sweep() {
    const now=this.clock(), gone:string[]=[];
    this.ended.clear();
    const end=(id:string,why:'silent'|'idle'|'solo')=>{ gone.push(id); this.ended.set(id,why); };
    for (const [account,member] of this.players) {
      const silent=now-member.active;
      if (member.live && silent>=SILENT_MS) end(this.disconnect(account)!,'silent');
      if (silent>=SILENT_MS) member.last=undefined;
      if (member.live && now-member.parked.since>=this.idleMs) {
        end(member.id,'idle');
        this.leave(account);
      } else if (silent>RESERVE_MS) this.leave(account);
    }
    for (const room of this.rooms.values()) {
      const live=[...room.seats].filter(s=>s.live).length;
      if (live>=2) room.soloSince=now;
      // A backgrounded phone keeps its full reservation, even if it went
      // quiet just before the solo deadline. A silent seat expires above.
      if (live && now-room.soloSince>=SOLO_MS) {
        for (const m of room.seats) {
          if (m.live) end(m.id,'solo');
          this.leave(m.accountId);
        }
      }
    }
    for (const [account,attempt] of this.attempts) {
      if (now-attempt.since<15000 || now<attempt.resume) continue;
      if (this.players.has(account)) { attempt.since=now; attempt.count=0; }
      else this.attempts.delete(account);
    }
    return gone;
  }
}
