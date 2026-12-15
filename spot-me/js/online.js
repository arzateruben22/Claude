/* Spot Me: who's online right now, at the top of the Feed, and "Show me as".

   Presence comes from one source, picked once at start (presenceKind):
     room    inside the claude.ai artifact viewer: everyone with Spot Me open is a peer in the room. Real, so the copy
             may say people can see you. Names come from the viewer's Claude profile unless set in Spot Me.
     sample  demo mode on the website: a preview with sample members, each labelled Sample. Nobody real sees you.
     none    live mode on the website: no presence yet, so no strip. "At the gym" and "Need a spotter" still work
             through the board (today's open sessions there, a one-tap post).
   A source is { kind, real, connect() → Promise<boolean>, share(presence), onPeers(callback), close() }:
   presence is { n: name, lv: level, st: status, w: gym, mid: member id }; callback(peers) gets everyone but you as
   [{ key, name, level, st, where, mid, sample }]. Supabase Realtime (a channel per gym plus a global one, signed-in
   members only) plugs in as a fourth kind with real: true; the drawing code below doesn't change.
   Everything another page sends is display data: it is set as text (esc), never as markup, and a member id from
   presence only opens that member's public card. */

import { levelById, shortName } from "./levels.js";
import { LIVE, SAMPLE_GYMS } from "./api.js";

export const STATUSES = [
  { id: "online", name: "Online", line: "Online" },
  { id: "gym", name: "At the gym", line: "At the gym now" },
  { id: "spot", name: "Need a spotter", line: "Needs a spotter" },
];
const statusOf = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];
const KEY = "spotme.status";

const SAMPLE = [
  { key: "s-h1", mid: "h1", name: "Maya L.", level: "intermediate", st: "gym", where: SAMPLE_GYMS[1].label },
  { key: "s-h2", mid: "h2", name: "Dev P.", level: "advanced", st: "spot", where: SAMPLE_GYMS[0].label },
  { key: "s-h4", mid: "h4", name: "Rhea K.", level: "elite", st: "online", where: "" },
];

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, n);

/** Which presence source this page uses: the artifact room when there is one, else samples in demo, else none. */
export const presenceKind = ({ room, live }) => (room ? "room" : live ? "none" : "sample");

/** The spotter ask's clock: "expire" (it has ended), "tick" (keep a countdown running) or "off" (no timer: no ask,
    or the page is hidden; an ask that ends while hidden expires the moment the page is visible again). */
export const spotClock = (status, until, now, hidden) => (status !== "spot" ? "off" : until <= now ? "expire" : hidden ? "off" : "tick");

const noSource = (kind) => ({ kind, real: false, connect: async () => true, share() {}, onPeers() {}, close() {} });
function sampleSource() {
  return { ...noSource("sample"), onPeers(cb) { cb(SAMPLE.map((s) => ({ ...s, sample: true }))); } };
}
/* the claude.ai artifact viewer's room; in demo mode the sample members show beside the real peers, as before */
function roomSource(onGone) {
  let room = null, user = null, peers = [], cb = () => {};
  const names = new Map();      // user id → Claude profile name, resolved on this page
  const list = () => {
    const seen = new Set(), out = [];
    for (const p of peers) {
      if (p.kind !== "viewer" || p.isMe) continue;           // your other tabs are still you
      const id = p.by || p.peer;
      if (seen.has(id)) continue;                            // one person, several tabs: show once
      seen.add(id);
      const pr = p.presence || {};
      const lv = levelById(String(pr.lv || "")) ? String(pr.lv) : "";
      out.push({ key: "p-" + id, name: clip(pr.n, 40) || names.get(p.by) || "Someone", level: lv, st: statusOf(String(pr.st || "")).id, where: clip(pr.w, 60), mid: LIVE ? clip(pr.mid, 64) : "", guest: p.guest });
    }
    return LIVE ? out : [...out, ...SAMPLE.map((s) => ({ ...s, sample: true }))];
  };
  return {
    kind: "room", real: true,
    async connect() {
      try { [room, user] = await Promise.all([window.claude.use("room"), window.claude.use("user")]); } catch (_e) { room = null; }
      if (!room) return false;
      room.onPeers((ch) => {
        peers = ch.peers;
        const ids = [...new Set(peers.filter((p) => p.by && !p.isMe && !names.has(p.by)).map((p) => p.by))];
        if (user && ids.length) {
          ids.forEach((id) => names.set(id, ""));
          user.profiles(ids).then((r) => { ids.forEach((id) => names.set(id, (r[id] && r[id].name) || "")); cb(list()); }).catch(() => {});
        }
        cb(list());
      }, () => { room = null; peers = []; onGone(); });
      return true;
    },
    share(presence) { if (room) room.presence(presence).catch(() => {}); },
    onPeers(f) { cb = f; cb(list()); },
    close() { room = null; peers = []; },
  };
}

