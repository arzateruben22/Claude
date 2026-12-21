// In-process test authority. No listener, live transport or persistent data.
// A trusted adapter supplies the authenticated account and policy (ULTRA_OFF
// social included). No value in a client's message may supply that identity.
import { motion, validSnapshot, type Relay } from './protocol.ts';
import type { Roads } from './roads.ts';

export interface Principal {
  accountId:string;
  ageBand:'13-17'|'18+';
  social:boolean;
}
const CAP=8, TICK_MS=100, TIMEOUT_MS=3000;
const ALPHABET='BCDFGHJKLMNPQRSTVWXYZ23456789';
function makeCode() {
  const bytes=crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes,b=>ALPHABET[b%ALPHABET.length]).join('');
}
interface Member {
  code:string;
  id:string;
  active:number;
  next:number;
  excess:number;
  last?:Relay;
}
const fail=(reason:string)=>({ok:false as const,reason});

export class DriveHub {
  private enabled=false;
  private rooms=new Map<string,Set<string>>();
  private players=new Map<string,Member>();
  private attempts=new Map<string,{since:number;count:number;resume:number}>();
  private roads:Pick<Roads,'covers'|'permits'>;
  private clock:()=>number;

  constructor(roads:Pick<Roads,'covers'|'permits'>, clock=()=>performance.now()) {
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

  join(principal:Principal, code?:string) {
    if (!this.enabled) return fail('disabled');
    if (!principal || !['13-17','18+'].includes(principal.ageBand) || principal.social!==true ||
        typeof principal.accountId!=='string' || !/^[A-Za-z0-9_-]{1,64}$/.test(principal.accountId)) return fail('policy');
    const {accountId}=principal, now=this.clock();
    this.sweep();
    if (this.players.has(accountId)) return fail('joined');
    // Count unsuccessful code guesses too. Bound both lookups and active rooms.
    let counter=this.attempts.get(accountId);
    if (!counter) {
      if (this.attempts.size>=512) return fail('busy');
      counter={since:now,count:0,resume:0};
      this.attempts.set(accountId,counter);
    }
    if (now<counter.resume || ++counter.count>5) return fail('rate');
    if (code===undefined) {
      if (this.rooms.size>=32) return fail('busy');
      do { code=makeCode(); } while (this.rooms.has(code));
      this.rooms.set(code,new Set());
    }
    const room=typeof code==='string' && code.length===6 && this.rooms.get(code);
    if (!room) return fail('code');
    if (room.size>=CAP) return fail('full');
    const id=crypto.randomUUID();
    room.add(id);
    this.players.set(accountId,{code,id,active:now,next:now,excess:0});
    return {ok:true as const, code, id, chat:false as const};
  }

  submit(accountId:string, value:unknown) {
    if (!this.enabled) return fail('disabled');
    const user=this.players.get(accountId), now=this.clock();
    if (!user || now-user.active>=TIMEOUT_MS) {
      this.leave(accountId);
      return fail('session');
    }
    // Meter attempts before validation or road lookup. The tiny epsilon
    // tolerates floating-point frame clocks at a 100 ms boundary.
    if (now+1e-6<user.next) return fail('rate');
    user.next=Math.max(now,user.next)+TICK_MS;
    if (!validSnapshot(value)) return fail('packet');
    const excess=motion(user.last,value,now,user.excess);
    if (typeof excess==='string') return fail(excess);
    if (!this.roads.covers(value) || (user.last && !this.roads.permits(user.last,value))) return fail('road');
    const packet=Object.freeze({...value, id:user.id, at:now});
    user.active=now;
    user.excess=excess;
    user.last=packet;
    const recipients=[...this.rooms.get(user.code)!].filter(id=>id!==user.id);
    return {ok:true as const,packet,recipients};
  }

  leave(accountId:string) {
    const member=this.players.get(accountId);
    if (!member) return;
    // A new peer id must not let a client discard a motion or rate check.
    // Do not retain the pose after leave. Wait out its normal expiry instead.
    const resume=Math.max(member.next,member.last ? member.active+TIMEOUT_MS : 0);
    if (resume>this.clock()) {
      const counter=this.attempts.get(accountId) ?? {since:this.clock(),count:0,resume:0};
      counter.resume=resume;
      this.attempts.set(accountId,counter);
    }
    this.players.delete(accountId);
    const room=this.rooms.get(member.code)!;
    room.delete(member.id);
    if (!room.size) this.rooms.delete(member.code);
    return member.id;
  }

  // The adapter calls this on its server tick and drops the returned peer ids.
  sweep() {
    const now=this.clock(), gone:string[]=[];
    for (const [account,member] of this.players) {
      if (now-member.active>=TIMEOUT_MS) gone.push(this.leave(account)!);
    }
    for (const [account,attempt] of this.attempts) {
      if (now-attempt.since>=15000 && now>=attempt.resume) this.attempts.delete(account);
    }
    return gone;
  }
}
