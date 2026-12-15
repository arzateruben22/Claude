/* Spot Me: the one poll and the server's clock (SPEC 5.1).

   One timer calls api.pulse(): every 30 s while the Feed shows, 60 s on any other view, 120 s after 5 minutes without a
   tap or scroll; only while the page is visible. Signed out: once on load and every 60 s on the Feed (for the counts).
   It fires at once when the page comes back and when the phone is back online, and stops on pagehide. Its answer feeds
   the presence strip and my status (js/online.js); later slices hang the Sessions badge on the same answer.

   serverNow() = Date.now() + the skew measured from each answer's `now`, so countdowns follow the server's clock. */

import { api, signedIn, viewerTz, demoRunOut } from "./api.js";
import { PRESENCE, inboxBadge, primaryOf, countdown, levelById, fmtTime, minutesIn, CANCEL_REASONS, isLateCancel, LOCK } from "./levels.js";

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
 * happens instead. (The Shows up clause of a late call-off arrives with the badge, LK5.)
 */
export function offWords({ locked = [], waiting = 0, startsAt, now = Date.now(), live = false }) {
  const late = Date.parse(startsAt) - now < LOCK.lateCancelMin * 60000 && Date.parse(startsAt) > now;
  const lateLine = late ? " It's less than 2 hours away." : "";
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
      if (a.type !== "request") continue;   // asks to train arrive with their cards in slice LK7
      const g = groups.find((x) => x.sid === a.session.id);
      if (g) g.items.push(a); else groups.push({ sid: a.session.id, s: a.session, items: [a] });
    }
    for (const g of groups) {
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
            <p class="rq-who"><button type="button" class="who" data-member="${esc(a.from.id)}">${esc(name(a.from))}</button>${lv ? ` <span class="muted">· ${esc(lv.name)}</span>` : ""}${sample(a.from)}</p></div>
          <p class="rq-what">wants to join ${esc(g.s.focus)} · ${esc(ctx.whenOf(g.s))}</p>
          <p class="rq-when small muted" data-closes="${esc(a.closes_at || "")}">${esc(closesIn(a.closes_at || g.s.starts_at))}</p>
          <div class="rq-acts">${acts}</div>
          <p class="form-error" role="alert"></p>
        </li>`);
      }
    }
    return out.join("");
  }
  function lockedHtml(l, primary) {
    const s = l.session, people = l.people || [];
    const names = people.map(name);
    const withWho = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    const host = l.role === "host";
    const hostName = host ? "" : name(s.host);
    const lateOne = people.find((p) => p.late);
    const note = lateOne ? `${name(lateOne)} is running ${lateOne.late} min late` : "";
    const out = outOpen.has(s.id);
    const links = host
      ? `<button type="button" class="link-btn" data-act="host-edit">Edit note or spots</button> <button type="button" class="link-btn" data-act="calloff">Call it off</button>`
      : `<button type="button" class="link-btn" data-act="out">Can't make it</button>`;
    const lateWarn = !host && out && lateNow(l);
    // a private session (an accepted ask) ends with its only partner (R7), so the demo can't say the spot opens again
    const off = s.private ? "The session is off for both of you." : "Your spot opens up again.";
    const ask = lateWarn
      ? `It's less than 2 hours away. ${ctx.live ? `${esc(hostName)} will be told now.` : off}`
      : ctx.live ? `Can't make it? ${esc(hostName)} will be told.` : `Can't make it? ${off}`;
    const why = outWhy.get(s.id) || "";
    const panel = `<div class="lk-out${lateWarn ? " is-late" : ""}" role="group" aria-labelledby="out-${esc(s.id)}" data-late="${lateWarn ? 1 : 0}">
        <p id="out-${esc(s.id)}" role="status">${ask}</p>
        <p class="lk-why-label small muted" id="why-${esc(s.id)}">Tell ${esc(hostName)} why (optional)</p>
        <div class="lk-why" role="radiogroup" aria-labelledby="why-${esc(s.id)}">${CANCEL_REASONS.map((c) => `<button type="button" class="chip" role="radio" aria-checked="${c.id === why}" data-why="${esc(c.id)}">${esc(c.name)}</button>`).join(" ")}</div>
        <div class="lk-out-acts"><button type="button" class="btn btn-secondary btn-sm" data-act="out-yes">Yes, I can't make it</button> <button type="button" class="link-btn" data-act="out-no">Keep my spot</button></div>
      </div>`;
    /* a host of several people (a Test Day, or more than one spot): one line per person, each with Remove */
    const several = host && (people.length > 1 || (s.partners_wanted || 1) > 1);
    const state = (p) => (p.here ? "here" : p.late ? `${p.late} min late` : "locked in");
    const ppl = several && people.length ? `<ul class="lk-ppl">${people.map((p) => `<li class="lk-person" data-who="${esc(p.id)}"><span>${esc(name(p))} <span class="muted">· ${esc(state(p))}</span></span> <button type="button" class="link-btn" data-act="remove" aria-label="Remove ${esc(name(p))}">Remove</button></li>`).join("")}</ul>` : "";
    return `<li class="card lk-card" data-id="${esc(s.id)}" data-role="${host ? "host" : "partner"}">
      <div class="lk-top"><span class="pill pill-ok">Locked in</span><span class="lk-count" data-starts="${esc(s.starts_at)}">${esc(countdown(s.starts_at, serverNow()))}</span></div>
      <h3 class="lk-title">${esc(s.focus)} with ${people.length ? people.slice(0, 2).map((p, i, a) => `<span class="lk-nm"><button type="button" class="who" data-member="${esc(p.id)}">${esc(name(p))}</button>${i < a.length - 1 ? "," : ""}</span>`).join(" ") + (people.length > 2 ? ` +${people.length - 2}` : "") : esc(withWho || "your partner")}${people.some((p) => p.sample) ? ` <span class="pill pill-xs">Sample</span>` : ""}</h3>
      <p class="lk-when"><time datetime="${esc(s.starts_at)}">${esc(ctx.whenOf(s))}</time></p>
      <p class="lk-where small muted">${esc(s.gym)}</p>
      ${note ? `<p class="lk-note">${esc(note)}</p>` : ""}
      ${ppl}
      <div class="lk-acts"><button type="button" class="btn btn-primary" data-act="cal">Add to calendar</button></div>
      ${out ? panel : `<div class="lk-links">${links}</div>`}
      <p class="form-error" role="alert"></p>
    </li>`;
  }
  function waitingHtml(w) {
    const s = w.session;
    const closes = w.closes_at ? fmtTime(minutesIn(new Date(Date.parse(w.closes_at)), s.tz || viewerTz)) : "";
    return `<li class="wt-row" data-id="${esc(s.id)}">
      <p class="wt-line">Asked to join <b>${esc(name(s.host))}'s</b> ${esc(s.focus)} · ${esc(ctx.whenOf(s))}${closes ? ` · closes ${esc(closes)}` : ""}${s.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}</p>
      <div class="wt-acts"><button type="button" class="link-btn" data-act="withdraw">Withdraw</button> ${ctx.live ? "" : `<button type="button" class="link-btn wt-demo" data-act="runout">Demo: let it run out</button>`}</div>
    </li>`;
  }
  function recentHtml(list) {
    const shown = list.slice(0, recentAll ? RECENT_MAX : RECENT_N);
    return shown.map((r) => {
      const go = r.session_id || (r.actor && r.actor.id && r.actor.id !== "me");
      const inner = `<span class="nw-dot${r.read ? "" : " is-new"}" aria-hidden="true"></span><span class="nw-line">${esc(r.line)}${r.read ? "" : `<span class="sr-only"> (new)</span>`}</span><span class="nw-at small muted">${esc(agoLabel(r.at, serverNow()))}</span>`;
      return `<li class="nw-item" data-nid="${esc(r.id)}">${go ? `<button type="button" class="nw-go" data-sid="${esc(r.session_id || "")}" data-actor="${esc((r.actor && r.actor.id) || "")}">${inner}</button>` : `<div class="nw-go">${inner}</div>`}</li>`;
    }).join("") + (list.length > shown.length ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-act="more-recent">Show more</button></li>` : "");
  }
  function postHtml(b, primary, empty) {
    if (b.hosting) return ctx.card(b.hosting);
    const coral = primary && primary.type === "post";
    const btn = `<button type="button" class="btn ${coral ? "btn-brand" : "btn-secondary"}" data-post-new>+ Post a session</button>`;
    if (empty) return `<li class="empty"><h3>Nothing booked yet</h3><p class="muted small">Join a session from the board, or post your own.</p><div class="ib-empty-acts"><a class="btn btn-primary" href="#partners">Find a partner</a>${btn}</div></li>`;
    return `<li class="ib-post">${btn}</li>`;
  }
  /* the one coral (primaryOf), with the requests I'm passing on set aside. Check-ins are left out until LK4 draws I'm here
     (a coral needs a button to land on); restore `locked` then, with the check-in count in the inbox's `todo`. */
  const primaryNow = () => primaryOf({ ...box, locked: [], answer: (box.answer || []).filter((a) => a.type !== "request" || !passing.has(`${a.session.id}|${a.from.id}`)) }, lastReviews, serverNow());
  let lastReviews = [];
  function draw(b, reviews) {
    box = b; lastReviews = reviews || [];
    const primary = primaryNow();
    const answer = (b.answer || []).filter((a) => a.type === "request");
    const locked = b.locked || [], waiting = b.waiting || [], recent = b.recent || [];
    $("#answerWrap").hidden = !answer.length;
    $("#answerN").textContent = answer.length ? `· ${answer.length}` : "";
    $("#answerList").innerHTML = answerHtml(answer, primary);
    $("#lockedWrap").hidden = !locked.length;
    $("#lockedList").innerHTML = locked.map((l) => lockedHtml(l, primary)).join("");
    $("#waitingWrap").hidden = !waiting.length;
    $("#waitingN").textContent = waiting.length ? `· ${waiting.length}` : "";
    $("#waitingList").innerHTML = waiting.map(waitingHtml).join("");
    const empty = !answer.length && !locked.length && !waiting.length && !b.hosting;
    $("#postHead").hidden = !b.hosting;
    $("#mineCards").innerHTML = postHtml(b, primary, empty);
    $("#recentWrap").hidden = !recent.length;
    $("#recentList").innerHTML = recentHtml(recent);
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
  }

  /* ── taps ── */
  const errIn = (el, msg) => { const e = el && el.querySelector(".form-error"); if (e) e.textContent = msg; };
  async function sendPass(key) {
    const p = passing.get(key); if (!p || p.told) return;
    clearTimeout(p.timer);
    const [sid, who] = key.split("|");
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
    const answer = (box.answer || []).filter((a) => a.type === "request");
    $("#answerList").innerHTML = answerHtml(answer, primary);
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
  $("#lockedList").addEventListener("click", async (e) => {
    const who = e.target.closest("[data-member]"); if (who) return ctx.openMember(who.dataset.member);
    const chip = e.target.closest("[data-why]");
    if (chip) {   // a reason chip: pick it, or tap it again to clear it
      const id = chip.closest(".lk-card").dataset.id, on = chip.getAttribute("aria-checked") !== "true";
      if (on) outWhy.set(id, chip.dataset.why); else outWhy.delete(id);
      chip.parentElement.querySelectorAll("[data-why]").forEach((c) => c.setAttribute("aria-checked", String(on && c === chip)));
      return;
    }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest(".lk-card"); const id = card && card.dataset.id;
    const l = ((box && box.locked) || []).find((x) => x.session.id === id); if (!l) return;
    const act = b.dataset.act, s = l.session;
    if (act === "cal") return ctx.openCal(s);
    if (act === "host-edit") return ctx.openPost(s);
    if (act === "out" || act === "out-no") {
      if (act === "out") outOpen.add(id); else { outOpen.delete(id); outLate.delete(id); outWhy.delete(id); }
      card.outerHTML = lockedHtml(l, null);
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
          outLate.add(id); card.outerHTML = lockedHtml(l, null);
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
      const body = `Remove ${name(p)} from this session? ${ctx.live ? "They'll be told." : "Their spot opens up again."}${soon ? " It's less than 2 hours away." : ""}`;
      if (!(await ctx.confirmBox(`Remove ${name(p)}?`, body, "Remove"))) return;
      const send = (late_ok) => api.cancel(id, { lifter: p.id, late_ok });
      try {
        try { await send(soon); }
        catch (err) {
          if (err.code !== "would_be_late") throw err;
          if (!(await ctx.confirmBox("It's less than 2 hours away", `${name(p)} will be told now, and it counts as a late call-off.`, "Remove anyway"))) return;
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
    const c = document.querySelector(`#lockedList [data-id="${CSS.escape(id)}"], #mineCards [data-id="${CSS.escape(id)}"], #answerList [data-sid="${CSS.escape(id)}"]`);
    if (!c) return false;
    c.scrollIntoView({ block: "center" }); c.querySelector("button")?.focus({ preventScroll: true });
    return true;
  }
  /* the countdowns follow the server's clock every 30 s; a card whose moment has passed (a request's hour, a start) is
     read again, so what's on screen is what's true now */
  setInterval(() => {
    if (ctx.view() !== "sessions" || !box) return;
    const now = serverNow();
    document.querySelectorAll("#lockedList .lk-count").forEach((el) => { el.textContent = countdown(el.dataset.starts, now); });
    // an open Can't make it panel whose late window was crossed meanwhile shows the warning by itself (SPEC 5.4)
    for (const id of outOpen) {
      const l = (box.locked || []).find((x) => x.session.id === id), card = document.querySelector(`#lockedList .lk-card[data-id="${CSS.escape(id)}"]`);
      if (!l || !card) continue;
      const shown = card.querySelector(".lk-out")?.dataset.late === "1";
      if (shown !== lateNow(l)) {
        const had = document.activeElement && card.contains(document.activeElement) ? document.activeElement.dataset.act || document.activeElement.dataset.why : null;
        card.outerHTML = lockedHtml(l, null);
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
  return { refresh, badge, counts, flush, scrollTo, sessionOf };
}
