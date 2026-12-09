/// <reference types="vite/client" />
// Vega & Vinnie's with friends (live rooms, slice 1: PROJECT_OC_MULTIPLAYER.md; owner, 2026-12-09 "Approve all").
// Other players' avatars (walk, sit, a name tag, a speech bubble), the join panel (sign-in, invite code, the rules),
// Block and Report, and the crowd making way: guests = crowdTarget(players), the room's number.
//
// Offered only in a build that names a room server (VITE_ROOMS_URL; never the app build); nothing here is made, and
// no connection is opened, until the player asks for it. The label on screen says what this is: a friends test by invite, not a public server.
// Honest limits of slice 1: guests are simulated on each device, so two friends see the same number of guests, not the
// same guests; a guest in a seat a player takes is simply gone; no emote buttons yet (the wire carries them).
import * as THREE from 'three';
import { buildPerson, Person } from '../../people';
import { castPerson, castById, type CastId } from '../../cast';
import type { Seat } from '../../engine/venue-types';
import type { Quality } from '../../engine/mats';
import type { BarLife } from './life';
import type { BarPlayer } from './player';
import { OnlineTransport } from '../../../net/onlineTransport';
import type { Presence, TextLine } from '../../../net/transport';
import { CODE_RE, HANDLE_RE, INTERP_MS, EXTRAP_MS, type Anim } from '../../../net/roomProtocol';
import { FILTER_DEFAULT, MAX_LEN } from '../../../net/filter';

export const ROOMS_URL = String(import.meta.env.VITE_ROOMS_URL ?? '').trim();
const IOS_APP = String(import.meta.env.VITE_IOS_APP ?? '') === 'true';
/** this build can offer the friends test at all */
export const ONLINE_OFFERED = !!ROOMS_URL && !IOS_APP;
export const LABEL = 'Friends test · invite only · not a public server';
const RULES = 'ocu.rooms.rules', HANDLE = 'ocu.rooms.handle', CODE = 'ocu.rooms.code';
const REASONS = ['Hate or harassment', 'Threats', 'Sexual content', 'Spam', 'Something else'];
const TAG_FAR = 30;

export interface OnlineCtx {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement;
  player: BarPlayer; seats: Seat[]; life: BarLife;
  quality: () => Quality; peopleQuality: () => unknown;
  height: (x: number, z: number) => number;
  toast: (text: string, seconds?: number) => void;
  /** the bottom edge of the HUD's top row, in CSS pixels */
  topBottom: () => number;
  input: { enabled: boolean };
  closePause: () => void;
  you: { name: string; ch: string };
  /** the player's sign-in for the room server (null: not signed in). The tests put their own here */
  token: () => Promise<string | null>;
}
interface Remote {
  sid: string; handle: string; ch: string; p: Person | null; tag: HTMLButtonElement;
  buf: { t: number; x: number; z: number; h: number }[]; a: Anim; seat: number | null;
  body: { x: number; y: number; z: number; p?: Person }; shown: boolean;
}

