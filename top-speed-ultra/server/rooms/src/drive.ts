// One private authority for the owner's two-device trial. A single object
// keeps account seats and code guesses global across its isolated invites.
// No position, access token or invite code is persisted.
import { DriveHub } from '../../drive/hub';
import { Roads } from '../../drive/roads';
import map from '../data/roads.ocmap';
import { readAtlas } from './atlas';
import { blocksOf, drivePolicy, ownerAccounts, roomStore, standing, type Env } from './store';
import { randomId } from './ticket';

const response = (body:unknown, status=200) => Response.json(body, { status, headers:{'Cache-Control':'no-store'} });
const error = (reason:string, status=403) => response({ok:false,reason},status);
const encoder = new TextEncoder();
const closed = (socket:WebSocket, why:string) => {
  try { socket.close(4000,why); } catch { /* already closed */ }
};
interface Seat {
  socket:WebSocket; uid:string; seen:Set<string>; times:number[]; blockAt:number;
}

export class DriveObject {
  private hub = new DriveHub(new Roads(readAtlas(map)), () => Date.now());
  private seats = new Map<string,Seat>();
  private tickets = new Map<string,{uid:string;code?:string;expires:number}>();
  private tries = new Map<string,number[]>();
  private timer?:ReturnType<typeof setInterval>;
  private lastCheck=0;
  private checking=false;

  constructor(_state:DurableObjectState, private env:Env) {}

  // The binding is private. The public Worker sets x-account only after
  // checking the Bearer session with Supabase. Never copy client headers.
  async fetch(req:Request) {
    const url=new URL(req.url);
    if (!ownerAccounts(this.env).length || !(await this.enabled())) {
      this.stop();
      return error('disabled');
    }
    if (url.pathname==='/ticket') {
      const uid=req.headers.get('x-account') || '';
      if (!ownerAccounts(this.env).includes(uid)) return error('policy');
      const now=Date.now(), attempts=(this.tries.get(uid) || []).filter(t=>now-t<60000);
      if (attempts.length>=6 || attempts.filter(t=>now-t<15000).length>=5) return error('rate',429);
      this.tries.set(uid,[...attempts,now]);
      const code=url.searchParams.get('code') ?? undefined;
      if (code!==undefined && !/^[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}$/.test(code)) return error('code');
      try {
        if (!await drivePolicy(this.env,uid)) return error('policy');
        if ((await standing(this.env,uid,now)).banned) return error('banned');
      } catch { return error('server',502); }
      // Opaque, short-lived and single-use. Even decoding the socket URL
      // cannot expose the account id, age or room code.
      const ticket=randomId(24);
      this.tickets.set(ticket,{uid,code,expires:Date.now()+60000});
      this.wake();
      return response({ok:true,ticket});
    }
    if (url.pathname!=='/socket' || req.headers.get('Upgrade')!=='websocket') return error('upgrade',426);
    const nonce=url.searchParams.get('t') || '', ticket=this.tickets.get(nonce);
    this.tickets.delete(nonce);
    if (!ticket || ticket.expires<=Date.now()) return error('ticket',401);
    const {uid,code}=ticket;
    try {
      const [principal,st,blocks]=await Promise.all([
        drivePolicy(this.env,uid),standing(this.env,uid,Date.now()),blocksOf(this.env,uid),
      ]);
      if (!principal || st.banned || !(await this.enabled())) return error('policy');
      this.hub.setEnabled(true);
      this.sweep();
      const joined=this.hub.join(principal,code,blocks.map(b=>b.blocker===uid?b.blocked:b.blocker));
      const pair=new WebSocketPair(), socket=pair[1];
      socket.accept();
      if (joined.ok) {
        const id=joined.id;
        this.seats.set(id,{socket,uid,seen:new Set(),times:[],blockAt:-Infinity});
        socket.addEventListener('message',e=>{void this.message(id,e.data).catch(()=>this.drop(id,'server'));});
        socket.addEventListener('close',()=>this.drop(id,'closed'));
        socket.addEventListener('error',()=>this.drop(id,'error'));
        this.send(id,{type:'joined',...joined});
        this.refresh();
        this.wake();
      } else {
        socket.send(JSON.stringify({type:'error',ok:false,reason:joined.reason,disconnect:true}));
        closed(socket,joined.reason);
      }
      return new Response(null,{status:101,webSocket:pair[0]});
    } catch { return error('server',502); }
  }

