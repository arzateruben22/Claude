// Authority for the private Free Drive trial. A trusted socket adapter supplies
// account id, age band, social permission and block list. A snapshot never can.
import { identity, motion, validSnapshot, type Relay } from './protocol.ts';
import type { Roads } from './roads.ts';

export interface Principal {
  accountId:string;
  ageBand:'13-17'|'18+';
  social:boolean;
}
const CAP=8, MAX_ROOMS=32, MAX_ACCOUNTS=512;
const SILENT_MS=3000, RESERVE_MS=5*60_000, SOLO_MS=10*60_000;
const ALPHABET='BCDFGHJKLMNPQRSTVWXYZ23456789';
function makeCode() {
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes,b=>ALPHABET[b%ALPHABET.length]).join('');
}

interface Member {
  accountId:string;
  code:string;
  id:string;
  label:string;
  host:boolean;
  active:number;
  live:boolean;
  attempts:number[];
  refusals:number;
  lastReset:number;
  lastReport:number;
  balance:number;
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

  constructor(roads:RoadsForDrive, clock=()=>performance.now()) {
    this.roads=roads;
    this.clock=clock;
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
      this.rooms.set(code,{owner:accountId,seats:new Set(),banned:new Set(),blocks:new Map(),soloSince:now});
    }
    const room=typeof code==='string' && code.length===6 && this.rooms.get(code);
    if (!room || room.banned.has(accountId)) return fail('code');
    if (!old && room.seats.size>=CAP) return fail('full');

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
      user={accountId, code, id:crypto.randomUUID(), label:'Driver '+seat, host:accountId===room.owner,
        active:now,live:true,attempts:[],refusals:0,lastReset:-Infinity,lastReport:-Infinity,balance:0};
      this.players.set(accountId,user);
      room.seats.add(user);
    } else {
      // Keep the seat and permissions, rotate the ephemeral relay id. A
      // rapid reconnect must not buy another free starting position.
      user.id=crypto.randomUUID();
      if (now-user.active>=SILENT_MS) {
        user.last=undefined; user.balance=0; user.refusals=0; user.airborneAt=undefined;
      } else if (user.last) {
        user.last={...user.last,id:user.id};
        user.restarting=true;
      }
      user.active=now;
      user.live=true;
    }
    if (others.some(s=>s!==user && s.live)) room.soloSince=now;
    this.rememberBlocks(room,accountId,blocked);
    return {ok:true as const, code, id:user.id, label:user.label,host:user.host,chat:false as const};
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
    // Sliding second, before parsing the pose or looking up the road. Cap the
    // queue itself so a flood cannot create unbounded accounting overhead.
    const attempts=user.attempts;
    while (attempts.length && now-attempts[0]>=1000) attempts.shift();
    if (attempts.length>=15) return reject('rate');
    attempts.push(now);
    if (!validSnapshot(value)) return reject('packet');
    const packet=Object.freeze({...value,id:user.id,label:user.label,at:now});
    // A new socket starts numbering again. Retain the trusted physical
    // anchor and previous valid sequence on corrections until it succeeds.
    const previous=user.restarting && user.last ? {...user.last,seq:-1,t:-1} : user.last;
    let balance=0;
    if (reset) {
      const bad=identity(previous,packet);
      if (bad) return reject(bad);
      if (now-user.lastReset<3000) return reject('rate');
      // A client cannot grant itself a warp. Only a valid recenter or a
      // terminal-to-on-ramp pair from the authority's bake can restart.
      if (!user.last || packet.lift!==0 || packet.v<0 || packet.v>25 ||
          !this.roads.covers(packet) || !this.roads.reset?.(user.last,packet)) return reject('reset');
      user.lastReset=now;
    } else {
      const result=motion(previous,packet,now,user.balance);
      if (typeof result==='string') return reject(result);
      if (!this.roads.covers(packet) || (user.last && !this.roads.permits(user.last,packet))) return reject('road');
      balance=result;
    }
    // Never treat a sustained airborne position as a road. The longest
    // legitimate hop is 2.5 s plus a tick for uneven delivery.
    if (packet.lift>0) {
      user.airborneAt??=now;
      if (now-user.airborneAt>2600) return reject('lift');
    } else user.airborneAt=undefined;
    user.active=now;
    user.restarting=false;
    user.refusals=0;
    user.balance=balance;
    user.last=packet;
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
    const now=this.clock();
    if (now-pair.actor.lastReport<10_000) return fail('rate');
    pair.actor.lastReport=now;
    return {ok:true as const,id,accountId:pair.target.accountId};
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

  leave(accountId:string) {
    const member=this.players.get(accountId);
    if (!member) return;
    // Explicit exit frees the seat. Do not allow it to reset a motion check.
    const resume=member.active+SILENT_MS;
    if (member.last && resume>this.clock()) {
      this.attempts.get(accountId)!.resume=resume;
    }
    this.players.delete(accountId);
    const room=this.rooms.get(member.code)!;
    room.seats.delete(member);
    if (!room.seats.size) this.rooms.delete(member.code);
    return member.id;
  }

  sweep() {
    const now=this.clock(), gone:string[]=[];
    for (const [account,member] of this.players) {
      const silent=now-member.active;
      if (member.live && silent>=SILENT_MS) gone.push(this.disconnect(account)!);
      if (silent>=SILENT_MS) member.last=undefined;
      if (silent>RESERVE_MS) this.leave(account);
    }
    for (const room of this.rooms.values()) {
      const live=[...room.seats].filter(s=>s.live).length;
      if (live>=2) room.soloSince=now;
      // A backgrounded phone keeps its full reservation, even if it went
      // quiet just before the solo deadline. A silent seat expires above.
      if (live && now-room.soloSince>=SOLO_MS) {
        for (const m of room.seats) {
          if (m.live) gone.push(m.id);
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
