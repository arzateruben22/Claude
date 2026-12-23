// One Free Drive room: its sockets, its seats and its clock. The rules are DriveHub's (server/drive/hub.ts), the total
// and the invite codes the directory's. It is awake while somebody drives in it. With nobody driving it stores who was
// sitting where, sets an alarm and stops, so an empty room costs nothing, and it wipes itself once the seats lapse.
// Stored: the seats' account ids, the host's removals and in-room blocks. Never a position, a sign-in or a message.
import { DriveHub, Meter, CODE, RESERVE_MS, type Principal, type SavedRoom } from '../../drive/hub';
import type { Report } from '../../drive/directory';
import { BEAT_S } from '../../drive/cost';
import { Roads } from '../../drive/roads';
import map from '../data/roads.ocmap';
import { readAtlas } from './atlas';
import { access, hubOptions, killed, mayStay } from './access';
import { ask } from './directory';
import { reportLimit, roomStore, type Env } from './store';

// Everybody driving is asked about again this often: a ban, a changed age or a block made elsewhere reaches a drive in
// progress. When the account service does not answer, people keep driving and it is asked every minute; after a quarter
// of an hour without an answer the room lets them go, because nobody can say any more that they may be there.
const CHECK_MS=180_000, RETRY_MS=60_000, BLIND_MS=900_000;

// Several rooms can share one isolate and its 128 MB. One copy of the road map serves them all.
let roads:Roads|undefined;
const atlas=()=>roads??=new Roads(readAtlas(map));

const encoder = new TextEncoder();
const closed = (socket:WebSocket, why:string) => {
  try { socket.close(4000,why); } catch { /* already closed */ }
};
const said = (why:string) => Response.json({ok:false,reason:why},{status:403});
interface Seat { socket:WebSocket; uid:string; seen:Set<string>; meter:Meter; blockAt:number }
/** what the Worker hands over with a socket, all of it checked there */
export interface Entry { code:string; owner:string; principal:Principal; blocks:string[] }

export class DriveObject {
  private hub:DriveHub;
  private code='';
  private owner='';
  private seats = new Map<string,Seat>();
  private timer?:ReturnType<typeof setInterval>;
  private saved='';                                 // the stored copy, so an unchanged room writes nothing
  private gone=new Set<string>();
  private count={requests:0,messages:0,awakeS:0,errors:0};
  private woke=0;
  private beat=0;
  private reporting=false;
  private again=false;
  private known=0;                                  // when everybody here was last known to be allowed
  private ask=0;                                    // when to ask next

  constructor(private state:DurableObjectState, private env:Env) {
    this.hub=new DriveHub(atlas(),()=>Date.now(),hubOptions(env));
    void state.blockConcurrencyWhile(async()=>{
      const room=await state.storage.get<SavedRoom>('room');
      if (!room) return;
      this.hub.setEnabled(true);
      this.hub.restore(room);
      this.code=room.code; this.owner=room.owner;
      // Cut off with somebody driving: their five minutes start now, and must not start again at the next wake-up.
      if (!room.asleep) await state.storage.put('room',this.hub.save(room.code));
    });
  }

  // The binding is private: only the Worker calls it, after the sign-in, the age, the standing and the seat.
  async fetch(req:Request) {
    this.count.requests++;
    const url=new URL(req.url);
    if (url.pathname==='/give-up') {
      const {uid,code}=await req.json() as {uid:string;code:string};
      this.code||=code;                             // a room that lost everything still has to tell the directory so
      const free=this.hub.giveUp(uid);
      if (free) await this.settle();
      return Response.json({ok:free});
    }
    if (url.pathname!=='/socket' || req.headers.get('Upgrade')!=='websocket') return said('upgrade');
    const {code,owner,principal,blocks}=JSON.parse(decodeURIComponent(req.headers.get('x-entry')||'null')) as Entry;
    if (access(this.env)==='off' || !CODE.test(code) || (this.code && this.code!==code)) return said('disabled');
    this.hub.setEnabled(true);
    this.hub.open(code,this.owner=this.owner||owner);
    this.code=code;
    this.sweep();
    this.hub.open(code,this.owner);                 // the sweep may just have closed the last of it
    const joined=this.hub.join(principal,code,blocks);
    const pair=new WebSocketPair(), socket=pair[1], uid=principal.accountId;
    socket.accept();
    if (joined.ok) {
      const id=joined.id;
      this.gone.delete(uid);
      this.seats.set(id,{socket,uid,seen:new Set(),meter:new Meter(29,Date.now()),blockAt:-Infinity});
      socket.addEventListener('message',e=>{void this.message(id,e.data).catch(()=>{ this.count.errors++; this.drop(id,'server'); });});
      socket.addEventListener('close',()=>this.drop(id,'closed'));
      socket.addEventListener('error',()=>this.drop(id,'error'));
      this.send(id,{type:'joined',...joined});
      this.refresh();
    } else {
      if (!this.hub.accounts.includes(uid)) this.gone.add(uid);
      socket.send(JSON.stringify({type:'error',ok:false,reason:joined.reason,disconnect:true}));
      closed(socket,joined.reason);
    }
    // Stored and reported before the socket is handed over, so a crash a moment later has already kept the seat.
    await this.settle();
    return new Response(null,{status:101,webSocket:pair[0]});
  }