  private async enabled() {
    if (!ownerAccounts(this.env).length) return false;
    if (!this.env.MOD) return true;
    try { return !(await this.env.MOD.get('drive-off')); } catch { return false; }
  }
  private wake() {
    if (this.timer!==undefined) return;
    this.timer=setInterval(()=>{
      this.sweep();
      if (!this.hub.hasRooms && !this.tickets.size) return this.stop();
      if (this.checking || Date.now()-this.lastCheck<10000) return;
      this.lastCheck=Date.now();
      this.checking=true;
      void this.enabled().then(ok=>{ if(!ok) this.stop(); }).finally(()=>{this.checking=false;});
    },1000);
  }
  private sweep() {
    for (const [nonce,t] of this.tickets) if (t.expires<=Date.now()) this.tickets.delete(nonce);
    this.hub.sweep();
    for (const id of this.seats.keys()) if (!this.hub.peer(id)?.live) this.drop(id,'expired');
  }
  private stop() {
    this.hub.setEnabled(false);
    this.tickets.clear();
    const current=[...this.seats.values()];
    this.seats.clear();
    for (const s of current) closed(s.socket,'disabled');
    if (this.timer!==undefined) clearInterval(this.timer);
    this.timer=undefined;
  }
  private send(id:string, body:unknown) {
    const seat=this.seats.get(id);
    if (!seat) return;
    try { seat.socket.send(JSON.stringify(body)); } catch { this.drop(id,'closed'); }
  }
  private drop(id:string,reason:string) {
    const seat=this.seats.get(id);
    if (!seat) return;
    this.seats.delete(id);
    // An old socket's delayed close must never evict a reconnected driver.
    if (this.hub.peer(id)?.live) {
      if (reason==='leave') this.hub.leave(seat.uid);
      else this.hub.disconnect(seat.uid);
    }
    closed(seat.socket,reason);
    this.refresh();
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
    if (!ownerAccounts(this.env).includes(seat.uid)) return this.stop();
    // Count every attempt before parsing. DriveHub separately meters positions.
    const at=Date.now();
    seat.times=seat.times.filter(t=>at-t<1000);
    seat.times.push(at);
    if (seat.times.length>=30) return this.drop(id,'rate');
    if (typeof raw!=='string' || raw.length>512 || encoder.encode(raw).length>512) return this.drop(id,'size');
    const refuse=(reason:string)=>this.send(id,{type:'error',ok:false,reason});
    let m:Record<string,unknown>;
    try { m=JSON.parse(raw); } catch { return refuse('packet'); }
    if (!m || typeof m!=='object' || Array.isArray(m)) return refuse('packet');
    const only=(...keys:string[])=>Object.keys(m).every(k=>k==='type'||keys.includes(k));
    const action=m.type;
    if (action==='leave' && only()) return this.drop(id,'leave');
    if (action==='ping' && only('sent') && Number.isFinite(m.sent)) return this.send(id,{type:'pong',sent:m.sent,at});
    if ((action==='state' || action==='reset') && only('packet')) {
      const result=action==='reset' ? this.hub.reset(seat.uid,m.packet) : this.hub.submit(seat.uid,m.packet);
      if (!result.ok) {
        this.send(id,{type:'error',...result});
        if (result.disconnect) this.drop(id,result.reason);
        return;
      }
      for (const peer of result.recipients) this.send(peer,{type:action,packet:result.packet});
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
    if (action==='remove') this.drop(m.id,'removed');
    else {
      const store=roomStore(this.env,()=>Date.now());
      try {
        if (action==='block') {
          this.refresh();
          if (!await store.block(seat.uid,r.accountId,target.label)) return failed('storage');
        } else {
          await store.report({reporter:seat.uid,target:r.accountId,targetHandle:target.label,room:'drive:private',
            why:String(why),lines:[]});
        }
      } catch { return failed('storage'); }
    }
    this.send(id,{type:'ok',action,id:m.id});
  }
}
