/* Spot Me: the first run (#startSheet, SPEC 5.6 with GYMS_CONNECT_SPEC Δ L16) and my training settings on the profile
   sheet (SPEC 5.8: home gym, usual times, who can ask me to train), and the ask sheet (#askSheet, SPEC 5.5, slice LK7).

   First run: three skippable steps after sign-in (Gym · Times · Level). The gym is the picker (mode "home"): a pick moves
   to step 2 by itself. Step 1 is prefilled with the gym picked on this phone before sign-in (the card pick) when the
   account has no home gym; that pick is never sent by itself, only in this sheet's one save. Skip moves on without
   keeping that step; closing the sheet skips the rest. Either way one profile_save carries what was filled in plus
   onboarded: true, so it never opens by itself again (Partners' "Set your gym and times" line brings it back).

   Everything shown is text (esc / textContent). */

import { LEVELS, USUAL_TIMES, ASKS_FROM, ASK, ASK_FOCUS, estimateLevel, levelById, ymdIn, minutesIn, instantIn, fmtTime, whenLabel, askExpires, checkAsk } from "./levels.js";
import { addDays } from "./workouts.js";

const STEPS = ["Gym", "Times", "Level"];
const CHECK = `<svg class="st-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const timeChip = (t, on) => `<button type="button" class="fr-time" data-time="${t.id}" aria-pressed="${on}"><b>${t.name}</b><span>${t.hint}</span></button>`;
const sameKey = (a, b) => !!a && !!b && !!a.key && a.key === b.key;
/** Quiet hours are picked on the half hour. */
const QUIET_TIMES = Array.from({ length: 48 }, (_, i) => i * 30);

/**
 * ctx: { $, esc, toast, openSheet, closeSheet, pickGym, gymSub, placeKey, api, getMe, setMe, cardPick() → { gym, gym_id, key } | null,
 *        homeOf(me), finished({ said }) }
 * Returns { open(step = 0), drawSettings(), afterSave() }.
 */
export function initFirstRun(ctx) {
  const { $, esc } = ctx;
  const d = $("#startSheet");
  const fr = { step: 0, gym: null, times: [], level: "", alerts: false, kept: [false, false, false], saving: false, open: false, finishing: false };

  $("#frSteps").innerHTML = STEPS.map((label, i) => `<li class="st"><span class="st-dot" aria-hidden="true"><span class="st-num">${i + 1}</span>${CHECK}</span><span class="st-label">${esc(label)}<span class="sr-only"></span></span>${i < STEPS.length - 1 ? `<span class="st-line" aria-hidden="true"><i></i></span>` : ""}</li>`).join("");
  $("#frLevels").innerHTML = LEVELS.map((l) => `
      <label class="level-opt"><input type="radio" name="frlevel" value="${l.id}">
        <span class="name"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        <span class="blurb">${esc(l.blurb)}</span></label>`).join("");

  function paint() {
    [...$("#frSteps").children].forEach((li, i) => {
      const done = i < fr.step && fr.kept[i], skip = i < fr.step && !fr.kept[i], cur = i === fr.step;
      li.classList.toggle("is-done", done); li.classList.toggle("is-skip", skip); li.classList.toggle("is-cur", cur);
      if (cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      li.querySelector(".sr-only").textContent = done ? " (done)" : skip ? " (skipped)" : "";
    });
    $("#frSteps").setAttribute("aria-label", `Step ${fr.step + 1} of ${STEPS.length}: ${STEPS[fr.step]}`);
    d.querySelectorAll("[data-fr]").forEach((s) => { const on = Number(s.dataset.fr) === fr.step; s.hidden = !on; s.inert = !on; });
    d.setAttribute("aria-labelledby", `frTitle${fr.step}`);
    const g = fr.gym;
    $("#frGymName").textContent = g ? g.gym : "Pick your gym";
    $("#frGymSub").textContent = g ? ctx.gymSub(g) || "Your gym" : "Search by name, brand or city";
    $("#frGym").classList.toggle("is-empty", !g); $("#frGym").querySelector(".gp-change").textContent = g ? "Change" : "Pick";   // QC: "Pick" until a gym is set
    $("#frTimes").querySelectorAll("[data-time]").forEach((b) => b.setAttribute("aria-pressed", String(fr.times.includes(b.dataset.time))));
    d.querySelectorAll("input[name=frlevel]").forEach((i) => { i.checked = i.value === fr.level; });
    $("#frAlerts").checked = fr.alerts;
    $("#frBack").style.visibility = fr.step === 0 ? "hidden" : "visible";
    const last = fr.step === STEPS.length - 1, next = $("#frNext");
    next.textContent = last ? "Find partners" : "Next";
    next.className = `btn ${last ? "btn-brand" : "btn-primary"}`;   // the one coral: Find partners
    $("#frSkip").textContent = last ? "Skip for now" : "Skip";
  }
  const focusStep = () => setTimeout(() => $(`#frTitle${fr.step}`)?.focus({ preventScroll: true }), 30);
  function go(step) { fr.step = step; $("#frError").textContent = ""; paint(); focusStep(); }

  /** Open at a step (0 by default), prefilled from my profile; step 1 from the card pick when I have no home gym. */
  function open(step = 0) {
    const me = ctx.getMe() || {}, home = ctx.homeOf(me), pick = !home ? ctx.cardPick() : null;
    Object.assign(fr, { step, gym: home || pick || null, times: [...(me.usual_times || [])], level: me.level || "", alerts: me.alerts_on === true, kept: [false, false, false], saving: false, finishing: false });
    fr.home = home;
    $("#frTimes").innerHTML = USUAL_TIMES.map((t) => timeChip(t, fr.times.includes(t.id))).join("");
    ["#frBw", "#frSq", "#frBp", "#frDl"].forEach((s) => { $(s).value = ""; });
    $("#frEst").hidden = true; $("#frEstBtn").setAttribute("aria-expanded", "false"); $("#frEstOut").hidden = true;
    $("#frError").textContent = "";
    fr.open = true;
    paint();
    ctx.openSheet("startSheet");
    focusStep();
  }

  /* step 1: the picker; a pick moves on by itself */
  $("#frGym").addEventListener("click", async () => {
    const r = await ctx.pickGym({ mode: "home", current: fr.gym });
    if (!r || r.any || !fr.open) return;
    fr.gym = { gym: r.gym, gym_id: r.gym_id || null, key: r.key || ctx.placeKey(r) };
    fr.kept[0] = true;
    go(1);
  });
  /* alerts (LK8): off by default; saved with the gym (it means nothing without one) */
  $("#frAlerts").addEventListener("change", (e) => { fr.alerts = e.target.checked; });
  $("#frTimes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-time]"); if (!b) return;
    const id = b.dataset.time;
    fr.times = fr.times.includes(id) ? fr.times.filter((x) => x !== id) : [...fr.times, id];
    paint();
  });
  $("#frLevels").addEventListener("change", (e) => { if (e.target.name === "frlevel") fr.level = e.target.value; });
  $("#frEstBtn").addEventListener("click", () => {
    const open = $("#frEst").hidden;
    $("#frEst").hidden = !open; $("#frEstBtn").setAttribute("aria-expanded", String(open));
    if (open) $("#frBw").focus();
  });
  $("#frEst").addEventListener("input", () => {
    const est = estimateLevel($("#frBw").value, $("#frSq").value, $("#frBp").value, $("#frDl").value), out = $("#frEstOut");
    out.hidden = !est;
    out.innerHTML = est ? `<span>From your lifts: <b>${esc(levelById(est.level).name)}</b></span><button type="button" class="btn btn-secondary btn-sm" data-est-use="${esc(est.level)}">Use it</button>` : "";
  });
  $("#frEstOut").addEventListener("click", (e) => {
    const b = e.target.closest("[data-est-use]"); if (!b) return;
    fr.level = b.dataset.estUse; paint();
    d.querySelector(`input[name=frlevel][value="${CSS.escape(fr.level)}"]`)?.focus();
  });

  /* Next keeps the step (a prefilled gym counts); Skip moves on without it; the last step saves */
  $("#frForm").addEventListener("submit", (e) => {
    e.preventDefault();
    fr.kept[fr.step] = fr.step === 0 ? !!fr.gym : fr.step === 1 ? fr.times.length > 0 : !!fr.level;
    if (fr.step < STEPS.length - 1) return go(fr.step + 1);
    finish(true);
  });
  $("#frSkip").addEventListener("click", () => {
    fr.kept[fr.step] = false;
    if (fr.step < STEPS.length - 1) return go(fr.step + 1);
    finish(true);
  });
  $("#frBack").addEventListener("click", () => { if (fr.step > 0) go(fr.step - 1); });
  /* closed any other way (Escape, the backdrop, Back): the rest is skipped, and what was kept is saved */
  d.addEventListener("close", () => { if (fr.open && !fr.finishing) finish(false); });

  /** The one save. done: Find partners / Skip on the last step (the sheet closes on success and Partners opens sorted);
   *  !done: the sheet was closed (saved quietly; a refusal is a toast). */
  async function finish(done) {
    if (fr.saving) return;
    fr.saving = true;
    const me = ctx.getMe() || {}, body = { onboarded: true };
    const named = [];
    if (fr.kept[0] && fr.gym) {
      if (!sameKey(fr.gym, fr.home)) Object.assign(body, { home_gym: fr.gym.gym, home_gym_id: fr.gym.gym_id || null });
      if (fr.alerts !== (me.alerts_on === true)) body.alerts_on = fr.alerts;
      named.push("your gym");
    }
    if (fr.kept[1]) { body.usual_times = fr.times; if (fr.times.length) named.push("your times"); }
    if (fr.kept[2] && fr.level) { if (fr.level !== me.level) body.level = fr.level; named.push("your level"); }
    const btn = $("#frNext"); btn.disabled = true;
    try {
      const r = await ctx.api.saveProfile(body);
      ctx.setMe(r.me);
      fr.open = false;
      if (done) { fr.finishing = true; ctx.closeSheet("startSheet"); }
      const said = [named.length ? `Sorted for you: ${named.join(", ")}.` : "", r.note || ""].filter(Boolean).join(" ");
      ctx.finished({ done, said, gym: named.includes("your gym") });
    } catch (err) {
      const why = err.reason || err.message;
      if (done && d.open) $("#frError").textContent = why;   // stays open on this step; Back reaches the gym
      else { fr.open = false; ctx.toast(why); }
    } finally { fr.saving = false; btn.disabled = false; }
  }

  /* ── my training settings on the profile sheet: each saved on change, "Saved." beside it for 2 s ── */
  const saved = (id) => { const el = $(id); el.textContent = "Saved."; clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ""; }, 2000); };
  function drawSettings() {
    const me = ctx.getMe() || {}, home = ctx.homeOf(me);
    $("#prGymName").textContent = home ? home.gym : "Pick your gym";
    $("#prGymSub").textContent = home ? ctx.gymSub(home) || "Your gym" : "Search by name, brand or city";
    $("#prGym").classList.toggle("is-empty", !home); $("#prGym").querySelector(".gp-change").textContent = home ? "Change" : "Pick";   // QC: "Pick" until a gym is set
    $("#prGymRemove").hidden = !home;
    const times = me.usual_times || [];
    $("#prTimes").innerHTML = USUAL_TIMES.map((t) => timeChip(t, times.includes(t.id))).join("");
    const from = me.asks_from || "everyone";
    $("#prAsks").innerHTML = ASKS_FROM.map((a) => `<button type="button" role="radio" data-asks="${a.id}" aria-checked="${a.id === from}">${esc(a.name)}</button>`).join("");
    // alerts (LK8): need a home gym (that's what they match); quiet hours show only once the server can email
    $("#prAlerts").checked = me.alerts_on === true && !!home;
    $("#prAlerts").disabled = !home;
    $("#prAlertsHint").textContent = !home ? "Pick your home gym above to turn these on."
      : alertNote || `At most one a day per gym. Shows in your Sessions tab${me.mail ? " and by email" : ""}.`;
    $("#prQuietRow").hidden = !me.mail;
    if (me.mail) {
      const opts = (v) => QUIET_TIMES.map((m) => `<option value="${m}"${m === v ? " selected" : ""}>${fmtTime(m)}</option>`).join("");
      $("#prQuietFrom").innerHTML = opts(me.quiet_start ?? 1320); $("#prQuietTo").innerHTML = opts(me.quiet_end ?? 420);
    }
    $("#trainError").textContent = "";
  }
  let alertNote = "";   // the demo's "Sample members only post at sample gyms", until the switch goes off
  async function saveSetting(body, savedId) {
    $("#trainError").textContent = "";
    try {
      const r = await ctx.api.saveProfile(body);
      if (body.alerts_on !== undefined || body.home_gym !== undefined) alertNote = r.me.alerts_on ? r.note || "" : "";
      ctx.setMe(r.me); drawSettings(); saved(savedId); ctx.changed();
    }
    catch (err) { $("#trainError").textContent = err.reason || err.message; drawSettings(); }
  }
  $("#prGym").addEventListener("click", async () => {
    const me = ctx.getMe() || {}, home = ctx.homeOf(me);
    const r = await ctx.pickGym({ mode: "home", current: home });
    if (!r || r.any) return;
    if (home && sameKey({ key: r.key || ctx.placeKey(r) }, home)) return;
    await saveSetting({ home_gym: r.gym, home_gym_id: r.gym_id || null }, "#prGymSaved");
  });
  $("#prGymRemove").addEventListener("click", () => saveSetting({ home_gym: "", home_gym_id: null }, "#prGymSaved"));
  $("#prTimes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-time]"); if (!b) return;
    const now = (ctx.getMe() || {}).usual_times || [], id = b.dataset.time;
    b.setAttribute("aria-pressed", String(!now.includes(id)));
    saveSetting({ usual_times: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] }, "#prTimesSaved");
  });
  $("#prAlerts").addEventListener("change", (e) => saveSetting({ alerts_on: e.target.checked }, "#prAlertsSaved"));
  $("#prQuietFrom").addEventListener("change", (e) => saveSetting({ quiet_start: Number(e.target.value) }, "#prQuietSaved"));
  $("#prQuietTo").addEventListener("change", (e) => saveSetting({ quiet_end: Number(e.target.value) }, "#prQuietSaved"));
  $("#prAsks").addEventListener("click", (e) => {
    const b = e.target.closest("[data-asks]"); if (!b || b.getAttribute("aria-checked") === "true") return;
    saveSetting({ asks_from: b.dataset.asks }, "#prAsksSaved");
  });

  return { open, drawSettings };
}

