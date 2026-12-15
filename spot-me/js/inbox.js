/* Spot Me: the one poll and the server's clock (SPEC 5.1).

   One timer calls api.pulse(): every 30 s while the Feed shows, 60 s on any other view, 120 s after 5 minutes without a
   tap or scroll; only while the page is visible. Signed out: once on load and every 60 s on the Feed (for the counts).
   It fires at once when the page comes back and when the phone is back online, and stops on pagehide. Its answer feeds
   the presence strip and my status (js/online.js); later slices hang the Sessions badge on the same answer.

   serverNow() = Date.now() + the skew measured from each answer's `now`, so countdowns follow the server's clock. */

import { api, signedIn, viewerTz } from "./api.js";
import { PRESENCE } from "./levels.js";

let skew = 0;
/** The server's clock, as far as this page can tell (ms). */
export const serverNow = () => Date.now() + skew;

const IDLE_MS = 5 * 60000, IDLE_SEC = 120;

/**
 * view() → the view showing now ("feed", "partners", …). onAnswer(answer, sent) after every pulse; onFail(n) after the
 * n-th poll in a row that failed (a status change that fails is the caller's to show). Returns
 * { pulse(body) → Promise<answer>, kick(), viewChanged() }.
 */
export function initInbox({ view, onAnswer = () => {}, onFail = () => {} }) {
  let timer = 0, lastAct = Date.now(), fails = 0, tzSent = false;
  // answers can land out of order (a slow heartbeat, then a tap): only the newest is drawn, and a heartbeat that left
  // before the latest status tap never overwrites the tap's answer
  let seq = 0, shown = 0, lastSet = 0;
  const seconds = () => {
    if (!signedIn()) return view() === "feed" ? PRESENCE.idleSec : 0;
    if (Date.now() - lastAct > IDLE_MS) return IDLE_SEC;
    return view() === "feed" ? PRESENCE.pollSec : PRESENCE.idleSec;
  };
  function schedule() {
    clearTimeout(timer); timer = 0;
    if (document.visibilityState !== "visible") return;
    const s = seconds();
    if (s) timer = setTimeout(kick, s * 1000);
  }
  async function pulse(body = {}) {
    const sent = { ...body };
    if (!tzSent && signedIn()) sent.tz = viewerTz;   // the first pulse of a visit carries the phone's zone (quiet hours later)
    const t0 = Date.now(), n = ++seq;
    if (body.set) lastSet = n;
    try {
      const r = await api.pulse(sent);
      if (sent.tz) tzSent = true;
      const at = r && Date.parse(r.now);
      if (Number.isFinite(at)) skew = at - (t0 + Date.now()) / 2;
      fails = 0;
      if (n < shown || (!body.set && n < lastSet)) return r;   // older than what is shown: dropped
      shown = n;
      onAnswer(r || {}, body);
      return r;
    } catch (e) {
      if (!body.set) { fails++; onFail(fails); }
      throw e;
    } finally { schedule(); }
  }
  function kick() { pulse().catch(() => {}); }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") kick(); else { clearTimeout(timer); timer = 0; } });
  addEventListener("online", kick);
  addEventListener("pageshow", (e) => { if (e.persisted) kick(); });
  addEventListener("pagehide", () => { clearTimeout(timer); timer = 0; });
  const touched = () => { const idle = Date.now() - lastAct > IDLE_MS; lastAct = Date.now(); if (idle) kick(); };
  for (const ev of ["pointerdown", "keydown", "scroll"]) addEventListener(ev, touched, { passive: true, capture: true });
  return { pulse, kick, viewChanged: schedule };
}
