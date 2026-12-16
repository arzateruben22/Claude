/* Spot Me: partner reviews.
   - "Review your partners" on Sessions: people you trained with in the last 14 days.
   - A four-step sheet: How'd it go → Shout-outs → Note → Done.
   - Review summaries on profiles (the reviewed member can hide any review of themselves).
   - The 3D wall of recent reviews on the signed-out Feed.
   The server enforces every rule (only people who shared a started session, once each); the page just mirrors them. */
import { api, LIVE, signedIn, viewerTz } from "./api.js";
import { REVIEW_OUTCOMES, REVIEW_TAGS, REVIEW_LIMITS, LOCK, whenLabel, levelById, checkReview } from "./levels.js";
import { serverNow } from "./inbox.js";

const STEPS = ["How'd it go", "Shout-outs", "Note", "Done"];
const tagName = (id) => (REVIEW_TAGS.find((t) => t.id === id) || { name: id }).name;

export function initReviews(ctx) {
  const { $, esc, initials, toast, skel, openSheet, closeSheet, openMember } = ctx;
  let items = [];                          // [{ session, people }]
  const r = { step: 0, session: null, person: null, outcome: "", tags: [], note: "" };

  /** SPEC 5.4 (over): I never checked in and check-in has closed. Said for a day after the start, where the card just
   *  was; older rows (and sessions from before check-in existed) don't carry the line. */
  const closedHere = (s) => { const ago = serverNow() - Date.parse(s.starts_at); return s.me_here === false && ago > LOCK.checkinAfterMin * 60000 && ago < 864e5; };
  /* ── Sessions tab: who you can review ── */
  async function drawToReview() {
    const wrap = $("#reviewWrap"); if (!wrap) return;
    if (!signedIn()) { wrap.hidden = true; return []; }
    const done = skel($("#reviewList"), "review", 1, { show: wrap });
    try { items = (await api.toReview()).items; } catch (_e) { items = []; } finally { done(); }
    wrap.hidden = !items.length;
    $("#reviewList").innerHTML = items.map((it) => `<li class="card rv-item" data-sid="${esc(it.session.id)}">
        <div class="rv-sess"><b>${esc(it.session.focus)}</b><span class="small muted">${esc(whenLabel(it.session.date, it.session.start_min, new Date(), it.session.tz || viewerTz, viewerTz))} · ${esc(it.session.gym)}</span>${closedHere(it.session) ? `<span class="small muted rv-closed">Check-in closed</span>` : ""}</div>
        <div class="rv-people">${it.people.map((p) => `<button type="button" class="rv-person" data-review="${esc(p.id)}"><span class="sr-only">Review ${esc(p.name)}</span>
          <span class="avatar" aria-hidden="true">${esc(initials(p.name))}${p.level ? `<span class="dot ${esc(p.level)}"></span>` : ""}</span><span class="rv-pname" aria-hidden="true">${esc(p.name)}</span><span class="rv-cta" aria-hidden="true">Review</span></button>`).join("")}</div>
      </li>`).join("");
    setPrimary(primary);
    return items;
  }
  /* SPEC 5.3: when the first review is the Sessions screen's one primary action, its first person's Review is the coral */
  let primary = false;
  function setPrimary(on) {
    primary = !!on;
    document.querySelectorAll("#reviewList .rv-cta.btn-brand").forEach((c) => c.classList.remove("btn", "btn-brand", "rv-cta-on"));
    const c = on && document.querySelector("#reviewList .rv-cta");
    if (c) c.classList.add("btn", "btn-brand", "rv-cta-on");
  }
  $("#reviewList")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-review]"); if (!b) return;
    const it = items.find((x) => x.session.id === b.closest("[data-sid]").dataset.sid);
    const p = it && it.people.find((x) => x.id === b.dataset.review);
    if (p) start(it.session, p);
  });

  /* ── the four-step sheet ──
     Built once: the stepper, the outcome buttons and the chips keep their nodes, so a pick only sets attributes (focus
     stays on the button, BL B26/B27) and the stepper's transitions can play (M19). Steps share one grid cell (M18): the
     sheet keeps one height; the step not shown is inert and hidden. Focus lands in each new step (M13). */
  const LAST = STEPS.length - 1;
  const CHECK = `<svg class="st-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  const finePointer = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
  let busy = false, refreshing = null;
  let seq = 0;                             // which sheet a send belongs to: a reply for a sheet that's gone never paints this one
  if ($("#rvSteps")) {
    $("#rvSteps").innerHTML = STEPS.map((label, i) => `<li class="st"><span class="st-dot" aria-hidden="true"><span class="st-num">${i + 1}</span>${CHECK}</span><span class="st-label">${esc(label)}<span class="sr-only"></span></span>${i < LAST ? `<span class="st-line" aria-hidden="true"><i></i></span>` : ""}</li>`).join("");
    $("#rvOutcome").innerHTML = REVIEW_OUTCOMES.map((o) => `<button type="button" class="rv-out out-${esc(o.id)}" data-out="${esc(o.id)}" aria-pressed="false"><b>${esc(o.name)}</b><span class="small">${esc(o.line)}</span></button>`).join("");
    $("#rvTags").innerHTML = REVIEW_TAGS.map((t) => `<button type="button" class="chip" data-tag="${esc(t.id)}" aria-pressed="false">${esc(t.name)}</button>`).join("");
  }

  function start(session, person) {
    /* the same person again before sending (a backdrop tap, Escape, Back): carry on where you were, typed note and all (B41) */
    const resume = r.session && r.person && r.session.id === session.id && r.person.id === person.id && r.step < LAST;
    if (!resume) {
      seq++; Object.assign(r, { step: 0, session, person, outcome: "", tags: [], note: "" }); $("#rvNote").value = ""; clearErr();
      if (busy) setBusy(false);                                          // a send for someone else may still be running
    }
    const who = person.name;
    $("#rvWho").innerHTML = `<span class="avatar">${esc(initials(who))}</span><span><b>${esc(who)}</b><span class="small muted">${esc(session.focus)} · ${esc(whenLabel(session.date, session.start_min, new Date(), session.tz || viewerTz, viewerTz))}</span></span>`;
    paint(0); openSheet("reviewSheet");
  }
  function clearErr() { const e = $("#rvError"); e.textContent = ""; $("#rvNote").removeAttribute("aria-invalid"); }
  /* M12/B29: the message sits right under the control it's about, only that control shakes, and it's scrolled into view
     above the sticky footer. field: the note itself is wrong (a local check), so it's marked invalid. */
  function fail(msg, field = false) {
    const at = r.step === 2 ? $("#rvNote") : $("#rvOutcome"), e = $("#rvError");
    if (e.previousElementSibling !== at) at.after(e);
    e.textContent = msg;
    if (field && r.step === 2) at.setAttribute("aria-invalid", "true");
    at.classList.remove("shake"); void at.offsetWidth; at.classList.add("shake");
    e.scrollIntoView({ block: "nearest" });
  }
  /* M15/B31: one send at a time; Back and Skip wait too */
  function setBusy(on) {
    busy = on; const b = $("#rvNext");
    b.disabled = on; b.setAttribute("aria-busy", String(on)); $("#rvBack").disabled = on; $("#rvSkip").disabled = on;
    if (on) b.textContent = "Sending…"; else paintFoot();
  }
  /* the footer never collapses (M18): on Review sent it holds Done instead of Back and Send */
  function paintFoot() {
    const noShow = r.outcome === "no_show", done = r.step === LAST;
    $("#rvBack").hidden = done; $("#rvNext").hidden = done;
    $("#rvClose").hidden = !done;   // on Done "Train with {name} again?" opens their profile (C22)
    $("#rvBack").style.visibility = r.step === 0 ? "hidden" : "visible";
    $("#rvNext").textContent = r.step === 2 || (r.step === 0 && noShow) ? "Send review" : "Continue";
    $("#rvSkip").hidden = !(r.step === 1 || r.step === 2);
  }
  /* the stepper: classes and attributes only (M19). After "Didn't show" Shout-outs and Note are skipped, not done (B39). */
  function paintSteps() {
    const done = r.step === LAST, noShow = r.outcome === "no_show", ol = $("#rvSteps");
    [...ol.children].forEach((li, i) => {
      const skip = noShow && (i === 1 || i === 2), isDone = !skip && (i < r.step || done), cur = i === r.step && !done;
      li.classList.toggle("is-done", isDone); li.classList.toggle("is-cur", cur); li.classList.toggle("is-skip", skip);
      if (cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      li.querySelector(".sr-only").textContent = isDone ? " (done)" : skip ? " (skipped)" : "";
    });
    ol.setAttribute("aria-label", done ? "Review sent" : `Step ${r.step + 1} of ${LAST}: ${STEPS[r.step]}`);
  }
  function paintPicks() {
    [...$("#rvOutcome").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.out === r.outcome)));
    [...$("#rvTags").children].forEach((b) => b.setAttribute("aria-pressed", String(r.tags.includes(b.dataset.tag))));
  }
  /* dir: 1 forward, -1 back, 0 no move (open, resume). Only a real step change slides and moves focus. */
  function paint(dir = 0) {
    paintSteps(); paintPicks();
    $("#rvCount").textContent = `${$("#rvNote").value.length}/${REVIEW_LIMITS.note}`;
    document.querySelectorAll("#reviewSheet [data-step]").forEach((p) => {
      const on = +p.dataset.step === r.step, was = !p.inert;
      p.inert = !on;
      if (!on || !dir || was) { if (!on) p.classList.remove("in-l", "in-r"); return; }
      p.classList.remove("in-l", "in-r"); void p.offsetWidth; p.classList.add(dir > 0 ? "in-r" : "in-l");
    });
    $("#rvDoneText").textContent = r.outcome === "no_show"
      ? "Thanks for telling us. Only the moderators see no-shows, and it helps keep the board reliable."
      : `${r.person ? r.person.name : ""} will see it on their profile. Good reviews help people at your level find each other.`;
    paintThen();
    paintFoot();
    /* on touch the optional note isn't focused (the keyboard stays down until they tap it) */
    if (dir) (r.step === 2 && finePointer() ? $("#rvNote") : $(`#rvH${r.step}`)).focus({ preventScroll: true });
  }
  /* C22: the Done step's one coral. Keep {name} as a partner when the server says we can (can_keep, from the send); else
     the next person waiting, picked from memory (BL M14: no wait for the list to refresh, it refreshes behind). "Train
     with {name} again?" is a quiet link to their profile. */
  const then = { keep: false, kept: "", next: null, left: 0 };
  function nextUp() {
    const rest = [];
    for (const it of items) for (const p of it.people) if (!(it.session.id === r.session.id && p.id === r.person.id)) rest.push({ session: it.session, person: p });
    return { next: rest[0] || null, left: rest.length };
  }
  function paintThen() {
    const done = r.step === LAST, nm = r.person ? String(r.person.name) : "";
    const keep = done && then.keep && !then.kept, nx = done && !keep && !then.kept && then.next;
    $("#rvKeep").hidden = !keep; $("#rvKeep").textContent = `Keep ${nm} as a partner`;
    $("#rvNextUp").hidden = !nx; $("#rvNextUp").textContent = nx ? `Review ${then.next.person.name} · ${then.left} left` : "";
    $("#rvKept").hidden = !(done && then.kept); $("#rvKept").textContent = then.kept;
    $("#rvAgain").hidden = !done || r.outcome === "no_show"; $("#rvAgain").textContent = `Train with ${nm} again?`;
    $("#rvClose").className = `btn ${keep || nx ? "btn-secondary" : "btn-primary"}`;
  }
  /* skipNote: Skip on the Note step sends without it, but the typed note stays in the box until the send succeeds */
  async function send(skipNote = false) {
    if (busy) return;
    const note = skipNote ? "" : $("#rvNote").value, mine = seq, who = r.person.name;
    const c = checkReview({ outcome: r.outcome, tags: r.tags, note });      // M16: the server's own rule first, no round trip
    if (!c.ok) return fail(c.reason, true);
    clearErr(); setBusy(true);
    try {
      const res = await api.review(r.session.id, r.person.id, { outcome: r.outcome, tags: r.tags, note });
      /* the sheet was opened for someone else meanwhile (start() already let go of busy; a send of theirs may be running) */
      if (mine !== seq) { refreshing = drawToReview(); return; }
      if (skipNote) $("#rvNote").value = "";
      Object.assign(then, { keep: !!(res && res.can_keep) && r.outcome !== "no_show", kept: "" }, nextUp());
      r.step = LAST; setBusy(false); paint(1);
      refreshing = drawToReview();                                         // in the background: Done shows at once
      if (ctx.reviewed) refreshing.then(() => ctx.reviewed(), () => {});   // a Locked in card's Review button goes (LK4)
    } catch (err) {
      if (mine !== seq) { toast(`Your review of ${who} didn't send. ${err.reason || err.message}`); return; }
      setBusy(false); fail(err.reason || err.message);
    }
  }
  function next() {
    if (busy) return;
    if (r.step === 0 && !r.outcome) return fail("Pick how it went.");
    if (r.step === 2 || (r.step === 0 && r.outcome === "no_show")) return send();   // no_show: nothing to shout out
    clearErr(); r.step++; paint(1);
  }
  /* B26: a pick sets aria-pressed and the button's label; nothing is rebuilt, nothing slides, focus stays put */
  $("#rvOutcome")?.addEventListener("click", (e) => { const b = e.target.closest("[data-out]"); if (!b || busy) return; r.outcome = b.dataset.out; clearErr(); paintPicks(); paintSteps(); paintFoot(); });
  $("#rvTags")?.addEventListener("click", (e) => { const b = e.target.closest("[data-tag]"); if (!b) return; const t = b.dataset.tag; r.tags = r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t]; b.setAttribute("aria-pressed", String(r.tags.includes(t))); });
  $("#rvNote")?.addEventListener("input", () => { $("#rvCount").textContent = `${$("#rvNote").value.length}/${REVIEW_LIMITS.note}`; if ($("#rvError").textContent) clearErr(); });   // B30
  $("#rvForm")?.addEventListener("submit", (e) => { e.preventDefault(); next(); });
  $("#rvBack")?.addEventListener("click", () => { if (r.step > 0 && !busy) { r.step--; clearErr(); paint(-1); } });
  $("#rvSkip")?.addEventListener("click", () => { if (busy) return; if (r.step === 1) { r.tags = []; r.step = 2; clearErr(); paint(1); } else if (r.step === 2) send(true); });
  $("#rvClose")?.addEventListener("click", () => closeSheet("reviewSheet"));
  $("#rvAgain")?.addEventListener("click", () => { closeSheet("reviewSheet"); openMember(r.person.id); });
  $("#rvNextUp")?.addEventListener("click", async () => { const n = then.next; if (!n) return; await refreshing; start(n.session, n.person); $("#rvH0").focus({ preventScroll: true }); });
  $("#rvKeep")?.addEventListener("click", async () => {
    const b = $("#rvKeep"), nm = String(r.person.name); b.disabled = true;
    try {
      const k = await api.keep(r.person.id);
      then.kept = k && k.now === "accepted" ? `You and ${nm} are partners now.` : `Offered. ${nm} will see it in Sessions.`;
      paintThen();
      document.dispatchEvent(new CustomEvent("spotme:connections"));
    } catch (err) { then.kept = err.reason || err.message; paintThen(); }
    finally { b.disabled = false; $("#rvH3").focus({ preventScroll: true }); }
  });
  /* B36: the row that opened the sheet is gone after a review; hand focus to the next person waiting, else the page heading */
  $("#reviewSheet")?.addEventListener("close", async () => {
    if (r.step !== LAST) return;
    await refreshing;
    if (document.querySelector("dialog[open]")) return;                    // another sheet (their profile) has focus
    const to = $("#reviewList .rv-person") || $("#sessionsTitle");
    to?.focus({ preventScroll: true });
  });

  /* ── a profile's reviews ── */
  function memberReviews(m) {
    const v = m.reviews;
    if (!v || !v.count) return `<div class="rv-summary"><h3 class="label">Partner reviews</h3><p class="small muted">${m.connection === "self" ? "Partners can review you after a session together." : "No reviews yet."}</p></div>`;
    const top = Object.entries(v.tags).sort((a, b) => b[1] - a[1]);
    return `<div class="rv-summary">
      <h3 class="label">Partner reviews <span class="muted" style="font-weight:400">· ${v.count} · ${v.great} great</span></h3>
      ${top.length ? `<div class="chip-row rv-tagcount">${top.map(([t, n]) => `<span class="chip is-static">${esc(tagName(t))} <span class="count">${n}</span></span>`).join("")}</div>` : ""}
      <ul class="rv-notes">${v.recent.map((x) => `<li><p>“${esc(x.note)}”</p><span class="small muted">${esc(x.from)} · ${x.outcome === "great" ? "Great" : "Good"}${x.sample ? " · Sample" : ""}</span>${x.id ? `<button type="button" class="link-btn small" data-rv-hide="${esc(x.id)}">Hide</button>` : ""}</li>`).join("")}</ul>
    </div>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rv-hide]"); if (!b) return;
    b.disabled = true;
    try { await api.reviewHide(b.dataset.rvHide); b.closest("li").remove(); toast("Hidden. It no longer shows on your profile."); } catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });

  /* ── the signed-out Feed: a slow 3D wall of real reviews ── */
  /* B7 + scan #68: one fetch, kept a few minutes (the server limits this read per address); a failed read keeps what
     showed. The wall is rebuilt only when the list or its column count changes, so a return to the Feed doesn't restart it. */
  const WALL_MS = 5 * 60 * 1000;
  const wall = { list: null, at: 0, p: null, key: "" };
  function wallList() {
    if (wall.list && Date.now() - wall.at < WALL_MS) return Promise.resolve(wall.list);
    wall.p ||= api.reviewsWall().then((r) => { wall.list = (r && r.reviews) || []; wall.at = Date.now(); return wall.list; },
      () => wall.list || []).finally(() => { wall.p = null; });
    return wall.p;
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  async function drawWall() {
    const box = $("#reviewWall"); if (!box) return;
    if (signedIn()) { box.hidden = true; return; }
    box.hidden = false;                                  // B0: the headline and Get started never wait for the reviews
    const list = await wallList();
    if (signedIn()) { box.hidden = true; return; }       // signed in while it loaded
    buildWall(list);
  }
  const wallCard = (x) => {
    const l = x.about.level && levelById(x.about.level);
    return `<figure class="wall-card"><blockquote>“${esc(x.note)}”</blockquote>
      <figcaption><span class="avatar" aria-hidden="true">${esc(initials(x.from.name))}</span><span><b>${esc(x.from.name)}</b><span class="small muted">about ${esc(x.about.name)}</span>${l ? `<span class="wall-lv small muted"><span class="dot ${esc(l.id)}" aria-hidden="true"></span>${esc(l.name)}</span>` : ""}</span></figcaption>
      <div class="wall-tags">${x.tags.slice(0, 2).map((t) => `<span>${esc(tagName(t))}</span>`).join("")}${x.sample ? `<span class="is-sample">Sample</span>` : ""}</div></figure>`;
  };
  function buildWall(list) {
    const cols = $("#wallCols"), pause = $("#wallPause");
    $("#wallNote").hidden = LIVE;
    if (!list.length) { cols.hidden = true; pause.hidden = true; wall.key = ""; return; }
    cols.hidden = false;
    if (!cols.offsetParent) return;                      // the Feed is hidden: nothing to measure; checked again on the next route to it
    // M0: only as many columns as the frame shows; M1: flat for reduced motion or too few reviews to fill them
    const w = cols.clientWidth, n = w < 460 ? 2 : w < 560 ? 3 : 4;
    const flat = reduced.matches || list.length < 2 * n;
    const key = `${n}|${flat}|${JSON.stringify(list.map((x) => [x.at, x.from.id, x.about.id, x.note, x.tags, x.sample]))}`;
    if (key === wall.key) return;
    wall.key = key;
    cols.classList.toggle("is-flat", flat);
    pause.hidden = flat;
    if (flat) {
      cols.tabIndex = 0;                                 // a keyboard scrolls the row
      cols.innerHTML = list.map(wallCard).join("");
      return;
    }
    cols.removeAttribute("tabindex");
    const split = Array.from({ length: n }, (_, i) => list.filter((_x, j) => j % n === i));
    cols.innerHTML = `<div class="wall-tilt">${split.map((c, i) => `<div class="wall-col${i % 2 ? " is-rev" : ""}"><div class="wall-track">${c.map(wallCard).join("")}</div></div>`).join("")}</div>`;
    // M0 + B1: enough copies to cover the column at every point of the loop; M4 + B4: one calm speed (11-15.5 px/s)
    cols.querySelectorAll(".wall-col").forEach((col, i) => {
      const first = col.firstElementChild, h = first.offsetHeight + 12, need = Math.ceil(col.clientHeight / h) + 1;
      for (let k = 1; k < need; k++) { const c = first.cloneNode(true); c.setAttribute("aria-hidden", "true"); col.append(c); }
      col.style.setProperty("--dur", (h / (11 + i * 1.5)).toFixed(1) + "s");
    });
  }
  /* M2: Pause for a phone and a keyboard; holding the wall pauses it too */
  $("#wallPause")?.addEventListener("click", (e) => {
    const b = e.currentTarget, on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on)); $("#reviewWall .wall").classList.toggle("is-paused", on);
  });
  const held = (on) => () => $("#wallCols").classList.toggle("is-held", on);
  $("#wallCols")?.addEventListener("pointerdown", held(true));
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => $("#wallCols")?.addEventListener(t, held(false)));
  /* a new width (rotation, a resized window) or a change to reduced motion: rebuilt only if the columns or the mode change */
  let wallRsz = 0;
  const rewall = () => { if (wall.list && !$("#reviewWall").hidden) buildWall(wall.list); };
  addEventListener("resize", () => { clearTimeout(wallRsz); wallRsz = setTimeout(rewall, 200); });
  reduced.addEventListener?.("change", rewall);

  return { drawToReview, setPrimary, memberReviews, drawWall, start };
}
