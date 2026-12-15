/* Spot Me: the gate on the Locked in card (slice GF; BL GatewayFlow, ported from the 21st.dev original's idea).

   One dotted stream per real person in the session, each leaving its edge level and bending into a plate in the middle that
   shows the countdown, then the check-in ring (60 minutes: 30 before the start to 30 after), then a tick once everyone is
   here. Me on the left; the host or partners on the right, then anyone asking for a seat on my post, then open seats. A
   stream's style is that person's state: requested (faint), locked in (dotted, a slow dot travelling in), running late
   (amber, slower), here (solid green, arrived). No canvas and no frame loop: static SVG paths, and one Web Animation on
   transform/opacity per travelling dot (the compositor's work), paused off screen and in a hidden tab. Reduced motion:
   the streams are drawn still, with no travelling dot.

   The scene is one picture for a screen reader (role="img" with a sentence); the card's title, note and buttons carry
   the same facts as text. */

import { countdown, LOCK } from "./levels.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();
const ms = (t) => (t instanceof Date ? t.getTime() : typeof t === "number" ? t : Date.parse(t));
const MAX_RIGHT = 4;   // the right column shows at most 4 rounds: 3 and a "+N" past that

/**
 * The gate's model from one inbox `locked` entry (the server's inbox() and the demo's, identical): me, the others with
 * their state, and the session's times. `asking`: the requests waiting on this session (a host's answer items), drawn as
 * requested seats; `myName` gives my round its initials. Pure, so the unit tests can read it.
 */
export function gateModel(l, phase, asking = [], myName = "") {
  const s = l.session || {}, people = l.people || [];
  const hostId = s.host && s.host.id;
  const stateOf = (p) => (p.here ? "here" : p.late ? "late" : "locked");
  const others = people.map((p) => ({ id: p.id, name: p.name, state: stateOf(p), late: p.late || null, host: l.role !== "host" && p.id === hostId }));
  const req = l.role === "host" ? asking.map((a) => ({ id: a.from && a.from.id, name: (a.from && a.from.name) || "Member", state: "requested", late: null, host: false })) : [];
  const open = Math.max(0, (Number(s.partners_wanted) || 1) - people.length - req.length);
  let right = [...others, ...req, ...Array.from({ length: open }, () => ({ id: null, name: "Open seat", state: "open", late: null, host: false }))];
  let more = 0;
  if (right.length > MAX_RIGHT) { more = right.length - (MAX_RIGHT - 1); right = right.slice(0, MAX_RIGHT - 1); }
  const T = ms(s.starts_at);
  return {
    id: s.id, phase, starts_at: s.starts_at,
    opens: T - LOCK.checkinBeforeMin * 60000, closes: T + LOCK.checkinAfterMin * 60000,
    me: { name: myName || "You", state: l.me_here ? "here" : l.me_late ? "late" : "locked", late: l.me_late || null },
    right, more,
  };
}

const pad = (n) => String(n).padStart(2, "0");
/**
 * What the plate says at `now`: { count, unit, ring (0..1 across the check-in window), open (check-in open), done
 * (everyone here) }. Short enough for a 64 px plate: "28 min" / "1 h 05" / "2 d 4 h" over "to go"; "now"; "8 min" over "ago".
 */
export function plateOf(m, now = Date.now()) {
  const n = ms(now), T = ms(m.starts_at);
  if (m.phase === "both") return { count: "", unit: "All here", ring: 1, open: true, done: true };
  const open = n >= m.opens && n <= m.closes;
  const ring = open ? Math.min(1, Math.max(0, (n - m.opens) / (m.closes - m.opens))) : 0;
  const mins = (T - n) / 60000;
  if (Math.abs(mins) < 1) return { count: "now", unit: "", ring, open, done: false };
  if (mins < 0) { const a = Math.floor(-mins); return { count: a < 60 ? `${a} min` : `${Math.floor(a / 60)} h`, unit: "ago", ring, open, done: false }; }
  const w = Math.floor(mins), d = Math.floor(w / 1440), h = Math.floor((w % 1440) / 60), mm = w % 60;
  return { count: d >= 1 ? `${d} d ${h} h` : h >= 1 ? `${h} h ${pad(mm)}` : `${mm} min`, unit: "to go", ring, open, done: false };
}