const css = `
#netChip{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 58px);z-index:31;font:600 11px/1.2 system-ui,sans-serif;letter-spacing:.02em;color:#dff1ff;background:rgba(8,14,22,.78);border:1px solid rgba(140,200,255,.45);border-radius:999px;padding:5px 10px;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis}
.netTag{position:fixed;z-index:29;transform:translate(-50%,-100%);font:700 12px/1 system-ui,sans-serif;color:#06131f;background:#bfe6ff;border:0;border-radius:999px;padding:4px 9px 4px 7px;min-height:24px;cursor:pointer;white-space:nowrap;box-shadow:0 1px 6px rgba(0,0,0,.45)}
.netTag::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#0a7d3c;margin-right:5px;vertical-align:1px}
#netSheet{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(4,8,14,.62);padding:max(14px,env(safe-area-inset-top,0px)) 14px max(14px,env(safe-area-inset-bottom,0px))}
#netSheet.on{display:flex}
#netSheet .np{width:min(430px,100%);max-height:100%;overflow:auto;background:#101822;color:#e9f2fa;border:1px solid rgba(160,205,245,.28);border-radius:18px;padding:18px;font:400 15px/1.45 system-ui,sans-serif}
#netSheet h2{margin:0 0 4px;font:800 22px/1.15 system-ui,sans-serif}
#netSheet .lab{color:#9fd4ff;font-weight:700;font-size:12px;letter-spacing:.03em;margin:0 0 10px}
#netSheet label{display:block;font-size:13px;color:#b9c7d4;margin:10px 0 4px}
#netSheet input[type=text]{width:100%;box-sizing:border-box;font:600 16px system-ui,sans-serif;color:#fff;background:#0a1018;border:1px solid #33475a;border-radius:10px;padding:10px 12px}
#netSheet ul{margin:6px 0 0;padding-left:18px;font-size:13px;color:#c8d4df}
#netSheet .chk{display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:14px;color:#e9f2fa}
#netSheet .chk input{width:20px;height:20px;margin:1px 0 0}
#netSheet .row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
#netSheet button.b{flex:1 1 120px;min-height:44px;border-radius:12px;border:1px solid #3a5066;background:#18242f;color:#e9f2fa;font:700 15px system-ui,sans-serif;cursor:pointer}
#netSheet button.b.go{background:#bfe6ff;color:#06131f;border-color:#bfe6ff}
#netSheet button.b.bad{border-color:#b4545a;color:#ffd9dc}
#netSheet button.b:disabled{opacity:.5;cursor:default}
#netSheet .msg{min-height:20px;margin-top:10px;font-size:14px;color:#ffd08a}
#netSheet .who{margin:8px 0 0;padding:0;list-style:none}
#netSheet .who li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid rgba(255,255,255,.08);color:#e9f2fa;font-size:14px}
#netSheet .who button{min-height:32px;border-radius:9px;border:1px solid #3a5066;background:#18242f;color:#e9f2fa;font:600 13px system-ui,sans-serif;padding:0 10px;cursor:pointer}
#netSheet .fine{font-size:12px;color:#93a3b2;margin-top:10px}
`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ls = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage off */ } } };

export class BarOnline {
  t: OnlineTransport | null = null;
  private remotes = new Map<string, Remote>();
  private offs: (() => void)[] = [];
  private chip: HTMLDivElement; private sheet: HTMLDivElement; private layer: HTMLDivElement; private style: HTMLStyleElement;
  private v = new THREE.Vector3();
  private lineN = 0;
  private msg = '';
  private busy = false;
  private menuFor: string | null = null;
  private building = 0;
  /** what the suite reads */
  log: { texts: { from: string; handle: string; text: string; mine: boolean }[]; fixes: { why: string }[]; refused: { why: string }[]; closed: string; reported: number } = { texts: [], fixes: [], refused: [], closed: '', reported: 0 };

