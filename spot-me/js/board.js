/* Spot Me: the board, My sessions, and every sheet (post/edit, sign in, level, report, calendar).
   Data comes from js/api.js (live or demo); the rules from js/levels.js. Everything typed by members
   reaches the page as text (esc / textContent), never as markup. */

import { LEVELS, FOCUS, LIMITS, OPEN_TO, TEST_DAY, levelById, isNear, fmtTime, whenLabel, zoneTag, minutesIn, upcoming, matches, nearLevels, openCounts, ymdIn, canJoinOpenTo, needsName, NAME_FIRST, LOCK,
  countdown, isInstant, instantIn, canMove, SHOWS_UP_WHY, LATE_BADGE, byMatch, bySoonest } from "./levels.js";
import { addDays } from "./workouts.js";
import { SEXES, STANDARDS, assess, parseMile, fmtMile, toKg, fromKg, round1, bodyFatLabel } from "./standards.js";
import { api, LIVE, arrive, signIn, verifyCode, signOut, signedIn, viewerTz, nameRequired, onSignedOut, pendingCode, gymsReady, gymsNow, SAMPLE_GYMS, demoTicker } from "./api.js";
import { initGymPick, gymSub, placeKey, takeReopen, usablePick, isSample } from "./gympick.js";
import { initTrain } from "./train.js";
import { initOnline } from "./online.js";
import { initInbox, initSessions, initNowBar, serverNow, offWords, andList } from "./inbox.js";
import { initReviews } from "./reviews.js";
import { initFirstRun, initAskSheet } from "./ask.js";
import { initMood, moodTag } from "./mood.js";
import { initPortfolio } from "./portfolio.js";