/* ════════════ Ask to train (#askSheet, SPEC 5.5 with GYMS_CONNECT_SPEC 3.6 and section 6) ════════════
   Three steps, no typing anywhere: Where (the picker in "ask" mode: listed gyms, or a typed gym they train at) · When (a day
   of the next 14, a time on the quarter hour at least 2 hours ahead, a focus) · Send. Where is filled in with the gym of
   their open board session, else their live gym when I may see it (member.place), else my home gym if it is listed. Never
   their home gym. Another time (an ask card's middle button) opens it on When, answering their ask: instead_of. */
const AK_STEPS = ["Where", "When", "Send"];
const firstName = (n) => String(n || "Member").trim().split(/\s+/)[0];

/**
 * ctx: { $, esc, toast, openSheet, closeSheet, pickGym, gymSub, api, getMe, homeOf(me), tz, askName(err), sent({ to, back }) }
 * Returns { open({ member, gym?, focus?, instead_of? }) }.
 */
export function initAskSheet(ctx) {
  const { $, esc } = ctx;
  const d = $("#askSheet");
  const ak = { step: 0, to: null, name: "", gym: null, theirs: [], day: "", time: null, focus: "Full body", instead: null, sending: false, open: false };

  $("#akSteps").innerHTML = AK_STEPS.map((label, i) => `<li class="st"><span class="st-dot" aria-hidden="true"><span class="st-num">${i + 1}</span>${CHECK}</span><span class="st-label">${esc(label)}<span class="sr-only"></span></span>${i < AK_STEPS.length - 1 ? `<span class="st-line" aria-hidden="true"><i></i></span>` : ""}</li>`).join("");
  $("#akFocus").innerHTML = ASK_FOCUS.map((f) => `<button type="button" class="chip" role="radio" data-focus="${esc(f)}" aria-checked="false">${esc(f)}</button>`).join("");

  const tz = () => ctx.tz || "UTC";
  /** The quarter hours of a day an ask may be for: at least 2 hours ahead and inside the next 14 days. */
  function timesOf(day) {
    const n = Date.now(), out = [];
    for (let m = 5 * 60; m <= 23 * 60 + 45; m += 15) {
      const at = +instantIn(day, m, tz());
      if (at >= n + ASK.leadMin * 60000 + 60000 && at <= n + ASK.daysAhead * 864e5) out.push(m);
    }
    return out;
  }
  const days = () => Array.from({ length: ASK.daysAhead + 1 }, (_, i) => addDays(ymdIn(new Date(), tz()), i)).filter((x) => timesOf(x).length);
  const startsAt = () => (ak.day && ak.time != null ? instantIn(ak.day, ak.time, tz()) : null);
  const fmtDay = (ymd, o) => new Date(ymd + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
  const whenText = () => (startsAt() ? whenLabel(ak.day, ak.time, new Date(), tz(), tz()) : "");
  function untilText() {
    const T = startsAt(); if (!T) return "";
    const by = new Date(askExpires(T.toISOString(), new Date().toISOString()));
    return whenLabel(ymdIn(by, tz()), minutesIn(by, tz()), new Date(), tz(), tz());
  }

  function drawWhen() {
    const list = days(), today = ymdIn(new Date(), tz());
    if (!list.includes(ak.day)) ak.day = list.includes(addDays(today, 1)) ? addDays(today, 1) : list[0] || "";
    $("#akDays").innerHTML = list.map((ymd) => {
      const top = ymd === today ? "Today" : ymd === addDays(today, 1) ? "Tmrw" : fmtDay(ymd, { weekday: "short" });
      return `<button type="button" class="chip" role="radio" data-day="${ymd}" aria-checked="${ymd === ak.day}"><small>${top}</small>${fmtDay(ymd, { month: "short", day: "numeric" })}</button>`;
    }).join("");
    const opts = ak.day ? timesOf(ak.day) : [];
    if (!opts.includes(ak.time)) ak.time = opts.includes(18 * 60) ? 18 * 60 : [...opts.filter((m) => m >= 18 * 60), ...opts.slice().reverse()][0] ?? null;
    $("#akTime").innerHTML = opts.map((m) => `<option value="${m}"${m === ak.time ? " selected" : ""}>${fmtTime(m)}</option>`).join("");
    $("#akFocus").querySelectorAll("[data-focus]").forEach((c) => c.setAttribute("aria-checked", String(c.dataset.focus === ak.focus)));
  }
  function paint() {
    [...$("#akSteps").children].forEach((li, i) => {
      const done = i < ak.step, cur = i === ak.step;
      li.classList.toggle("is-done", done); li.classList.toggle("is-cur", cur);
      if (cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      li.querySelector(".sr-only").textContent = done ? " (done)" : "";
    });
    $("#akSteps").setAttribute("aria-label", `Step ${ak.step + 1} of ${AK_STEPS.length}: ${AK_STEPS[ak.step]}`);
    d.querySelectorAll("[data-ak]").forEach((s) => { const on = Number(s.dataset.ak) === ak.step; s.hidden = !on; s.inert = !on; });
    d.setAttribute("aria-labelledby", `akTitle${ak.step}`);
    const g = ak.gym;
    $("#akGymName").textContent = g ? g.gym : "Pick a gym";
    $("#akGymSub").textContent = g ? ctx.gymSub(g) || (g.gym_id ? "" : "Where they train") : "Search by name, brand or city";
    $("#akGym").classList.toggle("is-empty", !g); $("#akGym").querySelector(".gp-change").textContent = g ? "Change" : "Pick";   // QC: "Pick" until a gym is set
    $("#akTitle1").textContent = ak.instead ? `Another time for ${firstName(ak.name)}` : "When?";
    if (ak.step === 1) drawWhen();
    if (ak.step === 2) {
      $("#akSum").innerHTML = `<p class="ak-sum-h">${esc(ak.focus)} with ${esc(ak.name)}</p><p class="small">${esc(whenText())} · ${esc(g ? g.gym : "")}</p>`;
      $("#akSees").textContent = `${firstName(ak.name)} will see this in their Sessions tab. If they say yes, you're both locked in.`;
      $("#akUntil").textContent = `They have until ${untilText()} to answer.`;
    }
    $("#akBack").style.visibility = ak.step === 0 || (ak.instead && ak.step === 1) ? "hidden" : "visible";
    const last = ak.step === AK_STEPS.length - 1, next = $("#akNext");
    next.textContent = last ? (ak.sending ? "Sending..." : "Send ask") : "Next";
    next.className = `btn ${last ? "btn-brand" : "btn-primary"}`;   // the one coral: Send ask
    next.disabled = ak.sending;
  }
  const focusStep = () => setTimeout(() => $(`#akTitle${ak.step}`)?.focus({ preventScroll: true }), 30);
  function go(step) { ak.step = step; $("#akError").textContent = ""; paint(); focusStep(); }

  /** Open for a member (their profile's `member`), or answering their ask with Another time (instead_of, gym, focus). */
  function open({ member: m, gym = null, focus = null, instead_of = null }) {
    const me = ctx.getMe() || {}, home = ctx.homeOf(me);
    const s = m.session, live = m.place;
    const asPick = (x) => (x && x.gym ? { gym: x.gym, gym_id: x.gym_id || null, key: x.gym_key || (x.gym_id ? "id:" + x.gym_id : "") } : null);
    ak.theirs = [asPick(s), asPick(live)].filter(Boolean);
    Object.assign(ak, { to: m.id, name: m.name || "Member", instead: instead_of, sending: false, open: true, day: "", time: null,
      gym: asPick(gym) || ak.theirs[0] || (home && home.gym_id ? home : null), focus: ASK_FOCUS.includes(focus) ? focus : "Full body" });
    ak.step = instead_of && ak.gym ? 1 : 0;
    $("#akError").textContent = "";
    paint();
    ctx.openSheet("askSheet");
    focusStep();
  }
  d.addEventListener("close", () => { ak.open = false; });

  $("#akGym").addEventListener("click", async () => {
    const r = await ctx.pickGym({ mode: "ask", current: ak.gym, theirs: ak.theirs });
    if (!r || r.any || !ak.open) return;
    ak.gym = { gym: r.gym, gym_id: r.gym_id || null, key: r.key || "" };
    go(1);
  });
  $("#akDays").addEventListener("click", (e) => { const c = e.target.closest("[data-day]"); if (!c) return; ak.day = c.dataset.day; drawWhen(); c.isConnected ? c.focus() : $(`#akDays [data-day="${CSS.escape(ak.day)}"]`)?.focus(); });
  $("#akTime").addEventListener("change", () => { ak.time = Number($("#akTime").value); });
  $("#akFocus").addEventListener("click", (e) => { const c = e.target.closest("[data-focus]"); if (!c) return; ak.focus = c.dataset.focus; drawWhen(); });
  $("#akBack").addEventListener("click", () => { if (ak.step > 0) go(ak.step - 1); });

  const body = () => ({ gym: ak.gym ? ak.gym.gym : "", gym_id: ak.gym ? ak.gym.gym_id : null, date: ak.day, start_min: ak.time, tz: tz(), focus: ak.focus, ...(ak.instead ? { instead_of: ak.instead } : {}) });
  $("#akForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (ak.step === 0) { if (!ak.gym) { $("#akError").textContent = "Pick a gym."; return; } return go(1); }
    if (ak.step === 1) {
      const c = checkAsk(body(), new Date(), ak.gym);
      if (!c.ok) { $("#akError").textContent = c.reason; return; }
      return go(2);
    }
    if (ak.sending) return;
    ak.sending = true; paint();
    try {
      await ctx.api.ask(ak.to, body());
      ak.open = false;
      ctx.closeSheet("askSheet");
      ctx.toast(ak.instead ? `Sent. ${firstName(ak.name)} will see your time in their Sessions tab.` : `Asked. ${firstName(ak.name)} will see it in their Sessions tab.`);
      ctx.sent({ to: ak.to, back: !!ak.instead });
    } catch (err) {
      if (!ctx.askName(err)) $("#akError").textContent = err.reason || err.message;
    } finally { ak.sending = false; if (ak.open) paint(); }
  });

  return { open };
}