  constructor(private c: OnlineCtx) {
    this.style = document.createElement('style'); this.style.textContent = css; document.head.appendChild(this.style);
    this.chip = document.createElement('div'); this.chip.id = 'netChip'; this.chip.hidden = true; this.chip.setAttribute('role', 'status');
    this.layer = document.createElement('div'); this.layer.id = 'netTags';
    this.sheet = document.createElement('div'); this.sheet.id = 'netSheet'; this.sheet.setAttribute('role', 'dialog'); this.sheet.setAttribute('aria-modal', 'true'); this.sheet.setAttribute('aria-label', 'Online: friends test');
    document.body.append(this.chip, this.layer, this.sheet);
    this.sheet.addEventListener('click', (e) => this.onClick(e));
    this.sheet.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); });
    this.sheet.addEventListener('keyup', (e) => e.stopPropagation());
  }
  get online() { return !!this.t && this.t.connected; }
  get open() { return this.sheet.classList.contains('on'); }

  // ------------------------------------------------------------------------------------------- the panel
  show() { this.menuFor = null; this.msg = ''; this.c.closePause(); this.sheet.classList.add('on'); this.c.input.enabled = false; this.render(); (this.sheet.querySelector('input,button') as HTMLElement | null)?.focus(); }
  close() { this.sheet.classList.remove('on'); this.menuFor = null; this.c.input.enabled = true; this.c.canvas.focus?.(); }
  private render() {
    const t = this.t, on = this.online;
    let h = `<div class="np"><h2>Online</h2><p class="lab">${esc(LABEL)}</p>`;
    if (this.menuFor) {
      const r = this.remotes.get(this.menuFor);
      h += r ? `<p><b>${esc(r.handle)}</b></p><div class="row"><button class="b bad" data-act="block">Block</button></div><p class="fine">Blocking hides you from each other, both ways, here and next time.</p>
        <label>Report ${esc(r.handle)} for</label><div class="row">${REASONS.map((x, i) => `<button class="b" data-act="report" data-i="${i}">${esc(x)}</button>`).join('')}</div>
        <p class="fine">A report sends the room's own copy of this player's last lines to the game's moderator. Nothing else about you is sent.</p>` : '<p>That player has left.</p>';
      h += `<div class="row"><button class="b" data-act="back">Back</button></div>`;
    } else if (on && t) {
      h += `<p>You are in room <b>${esc(t.room.split(':').pop() ?? '')}</b> as <b>${esc(this.myHandle)}</b>.</p>
        <p><b>${t.players}</b> of ${t.cap} players · <b>${t.guests}</b> guests (simulated)</p>
        <ul class="who">${[...this.remotes.values()].map((r) => `<li><span>${esc(r.handle)}</span><button data-act="menu" data-sid="${esc(r.sid)}">Block or report</button></li>`).join('') || '<li><span>Nobody else is here yet. Share your invite code with a friend.</span></li>'}</ul>`;
      if (t.blockedList.length) h += `<label>Blocked players</label><ul class="who">${t.blockedList.map((b) => `<li><span>${esc(b.handle || 'A player')}</span><button data-act="unblock" data-ref="${esc(b.ref)}">Unblock</button></li>`).join('')}</ul>`;
      if (t.muted) h += `<p class="msg">Your text is muted for now: several players reported it. A moderator will look.</p>`;
      h += `<div class="row"><button class="b bad" data-act="leave">Leave the room</button><button class="b go" data-act="close">Back to the bar</button></div>
        <p class="fine">Text reaches players within about 65 ft. It is filtered on the server and is not stored. Tap a player's name tag to block or report them.</p>`;
    } else {
      const d = this.draft, agreed = d ? d.agreed : ls.get(RULES) === '1';
      h += `<p>Walk, sit and chat in Vega &amp; Vinnie's with friends who have the same invite code. You need to be signed in (the game's Store, Account) and 13 or over.</p>
        <label for="netHandle">Your name here (2 to 16 letters or numbers)</label><input id="netHandle" type="text" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d ? d.handle : ls.get(HANDLE) || this.c.you.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 16))}">
        <label for="netCode">Invite code</label><input id="netCode" type="text" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(d ? d.code : ls.get(CODE))}">
        <label>The rules</label><ul><li>Be decent. No hate, threats, sexual content or bullying: zero tolerance.</li><li>No phone numbers, emails, links or social handles.</li><li>Block or report anyone from their name tag. Reports are reviewed within a day.</li><li>Text is filtered on the server. Nothing is recorded.</li></ul>
        <label class="chk"><input id="netAgree" type="checkbox" ${agreed ? 'checked' : ''}><span>I agree to the rules, and I am 13 or over.</span></label>
        <div class="row"><button class="b" data-act="close">Not now</button><button class="b go" data-act="join" ${this.busy ? 'disabled' : ''}>${this.busy ? 'Joining…' : 'Join the room'}</button></div>`;
    }
    h += `<p class="msg" role="alert">${esc(this.msg)}</p></div>`;
    this.sheet.innerHTML = h;
  }
  private onClick(e: Event) {
    if (e.target === this.sheet) return this.close();
    const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLButtonElement | null; if (!b) return;
    const act = b.dataset.act!;
    if (act === 'close') return this.close();
    if (act === 'back') { this.menuFor = null; return this.render(); }
    if (act === 'leave') { this.leave(); this.msg = 'You left the room.'; return this.render(); }
    if (act === 'menu') { this.menuFor = b.dataset.sid!; return this.render(); }
    if (act === 'unblock') { this.t?.unblock(b.dataset.ref!); return; }
    if (act === 'block' && this.menuFor) { const r = this.remotes.get(this.menuFor); this.block(this.menuFor); this.menuFor = null; this.msg = r ? `${r.handle} is blocked.` : ''; return this.render(); }
    if (act === 'report' && this.menuFor) { this.report(this.menuFor, REASONS[Number(b.dataset.i)] ?? ''); this.menuFor = null; this.msg = 'Report sent. Thank you.'; return this.render(); }
    if (act === 'join') {
      const handle = (this.sheet.querySelector('#netHandle') as HTMLInputElement).value.trim(), code = (this.sheet.querySelector('#netCode') as HTMLInputElement).value.trim().toUpperCase();
      const agreed = (this.sheet.querySelector('#netAgree') as HTMLInputElement).checked;
      this.draft = { handle, code, agreed };                 // what was typed stays in the boxes when the panel is drawn again
      if (!HANDLE_RE.test(handle)) { this.msg = 'Pick a name of 2 to 16 letters or numbers.'; return this.render(); }
      if (!CODE_RE.test(code)) { this.msg = 'Type the invite code your friend gave you.'; return this.render(); }
      if (!agreed) { this.msg = 'Tick the box to agree to the rules first.'; return this.render(); }
      ls.set(RULES, '1'); ls.set(HANDLE, handle); ls.set(CODE, code);
      void this.join(code, handle).then((why) => { if (!why) this.close(); });
    }
  }
  private myHandle = '';
  private draft: { handle: string; code: string; agreed: boolean } | null = null;

  // ------------------------------------------------------------------------------------------- joining and leaving
  /** '' when in, else the words why not */
  async join(code: string, handle: string): Promise<string> {
    if (this.busy) return 'Already joining.';
    this.leave();
    this.busy = true; this.msg = ''; if (this.open) this.render();
    const done = (why: string) => { this.busy = false; this.msg = why; if (this.open) this.render(); return why; };
    const token = await this.c.token();
    if (!token) return done('Sign in first (the game\'s Store, Account). Online play needs an account.');
    const t = new OnlineTransport(ROOMS_URL);
    const why = await t.open({ token, venue: 'vv', code, handle, ch: this.c.you.ch });
    if (why) return done(why);
    this.t = t; this.myHandle = handle; this.log.closed = '';
    this.offs = [
      t.on('presence', (p) => this.onPresence(p)),
      t.on('leave', (sid) => this.drop(sid)),
      t.on('text', (m) => this.onText(m)),
      t.onRoom('room', (r) => { this.c.life.crowd?.setPlayers(r.players); this.paintChip(); if (this.open) this.render(); }),
      t.onRoom('correction', (f) => this.onFix(f)),
      t.onRoom('closed', (w) => { this.log.closed = w; this.c.toast(w, 6); this.teardown(); }),
      t.onRoom('blocked', () => { if (this.open) this.render(); }),
      t.onRoom('muted', (on) => { if (on) this.c.toast('Your text is muted for now: several players reported it.', 6); }),
      t.onRoom('refused', (r) => { this.log.refused.push({ why: r.why }); this.c.toast(r.why === 'rate' ? 'One sec · you are sending lines too fast' : r.why === 'muted' ? 'Your text is muted for now.' : 'That line was not sent: it broke the rules.', 3); }),
      t.onRoom('reported', () => { this.log.reported++; }),
    ];
    for (const p of t.peers()) this.onPresence(p);
    this.c.life.crowd?.setPlayers(t.players);
    this.c.life.net = (text) => this.say(text);
    t.level(FILTER_DEFAULT);
    t.join(t.room, () => this.me());
    this.paintChip();
    this.c.toast(`You joined the room. ${LABEL}.`, 5);
    return done('');
  }
  leave() { if (!this.t) return; const t = this.t; this.teardown(); t.leave(); }
  private teardown() {
    for (const f of this.offs) f(); this.offs = [];
    for (const sid of [...this.remotes.keys()]) this.drop(sid);
    this.t = null; this.c.life.net = null;
    this.c.life.crowd?.setPlayers(0);
    this.chip.hidden = true;
    if (this.open) this.render();
  }
  private paintChip() { const t = this.t; if (!t) return; this.chip.hidden = false; this.chip.textContent = `${LABEL} · ${t.players} here`; }
  private me(): Presence {
    const p = this.c.player, seat = p.seat ? p.seat.id : null;
    return { id: this.t?.id ?? '', handle: this.myHandle, x: p.x, y: 0, z: p.z, h: p.heading, v: p.speed, car: '', mode: 'other', voice: false, talking: false, t: performance.now(), kind: 'foot', ch: this.c.you.ch, seat, anim: seat !== null ? 'sit' : p.speed > 0.15 ? 'walk' : 'idle' };
  }
  private onFix(f: { x: number; z: number; h: number; seat: number | null; why: string }) {
    const p = this.c.player; this.log.fixes.push({ why: f.why });
    if (f.seat === null) { if (p.seat) p.seat = null; p.place(f.x, f.z); }
    else { const s = this.c.seats[f.seat]; if (s && p.seat !== s) p.sit(s, false); }
    this.c.toast(f.why === 'seat' ? 'That seat is taken.' : 'The room put you back where it last saw you.', 3);
  }

  // ------------------------------------------------------------------------------------------- text, block, report
  /** your line, to the room (it comes back filtered, and that is what shows over your head) */
  say(raw: string): boolean {
    const t = this.t; if (!t || !t.connected) return false;
    const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN); if (!text) return false;
    const m: TextLine = { id: `${t.id.slice(0, 6)}-${++this.lineN}`, from: t.id, handle: this.myHandle, text, at: { x: this.c.player.x, y: 0, z: this.c.player.z }, t: performance.now() };
    t.sendText(m);
    return true;
  }
  private onText(m: TextLine) {
    const mine = m.from === this.t?.id;
    this.log.texts.push({ from: m.from, handle: m.handle, text: m.text, mine }); if (this.log.texts.length > 40) this.log.texts.shift();
    if (mine) { this.c.life.sayBubble({ kind: 'you' }, 'You', m.text); return; }
    const r = this.remotes.get(m.from); if (!r) return;
    this.c.life.sayBubble({ kind: 'staff', body: r.body }, r.handle, m.text);
  }
  block(sid: string) { const t = this.t; if (!t) return; t.block({ from: t.id, to: sid, on: true }); this.drop(sid); }
  report(sid: string, why: string) { this.t?.report(sid, why); }

  // ------------------------------------------------------------------------------------------- the other players
  private onPresence(p: Presence) {
    let r = this.remotes.get(p.id);
    const now = performance.now();
    if (!r) {
      const tag = document.createElement('button'); tag.type = 'button'; tag.className = 'netTag'; tag.textContent = p.handle; tag.setAttribute('aria-label', `${p.handle}, a player. Block or report`); tag.style.display = 'none';
      tag.addEventListener('click', () => { this.show(); this.menuFor = p.id; this.render(); });
      this.layer.appendChild(tag);
      r = { sid: p.id, handle: p.handle, ch: p.ch ?? '', p: null, tag, buf: [], a: 'idle', seat: null, body: { x: p.x, y: 0, z: p.z }, shown: false };
      this.remotes.set(p.id, r);
      if (this.open) this.render();
    }
    const seat = p.seat ?? null;
    if (seat !== r.seat) { if (r.seat !== null) this.c.life.crowd?.playerSeat(r.seat, null, r.sid); if (seat !== null) this.c.life.crowd?.playerSeat(seat, r.sid, r.sid); r.seat = seat; r.buf.length = 0; }
    r.a = p.anim ?? 'idle';
    r.buf.push({ t: now, x: p.x, z: p.z, h: p.h }); if (r.buf.length > 12) r.buf.shift();
  }
  private drop(sid: string) {
    const r = this.remotes.get(sid); if (!r) return;
    if (r.seat !== null) this.c.life.crowd?.playerSeat(r.seat, null, r.sid);
    if (r.p) { this.c.scene.remove(r.p.group); r.p.dispose(); }
    r.tag.remove(); this.remotes.delete(sid);
    if (this.menuFor === sid) this.menuFor = null;
    if (this.open) this.render();
  }
  /** a seat another player sits in (the page's own Sit asks) */
  seatTaken(id: number) { for (const r of this.remotes.values()) if (r.seat === id) return true; return false; }
  private build(r: Remote) {
    const id = (castById(r.ch) ? r.ch : 'marcus-bell') as CastId;
    const p = buildPerson({ ...castPerson(id), quality: this.c.peopleQuality() as never, lod: 1 as const });
    p.group.name = 'net-player'; p.group.userData.group = 'people';
    p.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.frustumCulled = false; } });
    this.c.scene.add(p.group); r.p = p; r.body.p = p;
  }
  /** once a frame, after your own avatar moved: every other player between two known positions, 150 ms back */
  frame(dt: number) {
    if (!this.remotes.size) return;
    const T = performance.now() - INTERP_MS, cam = this.c.camera, W = innerWidth, H = innerHeight;
    this.building = 0;
    for (const r of this.remotes.values()) {
      if (!r.p) { if (this.building++ > 0) continue; this.build(r); }   // one body a frame
      const b = r.buf; if (!b.length) continue;
      let x = b[b.length - 1].x, z = b[b.length - 1].z, h = b[b.length - 1].h, moving = false;
      if (b.length >= 2) {
        let i = b.length - 1; while (i > 0 && b[i - 1].t > T) i--;
        const A = b[Math.max(0, i - 1)], B = b[i];
        if (T >= B.t) {                                             // past the newest: carry on a little, then stand
          const P = b[b.length - 2], L = b[b.length - 1], span = Math.max(1, L.t - P.t), k = Math.min(EXTRAP_MS, T - L.t) / span;
          if (T - L.t < EXTRAP_MS && span < 400) { x = L.x + (L.x - P.x) * k; z = L.z + (L.z - P.z) * k; moving = Math.hypot(L.x - P.x, L.z - P.z) > 0.02; }
        } else if (B.t > A.t) {
          const k = Math.min(1, Math.max(0, (T - A.t) / (B.t - A.t)));
          x = A.x + (B.x - A.x) * k; z = A.z + (B.z - A.z) * k;
          let dh = B.h - A.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); h = A.h + dh * k;
          moving = Math.hypot(B.x - A.x, B.z - A.z) / ((B.t - A.t) / 1000) > 0.15;
        }
      }
      const seat = r.seat !== null ? this.c.seats[r.seat] : null;
      if (seat) { x = seat.x; z = seat.z; }
      const y = seat ? Math.max(-0.1, seat.y - 0.47) : this.c.height(x, z);
      r.body.x = x; r.body.y = y; r.body.z = z;
      const p = r.p!;
      p.group.position.set(x, y, z); p.group.rotation.y = h;
      p.play(seat ? 'sit' : moving ? 'walk' : 'idle');
      p.group.userData.floor = this.c.height(x, z);
      p.update(dt);
      // the name tag over the head: players carry one, simulated guests never do
      this.v.set(x, y + (seat ? 1.45 : 1.98), z);
      const d = this.v.distanceTo(cam.position);
      this.v.project(cam);
      // (not over the HUD's top row: Tonight, Mood, pause and this room's label sit there)
      const vis = this.v.z > -1 && this.v.z < 1 && d < TAG_FAR && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05 && (-this.v.y * 0.5 + 0.5) * H - 30 > this.c.topBottom() + 30;
      if (vis) { r.tag.style.display = ''; r.tag.style.left = ((this.v.x * 0.5 + 0.5) * W).toFixed(1) + 'px'; r.tag.style.top = ((-this.v.y * 0.5 + 0.5) * H - 6).toFixed(1) + 'px'; }
      else if (r.shown) r.tag.style.display = 'none';
      r.shown = vis;
    }
  }

  /** for the suite: what this page believes */
  state() {
    const t = this.t;
    return {
      online: this.online, label: this.chip.hidden ? '' : this.chip.textContent, room: t?.room ?? '', sid: t?.id ?? '', handle: this.myHandle, players: t?.players ?? 0, guests: t?.guests ?? 0, cap: t?.cap ?? 0,
      others: [...this.remotes.values()].map((r) => ({ sid: r.sid, handle: r.handle, ch: r.ch, x: +r.body.x.toFixed(2), z: +r.body.z.toFixed(2), seat: r.seat, anim: r.a, built: !!r.p, inScene: !!r.p && r.p.group.parent === this.c.scene, tag: r.tag.style.display !== 'none' ? r.tag.textContent : '' })),
      blocked: t?.blockedList ?? [], muted: t?.muted ?? false, sent: t?.sent ?? 0, received: t?.received ?? 0, log: this.log,
    };
  }
  dispose() { this.leave(); this.chip.remove(); this.layer.remove(); this.sheet.remove(); this.style.remove(); }
}
