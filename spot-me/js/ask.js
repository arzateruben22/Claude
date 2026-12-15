/* Spot Me: the first run (#startSheet, SPEC 5.6 with GYMS_CONNECT_SPEC Δ L16) and my training settings on the profile
   sheet (SPEC 5.8: home gym, usual times, who can ask me to train). Ask to train joins this file later (LK7).

   First run: three skippable steps after sign-in (Gym · Times · Level). The gym is the picker (mode "home"): a pick moves
   to step 2 by itself. Step 1 is prefilled with the gym picked on this phone before sign-in (the card pick) when the
   account has no home gym; that pick is never sent by itself, only in this sheet's one save. Skip moves on without
   keeping that step; closing the sheet skips the rest. Either way one profile_save carries what was filled in plus
   onboarded: true, so it never opens by itself again (Partners' "Set your gym and times" line brings it back).

   Everything shown is text (esc / textContent). */

import { LEVELS, USUAL_TIMES, ASKS_FROM, estimateLevel, levelById } from "./levels.js";

const STEPS = ["Gym", "Times", "Level"];
const CHECK = `<svg class="st-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const timeChip = (t, on) => `<button type="button" class="fr-time" data-time="${t.id}" aria-pressed="${on}"><b>${t.name}</b><span>${t.hint}</span></button>`;
const sameKey = (a, b) => !!a && !!b && !!a.key && a.key === b.key;

/**
 * ctx: { $, esc, toast, openSheet, closeSheet, pickGym, gymSub, placeKey, api, getMe, setMe, cardPick() → { gym, gym_id, key } | null,
 *        homeOf(me), finished({ said }) }
 * Returns { open(step = 0), drawSettings(), afterSave() }.
 */
export function initFirstRun(ctx) {
  const { $, esc } = ctx;
  const d = $("#startSheet");
  const fr = { step: 0, gym: null, times: [], level: "", kept: [false, false, false], saving: false, open: false, finishing: false };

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
    $("#frGym").classList.toggle("is-empty", !g);
    $("#frTimes").querySelectorAll("[data-time]").forEach((b) => b.setAttribute("aria-pressed", String(fr.times.includes(b.dataset.time))));
    d.querySelectorAll("input[name=frlevel]").forEach((i) => { i.checked = i.value === fr.level; });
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
    Object.assign(fr, { step, gym: home || pick || null, times: [...(me.usual_times || [])], level: me.level || "", kept: [false, false, false], saving: false, finishing: false });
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
      const said = named.length ? `Sorted for you: ${named.join(", ")}.` : "";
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
    $("#prGym").classList.toggle("is-empty", !home);
    $("#prGymRemove").hidden = !home;
    const times = me.usual_times || [];
    $("#prTimes").innerHTML = USUAL_TIMES.map((t) => timeChip(t, times.includes(t.id))).join("");
    const from = me.asks_from || "everyone";
    $("#prAsks").innerHTML = ASKS_FROM.map((a) => `<button type="button" role="radio" data-asks="${a.id}" aria-checked="${a.id === from}">${esc(a.name)}</button>`).join("");
    $("#trainError").textContent = "";
  }
  async function saveSetting(body, savedId) {
    $("#trainError").textContent = "";
    try { const r = await ctx.api.saveProfile(body); ctx.setMe(r.me); drawSettings(); saved(savedId); ctx.changed(); }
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
  $("#prAsks").addEventListener("click", (e) => {
    const b = e.target.closest("[data-asks]"); if (!b || b.getAttribute("aria-checked") === "true") return;
    saveSetting({ asks_from: b.dataset.asks }, "#prAsksSaved");
  });

  return { open, drawSettings };
}