{
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();

  const state = { sessions: [], me: null, filter: { levels: [], sex: "" }, query: "", loading: true, editing: null };

  /* A session's time is the gym's own clock ("today" is today at the gym). Its zone is named when the viewer's clock differs. */
  const zoneOf = (s) => zoneTag(s.date, s.start_min, s.tz, viewerTz);
  const when = (s) => whenLabel(s.date, s.start_min, new Date(), s.tz || viewerTz, viewerTz);
  /* the same label as [day, clock] ("Tomorrow", "7:00 AM PST"), so a narrow row wraps between them and never inside */
  const whenParts = (s) => { const w = when(s), i = w.lastIndexOf(fmtTime(s.start_min)); return [w.slice(0, i).trim(), w.slice(i)]; };

  /* ── toast ── */
  let toastTimer = 0;
  /* with a sheet open the page behind it is inert and under the backdrop, so the toast is drawn inside the top sheet (GC D26) */
  const toast = (msg) => {
    const t = $("#toast"), host = sheets.at(-1) || document.body;
    if (t.parentElement !== host) host.append(t);
    t.textContent = msg; t.classList.add("is-on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("is-on"), 3200);
  };

  /* ── skeletons (.skel in css/spotme.css): rows shaped like what's loading. The list is aria-busy at once; the rows, and
     "Loading" for screen readers, only come if it takes longer than SKEL_MS, so instant (demo) data never flashes.
     Into an empty list only, unless opts.replace; opts.show is unhidden with them. Returns done(): call it before the
     real content goes in (it takes the skeleton away; safe to call twice); done(true) when a newer load has taken over. ── */
  const SKEL_MS = 350;
  const SKEL = {   // shape: [classes on each row, a round avatar?, widths of its lines in %]
    feed: ["card", 1, [40, 75, 55]], partner: ["card", 1, [50, 75, 35]], session: ["card", 0, [35, 70, 50, 85, 60, 40]],
    review: ["card", 0, [55, 35, 70]], board: ["", 1, [55, 30]], inbox: ["card", 1, [35, 70]], comment: ["", 1, [30, 80]],
    msg: ["", 0, [100]], request: ["card", 1, [45, 70, 40]], locked: ["card", 0, [30, 65, 45, 85]], member: ["", 0, [30, 85, 60, 100, 100, 45]], tile: ["tile", 0, [45, 60, 80]], chart: ["", 0, [100]], chip: ["", 0, [100]],
  };
  function skel(el, shape, n = 3, opts = {}) {
    if (!el) return () => {};
    el.setAttribute("aria-busy", "true");
    const [cls, dot, lines] = SKEL[shape], tag = /^(UL|OL)$/.test(el.tagName) ? "li" : shape === "chip" ? "span" : "div";
    const row = `<${tag} class="skel skel-${shape}${cls ? " " + cls : ""}" aria-hidden="true">${dot ? `<span class="skel-dot"></span>` : ""}<span class="skel-col">${lines.map((w) => `<span class="skel-bar" style="width:${w}%"></span>`).join("")}</span></${tag}>`;
    const t = opts.replace || !el.children.length ? setTimeout(() => {
      el.innerHTML = row.repeat(n) + `<${tag} class="sr-only">Loading</${tag}>`;
      if (opts.show) opts.show.hidden = false;
    }, SKEL_MS) : 0;
    return (superseded) => { clearTimeout(t); if (superseded) return; el.removeAttribute("aria-busy"); if (el.querySelector(":scope > .skel")) el.innerHTML = ""; };
  }

  /* ── dialogs ──
     Back closes the top sheet, never the view behind it (scan #115). While any sheet is open there is one extra history
     entry (same address, state {sheet: 1}); Back pops it and the popstate closes the top sheet (no route(): the hash didn't
     change). A sheet closed any other way (✕, Escape, a save) takes that entry back off with history.back(), once the last
     sheet is gone. Until that Back lands, nav() holds hash changes, so the view change isn't undone by it. */
  const sheets = [];                       // open sheets, the top one last
  const hist = { backing: false, popping: false, hash: "" };
  const hasEntry = () => !!(history.state && history.state.sheet);
  if (hasEntry()) history.replaceState(null, "");   // a reload with a sheet's entry current: no sheet is open now
  const openSheet = (id) => {
    const d = document.getElementById(id);
    if (!d.open) { d.showModal(); sheets.push(d); if (!hist.backing && !hasEntry()) history.pushState({ sheet: 1 }, ""); }
    return d;
  };
  const closeSheet = (id) => { const d = document.getElementById(id); if (d.open) d.close(); };
  function sheetClosed(d) {
    const i = sheets.indexOf(d); if (i >= 0) sheets.splice(i, 1);
    const t = $("#toast"); if (t && t.parentElement === d) (sheets.at(-1) || document.body).append(t);   // a toast said as it closed stays on screen
    if (hist.popping) return;
    setTimeout(() => { if (!sheets.length && hasEntry() && !hist.backing) { hist.backing = true; history.back(); } }, 0);   // a sheet swapped for another keeps the entry
  }
  addEventListener("popstate", () => {
    if (hist.backing) {   // our own history.back() landed
      hist.backing = false;
      gymHash();   // the entry under a sheet's can hold an older gym link (a pick was made in the sheet): show the gym shown now
      if (sheets.length) history.pushState({ sheet: 1 }, "");   // a sheet opened meanwhile
      if (hist.hash) { const h = hist.hash; hist.hash = ""; location.hash = h; }
      return;
    }
    const top = sheets.at(-1); if (!top) return;
    hist.popping = true; top.close(); hist.popping = false; gymHash();
    if (sheets.length) history.pushState({ sheet: 1 }, "");   // Back closed one of two stacked sheets: the other still needs its entry
  });
  /** Go to a view. Waits for a sheet's history entry to come off first, so the two never cross. */
  const nav = (hash) => { if (hist.backing) hist.hash = hash; else location.hash = hash; };
  document.querySelectorAll("dialog.sheet").forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    d.addEventListener("close", () => sheetClosed(d));
  });
  const confirmBox = (title, body, yes) => new Promise((res) => {
    const d = $("#confirmSheet");
    $("#confirmTitle").textContent = title; $("#confirmBody").textContent = body; $("#confirmYes").textContent = yes;
    d.returnValue = ""; openSheet("confirmSheet");
    d.addEventListener("close", () => res(d.returnValue === "yes"), { once: true });
  });

  /* ════════════ shared pieces: level picker + estimator ════════════ */
  function levelPicker(el, name) {
    el.innerHTML = LEVELS.map((l) => `
      <label class="level-opt"><input type="radio" name="${name}" value="${l.id}">
        <span class="name"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        <span class="blurb">${esc(l.blurb)}</span></label>`).join("");
    return {
      get: () => (el.querySelector("input:checked") || {}).value || "",
      set: (v) => el.querySelectorAll("input").forEach((i) => { i.checked = i.value === v; }),
    };
  }
  /* ════════════ barbell header ════════════ */
  function drawBarbell() {
    const svg = $("#barbell");
    if (!svg) return;
    const counts = openCounts(state.sessions);
    // heaviest plate sits closest to the collar, like a real loaded bar: red, blue, yellow, green
    const order = ["elite", "advanced", "intermediate", "beginner"];
    const H = { elite: 130, advanced: 118, intermediate: 104, beginner: 90 };
    const W = 30, gap = 3, cy = 75;
    const plate = (id, x) => {
      const h = H[id], l = levelById(id), on = state.filter.levels.includes(id);
      return `<g class="plate${on ? " is-on" : ""}" data-level="${id}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${l.name}: ${counts[id]} open">
        <rect x="${x}" y="${cy - h / 2}" width="${W}" height="${h}" rx="5" class="lv-fill-${id}"/>
        <text x="${x + W / 2}" y="${cy}" class="lv-ink-${id}">${counts[id]}</text></g>`;
    };
    let left = "", right = "";
    order.forEach((id, i) => {
      left += plate(id, 222 - (i + 1) * (W + gap));
      right += plate(id, 538 + i * (W + gap) + gap);
    });
    svg.innerHTML = `
      <rect class="bar" x="230" y="${cy - 5}" width="300" height="10" rx="3"/>
      <rect class="sleeve" x="20" y="${cy - 9}" width="210" height="18" rx="4"/>
      <rect class="sleeve" x="530" y="${cy - 9}" width="210" height="18" rx="4"/>
      <rect class="collar" x="222" y="${cy - 16}" width="10" height="32" rx="2"/>
      <rect class="collar" x="528" y="${cy - 16}" width="10" height="32" rx="2"/>
      ${left}${right}`;
    svg.classList.toggle("has-pick", state.filter.levels.length > 0);
    const total = state.sessions.length;
    $("#barbellCaption").textContent = total ? "Open sessions by level · tap a plate" : "No open sessions yet · post the first one";
  }
  $("#barbell")?.addEventListener("click", (e) => { const g = e.target.closest(".plate"); if (g) setFilter(g.dataset.level); });
  $("#barbell")?.addEventListener("keydown", (e) => { const g = e.target.closest(".plate"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });

  /* ════════════ filter chips + search ════════════ */
  // Levels combine (Intermediate + Advanced); Women only / Men only is one choice, on top of any levels.
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function drawChips() {
    const counts = Object.fromEntries(LEVELS.map((l) => [l.id, state.sessions.filter((s) => s.level === l.id).length]));
    const myLevel = state.me && state.me.level;
    const f = state.filter, near = myLevel && sameSet(f.levels, nearLevels(myLevel));
    const chips = [
      `<button type="button" class="chip" data-f="all" aria-pressed="${!f.levels.length}">All levels <span class="count">${state.sessions.length}</span></button>`,
      `<button type="button" class="chip" data-f="near" aria-pressed="${!!near}" title="${myLevel ? "Your level and one either side" : "Set your level first"}">Near my level${myLevel ? ` <span class="dot ${myLevel}" aria-hidden="true"></span>` : ""}</button>`,
      ...LEVELS.map((l) => `<button type="button" class="chip" data-f="${l.id}" aria-pressed="${f.levels.includes(l.id)}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name} <span class="count">${counts[l.id]}</span></button>`),
      `<span class="chip-sep" aria-hidden="true"></span>`,
      ...OPEN_TO.filter((o) => o.sex).map((o) => `<button type="button" class="chip" data-f="${o.id}" aria-pressed="${f.sex === o.id}">${o.name}</button>`),
      ...(f.levels.length || f.sex ? [`<button type="button" class="link-btn small chip-clear" data-f="clear">Clear</button>`] : []),
    ];
    $("#chips").innerHTML = chips.join("");
  }
  function setFilter(id) {
    const f = state.filter, myLevel = state.me && state.me.level;
    if (id === "near") {
      if (!myLevel) {
        toast(state.me ? "Set your level first, then Near my level shows sessions one step either side." : "Sign in and set your level to use Near my level.");
        if (state.me) openProfile(); else openSignin();
        return;
      }
      const n = nearLevels(myLevel);
      f.levels = sameSet(f.levels, n) ? [] : n;
    } else if (id === "all") f.levels = [];
    else if (id === "clear") { f.levels = []; f.sex = ""; }
    else if (id === "women" || id === "men") f.sex = f.sex === id ? "" : id;
    else if (levelById(id)) f.levels = f.levels.includes(id) ? f.levels.filter((x) => x !== id) : [...f.levels, id];
    drawChips(); drawBarbell(); relist();
  }
  $("#chips").addEventListener("click", (e) => { const c = e.target.closest("[data-f]"); if (c) setFilter(c.dataset.f); });
  state.when = "any";
  const PAGE = 6; state.showN = PAGE;
  const FAR_STEP = 12; state.farN = 0;   // FARTHER AWAY starts folded: "Show 12 more" opens it twelve at a time
  const relist = () => { state.showN = PAGE; state.farN = 0; drawCards(); };   // anything that changes what's listed starts again at the first page
  /* Best matches or Soonest (SPEC 5.2): kept on this phone; signed out it is always Soonest */
  const SORT_KEY = "spotme.sort";
  state.sort = (() => { try { return localStorage.getItem(SORT_KEY) === "soon" ? "soon" : "best"; } catch (_e) { return "best"; } })();
  const sortNow = () => (signedIn() && state.me ? state.sort : "soon");
  function setSort(v) {
    state.sort = v;
    try { localStorage.setItem(SORT_KEY, v); } catch (_e) { /* this page only */ }
    relist();
  }
  $("#pSort").addEventListener("click", () => {
    if (!signedIn()) return openSignin("Sign in to see your best matches.");   // hidden signed out; kept for a sign-out under the finger
    setSort(sortNow() === "best" ? "soon" : "best");
  });
  $("#pSetup").addEventListener("click", (e) => (e.currentTarget.dataset.mode === "pick" ? choosePartnersGym() : firstRun.open(e.currentTarget.dataset.mode === "times" ? 1 : 0)));
  $("#search").addEventListener("input", (e) => { state.query = e.target.value; relist(); });
  $("#cards").addEventListener("click", (e) => {
    if (e.target.closest("[data-more-cards]")) { state.showN += PAGE; drawCards(); }
    if (e.target.closest("[data-more-far]")) { state.farN += FAR_STEP; drawCards(); }
  });

  /* ── the gym Partners shows (GYMS_CONNECT_SPEC 4) ──
     The gym picked here this visit or kept from the last (localStorage "spotme.viewGym", links included), else my home gym,
     else none. The viewed gym is kept on this phone only and never sent; only "Make this my gym" (a tap) saves a home gym.
     state.view: null (nothing picked yet) | { any: true } | { gym, gym_id, key }. */
  const VIEW_KEY = "spotme.viewGym";
  state.view = (() => { try { const v = JSON.parse(localStorage.getItem(VIEW_KEY)); return v && (v.any === true ? { any: true } : usablePick(v) ? { gym: v.gym, gym_id: v.gym_id || null, key: v.key || "" } : null); } catch (_e) { return null; } })();
  const homeOf = (me) => (me && me.home_gym ? { gym: me.home_gym, gym_id: me.home_gym_id || null, key: me.home_gym_key || "" } : null);
  /** The gym Partners shows now ({ gym, gym_id, key }), or null for every gym. */
  const viewGym = () => (state.view ? (state.view.any ? null : state.view) : homeOf(state.me));
  const sameKey = (a, b) => !!a && !!b && (a.key && b.key ? a.key === b.key : sameText(a.gym, b.gym));
  const isHome = (g) => !!g && sameKey(g, homeOf(state.me));
  function setView(v, keep = true) {
    state.view = v;
    if (keep) try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)); } catch (_e) { /* this page only */ }
    gymHash();
    relist();
  }
  /** The gym's link: what #partners?gym= carries for a viewed gym (its id, else its normalized "tx:" key), "" for every gym. */
  const linkOf = (g) => (g ? g.gym_id || (String(g.key || "").startsWith("tx:") ? g.key : "") : "");
  /* Partners set to a gym is the gym view, and it gets a link (GYMS_CONNECT_SPEC 4): the address shows it, so it can be
     copied or shared. replaceState: no history entry, no hashchange. */
  function gymHash() {
    if (!/^#partners(\?|$)/.test(location.hash)) return;
    const l = linkOf(viewGym()), want = l ? "#partners?gym=" + encodeURIComponent(l) : "#partners";
    if (location.hash !== want) history.replaceState(history.state, "", want);
  }
  /* the gym: a tap opens the picker (js/gympick.js); a pick redraws the list in place. "Same gym" is an equal key (two
     branches of one chain never match); a session nobody has keyed yet matches by its text. */
  const pickGym = initGymPick({ openSheet, board: () => ({ sessions: upcoming(state.sessions), typed: state.typed || [] }), home: () => homeOf(state.me) });
  const sameText = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const atGym = (s, g) => !!g && (g.key && s.gym_key ? s.gym_key === g.key : sameText(s.gym, g.gym));
  async function choosePartnersGym(q) {
    const r = await pickGym({ mode: "partners", current: viewGym(), q });
    if (!r) return;
    setView(r.any ? { any: true } : { gym: r.gym, gym_id: r.gym_id || null, key: r.key || placeKey(r) });
  }
  $("#gymPick").addEventListener("click", () => choosePartnersGym());
  $("#whenPick").addEventListener("change", (e) => { state.when = e.target.value; relist(); });
  /** The header: the gym's label on the button; under it, unless it's my home gym, its street and "Make this my gym". */
  function drawGyms() {
    const g = viewGym(), line = $("#gymWhere");
    $("#gymPickLabel").textContent = g ? g.gym : "Any gym";
    if (!g) { line.hidden = true; line.innerHTML = ""; return; }
    const home = isHome(g), sub = gymSub(g);
    const html = home ? `<span class="bd-where-sub">Your gym</span>`
      : `${sub ? `<span class="bd-where-sub">${esc(sub)}</span> ` : ""}<button type="button" class="link-btn bd-make" data-make-home>Make this my gym</button>`;
    if (line.innerHTML !== html) line.innerHTML = html;
    line.hidden = false;
    if (g.gym_id && !gymsNow() && !isSample(g)) gymsReady().then(() => drawCards(), () => {});   // the street, and the sections, once the list is here
  }
  /* "Make this my gym": a tap, never by itself. Signed out, it asks to sign in first; an account that already has another
     home gym is asked before it changes. A 429 (a gym changed in the last 10 minutes) says so. */
  async function makeHome(g) {
    if (!g) return;
    if (!signedIn()) return openSignin(`Sign in to make ${g.gym} your gym.`, () => makeHome(g));
    const was = homeOf(state.me);
    if (sameKey(was, g)) return drawCards();
    if (was && !(await confirmBox("Change your gym?", `Your gym is ${was.gym}. Make it ${g.gym}?`, "Make it my gym"))) return;
    try {
      const r = await api.saveProfile({ home_gym: g.gym, home_gym_id: g.gym_id || null });
      state.me = r.me; toast(`${r.me.home_gym} is your gym.`); drawAll();
    } catch (err) { if (!askName(err)) toast(err.reason || err.message); }
  }
  $("#gymWhere").addEventListener("click", (e) => { if (e.target.closest("[data-make-home]")) makeHome(viewGym()); });
  function whenOk(s) {
    if (state.when === "any") return true;
    const today = ymdIn(new Date(), s.tz);   // today at the gym, so the picker agrees with the "Today" on the row
    if (state.when === "today") return s.date === today;
    if (state.when === "tonight") return s.date === today && s.start_min >= 17 * 60;
    if (state.when === "tomorrow") return s.date === addDays(today, 1);
    return s.date <= addDays(today, 7);
  }
  function filterSummary() {
    const f = state.filter, myLevel = state.me && state.me.level;
    const names = LEVELS.filter((l) => f.levels.includes(l.id)).map((l) => l.name);
    const lv = !names.length ? "All levels" : myLevel && sameSet(f.levels, nearLevels(myLevel)) ? "Near my level" : names.length > 2 ? `${names.length} levels` : names.join(", ");
    const who = (OPEN_TO.find((o) => o.id === f.sex && o.sex) || {}).name;
    const q = state.query.trim();
    $("#filterSummary").textContent = [lv, who || "Anyone", q ? `“${q.slice(0, 18)}”` : ""].filter(Boolean).join(" · ");
  }
  /* the feed's one-line summary: who's open tonight (or soonest), and where */
  function drawTonight() {
    const el = $("#tonightHead"); if (!el) return;
    const meId = state.me && state.me.id;
    const open = upcoming(state.sessions).filter((s) => !s.mine && s.partners.length < s.partners_wanted && (!meId || s.host.id !== meId));
    const now = new Date();
    const today = open.filter((s) => s.date === ymdIn(now, s.tz));
    const pool = today.length ? today : open;
    const hosts = new Set(pool.map((s) => s.host.id)).size;
    if (!pool.length) { el.textContent = "No one's posted yet"; $("#tonightSub").textContent = "Post when you're lifting and people at your level can join."; return; }
    const byGym = {}; pool.forEach((s) => { byGym[s.gym] = (byGym[s.gym] || 0) + 1; });
    const gym = Object.entries(byGym).sort((a, b) => b[1] - a[1])[0][0];
    const mins = pool.map((s) => s.start_min), lo = Math.min(...mins), hi = Math.max(...mins);
    const short = (m) => `${(Math.floor(m / 60) % 12) || 12}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""}`, half = (m) => (m >= 720 ? "PM" : "AM");
    // non-breaking spaces: "7 AM–6 PM" wraps as one piece, never leaving "PM" alone on a line (QC)
    const span = lo === hi ? `${short(lo)}\u00a0${half(lo)}` : half(lo) === half(hi) ? `${short(lo)}–${short(hi)}\u00a0${half(hi)}` : `${short(lo)}\u00a0${half(lo)}–${short(hi)}\u00a0${half(hi)}`;
    el.textContent = `${hosts} lifter${hosts === 1 ? "" : "s"} open ${today.length ? "today" : "this week"}`;
    const more = Object.keys(byGym).length - 1;
    // the hours are gym time: name the zone for a viewer on another clock, and leave them out when the gyms' clocks disagree
    const zones = [...new Set(pool.map(zoneOf))], hours = zones.length === 1 ? span + (zones[0] ? `\u00a0${zones[0]}` : "") : "";
    $("#tonightSub").textContent = [gym + (more > 0 ? ` +${more} more` : ""), today.length ? hours : ""].filter(Boolean).join(" · ");
  }

  /* ════════════ cards ════════════ */
  const pin = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  /* A row's right side and the line under its name, by my state (SPEC 5.2): Spot me (+ Instant), Requested + Withdraw,
     Locked in + Open, Full, Not this time, or Spot me again with a muted reason for the last time. */
  const OUT_WHY = { timeout: (h) => `${h} didn't answer last time`, filled: () => "It was full", moved: () => "It moved", session_off: () => "It was called off" };
  const closesAt = (s) => fmtTime(minutesIn(new Date(Date.parse(s.closes_at || s.starts_at)), s.tz || viewerTz));
  /* a request session whose last hour has come, that I'm not part of, is left off the list: nothing can be done with it */
  const doable = (s, now = Date.now()) => s.mine || !!s.my || s.instant || !s.closes_at || Date.parse(s.closes_at) > now;
  function rowState(s) {
    const n = s.partners.length, full = n >= s.partners_wanted;
    const group = OPEN_TO.find((o) => o.id === s.open_to);
    const shut = !full && state.me && !canJoinOpenTo(s.open_to, state.me.sex);
    const join = (label = "Spot me", off = false) => `<button type="button" class="btn btn-sm p-join" data-act="join" ${off ? "disabled aria-disabled=\"true\"" : ""}>${esc(label)}</button>`;
    if (s.my === "locked") return { side: `<span class="pill pill-ok pill-xs p-state">Locked in</span>`,
      line: `<p class="p-line">${esc(when(s))} · ${esc(countdown(s.starts_at, serverNow()))} <button type="button" class="link-btn" data-act="open">Open</button></p>` };
    if (s.my === "requested") return { side: `<span class="pill pill-brand pill-xs p-state">Requested</span>`,
      line: `<p class="p-line">Waiting for ${esc(s.host.name)} · closes ${esc(closesAt(s))} <button type="button" class="link-btn" data-act="withdraw">Withdraw</button></p>` };
    if (s.my === "declined" || (s.my && s.can_again === false)) return { side: `<span class="p-state p-no">Not this time</span>`, line: "" };
    if (full) return { side: join("Full", true), line: "" };
    if (shut) return { side: join(group.name, true), line: "" };
    const why = s.my === "out" && OUT_WHY[s.my_why] ? `<p class="p-line p-muted">${esc(OUT_WHY[s.my_why](s.host.name))}</p>` : "";
    return { side: join(), line: why };
  }
  /* the Partners list: one compact row per open session, led by the host. Mine is the full card; a session I've asked to join
     or am locked into stays a row (scan #121: a second tap never lands on a different button) */
  function personCard(s, dist = "", sec = "") {
    if (s.mine) return card(s);
    const l = levelById(s.level);
    const n = s.partners.length, full = n >= s.partners_wanted;
    const left = s.partners_wanted - n;
    const [day, clock] = whenParts(s);
    const group = OPEN_TO.find((o) => o.id === s.open_to);
    const st = rowState(s);
    const tags = `${s.focus === TEST_DAY ? ` <span class="pill pill-xs pill-brand">Test Day</span>` : ""}${s.open_to && s.open_to !== "everyone" ? ` <span class="pill pill-xs pill-brand">${esc(group.name)}</span>` : ""}${s.instant && !s.my && !full ? ` <span class="pill pill-xs p-instant">Instant</span>` : ""}${s.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}`;
    const offer = state.offer === s.id && !full && !s.my && st.side.includes('data-act="join"') && !st.side.includes("disabled");
    // "· 3 left" never starts a line: the dot is held to the time with a no-break space, and the count wraps whole (scan #109)
    return `<li class="card p-card${offer ? " has-offer" : ""}" data-id="${esc(s.id)}"${sec ? ` data-sec="${sec}"` : ""}${s.my ? ` data-my="${esc(s.my)}"` : ""}>
      <button type="button" class="avatar p-av" data-member="${esc(s.host.id)}" ><span aria-hidden="true">${esc(initials(s.host.name))}</span><span class="sr-only">${esc(s.host.name)}: see profile</span><span class="dot ${l.id}" aria-hidden="true"></span></button>
      <div class="p-body">
        <p class="p-name"><button type="button" class="who" data-member="${esc(s.host.id)}">${esc(s.host.name)}</button><span class="p-lv lv-${l.id}"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${l.name}</span>${s.host.shows_up ? `<span class="pill pill-ok pill-xs p-up">Shows up</span>` : ""}</p>
        <p class="p-what">${esc(s.focus)} · ${esc(s.gym)}</p>${dist ? `<p class="p-dist">${esc(dist)}</p>` : ""}
        <p class="p-when"><time datetime="${esc(s.starts_at)}"><span class="p-nb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>${esc(day)}</span> <span class="p-nb">${esc(clock)}</span></time>&nbsp;<span aria-hidden="true">·</span> <span class="p-nb p-left">${full ? "full" : `${left} left`}</span>${tags}</p>
        ${st.line}${!st.line && s.match && s.match.reason ? `<p class="p-why clamp1"><span class="p-why-dot" aria-hidden="true"></span>${esc(s.match.reason)}</p>` : ""}${s.note && !st.line ? `<p class="p-note clamp1">${esc(s.note)}</p>` : ""}
      </div>
      <div class="p-side">
        ${st.side}
        <button type="button" class="icon-btn p-report" data-act="report" aria-label="Report this session or host">Report</button>
      </div>
      ${offer ? `<div class="p-offer" role="group" aria-labelledby="offer-${esc(s.id)}"><p id="offer-${esc(s.id)}">Join ${esc(s.host.name)} for ${esc(s.focus)} · ${esc(when(s))}?</p>
        <div class="p-offer-acts"><button type="button" class="btn btn-brand btn-sm" data-act="offer-send">Join</button><button type="button" class="link-btn" data-act="offer-no">Not now</button></div></div>` : ""}
    </li>`;
  }
  function card(s) {
    const l = levelById(s.level);
    const n = s.partners.length, full = n >= s.partners_wanted;
    const slots = s.partners.map((p) => `<button type="button" class="avatar" data-member="${esc(p.id)}" title="${esc(p.name)}" ><span aria-hidden="true">${esc(initials(p.name))}</span><span class="sr-only">${esc(p.name)}: see profile</span>${p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : ""}</button>`).join("") +
      Array.from({ length: Math.max(0, s.partners_wanted - n) }, () => `<span class="avatar open-slot" aria-hidden="true">+</span>`).join("");
    const names = n ? s.partners.map((p) => esc(p.name)).join(", ") : "No one yet";
    let actions;
    if (s.mine) {
      actions = `<button type="button" class="btn btn-primary" data-act="edit">Edit</button>
        <button type="button" class="btn btn-secondary" data-act="delete">Delete</button>
        <button type="button" class="btn btn-ghost" data-act="cal">Add to calendar</button>`;
    } else if (s.joined) {
      actions = `<button type="button" class="btn btn-secondary" data-act="leave">Leave session</button>
        <button type="button" class="btn btn-ghost" data-act="cal">Add to calendar</button>`;
    } else {
      const group = OPEN_TO.find((o) => o.id === s.open_to);
      const shut = !full && state.me && !canJoinOpenTo(s.open_to, state.me.sex);
      actions = `<button type="button" class="btn btn-primary" data-act="join" ${full || shut ? "disabled aria-disabled=\"true\"" : ""}>${full ? "Full" : shut ? group.name : "Spot me"}</button>`;
    }
    return `<li class="card s-card${s.mine ? " is-mine" : ""}" data-id="${esc(s.id)}">
      <div class="s-top">
        <span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        ${s.mine ? `<span class="pill">Your session</span>` : s.joined ? `<span class="pill pill-ok">Joined</span>` : ""}
        ${s.focus === TEST_DAY ? `<span class="pill pill-brand">Test Day · verified results</span>` : ""}
        ${s.open_to && s.open_to !== "everyone" ? `<span class="pill pill-brand">${esc((OPEN_TO.find((o) => o.id === s.open_to) || {}).name)}</span>` : ""}
        ${s.sample ? `<span class="pill">Sample</span>` : ""}
        ${s.mine ? "" : `<button type="button" class="icon-btn" data-act="report" aria-label="Report this session or host">Report</button>`}
      </div>
      <p class="s-when"><time datetime="${esc(s.starts_at)}">${esc(when(s))}</time></p>
      <div class="s-what">
        <p class="s-focus">${esc(s.focus)}</p>
        <p class="s-gym">${pin}<span>${esc(s.gym)}</span></p>
      </div>
      <p class="s-host">Hosted by <b>${s.mine ? "you" : `<button type="button" class="who" data-member="${esc(s.host.id)}">${esc(s.host.name)}</button>`}</b></p>
      ${s.note ? `<p class="s-note">${esc(s.note)}</p>` : ""}
      <div class="s-partners">
        <div class="avatars"><span class="sr-only">Partners: ${names}.</span>${slots}</div>
        <span class="fill${full ? " is-full" : ""}" aria-label="${n} of ${s.partners_wanted} partners">${n}/${s.partners_wanted}</span>
      </div>
      ${s.mine && s.requests > 0 ? `<p class="s-want"><a class="link-btn" href="#sessions" data-to-answer>${s.requests} ${s.requests === 1 ? "person wants" : "people want"} in</a></p>` : ""}
      <div class="s-actions">${actions}</div>
    </li>`;
  }
  /* The list. With a gym shown (GYMS_CONNECT_SPEC 4), one scroll in sections: AT {gym}, then WITHIN 5 MI of the gym's
     listed position (nearest gym first), then FARTHER AWAY folded behind "Show 12 more"; a gym with no position (typed, a
     sample gym) has OTHER SESSIONS instead; the demo's sample sessions only ever sit under SAMPLE SESSIONS (never under a
     real gym). An empty gym turns into a post, under its own heading. With no gym, the flat list, soonest first. */
  /* the When picker's day, for an empty gym's sentence and its post button ("Post tomorrow at …"); Next 7 days names no day */
  const WHEN_WORD = { today: { say: "today", post: "today" }, tonight: { say: "tonight", post: "tonight" }, tomorrow: { say: "tomorrow", post: "tomorrow" }, week: { say: "in the next 7 days", post: "" } };
  const postDay = () => {
    const today = ymdIn(new Date(), viewerTz);
    return state.when === "today" || state.when === "tonight" ? today : state.when === "tomorrow" ? addDays(today, 1) : "";
  };
  /* "Tell me when someone does" (SPEC 5.2, GC 4; LK9): alerts are for my home gym, so on another gym the line first asks
     "Make {gym} your home gym? Yes No" in place (never changed silently). Yes saves the home gym with alerts on in one
     profile_save (the server's place limit decides; its sentence shows on the line). Signed in only: alerts need an account. */
  let tell = { key: "", step: "", msg: "", busy: false };   // step: "" (the link) or "ask"; busy while the save is out
  const tellKey = (g) => (g ? g.key || placeKey(g) : "");
  function tellHtml(g) {
    if (!signedIn() || !state.me || !g) return "";
    const k = tellKey(g);
    if (tell.key !== k) tell = { key: k, step: "", msg: "", busy: false };
    if (isHome(g) && state.me.alerts_on === true) return `<p class="small muted bd-tell" role="status">You'll hear when someone posts here.</p>`;
    const err = tell.msg ? `<span class="form-error bd-tell-err" role="alert">${esc(tell.msg)}</span>` : "";
    const off = tell.busy ? " disabled" : "";
    if (tell.step === "ask") {
      return `<p class="small bd-tell">Make ${esc(g.gym)} your home gym? <span class="bd-tell-acts"><button type="button" class="link-btn" data-tell="yes"${off}>Yes</button><button type="button" class="link-btn" data-tell="no"${off}>No</button></span>${err}</p>`;
    }
    return `<p class="small bd-tell"><button type="button" class="link-btn" data-tell="start"${off}>Tell me when someone does</button>${err}</p>`;
  }
  async function tellTap(what) {
    const g = viewGym(); if (!g || !state.me || tell.busy) return;
    const focusTell = (sel) => { const b = $(`#cards [data-tell="${sel}"]`); if (b) b.focus(); else $("#cards .bd-tell")?.focus?.(); };
    if (what === "no") { tell = { key: tellKey(g), step: "", msg: "", busy: false }; drawCards(); return focusTell("start"); }
    if (what === "start" && !isHome(g)) { tell = { key: tellKey(g), step: "ask", msg: "", busy: false }; drawCards(); return focusTell("yes"); }
    tell = { key: tellKey(g), step: tell.step, msg: "", busy: true }; drawCards();
    try {
      const r = await api.saveProfile(isHome(g) ? { alerts_on: true } : { home_gym: g.gym, home_gym_id: g.gym_id || null, alerts_on: true });
      state.me = r.me; tell = { key: tellKey(g), step: "", msg: "", busy: false };
      if (r.note) toast(r.note);
      drawAll();
      const line = $("#cards .bd-tell"); if (line) { line.tabIndex = -1; line.focus({ preventScroll: true }); }
    } catch (err) {
      tell = { key: tellKey(g), step: "", msg: "", busy: false };
      if (askName(err)) return drawCards();
      tell = { key: tellKey(g), step: isHome(g) ? "" : "ask", msg: err.reason || err.message, busy: false }; drawCards();
    }
  }
  const NEAR_MI = 5;
  const shortMi = (n) => (n < 10 ? n.toFixed(1) : String(Math.round(n))) + " mi";
  function gymSections(shown, g) {
    const at = shown.filter((s) => atGym(s, g)), rest = shown.filter((s) => !atGym(s, g));
    const G = gymsNow(), pin = G && g.gym_id && G.ix.all.get(g.gym_id);
    if (!pin) return { at, other: rest };
    const sample = rest.filter((s) => s.sample || isSample(s));
    const placed = rest.filter((s) => !(s.sample || isSample(s))).map((s) => {
      const p = s.gym_id && G.ix.all.get(s.gym_id);
      const lat = p ? p.lat : s.lat, lng = p ? p.lng : s.lng;
      return { s, d: lat != null && lng != null ? G.g.miles(pin, { lat, lng }) : Infinity };
    });
    const from = `from ${g.gym}`;
    const within = placed.filter((x) => x.d <= NEAR_MI).sort((a, b) => a.d - b.d || Date.parse(a.s.starts_at) - Date.parse(b.s.starts_at));
    const far = placed.filter((x) => x.d > NEAR_MI);   // soonest first, as the board comes
    const say = (x) => (x.d < Infinity ? `${shortMi(x.d)} ${from}` : "");
    return { at, within: within.map((x) => [x.s, say(x)]), far: far.map((x) => [x.s, say(x)]), sample };
  }
  /** The sort link's label, and "Set your gym and times for better matches" while I have neither (signed in only). */
  function drawSort() {
    const best = sortNow() === "best";
    $("#pSortLabel").textContent = best ? "Best matches" : "Soonest";
    const me = state.me, inn = signedIn() && !!me;
    // a visitor has nothing to be matched on: the row stays out, so the first lifter keeps its place above the bar at 320 (KNOWN #5)
    $("#pTools").hidden = !inn;
    // signed in, one line beside the sort says what's missing (the "Pick your gym" card is for visitors, so the first lifter
    // stays above the fold at 320): neither gym nor times → the first run; times but no gym shown → the picker
    const bare = inn && !me.home_gym && !(me.usual_times || []).length, noGym = inn && !state.view && !homeOf(me);
    // QC: a gym on screen already offers "Make this my gym" under its picker, so the line asks only for the times, short
    // enough to sit beside the sort (one row of links, not three stacked)
    const viewing = bare && !!viewGym();
    const b = $("#pSetup");
    b.hidden = !(bare || noGym);
    b.dataset.mode = viewing ? "times" : bare ? "setup" : "pick";
    b.textContent = viewing ? "Add your usual times" : bare ? "Set your gym and times for better matches" : "Pick your gym";
  }
  function drawCards() {
    const list = upcoming(state.sessions);
    drawGyms(); filterSummary(); drawTonight();
    const g = state.offer ? null : viewGym();
    const best = sortNow() === "best";
    const shown = list.filter((s) => doable(s) && matches(s, state.filter, state.query, state.me && state.me.level) && whenOk(s)).sort(best ? byMatch : bySoonest);
    const el = $("#cards");
    drawSort();
    if (state.loading) return;   // load() puts skeleton rows here if the board takes a moment
    // the count is of what the heading heads: every row, or with a gym picked the lifters at that gym (none: no count, so
    // "Open to train · 7 lifters" never sits over "Nobody's posted here yet"; the other sections have their own headings)
    const counted = g ? shown.filter((s) => atGym(s, g)) : shown;
    const hosts = new Set(counted.map((s) => s.host.id)).size;
    $("#boardCount").textContent = g && !hosts ? "" : `${hosts} lifter${hosts === 1 ? "" : "s"}`;
    const filtered = state.filter.levels.length || state.filter.sex || state.query.trim() || state.when !== "any";
    if (!g) {
      // a visitor who hasn't picked a gym on this phone: one card asks for it (signed in, the line beside the sort does; bone, so a row's Spot me
      // stays the screen's coral), then every open session
      const ask = !state.view && !homeOf(state.me) && $("#pTools").hidden ? `<li class="card bd-pick"><p>Pick your gym to see who's training there.</p> <button type="button" class="btn btn-primary btn-sm" data-pick-gym>Pick your gym</button></li>` : "";
      if (!shown.length) {
        el.innerHTML = ask + `<li class="empty"><h3>${filtered ? "Nothing matches yet" : "No sessions posted yet"}</h3>
          <p class="muted small">${filtered ? "Try another gym, time or level. Or post the session you're looking for and people will find you." : "Post when and where you're lifting and people at your level can join."}</p>
          <button type="button" class="btn ${ask ? "btn-secondary" : "btn-primary"}" data-act="post">+ Post a session</button></li>`;
        return onePost();
      }
      // a short list: the first few, then "Show more" (the filters narrow it further)
      el.innerHTML = ask + shown.slice(0, state.showN).map((s) => personCard(s)).join("")
        + (shown.length > state.showN ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-more-cards>Show ${Math.min(PAGE, shown.length - state.showN)} more</button></li>` : "");
      return onePost();
    }
    const sec = gymSections(shown, g);
    const head = (t, id) => `<li class="bd-sec"><h3 class="bd-sec-h" id="${id}">${esc(t)}</h3></li>`;
    let rows = "";
    const paged = (items, more) => items.slice(0, state.showN).map(more).join("")
      + (items.length > state.showN ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-more-cards>Show ${Math.min(PAGE, items.length - state.showN)} more</button></li>` : "");
    if (sec.within && sec.within.length) rows += head(`Within ${NEAR_MI} mi`, "secNear") + sec.within.map(([s, d]) => personCard(s, d, "near")).join("");
    if (sec.sample && sec.sample.length) rows += head("Sample sessions", "secSample") + paged(sec.sample, (s) => personCard(s, "", "sample"));
    if (sec.other && sec.other.length) rows += head("Other sessions", "secOther") + paged(sec.other, (s) => personCard(s, "", "other"));
    if (sec.far && sec.far.length) {
      const n = Math.min(state.farN, sec.far.length), left = sec.far.length - n;
      rows += head("Farther away", "secFar") + sec.far.slice(0, n).map(([s, d]) => personCard(s, d, "far")).join("")
        + (left ? `<li class="feed-more bd-more"><button type="button" class="btn btn-secondary btn-sm" data-more-far>Show ${Math.min(FAR_STEP, left)} more</button></li>` : "");
    }
    let top = head(`At ${g.gym}`, "secAt");
    const trySample = `<a class="link-btn" href="#partners?gym=${esc(SAMPLE_GYMS[0].id)}" data-try-sample>Try it at ${esc(SAMPLE_GYMS[0].name)}</a>`;
    if (sec.at.length) {
      top += sec.at.map((s) => personCard(s, "", "at")).join("");
      // GC-E25: only my own post here, at a real gym, in the demo: sample members only ask to join at sample gyms
      if (!LIVE && !isSample(g) && sec.at.every((s) => s.mine)) top += `<li class="bd-empty bd-try"><p class="small muted">Sample members only ask to join at sample gyms. ${trySample}</p></li>`;
    }
    else {
      // an empty gym turns into a post. Coral only when no session row shows under it (one coral on screen, KNOWN #20)
      const anyRow = rows.includes('class="card p-card') || rows.includes('class="card s-card');
      const none = !list.length, unfiltered = list.some((s) => atGym(s, g));
      const mine = list.find((s) => s.mine);
      // a day picked (and no other filter): the sentence and the button name it, and the post sheet opens on that day (LK9)
      const onlyWhen = state.when !== "any" && !state.filter.levels.length && !state.filter.sex && !state.query.trim();
      const day = onlyWhen ? WHEN_WORD[state.when] : null;
      const say = none && !day ? "No sessions posted yet. Be the first." : unfiltered && filtered && !onlyWhen ? `Nothing at ${g.gym} matches these filters.`
        : `Nobody's posted at ${g.gym}${day ? ` ${day.say}` : ""} yet.`;
      top += `<li class="bd-empty"><p>${esc(say)}</p> ${mine
        ? `<p class="small muted">You have a session up at ${esc(mine.gym)}. <button type="button" class="link-btn" data-edit-mine>Edit it</button>${!LIVE && !(mine.sample || isSample(mine)) ? ` · ${trySample}` : ""}</p>`   /* GC-E25: sample members only ask to join at sample gyms */
        : `<button type="button" class="btn ${anyRow ? "btn-primary" : "btn-brand"}" data-post-here>${esc(`Post ${day && day.post ? day.post : "a session"} at ${g.gym}`)}</button>`}${tellHtml(g)}</li>`;
    }
    el.innerHTML = top + rows; onePost();
  }
  /* one post control on the screen: when the list holds its own (an empty gym's Post a session here, an empty board's
     + Post a session), the header's Post a session link steps aside */
  const onePost = () => { $("#postBtn").hidden = !!$("#cards").querySelector("[data-post-here], [data-act=post]"); };
  $("#cards").addEventListener("click", (e) => {
    if (e.target.closest("[data-pick-gym]")) return choosePartnersGym();
    if (e.target.closest("[data-post-here]")) return openPost(undefined, { place: viewGym(), day: postDay() });
    const t = e.target.closest("[data-tell]"); if (t) return tellTap(t.dataset.tell);
    if (e.target.closest("[data-edit-mine]")) { const m = upcoming(state.sessions).find((s) => s.mine); if (m) openPost(m); }
  });
  /* Sessions is the inbox (js/inbox.js initSessions): it reads api.sessions() whenever the view is open, after any action
     there, and when a pulse's counts move. Your post shows only while nobody is locked in (D45). */
  function drawMine() {
    const ins = signedIn();
    $("#mineSignedOut").hidden = ins; $("#mineSignedIn").hidden = !ins;
    if (!ins) { sessions.badge({}); return; }
    if (state.loading) return;
    if (curView() === "sessions") sessions.refresh();
  }
  /* Test Days and the calendar feed sit under the inbox */
  function drawExtras() { drawFeedBox(); train.drawTestDays(); }

  /* ════════════ actions on cards ════════════ */
  const byId = (id) => state.sessions.find((s) => s.id === id);
  /* a row redrawn under the finger (Spot me → Requested) ignores a second tap on its right side for a moment, so a double
     tap can't land on whatever moved there (scan #121); the new Open / Withdraw link in the row's text answers at once */
  let tapGuard = "";   // a timer clears it, not the clock (a page whose clock stands still would keep it forever)
  const guardRow = (id) => { tapGuard = id; setTimeout(() => { if (tapGuard === id) tapGuard = ""; }, 600); };
  async function onCardClick(e) {
    const rowId = e.target.closest("[data-id]")?.dataset.id;
    if (rowId && rowId === tapGuard && e.target.closest(".p-side")) { e.preventDefault(); return; }
    const who = e.target.closest("[data-member]"); if (who) return openMember(who.dataset.member);
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act;
    if (act === "post") return openPost();
    const cid = b.closest("[data-id]")?.dataset.id;
    const s = byId(cid) || sessions.sessionOf(cid); if (!s) return;   // Sessions can show a post the board hasn't read yet
    if (act === "cal") return openCal(s);
    if (act === "offer-no") { state.offer = ""; return drawCards(); }
    if (act === "open") return openInSessions(s.id);
    if (!signedIn()) {
      if (act === "join") return openSignin("Sign in to join this session.", { join: s.id });
      return openSignin(act === "report" ? "Sign in to report." : "", act === "report" ? () => { const x = byId(s.id); if (x) openReport(x); } : null);
    }
    if (act === "edit") return openPost(s);
    if (act === "report") return openReport(s);
    if (act === "offer-send") state.offer = "";
    b.disabled = true;
    const label = b.textContent;
    try {
      if (act === "join" || act === "offer-send") {
        if (state.me && state.me.level && !isNear(state.me.level, s.level) &&
          !(await confirmBox("Different level", `This session is tagged ${levelById(s.level).name}, more than one step from your level. Join anyway?`, "Join anyway"))) return;
        b.textContent = "Sending...";
        // a request the host locks in, or in at once on an instant session (a Test Day, or under 2 hours away)
        const r = await api.join(s.id, s.starts_at);
        guardRow(s.id);
        toast(r && r.status === "requested"
          ? (LIVE ? `Request sent. ${s.host.name} has until ${closesAt(s)} to lock you in.` : "Request sent. Sample members answer after a moment.")
          : (LIVE ? `You're in. ${s.host.name} has been told.` : "You're in. In the demo, nobody is notified."));
      } else if (act === "withdraw") {
        await api.cancel(s.id, { only: "requested" });
        guardRow(s.id);
        toast("Request withdrawn.");
      } else if (act === "leave") {
        if (!(await confirmBox("Leave this session?", LIVE ? `${s.host.name} will be told you can't make it.` : "Your spot opens up again.", "Leave"))) return;
        try { await api.leave(s.id, { late_ok: false }); }
        catch (err) {
          // inside 2 hours it's a late exit: say so, and only a second yes sends it
          if (err.code !== "would_be_late") throw err;
          if (!(await confirmBox("It's less than 2 hours away", LIVE ? `${s.host.name} will be told now, and ${LATE_BADGE.cancel}.` : `Your spot opens up again. ${LATE_BADGE.cancel.replace(/^./, (c) => c.toUpperCase())}.`, "Leave anyway"))) return;
          await api.leave(s.id, { late_ok: true });
        }
        toast("You've left the session.");
      } else if (act === "delete") {
        // the sentence says who is told (SPEC 5.3): nobody involved, people waiting, someone locked in; and a late call-off
        const w = offWords({ locked: (s.partners || []).map((x) => x.name), waiting: s.requests || 0, startsAt: s.starts_at, now: serverNow(), live: LIVE });
        if (!(await confirmBox(w.title, w.body, (s.partners || []).length ? "Call it off" : "Delete"))) return;
        await api.remove(s.id); toast("Session deleted.");
      }
      await load();
    } catch (err) { if (!askName(err)) toast(err.reason || err.message); if (act === "join" || act === "offer-send" || act === "withdraw") await load(); }   // full or gone: the row shows what's true now (scan #4)
    finally { b.disabled = false; if (b.isConnected && b.textContent === "Sending...") b.textContent = label; }
  }
  /* Open on a Locked in row: Sessions, scrolled to that session's Locked in card */
  function openInSessions(id) {
    nav("#sessions");
    let tries = 0;
    const find = () => { if (!sessions.scrollTo(id) && ++tries < 10) setTimeout(find, 150); };
    setTimeout(find, 250);
  }
  $("#cards").addEventListener("click", onCardClick);
  $("#mineCards").addEventListener("click", (e) => {
    // "2 people want in" on my own card: Needs your answer, on this screen
    if (e.target.closest("[data-to-answer]")) { e.preventDefault(); const h = $("#answerHead"); if (h && !$("#answerWrap").hidden) { h.scrollIntoView({ block: "start" }); h.focus({ preventScroll: true }); } return; }
    onCardClick(e);
  });
  $("#cards").addEventListener("click", (e) => {
    if (!e.target.closest("[data-to-answer]")) return;
    e.preventDefault(); nav("#sessions");
    setTimeout(() => { const h = $("#answerHead"); if (h && !$("#answerWrap").hidden) { h.scrollIntoView({ block: "start" }); h.focus({ preventScroll: true }); } }, 400);
  });

  /* ════════════ post / edit sheet ════════════ */
  const postLevel = levelPicker($("#postLevels"), "plevel");
  const post = { day: "", partners: 1, focus: "", openTo: "everyone", tz: viewerTz, place: null };   // tz: the clock the day and time are on (the session's own when editing)
  /* the post sheet's gym: a .gp-open button (two lines and "Change") that opens the picker. post.place = { gym, gym_id } */
  const LAST_POST_KEY = "spotme.lastPostGym";   // the gym of my last post, on this phone only: the next post starts there
  const sessionPlace = (s) => ({ gym: s.gym, gym_id: s.gym_id || null });
  const placeFromText = (t) => { if (!t) return null; const s = upcoming(state.sessions).find((x) => sameText(x.gym, t)); return s ? sessionPlace(s) : { gym: t, gym_id: null }; };
  /** The gym of a spotter ask ({ gym, gym_id } from the server) for the post sheet. */
  const spotPlace = (g) => (g && g.gym_id ? { gym: g.gym, gym_id: g.gym_id } : placeFromText(g && g.gym));
  function setPostGym(p) { post.place = p && p.gym ? { gym: p.gym, gym_id: p.gym_id || null, sub: p.sub || "" } : null; drawPostGym(); }
  function drawPostGym() {
    const p = post.place, b = $("#pGym");
    $("#pGymName").textContent = p ? p.gym : "Pick a gym";
    $("#pGymSub").textContent = p ? p.sub || gymSub(p) : "Search the list, or type your own";
    b.classList.toggle("is-empty", !p); b.querySelector(".gp-change").textContent = p ? "Change" : "Pick";   // QC: "Pick" until a gym is set
  }
  async function choosePostGym(q) {
    const r = await pickGym({ mode: "post", current: post.place, q });
    if (r && r.gym) { setPostGym(r); $("#postError").textContent = ""; if (ask && ask.on) drawAsk(); }
  }
  $("#pGym").addEventListener("click", () => choosePostGym());
  function drawStatsHint() {
    const a = assess({ ...(state.me && state.me.stats), sex: state.me && state.me.sex });
    $("#postStatsHint").innerHTML = a.overall
      ? `<span>From your stats: <b>${levelById(a.overall).name}</b></span><button type="button" class="btn btn-secondary btn-sm" data-use-stats>Use it</button>`
      : `<span class="muted">Not sure of your level? Add your stats and we'll work it out from real-world standards.</span><button type="button" class="btn btn-secondary btn-sm" data-add-stats>Add stats</button>`;
  }
  $("#postStatsHint").addEventListener("click", (e) => {
    if (e.target.closest("[data-use-stats]")) postLevel.set(assess({ ...state.me.stats, sex: state.me.sex }).overall);
    if (e.target.closest("[data-add-stats]")) { closeSheet("postSheet"); openProfile(); }
  });
  $("#pOpenTo").innerHTML = OPEN_TO.map((o) => `<button type="button" class="chip" role="radio" data-open="${o.id}" aria-checked="false">${o.name}</button>`).join("");
  const setOpenTo = (v) => {
    post.openTo = v;
    // a one-group session is hosted by someone in that group (scan #59): only the option that fits your profile is offered
    const sex = state.me && state.me.sex;
    $("#pOpenTo").querySelectorAll(".chip").forEach((c) => {
      const on = c.dataset.open === v; c.setAttribute("aria-checked", on);
      c.hidden = !on && !canJoinOpenTo(c.dataset.open, sex);
    });
    const o = OPEN_TO.find((x) => x.id === v);
    $("#pOpenToHint").textContent = o.sex ? `Only members whose profile says ${o.sex === "female" ? "Women" : "Men"} can join. Shows you're ${o.sex === "female" ? "a woman" : "a man"} to everyone who sees the session.` : "";
  };
  $("#pOpenTo").addEventListener("click", (e) => { const c = e.target.closest("[data-open]"); if (c) setOpenTo(c.dataset.open); });
  function drawDays(selected) {
    const today = ymdIn(new Date(), post.tz);
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));   // calendar days, not 24-hour steps (the clocks change twice a year)
    const fmt = (ymd, o) => new Date(ymd + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
    $("#pDays").innerHTML = days.map((ymd, i) => {
      const top = i === 0 ? "Today" : i === 1 ? "Tmrw" : fmt(ymd, { weekday: "short" });
      return `<button type="button" class="chip" role="radio" data-day="${ymd}" aria-checked="${ymd === selected}"><small>${top}</small>${fmt(ymd, { month: "short", day: "numeric" })}</button>`;
    }).join("");
    // a date outside the strip (editing a session far ahead) still shows as picked
    if (selected && !days.includes(selected)) {
      $("#pDays").insertAdjacentHTML("afterbegin", `<button type="button" class="chip" role="radio" data-day="${selected}" aria-checked="true"><small>Set</small>${esc(selected.slice(5))}</button>`);
    }
    post.day = selected;
    drawTimes();
    if (post.fixed) fixPlace();
  }
  function drawTimes(keep) {
    const sel = $("#pTime"), prev = keep ?? Number(sel.value);
    const nowMin = post.day === ymdIn(new Date(), post.tz) ? minutesIn(new Date(), post.tz) : -1;
    const opts = [];
    for (let m = 4 * 60; m <= 23 * 60 + 45; m += 15) if (m > nowMin + 10) opts.push(m);
    // editing: the session's own day keeps its own time on offer, even inside the last 10 minutes or off the quarter hour,
    // so saving a note never moves the session (scan #29)
    const own = post.own && post.day === post.own.date ? post.own.start_min : null;
    if (own != null && !opts.includes(own)) { opts.push(own); opts.sort((a, b) => a - b); }
    sel.innerHTML = opts.length ? opts.map((m) => `<option value="${m}">${fmtTime(m)}</option>`).join("") : `<option value="">No times left today</option>`;
    // a new pick starts at 6 PM, or the first time after (then before) it that doesn't clash with a session I'm locked into:
    // the server refuses a post that does (lift_busy), so the sheet never offers one up front
    const own2 = post.own && post.own.id, span = LOCK.sessionMin * 6e4;
    const starts = [...(post.busy || []), ...(state.sessions || []).filter((s) => s.id !== own2 && s.starts_at && (s.my === "locked" || (s.mine && (s.partners || []).length))).map((s) => Date.parse(s.starts_at))];
    const busy = (m) => starts.some((t) => Math.abs(t - +instantIn(post.day, m, post.tz)) < span);
    const free = [...opts.filter((m) => m >= 18 * 60), ...opts.filter((m) => m < 18 * 60).reverse()].find((m) => !busy(m));
    if (opts.includes(prev)) sel.value = String(prev);
    else if (free != null) sel.value = String(free);
    else if (opts.includes(18 * 60)) sel.value = String(18 * 60);
    drawInstant();
  }
  /* a new post under 2 hours away is instant: the sheet says so before it's posted (SPEC 5.3, D33). A Test Day always is,
     and its own hint says how it works. */
  function drawInstant() {
    const min = Number($("#pTime").value), on = !state.editing && !!post.day && $("#pTime").value !== "" && post.focus !== TEST_DAY
      && isInstant(post.focus, instantIn(post.day, min, post.tz), serverNow());
    $("#pInstantHint").hidden = !on;
  }
  $("#pTime").addEventListener("change", () => { post.touched = true; drawInstant(); });
  $("#pDays").addEventListener("click", (e) => {
    const c = e.target.closest("[data-day]"); if (!c) return;
    $("#pDays").querySelectorAll("[data-day]").forEach((x) => { const on = x === c; x.setAttribute("aria-checked", on); });
    post.day = c.dataset.day; post.touched = true; drawTimes();
  });
  const drawPartnerStepper = () => {
    const opts = post.focus === TEST_DAY ? [2, 4, 8, 12] : [1, 2, 3, 4];
    $("#pPartners").innerHTML = opts.map((n) => `<button type="button" role="radio" data-n="${n}" aria-checked="false" aria-label="${n} partner${n > 1 ? "s" : ""}">${n}</button>`).join("");
    if (!opts.includes(post.partners)) post.partners = opts.reduce((a, b) => (Math.abs(b - post.partners) < Math.abs(a - post.partners) ? b : a));
  };
  drawPartnerStepper();
  const setPartners = (n) => { post.partners = n; $("#pPartners").querySelectorAll("button").forEach((b) => { const on = +b.dataset.n === n; b.setAttribute("aria-checked", on); }); };
  $("#pPartners").addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) setPartners(+b.dataset.n); });
  $("#pFocus").innerHTML = FOCUS.map((f) => `<button type="button" class="chip" role="radio" data-focus="${esc(f)}" aria-checked="false">${esc(f)}</button>`).join("");
  const setFocus = (f) => {
    post.focus = f; $("#pFocus").querySelectorAll(".chip").forEach((c) => { const on = c.dataset.focus === f; c.setAttribute("aria-checked", on); });
    drawPartnerStepper(); setPartners(post.partners); drawInstant();
    $("#pFocusHint").textContent = f === TEST_DAY ? "A Test Day: weigh everyone in, then record each best single (and the mile) from My sessions once it starts. Another attendee confirms each result, and confirmed results go on the Verified maxes board." : "";
  };
  $("#pFocus").addEventListener("click", (e) => { const c = e.target.closest("[data-focus]"); if (c) setFocus(c.dataset.focus); });
  const noteCount = () => { const n = $("#pNote").value.length; const c = $("#pNoteCount"); c.textContent = `${n}/${LIMITS.note}`; c.classList.toggle("is-over", n > LIMITS.note); };
  $("#pNote").addEventListener("input", noteCount);

  /* "Need a spotter" → Post it to the board with a session already open. One open session at a time is the server's rule, so the
     sheet says you have one (when, where) and offers to turn it into the ask. Nothing changes until that's tapped; then the
     changes are listed, old value struck through, and they only happen when the sheet is saved. */
  const SPOT_NOTE = "Need a spotter now.";
  const soonest = () => { drawDays(ymdIn(new Date(), post.tz)); drawTimes(-1); $("#pTime").selectedIndex = 0; };   // today, the first time the board allows
  let ask = null;                              // { s: the open session, gym: where the ask is, on: filled in and not saved yet }
  function drawAsk() {
    const box = $("#postAsk"); box.hidden = !ask; if (!ask) return;
    const s = ask.s; let html;
    if (!ask.on) {
      html = `<p><b>You already have an open session</b><span class="small">${esc(when(s))} · ${esc(s.gym)}</span></p>
        <div class="ask-acts"><button type="button" class="btn btn-secondary btn-sm" data-ask="swap">Make it my spotter ask</button><button type="button" class="link-btn" data-ask="keep">Keep it as it is</button></div>`;
    } else {
      const gym = post.place ? post.place.gym : "", note = $("#pNote").value.trim(), min = Number($("#pTime").value);
      const rows = [
        (post.day !== s.date || min !== s.start_min) && ["Starts", whenLabel(post.day, min, new Date(), post.tz, viewerTz), when(s)],
        gym !== s.gym && ["Gym", gym || "None", s.gym],
        note !== (s.note || "") && ["Note", note || "None", s.note || "None"],
      ].filter(Boolean);
      html = `<p><b>${rows.length ? "Spotter ask · not saved yet" : "Nothing to change"}</b><span class="small">${rows.length ? "Save changes to confirm." : "Your session already says this."}</span></p>
        ${rows.length ? `<dl class="ask-list">${rows.map(([k, now, was]) => `<div><dt>${k}</dt><dd><b>${esc(now)}</b> <s><span class="sr-only">was </span>${esc(was)}</s></dd></div>`).join("")}</dl>` : ""}
        <div class="ask-acts"><button type="button" class="link-btn" data-ask="undo">Undo</button></div>`;
    }
    if (html !== ask.html) box.innerHTML = ask.html = html;   // typing in the form re-lists the changes without redrawing an unchanged box
  }
  $("#postAsk").addEventListener("click", (e) => {
    const act = e.target.closest("[data-ask]")?.dataset.ask; if (!act || !ask) return;
    const s = ask.s;
    if (act === "keep") { closeSheet("postSheet"); return toast("No changes. Your session stays as it is."); }
    ask.on = act === "swap";
    if (ask.on) {
      if (ask.gym && ask.gym.gym) setPostGym(spotPlace(ask.gym));
      soonest(); if (!$("#pTime").value) { drawDays(s.date); drawTimes(s.start_min); }   // no times left today: the day and time stay
      $("#pNote").value = SPOT_NOTE;
    } else { setPostGym(sessionPlace(s)); drawDays(s.date); drawTimes(s.start_min); $("#pNote").value = s.note || ""; }
    noteCount(); drawAsk();
    $("#postAsk [data-ask]").focus();
  });
  for (const ev of ["input", "click"]) $("#postForm").addEventListener(ev, () => { if (ask && ask.on) drawAsk(); });

  function openPost(s, opts = {}) {
    if (!signedIn()) return openSignin("Sign in to post a session.", () => openPost(s, opts));
    let mine = null;                           // asked for a new session with one open already: the sheet edits that one, and says so
    if (!s) { mine = upcoming(state.sessions).find((x) => x.mine) || null; s = mine || undefined; }
    ask = mine && opts.spotNow ? { s: mine, gym: opts.spotNow, on: false } : null;
    state.editing = s ? s.id : null;
    $("#postTitle").textContent = s ? "Edit your session" : "Post a session";
    $("#postSubmit").textContent = s ? "Save changes" : "Post session";
    post.tz = (s && s.tz) || viewerTz;
    post.own = s ? { date: s.date, start_min: s.start_min } : null;
    const lead = mine && !ask ? "You have one open session. Edit it here, or delete it to post a new one." : "";
    // someone locked in: the time and place are fixed (canMove, the server's locked_in), so their controls are off
    const locked = s ? (s.partners || []).map((x) => x.name) : [];
    post.fixed = locked.length > 0 && !canMove(locked.length);
    // once anyone has asked, who it's for and Test Day stay as they are (the server's frozen), so those choices are off too
    post.frozen = !!s && locked.length + (s.requests || 0) > 0;
    post.wasTestDay = !!s && s.focus === TEST_DAY;
    const waiting = s && !post.fixed && s.requests > 0 ? `${s.requests === 1 ? "Someone is" : `${s.requests} people are`} waiting. A new time or place closes their requests, and they're told. Who it's for stays as it is.` : "";
    $("#postIntro").textContent = s
      ? [lead, waiting || (lead || post.fixed ? "" : "Change anything until it starts."), zoneOf(s) ? `Day and time are the gym's clock (${zoneOf(s)}).` : ""].filter(Boolean).join(" ")
      : "One open session at a time. You can edit or delete it until it starts.";
    $("#pFixed").textContent = post.fixed ? `Locked in with ${andList(locked)}, so the time, place and who it's for are fixed.` : "";
    $("#pFixed").hidden = !post.fixed;
    postLevel.set(s ? s.level : (state.me && state.me.level) || "");
    // a new post starts at the gym Partners is showing, else the gym of my last post: usually no tap at all
    let last = null; try { last = JSON.parse(localStorage.getItem(LAST_POST_KEY)); } catch (_e) { /* none */ }
    setPostGym(s ? sessionPlace(s) : opts.place || viewGym() || (usablePick(last) ? last : null));   // never a demo-era sample gym once live
    gymsReady().then(drawPostGym, () => {});   // the second line ("Anaheim · 2280 E Lincoln Ave") once the list is here
    post.touched = false; post.busy = [];
    drawDays(s ? s.date : opts.day || ymdIn(new Date(), post.tz));   // an empty gym's "Post tomorrow at …" opens on that day
    drawTimes(s ? s.start_min : -1);
    // a new post: the sessions I'm locked into (private ones too, which the board doesn't list) keep the first time off a clash
    if (!s && !opts.spotNow && state.me) api.sessions().then((b) => {
      if (state.editing || post.touched || !$("#postSheet").open) return;
      post.busy = ((b && b.locked) || []).map((x) => Date.parse(x.session && x.session.starts_at)).filter((t) => t > 0);
      if (post.busy.length) drawTimes(-1);
    }, () => {});
    post.partners = s ? s.partners_wanted : 1;
    setFocus(s ? s.focus : "");
    setPartners(s ? s.partners_wanted : post.partners);
    if (!s && opts.testDay) { setFocus(TEST_DAY); setPartners(8); }
    if (!s && opts.spotNow) {                // "Need a spotter" → a session starting as soon as the board allows
      setPostGym(spotPlace(opts.spotNow));
      soonest();
      setPartners(1);
    }
    $("#pNote").value = s ? s.note : !s && opts.spotNow ? SPOT_NOTE : ""; noteCount();
    setOpenTo(s ? s.open_to || "everyone" : "everyone");
    drawStatsHint(); drawAsk();
    fixPlace();
    $("#postError").textContent = "";
    openSheet("postSheet");
  }
  /** The gym, day and time controls are off while someone is locked in (post.fixed); who it's for and a switch to or from
   *  Test Day are off once anyone has asked (post.frozen, the server's frozen): the picked choice stays readable. */
  function fixPlace() {
    const off = !!(state.editing && post.fixed), frozen = !!(state.editing && post.frozen);
    $("#pGym").disabled = off; $("#pTime").disabled = off;
    $("#pDays").querySelectorAll("[data-day]").forEach((c) => { c.disabled = off; });
    $("#pOpenTo").querySelectorAll("[data-open]").forEach((c) => { c.disabled = frozen && c.dataset.open !== post.openTo; });
    $("#pFocus").querySelectorAll("[data-focus]").forEach((c) => { c.disabled = frozen && (c.dataset.focus === TEST_DAY) !== post.wasTestDay; });
    $("#pFixed").hidden = !off;
  }
  $("#postBtn").addEventListener("click", () => openPost());
  $("#postForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { level: postLevel.get(), gym: post.place ? post.place.gym : "", gym_id: post.place ? post.place.gym_id : null, date: post.day, start_min: Number($("#pTime").value), focus: post.focus, partners_wanted: post.partners, note: $("#pNote").value, open_to: post.openTo };
    const btn = $("#postSubmit"); btn.disabled = true; $("#postError").textContent = "";
    try {
      const r = state.editing ? await api.edit(state.editing, body) : await api.post(body);
      if (post.place) try { localStorage.setItem(LAST_POST_KEY, JSON.stringify({ gym: post.place.gym, gym_id: post.place.gym_id })); } catch (_e) { /* fine */ }
      closeSheet("postSheet");
      // no email is promised: there is none yet, and none in the demo (scan #66, SPEC 3.2 post)
      const posted = r && r.session && r.session.instant ? "Posted. The first to tap gets the spot."
        : LIVE ? "Posted. Requests show up in your Sessions tab."
        : r && r.samples ? "Posted. Two sample members will ask to join in a moment."
        : `Posted. Sample members only ask to join at sample gyms: try it at ${SAMPLE_GYMS[0].name}.`;
      toast(state.editing ? (ask && ask.on ? "Your session is now your spotter ask." : "Session updated.") : posted);
      await load();
    } catch (err) { $("#postError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ sign in ════════════
     Live: "Email me a code" sends one email with a 6-digit code and a link. The code is typed here, so sign-in finishes
     inside the installed iPhone app (which can't open the link: Mail opens Safari, which has its own storage, scan #1);
     the link still works on a computer. Demo: signs straight in.
     openSignin(why, next): what was tapped before signing in is offered back once signed in (scan #114, GC-E13).
     next = a function (log, comment, message, report, post reopen their sheet) or { join: id }: Spot me becomes a
     confirm on that row, kept across the link's reload, dropped after 30 minutes, and never sent by itself. */
  const THEN_KEY = "spotme_then", THEN_MS = 30 * 60e3;
  let then = null;
  const signin = { stage: "email", email: "" };
  function signinStage(stage) {
    signin.stage = stage;
    const code = stage === "code";
    $("#sCodeWrap").hidden = !code; $("#sEmailWrap").hidden = code; $("#sNameWrap").hidden = code; $("#signinAgain").hidden = !code;
    $("#sCode").required = code;
    $("#signinSubmit").textContent = code ? "Sign in" : LIVE ? "Email me a code" : "Sign in";
  }
  function openSignin(why, next) {
    then = typeof next === "function" ? next : null;
    try { if (next && next.join) localStorage.setItem(THEN_KEY, JSON.stringify({ join: next.join, at: Date.now() })); else localStorage.removeItem(THEN_KEY); } catch (_e) { /* kept for this page only */ }
    state.thenJoin = next && next.join ? { join: next.join, at: Date.now() } : null;
    $("#signinIntro").textContent = (why ? why + " " : "") + (LIVE ? "We'll email you a 6-digit code. No password." : "Demo: this signs you in straight away, and nothing is emailed.");
    $("#signinError").textContent = ""; $("#signinError").className = "form-error";
    // live, first time on this device: the name is required, so nobody starts out nameless (scan #0)
    const need = nameRequired(), nm = $("#sName");
    nm.required = need; nm.setAttribute("aria-required", String(need)); nm.removeAttribute("aria-invalid");
    $("#sNameHint").textContent = "Your first name and last initial. Never your email." + (need ? " Already a member? Your saved name is kept." : "");
    $("#sCode").value = ""; $("#sCode").removeAttribute("aria-invalid");
    signinStage("email");
    // a code was emailed from here in the last hour (the Home Screen app may have been closed while the member read it): ask for it
    const pend = pendingCode();
    if (pend) codeStage(pend, `Type the code we sent to ${pend}. Or send a new one.`);
    openSheet("signinSheet");
  }
  function codeStage(email, say) {
    signin.email = email;
    signinStage("code");
    const m = $("#signinError"); m.className = "form-ok"; m.textContent = say;
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-signin]")) openSignin(); });
  $("#signinAgain").addEventListener("click", () => { signinStage("email"); $("#signinError").textContent = ""; $("#sEmail").focus(); });
  $("#signinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#signinSubmit"); if (btn.disabled) return; btn.disabled = true;
    try {
      if (signin.stage === "code") { await verifyCode(signin.email, $("#sCode").value); await signedInNow(); return; }
      const r = await signIn($("#sEmail").value, $("#sName").value);
      if (r.sent) {
        const email = $("#sEmail").value.trim();
        codeStage(email, `We sent a code to ${email}. Type it here. On a computer you can tap the link in the email instead.`);
        $("#sCode").focus();
      } else await signedInNow();
    } catch (err) {
      // the auth server says an email just went out: it holds a code, so ask for it
      if (err.pending) { codeStage(err.pending, `An email was just sent to ${err.pending}. Type its code here.`); $("#sCode").focus(); return; }
      $("#signinError").className = "form-error"; $("#signinError").textContent = err.reason || err.message;
      if (err.field === "name") { $("#sName").setAttribute("aria-invalid", "true"); $("#sName").focus(); }
      if (signin.stage === "code") { $("#sCode").setAttribute("aria-invalid", "true"); $("#sCode").focus(); }
    }
    finally { btn.disabled = false; }
  });
  /** Signed in (demo, the code, or the link at boot): redraw everything for this member, then offer back what was tapped. */
  async function signedInNow() {
    const next = then; then = null;
    closeSheet("signinSheet");
    await train.onSignChange(); await load(); route();
    train.afterSignin();
    if (offerJoin()) { toast("Signed in."); return startOnce(); }   // the offered row waits under the first run (GC-E13)
    if (next) { toast("Signed in."); return next(); }
    if (!startOnce()) toast("Signed in.");   // the first run says enough by itself
  }
  /** The first run, once: after sign-in when the account hasn't done or skipped it (SPEC 5.6). */
  function startOnce() { if (!(signedIn() && state.me && state.me.onboarded === false)) return false; firstRun.open(0); return true; }
  /** A Spot me tapped while signed out: the row asks "Join … ?" now that you're in. True when it did. */
  function offerJoin() {
    let t = state.thenJoin;
    try { t = JSON.parse(localStorage.getItem(THEN_KEY)) || t; localStorage.removeItem(THEN_KEY); } catch (_e) { /* the page's copy */ }
    state.thenJoin = null;
    if (!t || !t.join || !signedIn() || !(Date.now() - t.at < THEN_MS && Date.now() >= t.at)) return false;
    const s = byId(t.join);
    if (!s || s.mine || s.joined) { if (!s) toast("That session isn't on the board any more."); return !!s; }
    if (s.partners.length >= s.partners_wanted) { toast("That session filled up while you were signing in."); return true; }
    if (state.me && !canJoinOpenTo(s.open_to, state.me.sex)) return false;
    state.offer = s.id; state.filter = { levels: [], sex: "" }; state.query = ""; state.view = { any: true }; state.when = "any";   // for this page only: the kept gym comes back next visit
    $("#search").value = ""; $("#whenPick").value = "any";
    const shown = upcoming(state.sessions).filter((x) => matches(x, state.filter, "", state.me && state.me.level));
    state.showN = Math.max(PAGE, shown.findIndex((x) => x.id === s.id) + 1);
    if (location.hash !== "#partners") nav("#partners");
    drawChips(); drawBarbell(); drawCards();
    setTimeout(() => { const row = document.querySelector(`#cards [data-id="${CSS.escape(s.id)}"]`); row?.scrollIntoView({ block: "center" }); row?.querySelector("[data-act=offer-send]")?.focus({ preventScroll: true }); }, 80);
    return true;
  }

  /* ════════════ profile + stats ════════════ */
  const profLevel = levelPicker($("#profileLevels"), "prlevel");
  const prof = { sex: "", unit: "kg", touchedLevel: false };
  const sheet = $("#profileSheet");
  const seg = (el, items, get, set) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" role="radio" data-v="${v}" aria-checked="false">${l}</button>`).join("");
    const paint = () => el.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === get(); b.setAttribute("aria-checked", on); });
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { set(b.dataset.v === get() && el.id === "prSex" ? "" : b.dataset.v); paint(); readout(); } });
    return paint;
  };
  const paintSex = seg($("#prSex"), SEXES.map((x) => [x.id, x.name]), () => prof.sex, (v) => { prof.sex = v; paintSexBoards(); });
  /** "Show me on the Women's/Men's boards": off unless chosen (scan #21), and only once Men or Women is picked. */
  function paintSexBoards() {
    const box = $("#prSexBoards"), which = prof.sex === "female" ? "Women's" : prof.sex === "male" ? "Men's" : "Women's/Men's";
    $("#prSexBoardsLabel").textContent = `Show me on the ${which} boards`;
    box.disabled = !prof.sex;
    if (!prof.sex) box.checked = false;
    $("#prSexBoardsHint").textContent = prof.sex
      ? `Off: you're on the Everyone boards only. On: anyone can see you on the ${which} boards.`
      : "Pick Men or Women above first. Off: you're on the Everyone boards only.";
  }
  const paintUnit = seg($("#prUnit"), [["kg", "kg / cm"], ["lb", "lb / ft"]], () => prof.unit, (v) => { const st = readStats(); prof.unit = v; fillStats(st); });

  /** The form → metric stats (blank fields left out). */
  function readStats() {
    const out = { unit: prof.unit };
    sheet.querySelectorAll("[data-stat]").forEach((i) => {
      if (i.value === "") return;
      out[i.dataset.stat] = i.hasAttribute("data-mass") ? round1(toKg(i.value, prof.unit)) : Number(i.value);
    });
    if (prof.unit === "lb") {
      delete out.height_cm;
      const ft = Number($("#st-ft").value || 0), inch = Number($("#st-in").value || 0);
      if (ft || inch) out.height_cm = round1((ft * 12 + inch) * 2.54);
    }
    const mile = parseMile($("#st-mile").value);
    if (mile) out.mile = mile;
    return out;
  }
  /** Metric stats → the form, in the chosen unit. */
  function fillStats(st) {
    sheet.dataset.unit = prof.unit;
    sheet.querySelectorAll("[data-u]").forEach((e) => { e.textContent = prof.unit; });
    sheet.querySelectorAll("[data-stat]").forEach((i) => {
      const v = st[i.dataset.stat];
      i.value = v == null ? "" : i.hasAttribute("data-mass") ? round1(fromKg(v, prof.unit)) : v;
    });
    const totalIn = st.height_cm ? st.height_cm / 2.54 : 0;
    $("#st-ft").value = totalIn ? Math.floor(totalIn / 12) : ""; $("#st-in").value = totalIn ? round1(totalIn % 12) : "";
    $("#st-mile").value = st.mile ? fmtMile(st.mile) : "";
    paintUnit(); readout();
  }
  function readout() {
    const st = { ...readStats(), sex: prof.sex || undefined };
    const a = assess(st);
    const box = $("#prAssess");
    if (!prof.sex) { box.innerHTML = `<p class="assess-empty">Pick Men or Women above: the standards are different for each.</p>`; return; }
    if (!a.rows.length) { box.innerHTML = `<p class="assess-empty">Add your bodyweight and at least one lift, your mile time or your cardio to see where you stand.</p>`; return; }
    const ov = levelById(a.overall);
    box.innerHTML = `<div class="assess-head"><span class="h3">Your level from your stats</span><span class="badge ${ov.id}"><span class="dot ${ov.id}" aria-hidden="true"></span>${ov.name}</span></div>` +
      a.rows.map((r) => { const l = levelById(r.level); return `<div class="assess-row"><span>${esc(r.label)}${r.ratio != null ? ` <span class="muted">· ${r.ratio}× bodyweight</span>` : ""}</span><span class="lv"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>${r.next ? `<span class="sub">Next: ${esc(r.next)}</span>` : `<span class="sub">Top of the scale</span>`}</div>`; }).join("") +
      `<p class="assess-foot">Approximate standards for ${prof.sex === "female" ? "women" : "men"}, scaled to bodyweight. A starting point, not a ranking.${st.body_fat ? ` Body fat ${st.body_fat}%: ${esc(bodyFatLabel(st.body_fat, prof.sex))} on a general fitness chart (not scored).` : ""}</p>`;
    if (!prof.touchedLevel) profLevel.set(a.overall);
  }
  sheet.addEventListener("input", (e) => { if (e.target.closest(".stat-block")) readout(); });
  $("#profileLevels").addEventListener("change", () => { prof.touchedLevel = true; });

  /** opts.nameFirst: a join, request or message was refused for want of a name; the sheet opens on the name row. */
  function openProfile(opts) {
    if (!signedIn()) return openSignin("Sign in to add your stats.", () => openProfile(opts));
    const me = state.me || {}, nameFirst = !!(opts && opts.nameFirst === true);
    $("#prName").value = needsName(me.name) ? "" : me.name;
    const hint = $("#prNameHint");
    hint.textContent = nameFirst ? NAME_FIRST : "Your first name and last initial. Never your email.";
    hint.className = nameFirst ? "form-error" : "hint";
    if (nameFirst) $("#prName").setAttribute("aria-invalid", "true"); else $("#prName").removeAttribute("aria-invalid");
    prof.sex = me.sex || ""; prof.unit = (me.stats && me.stats.unit) || "kg"; prof.touchedLevel = !!me.level;
    paintSex(); fillStats(me.stats || {});
    $("#prSexBoards").checked = me.sex_boards === true; paintSexBoards();
    profLevel.set(me.level || assess({ ...(me.stats || {}), sex: me.sex }).overall || "");
    $("#prContact").value = me.contact || "";
    $("#setEmail").checked = me.email_ok !== false;
    $("#setModRow").hidden = LIVE; $("#setMod").checked = me.role === "moderator";
    $("#profileError").textContent = "";
    firstRun.drawSettings();
    openSheet("profileSheet");
    document.dispatchEvent(new CustomEvent("spotme:profile"));   // Privacy > Blocked (js/train.js)
    if (nameFirst) { $("#prName").scrollIntoView({ block: "center" }); $("#prName").focus(); }
  }
  /** A refusal for want of a name opens the name field in place. True when it did. */
  function askName(err) {
    if (!err || err.reason !== NAME_FIRST) return false;
    openProfile({ nameFirst: true });
    return true;
  }
  $("#levelBtn").addEventListener("click", openProfile);
  $("#acctBtn").addEventListener("click", () => (signedIn() ? openProfile() : openSignin()));
  document.querySelectorAll("[data-post-new]").forEach((b) => b.addEventListener("click", () => openPost()));
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-profile-btn]")) openProfile(); });
  $("#profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("#st-mile").value.trim() && !parseMile($("#st-mile").value)) { $("#profileError").textContent = "Write your mile time like 8:30."; return; }
    try {
      // a member still called "Member" can save stats without a name; once asked for one, a blank is refused
      const typed = $("#prName").value, keep = !typed.trim() && needsName((state.me || {}).name) && $("#prNameHint").className !== "form-error";
      const r = await api.saveProfile({ name: keep ? undefined : typed, level: profLevel.get() || null, stats: { ...readStats(), sex: prof.sex || null }, contact: $("#prContact").value, sex_boards: !!prof.sex && $("#prSexBoards").checked });
      state.me = r.me; closeSheet("profileSheet"); toast("Saved."); await load();
    } catch (err) { $("#profileError").textContent = err.reason || err.message; }
  });
  /* signing out or deleting: the page forgets the member first, then redraws the view it's on (scan #5) */
  const forgetMe = () => { state.me = null; state.offer = ""; state.filter = { levels: [], sex: "" }; state.showN = PAGE; };
  $("#signoutBtn").addEventListener("click", async () => { await signOut(); closeSheet("profileSheet"); forgetMe(); toast("Signed out."); await train.onSignChange(); await load(); route(); });
  $("#setEmail").addEventListener("change", async (e) => {
    try { const r = await api.saveSettings({ email_ok: e.target.checked }); state.me = { ...state.me, ...r.me }; toast(e.target.checked ? "Emails on." : "Emails off. Sign-in links still arrive."); }
    catch (err) { e.target.checked = !e.target.checked; toast(err.reason || err.message); }
  });
  $("#setMod").addEventListener("change", async (e) => {
    try { const r = await api.demoModerator(e.target.checked); state.me = r.me; drawAll(); toast(e.target.checked ? "Moderator view on. Open the queue any time from You." : "Moderator view off."); if (e.target.checked) { closeSheet("profileSheet"); nav("#mod"); } }
    catch (err) { toast(err.reason || err.message); }
  });
  $("#deleteAcct").addEventListener("click", async () => {
    if (!(await confirmBox("Delete your account?", "This removes your profile, stats, workouts, comments, messages and partners for good. Sessions you're hosting are called off and partners are told. This can't be undone.", "Delete my account"))) return;
    try { await api.deleteAccount(); if (LIVE) await signOut(); closeSheet("profileSheet"); forgetMe(); toast("Your account has been deleted."); await train.onSignChange(); await load(); nav("#feed"); route(); }
    catch (err) { toast(err.reason || err.message); }
  });

  /* ════════════ members + connections ════════════ */
  const unitOf = () => (state.me && state.me.stats && state.me.stats.unit) || "kg";
  function statList(m) {
    const st = m.stats || {}, u = unitOf(), out = [];
    const a = assess({ ...st, sex: m.sex });
    const tier = Object.fromEntries(a.rows.map((r) => [r.key, r.level]));
    const mass = (kg) => `${round1(fromKg(kg, u))} ${u}`;
    if (st.height_cm) out.push(["Height", u === "lb" ? `${Math.floor(st.height_cm / 2.54 / 12)}′ ${Math.round((st.height_cm / 2.54) % 12)}″` : `${st.height_cm} cm`]);
    if (st.weight_kg) out.push(["Bodyweight", mass(st.weight_kg)]);
    if (st.body_fat) out.push(["Body fat", `${st.body_fat}%`]);
    for (const k of ["bench", "squat", "deadlift", "curl"]) if (st[k]) out.push([STANDARDS[k].label, mass(st[k]), tier[k]]);
    if (st.mile) out.push(["Mile", fmtMile(st.mile), tier.mile]);
    if (st.cardio) out.push(["Steady cardio", `${st.cardio} min`, tier.cardio]);
    if (!out.length) return `<p class="muted small">No stats added yet.</p>`;
    return `<div class="stat-list">${out.map(([k, v, t]) => `<div><span class="k">${esc(k)}</span><span class="v">${t ? `<span class="dot ${t}" aria-hidden="true"></span>` : ""}${esc(v)}</span></div>`).join("")}</div>`;
  }
  /* the one coral on a profile (GC 5 "One primary action per person", SPEC 5.5), the first row that applies: they asked me
     (Answer their ask · Keep their offer) · locked in together (Message) · I asked (the line, Withdraw) · their board
     session I can join (Spot me, Ask to train another time under it) · we trained together (Keep {name} as a partner) ·
     partners (Ask to train) · they take asks from me (Ask to train) · else nothing, and nothing explained. Partners keep a
     quiet Message and Remove partner. No Connect, no note to a stranger (G7). */
  function askBlock(m) {
    if (!signedIn() || m.connection === "self") return { html: "", coral: false };
    const s = m.session && byId(m.session.id), nm = String(m.name || "Member").replace(/\.$/, "");
    const by = (iso, tz) => { const t = new Date(Date.parse(iso)); return whenLabel(ymdIn(t, tz), minutesIn(t, tz), new Date(), tz, viewerTz); };
    const partner = m.connection === "connected";
    const quiet = partner ? `<div class="pf-quiet">${m.thread === "session" ? "" : `<button type="button" class="link-btn" data-msg="${esc(m.id)}">Message</button>`}<button type="button" class="link-btn pf-remove" data-conn="remove">Remove partner</button></div>` : "";
    const main = (() => {
      if (m.ask && !m.ask.mine) return { coral: true, html: `<button type="button" class="btn btn-brand" data-ask-act="answer" data-ask="${esc(m.ask.id)}">Answer ${esc(nm)}'s ask</button>` };
      if (m.keep === "theirs") return { coral: true, html: `${m.note ? `<p class="quote">“${esc(m.note)}”</p>` : `<p class="small muted">${esc(m.name)} wants to keep you as a partner.</p>`}
        <div class="row pf-acts"><button type="button" class="btn btn-brand" data-conn="accept">Keep</button><button type="button" class="btn btn-secondary" data-conn="decline">Not now</button></div>` };
      if (m.thread === "session") return { coral: true, html: `<button type="button" class="btn btn-brand" data-msg="${esc(m.id)}">Message ${esc(m.name)}</button>` };
      if (m.ask && m.ask.mine) return { coral: false, html: `<div class="ak-wait"><p class="ak-line" data-ask-line>Asked · ${esc(m.ask.focus)} · ${esc(whenLabel(m.ask.date, m.ask.start_min, new Date(), m.ask.tz, viewerTz))} · answer by ${esc(by(m.ask.expires_at, m.ask.tz))}</p><button type="button" class="link-btn" data-ask-act="withdraw" data-ask="${esc(m.ask.id)}">Withdraw</button></div>` };
      if (m.keep === "mine") return { coral: false, html: `<div class="ak-wait"><p class="ak-line" data-keep-line>Offered to keep ${esc(m.name)} as a partner · waiting</p><button type="button" class="link-btn" data-conn="cancel">Withdraw</button></div>` };
      const joinable = s && !s.mine && !s.my && (s.partners || []).length < s.partners_wanted && canJoinOpenTo(s.open_to, state.me && state.me.sex);
      if (joinable) return { coral: true, html: `<div class="card ak-srow" data-id="${esc(s.id)}"><p class="ak-srow-what"><span><b>${esc(s.focus)}</b>&nbsp;· ${esc(when(s))}</span><span class="small muted">${esc(s.gym)}</span></p><button type="button" class="btn btn-brand btn-sm" data-act="join">Spot me</button></div>
        ${m.can_ask ? `<button type="button" class="link-btn ak-other" data-ask-act="new">Ask to train another time</button>` : ""}` };
      if (m.can_keep) return { coral: true, html: `<button type="button" class="btn btn-brand" data-conn="keep">Keep ${esc(m.name)} as a partner</button>
        ${m.can_ask ? `<button type="button" class="link-btn ak-other" data-ask-act="new">Ask to train</button>` : ""}` };
      if (m.can_ask) return { coral: true, html: `<button type="button" class="btn btn-brand" data-ask-act="new">Ask to train</button>` };
      return { coral: false, html: "" };
    })();
    return { coral: main.coral, html: main.html + quiet };
  }
  let memberNow = null;   // the profile on screen (its member), for the ask sheet
  let memberId = null;
  async function openMember(id) {
    const again = memberId === id && $("#memberSheet").open;   // after Connect/Accept: the profile stays until the new one is here
    memberId = id;
    if (!again) { $("#memberName").textContent = "…"; $("#memberBody").innerHTML = ""; $("#memberTrain").innerHTML = ""; }
    const done = skel($("#memberBody"), "member", 1);
    openSheet("memberSheet");
    try {
      const { member: m } = await api.member(id); done();
      memberNow = m;
      const ak = askBlock(m);
      const l = m.level && levelById(m.level);
      $("#memberName").textContent = m.connection === "self" ? "You" : m.name;
      const open = m.connection === "connected" || m.connection === "self";
      const self = m.connection === "self";
      $("#memberBody").innerHTML = `
        ${m.mood ? `<div class="pf-mood">${moodTag(esc, m.mood)}${signedIn() && !self ? `<button type="button" class="link-btn pf-mood-report" data-mood-report>Report</button>` : ""}</div>` : ""}
        <div class="row">${l ? `<span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>` : `<span class="pill">Level not set</span>`}
          ${m.shows_up ? `<button type="button" class="up-btn" aria-expanded="false" aria-controls="memberUpWhy"><span class="pill pill-ok">Shows up</span></button>` : ""}
          ${m.connection === "connected" ? `<span class="pill pill-ok">Partner</span>` : ""}${m.sample ? `<span class="pill">Sample</span>` : ""}</div>
        ${m.shows_up ? `<p class="small muted" id="memberUpWhy" hidden>${esc(SHOWS_UP_WHY)}</p>` : ""}
        ${open ? statList(m) + (m.contact ? `<div class="field-group"><span class="label small-label">Contact</span><p>${esc(m.contact)}</p></div>` : (m.connection === "connected" ? `<p class="small muted">They haven't shared a contact line.</p>` : ""))
          : `<p class="small muted">Stats and contact details are shared only between partners.</p>`}
        ${ak.html}
        ${!signedIn() ? `<button type="button" class="btn btn-primary" data-open-signin>Sign in to train together</button>` : m.connection === "self" ? `<button type="button" class="btn btn-secondary" data-conn="edit">Edit my stats</button>` : ""}
        <div id="memberPhotos"></div>
        ${reviews.memberReviews(m)}`;
      train.memberExtra(id, m);
      portfolio.member(m);
    } catch (err) { done(); $("#memberBody").innerHTML = `<p class="form-error">${esc(err.reason || err.message)}</p>`; }
  }
  $("#memberBody").addEventListener("click", async (e) => {
    // the Shows up pill explains itself on tap (SPEC 5.5)
    if (e.target.closest("[data-mood-report]") && memberNow) return openReportFor([["user", memberNow.id, `${memberNow.name}'s mood`]]);
    const up = e.target.closest(".up-btn");
    if (up) { const why = $("#memberUpWhy"), open = why.hidden; why.hidden = !open; up.setAttribute("aria-expanded", String(open)); return; }
    if (e.target.closest(".ak-srow [data-act=join]")) { await onCardClick(e); if ($("#memberSheet").open && memberId) openMember(memberId); return; }
    const k = e.target.closest("[data-ask-act]");
    if (k) {
      const act = k.dataset.askAct;
      if (act === "new" && memberNow) return askSheet.open({ member: memberNow });
      if (act === "answer") { closeSheet("memberSheet"); nav("#sessions"); for (const ms of [300, 900, 1800]) setTimeout(() => sessions.scrollTo(k.dataset.ask), ms); return; }
      if (act === "withdraw") {
        k.disabled = true;
        try { await api.askWithdraw(k.dataset.ask); toast("Ask withdrawn."); await openMember(memberId); sessions.refresh(); }
        catch (err) { toast(err.reason || err.message); k.disabled = false; }
      }
      return;
    }
    const b = e.target.closest("[data-conn]"); if (!b) return;
    const act = b.dataset.conn;
    if (act === "edit") { closeSheet("memberSheet"); return openProfile(); }
    b.disabled = true;
    const nm = String((memberNow && memberNow.name) || "them");
    try {
      if (act === "keep") { const r = await api.keep(memberId); toast(r && r.now === "accepted" ? `You and ${nm} are partners now.` : `Offered. ${nm} will see it in Sessions.`); }
      if (act === "accept") { await api.respond(memberId, true); toast(`You and ${nm} are partners now.`); }
      if (act === "decline") { await api.respond(memberId, false); toast(`Not now. ${nm} isn't told.`); }
      if (act === "cancel" || act === "remove") { await api.disconnect(memberId); toast(act === "cancel" ? "Offer withdrawn." : "Partner removed."); }
      await openMember(memberId); if (curView() === "sessions") sessions.refresh(); else inbox.kick();
    } catch (err) { if (!askName(err)) toast(err.reason || err.message); b.disabled = false; }
  });

  /* the partners you keep live on Sessions (G7, GC D10); a change elsewhere (a sample keeping back) redraws what shows them */
  document.addEventListener("spotme:connections", () => { if (curView() === "sessions") sessions.refresh(); else inbox.kick(); if ($("#memberSheet").open && memberId) openMember(memberId); });

  /* ════════════ report ════════════ */
  const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
  let reportTargets = [];
  const radio = (el, items, pick) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" class="chip" role="radio" data-v="${esc(v)}" aria-checked="${v === pick}">${esc(l)}</button>`).join("");
    el.onclick = (e) => { const c = e.target.closest("[data-v]"); if (!c) return; el.querySelectorAll(".chip").forEach((x) => { const on = x === c; x.setAttribute("aria-checked", on); }); };
  };
  const radioValue = (el) => (el.querySelector('[aria-checked="true"]') || {}).dataset?.v || "";
  const openReport = (s) => openReportFor([["session", s.id, "This session"], ["user", s.host.id, `The host, ${s.host.name}`]]);
  function openReportFor(targets) {
    reportTargets = targets;
    radio($("#rTarget"), targets.map(([kind, , label], i) => [String(i), label]), "0");
    radio($("#rReason"), REASONS.map((r) => [r, r]), "");
    $("#rText").value = ""; $("#reportError").textContent = "";
    openSheet("reportSheet");
  }
  $("#reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = reportTargets[Number(radioValue($("#rTarget")) || 0)], reason = radioValue($("#rReason"));
    if (!reason) { $("#reportError").textContent = "Pick a reason."; return; }
    try {
      await api.report(t[0], t[1], reason, $("#rText").value);
      closeSheet("reportSheet"); toast(LIVE ? "Thanks. A moderator will look at it." : "Thanks. In the demo, reports stay on this phone.");
    } catch (err) { $("#reportError").textContent = err.reason || err.message; }
  });

  /* ════════════ add to calendar ════════════ */
  let calFor = null;
  const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const icsText = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  function openCal(s) {
    calFor = s;
    const start = new Date(s.starts_at), end = new Date(start.getTime() + 90 * 60000);
    const title = `Spot Me: ${s.focus} (${levelById(s.level).name})`;
    const details = `Hosted by ${s.host.name}. ${s.note || ""}`.trim();
    $("#calWhat").textContent = `${title} · ${when(s)} · ${s.gym}`;
    $("#calGoogle").href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      `&text=${encodeURIComponent(title)}&dates=${utc(start)}/${utc(end)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(s.gym)}`;
    openSheet("calSheet");
  }
  $("#calIcs").addEventListener("click", () => {
    const s = calFor; if (!s) return;
    const start = new Date(s.starts_at), end = new Date(start.getTime() + 90 * 60000);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spot Me//EN", "BEGIN:VEVENT", `UID:${s.id}@spotme`, `DTSTAMP:${utc(new Date())}`,
      `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${icsText(`Spot Me: ${s.focus}`)}`, `LOCATION:${icsText(s.gym)}`,
      `DESCRIPTION:${icsText(`Hosted by ${s.host.name}. ${s.note || ""}`)}`, "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Lifting session", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "spot-me-session.ics"; document.body.append(a); a.click(); a.remove();
    toast("Calendar file downloaded. Open it to add the session.");
  });
  /* The private calendar link is shown once, when it's made (only its hash is kept). Making another one breaks the
     calendar already subscribed to it (scan #55), so after the first it's "Replace", behind a confirm. */
  function drawFeedBox() {
    const has = !!(state.me && state.me.feed);
    $("#feedBtn").textContent = has ? "Replace my feed link (the old one stops working)" : "Create my feed link";
    $("#feedBtn").dataset.replace = has ? "1" : "";
  }
  $("#feedBtn").addEventListener("click", async () => {
    const replace = !!$("#feedBtn").dataset.replace;
    if (replace && !(await confirmBox("Replace your feed link?", "The link your calendar uses now stops working. You'll add the new one to your calendar again.", "Replace link"))) return;
    if ($("#feedBtn").disabled) return;
    $("#feedBtn").disabled = true;   // one link per tap: a second tap mid-call would make a link that's already dead (scan #55)
    try {
      const r = replace ? await api.calendarReset() : await api.calendarLink();
      if (state.me) state.me.feed = true;
      drawFeedBox();
      $("#feedUrl").textContent = r.url; $("#feedUrl").hidden = !r.url;
      $("#feedNote").textContent = r.url
        ? "Copy it now: it's shown only this once. Keep it private: anyone with it can see your sessions. In Google Calendar: Other calendars → From URL."
        : "Demo: no real link is made here. Once Spot Me is connected, your private link shows here once, to copy into your calendar.";
      $("#feedNote").hidden = false;
      if (r.url) try { await navigator.clipboard.writeText(r.url); toast("Feed link copied."); } catch (_e) { /* shown on the page */ }
    } catch (err) { toast(err.reason || err.message); }
    finally { $("#feedBtn").disabled = false; }
  });

  /* ════════════ views (#board / #mine) ════════════ */
  const VIEWS = ["feed", "partners", "sessions", "you", "mod"];
  const ALIAS = { board: "partners", people: "sessions", mine: "sessions", progress: "you", home: "feed" };   // older links keep working
  /* #partners?gym=g00ip (or ?gym=tx:garage%20on%205th%20anaheim): a link to a gym's view. The hash is split at "?" before
     VIEWS is matched; the gym becomes the viewed gym (kept on this phone, never sent), so a reload keeps it. An id the list
     doesn't know is ignored. */
  /* A "tx:" link's label: the text a member typed for that key (a session on the board, or a typed gym), else "". */
  function txLabel(key, g, ix) {
    const s = upcoming(state.sessions).find((x) => x.gym_key === key);
    return s ? s.gym : (state.typed || []).find((t) => g.keyOf(t, ix) === key) || "";
  }
  function gymFromLink(q) {
    const v = new URLSearchParams(q).get("gym");
    if (!v || v === linkOf(viewGym())) return;   // already showing it: a later route() doesn't undo a pick
    if (v.startsWith("tx:")) {
      // anyone can write a link: its words go through the same rule as typed gym text (60 characters, no contact details,
      // no street, no sample or chain name), and the key is built from them the way the server builds it, so a link that
      // differs only in case or spacing is the same gym. The label is a member's own text for that key when there is one.
      const words = v.slice(3);
      gymsReady().then(({ g, ix }) => {
        if (!g.typedKey(words)) return;
        const key = "tx:" + g.typedKey(words), known = txLabel(key, g, ix);
        if (known) return setView({ gym: known, gym_id: null, key });
        const c = g.checkGymText(words, ix);
        if (!c.ok) return;
        setView({ gym: c.value.gym, gym_id: c.value.gym_id || null, key: c.value.gym_key });
      }, () => {});
      return;
    }
    const sample = !LIVE && SAMPLE_GYMS.find((g) => g.id === v);
    if (sample) return setView({ gym: sample.label, gym_id: sample.id, key: "id:" + sample.id });
    if (!/^g[0-9a-z]{4}$/.test(v)) return;
    gymsReady().then(({ ix }) => { const g = ix.all.get(v); if (g) setView({ gym: g.label, gym_id: g.id, key: "id:" + g.id }); }, () => {});
  }
  /* A viewed "tx:" gym opened from a link before the board came: once it has, the label is a member's own text for it. */
  function relabelView() {
    const v = state.view, d = gymsNow();
    if (!v || v.any || v.gym_id || !String(v.key || "").startsWith("tx:") || !d) return;
    const known = txLabel(v.key, d.g, d.ix);
    if (known && known !== v.gym) { state.view = { ...v, gym: known }; try { localStorage.setItem(VIEW_KEY, JSON.stringify(state.view)); } catch (_e) { /* this page only */ } }
  }
  function route() {
    let h = location.hash.slice(1);
    const qi = h.indexOf("?");
    if (qi >= 0) {   // a link to the gym already shown is skipped, so a later pick isn't undone by the next route()
      const q = h.slice(qi + 1); h = h.slice(0, qi);
      if (h === "partners") gymFromLink(q);
    }
    if (ALIAS[h]) {
      const to = ALIAS[h]; history.replaceState(null, "", "#" + to);
      // your people are PARTNERS on Sessions now (G7): scrolled to once Sessions has drawn, a reload included (scan #122)
      if (h === "people") setTimeout(() => sessions.goPartners(), 0);
      h = to;
    }
    const v = VIEWS.includes(h) ? h : "feed";
    document.querySelectorAll("[data-view-panel]").forEach((p) => { p.hidden = p.dataset.viewPanel !== v; });
    document.querySelectorAll(".tabs [data-view], .bottom-nav [data-view]").forEach((a) => { if (a.dataset.view === v || a.dataset.also === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if ((v === "partners" || v === "sessions") && !state.loading && Date.now() - state.loadedAt > STALE_MS) load();   // an app resumed hours later shows today's board (scan #4)
    if (v === "sessions") drawMine();
    else if (prevView === "sessions") sessions.flush();   // a pass inside its 5 seconds is sent as the screen is left
    if (v === "feed") reviews.drawWall();
    if (v === "you" && prevView !== v) portfolio.drawYou();
    if (v === "partners") gymHash();
    train.show(v);
    if (prevView !== v) inbox.viewChanged();   // the poll: 30 s on the Feed, 60 s elsewhere
    nowBar.draw();   // the now-bar: Feed, Partners and You, never Sessions
    if (prevView && prevView !== v) window.scrollTo(0, 0);
    // M7: the bar paints at rest on launch (a deep link switches once, unanimated); only later taps animate
    if (!prevView) requestAnimationFrame(() => requestAnimationFrame(() => $(".bottom-nav").classList.add("bn-ready")));
    prevView = v;
  }
  let prevView = "";
  window.addEventListener("hashchange", route);
  /* B19: tapping the tab you're on takes you back to the top, as on iOS (You while on #mod still goes to You) */
  $(".bottom-nav").addEventListener("click", (e) => {
    const a = e.target.closest("a[data-view]"); if (!a || a.dataset.view !== curView()) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  /* ════════════ the training side (js/train.js) ════════════ */
  const train = initTrain({
    $, esc, initials, toast, skel, openSheet, closeSheet, confirmBox, openSignin, openProfile, askName, openMember, openReportFor, openPost: (s, o) => openPost(s || undefined, o),
    getMe: () => state.me, setMe: (m) => { state.me = m; }, refreshCounts: () => { if (curView() === "sessions") sessions.refresh(); else inbox.kick(); }, nav,
  });
  /* ════════════ partner reviews (js/reviews.js) ════════════ */
  const reviews = initReviews({ $, esc, initials, toast, skel, openSheet, closeSheet, openMember: (id) => openMember(id),
    reviewed: () => { if (curView() === "sessions") sessions.refresh(); } });
  /* ════════════ who's online (js/online.js), on the one poll (js/inbox.js) ════════════ */
  const inbox = initInbox({
    view: () => (location.hash.slice(1).split("?")[0] || "feed"),
    onAnswer: (r, sent) => { online.take(r, sent); portfolio.status(); sessions.counts(r.inbox); if (r.inbox) nowBar.take(r.inbox.bar); else nowBar.draw(); },
    onFail: (n) => online.fail(n),
  });
  const curView = () => (location.hash.slice(1).split("?")[0] || "feed");
  const sessions = initSessions({
    $, esc, initials, toast, skel, confirmBox, nav, live: LIVE, view: curView, openMember: (id) => openMember(id), openCal: (s) => openCal(s),
    openPost: (s) => openPost(s ? byId(s.id) || s : undefined), askName, card: (s) => card(byId(s.id) || s), whenOf: (s) => when(s), reviews, extras: () => drawExtras(), myName: () => (state.me && state.me.name) || "",
    changed: () => load(),
    openAsk: (k) => askSheet.open({ member: { id: k.with.id, name: k.with.name, session: null, place: null }, gym: { gym: k.gym, gym_id: k.gym_id || null }, focus: k.focus, instead_of: k.id }),
    onBoard: (id) => { const s = byId(id); return !!s && upcoming([s]).length > 0; },
    showOnBoard: (id) => { nav("#partners"); setTimeout(() => { const c = document.querySelector(`#cards [data-id="${CSS.escape(id)}"]`); c?.scrollIntoView({ block: "center" }); }, 400); },
  });
  const nowBar = initNowBar({ $, toast, view: curView, nav, scrollTo: (id) => sessions.scrollTo(id), kick: () => inbox.kick() });
  const online = initOnline({
    $, esc, initials, toast, openMember, openSignin, pickGym, inbox, serverNow, getMe: () => state.me, homeOf: () => homeOf(state.me),
    spotPost: (g) => openPost(undefined, { spotNow: g }),
  });

  /* ════════════ gym photos (js/portfolio.js, slice PHOTO): You, the profile, and Add a photo while At the gym ════════════ */
  const portfolio = initPortfolio({ $, esc, toast, openSheet, closeSheet, confirmBox, openReportFor, openSignin, presence: () => online.me(), getMe: () => state.me });

  /* ════════════ how I'm feeling (js/mood.js, slice MOOD): the slim card at the top of the Feed ════════════ */
  const mood = initMood({ $, esc, toast, getMe: () => state.me, setMe: (m) => { state.me = m; },
    redraw: () => { drawAll(); train.refreshAll(); if ($("#memberSheet").open && memberId) openMember(memberId); } });

  /* ════════════ first run and my training settings (js/ask.js) ════════════ */
  const firstRun = initFirstRun({
    $, esc, toast, openSheet, closeSheet, pickGym, gymSub, placeKey, api, getMe: () => state.me, setMe: (m) => { state.me = m; }, homeOf,
    cardPick: () => (state.view && !state.view.any && state.view.gym ? { gym: state.view.gym, gym_id: state.view.gym_id || null, key: state.view.key || placeKey(state.view) } : null),
    changed: () => load(),
    finished: async ({ done, said, gym }) => {
      if (done) { state.sort = "best"; try { localStorage.setItem(SORT_KEY, "best"); } catch (_e) { /* this page only */ } }
      if (gym) { state.view = null; try { localStorage.removeItem(VIEW_KEY); } catch (_e) { /* this page only */ } }   // Partners opens on the gym I just set
      await load();
      if (!done) return;
      if (curView() !== "partners") nav("#partners");
      toast(said || "Set your gym and times any time from Partners.");
    },
  });

  /* ════════════ Ask to train (js/ask.js): from a profile, or Another time on an ask card ════════════ */
  const askSheet = initAskSheet({
    $, esc, toast, openSheet, closeSheet, pickGym, gymSub, api, getMe: () => state.me, homeOf, tz: viewerTz, askName,
    sent: async () => { if ($("#memberSheet").open && memberId) await openMember(memberId); if (curView() === "sessions") sessions.refresh(); },
  });

  /* ════════════ load + boot ════════════ */
  function drawAll() {
    const name = state.me && state.me.name;
    $("#acctBtn").textContent = signedIn() ? (name || "My profile") : "Sign in";
    document.querySelectorAll("[data-mod-tab]").forEach((t) => { t.hidden = !(state.me && state.me.role === "moderator"); });
    $("#levelBtn").textContent = state.me && state.me.level ? `My stats · ${levelById(state.me.level).name}` : "Add my stats";
    const home = homeOf(state.me), yg = $("#youGym");
    yg.hidden = !home; yg.textContent = home ? `Your gym: ${home.gym}` : "";
    const ym = $("#youMood"), myMood = signedIn() && state.me ? state.me.mood : null;
    ym.hidden = !myMood; ym.innerHTML = myMood ? `<span class="sr-only">Feeling: </span>“${esc(myMood)}”` : "";
    mood.draw();
    drawBarbell(); drawChips(); drawCards(); drawMine(); online.refresh(); reviews.drawWall(); portfolio.drawYou(false);
  }
  const STALE_MS = 30000;
  state.loadedAt = 0;
  async function load() {
    state.loadedAt = Date.now();
    const done = [skel($("#cards"), "partner", 3)];
    try {
      const r = await api.board();
      state.sessions = r.sessions || []; state.me = r.me || null; state.typed = r.typed || [];
      relabelView();
    } catch (err) { toast(err.reason || err.message); }
    done.forEach((f) => f());
    state.loading = false;
    drawAll();
    inbox.kick();   // presence for whoever is signed in now (and the counts for a visitor)
  }

  $("#demoBar").hidden = LIVE;
  try { window.halftoneField && window.halftoneField($("#field")); } catch (_e) { /* decoration only */ }
  // the auth server ended the session (a refresh token that was revoked or spent): say so, and show the signed-out page
  onSignedOut((msg) => { forgetMe(); toast(msg); train.onSignChange().then(load).then(route); });
  route(); drawAll();
  const wasIn = signedIn();
  const linkError = await arrive((email) => confirmBox(email ? `Sign in as ${email}?` : "Sign in with this link?",
    wasIn ? "This link signs this device into that account instead of the one you're signed in to." : "This link wasn't asked for on this device. Only use it if you asked for it.", "Sign in"));
  if (linkError) { openSignin(); $("#signinError").textContent = linkError; }
  await load();
  route();
  if (!wasIn && signedIn()) { await train.onSignChange(); route(); offerJoin(); startOnce(); }   // the link landed: offer back the Spot me tapped before, then the first run
  /* the gym list: warm in idle time after the first paint, so the picker opens with it there (it's precached by sw.js) */
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => gymsReady().catch(() => {})), 1500);
  /* the picker's Try again reloaded the page (a failed import() stays failed for the page): open it again as it was */
  const reopen = takeReopen();
  if (reopen && reopen.mode === "post" && signedIn()) { openPost(); choosePostGym(reopen.q || ""); }
  else if (reopen && reopen.mode !== "here") { if (location.hash !== "#partners") nav("#partners"); choosePartnersGym(reopen.q || ""); }
  /* back from the background (an installed app is resumed, not reloaded): fresh data, at most every 30 s (scan #4) */
  const wake = () => { if (document.visibilityState === "visible" && !state.loading && Date.now() - state.loadedAt > STALE_MS) load(); };
  document.addEventListener("visibilitychange", wake);
  addEventListener("pageshow", (e) => { if (e.persisted) wake(); });
  setInterval(() => { drawCards(); }, 60000); // "Today" labels and past sessions roll over without a reload
  /* demo: a sample person answered (locked me in, passed, asked to join my post) or a request ran out: redraw (SPEC 6.1) */
  demoTicker(() => document.dispatchEvent(new CustomEvent("spotme:inbox")));
  document.addEventListener("spotme:inbox", () => { if (!state.loading) load(); });
  // a block or an unblock (G6): the board, the people on it and Sessions are read again
  document.addEventListener("spotme:blocked", () => { load(); if (curView() === "sessions") sessions.refresh(); });
}