  /** somebody came or went, or the clock says so: store it, tell the directory, sleep if nobody is driving */
  private async settle() {
    const live=this.hub.live, room=this.hub.save(this.code);
    if (live && this.timer===undefined) {
      this.woke=this.known=Date.now();
      this.ask=this.known+CHECK_MS;
      this.timer=setInterval(()=>this.tick(),1000);
    } else if (!live && this.timer!==undefined) {
      clearInterval(this.timer);
      this.timer=undefined;
      this.awake();
    }
    const text=room?.seats.length?JSON.stringify(room):'';
    if (text!==this.saved) {
      this.saved=text;
      if (text) void this.state.storage.put('room',room);
    }
    if (text) void this.state.storage.setAlarm(Date.now()+RESERVE_MS+5000);
    else {
      void this.state.storage.deleteAlarm();
      void this.state.storage.deleteAll();
      this.owner='';                                // the code can be somebody else's next time
    }
    await this.report();
  }
  // Nobody came back, or the object restarted and is alone with its stored seats.
  async alarm() {
    this.sweep();
    if (this.hub.live || this.hub.accounts.length) await this.state.storage.setAlarm(Date.now()+RESERVE_MS+5000);
    else await this.settle();
  }

  private awake() { const now=Date.now(); this.count.awakeS+=(now-this.woke)/1000; this.woke=now; }
  private async report():Promise<void> {
    // One at a time, always the newest list, so an old one can never arrive last.
    if (this.reporting) { this.again=true; return; }
    this.reporting=true;
    try {
      do {
        this.again=false;
        this.beat=Date.now();
        if (this.timer!==undefined) this.awake();
        const sent={...this.count}, gone=[...this.gone], live=this.hub.live, uids=this.hub.accounts;
        const reply=await ask<{off:boolean;evict:string[]}>(this.env,'report',{
          code:this.code,owner:this.owner,uids,gone,removed:this.hub.removed(this.code),live,waitMs:live||!uids.length?0:RESERVE_MS,
          used:{requests:sent.requests,messages:sent.messages,awakeS:sent.awakeS},errors:sent.errors,
        } satisfies Report);
        if (!reply) {
          // Driving goes on without the directory. The kill switch must not depend on it.
          this.count.errors++;
          if (await killed(this.env)) this.stop();
          return;
        }
        this.count.requests-=sent.requests; this.count.messages-=sent.messages; this.count.awakeS-=sent.awakeS; this.count.errors-=sent.errors;
        for (const uid of gone) this.gone.delete(uid);
        if (reply.off) { if (this.hub.hasRooms) { this.stop(); this.again=true; } }
        else for (const uid of reply.evict) this.evict(uid);
      } while (this.again);
    } finally { this.reporting=false; }
  }
  /** the account already sits in another room: the directory's word is final */
  private evict(uid:string) {
    const id=[...this.seats].find(([,s])=>s.uid===uid)?.[0];
    if (id) this.drop(id,'elsewhere',true);
    else { this.hub.leave(uid); void this.settle(); }
  }

  private tick() {
    const before=this.hub.accounts.length, live=this.hub.live;
    this.sweep();
    if (this.hub.accounts.length!==before || this.hub.live!==live) void this.settle();
    else if (Date.now()-this.beat>=BEAT_S*1000) void this.report();
    if (Date.now()>=this.ask) void this.recheck();
  }
  private async recheck() {
    const now=Date.now(), uids=[...new Set([...this.seats.values()].map(s=>s.uid))];
    this.ask=now+CHECK_MS;
    if (!uids.length) return;
    let out:Map<string,string>;
    try {
      const answer=await mayStay(this.env,uids);
      this.known=now;
      out=answer.out;
      this.hub.blocked(this.code,answer.blocks);
    } catch {
      this.count.errors++;
      this.ask=now+RETRY_MS;
      if (now-this.known<BLIND_MS) return;
      out=new Map(uids.map(uid=>[uid,'server']));
    }
    for (const [id,seat] of [...this.seats]) {
      const why=out.get(seat.uid);
      if (why) this.drop(id,why,true);
    }
    this.refresh();
    void this.settle();
  }
  private sweep() {
    this.hub.sweep();
    for (const [id,seat] of [...this.seats]) if (!this.hub.peer(id)?.live) {
      const why=this.hub.ended.get(id)??'silent';
      if (why!=='silent') this.gone.add(seat.uid);
      this.drop(id,why);
    }
  }
  private stop() {
    this.hub.setEnabled(false);
    const current=[...this.seats.values()];
    this.seats.clear();
    for (const s of current) closed(s.socket,'disabled');
    void this.settle();
  }
  private send(id:string, body:unknown) {
    const seat=this.seats.get(id);
    if (!seat) return;
    try { seat.socket.send(JSON.stringify(body)); } catch { this.drop(id,'closed'); }
  }
  /** end one socket. `leave` gives the seat up; otherwise it waits five minutes for its driver */
  private drop(id:string,reason:string,leave=false) {
    const seat=this.seats.get(id);
    if (!seat) return;
    this.seats.delete(id);
    // An old socket's delayed close must never evict a reconnected driver.
    if (this.hub.peer(id)?.live) {
      if (leave) { this.hub.leave(seat.uid); this.gone.add(seat.uid); }
      else if (reason==='rate' || reason==='size') this.hub.flood(seat.uid);
      else this.hub.disconnect(seat.uid);
    }
    closed(seat.socket,reason);
    this.refresh();
    void this.settle();
  }
  private refresh() {
    for (const [id,seat] of this.seats) {
      const peers=this.hub.peers(seat.uid).map(({id,label,host})=>({id,label,host}));
      const visible=new Set(peers.map(p=>p.id));
      for (const other of seat.seen) if (!visible.has(other)) this.send(id,{type:'left',id:other});
      seat.seen=visible;
      this.send(id,{type:'peers',peers});
    }
  }

