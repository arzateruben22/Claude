// The first time you pick up each power-up: its icon and a few words saying what it does (owner, 2026-12-23: "Make the
// power ups have a text icon the 1st time you pick them up talking you what it does - it should en short and brief").
// Once per power-up, ever, on this device; then the game is quiet about it. It goes through the one notice queue
// (noticeQueue.ts), in the drive's own place, so it is never over the road or the controls. Remembered when it has come on
// screen, not when it was asked for: one a run's end swept away unread shows the next time.

import type { PowerId } from '../game/Game';
import { GEMS_ON } from '../platform';
import type { Ico } from './Icons';

const KEY = 'tsu.powerups.seen';
export const POWER_TIP_MS = 3600;
/** the icon, its colour (the one the thing has on the road), its name, and what it does: on a phone, and with a keyboard */
export const POWER_TIPS: Record<PowerId, { icon: Parameters<typeof Ico>[0]['name']; color: string; name: string; tap: string; key?: string }> = {
  clear: { icon: 'road', color: '#ffd166', name: 'Clear Path', tap: 'Tap it: traffic moves over', key: 'Press F: traffic moves over' },
  focus: { icon: 'focus', color: '#b9a6ff', name: 'Focus Time', tap: 'Tap it: the world slows down', key: 'Press F: the world slows down' },
  grip: { icon: 'grip', color: '#7dffa8', name: 'Locked In', tap: 'Tap it: extra grip', key: 'Press F: extra grip' },
  nitro: { icon: 'flame', color: '#4fd8ff', name: 'Nitro', tap: 'A burst of speed' },
  pilot: { icon: 'auto', color: '#7af0ff', name: 'Autopilot', tap: 'It drives. Push hard to take over' },
  loop: { icon: 'loop', color: '#ffd166', name: 'Golden Ribbon', tap: GEMS_ON ? 'Steer to grab the gems' : 'Steer to grab the cash' },
};

const read = (): Set<string> => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } };
// (kept here too: with storage off it is still once a visit)
const seen = read();
const asked = new Set<PowerId>();
/** this power-up's words, or null once they have been shown (or are waiting to be) */
export function powerTip(id: PowerId, touch: boolean) {
  if (seen.has(id) || asked.has(id)) return null;
  const t = POWER_TIPS[id];
  asked.add(id);
  return { text: `${t.name} · ${touch ? t.tap : t.key ?? t.tap}`, icon: t.icon, color: t.color };
}
/** it came on screen: never again. `shown` false: it went unread, so the next one says it */
export function powerTipDone(id: PowerId, shown: boolean) {
  asked.delete(id);
  if (!shown) return;
  seen.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch { /* a convenience */ }
}
