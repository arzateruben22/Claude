/* Spot Me: the one poll and the server's clock (SPEC 5.1).

   One timer calls api.pulse(): every 30 s while the Feed shows, 60 s on any other view, 120 s after 5 minutes without a
   tap or scroll; only while the page is visible. Signed out: once on load and every 60 s on the Feed (for the counts).
   It fires at once when the page comes back and when the phone is back online, and stops on pagehide. Its answer feeds
   the presence strip and my status (js/online.js); later slices hang the Sessions badge on the same answer.

   serverNow() = Date.now() + the skew measured from each answer's `now`, so countdowns follow the server's clock. */

import { api, signedIn, viewerTz, demoRunOut, demoJump } from "./api.js";
import { gateModel, drawGate, tickGates } from "./gate.js";
import { PRESENCE, inboxBadge, primaryOf, countdown, levelById, fmtTime, minutesIn, ymdIn, zoneTag, whenLabel, CANCEL_REASONS, isLateCancel, LOCK, lockPhase, canRunLate, canCheckIn, LATE_BADGE, repostOf } from "./levels.js";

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

/* ════════════ Sessions is the inbox (SPEC 5.3, 5.4 at its slice-2 level, 5.1's badge) ════════════

   One read (api.sessions()) draws: Needs your answer (request cards: Lock in · Not this time, with a 5-second Undo),
   Locked in (one card per session I'm committed to: countdown, Add to calendar, Can't make it asked in place; a host's
   card carries Edit note or spots and Call it off, so a session has one card and one delete path, D45), Waiting (my
   requests, Withdraw), Review your partners (js/reviews.js), Your post (only while nobody is locked in), Recently (notice
   lines, read two seconds after the view is seen). primaryOf() picks the one coral on the screen. The Sessions tab carries
   the badge from inboxBadge(): a number while something needs an answer, a dot for unread news. */

const PASS_MS = 5000, SEEN_MS = 2000, TOLD_MS = 1600, RECENT_N = 10, RECENT_MAX = 20;

/** "12 min ago" for a notice line. */
export function agoLabel(at, now = Date.now()) {
  const m = Math.floor((now - Date.parse(at)) / 60000);
  if (!(m >= 1)) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}
/** The line above a session's request cards when more people asked than there are spots, or "". */
export function rivalsLine(asked, spots) {
  if (!(asked > spots) || spots < 1) return "";
  return `${asked} people asked for ${spots} spot${spots === 1 ? "" : "s"}. ${spots === 1 ? "Locking one in" : `Locking ${spots} in`} closes the others.`;
}

/** "Ana R. and Ben P." / "Ana R., Ben P. and Cal M." */
export const andList = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "");
/**
 * The confirm for Delete / Call it off (SPEC 5.3): { title, body } from who is locked in (names), how many are waiting,
 * and whether it starts within 2 hours. Live, people are told; the demo's sample people read nothing, so it says what
 * happens instead. A late call-off of someone locked in names the Shows up badge (LK5).
 */
export function offWords({ locked = [], waiting = 0, startsAt, now = Date.now(), live = false }) {
  const late = Date.parse(startsAt) - now < LOCK.lateCancelMin * 60000 && Date.parse(startsAt) > now;
  // only a lock ended late counts against the badge, so the clause comes only with someone locked in
  const lateLine = late ? ` It's less than 2 hours away.${locked.length ? ` ${LATE_BADGE.calloff}` : ""}` : "";
  const off = live ? "" : " The session comes off for everyone.";
  if (locked.length) {
    const who = locked.length === 1 ? `${locked[0]} is locked in` : `${andList(locked)} are locked in`;
    return { title: "Call it off?", body: (live ? `${who} and ${locked.length === 1 ? "will" : "will all"} be told now.` : `${who}.${off}`) + lateLine };
  }
  if (waiting > 0) {
    const who = waiting === 1 ? "1 person is waiting" : `${waiting} people are waiting`;
    return { title: "Delete this session?", body: (live ? `${who}. They'll be told it's off.` : `${who}.${off}`) + lateLine };
  }
  return { title: "Delete this session?", body: "It comes off the board straight away." };
}

/**
 * ctx: { $, esc, initials, toast, skel, view(), openMember(id), openCal(s), openPost(s), confirmBox, nav, card(s) (the
 * board's own session card, for Your post), whenOf(s), reviews ({ drawToReview() → items, setPrimary(on) }),
 * extras() (Test Days and the calendar feed), changed() (reload the board), live }.
 * Returns { refresh(), badge(counts), counts(c) (a pulse's inbox counts), flush(), scrollTo(id) }.
 */