  private async message(id:string, raw:unknown) {
    const seat=this.seats.get(id);
    if (!seat) return;
    this.count.messages++;
    // Count every attempt before parsing. DriveHub separately meters positions.
    const at=Date.now();
    if (!seat.meter.take(at)) return this.drop(id,'rate');
    if (typeof raw!=='string' || raw.length>512 || encoder.encode(raw).length>512) return this.drop(id,'size');
    const refuse=(reason:string)=>this.send(id,{type:'error',ok:false,reason});
    let m:Record<string,unknown>;
    try { m=JSON.parse(raw); } catch { return refuse('packet'); }
    if (!m || typeof m!=='object' || Array.isArray(m)) return refuse('packet');
    const only=(...keys:string[])=>Object.keys(m).every(k=>k==='type'||keys.includes(k));
    const action=m.type;
    if (action==='leave' && only()) return this.drop(id,'leave',true);
    if (action==='ping' && only('sent') && Number.isFinite(m.sent)) return this.send(id,{type:'pong',sent:m.sent,at});
    if ((action==='state' || action==='reset') && only('packet')) {
      const result=action==='reset' ? this.hub.reset(seat.uid,m.packet) : this.hub.submit(seat.uid,m.packet);
      if (!result.ok) {
        this.send(id,{type:'error',...result});
        if (result.disconnect) this.drop(id,result.reason);
        return;
      }
      if (result.recipients.length) {
        const text=JSON.stringify({type:action,packet:result.packet});
        for (const peer of result.recipients) {
          try { this.seats.get(peer)?.socket.send(text); } catch { this.drop(peer,'closed'); }
        }
      }
      return;
    }
    if (action!=='block' && action!=='report' && action!=='remove') return refuse('packet');
    // A failed write needs a visible response even after this room has
    // hidden the blocked car. Only echo one of the three fixed actions.
    const failed=(reason:string)=>this.send(id,{type:'error',ok:false,reason,action});
    if (typeof m.id!=='string' || m.id===id || !(action==='report' ? only('id','why') : only('id'))) return refuse('packet');
    if (action==='block') {
      if (at-seat.blockAt<1000) return failed('rate');
      seat.blockAt=at;
    }
    const target=this.hub.peer(m.id);
    if (!target) return failed('peer');
    const why=m.why;
    if (action==='report' && why!=='abuse' && why!=='cheating' && why!=='other') return failed('reason');
    const r=action==='block' ? this.hub.block(seat.uid,m.id) :
      action==='remove' ? this.hub.remove(seat.uid,m.id) :
      this.hub.report(seat.uid,m.id,why as 'abuse'|'cheating'|'other');
    if (!r.ok) return failed(r.reason);
    if (action==='remove') {
      this.gone.add(r.accountId);
      this.drop(m.id,'removed');
      await this.settle();                          // also when the removed driver had already dropped out
    } else {
      const store=roomStore(this.env,()=>Date.now());
      try {
        if (action==='block') {
          this.refresh();
          void this.settle();
          if (!await store.block(seat.uid,r.accountId,target.label)) { this.count.errors++; return failed('storage'); }
        } else {
          const {code}=this, limit=await reportLimit(this.env,seat.uid,r.accountId,Date.now()).catch(e=>{ this.hub.unreported(seat.uid,r.accountId,code); throw e; });
          void this.settle();
          if (limit) return failed(limit);
          await store.report({reporter:seat.uid,target:r.accountId,targetHandle:target.label,room:'drive:private',
            why:String(why),lines:[]}).catch(e=>{ this.hub.unreported(seat.uid,r.accountId,code); throw e; });
        }
      } catch { this.count.errors++; return failed('storage'); }
    }
    this.send(id,{type:'ok',action,id:m.id});
  }
}