const STATE_WORD = { open: "open seat", requested: "asked to join", locked: "locked in", here: "here" };
const stateWord = (p) => (p.state === "late" ? `running ${p.late} min late` : STATE_WORD[p.state]);
const stateTag = (p) => (p.state === "late" ? `+${p.late} min` : p.state === "open" ? "" : p.state === "requested" ? "Requested" : p.state === "here" ? "Here" : "Locked in");
/** The scene as one sentence for a screen reader: "You: here. Dev P. (host): running 5 min late. Starts in 28 min." */
export function gateLabel(m, now = Date.now()) {
  const who = [`You: ${stateWord(m.me)}`, ...m.right.map((p) => (p.state === "open" ? "An open seat" : `${p.name}${p.host ? " (host)" : ""}: ${stateWord(p)}`))];
  if (m.more) who.push(`and ${m.more} more`);
  const c = countdown(m.starts_at, new Date(ms(now)));
  const when = m.phase === "both" ? "Everyone's here." : c === "now" ? "Starts now." : /^started/.test(c) ? `${c[0].toUpperCase()}${c.slice(1)}.` : `Starts ${c}.`;
  return `${who.join(". ")}. ${when}`;
}

/* ── drawing: every mounted gate is kept here so its dots can pause, and so a card drawn again lets go of the old one ── */
const live = new Set();
let io = null, visHooked = false;
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
function sweep() { for (const g of live) if (!g.el.isConnected) { g.stop(); live.delete(g); } }
function playAll() { for (const g of live) g.play(); }

