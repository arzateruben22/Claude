// Loopback adapter for the test fixture only. Keep session secrets in memory.
// Room events and Directory calls share one connection and one moderation queue.
import { ALIASES } from '../game/clubProfile';
import { joinClub, type ClubTransport, type Directory } from './clubRoom';
import { BAYS, type Snapshot } from './clubRules';
import type { Presence, TransportEvents } from './transport';

export type MileView = {mph:number; left:number; road:number[]; ahead:number};
export type MileReply = {tick:number; view:MileView} | {tick:number; ms:number};
export type Move = [number,number,number];
export type Invitation = { token: string; code: string; allowed13Plus: boolean };
export async function openPrivateClub(auth: Invitation, failed: () => void) {
  if (location.hostname !== '127.0.0.1' || location.protocol !== 'http:') return null;
  let session = '', id = '', alias = '', bay = 0, confirmedBay = -1, sequence = 0;
  let timedMile = false;
  let peers: Presence[] = [], rows: Snapshot['rows'] = [];
  const events: Partial<TransportEvents> = {};
  async function post(key: string, action: string, data: object = {}) {
    const result = await fetch('/__club/'+action,{
      method:'POST', credentials:'omit', redirect:'error', cache:'no-store',
      headers:{ 'Content-Type':'application/json', Authorization:'Bearer '+key },
      body:JSON.stringify(data), keepalive:action === 'leave', signal:AbortSignal.timeout(10000),
    });
    if (!result.ok) throw Error('Room refused');
    return result.json();
  }
  async function refresh() {
    if (!session) return;
    const requestedBay = bay;
    const state: Snapshot = await post(session,'sync',{bay:requestedBay});
    if (!session) return;
    confirmedBay = requestedBay;
    rows = state.rows;
    for (const from of state.hidden) events.block?.({from,to:id,on:true});
    peers = state.present.map(p=>({
      id:p.sid, handle:ALIASES[p.alias], x:BAYS[p.bay].x, z:BAYS[p.bay].z,
      h:0, y:0, v:0, car:'', mode:'other', voice:false, talking:false, t:performance.now(),
    }));
    for (const line of state.lines) {
      const p = peers.find(p=>p.id === line.sid);
      if (p) events.text?.({id:String(++sequence),from:p.id,handle:p.handle,text:line.text,at:p,t:p.t});
    }
  }
  const room: ClubTransport = {
    kind:'online', problem:'', get id() { return id; },
    async open({token,code,venue}) {
      const {ticket} = await post(token,'join',{code,venue});
      const result = await post(ticket,'open');
      timedMile = result.timedMile === true;
      session = result.session; id = result.id; alias = ALIASES[result.alias];
      return '';
    },
    join() { /* Poll only while the Club tab is visible. */ },
    peers:()=>peers,
    on(ev,fn) { events[ev] = fn; return ()=>{ delete events[ev]; }; },
    sendText({text}) { void post(session,'text',{text}).catch(failed); },
    signal() { /* Voice is unavailable. */ },
    // Directory handles both moderation calls for this shared transport.
    report() {},
    block() {},
    leave() {
      if (session) void post(session,'leave').catch(()=>{ /* An idle session expires. */ });
      session = ''; peers = []; rows = [];
    },
  };
  const directory: Directory = {
    entries:async()=>rows,
    request:sid=>post(session,'request',{sid}),
    remove:sid=>post(session,'remove',{sid}),
    report:(sid,why)=>post(session,'report',{sid,why}),
    block:sid=>post(session,'block',{sid}),
  };
  const club = await joinClub(auth,()=>({...BAYS[bay],h:0}),()=>({room,directory}));
  if (!club) return null;
  return {
    mile:timedMile ? {
      start:async (): Promise<string> => (await post(session,'mile-start',{display:true})).run,
      input:(run:string,first:number,moves:Move[]): Promise<MileReply> => post(session,'mile-input',{run,first,moves}),
      cancel:(run:string)=>post(session,'mile-cancel',{run}).catch(()=>{ /* Expired or already complete. */ }),
    } : null,
    ...club, alias, refresh, inPlace:()=>confirmedBay === bay,
    move(index: number) { if (BAYS[index]) bay = index; },
  };
}
