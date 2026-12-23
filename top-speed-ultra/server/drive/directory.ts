// The one place that knows who is online anywhere: one seat per account, the total against the ceiling, which invite
// codes are open, and the counts the owner sees. It never carries a position. A player reaches it twice, joining; a room
// reaches it when somebody comes or goes and every BEAT_S seconds, always with its whole list, so a lost message mends
// itself. A room that stops reporting loses its lease, and its seats with it: a crashed room cannot leak any.
// Everything here answers from memory without waiting for anything. Its object (server/rooms/src/directory.ts) does the
// storage and the timers.
import { CODE, SEATS, RESERVE_MS, makeCode } from './hub.ts';
import { BEAT_S, MONTH_DAYS, monthCost, planned, type Usage } from './cost.ts';

/** the ceiling the load tests have covered. A bigger ONLINE_CAP counts as this until they cover more */
export const TESTED_CAP=1000;
export const DEFAULT_CAP=128;
/** 128 when unset. A setting that is not a whole number admits nobody: a typing slip must not open the doors */
export function capOf(setting?:string) {
  if (setting===undefined || setting.trim()==='') return DEFAULT_CAP;
  return /^\d{1,6}$/.test(setting.trim()) ? Math.min(TESTED_CAP,Number(setting)) : 0;
}

export const TICKET_MS=60_000;
/** four missed reports */
export const LEASE_MS=(4*BEAT_S+15)*1000;
const LEASE_MAX=RESERVE_MS+LEASE_MS;            // a sleeping room, waiting for its drivers to come back
const TRY_MS=60_000, TRIES=6, BURST_MS=15_000, BURST=5, OPEN_MS=10*60_000, OPENS=4, MAX_TRIERS=20_000;
/** a claimed ticket's seat waits this long for its room: longer than the account service may take to answer twice (store.ts) */
export const CLAIM_MS=30_000;
/** tickets one account may take in ten minutes without ever using one. A seat held for nobody is a friend's seat */
const UNUSED=5;
const KEEP_DAYS=35;

interface Seat { code:string; until:number }    // until: when an unused ticket's seat lapses; 0 once the room has the driver
interface Room { owner:string; seats:Set<string>; lease:number; live:number; removed:Set<string>; asleep:boolean }
interface Tries { joins:number[]; opens:number[]; unused:number[] }
interface Ticket { uid:string; code:string; until:number }
/** one Pacific day. Counts only: nothing here says who */
export interface Day extends Usage {
  day:string; cap:number; peak:number; rooms:number; joins:number; full:number; refused:number; errors:number;
}
export type Refusal='online-full'|'full'|'code'|'rate'|'busy'|'elsewhere';
/** what a room says about itself */
export interface Report {
  code:string; owner:string;
  uids:string[];                                // every seat it holds, driving or waiting
  gone:string[];                                // turned away or left since the last report
  removed:string[];                             // accounts its host put out: they get no seat here again
  live:number;                                  // driving now
  waitMs:number;                                // more than 0: asleep, and holding its seats this long
  used:Usage; errors:number;
}

const DAY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'});
const CLOCK=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit'});
export const pacificDay=(ms:number)=>DAY.format(ms);

export class Directory {
  private seats=new Map<string,Seat>();
  private rooms=new Map<string,Room>();
  private tickets=new Map<string,Ticket>();
  private tries=new Map<string,Tries>();
  private days=new Map<string,Day>();
  private live=0;
  private lastSeen=0;
  /** rows its object still has to store: a value to write, undefined to delete */
  readonly dirty=new Map<string,unknown>();
  private clock:()=>number;
  readonly cap:number;

  constructor(clock=()=>Date.now(), cap=DEFAULT_CAP) {
    this.clock=clock;
    this.cap=cap;
  }

  get size() { return this.seats.size; }
  get busy() { return this.seats.size>0 || this.tickets.size>0; }

