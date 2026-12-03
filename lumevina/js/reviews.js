/* Lumevina — client reviews on the website
 *
 * Evelyn's clients review her on her own website. Only verified clients can:
 * someone with a past visit or a paid order under their email (the server
 * checks it live). Nothing is given for a review (the 10% thank-you it used to
 * carry came off on Dec 2 2026), so a review is just what the client thought.
 * Evelyn doesn't pick which ones show: she can reply, and can hide one only
 * for spam or abuse, never for its rating (dashboard → Reviews). An older
 * review that did earn the thank-you keeps its small disclosure.
 *
 * Google reviews are asked for separately: the after-visit email links to her
 * Google page.
 *
 *   #reviews section   the newest three under the heading, "Write a review" below them
 *                      ("Show all" opens the rest); with none yet, just the line and the button
 *   ?review=1          a link from the after-visit email opens the form
 *   LumevinaReviews.open()
 *
 * DEMO: saved in this browser (lumevina_reviews); verified against this
 * browser's bookings and orders. LIVE: functions/reviews (submit, list) and
 * the public_reviews view.
 */
(function () {
  "use strict";

  var KEY = "lumevina_reviews";
  var section = document.getElementById("reviews");
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var norm = function (e) { return String(e || "").trim().toLowerCase(); };
  var read = function (k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  var account = function () { return window.LumevinaAccount && window.LumevinaAccount.current && window.LumevinaAccount.current(); };
  /* a review that earned the retired thank-you says so, as it always did */
  var DISCLOSE = "Received 10% off a future visit or order for leaving a review";
  var expanded = false;

  /* what this client has had: past visits and paid orders under their email (demo: this browser) */
  var clientHistory = function (email) {
    email = norm(email);
    var SV = window.LUMEVINA_SERVICES, out = [];
    read("lumevina_bookings").forEach(function (b) {
      if (norm(b.email) !== email || b.cancelled) return;   /* a cancelled visit isn't one they've had */
      var d = new Date(b.date + "T00:00:00"); d.setMinutes((b.time || 0) + (b.dur || 60));
      if (d.getTime() > Date.now()) return;
      (b.services || []).forEach(function (id) { var s = SV && SV.get(id); out.push(s ? s.name : id); });
    });
    read("lumevina_orders").forEach(function (o) {
      if (norm(o.email) !== email) return;
      (o.items || []).forEach(function (i) { out.push(i.name); });
    });
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  };

  var shortName = function (n) {
    var p = String(n || "").trim().split(/\s+/);
    return p[0] ? p[0] + (p[1] ? " " + p[1][0].toUpperCase() + "." : "") : "A client";
  };
  var stars = function (n) { var s = ""; for (var i = 1; i <= 5; i++) s += i <= n ? "★" : "☆"; return s; };

  /* ── the list ── */
  var list = [];
  var load = function () {
    if (!LIVE) { list = read(KEY).filter(function (r) { return !r.hidden; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }); paint(); return; }
    fetch(base + "/rest/v1/public_reviews?select=*&order=created_at.desc&limit=60", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        list = rows.map(function (r) { return { name: r.display_name, rating: r.rating, text: r.body, about: r.about, at: r.created_at, rewarded: r.rewarded, reply: r.reply }; });
        paint();
      }, function () { paint(); });
  };
  var paint = function () {
    if (!section) return;
    var sum = section.querySelector(".rv-summary"), ul = section.querySelector(".rv-list"), more = section.querySelector(".rv-more"),
        feat = section.querySelector(".rv-feature"), title = section.querySelector(".rv-title");
    ul.textContent = ""; sum.textContent = ""; feat.textContent = "";
    ul.hidden = true; sum.hidden = true; more.hidden = true; feat.hidden = true;
    /* nothing yet: "How was your experience?", the invitation and the Write a review link are the whole section */
    if (!list.length) { title.innerHTML = "How was your <em>experience?</em>"; return; }
    title.innerHTML = "Client <em>reviews</em>";
    /* an average means something from a handful of reviews on */
    if (list.length >= 5) {
      var avg = list.reduce(function (a, r) { return a + Number(r.rating); }, 0) / list.length;
      sum.append(el("span", "rv-avg", avg.toFixed(1)), el("span", "rv-stars", stars(Math.round(avg))),
        el("span", "rv-count", list.length + " reviews from verified clients"));
      sum.hidden = false;
    }
    var card = function (r, parent, cls) {
      var li = el(cls === "feat" ? "blockquote" : "li", "rv-card" + (cls === "feat" ? " rv-card--feat" : ""));
      li.appendChild(el("p", "rv-card-stars", stars(r.rating))).setAttribute("aria-label", r.rating + " out of 5 stars");
      li.appendChild(el("p", "rv-text", r.text));
      var who = el("p", "rv-who");
      who.append(el("strong", "", shortName(r.name)), document.createTextNode(" · Verified client" + (r.about ? " · " + r.about : "") + " · " +
        new Date(r.at).toLocaleDateString("en-US", { month: "short", year: "numeric" })));
      li.appendChild(who);
      if (r.reply) li.appendChild(el("p", "rv-reply", "My reply: " + r.reply));
      if (r.rewarded) li.appendChild(el("p", "rv-disclose", DISCLOSE));
      parent.appendChild(li);
    };
    /* lead with one short review: the newest 4 or 5 star one that is a sentence or two, else simply the newest */
    var lead = list.filter(function (r) { return Number(r.rating) >= 4 && String(r.text).length <= 260; })[0] || list[0];
    if (!expanded) { card(lead, feat, "feat"); feat.hidden = false; }
    if (list.length > 1) {
      var all = more.querySelector(".rv-all");
      all.textContent = expanded ? "Show fewer" : "Read all reviews \u2192";
      all.setAttribute("aria-expanded", String(expanded));
      more.hidden = false;
    }
    if (expanded) { list.slice(0, 24).forEach(function (r) { card(r, ul); }); ul.hidden = false; }
  };

  /* ── the form ── */
  var open = function () {
    var last = document.activeElement, acct = account();
    var back = el("div", "vf-overlay"), box = el("div", "vf-modal rv-modal");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "rv-title"); box.tabIndex = -1;
    var close = function () { back.remove(); box.remove(); document.removeEventListener("keydown", onKey); if (last && last.focus) last.focus(); };
    var onKey = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    back.addEventListener("click", close);
    var x = el("button", "vf-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
    box.appendChild(x);
    box.appendChild(el("p", "vf-kick", "For my clients"));
    box.appendChild(el("h2", "vf-title", "Write a review")).id = "rv-title";
    box.appendChild(el("p", "vf-intro", "Tell others how your visit or your products went. Your review shows your first name and last initial."));
    var form = el("form", "vf-form"); form.noValidate = true;

    var emailWrap = el("div", "vf-q"), emailIn = el("input");
    emailIn.type = "email"; emailIn.id = "rv-email"; emailIn.autocomplete = "email"; emailIn.value = acct ? acct.email || "" : "";
    var el1 = el("label", "vf-label", "The email you booked or ordered with"); el1.htmlFor = "rv-email";
    emailWrap.append(el1, emailIn);
    if (acct && acct.email) emailWrap.hidden = true;
    var nameWrap = el("div", "vf-q"), nameIn = el("input");
    nameIn.type = "text"; nameIn.id = "rv-name"; nameIn.autocomplete = "name"; nameIn.value = acct ? acct.name || "" : "";
    var nl = el("label", "vf-label", "Your name (shown as first name and last initial)"); nl.htmlFor = "rv-name";
    nameWrap.append(nl, nameIn);

    var rateWrap = el("div", "vf-q"), rating = 0;
    rateWrap.appendChild(el("p", "vf-label", "Your rating"));
    var rg = el("div", "rv-rate"); rg.setAttribute("role", "radiogroup"); rg.setAttribute("aria-label", "Rating, 1 to 5 stars");
    var paintRate = function () { [].forEach.call(rg.children, function (b, i) { b.textContent = i < rating ? "★" : "☆"; b.setAttribute("aria-checked", String(i + 1 === rating)); }); };
    for (var i = 1; i <= 5; i++) (function (n) {
      var b = el("button", "rv-star", "☆"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-label", n + (n === 1 ? " star" : " stars"));
      b.addEventListener("click", function () { rating = n; paintRate(); });
      rg.appendChild(b);
    })(i);
    rateWrap.appendChild(rg);

    var aboutWrap = el("div", "vf-q"), aboutSel = el("select");
    aboutSel.id = "rv-about";
    var al = el("label", "vf-label", "What it was for"); al.htmlFor = "rv-about";
    aboutWrap.append(al, aboutSel);
    var fillAbout = function () {
      var h = clientHistory(emailIn.value), keep = aboutSel.value;
      aboutSel.textContent = "";
      var o0 = el("option", "", h.length ? "Choose one" : "My visit or order"); o0.value = ""; aboutSel.appendChild(o0);
      h.forEach(function (n) { var o = el("option", "", n); o.value = n; aboutSel.appendChild(o); });
      if (keep && h.indexOf(keep) !== -1) aboutSel.value = keep;
    };
    fillAbout();
    emailIn.addEventListener("change", fillAbout);

    var textWrap = el("div", "vf-q"), ta = el("textarea");
    ta.id = "rv-text"; ta.rows = 4; ta.maxLength = 1500;
    var tl = el("label", "vf-label", "Your review"); tl.htmlFor = "rv-text";
    textWrap.append(tl, ta);
    var honest = el("label", "vf-agree"), hc = el("input"); hc.type = "checkbox";
    honest.append(hc, el("span", "", "This is my own honest experience as a client."));

    var msg = el("p", "vf-msg"); msg.setAttribute("role", "status");
    var go = el("button", "btn btn-solid", "Post my review"); go.type = "submit";
    var row = el("div", "vf-actions"); row.appendChild(go);
    form.append(emailWrap, nameWrap, rateWrap, aboutWrap, textWrap, honest, msg, row);
    box.appendChild(form);

    var done = function () {
      box.textContent = "";
      box.appendChild(x);
      box.appendChild(el("h2", "vf-title", "Thank you"));
      box.appendChild(el("p", "vf-intro", "Your review is up. Thank you for taking the time to share it."));
      var ok = el("button", "btn btn-solid", "Done"); ok.type = "button"; ok.addEventListener("click", close); box.appendChild(ok); ok.focus();
      load();
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = norm(emailIn.value), name = nameIn.value.trim(), text = ta.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Add the email you booked or ordered with."; emailWrap.hidden = false; emailIn.focus(); return; }
      if (!name) { msg.textContent = "Add your name."; nameIn.focus(); return; }
      if (!rating) { msg.textContent = "Choose a star rating."; return; }
      if (text.length < 20) { msg.textContent = "Write a little more (a sentence or two)."; ta.focus(); return; }
      if (!hc.checked) { msg.textContent = "Tick the box to confirm it's your own experience."; return; }
      if (!LIVE) {
        if (!clientHistory(email).length) { msg.textContent = "We couldn't find a past visit or order under that email. Reviews are for my clients: use the email you booked or ordered with."; return; }
        var all = read(KEY);
        all.push({ id: "r" + Date.now().toString(36), email: email, name: name, rating: rating, text: text, about: aboutSel.value, at: new Date().toISOString(), rewarded: false, hidden: false, reply: "" });
        try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (x2) { /* private mode */ }
        done();
        return;
      }
      go.disabled = true; msg.textContent = "Posting…";
      var tok = (window.LumevinaAccount && window.LumevinaAccount.token && window.LumevinaAccount.token()) || SHOP.key;
      fetch(base + "/functions/v1/reviews", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + tok },
        body: JSON.stringify({ action: "submit", email: email, name: name, rating: rating, body: text, about: aboutSel.value, token: reviewToken || "" })
      }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
        go.disabled = false;
        if (j && j.ok) { done(); return; }
        msg.textContent = j && j.reason === "not_client" ? "We couldn't find a past visit or order under that email. Use the email you booked or ordered with."
          : j && j.reason === "sign_in" ? "Sign in to My Profile with that email (or use the link in your after-visit email) to post it."
          : j && j.reason === "slow_down" ? "That's a lot of tries in a row. Try again in a few minutes." : "It didn't post. Check your connection and try again.";
      }, function () { go.disabled = false; msg.textContent = "It didn't post. Check your connection and try again."; });
    });
    document.body.append(back, box);
    box.focus();
    (rating ? ta : (emailWrap.hidden ? nameIn : emailIn)).focus();
  };

  window.LumevinaReviews = { open: open, refresh: load };
  if (section) {
    var btn = section.querySelector(".rv-write");
    if (btn) btn.addEventListener("click", open);
    var allBtn = section.querySelector(".rv-all");
    if (allBtn) allBtn.addEventListener("click", function () { expanded = !expanded; paint(); });
    load();
  }
  /* the after-visit email's link: ?review=1 (live: ?review=<booking token> proves who they are) */
  var q = /[?&]review=([0-9a-f]{32}|1)/.exec(location.search), reviewToken = q && q[1] !== "1" ? q[1] : "";
  if (q) {
    try { history.replaceState(null, "", location.pathname + "#reviews"); } catch (e) { /* old browser */ }
    setTimeout(open, 400);
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) load(); });
})();
