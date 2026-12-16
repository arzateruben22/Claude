// Numbers and times the way the house's screens print them. Every timer is the time shown (section 10.1): whole
// minutes, no seconds ticking, no "almost done" wording.

export const cash = (n: number) => `${Math.floor(n).toLocaleString('en-US')} cash`;
export const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** "2 h 41 min", "45 min", "less than a minute"; whole minutes, rounded up so "0 min" never shows while waiting */
export function left(ms: number): string {
  if (ms <= 0) return 'ready';
  const m = Math.ceil(ms / 60000);
  if (m < 1) return 'less than a minute';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
/** a crate's unlock time from data.json minutes: "3 h", "24 h", "opens at once" */
export const unlockTime = (mins: number) => (mins <= 0 ? 'opens at once' : mins % 60 ? left(mins * 60000) : `${mins / 60} h`);

/** "7:42 PM", or "Tue 7:42 PM" when it isn't today */
export function clock(at: number, now: number): string {
  const d = new Date(at), n = new Date(now);
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === n.toDateString() ? t : `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${t}`;
}
/** "Dec 14" */
export const day = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