  /** a joining account: a seat held for a minute and a one-time ticket for it, or the reason why not */
  reserve(uid:string, code?:string, again=false):{ok:true;ticket:string}|{ok:false;reason:Refusal;code?:string} {
    const now=this.clock();
    this.sweep();
    const no=(reason:Refusal,code?:string)=>{
      const d=this.today();
      if (reason==='online-full') d.full++; else if (reason!=='elsewhere') d.refused++;
      return {ok:false as const,reason,...(code?{code}:{})};
    };
    let t=this.tries.get(uid);
    if (!t) {
      if (this.tries.size>=MAX_TRIERS) return no('busy');
      this.tries.set(uid,t={joins:[],opens:[],unused:[]});
    }
    if (!again) {                                // the second half of one tap, after the account's old seat was given up
      t.joins=t.joins.filter(x=>now-x<TRY_MS);
      if (t.joins.length>=TRIES || t.joins.filter(x=>now-x<BURST_MS).length>=BURST) return no('rate');
      t.joins.push(now);
    }
    if (code!==undefined && (!CODE.test(code) || !this.rooms.has(code) || this.rooms.get(code)!.removed.has(uid))) return no('code');
    t.unused=t.unused.filter(x=>now-x<OPEN_MS);
    if (t.unused.length>=UNUSED) return no('rate');
    const mine=this.seats.get(uid);
    if (mine && mine.code!==code) {
      if (!mine.until) return no('elsewhere',mine.code);
      this.free(uid);                            // a ticket never used: nobody is sitting there
      if (code!==undefined && !this.rooms.has(code)) return no('code');
    }
    if (!this.seats.has(uid)) {
      if (this.seats.size>=this.cap) return no('online-full');
      if (code!==undefined && this.rooms.get(code)!.seats.size>=SEATS) return no('full');
      if (code===undefined) {
        t.opens=t.opens.filter(x=>now-x<OPEN_MS);
        if (t.opens.length>=OPENS) return no('rate');
        t.opens.push(now);
        do { code=makeCode(); } while (this.rooms.has(code));
        this.addRoom(code,uid);
      }
      this.seat(uid,code,now+TICKET_MS);
    } else if (this.seats.get(uid)!.until) this.seat(uid,code!,now+TICKET_MS);   // asked again: the seat lasts as long as the new ticket
    t.unused.push(now);
    for (const [nonce,old] of this.tickets) if (old.uid===uid) { this.tickets.delete(nonce); break; }
    const ticket=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
    this.tickets.set(ticket,{uid,code:code!,until:now+TICKET_MS});
    return {ok:true,ticket};
  }

  /** the socket that shows a ticket gets who it is for, once */
  claim(ticket:string) {
    const t=this.tickets.get(ticket);
    this.tickets.delete(ticket);
    this.sweep();
    const room=t && this.rooms.get(t.code);
    if (!t || t.until<=this.clock() || !room || this.seats.get(t.uid)?.code!==t.code) return;
    // From here the account service is asked, and the seat must not lapse meanwhile: somebody else would get it, and the
    // room would then add this one on top.
    const seat=this.seats.get(t.uid)!, until=this.clock()+CLAIM_MS;
    if (seat.until && seat.until<until) this.seat(t.uid,t.code,until);
    room.lease=Math.max(room.lease,until);
    return {uid:t.uid,code:t.code,owner:room.owner};
  }
  /** a claimed ticket that went no further (a ban, a policy change): only an unused seat goes back */
  release(uid:string, code:string) {
    const seat=this.seats.get(uid);
    if (seat?.code===code && seat.until) this.free(uid);
  }

  /** the account's old room does not answer. If it last said that nobody was driving in it, its seat can go without it;
   *  should it come back, its next report is told to let go */
  abandon(uid:string, code:string) {
    if (this.seats.get(uid)?.code!==code || !this.rooms.get(code)?.asleep) return false;
    this.free(uid);
    return true;
  }

