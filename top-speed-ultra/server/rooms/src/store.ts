// The room server's calls to Supabase (fetch only, no SDK, as server/supabase/functions/_shared/store.ts). The
// service key lives in the Worker's secrets and never reaches a player. Tables: server/supabase/migrations/0011_rooms.sql.
import type { BlockRow, RoomStore } from './room';

export interface Env {
  ROOM: DurableObjectNamespace;
  DRIVE: DurableObjectNamespace;     // one object per Free Drive room, named by its invite code
  DIRECTORY: DurableObjectNamespace; // one object: seats, the total, the counts
  ONLINE_ACCESS?: string;            // a secret, so a deploy keeps it: off | owner | testers | everyone (access.ts)
  DRIVE_OWNER_ACCOUNTS?: string;     // the owner's list: at most two Supabase account ids, never delivered to a player
  ONLINE_CAP?: string;               // players online at once, 128 when unset
  ONLINE_IDLE_MIN?: string;          // minutes a parked car keeps its place
  ROOM_TUNE?: string;                // race | unleashed: the paid cars' tune in a room
  ONLINE_COUNTS_KEY?: string;        // opens the owner's counts page; no key, no page
  JOIN_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };   // Cloudflare's own rate limiter
  ULTRA_OFF?: string;
  MOD?: KVNamespace;                 // 'drive-off' (any text) stops the rooms; 'hate-list' is the bar fixture's (one term a line)
  SUPABASE_URL: string; SUPABASE_SERVICE_KEY: string; SUPABASE_ANON_KEY?: string;
  TICKET_SECRET: string;
  ALLOWED_ORIGINS?: string;          // comma-separated; '*' only for local tests
  TICKET_TTL_S?: string; FRIENDS_CAP?: string; HATE_WORDS?: string; JOIN_PER_MIN?: string;
  RESEND_API_KEY?: string; ALERT_EMAIL?: string; ALERT_FROM?: string;
}

const H = (env: Env, extra: Record<string, string> = {}) => ({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, 'Content-Type': 'application/json', ...extra });
const base = (env: Env) => env.SUPABASE_URL.replace(/\/+$/, '');
const DAY_MS = 86_400_000, REPORTS_A_DAY = 20, ALERT_MS = 6 * 3_600_000;   // one alert mail about one player in six hours
export const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// Only the authoritative account policy can open Free Drive. Unlike the
// legacy bar's self-declaration, Ultra policy cannot be edited by the player.
interface Policy { age_band:number; disabled:string[] }
const open = (p: Policy) => [13,18].includes(p.age_band) && Array.isArray(p.disabled) && !p.disabled.includes('social');
export async function drivePolicy(env: Env, uid: string) {
  const [p] = await rows<Policy>(env, 'ultra_policy?user_id=eq.' + uid + '&select=age_band,disabled');
  if (!p || !open(p)) return null;
  return { accountId:uid, social:true, ageBand:p.age_band === 18 ? '18+' as const : '13-17' as const };
}
/** on the owner's list of invited testers (room_testers, added by hand in the dashboard) */
export async function isTester(env: Env, uid: string) { return (await rows<{ user_id: string }>(env, `room_testers?user_id=eq.${uid}&select=user_id`))[0]?.user_id === uid; }

