// No score upload path from local saves, exported ghosts or personal bests.
// Both the in-process mock and private loopback adapter use this boundary.
import { ROOM, CAP, RADIUS, PHRASES, REASONS, type Entry, type Report } from './clubRules';
export type { Report } from './clubRules';
import { ALIASES, clubProfile } from '../game/clubProfile';
import { RateLimit, sanitise, mask } from './filter';
import type { ChatTransport, Presence } from './transport';

export const CLUB_ONLINE = import.meta.env.VITE_CLUB_ROOMS === 'true';
export interface ClubTransport extends ChatTransport {
  open(options: { token: string; venue: string; code: string; handle: string; ch: string }): Promise<string>;
  report(sid: string, why: string): void;
}
export interface Directory {
  // IDs used in views are opaque, scoped to this session and shared with the room.
  entries(): Promise<Entry[]>;
  request(sid: string): Promise<void>;
  remove(sid: string): Promise<void>;
  block(sid: string): Promise<void>;
  report(sid: string, why: Report): Promise<void>;
}
type Credentials = { token: string; code: string; allowed13Plus: boolean };
type Location = () => { x: number; z: number; h: number }; // virtual lot space only
type Services = () => { room: ClubTransport; directory: Directory };

function safe(text: string) {
  const line = sanitise(text);
  return !line.blocked && !line.cut && !line.removed.length && PHRASES.includes(line.text) && mask(line.text,10) === line.text ? line.text : '';
}

export async function joinClub(auth: Credentials, place: Location, service: Services) {
  if (!CLUB_ONLINE || !auth.allowed13Plus || !auth.token || !/^[A-Z0-9-]{4,32}$/.test(auth.code)) return null;
  const { room, directory } = service();
  if (room.kind !== 'online' || room.problem) return null;
  const handle = ALIASES[clubProfile().alias];
  const why = await room.open({ token:auth.token, venue:ROOM, code:auth.code, handle, ch:'' });
  if (why) { room.leave(); return null; }
  const hidden = new Set<string>(), rate = new RateLimit();
  let sequence = 0, left = false;
  const me = (): Presence => {
    const { x, z, h } = place();
    return { id:room.id, handle, x, y:0, z, h, v:0, car:'', mode:'other', voice:false, talking:false, t:performance.now() };
  };
  const visible = (id: string) => !left && !!id && id !== room.id && !hidden.has(id);
  const peers = () => room.peers().filter(p=>visible(p.id)).slice(0,CAP - 1);
  const near = (p: Presence) => { const a=me(); return Math.hypot(a.x-p.x,a.z-p.z) <= RADIUS; };
  function player(id: string, alias: string) {
    return {
      sid:id, alias: ALIASES.includes(alias) ? alias : 'Driver',
      request: () => visible(id) && directory.request(id),
      remove: () => visible(id) && directory.remove(id),
      block: () => {
        if (!visible(id)) return;
        hidden.add(id);
        room.block({ from:room.id, to:id, on:true });
        return directory.block(id);
      },
      report: (why: Report) => {
        if (left || !REASONS.includes(why)) return;
        room.report(id,why);
        return directory.report(id,why);
      },
    };
  }
  const lines: { sid: string; text: string; alias: string }[] = [];
  const offBlock = room.on('block',b=>{
    if (b.on && (b.from === room.id || b.to === room.id)) hidden.add(b.to === room.id ? b.from : b.to);
  });
  const offText = room.on('text',m=>{
    const p=peers().find(peer=>peer.id === m.from);
    if (!p || !near(p)) return;
    const text=safe(m.text);
    if (!text) return;
    lines.push({sid:p.id,text,alias:p.handle});
    if (lines.length > 24) lines.shift();
  });
  room.join(ROOM,me);
  return {
    people: () => peers().map(p=>({ ...player(p.id,p.handle), nearby:near(p) })),
    messages: () => lines.filter(m=>visible(m.sid)).map(m=>({ ...player(m.sid,m.alias), text:m.text })),
    async lists() {
      const rows = (await directory.entries()).filter(r=>visible(r.sid));
      const show = (r: typeof rows[number]) => player(r.sid, ALIASES[r.alias]);
      return {
        friends:rows.filter(r=>r.mutual === true).map(show),
        incoming:rows.filter(r=>r.incoming && !r.mutual).map(show),
        outgoing:rows.filter(r=>r.outgoing && !r.mutual).map(show),
        board:rows.filter(r=>Number.isInteger(r.mileMs) && r.mileMs! >= 15000 && r.mileMs! <= 120000)
          .sort((a,b)=>a.mileMs! - b.mileMs!).slice(0,50).map(r=>({...show(r),ms:r.mileMs!})),
      };
    },
    send(raw: string) {
      const text=safe(raw);
      if (left || !text || rate.take()) return false;
      const { id, x, y, z, t } = me();
      room.sendText({id:id+'-'+(++sequence),from:id,handle,text,at:{x,y,z},t});
      return true;
    },
    leave() {
      if (left) return;
      left=true; lines.length=0; offText(); offBlock(); room.leave();
    },
  };
}