  /** a room's own list settles what its seats are. Anybody in it who already sits somewhere else has to leave it */
  report(r:Report) {
    const now=this.clock(), evict:string[]=[], d=this.today();
    d.requests+=r.used.requests; d.messages+=r.used.messages; d.awakeS+=r.used.awakeS; d.errors+=r.errors;
    let room=this.rooms.get(r.code);
    if (!room) {
      if (!r.uids.length) return {evict};
      room=this.addRoom(r.code,r.owner);         // the directory lost it (a gap longer than the lease): the room is right
    }
    const here=new Set(r.uids);
    for (const uid of here) {
      const seat=this.seats.get(uid);
      if (seat && seat.code!==r.code) { evict.push(uid); continue; }
      if (!seat || seat.until) { this.seat(uid,r.code,0); d.joins++; }
      const t=this.tries.get(uid);
      if (t) t.unused=[];
    }
    // Put out by the host: whatever they were still holding here goes with them.
    for (const uid of r.removed) if (!room.removed.has(uid)) {
      room.removed.add(uid);
      if (this.seats.get(uid)?.code===r.code && !here.has(uid)) this.free(uid);
      this.keep(r.code);
    }
    for (const uid of [...room.seats]) if (!here.has(uid) && (!this.seats.get(uid)!.until || r.gone.includes(uid))) this.free(uid);
    room=this.rooms.get(r.code);
    if (room) {
      this.live+=r.live-room.live;
      room.live=r.live;
      const lease=now+Math.min(LEASE_MAX,LEASE_MS+Math.max(0,r.waitMs));
      const asleep=r.waitMs>0, woke=room.asleep && !asleep;
      room.lease=lease; room.asleep=asleep;
      // Storage only hears of a lease when it is a sleeping room's: an awake one is due again in seconds.
      if (asleep || woke) this.keep(r.code);
    }
    d.peak=Math.max(d.peak,this.live);
    d.rooms=Math.max(d.rooms,this.awake);
    this.sweep();
    return {evict};
  }
  /** something failed on the way in (the account service did not answer) */
  failed() { this.today().errors++; }

  /** lapsed tickets and rooms that went quiet */
  sweep() {
    const now=this.clock();
    for (const [nonce,t] of this.tickets) if (t.until<=now) this.tickets.delete(nonce);
    for (const [uid,seat] of this.seats) if (seat.until && seat.until<=now) this.free(uid);
    for (const [code,room] of this.rooms) if (room.lease<=now) this.dropRoom(code);
    for (const [uid,t] of this.tries) {
      if ((t.joins.at(-1)??0)+TRY_MS<=now && (t.opens.at(-1)??0)+OPEN_MS<=now &&
        (t.unused.at(-1)??0)+OPEN_MS<=now) this.tries.delete(uid);
    }
  }
  private get awake() { let n=0; for (const r of this.rooms.values()) if (r.live) n++; return n; }

  private addRoom(code:string,owner:string) {
    const room:Room={owner,seats:new Set(),lease:this.clock()+TICKET_MS+LEASE_MS,live:0,
      removed:new Set(),asleep:false};              // its first driver has a minute to arrive
    this.rooms.set(code,room);
    this.keep(code);
    return room;
  }
  private keep(code:string) {
    const room=this.rooms.get(code);
    if (room) this.dirty.set('room:'+code,{owner:room.owner,lease:room.lease,removed:[...room.removed],asleep:room.asleep});
  }
  private seat(uid:string,code:string,until:number) {
    this.seats.set(uid,{code,until});
    this.rooms.get(code)!.seats.add(uid);
    this.dirty.set('seat:'+uid,{code,until});
  }
  private free(uid:string) {
    const seat=this.seats.get(uid);
    if (!seat) return;
    this.seats.delete(uid);
    this.dirty.set('seat:'+uid,undefined);
    const room=this.rooms.get(seat.code);
    room?.seats.delete(uid);
    if (room && !room.seats.size) this.dropRoom(seat.code);
  }
  private dropRoom(code:string) {
    const room=this.rooms.get(code);
    if (!room) return;
    this.rooms.delete(code);
    this.dirty.set('room:'+code,undefined);
    this.live-=room.live;
    for (const uid of room.seats) { this.seats.delete(uid); this.dirty.set('seat:'+uid,undefined); }
  }

