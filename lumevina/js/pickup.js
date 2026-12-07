/* Lumevina — "Change pickup time" (Dec 7 2026)
 *
 * The button in a pickup email opens lumevina.com/?pickup=<code>. This shows the order's pickup time, the next
 * available window first (one tap to take it), and every other open window to choose from. Saving it updates the
 * order on Evelyn's side (Studio → Orders) and emails the client the new details (functions/pickup).
 */
(function () {
  "use strict";
  var m = /[?&]pickup=([0-9a-f]{32})/.exec(location.search);
  if (!m) return;
  var token = m[1];
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  if (!/^https:\/\//.test(SHOP.supabase || "") || !SHOP.key) return;
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* old browser */ }

  var api = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/pickup", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
      body: JSON.stringify(Object.assign({ token: token }, body))
    }).then(function (r) { return r.json().then(function (j) { j._ok = r.ok; return j; }); });
  };
  var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  var short = function (s) {
    var d = new Date(s.day + "T12:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " · " + s.start + "–" + s.end;
  };

  var wrap = el("div", "pk"); wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", "Change pickup time");
  var card = el("div", "pk-card"); wrap.appendChild(card);
  var close = function () { wrap.remove(); document.documentElement.classList.remove("pe-open"); };
  var head = el("div", "pk-head");
  head.appendChild(el("h2", "pk-title", "Change pickup time"));
  var x = el("button", "pk-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
  head.appendChild(x); card.appendChild(head);
  var body = el("div", "pk-body"); card.appendChild(body);
  body.appendChild(el("p", "pk-note", "Loading your order…"));
  var show = function () { document.body.appendChild(wrap); document.documentElement.classList.add("pe-open"); x.focus(); };
  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);

  var done = function (j) {
    body.textContent = "";
    body.appendChild(el("p", "pk-ok", "You're all set" + (j.name ? ", " + j.name : "") + "."));
    body.appendChild(el("p", "pk-cur", j.current.when + ", " + j.current.start + "–" + j.current.end));
    body.appendChild(el("p", "pk-note", "We've emailed you the new pickup details, and Evelyn can see the change."));
    var b = el("button", "btn btn-solid pk-btn", "Done"); b.type = "button"; b.addEventListener("click", close); body.appendChild(b);
  };
  var save = function (s, btn, msg) {
    btn.disabled = true; msg.textContent = "Saving…";
    api({ action: "set", day: s.day, window: s.window }).then(function (j) {
      if (j._ok && j.ok) { done(j); return; }
      btn.disabled = false;
      msg.textContent = j.reason === "taken" ? "That time just closed. Pick another one." : j.reason === "done" ? "This order has already been picked up." : "That didn't save. Please try again.";
    }, function () { btn.disabled = false; msg.textContent = "That didn't save. Check your connection and try again."; });
  };

  api({ action: "get" }).then(function (j) {
    body.textContent = "";
    if (!j._ok) { body.appendChild(el("p", "pk-note", "This link has expired or the order wasn't found. If you need help, text 818-312-2627.")); return; }
    body.appendChild(el("p", "pk-ref", "Order " + j.ref));
    if (j.current && j.current.when) {
      body.appendChild(el("p", "pk-k", "Your pickup now"));
      body.appendChild(el("p", "pk-cur", j.current.when + ", " + j.current.start + "–" + j.current.end));
    }
    if (j.done) { body.appendChild(el("p", "pk-note", "This order has already been picked up.")); return; }
    var slots = (j.slots || []).filter(function (s) { return !(j.current && s.day === j.current.day && s.window === j.current.window); });
    if (!slots.length) { body.appendChild(el("p", "pk-note", "No other times are open right now. Text 818-312-2627 and Evelyn will sort it out.")); return; }
    var msg = el("p", "pk-msg"); msg.setAttribute("role", "status");
    body.appendChild(el("p", "pk-k", "Next available"));
    var next = el("div", "pk-next");
    next.appendChild(el("span", "", short(slots[0])));
    var take = el("button", "btn btn-solid pk-btn", "Take this time"); take.type = "button";
    take.addEventListener("click", function () { save(slots[0], take, msg); });
    next.appendChild(take); body.appendChild(next);
    if (slots.length > 1) {
      body.appendChild(el("p", "pk-k", "Or choose another"));
      var sel = el("select", "pk-sel"); sel.setAttribute("aria-label", "Pickup time");
      slots.slice(1).forEach(function (s, i) { var op = el("option", "", short(s)); op.value = String(i + 1); sel.appendChild(op); });
      body.appendChild(sel);
      var other = el("button", "btn btn-ghost pk-btn", "Confirm this time"); other.type = "button";
      other.addEventListener("click", function () { save(slots[Number(sel.value)], other, msg); });
      body.appendChild(other);
    }
    body.appendChild(msg);
    body.appendChild(el("p", "pk-note", "None of these work? Text 818-312-2627."));
  }, function () {
    body.textContent = "";
    body.appendChild(el("p", "pk-note", "Couldn't load your order. Check your connection and refresh."));
  });
})();