/** whose sign-in this is (Supabase Auth answers), or null */
export async function whoIs(env: Env, token: string): Promise<string | null> {
  const r = await fetch(`${base(env)}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
  if (r.status >= 500) throw new Error(`auth ${r.status}`);      // the service is down, not the sign-in
  if (!r.ok) return null;
  const u = (await r.json()) as { id?: string };
  return u.id && UUID.test(u.id) ? u.id : null;
}
async function rows<T>(env: Env, path: string): Promise<T[]> {
  const r = await fetch(`${base(env)}/rest/v1/${path}`, { headers: H(env), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return (await r.json()) as T[];
}
export async function is13(env: Env, uid: string) { return (await rows<{ is_13_plus: boolean }>(env, `profiles?id=eq.${uid}&select=is_13_plus`))[0]?.is_13_plus === true; }
// Bans are typed by hand. One is over only when its end can be read and has passed: 'infinity' and a slip of the keyboard hold.
const holds = (until: string | null, now: number) => !until || !(Date.parse(until) <= now);
/** the account's standing: banned from rooms, or its text muted */
export async function standing(env: Env, uid: string, now: number) {
  const live = (await rows<{ kind: string; until: string | null }>(env, `room_bans?user_id=eq.${uid}&select=kind,until`)).filter((b) => holds(b.until, now));
  return { banned: live.some((b) => b.kind === 'ban'), muted: live.some((b) => b.kind === 'mute') };
}
/** everybody in one room, asked again in three or four questions: why somebody may no longer drive, and today's blocks */
export async function standings(env: Env, uids: string[], now: number, listed: boolean) {
  const all = `in.(${uids.join(',')})`;
  const [policies, bans, blocks, testers] = await Promise.all([
    rows<Policy & { user_id: string }>(env, `ultra_policy?user_id=${all}&select=user_id,age_band,disabled`),
    rows<{ user_id: string; until: string | null }>(env, `room_bans?user_id=${all}&kind=eq.ban&select=user_id,until`),
    rows<DbBlock>(env, `room_blocks?or=(blocker.${all},blocked.${all})&select=id,blocker,blocked,blocked_handle`),
    listed ? rows<{ user_id: string }>(env, `room_testers?user_id=${all}&select=user_id`) : [],
  ]);
  const out = new Map<string, 'policy' | 'banned'>();
  for (const uid of uids) {
    const p = policies.find((x) => x.user_id === uid);
    if (!p || !open(p)) out.set(uid, 'policy');
    else if (bans.some((b) => b.user_id === uid && holds(b.until, now))) out.set(uid, 'banned');
  }
  return { out, blocks, testers: new Set(testers.map((t) => t.user_id)) };
}
/** why this report should not be filed: the same two people within a day, or too many from one account */
export async function reportLimit(env: Env, reporter: string, target: string, now: number): Promise<'reported' | 'rate' | null> {
  const mine = await rows<{ target: string }>(env, `room_reports?reporter=eq.${reporter}&created_at=gte.${encodeURIComponent(new Date(now - DAY_MS).toISOString())}&select=target&limit=${REPORTS_A_DAY}`);
  return mine.some((r) => r.target === target) ? 'reported' : mine.length >= REPORTS_A_DAY ? 'rate' : null;
}
/** an invite code, used once per account however often they rejoin */
export async function redeem(env: Env, code: string, uid: string) {
  const r = await fetch(`${base(env)}/rest/v1/rpc/redeem_invite`, { method: 'POST', headers: H(env), body: JSON.stringify({ p_code: code, p_user: uid }) });
  return r.ok && (await r.json()) === true;
}
interface DbBlock { id: string; blocker: string; blocked: string; blocked_handle: string }
const asRow = (b: DbBlock): BlockRow => ({ ref: b.id, blocker: b.blocker, blocked: b.blocked, handle: b.blocked_handle });
export async function blocksOf(env: Env, uid: string) { return (await rows<DbBlock>(env, `room_blocks?or=(blocker.eq.${uid},blocked.eq.${uid})&select=id,blocker,blocked,blocked_handle`)).map(asRow); }

export function roomStore(env: Env, now: () => number): RoomStore {
  return {
    async block(blocker, blocked, handle) {
      const r = await fetch(`${base(env)}/rest/v1/room_blocks?on_conflict=blocker,blocked`, { method: 'POST', headers: H(env, { Prefer: 'return=representation,resolution=merge-duplicates' }), body: JSON.stringify({ blocker, blocked, blocked_handle: handle }) });
      if (!r.ok) return null;
      const b = ((await r.json()) as DbBlock[])[0]; return b ? asRow(b) : null;
    },
    async unblock(blocker, ref) {
      if (!UUID.test(ref)) return null;
      const r = await fetch(`${base(env)}/rest/v1/room_blocks?id=eq.${ref}&blocker=eq.${blocker}`, { method: 'DELETE', headers: H(env, { Prefer: 'return=representation' }) });
      if (!r.ok) return null;
      const b = ((await r.json()) as DbBlock[])[0]; return b ? asRow(b) : null;
    },
    async report(x) {
      const r = await fetch(`${base(env)}/rest/v1/room_reports`, { method: 'POST', headers: H(env), body: JSON.stringify({ reporter: x.reporter, target: x.target, target_handle: x.targetHandle, room: x.room, reason: x.why, lines: x.lines.map((l) => ({ at: new Date(l.t).toISOString(), text: l.text })) }) });
      if (!r.ok) throw new Error(`report ${r.status}`);
      // three different reporters in a day: the target's text is muted until the owner has looked
      const since = new Date(now() - DAY_MS).toISOString();
      const day = await rows<{ reporter: string; created_at: string }>(env, `room_reports?target=eq.${x.target}&created_at=gte.${encodeURIComponent(since)}&select=reporter,created_at`);
      const who = new Set(day.map((q) => q.reporter)), told = day.filter((q) => Date.parse(q.created_at) > now() - ALERT_MS).length > 1;
      let muted = false;
      if (who.size >= 3) {
        const m = await fetch(`${base(env)}/rest/v1/room_bans`, { method: 'POST', headers: H(env), body: JSON.stringify({ user_id: x.target, kind: 'mute', reason: 'three reports in a day (automatic, until reviewed)', until: new Date(now() + 86_400_000).toISOString() }) });
        muted = m.ok;
      }
      // the owner's alert (decision 7: reviewed within 24 hours). No alert service set: the row is still in the queue
      if (env.RESEND_API_KEY && env.ALERT_EMAIL && !told) {
        await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env.ALERT_FROM || 'OC Ultra rooms <rooms@resend.dev>', to: [env.ALERT_EMAIL], subject: `Room report: ${x.targetHandle} (${x.why || 'no reason given'})`,
            text: `A player was reported in ${x.room}.\nReason: ${x.why || '(none)'}\nLines kept: ${x.lines.length}\n${muted ? 'Their text is now muted for 24 hours (three reporters).\n' : ''}\nOpen Supabase > Table Editor > room_reports to review.` }) }).catch(() => null);
      }
      return muted;
    },
  };
}
