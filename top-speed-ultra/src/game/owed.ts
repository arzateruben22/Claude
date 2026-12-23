// In-game cash owed for something the wallet holds (the Rooftop Key, 12,000 cash). The cash is in the player's save and
// the key in the wallet, two places that can part: a second tab saves its older copy, or the page closes between the two.
// So each purchase leaves a note of its own on this device before it is asked for, marked once the wallet's history has
// it, and the save carries how much of each note it has paid (`keyPaid`). Whichever copy of the save is written, it pays
// what it has not paid yet, once. Short of cash (it was spent in another tab), it pays what it has and the rest later.
const NOTE = 'tsu.owed.';
export const OWED_EVENT = 'tsu:owed';
export interface Payer { credits: number; keyPaid?: Record<string, number> }

/** before the wallet is asked. Throws if this device can't keep the note: then nothing is bought */
export function note(id: string, amount: number) { localStorage.setItem(NOTE + id, JSON.stringify({ n: amount, ok: 0 })); }
function notes(): { id: string; n: number; ok: number }[] {
  const out: { id: string; n: number; ok: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k?.startsWith(NOTE)) continue;
      const v = JSON.parse(localStorage.getItem(k) ?? 'null') as { n?: unknown; ok?: unknown } | null;
      if (typeof v?.n === 'number' && isFinite(v.n) && v.n > 0) out.push({ id: k.slice(NOTE.length), n: v.n, ok: v.ok ? 1 : 0 });
    }
  } catch { /* blocked storage keeps no notes, and no wallet either */ }
  return out;
}
/** the wallet as it now stands: each note whose purchase is in its history is owed from here on */
export function granted(history: readonly { id: string }[]) {
  let any = false;
  for (const o of notes()) if (!o.ok && history.some((h) => h.id === o.id)) { try { localStorage.setItem(NOTE + o.id, JSON.stringify({ n: o.n, ok: 1 })); any = true; } catch { /* asked again at the next load */ } }
  if (any && typeof dispatchEvent === 'function') dispatchEvent(new Event(OWED_EVENT));
}
/** pay what this copy of the save still owes; true if it changed */
export function settle(p: Payer): boolean {
  let any = false;
  for (const o of notes()) {
    const was = p.keyPaid?.[o.id] ?? 0, n = Math.min(o.n - was, Math.max(0, p.credits)); if (!o.ok || !(n > 0)) continue;
    p.credits -= n; (p.keyPaid ??= {})[o.id] = was + n; any = true;
  }
  return any;
}
/** another tab's note, or this one's */
export function onOwed(fn: () => void) {
  if (typeof addEventListener !== 'function') return;
  addEventListener(OWED_EVENT, fn); addEventListener('storage', (e) => { if (e.key?.startsWith(NOTE)) fn(); });
}
