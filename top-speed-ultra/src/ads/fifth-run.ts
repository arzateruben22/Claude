// The counting rule for the full-screen ad after every 5th run, and who may see it (owner, 2026-12-23, "Yes":
// owner-refs/DECISIONS.md; CLAUDE.md "Ads"; PROJECT_OC_ADS.md). Pure, so node can test it (tests/ads-fifth-run.mjs):
// no page, no storage and no clock in here. The timing on the results screen is results-ad.ts.
//
//   a play   one finished run that ended on the results screen, in a scored mode (Pursuit, its street chases included).
//            Free Drive never counts (Cops & Robbers is a round inside Free Drive: its result is a small card over a
//            drive that goes on, not a results screen), nor does a run left by Restart or Main menu.
//   the ad   due at the 5th play, then at every 5th since the last one shown. Not shown (no ad ready, the player tapped
//            on, a continue ad in that run): still due, at the next play's results.

export const EVERY = 5;
/** how long the results are up and readable before the ad (ms) */
export const READ_MS = 1500;

/** the saved count: plays since the last ad. Missing or broken storage reads as none, so the wait starts again */
export function readCount(raw: string | null | undefined): number {
  if (!raw || !/^\d{1,9}$/.test(raw)) return 0;
  return Number(raw);
}
export const isPlay = (r: { mode: string; deviceRun?: boolean }) => r.mode !== 'free' && !r.deviceRun;
export const isDue = (count: number) => count >= EVERY;
/** the next play's results may show one: time to have an ad ready */
export const isSoon = (count: number) => count >= EVERY - 1;

/** what this device knows about the player */
export interface Player {
  /** the tracking and consent questions are answered: no ad is asked for before that */
  consented: boolean;
  /** Remove Ads, or the Club's ad-free months */
  noAds: boolean;
  /** the store's own rows (src/store/entitlements.ts list()): every one of them comes from a purchase. A car earned by driving,
   *  an owner's or a tester's unlock never writes one */
  owned: readonly { test?: boolean }[];
  /** the gem wallet (src/ultra/wallet.ts), or null while it can't be read: then nobody is shown an ad they may have paid to lose */
  wallet: { purchased: number; history: readonly { id: string; cents: number }[]; refunds: readonly { id: string; status: string }[] } | null;
  /** a real purchase seen on this device before (kept through a sign-out) */
  before: boolean;
}
/** has this player bought anything: a store item, a gem pack, the starter pack, the pass or the Club */
export const hasBought = (p: Player) => p.before || p.owned.length > 0 || (!!p.wallet && (p.wallet.purchased > 0
  || p.wallet.history.some((h) => h.cents > 0 && !p.wallet!.refunds.some((r) => r.id === h.id && r.status === 'reversed'))));
export const maySee = (p: Player) => p.consented && !p.noAds && !!p.wallet && !hasBought(p);

/** The memory of a real purchase, so signing out does not bring the ads back (live builds only; test purchases are never
 *  remembered). `note` is called at every change of what the player owns, not only when an ad is due: the player may sign out
 *  long before that. `saved` is what the device remembered; `save` writes it. Storage off: it holds for this session. */
export function purchaseMemory(live: boolean, saved: boolean, save: () => void) {
  let known = live && saved;
  return {
    known: () => known,
    note(p: Player) {
      if (!live || known || !hasBought({ ...p, before: false, owned: p.owned.filter((o) => !o.test) })) return;
      known = true; save();
    },
  };
}
