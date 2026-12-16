/* Spot Me: who's on right now, at the top of the Feed, and "Show me as" (SPEC 5.7, real presence).

   Everything here comes from the server's answer to `pulse` (js/inbox.js polls it; a tap sends one): who is on, where
   (only where the server's placeVisible lets me see it), and my own status as the server stored it. Nothing is
   self-asserted by another page: names, levels and places are the server's. A status ends on the server (Need a spotter
   after 45 minutes, At the gym after 90), so the countdowns here only show what the server already decided.

   The note under the strip always says what is true: signed out, the counts and "Sign in to see who"; never picked a
   status, "You're hidden until you pick a status below"; the demo, "these are sample people". Sample people carry a
   Sample label wherever they appear. Everything another member sent is set as text (esc), never as markup. */

import { levelById } from "./levels.js";
import { LIVE, signedIn } from "./api.js";

export const STATUSES = [
  { id: "online", name: "Online" },
  { id: "gym", name: "At the gym" },
  { id: "spot", name: "Need a spotter" },
];

/** Minutes left until `until` on the server's clock, at least 1 while it hasn't passed; 0 once it has. */
export const minsLeft = (until, now) => { const ms = Date.parse(until) - now; return ms > 0 ? Math.max(1, Math.ceil(ms / 60000)) : 0; };
/** The line under a person in the strip. short: the phone form, one line in a 76px column ("Spotter · 32m",
 *  "At Iron Works" without the city); the full line stays the title and what a screen reader hears. */
export function personLine(p, now, short = false) {
  const place = short && p.gym ? String(p.gym).split(" · ")[0] : p.gym;
  if (p.status === "spot") {
    const m = minsLeft(p.until, now);
    return short ? `Spotter${m ? ` · ${m}m` : ""}` : `Needs a spotter${place ? ` · ${place}` : ""}${m ? ` · ${m} min left` : ""}`;
  }
  if (p.status === "gym") return place ? `At ${place}` : "At the gym";
  return "Online";
}
/** The strip's status line: the full form (wider screens) and the phone form; CSS shows one. */
const lineHtml = (esc, p, now) => `<span class="ol-full">${esc(personLine(p, now))}</span><span class="ol-short">${esc(personLine(p, now, true))}</span>`;
/** The note under the strip (SPEC 5.7's table), for one answer. */
export function presenceNote({ signedIn: ins, live, me, people = [], counts, failed }) {
  if (failed) return "Can't reach the server. This may be out of date.";
  const c = counts || { online: 0, gym: 0, spot: 0 }, total = c.online + c.gym + c.spot;
  if (!ins || !me) {
    if (!total) return "Nobody's on right now.";
    const parts = [`${total} ${live ? "online" : "sample members on"}`, c.gym && `${c.gym} at the gym`, c.spot && `${c.spot} need${c.spot === 1 ? "s" : ""} a spotter`].filter(Boolean);
    return ins ? parts.join(" · ") + "." : parts.join(" · ") + ". Sign in to see who.";
  }
  if (!me.picked) return "You're hidden until you pick a status below.";
  if (!live) return "Demo: these are sample people. Only you can see your status.";
  if (!people.length) return "Nobody else is on right now.";
  return "";
}

