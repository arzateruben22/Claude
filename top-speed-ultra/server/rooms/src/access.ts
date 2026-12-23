// Who may drive online, and the rooms' other settings. Every one fails shut: a missing or misspelled value lets nobody
// in, or keeps the smaller number.
import { drivePolicy, isTester, standing, standings, UUID, type Env } from './store';
import type { HubOptions } from '../../drive/hub';

export const STEPS = ['off', 'owner', 'testers', 'everyone'] as const;
export type Step = typeof STEPS[number];

const owners = (env: Env) => (env.DRIVE_OWNER_ACCOUNTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** the step in force. 'owner' needs one or two real account ids; ULTRA_OFF with 'social' in it closes every step */
export function access(env: Env): Step {
  if (env.ULTRA_OFF?.split(',').some((s) => s.trim() === 'social')) return 'off';
  const step = STEPS.find((s) => s === env.ONLINE_ACCESS?.trim()) ?? 'off';
  const ids = owners(env);
  if (ids.length > 2 || !ids.every((s) => UUID.test(s)) || (step === 'owner' && !ids.length)) return 'off';
  return step;
}
/** the step lets this account in. Its age and standing are asked separately, at every step (drivePolicy, standing) */
export async function admitted(env: Env, uid: string) {
  switch (access(env)) {
    case 'everyone': return true;
    case 'testers': return owners(env).includes(uid) || await isTester(env, uid);
    case 'owner': return owners(env).includes(uid);
    default: return false;
  }
}
/** the account may drive online now: its access step, its age and social setting, no ban. A reason when it may not */
export async function mayDrive(env: Env, uid: string) {
  if (!await admitted(env, uid)) return { reason: 'policy' };
  const [principal, st] = await Promise.all([drivePolicy(env, uid), standing(env, uid, Date.now())]);
  return !principal ? { reason: 'policy' } : st.banned ? { reason: 'banned' } : { principal };
}
/** the same questions for everybody already driving in one room */
export async function mayStay(env: Env, uids: string[]) {
  const step = access(env), { out, blocks, testers } = await standings(env, uids, Date.now(), step === 'testers');
  for (const uid of uids) if (step !== 'everyone' && !owners(env).includes(uid) && !testers.has(uid)) out.set(uid, 'policy');
  return { out, blocks };
}
/** the kill switch: any text under 'drive-off'. A store that does not answer counts as pressed */
export async function killed(env: Env) {
  if (!env.MOD) return false;
  try { return !!(await env.MOD.get('drive-off')); } catch { return true; }
}
export function hubOptions(env: Env): HubOptions {
  const min = Number(env.ONLINE_IDLE_MIN || 5);
  return { tune: env.ROOM_TUNE?.trim() === 'unleashed' ? 'unleashed' : 'race', idleMs: (min >= 1 && min <= 30 ? min : 5) * 60_000 };
}
