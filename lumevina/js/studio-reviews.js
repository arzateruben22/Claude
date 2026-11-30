/* Lumevina — dashboard: Reviews (Clients)
 *
 * What clients wrote on the website, newest first, with each one's rating and
 * what it was for. Evelyn can reply (shown under the review) and can hide one
 * only for spam, abuse or private details: never because of its rating. Hiding
 * a fair low review would break the rules on incentivised reviews (the site
 * gives 10% off for any honest review) and the trust they're for.
 *
 * DEMO: this browser's reviews (lumevina_reviews). LIVE: functions/studio →
 * reviews, review_reply, review_hide.
 */
(function () {
  "use strict";

  var card = document.getElementById("reviews-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = !!(SHOP.supabase && SHOP.key);
  var listEl = card.querySelector(".rvd-list"), sumEl = card.querySelector(".rvd-sum"), msg = card.querySelector(".rvd-msg");
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var stars = function (n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return s; };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var demo = function () { try { return JSON.parse(localStorage.getItem("lumevina_reviews")) || []; } catch (e) { return []; } };
  var demoSave = function (all) { try { localStorage.setItem("lumevina_reviews", JSON.stringify(all)); } catch (e) { /* private mode */ } };

  var rows = [];
  var load = function () {
    if (!LIVE) { rows = demo().slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }); paint(); return; }
    if (!studioKey()) { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Add your studio key (Lumevina Studio, in Settings) to see reviews.")); return; }
    studio({ action: "reviews" }).then(function (j) {
      rows = (j.reviews || []).map(function (r) { return { id: r.id, name: r.display_name, email: r.email, rating: r.rating, text: r.body, about: r.about, at: r.created_at, rewarded: r.rewarded, hidden: r.hidden, hide_reason: r.hide_reason, reply: r.reply }; });
      paint();
    }, function () { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Couldn't load reviews. Check the connection.")); });
  };
  var change = function (r, patch, said) {
    if (!LIVE) {
      var all = demo(), x = all.filter(function (y) { return y.id === r.id; })[0];
      if (x) { Object.keys(patch).forEach(function (k) { x[k] = patch[k]; }); demoSave(all); }
      msg.textContent = said; load(); return;
    }
    studio(patch.reply !== undefined ? { action: "review_reply", id: r.id, reply: patch.reply } : { action: "review_hide", id: r.id, hidden: patch.hidden, reason: patch.hide_reason || "" })
      .then(function () { msg.textContent = said; load(); }, function () { msg.textContent = "Didn't save. Check the connection and try again."; });
  };

  var paint = function () {
    listEl.textContent = "";
    var shown = rows.filter(function (r) { return !r.hidden; });
    if (!rows.length) { sumEl.textContent = "No reviews yet. Clients are invited after each visit, and every honest review gets them 10% off next time."; return; }
    var avg = shown.length ? shown.reduce(function (a, r) { return a + Number(r.rating); }, 0) / shown.length : 0;
    sumEl.textContent = shown.length ? avg.toFixed(1) + " average from " + shown.length + (shown.length === 1 ? " review" : " reviews") + (rows.length > shown.length ? " · " + (rows.length - shown.length) + " hidden" : "") : "All reviews are hidden.";
    rows.forEach(function (r) {
      var li = el("li", "or-order" + (r.hidden ? " rvd-hidden" : ""));
      var head = el("div", "or-head");
      var t = el("div", "or-title");
      t.appendChild(el("strong", "", stars(r.rating) + "  " + (r.name || "A client")));
      t.appendChild(el("span", "", (r.email ? r.email + " · " : "") + (r.about ? r.about + " · " : "") + new Date(r.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + (r.rewarded ? " · got the 10% thank-you" : "")));
      head.appendChild(t);
      if (r.hidden) head.appendChild(el("span", "or-status", "Hidden: " + (r.hide_reason || "")));
      li.appendChild(head);
      li.appendChild(el("p", "rvd-text", r.text));
      var f = el("form", "or-ship");
      var inp = el("input"); inp.type = "text"; inp.placeholder = "Reply (shown under the review)"; inp.value = r.reply || ""; inp.maxLength = 600;
      inp.setAttribute("aria-label", "Reply to " + (r.name || "this review"));
      var save = el("button", "crm-plan-btn", r.reply ? "Update reply" : "Reply"); save.type = "submit";
      f.append(inp, save);
      f.addEventListener("submit", function (e) { e.preventDefault(); change(r, { reply: inp.value.trim() }, inp.value.trim() ? "Reply posted." : "Reply removed."); });
      li.appendChild(f);
      var acts = el("div", "or-acts");
      if (r.hidden) {
        var un = el("button", "crm-plan-btn", "Show it again"); un.type = "button";
        un.addEventListener("click", function () { change(r, { hidden: false, hide_reason: "" }, "It shows on the website again."); });
        acts.appendChild(un);
      } else {
        var sel = el("select"); sel.setAttribute("aria-label", "Reason to hide");
        [["", "Hide only for…"], ["spam", "Spam or not a real client"], ["abuse", "Abusive or hateful"], ["private", "Shares private details"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; sel.appendChild(op); });
        sel.addEventListener("change", function () {
          if (!sel.value) return;
          change(r, { hidden: true, hide_reason: sel.options[sel.selectedIndex].textContent }, "Hidden from the website.");
        });
        acts.appendChild(sel);
      }
      li.appendChild(acts);
      listEl.appendChild(li);
    });
  };

  load();
  window.addEventListener("storage", function (e) { if (e.key === "lumevina_reviews") load(); });
  document.addEventListener("lumevina:studio-key", load);
})();