/** Draws the gate for model `m` into `el` (an empty .gate box on a Locked in card). Safe to call again on the same box. */
export function drawGate(el, m, now = Date.now()) {
  sweep();
  for (const g of live) if (g.el === el) { g.stop(); live.delete(g); }
  const compact = m.right.length + (m.more ? 1 : 0) > 1;
  const rows = m.right.length + (m.more ? 1 : 0);
  const H = compact ? Math.max(80, rows * 36 + 8) : 80;
  const pl = plateOf(m, now);
  const person = (p, side, k) => `<span class="gate-p is-${p.state}${side === "r" && compact ? " is-compact" : ""}" data-side="${side}" data-k="${k}">
      <span class="avatar gate-av${p.state === "open" ? " open-slot" : ""}">${p.state === "open" ? "+" : p.state === "more" ? esc(`+${p.n}`) : esc(initials(p.name))}</span>${side === "r" && compact ? "" : `<span class="gate-nm">${esc(p.you ? "You" : p.name)}</span><span class="gate-st">${esc(stateTag(p))}</span>`}</span>`;
  const right = [...m.right, ...(m.more ? [{ state: "more", n: m.more, name: "" }] : [])];
  el.innerHTML = `<div class="gate-scene" role="img" aria-label="${esc(gateLabel(m, now))}" style="height:${H}px">
      <svg class="gate-lines" aria-hidden="true"></svg>
      ${person({ ...m.me, you: true }, "l", 0)}${right.map((p, k) => person(p, "r", k)).join("")}
      <div class="gate-plate${pl.open ? " is-open" : ""}${pl.done ? " is-done" : ""}" data-starts="${esc(m.starts_at)}">
        <svg class="gate-ring" viewBox="0 0 68 68" aria-hidden="true"><circle cx="34" cy="34" r="32" pathLength="100" stroke-dasharray="${(pl.ring * 100).toFixed(1)} 100"/></svg>
        ${pl.done ? `<svg class="gate-tick" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` : `<span class="gate-count">${esc(pl.count)}</span>`}<span class="gate-unit">${esc(pl.unit)}</span>
      </div>
    </div>`;
  const scene = el.querySelector(".gate-scene"), svg = el.querySelector(".gate-lines");
  const people = [{ ...m.me, side: "l" }, ...right.map((p) => ({ ...p, side: "r" }))];
  const nodes = [...el.querySelectorAll(".gate-p")];
  let anims = [], motes = [], lastW = -1;
  const bez = (t, a, b, c, d) => { const u = 1 - t; return { x: u ** 3 * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t ** 3 * d.x, y: u ** 3 * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t ** 3 * d.y }; };
  function stop() { anims.forEach((a) => a.cancel()); motes.forEach((x) => x.remove()); anims = []; motes = []; }
  function layout() {
    const W = scene.clientWidth;
    if (!W || W === lastW) return;
    lastW = W; stop();
    const cx = W / 2, cy = H / 2, R = 34, still = reduced();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    let d = "";
    const rightN = right.length;
    people.forEach((p, i) => {
      const node = nodes[i], left = p.side === "l", small = !left && compact;
      const k = left ? 0 : i - 1;
      const y = left ? (compact ? cy - 16 : 22) : small ? 18 + k * ((H - 36) / Math.max(1, rightN - 1)) : 22;
      const x = left ? 40 : small ? W - 22 : W - 40;
      node.style.left = `${x}px`; node.style.top = `${y - (small ? 15 : 18)}px`;
      const dir = left ? 1 : -1, x0 = x + dir * (small ? 19 : 22), x3 = cx - dir * (R + 4), span = x3 - x0;
      const P = [{ x: x0, y }, { x: x0 + span * 0.5, y }, { x: x0 + span * 0.8, y: cy }, { x: x3, y: cy }];
      d += `<path class="gate-path is-${p.state}" d="M${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)} C${P[1].x.toFixed(1)} ${P[1].y.toFixed(1)} ${P[2].x.toFixed(1)} ${P[2].y.toFixed(1)} ${P[3].x.toFixed(1)} ${P[3].y.toFixed(1)}"/>`;
      if (still || (p.state !== "locked" && p.state !== "late") || typeof Element === "undefined" || !Element.prototype.animate) return;
      const mote = document.createElement("span");
      mote.className = `gate-mote${p.state === "late" ? " is-late" : ""}`; mote.setAttribute("aria-hidden", "true");
      scene.append(mote); motes.push(mote);
      const N = 20, frames = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, q = bez(t, ...P); return { transform: `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`, opacity: t < 0.08 ? t / 0.08 : t > 0.86 ? (1 - t) / 0.14 : 1, offset: t }; });
      const dur = (p.state === "late" ? 11000 : 6500) + (i % 3) * 900;   // the original: 4.8 to 11 s a trip
      anims.push(mote.animate(frames, { duration: dur, iterations: Infinity, delay: -((i * 0.37) % 1) * dur, easing: "linear" }));
    });
    svg.innerHTML = d;
    g.play();
  }
  const g = {
    el, onScreen: true,
    stop() { stop(); ro && ro.disconnect(); io && io.unobserve(scene); },
    play() { const on = g.onScreen && !(typeof document !== "undefined" && document.hidden); anims.forEach((a) => (on ? a.play() : a.pause())); },
    scene, count: () => anims.length,
  };
  live.add(g);
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(layout) : null;
  if (ro) ro.observe(scene);
  if (typeof IntersectionObserver === "function") {
    io ||= new IntersectionObserver((list) => { for (const en of list) for (const x of live) if (x.scene === en.target) { x.onScreen = en.isIntersecting; x.play(); } });
    io.observe(scene);
  }
  if (!visHooked && typeof document !== "undefined") { visHooked = true; document.addEventListener("visibilitychange", playAll); }
  layout();
}

/** The 30-second tick: every gate under `root` re-reads its plate (count, ring, sentence) from the clock. */
export function tickGates(root, models, now = Date.now()) {
  for (const m of models) {
    const el = root.querySelector(`.gate[data-gate="${CSS.escape(String(m.id))}"]`);
    const plate = el && el.querySelector(".gate-plate"); if (!plate) continue;
    const pl = plateOf(m, now), c = plate.querySelector(".gate-count"), u = plate.querySelector(".gate-unit");
    if (c && c.textContent !== pl.count) c.textContent = pl.count;
    if (u && u.textContent !== pl.unit) u.textContent = pl.unit;
    plate.classList.toggle("is-open", pl.open);
    plate.querySelector(".gate-ring circle")?.setAttribute("stroke-dasharray", `${(pl.ring * 100).toFixed(1)} 100`);
    el.querySelector(".gate-scene")?.setAttribute("aria-label", gateLabel(m, now));
  }
}