export function initSessions(ctx) {
  const { $, esc, initials, toast } = ctx;
  let box = null, seq = 0, first = true, seenTimer = 0, recentAll = false, known = null;
  const passing = new Map();   // "sid|who" → { timer, name, told }: Not this time, inside its 5 seconds (or just told)
  const outOpen = new Set();   // locked cards whose Can't make it is open
  const outLate = new Set();   // ...whose server answered would_be_late: the late sentence is on screen, the next tap sends late_ok
  const outWhy = new Map();    // ...and the reason chip picked there (optional)
  const latePick = new Set();  // locked cards whose Running late chips are open
  /* the late sentence shows when the window says so (isLateCancel on the server's clock, re-checked every 30 s while the
     panel is open), or when the server said so; late_ok is sent exactly when it was on screen (LS7.2#100) */
  const lateNow = (l) => outLate.has(l.session.id) || (!!l.my_locked_at && isLateCancel(l.session.starts_at, l.my_locked_at, serverNow()));
  const onView = () => ctx.view() === "sessions" && document.visibilityState === "visible";

  /* ── the badge ── */
  function badge(counts) {
    const b = inboxBadge(counts || {});
    known = { todo: Number((counts || {}).todo) || 0, news: Number((counts || {}).news) || 0 };
    document.querySelectorAll("[data-todo-count]").forEach((el) => {
      el.textContent = b.text; el.hidden = !b.text && !b.dot; el.classList.toggle("is-dot", !b.text && b.dot);
      const a = el.closest("a");
      if (a) { if (b.label) a.setAttribute("aria-label", `Sessions, ${b.label}`); else a.removeAttribute("aria-label"); }
    });
  }
  /** A pulse's counts: the badge, and a fresh read when they moved while Sessions is open. */
  function counts(c) {
    if (!c) return;
    const moved = !known || known.todo !== c.todo || known.news !== c.news;
    badge(c);
    if (moved && ctx.view() === "sessions" && box) refresh();
  }

  /* ── drawing ── */
  const name = (p) => (p && p.name) || "Member";
  const sample = (p) => (p && p.sample ? ` <span class="pill pill-xs">Sample</span>` : "");
  const closesIn = (at) => { const c = countdown(at, serverNow()); return c.startsWith("in ") ? `Closes ${c}` : "Closing now"; };
  function answerHtml(list, primary) {
    const out = [];
    let i = 0;
    const groups = [];
    for (const a of list) {
      if (a.type === "ask") { groups.push({ ask: a.ask }); continue; }
      if (a.type === "keep" || a.type === "request_old") { groups.push({ keep: a }); continue; }
      if (a.type !== "request") continue;
      const g = groups.find((x) => x.sid === a.session.id);
      if (g) g.items.push(a); else groups.push({ sid: a.session.id, s: a.session, items: [a] });
    }
    for (const g of groups) {
      if (g.keep) {
        const coral = primary && primary.type === "answer" && i === 0;
        i++;
        out.push(keepCardHtml(g.keep, coral));
        continue;
      }
      if (g.ask) {
        const k = g.ask, p = passing.get(`ask|${k.id}`);
        const coral = !p && primary && primary.type === "answer" && i === 0;
        if (!p) i++;
        out.push(askCardHtml(k, p, coral));
        continue;
      }
      const spots = Math.max(0, (g.s.partners_wanted || 1) - ((g.s.partners || []).length));
      const line = rivalsLine(g.items.length, spots);
      if (line) out.push(`<li class="rq-rivals small muted" data-rivals="${esc(g.sid)}">${esc(line)}</li>`);
      for (const a of g.items) {
        const key = `${g.sid}|${a.from.id}`, p = passing.get(key);
        const coral = !p && primary && primary.type === "answer" && i === 0;
        if (!p) i++;   // a card inside its Undo hands the coral to the next one
        const lv = levelById(a.from.level);
        const acts = p ? (p.told ? `<p class="rq-told" role="status">Told ${esc(name(a.from))}, kindly.</p>`
          : `<p class="rq-passed" role="status">Passed. <button type="button" class="link-btn" data-act="undo">Undo</button></p>`)
          : `<button type="button" class="btn ${coral ? "btn-brand" : "btn-primary"} btn-sm" data-act="lock">Lock in</button>
             <button type="button" class="btn btn-secondary btn-sm" data-act="pass">Not this time</button>`;
        out.push(`<li class="card rq-card" data-sid="${esc(g.sid)}" data-who="${esc(a.from.id)}">
          <div class="rq-top"><button type="button" class="avatar rq-av" data-member="${esc(a.from.id)}"><span aria-hidden="true">${esc(initials(name(a.from)))}</span><span class="sr-only">${esc(name(a.from))}: see profile</span>${lv ? `<span class="dot ${esc(lv.id)}" aria-hidden="true"></span>` : ""}</button>
            <p class="rq-who"><button type="button" class="who" data-member="${esc(a.from.id)}">${esc(name(a.from))}</button>${lv ? ` <span class="muted">· ${esc(lv.name)}</span>` : ""}${a.from.shows_up ? ` <span class="pill pill-ok pill-xs">Shows up</span>` : ""}${sample(a.from)}</p></div>
          <p class="rq-what">wants to join ${esc(g.s.focus)} · ${esc(ctx.whenOf(g.s))}</p>
          <p class="rq-when small muted" data-closes="${esc(a.closes_at || "")}">${esc(closesIn(a.closes_at || g.s.starts_at))}</p>
          <div class="rq-acts">${acts}</div>
          <p class="form-error" role="alert"></p>
        </li>`);
      }
    }
    return out.join("");
  }
  /* an ask to train (SPEC 5.4, GC 3.6): Lock in · Another time · Can't; Can't has the same 5-second Undo, and its line
     carries "Only partners can ask me" (asks_from → connections, in place) */
  const askWhen = (k) => whenLabel(k.date, k.start_min, new Date(serverNow()), k.tz || viewerTz, viewerTz);
  const byLabel = (iso, tz) => { const t = new Date(Date.parse(iso)); return whenLabel(ymdIn(t, tz || viewerTz), minutesIn(t, tz || viewerTz), new Date(serverNow()), tz || viewerTz, viewerTz); };
  function askCardHtml(k, p, coral) {
    const w = k.with || {}, lv = levelById(w.level);
    const only = onlyDone ? `<span class="ak-done">Done.</span>` : `<button type="button" class="link-btn" data-act="ask-only">Only partners can ask me</button>`;
    const acts = p ? (p.told ? `<p class="rq-told" role="status">Told ${esc(name(w))}, kindly.</p>`
      : `<p class="rq-passed" role="status">Passed. <button type="button" class="link-btn" data-act="ask-undo">Undo</button></p><p class="ak-only">${only}</p>`)
      : `<button type="button" class="btn ${coral ? "btn-brand" : "btn-primary"} btn-sm" data-act="ask-lock">Lock in</button>
         <button type="button" class="btn btn-secondary btn-sm" data-act="ask-other">Another time</button>
         <button type="button" class="btn btn-secondary btn-sm" data-act="ask-cant">Can't</button>`;
    return `<li class="card rq-card ak-card" data-ask="${esc(k.id)}" data-who="${esc(w.id)}">
      <div class="rq-top"><button type="button" class="avatar rq-av" data-member="${esc(w.id)}"><span aria-hidden="true">${esc(initials(name(w)))}</span><span class="sr-only">${esc(name(w))}: see profile</span>${lv ? `<span class="dot ${esc(lv.id)}" aria-hidden="true"></span>` : ""}</button>
        <p class="rq-who"><button type="button" class="who" data-member="${esc(w.id)}">${esc(name(w))}</button> <span class="muted">asked you to train</span>${w.shows_up ? ` <span class="pill pill-ok pill-xs">Shows up</span>` : ""}${sample(w)}</p></div>
      <p class="rq-what">${esc(k.focus)} · ${esc(askWhen(k))} · ${esc(k.gym)}</p>
      <p class="rq-when small muted">Answer by ${esc(byLabel(k.expires_at, k.tz))}</p>
      <div class="rq-acts ak-acts">${acts}</div>
      <p class="form-error" role="alert"></p>
    </li>`;
  }
  let onlyDone = false;
  /* a keep offer (G7, GC 5): "Sam wants to keep you as a partner · trained together Dec 15": Keep · Not now. No note.
     An old request from before Keep reads "Earlier request" with the note it was sent with (already theirs to see). */
  const dayLabel = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };
  function keepCardHtml(a, coral) {
    const w = a.from || {}, lv = levelById(w.level), old = a.type === "request_old";
    const what = old ? "Earlier request to connect" : `wants to keep you as a partner${a.session && a.session.date ? ` · trained together ${dayLabel(a.session.date)}` : ""}`;
    return `<li class="card rq-card kp-row" data-keep="${esc(w.id)}" data-who="${esc(w.id)}">
      <div class="rq-top"><button type="button" class="avatar rq-av" data-member="${esc(w.id)}"><span aria-hidden="true">${esc(initials(name(w)))}</span><span class="sr-only">${esc(name(w))}: see profile</span>${lv ? `<span class="dot ${esc(lv.id)}" aria-hidden="true"></span>` : ""}</button>
        <p class="rq-who"><button type="button" class="who" data-member="${esc(w.id)}">${esc(name(w))}</button>${lv ? ` <span class="muted">· ${esc(lv.name)}</span>` : ""}${w.shows_up ? ` <span class="pill pill-ok pill-xs">Shows up</span>` : ""}${sample(w)}</p></div>
      <p class="rq-what">${esc(what)}</p>
      ${old && a.note ? `<p class="quote small">“${esc(a.note)}”</p>` : ""}
      <div class="rq-acts"><button type="button" class="btn ${coral ? "btn-brand" : "btn-primary"} btn-sm" data-act="keep-yes">${old ? "Accept" : "Keep"}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-act="keep-no">${old ? "Decline" : "Not now"}</button></div>
      <p class="form-error" role="alert"></p>
    </li>`;
  }
  /* PARTNERS (G7, GC D10): one row per partner (the last message, or when we trained), my offers still waiting as
     "Offered · waiting" with Withdraw. A row opens their profile; Message opens the thread (a dot while it's unread). */
  function partnerHtml(x) {
    const p = x.person || {}, lv = levelById(p.level);
    const line = x.offered ? "Offered · waiting" : x.last ? `${x.last.mine ? "You: " : ""}${x.last.body}` : x.since ? `Trained together ${dayLabel(x.since)}` : "Partner";
    const dot = x.unread > 0 ? `<span class="cx-dot" aria-hidden="true"></span><span class="sr-only"> (${x.unread} new)</span>` : "";
    return `<li class="pt-row${x.unread > 0 ? " is-unread" : ""}" data-who="${esc(p.id)}">
      <button type="button" class="pt-go" data-member="${esc(p.id)}"><span class="avatar" aria-hidden="true">${esc(initials(name(p)))}${lv ? `<span class="dot ${esc(lv.id)}"></span>` : ""}</span>
        <span class="pt-mid"><span class="pt-name">${esc(name(p))}${sample(p)}</span><span class="small muted pt-line">${esc(line)}</span></span></button>
      ${x.offered ? `<button type="button" class="link-btn pt-act" data-act="pt-withdraw">Withdraw</button>` : `<button type="button" class="link-btn pt-act" data-msg="${esc(p.id)}">Message${dot}</button>`}
    </li>`;
  }
  /* ── the Locked in card (SPEC 5.4), drawn from lockPhase() alone: ahead · soon · checkin · here · both (over: gone) ── */
  const allHere = (l) => (l.people || []).length > 0 && (l.people || []).every((p) => p.here);
  const phaseOf = (l) => lockPhase({ starts_at: l.session.starts_at, me_here: !!l.me_here, all_here: allHere(l) }, serverNow());
  const TICK = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  /** The person this card says "Dev" for: the host for a partner; the one partner (or "Maya +1") for a host. */
  const otherName = (l) => {
    const ppl = l.people || [];
    if (l.role !== "host") return name(l.session.host);
    return ppl.length > 1 ? `${name(ppl[0])} +${ppl.length - 1}` : name(ppl[0]);
  };
  /** The note line for a phase: who is here, who is late, who hasn't checked in yet; for a host of several, "2 of 4 here". */
  function noteOf(l, phase, several) {
    const ppl = l.people || [], s = l.session;
    const lateOne = ppl.find((p) => p.late && !p.here), hereOne = ppl.find((p) => p.here), notYet = ppl.filter((p) => !p.here).map(name);
    if (phase === "both") return ppl.length > 1 ? "Everyone's here. Go lift." : "Both here. Go lift.";
    if (phase === "here") { const w = andList(notYet); return `You're here. Waiting for ${w}${/\.$/.test(w) ? "" : "."}`; }   // "Dev P." ends the sentence itself
    if (several && phase === "checkin") return `${ppl.filter((p) => p.here).length + (l.me_here ? 1 : 0)} of ${ppl.length + 1} here`;
    if (lateOne) return `${name(lateOne)} is running ${lateOne.late} min late`;
    if (phase === "checkin") return hereOne ? `${name(hereOne)} is here` : `${andList(notYet)} ${notYet.length > 1 ? "haven't" : "hasn't"} checked in yet`;
    if (phase === "soon") {   // on the gym's clock, like the card's time and the server's "Check-in opens at" sentence; named when the viewer's clock differs
      const at = new Date(Date.parse(s.starts_at) - LOCK.checkinBeforeMin * 60000), tz = s.tz || viewerTz, min = minutesIn(at, tz), zone = zoneTag(ymdIn(at, tz), min, tz, viewerTz);
      return `Check-in opens ${fmtTime(min)}${zone ? ` ${zone}` : ""}`;
    }
    return "";
  }
  /** The tracker: Requested · Locked in · Checked in · Reviewed (the review stepper's look, as a static row). */
  function trackHtml(l, phase, reviewed) {
    const at = [true, true, !!l.me_here, reviewed];
    const cur = phase === "checkin" ? 2 : (phase === "both" && !reviewed && Date.parse(l.session.starts_at) <= serverNow()) ? 3 : -1;
    const labels = ["Requested", "Locked in", "Checked in", "Reviewed"];
    return `<ol class="steps lk-track" aria-label="Where this session is">${labels.map((t, i) => `<li class="st${at[i] ? " is-done" : ""}${i === cur ? " is-cur" : ""}"${i === cur ? ` aria-current="step"` : ""}><span class="st-dot" aria-hidden="true">${at[i] ? TICK : ""}</span><span class="st-label">${t}<span class="sr-only">${at[i] ? " (done)" : ""}</span></span>${i < 3 ? `<span class="st-line" aria-hidden="true"><i></i></span>` : ""}</li>`).join("")}</ol>`;
  }
  /** Whom I can review on this card now (the server's to_review says the gate is open), or null. */
  const reviewWho = (l) => {
    const it = lastReviews.find((x) => x.session && x.session.id === l.session.id);
    return it && it.people && it.people[0] ? it.people[0] : null;
  };
  function lockedHtml(l, primary) {
    const s = l.session, people = l.people || [];
    const names = people.map(name);
    const withWho = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    const host = l.role === "host";
    const hostName = host ? "" : name(s.host);
    const now = serverNow(), started = Date.parse(s.starts_at) <= now;
    const phase = phaseOf(l);
    const several = host && (people.length > 1 || (s.partners_wanted || 1) > 1);
    const note = noteOf(l, phase, several);
    const out = outOpen.has(s.id), lateOpen = latePick.has(s.id);
    const lateState = canRunLate(s.starts_at, !!l.me_here, LOCK.lateMax - (Number(l.late_left) || 0), now);
    const told = l.me_late && !l.me_here && lateState !== "closed" ? (l.late_left > 0 ? `Told ${esc(otherName(l))}: ${esc(l.me_late)} min late. <button type="button" class="link-btn" data-act="late">Update</button>` : "You've told them. See you there.") : "";
    const lateLink = lateState === "open" && !l.me_late ? `<button type="button" class="link-btn" data-act="late">Running late</button>` : "";
    const before = !started;
    /* the session chat (G6): Message {name}, with a dot while something they sent is unread; a host of several gets one per person */
    const dot = (n) => (n > 0 ? `<span class="cx-dot" aria-hidden="true"></span><span class="sr-only"> (new message)</span>` : "");
    const msgTo = host ? (people.length === 1 ? people[0] : null) : (s.host && s.host.id ? { ...s.host, unread: l.unread || 0 } : null);
    const msgLink = msgTo ? `<button type="button" class="link-btn lk-msg" data-act="msg-session" data-msg="${esc(msgTo.id)}">Message ${esc(name(msgTo))}${dot(msgTo.unread)}</button>` : "";
    const links = [
      msgLink,
      lateLink,
      host ? (before ? `<button type="button" class="link-btn" data-act="host-edit">Edit note or spots</button> <button type="button" class="link-btn" data-act="calloff">Call it off</button>` : "")
        : (before && phase !== "here" && phase !== "both" ? `<button type="button" class="link-btn" data-act="out">Can't make it</button>` : ""),
    ].filter(Boolean).join(" ");
    const lateWarn = !host && out && lateNow(l);
    // a private session (an accepted ask) ends with its only partner (R7), so the demo can't say the spot opens again
    const off = s.private ? "The session is off for both of you." : "Your spot opens up again.";
    const ask = lateWarn
      ? `It's less than 2 hours away. ${ctx.live ? `${esc(hostName)} will be told now, and ${LATE_BADGE.cancel}.` : `${off} Late cancellations count against your Shows up badge.`}`
      : ctx.live ? `Can't make it? ${esc(hostName)} will be told.` : `Can't make it? ${off}`;
    const why = outWhy.get(s.id) || "";
    const panel = `<div class="lk-out${lateWarn ? " is-late" : ""}" role="group" aria-labelledby="out-${esc(s.id)}" data-late="${lateWarn ? 1 : 0}">
        <p id="out-${esc(s.id)}" role="status">${ask}</p>
        <p class="lk-why-label small muted" id="why-${esc(s.id)}">Tell ${esc(hostName)} why (optional)</p>
        <div class="lk-why" role="radiogroup" aria-labelledby="why-${esc(s.id)}">${CANCEL_REASONS.map((c) => `<button type="button" class="chip" role="radio" aria-checked="${c.id === why}" data-why="${esc(c.id)}">${esc(c.name)}</button>`).join(" ")}</div>
        <div class="lk-out-acts"><button type="button" class="btn btn-secondary btn-sm" data-act="out-yes">Yes, I can't make it</button> <button type="button" class="link-btn" data-act="out-no">Keep my spot</button></div>
      </div>`;
    const chips = `<div class="lk-late" role="group" aria-labelledby="late-${esc(s.id)}"><span class="sr-only" id="late-${esc(s.id)}">How late? ${esc(otherName(l))} will be told.</span>${LOCK.lateMinutes.map((m) => `<button type="button" class="chip" data-late="${m}">${m} min</button>`).join(" ")} <button type="button" class="chip lk-late-x" data-act="late-x" aria-label="Not late after all">×</button></div>`;
    /* a host of several people (a Test Day, or more than one spot): one line per person, each with Remove */
    const state = (p) => (p.here ? "here" : p.late ? `${p.late} min late` : phase === "checkin" || started ? "not yet" : "locked in");
    const ppl = several && people.length ? `<ul class="lk-ppl">${people.map((p) => `<li class="lk-person" data-who="${esc(p.id)}"><span>${esc(name(p))} <span class="muted">· ${esc(state(p))}</span></span><span class="lk-p-acts">${people.length > 1 ? `<button type="button" class="link-btn" data-act="msg-session" data-msg="${esc(p.id)}" aria-label="Message ${esc(name(p))}">Message${dot(p.unread)}</button>` : ""}${before ? ` <button type="button" class="link-btn" data-act="remove" aria-label="Remove ${esc(name(p))}">Remove</button>` : ""}</span></li>`).join("")}</ul>` : "";
    /* the phase's main button: Add to calendar until check-in opens; I'm here (the screen's coral when primaryOf says so);
       the green pill once I'm here; Review {name} once we're both here and it has started */
    const coral = primary && primary.type === "checkin" && primary.id === s.id;
    const rv = phase === "both" && started ? reviewWho(l) : null;
    const reviewed = phase === "both" && started && !rv;
    const main = phase === "checkin" ? `<button type="button" class="btn ${coral ? "btn-brand" : "btn-primary"}" data-act="here">I'm here</button>`
      : phase === "here" || (phase === "both" && !rv) ? `<p class="lk-here"><span class="pill pill-ok">${TICK} You're here</span></p>`
      : rv ? `<button type="button" class="btn btn-secondary" data-act="review" data-who="${esc(rv.id)}">Review ${esc(rv.name)}</button>`
      : `<button type="button" class="btn btn-primary" data-act="cal">Add to calendar</button>`;
    const demo = ctx.live ? "" : `<p class="lk-demo">${phase === "ahead" || phase === "soon" ? `<button type="button" class="link-btn" data-act="jump-checkin">Demo: jump to check-in</button> ` : ""}<button type="button" class="link-btn" data-act="jump-end">Demo: jump to the end</button></p>`;
    const linksRow = out ? panel : lateOpen ? chips : (told || links) ? `<div class="lk-links">${told ? `<p class="lk-told" role="status">${told}</p>` : ""}${links}</div>` : "";
    return `<li class="card lk-card" data-id="${esc(s.id)}" data-role="${host ? "host" : "partner"}" data-phase="${phase}">
      <div class="gate" data-gate="${esc(s.id)}"></div>
      <h3 class="lk-title">${esc(s.focus)} with ${people.length ? people.slice(0, 2).map((p, i, a) => `<span class="lk-nm"><button type="button" class="who" data-member="${esc(p.id)}">${esc(name(p))}</button>${i < a.length - 1 ? "," : ""}</span>`).join(" ") + (people.length > 2 ? ` +${people.length - 2}` : "") : esc(withWho || "your partner")}${people.some((p) => p.sample) ? ` <span class="pill pill-xs">Sample</span>` : ""}</h3>
      <p class="lk-meta"><time class="lk-when" datetime="${esc(s.starts_at)}">${esc(ctx.whenOf(s))}</time> <span class="lk-where" title="${esc(s.gym)}">· ${esc(s.gym)}</span></p>
      ${trackHtml(l, phase, reviewed)}
      ${note ? `<p class="lk-note${phase === "here" || phase === "both" || (/ is here$/.test(note)) ? " is-ok" : ""}">${esc(note)}</p>` : ""}
      ${ppl}
      <div class="lk-acts">${main}</div>
      ${linksRow}
      <p class="form-error" role="alert"></p>
      ${demo}
    </li>`;
  }
  /* the gate (slice GF, js/gate.js): the card's top scene, from the same entry and lockPhase, plus anyone asking for a seat */
  const askingFor = (id) => ((box && box.answer) || []).filter((a) => a.type === "request" && a.session && a.session.id === id);
  const modelOf = (l) => gateModel(l, phaseOf(l), askingFor(l.session.id), ctx.myName ? ctx.myName() : "");
  const sigOf = (m) => JSON.stringify([m.phase, m.me, m.right, m.more]);
  function mountGate(l) {
    const el = document.querySelector(`#lockedList .gate[data-gate="${CSS.escape(l.session.id)}"]`);
    if (!el) return;
    const m = modelOf(l);
    el.dataset.sig = sigOf(m);
    drawGate(el, m, serverNow());
  }
  /** A card drawn again in place (a panel opened, a chip sent): its gate stays as it was (its dots keep their place) unless
   *  what it shows changed, then it is drawn again. */
  function putCard(card, l, primary) {
    const old = card.querySelector(".gate");
    card.outerHTML = lockedHtml(l, primary);
    const fresh = document.querySelector(`#lockedList .gate[data-gate="${CSS.escape(l.session.id)}"]`);
    if (old && fresh && old.dataset.sig === sigOf(modelOf(l))) fresh.replaceWith(old);
    else mountGate(l);
  }
  function waitingHtml(w) {
    if (w.type === "ask") {
      const k = w.ask;
      return `<li class="wt-row" data-ask="${esc(k.id)}">
        <p class="wt-line">Asked <b>${esc(name(k.with))}</b> to train · ${esc(k.focus)} · ${esc(askWhen(k))} · answer by ${esc(byLabel(k.expires_at, k.tz))}${k.with && k.with.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}</p>
        <div class="wt-acts"><button type="button" class="link-btn" data-act="ask-withdraw">Withdraw</button></div>
      </li>`;
    }
    const s = w.session;
    const closes = w.closes_at ? fmtTime(minutesIn(new Date(Date.parse(w.closes_at)), s.tz || viewerTz)) : "";
    return `<li class="wt-row" data-id="${esc(s.id)}">
      <p class="wt-line">Asked to join <b>${esc(name(s.host))}'s</b> ${esc(s.focus)} · ${esc(ctx.whenOf(s))}${closes ? ` · closes ${esc(closes)}` : ""}${s.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}</p>
      <div class="wt-acts"><button type="button" class="link-btn" data-act="withdraw">Withdraw</button> ${ctx.live ? "" : `<button type="button" class="link-btn wt-demo" data-act="runout">Demo: let it run out</button>`}</div>
    </li>`;
  }
  /* a session chat still open after its Locked in card has gone (T + 30 min to T + 3 h, G6): one quiet line, Message {name} */
  function chatAfterHtml(c) {
    const s = c.session, until = fmtTime(minutesIn(new Date(Date.parse(c.closes_at)), s.tz || viewerTz));
    const dot = c.unread > 0 ? `<span class="cx-dot" aria-hidden="true"></span><span class="sr-only"> (new message)</span>` : "";
    return `<li class="wt-row ca-row" data-id="${esc(s.id)}">
      <p class="wt-line">${esc(s.focus)} with <b>${esc(name(c.with))}</b>${sample(c.with)} · open until ${esc(until)}</p>
      <div class="wt-acts"><button type="button" class="link-btn lk-msg" data-msg="${esc(c.with.id)}">Message ${esc(name(c.with))}${dot}</button></div>
    </li>`;
  }
  function recentHtml(list) {
    const shown = list.slice(0, recentAll ? RECENT_MAX : RECENT_N);
    return shown.map((r) => {
      const go = r.session_id || (r.actor && r.actor.id && r.actor.id !== "me");
      const inner = `<span class="nw-dot${r.read ? "" : " is-new"}" aria-hidden="true"></span><span class="nw-line">${esc(r.line)}${r.read ? "" : `<span class="sr-only"> (new)</span>`}</span><span class="nw-at small muted">${esc(agoLabel(r.at, serverNow()))}</span>`;
      // a message line opens that chat (G6); the others go to their session or their person
      if (r.kind === "msg" && r.actor && r.actor.id) return `<li class="nw-item" data-nid="${esc(r.id)}"><button type="button" class="nw-go" data-msg="${esc(r.actor.id)}">${inner}</button></li>`;
      return `<li class="nw-item" data-nid="${esc(r.id)}">${go ? `<button type="button" class="nw-go" data-sid="${esc(r.session_id || "")}" data-actor="${esc((r.actor && r.actor.id) || "")}">${inner}</button>` : `<div class="nw-go">${inner}</div>`}</li>`;
    }).join("") + (list.length > shown.length ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-act="more-recent">Show more</button></li>` : "");
  }
  /* Your post: my open post's own card; else, with no post of mine ahead, Repost (SPEC 5.3: one tap, and it says exactly
     what it will do) with "Post something else" under it; with no last post, "+ Post a session" */
  const repostNow = (b) => {
    const n = serverNow();
    const hostAhead = (b.locked || []).some((l) => l.role === "host" && Date.parse(l.session.starts_at) > n);
    return hostAhead ? null : repostOf(b.last, new Date(n), viewerTz);   // posts are on this phone's clock (api.post sends it)
  };
  const repostLabel = (r) => `Repost: ${r.focus} · ${whenLabel(r.date, r.start_min, new Date(serverNow()), r.tz, viewerTz)} · ${r.gym}`;
  function postHtml(b, primary, empty) {
    if (b.hosting) return ctx.card(b.hosting);
    const coral = primary && primary.type === "post";
    const rp = repostNow(b);
    const btn = rp
      ? `<button type="button" class="btn ${coral ? "btn-brand" : "btn-secondary"} ib-repost" data-post-new data-repost>${esc(repostLabel(rp))}</button>`
      : `<button type="button" class="btn ${coral ? "btn-brand" : "btn-secondary"}" data-post-new>+ Post a session</button>`;
    const other = rp ? `<p class="ib-other"><button type="button" class="link-btn" data-post-other>Post something else</button></p><p class="form-error" role="alert"></p>` : "";
    if (empty) return `<li class="empty"><h3>Nothing booked yet</h3><p class="muted small">Join a session from the board, or post your own.</p><div class="ib-empty-acts"><a class="btn btn-primary" href="#partners">Find a partner</a>${btn}</div>${other}</li>`;
    return `<li class="ib-post">${btn}${other}</li>`;
  }
  /* the post row's taps: Repost posts at once (the server's post rules decide; a refusal shows on the row), the others open
     the post sheet */
  $("#mineCards").addEventListener("click", async (e) => {
    if (e.target.closest("[data-post-other]")) return ctx.openPost(null);
    const b = e.target.closest("[data-post-new]"); if (!b) return;
    if (!b.hasAttribute("data-repost")) return ctx.openPost(null);
    const rp = box && repostNow(box); if (!rp || b.disabled) return;
    const row = b.closest("li");
    errIn(row, ""); b.disabled = true; b.textContent = "Posting...";
    try {
      await api.post(rp);
      toast("Posted. Requests show up here.");
      await ctx.changed();
    } catch (err) {
      b.disabled = false; b.textContent = repostLabel(rp);
      if (!ctx.askName || !ctx.askName(err)) errIn(row, err.reason || err.message);
    }
  });
  /* the one coral (primaryOf): an open check-in's I'm here, else the first Lock in (the requests I'm passing on set aside),
     else the first Review, else Post */
  const passed = (a) => (a.type === "ask" ? passing.has(`ask|${a.ask.id}`) : a.type === "request" ? passing.has(`${a.session.id}|${a.from.id}`) : false);
  const primaryNow = () => primaryOf({ ...box, answer: (box.answer || []).filter((a) => !passed(a)) }, lastReviews, serverNow());
  const answerable = (b) => (b.answer || []).filter((a) => ["request", "ask", "keep", "request_old"].includes(a.type));
  let lastReviews = [];
  function draw(b, reviews) {
    box = b; lastReviews = reviews || [];
    const primary = primaryNow();
    const answer = answerable(b);
    const locked = (b.locked || []).filter((l) => phaseOf(l) !== "over"), waiting = b.waiting || [], recent = b.recent || [];
    $("#answerWrap").hidden = !answer.length;
    $("#answerN").textContent = answer.length ? `· ${answer.length}` : "";
    $("#answerList").innerHTML = answerHtml(answer, primary);
    $("#lockedWrap").hidden = !locked.length;
    $("#lockedList").innerHTML = locked.map((l) => lockedHtml(l, primary)).join("");
    locked.forEach(mountGate);
    $("#waitingWrap").hidden = !waiting.length;
    $("#waitingN").textContent = waiting.length ? `· ${waiting.length}` : "";
    $("#waitingList").innerHTML = waiting.map(waitingHtml).join("");
    const chats = b.chats || [];
    $("#chatAfterWrap").hidden = !chats.length;
    $("#chatAfterList").innerHTML = chats.map(chatAfterHtml).join("");
    const empty = !answer.length && !locked.length && !waiting.length && !b.hosting;
    $("#postHead").hidden = !b.hosting;
    $("#mineCards").innerHTML = postHtml(b, primary, empty);
    $("#recentWrap").hidden = !recent.length;
    $("#recentList").innerHTML = recentHtml(recent);
    const mates = b.partners || [];
    $("#partnersWrap").hidden = false;
    $("#partnersN").textContent = mates.length ? `· ${mates.length}` : "";
    $("#ptList").innerHTML = mates.length ? mates.map(partnerHtml).join("")
      : `<li class="pt-empty small muted">Train with someone, then keep them as a partner. They'll show here.</li>`;
    ctx.reviews.setPrimary(primary && primary.type === "review");
    badge({ todo: b.todo, news: b.news });
    if (b.news > 0) markSeenSoon();
  }
  /* two seconds after Sessions is open and on screen, the news is read: the dots and the tab's dot go */
  function markSeenSoon() {
    clearTimeout(seenTimer);
    seenTimer = setTimeout(async () => {
      if (!onView() || !box || !(box.news > 0)) return;
      try { await api.seen(); } catch (_e) { return; }
      box = { ...box, news: 0, recent: (box.recent || []).map((r) => ({ ...r, read: true })) };
      document.querySelectorAll("#recentList .nw-dot.is-new").forEach((d) => d.classList.remove("is-new"));
      document.querySelectorAll("#recentList .nw-line .sr-only").forEach((d) => d.remove());
      badge({ todo: box.todo, news: 0 });
    }, SEEN_MS);
  }

  /** Read the inbox and draw it (with Review your partners beside it). Signed out: nothing to read. */
  async function refresh() {
    if (!signedIn()) { box = null; badge({}); return; }
    const n = ++seq;
    const done = first ? ctx.skel($("#mineCards"), "locked", 2, { replace: true }) : () => {};
    first = false;
    try {
      const [b, reviews] = await Promise.all([api.sessions(), ctx.reviews.drawToReview().catch(() => [])]);
      if (n !== seq) return done(true);
      done();
      draw(b || {}, reviews || []);
    } catch (err) {
      if (n !== seq) return done(true);
      done();
      if (!box) draw({}, []);
      toast(err.reason || err.message);
    }
    ctx.extras();
    if (wantPartners > Date.now() && n === seq && toPartners()) wantPartners = 0;
  }

  /* ── taps ── */
  const errIn = (el, msg) => { const e = el && el.querySelector(".form-error"); if (e) e.textContent = msg; };
  async function sendPass(key) {
    const p = passing.get(key); if (!p || p.told) return;
    clearTimeout(p.timer);
    const [sid, who] = key.split("|");
    if (sid === "ask") {
      try {
        await api.askRespond(who, false);
        p.told = true; redrawCard();
        setTimeout(() => { passing.delete(key); refresh(); }, TOLD_MS);
      } catch (err) {
        passing.delete(key); await refresh();
        errIn(document.querySelector(`.ak-card[data-ask="${CSS.escape(who)}"]`), err.reason || err.message);
      }
      return;
    }
    try {
      await api.decline(sid, who);
      p.told = true; redrawCard();
      setTimeout(() => { passing.delete(key); refresh(); }, TOLD_MS);
    } catch (err) {
      passing.delete(key); await refresh();
      errIn(document.querySelector(`.rq-card[data-sid="${CSS.escape(sid)}"][data-who="${CSS.escape(who)}"]`), err.reason || err.message);
    }
  }
  /* Needs your answer redrawn in place (a pass, an Undo, "Told"): the coral moves with it; the rest of the screen stays */
  function redrawCard() {
    if (!box) return;
    const primary = primaryNow();
    $("#answerList").innerHTML = answerHtml(answerable(box), primary);
    const reviewOn = primary && primary.type === "review", postOn = primary && primary.type === "post";
    ctx.reviews.setPrimary(reviewOn);
    const pb = $("#mineCards [data-post-new]");
    if (pb) { pb.classList.toggle("btn-brand", postOn); pb.classList.toggle("btn-secondary", !postOn); }
  }
  /** Leaving the screen (or the page) sends every pass still inside its 5 seconds now. */
  function flush() { for (const [key, p] of passing) if (!p.told) sendPass(key); }

  $("#answerList").addEventListener("click", async (e) => {
    const who = e.target.closest("[data-member]"); if (who) return ctx.openMember(who.dataset.member);
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.closest(".ak-card")) return onAsk(b, b.closest(".ak-card"));
    if (b.closest(".kp-row")) return onKeep(b, b.closest(".kp-row"));
    const card = b.closest(".rq-card"); if (!card) return;
    const sid = card.dataset.sid, id = card.dataset.who, key = `${sid}|${id}`;
    const a = ((box && box.answer) || []).find((x) => x.type === "request" && x.session.id === sid && x.from.id === id);
    const nm = name(a && a.from);
    if (b.dataset.act === "pass") {
      passing.set(key, { timer: setTimeout(() => sendPass(key), PASS_MS), name: nm, told: false });
      redrawCard(); document.querySelector(`.rq-card[data-sid="${CSS.escape(sid)}"][data-who="${CSS.escape(id)}"] [data-act=undo]`)?.focus();
      return;
    }
    if (b.dataset.act === "undo") {
      const p = passing.get(key); if (p) clearTimeout(p.timer);
      passing.delete(key); redrawCard(); document.querySelector(`.rq-card[data-sid="${CSS.escape(sid)}"][data-who="${CSS.escape(id)}"] [data-act=pass]`)?.focus();
      return;
    }
    if (b.dataset.act === "lock") {
      errIn(card, "");
      card.querySelectorAll("button").forEach((x) => { x.disabled = true; });
      b.textContent = "Locking in...";
      try {
        await api.lock(sid, id);
        toast(`Locked in with ${nm}.`.replace(/\.\.$/, "."));
        await ctx.changed();
      } catch (err) {
        b.textContent = "Lock in"; card.querySelectorAll("button").forEach((x) => { x.disabled = false; });
        await refresh();
        errIn(document.querySelector(`.rq-card[data-sid="${CSS.escape(sid)}"][data-who="${CSS.escape(id)}"]`) || card, err.reason || err.message);
        if (!document.contains(card)) toast(err.reason || err.message);
      }
    }
  });
  /* a keep card: Keep (or Accept, an old request) makes partners; Not now (Decline) tells nobody */
  async function onKeep(b, card) {
    const id = card.dataset.keep, yes = b.dataset.act === "keep-yes";
    const a = ((box && box.answer) || []).find((x) => (x.type === "keep" || x.type === "request_old") && x.from.id === id);
    const nm = name(a && a.from);
    errIn(card, "");
    card.querySelectorAll("button").forEach((x) => { x.disabled = true; });
    try {
      await api.respond(id, yes);
      toast(yes ? `You and ${nm} are partners now.` : `Not now. ${nm} isn't told.`);
      await ctx.changed();
    } catch (err) {
      card.querySelectorAll("button").forEach((x) => { x.disabled = false; });
      await refresh();
      errIn(document.querySelector(`.kp-row[data-keep="${CSS.escape(id)}"]`) || card, err.reason || err.message);
      if (!document.contains(card)) toast(err.reason || err.message);
    }
  }
  /* PARTNERS: a row opens the profile; Withdraw takes back my offer (nobody is told) */
  $("#ptList").addEventListener("click", async (e) => {
    const w = e.target.closest("[data-act=pt-withdraw]");
    if (w) {
      const id = w.closest("[data-who]").dataset.who; w.disabled = true;
      try { await api.disconnect(id); toast("Offer withdrawn."); await refresh(); } catch (err) { w.disabled = false; toast(err.reason || err.message); }
      return;
    }
    const m = e.target.closest("[data-member]"); if (m) ctx.openMember(m.dataset.member);
  });
  /* an ask card's buttons: Lock in (a private locked session; the card becomes a Locked in card), Another time (the ask
     sheet on When, answering this one), Can't (Passed · Undo for 5 s, then "Told Sam, kindly."), Only partners can ask me */
  const askCard = (id) => document.querySelector(`.ak-card[data-ask="${CSS.escape(id)}"]`);
  async function onAsk(b, card) {
    const id = card.dataset.ask, key = `ask|${id}`, act = b.dataset.act;
    const a = ((box && box.answer) || []).find((x) => x.type === "ask" && x.ask.id === id);
    const nm = name(a && a.ask.with);
    if (act === "ask-cant") {
      passing.set(key, { timer: setTimeout(() => sendPass(key), PASS_MS), name: nm, told: false });
      redrawCard(); askCard(id)?.querySelector("[data-act=ask-undo]")?.focus();
      return;
    }
    if (act === "ask-undo") {
      const p = passing.get(key); if (p) clearTimeout(p.timer);
      passing.delete(key); redrawCard(); askCard(id)?.querySelector("[data-act=ask-cant]")?.focus();
      return;
    }
    if (act === "ask-only") {
      b.disabled = true;
      try { await api.saveProfile({ asks_from: "connections" }); onlyDone = true; redrawCard(); toast("Done."); }
      catch (err) { b.disabled = false; errIn(card, err.reason || err.message); }
      return;
    }
    if (act === "ask-other" && a) return ctx.openAsk(a.ask);
    if (act === "ask-lock") {
      errIn(card, "");
      card.querySelectorAll("button").forEach((x) => { x.disabled = true; });
      b.textContent = "Locking in...";
      try {
        await api.askRespond(id, true);
        toast(`Locked in with ${nm}.`.replace(/\.\.$/, "."));
        await ctx.changed();
      } catch (err) {
        await refresh();
        errIn(askCard(id) || card, err.reason || err.message);
        if (!askCard(id)) toast(err.reason || err.message);
      }
    }
  }
  /** I'm here (SPEC 5.4): "Checking in..." → the green pill in the same place; the tab's number drops by one. Too early:
   *  the button says when it opens, and the card is read again at that moment. */
  async function checkIn(l, b) {
    const s = l.session, card = b.closest(".lk-card");
    errIn(card, "");
    b.disabled = true; b.textContent = "Checking in...";
    try {
      await api.checkin(s.id);
      toast(ctx.live ? `Checked in. ${otherName(l)} can see you're here.` : `Checked in. ${otherName(l)} will see you're here.`);
      await ctx.changed();
    } catch (err) {
      if (err.code === "early" && err.opens_at) {
        const wait = Math.max(0, Date.parse(err.opens_at) - serverNow());
        b.textContent = `Opens in ${Math.max(1, Math.ceil(wait / 60000))} min`;
        setTimeout(() => refresh(), wait + 1000);
        return;
      }
      b.disabled = false; b.textContent = "I'm here"; errIn(card, err.reason || err.message);
    }
  }
  /** Running late: a chip sends 5, 10 or 15 minutes; the row becomes "Told Dev: 10 min late." */
  async function sendLate(chip) {
    const card = chip.closest(".lk-card"), id = card && card.dataset.id;
    const l = ((box && box.locked) || []).find((x) => x.session.id === id); if (!l) return;
    card.querySelectorAll(".lk-late .chip").forEach((c) => { c.disabled = true; });
    try {
      const r = await api.late(id, Number(chip.dataset.late));
      latePick.delete(id);
      Object.assign(l, { me_late: r.minutes, late_left: Math.max(0, LOCK.lateMax - r.sent) });
      putCard(card, l, primaryNow());
      document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"] .lk-told`)?.focus?.();
      toast(`${otherName(l)} has been told.`);
      ctx.changed();
    } catch (err) {
      card.querySelectorAll(".lk-late .chip").forEach((c) => { c.disabled = false; });
      errIn(card, err.reason || err.message);
    }
  }
  $("#lockedList").addEventListener("click", async (e) => {
    const who = e.target.closest("[data-member]"); if (who) return ctx.openMember(who.dataset.member);
    const chip = e.target.closest("[data-why]");
    if (chip) {   // a reason chip: pick it, or tap it again to clear it
      const id = chip.closest(".lk-card").dataset.id, on = chip.getAttribute("aria-checked") !== "true";
      if (on) outWhy.set(id, chip.dataset.why); else outWhy.delete(id);
      chip.parentElement.querySelectorAll("[data-why]").forEach((c) => c.setAttribute("aria-checked", String(on && c === chip)));
      return;
    }
    const lateChip = e.target.closest(".lk-late [data-late]");   // not the Can't make it panel, which carries data-late too
    if (lateChip) return sendLate(lateChip);
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest(".lk-card"); const id = card && card.dataset.id;
    const l = ((box && box.locked) || []).find((x) => x.session.id === id); if (!l) return;
    const act = b.dataset.act, s = l.session;
    if (act === "cal") return ctx.openCal(s);
    if (act === "here") return checkIn(l, b);
    if (act === "late" || act === "late-x") {   // the chips take the links row's place, in the card
      if (act === "late") latePick.add(id); else latePick.delete(id);
      putCard(card, l, primaryNow());
      document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"] ${act === "late" ? "[data-late]" : "[data-act=late]"}`)?.focus();
      return;
    }
    if (act === "review") {
      const p = (l.people || []).find((x) => x.id === b.dataset.who) || reviewWho(l);
      if (p) ctx.reviews.start({ id: s.id, focus: s.focus, gym: s.gym, date: s.date, start_min: s.start_min, tz: s.tz, starts_at: s.starts_at }, { id: p.id, name: name(p), level: p.level || null });
      return;
    }
    if (act === "jump-checkin" || act === "jump-end") { demoJump(id, act === "jump-checkin" ? "checkin" : "end"); await ctx.changed(); return; }
    if (act === "host-edit") return ctx.openPost(s);
    if (act === "out" || act === "out-no") {
      if (act === "out") outOpen.add(id); else { outOpen.delete(id); outLate.delete(id); outWhy.delete(id); }
      putCard(card, l, null);
      document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"] ${act === "out" ? "[data-act=out-yes]" : "[data-act=out]"}`)?.focus();
      return;
    }
    if (act === "out-yes") {
      const warned = card.querySelector(".lk-out")?.dataset.late === "1";
      b.disabled = true; b.textContent = "Telling them...";
      try {
        // late_ok only once the late sentence has been on screen; the server answers would_be_late otherwise (LS7.2#100)
        await api.cancel(id, { only: "locked", late_ok: warned, ...(outWhy.get(id) ? { reason: outWhy.get(id) } : {}) });
        outOpen.delete(id); outLate.delete(id); outWhy.delete(id);
        toast(ctx.live ? `${name(s.host)} has been told.` : s.private ? "You're out. That session is off." : "You're out. Your spot is open again.");
        await ctx.changed();
      } catch (err) {
        if (err.code === "would_be_late" && !warned) {
          outLate.add(id); putCard(card, l, null);
          document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"] [data-act=out-yes]`)?.focus();
          return;
        }
        b.disabled = false; b.textContent = "Yes, I can't make it"; errIn(card, err.reason || err.message);
      }
      return;
    }
    if (act === "remove") {
      const who = b.closest(".lk-person")?.dataset.who, p = (l.people || []).find((x) => x.id === who); if (!p) return;
      const soon = Date.parse(s.starts_at) - serverNow() < LOCK.lateCancelMin * 60000;
      const body = `Remove ${name(p)} from this session? ${ctx.live ? "They'll be told." : "Their spot opens up again."}${soon ? ` It's less than 2 hours away. ${LATE_BADGE.calloff}` : ""}`;
      if (!(await ctx.confirmBox(`Remove ${name(p)}?`, body, "Remove"))) return;
      const send = (late_ok) => api.cancel(id, { lifter: p.id, late_ok });
      try {
        try { await send(soon); }
        catch (err) {
          if (err.code !== "would_be_late") throw err;
          if (!(await ctx.confirmBox("It's less than 2 hours away", `${name(p)} will be told now, and it counts as a late call-off against your Shows up badge.`, "Remove anyway"))) return;
          await send(true);
        }
        toast(ctx.live ? `${name(p)} has been told.` : `${name(p)} is out. The spot is open again.`);
        await ctx.changed();
      } catch (err) { errIn(document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"]`), err.reason || err.message); }
      return;
    }
    if (act === "calloff") {
      const w = offWords({ locked: (l.people || []).map(name), waiting: s.requests || 0, startsAt: s.starts_at, now: serverNow(), live: ctx.live });
      if (!(await ctx.confirmBox(w.title, w.body, "Call it off"))) return;
      try { await api.remove(id); toast("Called off."); await ctx.changed(); }
      catch (err) { errIn(document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"]`), err.reason || err.message); }
    }
  });
  $("#waitingList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "ask-withdraw") {
      const row = b.closest(".wt-row");
      b.disabled = true; row.classList.add("is-gone");
      try { await api.askWithdraw(row.dataset.ask); toast("Ask withdrawn."); }
      catch (err) { row.classList.remove("is-gone"); b.disabled = false; toast(err.reason || err.message); }
      setTimeout(() => ctx.changed(), 350);
      return;
    }
    const row = b.closest(".wt-row"), id = row && row.dataset.id; if (!id) return;
    if (b.dataset.act === "runout") { demoRunOut(id); await ctx.changed(); return; }
    if (b.dataset.act === "withdraw") {
      b.disabled = true; row.classList.add("is-gone");
      try { await api.cancel(id, { only: "requested" }); toast("Request withdrawn."); }
      catch (err) { row.classList.remove("is-gone"); b.disabled = false; toast(err.reason || err.message); }
      setTimeout(() => ctx.changed(), 350);
    }
  });
  $("#recentList").addEventListener("click", (e) => {
    if (e.target.closest("[data-act=more-recent]")) { recentAll = true; $("#recentList").innerHTML = recentHtml((box && box.recent) || []); return; }
    const g = e.target.closest("button.nw-go"); if (!g) return;
    if (g.dataset.sid && scrollTo(g.dataset.sid)) return;
    if (g.dataset.sid && ctx.onBoard(g.dataset.sid)) return ctx.showOnBoard(g.dataset.sid);
    if (g.dataset.actor) ctx.openMember(g.dataset.actor);
  });
  /** Scroll to a session's card on this screen (a Locked in card, Your post, a request). True when there is one. */
  function scrollTo(id) {
    const c = document.querySelector(`#lockedList [data-id="${CSS.escape(id)}"], #mineCards [data-id="${CSS.escape(id)}"], #answerList [data-sid="${CSS.escape(id)}"], #answerList [data-ask="${CSS.escape(id)}"]`);
    if (!c) return false;
    c.scrollIntoView({ block: "center" }); c.querySelector("button")?.focus({ preventScroll: true });
    return true;
  }
  /* the countdowns follow the server's clock every 30 s; a card whose moment has passed (a request's hour, a start) is
     read again, so what's on screen is what's true now */
  setInterval(() => {
    if (ctx.view() !== "sessions" || !box) return;
    const now = serverNow();
    tickGates($("#lockedList"), (box.locked || []).map(modelOf), now);
    // a card whose phase moved on (check-in opened, the start passed) is drawn again from lockPhase; one past T+30 is read again
    // (the coral may move with it, so the screen is drawn again; open panels and chips stay open)
    const moved = (box.locked || []).some((l) => {
      const card = document.querySelector(`#lockedList .lk-card[data-id="${CSS.escape(l.session.id)}"]`);
      return !!card && (card.dataset.phase !== phaseOf(l) || (Date.parse(l.session.starts_at) <= now && !!card.querySelector("[data-act=calloff], [data-act=out], [data-act=remove]")));
    });
    if (moved) draw(box, lastReviews);
    // an open Can't make it panel whose late window was crossed meanwhile shows the warning by itself (SPEC 5.4)
    for (const id of outOpen) {
      const l = (box.locked || []).find((x) => x.session.id === id), card = document.querySelector(`#lockedList .lk-card[data-id="${CSS.escape(id)}"]`);
      if (!l || !card) continue;
      const shown = card.querySelector(".lk-out")?.dataset.late === "1";
      if (shown !== lateNow(l)) {
        const had = document.activeElement && card.contains(document.activeElement) ? document.activeElement.dataset.act || document.activeElement.dataset.why : null;
        putCard(card, l, null);
        if (had) document.querySelector(`.lk-card[data-id="${CSS.escape(id)}"] [data-act="${had}"], .lk-card[data-id="${CSS.escape(id)}"] [data-why="${had}"]`)?.focus();
      }
    }
    document.querySelectorAll("#answerList .rq-when").forEach((el) => { if (el.dataset.closes) el.textContent = closesIn(el.dataset.closes); });
    const past = (t) => t && Date.parse(t) <= now;
    const due = (box.answer || []).some((a) => past(a.closes_at)) || (box.waiting || []).some((w) => past(w.closes_at))
      || (box.locked || []).some((l) => past(l.closes_at)) || (box.hosting && past(box.hosting.starts_at));
    if (due) refresh();
  }, 30000);
  addEventListener("pagehide", flush);
  /** A session this screen shows (Your post, a Locked in card, a request's), as the inbox read it; null if none. */
  function sessionOf(id) {
    if (!box) return null;
    if (box.hosting && box.hosting.id === id) return box.hosting;
    const l = (box.locked || []).find((x) => x.session.id === id); if (l) return l.session;
    const a = (box.answer || []).find((x) => x.type === "request" && x.session.id === id);
    return a ? a.session : null;
  }
  /** PARTNERS on screen once the inbox has been drawn (an old #people link, scan #122); false until then. */
  /* an old #people link (scan #122): PARTNERS is scrolled to once Sessions has drawn, for a few seconds after the link */
  let wantPartners = 0;
  function goPartners() { wantPartners = Date.now() + 8000; if (box && toPartners()) wantPartners = Date.now() + 1500; }
  function toPartners() {
    if (!box || $("#partnersWrap").hidden) return false;
    $("#partnersWrap").scrollIntoView({ block: "start" }); $("#partnersHead").focus({ preventScroll: true });
    return true;
  }
  return { refresh, badge, counts, flush, scrollTo, sessionOf, toPartners, goPartners };
}

/* ════════════ the now-bar (SPEC 5.1) ════════════
   One line pinned above the tab bar on Feed, Partners and You (never on Sessions, where the card is on screen), only while
   something needs me now. Its item comes with every pulse (nowItem on the server's inbox): an open check-in → "Bench with
   Dev P. · starts in 12 min" + I'm here (checks in right there; the bar reads "You're here" for 3 s and goes); else a request
   waiting → "Sam O. wants to join Legs" + View. Its button is bone, so every screen keeps one coral. */
const BAR_VIEWS = ["feed", "partners", "you"], BAR_DONE_MS = 3000;
/** "starts in 12 min" · "starts now" · "started 8 min ago" */
export const startsLabel = (startsAt, now) => { const c = countdown(startsAt, now); return c.startsWith("started") ? c : `starts ${c}`; };
/* the line in parts, so a narrow phone keeps it to one line: the "what" shortens with an ellipsis, "starts " drops (CSS),
   the time stays whole. textContent still reads the full "Bench with Dev P. · starts in 12 min". */
function nbParts(what, when) {
  const span = (cls, t) => { const s = document.createElement("span"); s.className = cls; s.textContent = t; return s; };
  if (!when) return [span("nb-what", what)];
  const m = /^starts (.*)$/.exec(when);
  const w = span("nb-when", ""); if (m) w.append(span("nb-starts", "starts "), m[1]); else w.textContent = when;
  return [span("nb-what", what), span("nb-sep", " · "), w];
}
/** ctx: { $, toast, view(), nav(hash), scrollTo(id) (Sessions), kick() (pulse now) }. Returns { take(bar), draw() }. */
export function initNowBar(ctx) {
  const { $, toast } = ctx;
  const el = $("#nowBar"), line = $("#nbLine"), btn = $("#nbBtn");
  let item = null, doneUntil = 0, busy = false, said = "";
  const live = $("#nbLive");
  const say = (t) => { if (live) { live.textContent = ""; setTimeout(() => { live.textContent = t; }, 50); } };
  const showing = () => signedIn() && BAR_VIEWS.includes(ctx.view()) && (!!item || Date.now() < doneUntil);
  function draw() {
    const on = showing();
    el.hidden = !on; document.body.classList.toggle("has-now-bar", on);
    if (!on || Date.now() < doneUntil || busy) return;
    el.classList.remove("is-done"); btn.hidden = false; btn.disabled = false;
    const what = item.type === "checkin" ? `${item.focus}${item.with ? ` with ${item.with}` : ""}` : item.ask ? `${item.with} asked you to train` : `${item.with} wants to join ${item.focus}`;
    const when = item.type === "checkin" ? startsLabel(item.starts_at, serverNow()) : "";
    const txt = when ? `${what} · ${when}` : what;
    if (line.textContent !== txt) line.replaceChildren(...nbParts(what, when));   // not a live region: the countdown is never read out on its own
    btn.textContent = item.type === "checkin" ? "I'm here" : "View";
    // announce the moments that matter once: the bar appearing (or changing to another item), not every tick
    const key = `${item.type}:${item.id}`;
    if (key !== said) { said = key; say(txt); }
    el.dataset.type = item.type;
  }
  /** A pulse's bar item (null: nothing needs me now). */
  function take(bar) { item = bar && (bar.type === "checkin" || bar.type === "answer") ? bar : null; if (!item) said = ""; draw(); }
  btn.addEventListener("click", async () => {
    if (!item || busy) return;
    const it = item;
    if (it.type === "answer") {
      ctx.nav("#sessions");
      for (const ms of [300, 900, 1800]) setTimeout(() => ctx.scrollTo(it.id), ms);
      return;
    }
    busy = true; btn.disabled = true; btn.textContent = "Checking in...";
    try {
      await api.checkin(it.id);
      busy = false; item = null; doneUntil = Date.now() + BAR_DONE_MS;
      el.classList.add("is-done"); line.textContent = "You're here"; btn.hidden = true; say("You're here"); said = "";
      setTimeout(() => { doneUntil = 0; draw(); ctx.kick(); }, BAR_DONE_MS);
    } catch (err) {
      busy = false; btn.disabled = false; btn.textContent = "I'm here";
      toast(err.reason || err.message);
      ctx.kick();
    }
  });
  setInterval(() => { if (item && item.type === "checkin" && !el.hidden && Date.now() >= doneUntil && !busy) draw(); }, 30000);
  return { take, draw };
}
