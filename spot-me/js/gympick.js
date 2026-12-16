/* Spot Me: the gym picker (GYMS_CONNECT_SPEC 3, with the owner's decision of 2026-12-14).

   One sheet, #gymSheet, opened on top of whatever is open. It opens on a SHORT list (at most 12 gyms: the demo's sample
   gyms, recent picks, gyms with sessions today, the nearest after Near me, a few chain clubs in your county) and one
   search box finds any of the ~1,300 listed gyms by name, brand, city, street or zip. The full list is never a scroll.

   pickGym({ mode, current }) → Promise<null | { any: true } | { gym, gym_id, key, sub, typed }>
     mode "partners": "Any gym" first; only listed gyms and gyms with open sessions (no "Use what I typed").
     mode "post":     the last row while typing is Use “…” (checked with the server's own rule, checkGymText).
     mode "here":     the same as "post", for "At the gym" and "Need a spotter" (js/online.js): "Where are you training?"
     mode "home":     the same as "post", for my home gym (first run step 1 and the profile sheet, js/ask.js): "Your gym"
     mode "ask":      Ask to train's Where step (GC 3.6, D27): no Use row; the only typed gyms are the ones they train at
                      (opts.theirs: [{ gym, gym_id, key }], their open sessions and visible live gym), shown first.
   Location: asked for only when Near me is tapped, rounded, kept in this module for this page load. Never stored,
   never sent. Everything shown is text (esc). Every message is a line inside the sheet, never the toast. */

import { gymsReady, gymsNow, LIVE, SAMPLE_GYMS } from "./api.js";
import { ymdIn } from "./levels.js";

const RECENT_KEY = "spotme.recentGyms";   // [{ gym, gym_id }], newest first, at most 3: on this phone only
const REOPEN_KEY = "spotme.reopen";       // { mode, q }: Try again reloads the page and comes back to the picker
const SHORT = 12;                          // the short list never shows more gyms than this
const FILLER = new Set(["the", "gym", "fitness", "club", "studio"]);
let origin = null;                         // { lat, lng } from Near me, 3 decimals, this page load only
let located = "";                          // "" | "finding" | "on" | "denied" | "failed"

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const low = (t) => String(t ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const mi = (n) => (n < 10 ? n.toFixed(1) : Math.round(n)) + " mi";

/** A demo sample gym, by its id or its label. Once js/config.js is filled in, this same origin is the live site and still
    holds demo-era picks (recent gyms, the last post's gym): those are dropped, never shown or sent. */
export const isSample = (p) => /^s\d{4}$/.test(String((p && p.gym_id) || "")) || SAMPLE_GYMS.some((g) => g.label === (p && p.gym));
/** A stored pick this site can use: { gym: text, gym_id? }, and no sample gym once live. */
export const usablePick = (p) => !!p && typeof p.gym === "string" && !(LIVE && isSample(p));
export function recentGyms() {
  try { const r = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(r) ? r.filter(usablePick).slice(0, 3) : []; } catch (_e) { return []; }
}
function remember(p) {
  const keep = [{ gym: p.gym, gym_id: p.gym_id || null }, ...recentGyms().filter((x) => (x.gym_id || x.gym) !== (p.gym_id || p.gym))].slice(0, 3);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(keep)); } catch (_e) { /* kept nowhere: fine */ }
}
/** What a picked or stored gym looks like on the .gp-open button's second line. */
export function gymSub(p) {
  if (!p || !p.gym || (LIVE && isSample(p))) return "";
  const sample = SAMPLE_GYMS.find((x) => x.id === p.gym_id);
  if (sample) return "Sample gym · demo only";
  const d = gymsNow(), g = d && p.gym_id && d.ix.all.get(p.gym_id);
  if (g) return [g.city, g.street].filter(Boolean).join(" · ");
  return p.gym_id ? "" : "Not in our list · saved as typed";
}
/** The key a picked place matches sessions by ("id:…" or "tx:…"); "" when it can't be worked out yet. */
export function placeKey(p) {
  if (!p || !p.gym) return "";
  if (p.gym_id) return "id:" + p.gym_id;
  const d = gymsNow();
  return d ? d.g.keyOf(p.gym, d.ix) : "";
}
/** A Try again reload left a picker to reopen: { mode, q } once, else null. */
export function takeReopen() {
  try { const r = JSON.parse(sessionStorage.getItem(REOPEN_KEY)); sessionStorage.removeItem(REOPEN_KEY); return r && r.mode ? r : null; } catch (_e) { return null; }
}