  /** the directory's own bill: a call, and its waking time since the last one */
  tick(call:boolean) {
    const now=this.clock(), d=this.today();
    if (call) d.requests++;
    d.awakeS+=Math.min(BEAT_S,Math.max(0,(now-this.lastSeen)/1000));
    this.lastSeen=now;
  }
  private today() {
    const now=this.clock(), day=pacificDay(now);
    let d=this.days.get(day);
    if (!d) {
      d={day,cap:this.cap,peak:this.live,rooms:this.awake,joins:0,full:0,refused:0,errors:0,requests:0,messages:0,awakeS:0};
      this.days.set(day,d);
      for (const old of [...this.days.keys()].sort().slice(0,-KEEP_DAYS)) { this.days.delete(old); this.dirty.set('day:'+old,undefined); }
    }
    d.cap=this.cap;
    this.dirty.set('day:'+day,d);
    return d;
  }

  /** what storage held, at start-up. Rooms get one fresh lease: the living ones report within seconds */
  load(rows:Iterable<[string,unknown]>) {
    const now=this.clock(), all=[...rows];
    for (const [key,v] of all) {
      if (key.startsWith('room:')) {
        const {owner,lease,removed,asleep}=v as {owner:string;lease:number;removed:string[];asleep:boolean};
        this.rooms.set(key.slice(5),{owner,seats:new Set(),live:0,removed:new Set(removed),asleep,lease:Math.max(lease,now+LEASE_MS)});
      } else if (key.startsWith('day:')) this.days.set(key.slice(4),v as Day);
    }
    for (const [key,v] of all) if (key.startsWith('seat:')) {
      const uid=key.slice(5), seat=v as Seat, room=this.rooms.get(seat.code);
      if (room) { this.seats.set(uid,seat); room.seats.add(uid); } else this.dirty.set(key,undefined);
    }
    for (const [code,room] of this.rooms) if (!room.seats.size) this.dropRoom(code);
    this.lastSeen=now;
    this.sweep();
  }

  /** the owner's page: counts, never an account */
  counts() {
    this.sweep();
    const now=this.clock(), today=pacificDay(now);
    const days=[...this.days.values()].sort((a,b)=>b.day.localeCompare(a.day));
    const t=days[0]?.day===today ? days[0] : undefined;
    const sum=(list:Day[]):Usage=>list.reduce((s,d)=>({requests:s.requests+d.requests,messages:s.messages+d.messages,awakeS:s.awakeS+d.awakeS}),
      {requests:0,messages:0,awakeS:0});
    // The pace of the last seven days, today counted by the part of it that has passed.
    const since=pacificDay(now-6*86_400_000), week=days.filter(d=>d.day>=since), used=sum(week);
    const first=week.at(-1)?.day??today, span=(Date.parse(today)-Date.parse(first))/86_400_000+Math.max(1/24,dayPart(now));
    const month=MONTH_DAYS/span;
    return {
      cap:this.cap, players:this.live, seats:this.seats.size, rooms:this.awake,
      today:{peak:t?.peak??0,rooms:t?.rooms??0,joins:t?.joins??0,full:t?.full??0,refused:t?.refused??0,errors:t?.errors??0},
      monthUsd:{
        soFar:round(monthCost(sum(days.filter(d=>d.day.slice(0,7)===today.slice(0,7))))),
        atThisPace:round(monthCost({requests:used.requests*month,messages:used.messages*month,awakeS:used.awakeS*month})),
        fullAllMonth:round(monthCost(planned(this.cap,24,2))),
      },
      goBigger:goBigger(week),
      days:days.slice(0,14).map(({day,peak,cap,rooms,joins,full,refused,errors,messages,awakeS})=>({day,peak,cap,rooms,joins,full,refused,errors,messages:Math.round(messages),awakeS:Math.round(awakeS)})),
    };
  }
}
const round=(n:number)=>Math.round(n*100)/100;
function dayPart(now:number) {
  const [h,m]=CLOCK.format(now).split(':');
  return (Number(h)%24*60+Number(m))/1440;
}
/** the brief's rule: past 70% of the cap on three days of the week, or somebody refused two days running */
export function goBigger(week:Pick<Day,'day'|'peak'|'cap'|'full'>[]) {
  if (week.filter(d=>d.peak>d.cap*.7).length>=3) return true;
  const full=new Set(week.filter(d=>d.full>0).map(d=>d.day));
  return [...full].some(day=>full.has(new Date(Date.parse(day)-86_400_000).toISOString().slice(0,10)));
}