export function initOnline(ctx) {
  const { $, esc, initials, openMember, toast, getMe } = ctx;
  const getGyms = ctx.getGyms || (() => []), openAt = ctx.openAt || (() => 0);
  const showGym = ctx.showGym || (() => {}), spotPost = ctx.spotPost || (() => {});
  const PIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  let peers = [];
  let status = "online", gym = "", spotUntil = 0;
  try {
    status = statusOf(localStorage.getItem(KEY)).id;
    gym = clip(localStorage.getItem(KEY + ".gym"), 60);
    spotUntil = Number(localStorage.getItem(KEY + ".until")) || 0;
  } catch (_e) { /* private window: default */ }
  const SPOT_MIN = 45;                       // a spotter ask switches itself off after this long
  const save = () => { try { localStorage.setItem(KEY, status); localStorage.setItem(KEY + ".gym", gym); localStorage.setItem(KEY + ".until", String(spotUntil)); } catch (_e) { /* fine */ } };
  if (status === "spot" && spotUntil < Date.now()) status = gym ? "gym" : "online";

  /* ── the presence source: decided once; a room that can't connect (or drops) falls back to the website's case ── */
  const fallback = () => (LIVE ? noSource("none") : sampleSource());
  const hasRoom = !!(window.claude && window.claude.use);
  let src = presenceKind({ room: hasRoom, live: LIVE }) === "room" ? roomSource(() => use(fallback())) : fallback();
  function use(next) {
    if (src !== next) src.close();
    src = next; peers = [];
    src.onPeers((list) => { peers = list; draw(); });
    share(); draw();
  }

  /* ── what this page shares about its viewer ── */
  function myPresence() {
    const me = getMe();
    return { n: me && me.name ? clip(shortName(me.name), 40) : "", lv: (me && me.level) || "", st: status, w: status !== "online" ? gym : "", mid: LIVE && me ? clip(me.id, 64) : "" };
  }
  function share() { src.share(myPresence()); }

  /* ── the strip ── */
  function people() {
    const me = getMe();
    const you = { key: "you", you: true, name: "You", level: (me && me.level) || "", st: status, where: status !== "online" ? gym : "", mid: me ? "me" : "" };
    const order = { spot: 0, gym: 1, online: 2 };
    const real = peers.filter((p) => !p.sample).sort((a, b) => order[a.st] - order[b.st] || a.name.localeCompare(b.name));
    return [you, ...real, ...peers.filter((p) => p.sample)];
  }
  const lineOf = (p) => p.where && p.st === "gym" ? `At ${p.where}` : p.where && p.st === "spot" ? `Spotter at ${p.where}` : p.you ? statusOf(p.st).name : statusOf(p.st).line;

  function draw() {
    const none = src.kind === "none";
    $(".tonight-card .tn-online").hidden = none;
    // with no presence, "Online" means nothing: the first choice is simply no status
    $("#myStatus").querySelectorAll("[data-st]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.st === status));
      b.textContent = none && b.dataset.st === "online" ? "Not now" : statusOf(b.dataset.st).name;
    });
    if (!none) {
      const list = people();
      const others = list.length - 1;
      $("#onlineCount").textContent = !others ? "" : src.real ? `${others} other${others === 1 ? "" : "s"}` : "Preview · samples";
      $("#onlineList").innerHTML = list.map((p) => {
        const line = lineOf(p);
        const lv = p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : "";
        return `<li><button type="button" class="on-person st-${esc(p.st)}${p.you ? " is-you" : ""}" data-online="${esc(p.key)}"><span class="sr-only">${esc(p.name)}, ${esc(line)}${p.sample ? ", sample" : ""}</span>
          <span class="avatar on-av" aria-hidden="true">${esc(initials(p.you ? (getMe() && getMe().name) || "You" : p.name))}${lv}<i class="on-dot" aria-hidden="true"></i></span>
          <span class="on-name" aria-hidden="true">${esc(p.name)}</span>
          <span class="on-line" title="${esc(line)}" aria-hidden="true">${esc(line)}</span>${p.sample ? `<span class="on-sample" aria-hidden="true">Sample</span>` : ""}</button></li>`;
      }).join("");
    }
    const label = $("#myStatusLabel"); if (label) label.textContent = none ? "Right now" : "Show me as";
    drawPanel();
  }

  /* ── what each status does ──
     Online: just visible (only where presence is real). At the gym: say which one; see today's open sessions there,
     and who's there when there's presence. Need a spotter: a 45-minute ask with a one-tap post to the board; shown to
     everyone online only where presence is real. */
  const sameGym = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();
  const tag = (p) => (p.sample ? "sample, " : "");
  function drawPanel() {
    const box = $("#statusPanel"); if (!box) return;
    const kind = src.kind, real = src.real;
    const gyms = getGyms();
    const pickGym = `<label class="picker st-gym-pick">${PIN}<span class="sr-only">Which gym</span>
      <input id="stGym" list="stGyms" placeholder="Which gym?" maxlength="60" value="${esc(gym)}" autocomplete="off"></label>
      <datalist id="stGyms">${gyms.map((g) => `<option value="${esc(g)}">`).join("")}</datalist>`;
    if (status === "online") {
      box.className = "st-panel";
      box.innerHTML = `<p class="small muted">${real ? "People with Spot Me open can see you. Tap <b>At the gym</b> when you get there."
        : kind === "sample" ? "A preview with sample members. Tap <b>At the gym</b> when you get there."
        : "Tap <b>At the gym</b> for today's open sessions there, or <b>Need a spotter</b> to ask on the board."}</p>`;
      return;
    }
    const here = people().filter((p) => !p.you && p.st !== "online" && sameGym(p.where, gym));
    const open = gym ? openAt(gym) : 0;
    const herePeople = here.length ? `<ul class="st-here">${here.map((p) => `<li><button type="button" class="st-who" data-online="${esc(p.key)}"><span class="avatar" aria-hidden="true">${esc(initials(p.name))}</span><span><b>${esc(p.name)}</b> <span class="muted">${tag(p)}${p.st === "spot" ? "needs a spotter too" : "is here"}</span></span></button></li>`).join("")}</ul>` : "";
    if (status === "gym") {
      const who = kind === "none" ? "" : real ? (here.length ? `${here.length} other${here.length === 1 ? "" : "s"} here now` : "Nobody else here on Spot Me yet")
        : here.length ? `${here.length} sample member${here.length === 1 ? "" : "s"} here` : "";
      const sessions = open ? `${open} session${open === 1 ? "" : "s"} ${who ? "today" : "open today"}` : who ? "" : "No open sessions here today";
      box.className = "st-panel is-gym";
      box.innerHTML = `${pickGym}
        ${gym ? `<div class="st-info"><span class="small">${[who, sessions].filter(Boolean).join(" · ")}</span>${open ? `<button type="button" class="link-btn small" data-st-see>See them</button>` : ""}</div>${herePeople}`
          : `<p class="small muted">${real ? "Say which gym so people there can find you." : "Say which gym to see today's open sessions there."}</p>`}`;
      return;
    }
    const mins = Math.max(1, Math.round((spotUntil - Date.now()) / 60000));
    const helpers = people().filter((p) => !p.you && (p.st === "gym" || p.st === "spot") && (!gym || sameGym(p.where, gym)));
    const nearby = kind === "none" ? "" : helpers.length
      ? `<p class="small muted st-sub">${real ? "At" : "Sample members at"} ${gym ? "your gym" : "the gym"}${real ? " now" : ""}</p><ul class="st-here">${helpers.map((p) => `<li><button type="button" class="st-who" data-online="${esc(p.key)}"><span class="avatar" aria-hidden="true">${esc(initials(p.name))}</span><span><b>${esc(p.name)}</b> <span class="muted">${tag(p)}${p.where ? `at ${esc(p.where)}` : "at the gym"}</span></span></button></li>`).join("")}</ul>`
      : `<p class="small muted st-sub">Nobody${gym ? " at this gym" : ""} is showing as at the gym yet. Posting it puts it on the board too.</p>`;
    box.className = "st-panel is-spot";
    box.innerHTML = `<div class="st-ask"><span class="st-pulse" aria-hidden="true"></span><div><b>Asking for a spotter${gym ? ` at ${esc(gym)}` : ""}</b><span class="small muted">${real ? "Everyone online sees it" : "Posting it puts it on the board"} · ends in ${mins} min</span></div></div>
      ${gym ? "" : pickGym}
      ${nearby}
      <div class="st-acts"><button type="button" class="btn btn-brand btn-sm" data-st-post>Post it to the board</button><button type="button" class="btn btn-secondary btn-sm" data-st-done>Got my spot</button></div>`;
  }
  function setStatus(next) {
    status = statusOf(next).id;
    if (status === "spot") spotUntil = Date.now() + SPOT_MIN * 60000;
    save(); share(); draw(); syncClock();
  }
  /* the ask ends by itself and its countdown stays honest; the timer runs only while an ask is up and the page is shown */
  let timer = 0;
  function syncClock() {
    const s = spotClock(status, spotUntil, Date.now(), document.hidden);
    if (s === "expire") { setStatus(gym ? "gym" : "online"); return toast("Your spotter ask ended. Ask again any time."); }
    if (s === "off") { clearInterval(timer); timer = 0; }
    else if (!timer) timer = setInterval(() => { syncClock(); if (status === "spot") drawPanel(); }, 30000);
  }
  document.addEventListener("visibilitychange", () => { syncClock(); if (!document.hidden && status === "spot") drawPanel(); });
  $("#myStatus").innerHTML = STATUSES.map((s) => `<button type="button" data-st="${s.id}" aria-pressed="${s.id === status}">${esc(s.name)}</button>`).join("");
  $("#myStatus").addEventListener("click", (e) => { const b = e.target.closest("[data-st]"); if (b) setStatus(b.dataset.st); });
  $("#statusPanel")?.addEventListener("change", (e) => {
    if (e.target.id !== "stGym") return;
    gym = clip(e.target.value, 60); save(); share(); draw();
  });
  const tapPerson = (key) => {
    const p = people().find((x) => x.key === key); if (!p) return;
    if (p.mid) return openMember(p.mid);
    toast(p.you ? (src.real ? "Pick a status so people know what you're up to." : "Pick a status: this is a preview with sample members.") : `${p.name} · ${statusOf(p.st).line}`);
  };
  $("#statusPanel")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-st-see]")) return showGym(gym);
    if (e.target.closest("[data-st-post]")) return spotPost(gym);
    if (e.target.closest("[data-st-done]")) { setStatus(gym ? "gym" : "online"); return toast("Nice. Have a good session."); }
    const w = e.target.closest("[data-online]"); if (w) tapPerson(w.dataset.online);
  });
  $("#onlineList").addEventListener("click", (e) => { const b = e.target.closest("[data-online]"); if (b) tapPerson(b.dataset.online); });

  use(src);
  if (src.kind === "room") src.connect().then((ok) => { if (!ok) use(fallback()); });
  syncClock();
  return { refresh() { share(); draw(); } };
}