/**
 * Wire the picker once. host: { openSheet(id), board() → { sessions, typed }, home() → my home gym { gym, gym_id } | null }
 * (board.js owns the sheets and the data).
 * Returns pickGym(opts).
 */
export function initGymPick(host) {
  const $ = (s) => document.querySelector(s);
  const d = $("#gymSheet"), input = $("#gpInput"), list = $("#gpList"), status = $("#gpStatus"), msg = $("#gpMsg"), near = $("#gpNear");
  let run = null;              // the open picker: { mode, resolve, opener, rows, active }
  let statusTimer = 0, skelTimer = 0;

  const done = (value) => {
    if (!run) return;
    const r = run; run = null;
    if (value && value.gym) remember(value);
    if (d.open) d.close();
    r.resolve(value || null);
    if (r.opener && r.opener.isConnected) setTimeout(() => r.opener.focus(), 0);
  };
  d.addEventListener("close", () => { if (run) done(null); });
  // Escape with text typed clears it; a second Escape closes (the dialog's own cancel)
  d.addEventListener("cancel", (e) => { if (input.value) { e.preventDefault(); input.value = ""; draw(); } });
  $("#gpCancel").addEventListener("click", () => done(null));

  /* ── rows ── */
  const fromGym = (g, extra = {}) => {
    const place = ` ${low(g.line)} `.includes(` ${low(g.city)} `) ? g.street || g.city : [g.street, g.city].filter(Boolean).join(", ");
    return { gym: g.label, gym_id: g.id, key: "id:" + g.id, name: g.line, sub: place, lat: g.lat, lng: g.lng, ...extra };
  };
  const fromSample = (g, extra = {}) => ({ gym: g.label, gym_id: g.id, key: "id:" + g.id, name: g.name, sub: g.city, tag: "Sample", ...extra });
  const fromTyped = (text, key, extra = {}) => ({ gym: text, gym_id: null, key: key || "", name: text, sub: "Added by members", tag: "typed", typed: true, ...extra });
  const withDist = (r) => (origin && r.lat != null ? { ...r, dist: miles(origin, r) } : r);
  function miles(a, b) {
    const R = Math.PI / 180, x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  /** Gyms with open sessions on the loaded board: { key → { row, today, open } }. */
  function boardGyms(G) {
    const out = new Map(), { sessions = [] } = host.board() || {};
    const now = Date.now();
    for (const s of sessions) {
      if (!s || Date.parse(s.starts_at) <= now) continue;
      const key = s.gym_key || "tx:" + low(s.gym);
      let e = out.get(key);
      if (!e) {
        const g = G && s.gym_id && G.ix.all.get(s.gym_id), sample = SAMPLE_GYMS.find((x) => x.id === s.gym_id);
        const row = sample ? fromSample(sample) : g ? fromGym(g) : fromTyped(s.gym, s.gym_key || "", { sub: "Not in our list" });
        e = { row: { ...row, key }, today: 0, open: 0 }; out.set(key, e);
      }
      e.open++;
      if (s.date === ymdIn(new Date(), s.tz)) e.today++;   // today at the gym
    }
    return out;
  }

  /* the short list: at most SHORT gyms, each gym once, in its first section */
  function shortList(G) {
    const secs = [], seen = new Set(), bg = boardGyms(G);
    let n = 0;
    const add = (head, rows, max) => {
      const keep = [];
      for (const r of rows) {
        if (n >= SHORT || keep.length >= max) break;
        if (seen.has(r.key)) continue;
        seen.add(r.key); n++;
        const b = bg.get(r.key);
        keep.push(b && !r.count ? { ...r, count: b.today ? `${b.today} today` : `${b.open} open` } : r);
      }
      if (keep.length) secs.push({ head, rows: keep });
    };
    if (!LIVE) add("Sample gyms (demo)", SAMPLE_GYMS.map((g) => fromSample(g)), 3);
    const cur = run.current && run.current.gym ? run.current : null;
    const asRow = (p) => {
      if (LIVE && isSample(p)) return null;
      const sample = SAMPLE_GYMS.find((x) => x.id === p.gym_id), g = G && p.gym_id && G.ix.all.get(p.gym_id);
      if (sample) return fromSample(sample);
      if (p.gym_id && !G) return { gym: p.gym, gym_id: p.gym_id, key: "id:" + p.gym_id, name: p.gym, sub: "" };   // the stored label, while the list loads
      if (g) return g.closed ? { ...fromGym(g), tag: "Listed as closed", off: true } : fromGym(g);
      if (p.gym_id) return null;
      return fromTyped(p.gym, placeKey(p), { sub: "Not in our list · saved as typed", tag: "" });
    };
    if (run.mode === "ask" && run.theirs.length) add("Where they train", run.theirs.map((p) => asRow(p)).filter(Boolean).map(withDist), 3);
    const home = host.home ? host.home() : null;   // my home gym first (GYMS_CONNECT_SPEC 3: YOUR GYM)
    if (home && home.gym) add("Your gym", [asRow(home)].filter(Boolean).map(withDist), 1);
    add("Recent", recentGyms().map(asRow).filter(Boolean).map(withDist), 3);
    const busy = [...bg.values()].filter((e) => e.today).sort((a, b) => b.today - a.today);
    add(busy.length ? "Sessions today" : "Open sessions", (busy.length ? busy : [...bg.values()].sort((a, b) => b.open - a.open)).map((e) => withDist(e.row)), 4);
    if (G && origin) add("Nearest to you", G.ix.open.map((g) => ({ g, d: miles(origin, g) })).sort((a, b) => a.d - b.d).slice(0, 12).map((x) => withDist(fromGym(x.g))), 5);
    if (G) {
      // a few chain clubs in your county: checked clubs only (never dataset-only rows), nearest to where you are or train
      const pin = origin || [cur, ...recentGyms()].map((p) => p && p.gym_id && G.ix.all.get(p.gym_id)).find(Boolean) || null;
      const county = pin && (pin.county || G.ix.open.slice().sort((a, b) => miles(pin, a) - miles(pin, b))[0].county);
      if (county) {
        const clubs = G.ix.open.filter((g) => g.verified && g.brand && g.county === county);
        const counts = new Map(); for (const g of clubs) counts.set(g.brand, (counts.get(g.brand) || 0) + 1);
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b]) => b);
        const pick = top.map((b) => clubs.filter((g) => g.brand === b).sort((x, y) => miles(pin, x) - miles(pin, y))[0]);
        add(`Chain clubs in ${county === "OC" ? "Orange" : "Los Angeles"} County`, pick.map((g) => withDist(fromGym(g))), 4);
      }
    }
    return secs;
  }

  /* typed text → sections: samples and gyms with sessions that match, the directory, members' typed gyms, then Use */
  function searched(G, q) {
    const secs = [], words = low(q).split(" ").filter(Boolean);
    const hasAll = (text) => { const ws = low(text).split(" "); return words.every((w) => ws.some((x) => x.startsWith(w))); };
    let res = { rows: [], total: 0, fuzzy: false, zip: "", unknownZip: false, use: low(q).length >= 2 && !/^\d+$/.test(q.trim()) };
    if (!LIVE) { const s = SAMPLE_GYMS.filter((g) => hasAll(g.label)).map((g) => fromSample(g)); if (s.length) secs.push({ head: "Sample gyms (demo)", rows: s }); }
    if (run.mode === "partners") {
      const extra = [...boardGyms(G).values()].filter((e) => e.row.typed && hasAll(e.row.gym)).map((e) => ({ ...e.row, count: `${e.open} open` }));
      if (extra.length) secs.push({ head: "With open sessions", rows: extra });
    }
    if (G) {
      res = G.g.searchGyms(G.ix, q, { origin, recent: recentGyms().map((x) => x.gym_id).filter(Boolean) }, SHORT);
      if (res.rows.length) secs.push({ head: res.zip ? `Near ${res.zip}` : res.fuzzy ? "Closest matches" : "", rows: res.rows.map((g) => withDist(fromGym(g))) });
    }
    if (run.mode === "ask") {
      const mine = run.theirs.filter((p) => !p.gym_id && hasAll(p.gym));
      if (mine.length) secs.push({ head: "Where they train", rows: mine.map((p) => fromTyped(p.gym, p.key || "", { sub: "Not in our list" })) });
    } else if (run.mode !== "partners") {
      const { typed = [] } = host.board() || {};
      const long = words.filter((w) => w.length >= 3 && !FILLER.has(w));
      const mine = long.length ? typed.filter((t) => { const ws = low(t).split(" "); return long.every((w) => ws.some((x) => x.startsWith(w))); }).slice(0, 5) : [];
      if (mine.length) secs.push({ head: "Added by members", rows: mine.map((t) => fromTyped(t, G ? G.g.keyOf(t, G.ix) : "")) });
    }
    return { secs, res };
  }

  /* ── drawing ── */
  function draw() {
    if (!run) return;
    const G = gymsNow(), q = input.value.trim();
    let secs = [], use = null, line = "", alert = "", say = "";
    clearTimeout(skelTimer);
    near.hidden = !!q;
    $("#gpHint").hidden = !!q || !!origin;
    if (run.mode === "partners" && !q) secs.push({ head: "", rows: [{ any: true, key: "any", name: "Any gym", sub: "Every open session" }] });
    if (!q) {
      if (G) secs.push(...shortList(G));
      else secs.push(...shortList(null));
      const total = G ? G.ix.open.length : 0;
      say = located === "on" ? "Sorted by distance. Your location stays on this phone." : G ? `${total.toLocaleString("en-US")} gyms in Los Angeles and Orange County.` : run.failed ? "" : "Loading gyms…";
    } else {
      const s = searched(G, q); secs.push(...s.secs);
      const n = s.secs.reduce((a, x) => a + x.rows.length, 0);
      if (s.res.unknownZip) line = "We don't know that zip. Try a city.";
      if (run.mode === "ask" && s.res.use && !s.res.zip && !n) line = G ? G.g.GYM_TEXT.ask : "Pick a gym from the list.";
      else if (run.mode !== "partners" && run.mode !== "ask" && s.res.use && !s.res.zip) {
        const ok = G ? G.g.checkGymText(q, G.ix) : { ok: true, value: { gym: q.replace(/\s+/g, " "), gym_id: null } };
        if (ok.ok && !ok.value.gym_id) use = { use: true, gym: ok.value.gym, gym_id: null, key: ok.value.gym_key || "", name: `Use “${ok.value.gym}”`, sub: "Not in our list. Saved the way you typed it.", typed: true };
        else if (!ok.ok && (LIVE || ok.reason !== G.g.GYM_TEXT.sample)) alert = ok.reason;   // demo: the sample row above is the answer
      }
      const total = s.res.total + n - s.res.rows.length;
      say = !G && run.failed ? "" : s.res.fuzzy ? "Closest matches" : s.res.zip && !s.res.unknownZip ? `Gyms nearest ${s.res.zip}`
        : !n ? (s.res.unknownZip ? "" : `No gym in our list matches “${q}”. Check the spelling, or try the city.`)
        : total > n ? `${n} of ${total} gyms. Keep typing to narrow it.` : `${n} gym${n === 1 ? "" : "s"}`;
    }
    if (run.failed) line = "The gym list needs a connection the first time. You can still type your gym's name.";
    else if (G && origin && !q) {
      const nearest = Math.min(...G.ix.open.map((g) => miles(origin, g)));
      if (nearest > 50) line = `The list covers Los Angeles and Orange County. The nearest listed gym is ${Math.round(nearest)} mi away. You can still type your gym.`;
    }
    if (located === "denied") line = line || "Location is off for Spot Me. Type a city or a zip instead. You can turn it on in your phone's settings for this site.";
    if (located === "failed") line = line || "Couldn't get your location. Type a city or zip instead.";
    if (G && typeof navigator !== "undefined" && navigator.onLine === false) say = (say ? say + " " : "") + "You're offline. The gym list is saved on this phone.";
    if (use) secs.push({ head: "", rows: [use] });
    if (G && !run.dated) {
      run.dated = true;
      const on = new Date(G.ix.built + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
      $("#gpFoot").textContent = `Gym list updated ${on}. Gym names say where a session is. Spot Me isn't affiliated with any gym. Places: Overture Maps Foundation (CDLA-Permissive-2.0).`;
    }

    run.rows = secs.flatMap((s) => s.rows);
    let i = 0;
    const opt = (r) => {
      const id = `gpo-${i}`, n = i++;
      return `<div role="option" id="${id}" data-i="${n}" class="gp-row${r.use ? " gp-use" : ""}${r.any ? " gp-any" : ""}" aria-selected="${n === run.active}"${r.off ? ' aria-disabled="true"' : ""}>
        <span class="gp-name">${esc(r.name)}${r.tag ? ` <span class="gp-tag">${esc(r.tag)}</span>` : ""}</span>${r.dist != null ? `<span class="gp-dist">${mi(r.dist)}</span>` : r.count ? `<span class="gp-dist">${esc(r.count)}</span>` : ""}
        <span class="gp-sub">${esc(r.sub)}</span></div>`;
    };
    list.innerHTML = secs.map((s) => s.head
      ? `<div role="group" class="gp-sec" aria-label="${esc(s.head)}"><p class="gp-sec-h" aria-hidden="true">${esc(s.head)}</p>${s.rows.map(opt).join("")}</div>`
      : s.rows.map(opt).join("")).join("");
    if (!G && !run.failed && !q) skelTimer = setTimeout(() => { if (run && !gymsNow()) list.insertAdjacentHTML("beforeend", `<div class="skel skel-gym" aria-hidden="true"><span class="skel-col"><span class="skel-bar" style="width:60%"></span><span class="skel-bar" style="width:40%"></span></span></div>`.repeat(3)); }, 300);
    if (run.active >= run.rows.length) run.active = -1;
    input.setAttribute("aria-activedescendant", run.active >= 0 ? `gpo-${run.active}` : "");
    msg.hidden = !(line || alert);
    msg.innerHTML = alert ? `<p class="gp-alert" role="alert">${esc(alert)}</p>` : line ? `<p>${esc(line)}</p>${run.failed ? `<button type="button" class="btn btn-secondary btn-sm" id="gpRetry">Try again</button>` : ""}` : "";
    near.disabled = located === "finding";
    near.textContent = located === "finding" ? "Finding you…" : "Near me";
    near.setAttribute("aria-pressed", String(located === "on"));
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { status.textContent = say; }, q ? 400 : 0);
  }

  function setActive(n) {
    if (!run) return;
    const rows = run.rows.map((r, i) => (r.off ? -1 : i)).filter((i) => i >= 0);
    if (!rows.length) return;
    run.active = n;
    list.querySelectorAll('[role="option"]').forEach((o) => o.setAttribute("aria-selected", String(Number(o.dataset.i) === n)));
    input.setAttribute("aria-activedescendant", n >= 0 ? `gpo-${n}` : "");
    const el = document.getElementById(`gpo-${n}`); if (el) el.scrollIntoView({ block: "nearest" });
  }
  function move(step) {
    const ok = run.rows.map((r, i) => (r.off ? -1 : i)).filter((i) => i >= 0);
    if (!ok.length) return;
    if (step === "home") return setActive(ok[0]);
    if (step === "end") return setActive(ok.at(-1));
    const at = ok.indexOf(run.active);
    setActive(ok[at < 0 ? (step > 0 ? 0 : ok.length - 1) : (at + step + ok.length) % ok.length]);   // wraps
  }
  function choose(i) {
    const r = run && run.rows[i];
    if (!r || r.off) return;
    if (r.any) return done({ any: true });
    done({ gym: r.gym, gym_id: r.gym_id || null, key: r.key || "", sub: r.use || r.typed ? "Not in our list · saved as typed" : r.tag === "Sample" ? "Sample gym · demo only" : gymSub(r), typed: !!(r.use || r.typed) });
  }
  list.addEventListener("click", (e) => { const o = e.target.closest('[role="option"]'); if (o) choose(Number(o.dataset.i)); });
  input.addEventListener("input", () => { run.active = -1; draw(); });
  input.addEventListener("keydown", (e) => {
    if (!run) return;
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Home" && run.active >= 0) { e.preventDefault(); move("home"); }
    else if (e.key === "End" && run.active >= 0) { e.preventDefault(); move("end"); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const first = run.rows.findIndex((r) => !r.off && !r.any);
      choose(run.active >= 0 ? run.active : first >= 0 ? first : run.rows.findIndex((r) => r.use));
    }
  });
  msg.addEventListener("click", (e) => {
    if (!e.target.closest("#gpRetry")) return;
    try { sessionStorage.setItem(REOPEN_KEY, JSON.stringify({ mode: run.mode, q: input.value })); } catch (_e) { /* reloads anyway */ }
    location.reload();
  });
  near.addEventListener("click", () => {
    if (!navigator.geolocation) { located = "failed"; return draw(); }
    located = "finding"; draw();
    navigator.geolocation.getCurrentPosition((p) => {
      origin = { lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 };
      located = "on"; draw();
    }, (err) => { located = err && err.code === 1 ? "denied" : "failed"; draw(); },
    { enableHighAccuracy: false, maximumAge: 600000, timeout: 8000 });
  });

  /** Open the picker. opts: { mode: "partners" | "post" | "here" | "home" | "ask", current: the gym shown now, q: text to start with,
   *  theirs (ask): the gyms they train at }. */
  return function pickGym(opts = {}) {
    if (run) done(null);
    return new Promise((resolve) => {
      run = { mode: ["post", "here", "home", "ask"].includes(opts.mode) ? opts.mode : "partners", current: opts.current || null, theirs: (opts.theirs || []).filter((p) => p && p.gym), resolve, opener: document.activeElement, rows: [], active: -1, failed: false };
      $("#gpTitle").textContent = { post: "Gym for this session", here: "Where are you training?", home: "Your gym", ask: "Where?", partners: "Show sessions at" }[run.mode];
      input.value = opts.q || "";
      if (located === "denied" || located === "failed") located = "";
      draw();
      host.openSheet("gymSheet");
      list.scrollTop = 0;
      // the keyboard comes up for a new visitor; with gyms to show, it waits so they aren't covered
      if (!opts.q && recentGyms().length) $("#gpTitle").focus(); else input.focus();
      const me = run;
      gymsReady().then(() => { if (run === me) draw(); }, () => { if (run === me) { me.failed = true; draw(); } });
    });
  };
}