export function initOnline(ctx) {
  const { $, esc, initials, openMember, toast, getMe, inbox, serverNow, pickGym, openSignin } = ctx;
  const spotPost = ctx.spotPost || (() => {});
  const homeOf = ctx.homeOf || (() => null);
  let last = null;            // the last answer: { me, people, counts, code }
  let failed = false, busy = "", error = "", ended = false, endedAt = 0;

  /* ── the strip ── */
  function drawStrip() {
    const me = getMe(), ins = signedIn() && !!last?.me;
    const people = ins ? last.people || [] : [];
    const now = serverNow();
    const list = [];
    if (ins && last.me.status !== "hidden") list.push({ key: "you", you: true, id: me ? me.id : "", name: "You", level: (me && me.level) || "", status: last.me.status, gym: last.me.gym, until: last.me.until, mood: (me && me.mood) || null });
    for (const p of people) list.push({ key: "p-" + p.id, ...p });
    $(".tonight-card .tn-online").classList.toggle("is-stale", failed);
    const others = people.length;
    $("#onlineCount").textContent = !ins || !others ? "" : !LIVE ? "Sample" : `${others} other${others === 1 ? "" : "s"}`;
    const ul = $("#onlineList");
    ul.hidden = !list.length;
    ul.innerHTML = list.map((p) => {
      const line = personLine(p, now);
      const lv = p.level && levelById(p.level) ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : "";
      return `<li><button type="button" class="on-person st-${esc(p.status)}${p.you ? " is-you" : ""}" data-online="${esc(p.key)}"><span class="sr-only">${esc(p.name)}, ${esc(line)}${p.mood ? `, feeling “${esc(p.mood)}”` : ""}${p.sample ? ", sample" : ""}</span>
        <span class="avatar on-av" aria-hidden="true">${esc(initials(p.you ? (me && me.name) || "You" : p.name))}${lv}<i class="on-dot" aria-hidden="true"></i></span>
        <span class="on-name" aria-hidden="true">${esc(p.name)}</span>
        <span class="on-line" title="${esc(line)}" aria-hidden="true" data-line="${esc(p.key)}">${lineHtml(esc, p, now)}</span>${p.mood ? `<span class="on-mood" title="${esc(p.mood)}" aria-hidden="true">“${esc(p.mood)}”</span>` : ""}${p.sample ? `<span class="on-sample" aria-hidden="true">Sample</span>` : ""}</button></li>`;
    }).join("");
    const note = presenceNote({ signedIn: signedIn(), live: LIVE, me: last?.me || null, people, counts: last?.counts, failed });
    const n = $("#onlineNote"); n.textContent = note; n.hidden = !note;
  }

  /* ── "Show me as" and the panel: what the server answered, not what was tapped ── */
  function drawSeg() {
    const st = signedIn() && last?.me && last.me.picked && last.me.status !== "hidden" ? last.me.status : "";
    $("#myStatus").querySelectorAll("[data-st]").forEach((b) => {
      const name = STATUSES.find((s) => s.id === b.dataset.st).name;
      b.setAttribute("aria-pressed", String(b.dataset.st === st));
      b.disabled = !!busy;
      b.textContent = busy === b.dataset.st ? name + "…" : name;
    });
  }
  function drawPanel() {
    const box = $("#statusPanel"); if (!box) return;
    const me = signedIn() ? last?.me : null;
    const err = error ? `<p class="form-error" role="alert">${esc(error)}</p>` : "";
    const hide = `<button type="button" class="link-btn small" data-st-hide>Hide me</button>`;
    box.className = "st-panel";
    if (!me || (!me.picked && me.status === "hidden")) { box.innerHTML = err; return; }
    if (me.status === "hidden") {
      box.innerHTML = `<p class="small">You're hidden. Nobody can see you.</p><div class="st-links"><button type="button" class="link-btn small" data-st-show>Show me</button></div>${err}`;
      return;
    }
    if (me.status === "online") {
      box.innerHTML = `<p class="small muted">${LIVE ? "Members who are signed in can see you're online." : "You're showing as online. In the demo, only you can see it."}</p><div class="st-links">${hide}</div>${err}`;
      return;
    }
    const left = minsLeft(me.until, serverNow());
    if (me.status === "gym") {
      box.className = "st-panel is-gym";
      box.innerHTML = `${ended ? `<p class="small st-ended">Your spotter ask ended.</p>` : ""}
        <p class="small"><b>At ${esc(me.gym)}</b> <span class="muted">· shows for <span data-left>${left}</span> min, then turns off.</span></p>
        <div class="st-links"><button type="button" class="link-btn small" data-st-change>Change gym</button>${/^g[0-9a-z]{4}$/.test(String(me.gym_id || "")) ? `<button type="button" class="link-btn small" data-photo-add>Add a gym photo</button>` : ""}${hide}</div>${err}`;
      return;
    }
    box.className = "st-panel is-spot";
    box.innerHTML = `<div class="st-ask"><span class="st-pulse" aria-hidden="true"></span><div><b>Asking for a spotter at ${esc(me.gym)}</b> <span class="small muted"><span data-left>${left}</span> min left</span></div></div>
      <div class="st-acts"><button type="button" class="btn btn-primary btn-sm" data-st-done>Got my spot</button><button type="button" class="btn btn-secondary btn-sm" data-st-post>Post it to the board</button></div>
      <div class="st-links"><button type="button" class="link-btn small" data-st-change>Change gym</button>${hide}</div>${err}`;
  }
  function draw() { drawStrip(); drawSeg(); drawPanel(); }

  /* ── an answer from the server (a poll or a tap) ── */
  function take(r, sent) {
    const was = last?.me;
    // the 45 minutes ran out between two answers: say so (for a minute: a return from the background can bring two
    // answers at once), then just show At the gym. Any tap of mine ends the note.
    const nowGym = !!(r.me && r.me.status === "gym");
    if ((sent && sent.set) || !nowGym) endedAt = 0;
    else if (was && was.status === "spot") endedAt = Date.now();
    else if (endedAt && Date.now() - endedAt > 60000) endedAt = 0;
    ended = !!endedAt;
    last = r; failed = false;
    draw(); tick();
  }
  function fail(n) { if (n >= 2) { failed = true; drawStrip(); } }

  /* the countdowns: only the numbers change, in place, every 30 s while something counts down; past my own end, ask again */
  let timer = 0;
  function tick() {
    clearInterval(timer); timer = 0;
    const me = last?.me, pp = last?.people || [];
    const counting = (me && (me.status === "gym" || me.status === "spot")) || pp.some((p) => p.status === "spot");
    if (!counting || document.visibilityState !== "visible") return;
    timer = setInterval(() => {
      const now = serverNow(), mine = last?.me;
      if (mine && mine.until && Date.parse(mine.until) <= now) { clearInterval(timer); timer = 0; inbox.kick(); return; }
      document.querySelectorAll("#statusPanel [data-left]").forEach((el) => { el.textContent = String(minsLeft(mine && mine.until, now)); });
      document.querySelectorAll("#onlineList [data-line]").forEach((el) => {
        const key = el.dataset.line, p = key === "you" ? { ...(mine || {}) } : (last.people || []).find((x) => "p-" + x.id === key);
        if (!p) return;
        const line = personLine(p, now);
        if (el.title !== line) { el.innerHTML = lineHtml(esc, p, now); el.title = line; }
      });
    }, 30000);
  }
  document.addEventListener("visibilitychange", tick);

  /* ── taps ── */
  async function send(body, label) {
    if (busy) return;
    busy = label || "…"; error = ""; drawSeg();
    try { await inbox.pulse(body); }
    catch (err) { error = err.reason || err.message; }
    finally { busy = ""; draw(); }
  }
  /** A gym for At the gym / Need a spotter: the gym I'm showing now; else my home gym in one tap; else the last one; else the picker. */
  async function placeFor(set, forcePick) {
    const me = last?.me, home = homeOf();
    if (!forcePick) {
      if (me && (me.status === "gym" || me.status === "spot") && me.gym) return {};   // the gym I'm at now (never a jump back home)
      if (home && home.gym) return { gym: home.gym, gym_id: home.gym_id || null };
      if (me && me.gym) return {};                                                                    // the server keeps the last one
    }
    const r = await pickGym({ mode: "here", current: me && me.gym ? { gym: me.gym, gym_id: me.gym_id || null } : home });
    return r && r.gym ? { gym: r.gym, gym_id: r.gym_id || null } : null;
  }
  async function setStatus(set, forcePick = false) {
    if (!signedIn()) return openSignin("Sign in so members can see your status.");
    if (set === "online") return send({ set }, set);
    const place = await placeFor(set, forcePick);
    if (!place) return;
    return send({ set, ...place }, set);
  }
  $("#myStatus").innerHTML = STATUSES.map((s) => `<button type="button" data-st="${s.id}" aria-pressed="false">${esc(s.name)}</button>`).join("");
  $("#myStatus").addEventListener("click", (e) => { const b = e.target.closest("[data-st]"); if (b) setStatus(b.dataset.st); });
  const tapPerson = (key) => {
    if (key === "you") { const me = getMe(); if (me) openMember(me.id); return; }   // my own card, on both backends (scan #10)
    const p = (last?.people || []).find((x) => "p-" + x.id === key);
    if (p) openMember(p.id);
  };
  $("#statusPanel")?.addEventListener("click", async (e) => {
    const me = last?.me;
    if (e.target.closest("[data-st-post]")) return spotPost({ gym: me ? me.gym : "", gym_id: me ? me.gym_id : null });
    if (e.target.closest("[data-st-done]")) { await send({ set: "gym" }, "gym"); if (!error) toast("Nice. Have a good session."); return; }
    if (e.target.closest("[data-st-change]")) return setStatus(me && me.status === "spot" ? "spot" : "gym", true);
    if (e.target.closest("[data-st-hide]")) return send({ set: "hidden" });
    if (e.target.closest("[data-st-show]")) return send({ set: "online" }, "online");
  });
  $("#onlineList").addEventListener("click", (e) => { const b = e.target.closest("[data-online]"); if (b) tapPerson(b.dataset.online); });

  draw();
  return {
    take, fail,
    /** My status as the server last answered it (signed in only): { status, gym, gym_id, until, ... } or null. */
    me: () => (signedIn() && last && last.me ? last.me : null),
    /** Redraw from the last answer; after signing out nothing of mine is shown until the next answer. */
    refresh() { if (!signedIn() && last) last = { ...last, me: null, people: [] }; error = ""; draw(); },
  };
}
