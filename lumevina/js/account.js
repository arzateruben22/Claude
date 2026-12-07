/* Lumevina — My Profile account panel
   Demo-backed sign-in that gathers everything the site already
   tracks under one roof: Glow Points, upcoming appointments (with
   the 24-hour cancellation rule), and your referral code.

   The sign-in is a MAGIC LINK. Connected (js/site-config.js → shop),
   "Send my sign-in link" asks Supabase to email a one-tap link; it
   comes back to this page with the session, which is kept in this
   browser and refreshed before it runs out (token() hands it to the
   chat, so Ask Lumevina knows who's asking). In the demo it signs
   straight in so the whole flow is testable. Guest booking always
   remains available — signing in is the rewards path, not a gate.

   Signed in, the panel also shows the skin plan Evelyn wrote for the
   client (js/skin-plans.js), when there is one. */

(function () {
  "use strict";

  var STORAGE_KEY = "lumevina_account";
  var BOOKINGS_KEY = "lumevina_bookings";
  var CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;   /* her policy: js/policy.js */

  /* ── Session ── */
  var session = null;

  var load = function () {
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (raw && raw.email) session = raw;
    } catch (err) { /* corrupt storage: stay signed out */ }
  };

  /* a name a person gave us: never their email, nor the part before the @ an older version stood in with */
  var realName = function (n, email) {
    n = String(n || "").trim();
    var stand = String(email || "").toLowerCase().split("@")[0];
    return n && !/@/.test(n) && n.toLowerCase() !== stand ? n : "";
  };
  var firstOf = function (n) { n = String(n || "").trim().split(/\s+/)[0] || ""; return n ? n.charAt(0).toUpperCase() + n.slice(1) : ""; };
  var welcomed = function (email) { try { return !!(JSON.parse(localStorage.getItem("lumevina_welcomed")) || {})[String(email).toLowerCase()]; } catch (e) { return false; } };
  var markWelcomed = function (email) { try { var w = JSON.parse(localStorage.getItem("lumevina_welcomed")) || {}; w[String(email).toLowerCase()] = 1; localStorage.setItem("lumevina_welcomed", JSON.stringify(w)); } catch (e) { /* private mode */ } };

  var save = function () {
    try {
      if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (err) { /* private mode */ }
  };

  /* ── Service names, from the page's own products ── */
  var serviceName = {};
  document.querySelectorAll(".add-to-cart").forEach(function (btn) {
    if (btn.dataset.id && !serviceName[btn.dataset.id]) {
      serviceName[btn.dataset.id] = btn.dataset.name;
    }
  });

  /* ── Bookings ── */
  var loadBookings = function () {
    try { return JSON.parse(localStorage.getItem(BOOKINGS_KEY)) || []; }
    catch (err) { return []; }
  };

  var saveBookings = function (all) {
    try { localStorage.setItem(BOOKINGS_KEY, JSON.stringify(all)); }
    catch (err) { /* private mode */ }
  };

  var bookingStart = function (b) {
    var d = new Date(b.date + "T00:00:00");
    d.setMinutes(b.time);
    return d;
  };

  var fmtTime = function (mins) {
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    var ampm = h >= 12 ? "PM" : "AM";
    var hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ":" + (m < 10 ? "0" + m : m) + " " + ampm;
  };

  /* ── Live sign-in: Supabase Auth's emailed link (no library: four calls) ── */
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var AUTH = /^https:\/\//.test(SHOP.supabase || "") && SHOP.key ? SHOP.supabase.replace(/\/$/, "") + "/auth/v1" : "";
  var AUTH_KEY = "lumevina_auth";          /* { access, refresh, expiresAt } */
  var NAME_KEY = "lumevina_auth_name";     /* the name typed before the link was sent */
  var auth = null, refreshTimer = null;
  var authCall = function (path, body, token) {
    var headers = { apikey: SHOP.key, "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    return fetch(AUTH + path, { method: body ? "POST" : "GET", headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; throw j; } return j; });
      });
  };
  var keepAuth = function (a) {
    auth = a;
    try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) { /* private mode */ }
  };
  var tokensFrom = function (j) {
    return { access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  };
  var scheduleRefresh = function () {
    clearTimeout(refreshTimer);
    if (auth) refreshTimer = setTimeout(refresh, Math.max(5000, auth.expiresAt - Date.now() - 120000));
  };
  var refresh = function () {
    if (!auth || !auth.refresh) return Promise.resolve(null);
    return authCall("/token?grant_type=refresh_token", { refresh_token: auth.refresh }).then(function (j) {
      keepAuth(tokensFrom(j));
      scheduleRefresh();
      return auth;
    }, function (err) {
      /* offline: keep the session and try again later; refused: signed out */
      if (err instanceof TypeError) { refreshTimer = setTimeout(refresh, 60000); return null; }
      endSession();
      return null;
    });
  };
  var endSession = function () {
    keepAuth(null);
    session = null;
    save();
    if (typeof render === "function") render();
    document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
  };
  /* the link lands here: #access_token=…&refresh_token=…&expires_in=… (or #error_description=…) */
  var linkError = "";
  var arrive = function () {
    if (!AUTH || !/access_token=|error_description=/.test(location.hash)) return null;
    var q = {};
    location.hash.slice(1).split("&").forEach(function (kv) {
      var i = kv.indexOf("=");
      if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
    });
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* old browser */ }
    if (!q.access_token) { linkError = /expired/i.test(q.error_description || "") ? "That sign-in link has expired. Send yourself a new one." : "That sign-in link didn't work. Send yourself a new one."; return null; }
    keepAuth(tokensFrom(q));
    return signedIn();
  };
  var signedIn = function () {
    return authCall("/user", null, auth.access).then(function (u) {
      var typed = ""; try { typed = localStorage.getItem(NAME_KEY) || ""; localStorage.removeItem(NAME_KEY); } catch (e) { /* private mode */ }
      var meta = u.user_metadata || {};
      session = { name: realName(meta.name, u.email) || realName(typed, u.email), email: u.email, since: Date.parse(u.created_at) || Date.now() };
      save();
      scheduleRefresh();
      return true;
    }, function () { keepAuth(null); linkError = "That sign-in link didn't work. Send yourself a new one."; return null; });
  };

  /* ── Modal elements ── */
  var overlay = document.querySelector(".account-overlay");
  var modal = document.querySelector(".account-modal");
  if (!overlay || !modal) return;

  var outView = modal.querySelector(".acct-out");
  var inView = modal.querySelector(".acct-in");
  var nameInput = modal.querySelector("#acct-name");
  var emailInput = modal.querySelector("#acct-email");
  var signinBtn = modal.querySelector(".acct-signin");         /* "Create my free profile" (name + email) */
  var linkBtn = modal.querySelector(".acct-link-go");           /* "Email me a sign-in link" (email only) */
  var demoLine = modal.querySelector(".acct-demo");
  if (demoLine) demoLine.hidden = !!AUTH;                       /* the demo sentence is for the demo only */
  var statusEl = modal.querySelector(".acct-status");
  var greetEl = modal.querySelector(".acct-greeting");
  var sinceEl = modal.querySelector(".acct-since");
  var welcomeEl = modal.querySelector(".acct-welcome");
  var avatarEl = modal.querySelector(".acct-avatar"), emailEl = modal.querySelector(".acct-email");
  var helloEl = modal.querySelector(".acct-hello");
  var pointsEl = modal.querySelector(".acct-points");
  var refEl = modal.querySelector(".acct-ref-code");
  modal.querySelector(".acct-share").addEventListener("click", function () {
    if (window.LumevinaRewards) window.LumevinaRewards.share(modal.querySelector(".acct-share-status"));
  });
  var listEl = modal.querySelector(".acct-bookings");

  var rw = function () { return window.LumevinaRewards; };

  /* ── Notice pop-up (shared: policy blocks, reschedule confirmations) ── */
  var noticeOverlay = document.querySelector(".notice-overlay");
  var noticeModal = document.querySelector(".notice-modal");
  var noticeReturn = null;
  var notice = function (title, body) {
    if (!noticeModal) { window.alert(title + "\n\n" + body); return; }
    noticeReturn = document.activeElement;
    noticeModal.querySelector("#notice-title").textContent = title;
    noticeModal.querySelector(".notice-body").textContent = body;
    noticeModal.setAttribute("aria-hidden", "false");
    noticeOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    noticeModal.querySelector(".notice-ok").focus();
  };
  var closeNotice = function () {
    if (!noticeModal) return;
    noticeModal.setAttribute("aria-hidden", "true");
    noticeOverlay.hidden = true;
    var mm = document.getElementById("mobile-menu");
    var anyOpen = document.querySelector(
      ".account-modal[aria-hidden='false'], .booking-modal[aria-hidden='false']");
    document.body.style.overflow = ((mm && !mm.hidden) || anyOpen) ? "hidden" : "";
    if (noticeReturn) noticeReturn.focus();
  };
  if (noticeModal) {
    noticeModal.querySelector(".notice-ok").addEventListener("click", closeNotice);
    noticeOverlay.addEventListener("click", closeNotice);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && noticeModal.getAttribute("aria-hidden") === "false") closeNotice();
    });
  }
  window.LumevinaNotice = { show: notice };

  /* live points arrive after the panel opens (js/rewards.js → functions/rewards) */
  document.addEventListener("lumevina:points-changed", function () {
    if (!session || !rw()) return;
    pointsEl.textContent = String(rw().points());
    refEl.textContent = rw().refCode();
  });

  /* re-render the account's bookings when one is moved elsewhere */
  document.addEventListener("lumevina:booking-changed", function () {
    if (session && modal.getAttribute("aria-hidden") === "false") renderBookings();
  });

  /* live (v3): their appointments from the server, each with its own Change or cancel */
  var acctToken = function () { return window.LumevinaAccount && window.LumevinaAccount.token ? window.LumevinaAccount.token() : ""; };
  var liveBookings = function () {
    var B = window.LumevinaBooking;
    return !!(B && B.live && acctToken() && window.LumevinaManage);
  };
  var renderLiveBookings = function () {
    listEl.innerHTML = '<li class="acct-none">Finding your appointments…</li>';
    fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/book", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + acctToken() },
      body: JSON.stringify({ action: "mine" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      listEl.textContent = "";
      var today = new Date().toISOString().slice(0, 10);
      var up = (j.bookings || []).filter(function (b) { return b.status === "held" && b.date >= today; });
      if (j.credit_cents) {
        var cr = document.createElement("li");
        cr.className = "acct-none";
        cr.textContent = "$" + (j.credit_cents / 100) + " deposit carried over: it comes off your next booking this month.";
        listEl.appendChild(cr);
      }
      if (!up.length) {
        var none = document.createElement("li");
        none.className = "acct-none";
        none.textContent = "No upcoming appointments — the calendar is a tap away.";
        listEl.appendChild(none);
        return;
      }
      up.forEach(function (b) {
        var li = document.createElement("li");
        li.className = "acct-booking";
        li.innerHTML = '<span class="acct-bk-when"></span><span class="acct-bk-what"></span><span class="acct-bk-meta"></span><div class="acct-bk-actions"><button type="button" class="acct-bk-cancel">Change or cancel</button></div>';
        li.querySelector(".acct-bk-when").textContent = b.when;
        li.querySelector(".acct-bk-what").textContent = b.names;
        li.querySelector(".acct-bk-meta").textContent = b.member ? "Membership facial" : b.paid_cents ? "Deposit $" + (b.paid_cents / 100) + " paid" : (b.card ? "Held by " + b.card : "Booked");
        li.querySelector("button").addEventListener("click", function () { window.LumevinaManage.open(b.token); });
        listEl.appendChild(li);
      });
    }, function () { listEl.innerHTML = '<li class="acct-none">Couldn\u2019t load your appointments. Check your connection.</li>'; });
  };

  /* ── Rendering ── */
  var renderBookings = function () {
    if (liveBookings()) { renderLiveBookings(); return; }
    listEl.textContent = "";
    var now = Date.now();
    var upcoming = loadBookings()
      .map(function (b, i) { return { b: b, i: i, start: bookingStart(b) }; })
      .filter(function (x) { return !x.b.cancelled && x.start.getTime() + x.b.dur * 60000 > now; })
      .sort(function (a, c) { return a.start - c.start; });

    if (!upcoming.length) {
      var none = document.createElement("li");
      none.className = "acct-none";
      none.textContent = "No upcoming appointments — the calendar is a tap away.";
      listEl.appendChild(none);
      return;
    }

    upcoming.forEach(function (x) {
      var b = x.b;
      var li = document.createElement("li");
      li.className = "acct-booking";

      var when = document.createElement("span");
      when.className = "acct-bk-when";
      when.textContent = x.start.toLocaleDateString("en-US", {
        weekday: "short", month: "short", day: "numeric"
      }) + " · " + fmtTime(b.time) + " – " + fmtTime(b.time + b.dur);

      var what = document.createElement("span");
      what.className = "acct-bk-what";
      what.textContent = (b.services || [])
        .map(function (id) { return serviceName[id] || id; })
        .join(" + ");

      var meta = document.createElement("span");
      meta.className = "acct-bk-meta";
      meta.textContent = "Order " + (b.order || "—") +
        " · deposit " + "$" + Number(b.deposit || 0).toFixed(2) + " paid";

      var actions = document.createElement("div");
      actions.className = "acct-bk-actions";

      var cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "acct-bk-cancel";
      /* her policy (js/policy.js): 24+ hours ahead (not a Saturday) is free; later than that is charged 50% of the service, less the deposit kept */
      var inTime = x.start.getTime() - now > CANCEL_WINDOW_MS && x.start.getDay() !== 6;
      var P = window.LumevinaPolicy;
      var svcPrice = P ? P.priceOf(b.services) : 0, paid = Number(b.deposit || 0), lateFee = P ? P.fee(svcPrice, paid) : 0;
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", function () {
        /* the policy first, for every cancellation: free 24+ hours ahead (the deposit carries over), 50% of the service inside it */
        if (P && cancel.dataset.arm !== "1") {
          P.confirmChange({ action: "cancel", late: !inTime, saturday: x.start.getDay() === 6, names: what.textContent, when: when.textContent, service: svcPrice, paid: paid, fee: lateFee,
            onConfirm: function () { cancel.dataset.arm = "1"; cancel.click(); } });
          return;
        }
        if (cancel.dataset.arm !== "1") {   /* the policy script isn't there: two taps */
          cancel.dataset.arm = "1";
          cancel.textContent = "Tap again to confirm" + (b.points ? ": its " + b.points + " Glow Points go back" : "");
          return;
        }
        var all = loadBookings();
        var gone = all.splice(x.i, 1)[0];
        saveBookings(all);
        /* a membership facial comes back when its visit is cancelled in time (not when it's late) */
        if (inTime && gone && gone.memberCredit && window.LumevinaMembership) {
          window.LumevinaMembership.returnCredit(gone.email || session.email);
        }
        /* the Glow Points this booking earned (rebooking bonus included) go back */
        var back = gone && window.LumevinaRewards ? window.LumevinaRewards.reverse(gone) : 0;
        renderBookings();
        var said = [];
        if (!inTime) said.push("Cancelled. As the policy says, " + (paid ? "the deposit is kept and " : "") + (lateFee > 0 ? (P ? P.money(lateFee) : "50% of the service") + " (50% of the service" + (paid ? ", less the deposit" : "") + ") was charged to your card on file." : "it covers the 50%.") + " (This is a demo: nothing real is charged.)");
        if (back) said.push((inTime ? "Cancelled. " : "") + "The " + back + " Glow Points from that booking were returned.");
        if (said.length) {
          var note = document.createElement("li");
          note.className = "acct-none";
          note.setAttribute("role", "status");
          note.textContent = said.join(" ");
          listEl.insertBefore(note, listEl.firstChild);
        }
        renderMember();
      });

      actions.appendChild(cancel);
      li.appendChild(when);
      li.appendChild(what);
      li.appendChild(meta);
      li.appendChild(actions);
      listEl.appendChild(li);
    });
  };

  var render = function () {
    var signedIn = !!session;
    outView.hidden = signedIn;
    welcomeEl.hidden = true;
    var real = signedIn ? realName(session.name, session.email) : "";
    /* first time here (or we still don't know what to call them): three quick questions first */
    var hello = signedIn && (!real || !welcomed(session.email));
    inView.hidden = !signedIn || hello;
    if (helloEl) helloEl.hidden = !hello;
    if (!signedIn) return;
    if (hello) { paintHello(real); return; }

    var first = firstOf(real);
    greetEl.textContent = first ? "Hi, " + first : "Hi there";
    if (avatarEl) avatarEl.textContent = first ? first.charAt(0) : "L";
    sinceEl.textContent = "Member since " + new Date(session.since).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (emailEl) emailEl.textContent = "Signed in as " + session.email;
    pointsEl.textContent = rw() ? String(rw().points()) : "0";
    refEl.textContent = rw() ? rw().refCode() : "—";
    renderBookings();
    renderIntake();
    renderCredit();
    renderMember();
    renderPlan();
    if (window.LumevinaProfile) window.LumevinaProfile.paint();   /* your skin profile (js/profile.js) */
  };

  /* ── Your skin plan, from Evelyn (js/skin-plans.js) ── */
  var planWrap = modal.querySelector(".acct-plan");
  var planBody = modal.querySelector(".acct-plan-body");
  var planMeta = modal.querySelector(".acct-plan-meta");
  var planAsk = modal.querySelector(".acct-plan-ask");
  var esc = function (t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; };
  var drawPlan = function (p) {
    var PL = window.LumevinaPlans;
    if (!planWrap) return;
    planWrap.hidden = !PL;
    if (!PL) return;
    if (!p || PL.empty(p)) {
      planWrap.hidden = true;
      planMeta.textContent = "";
      planBody.innerHTML = '<p class="acct-plan-empty">After your visit, I write your routine here: what to use morning and night, ' +
        "what to avoid for now, and what comes next. Ask Lumevina answers from it, any time.</p>";
      planAsk.hidden = true;
      return;
    }
    planMeta.textContent = "From me" + (p.updatedAt ? " · updated " + new Date(p.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
    var steps = function (title, list) {
      if (!list.length) return "";
      return '<p class="acct-plan-k">' + title + '</p><ol class="acct-plan-steps">' + list.map(function (s) {
        return "<li><span>" + esc(s.name) + "</span>" + (s.how ? "<small>" + esc(s.how) + "</small>" : "") + "</li>";
      }).join("") + "</ol>";
    };
    var line = function (title, text) { return text ? '<p class="acct-plan-k">' + title + '</p><p class="acct-plan-t">' + esc(text) + "</p>" : ""; };
    var about = [p.skinType ? p.skinType + " skin" : "", p.concerns.length ? "working on " + p.concerns.join(", ").toLowerCase() : ""].filter(Boolean).join(" · ");
    planBody.innerHTML =
      (about ? '<p class="acct-plan-about">' + esc(about) + "</p>" : "") +
      line("Where you are now", p.phase) +
      steps("Morning", p.morning) + steps("Night", p.night) + steps("Once or twice a week", p.weekly) +
      line("Avoid for now", p.avoid) + line("Next step", p.next) +
      (p.note ? '<blockquote class="acct-plan-note">' + esc(p.note) + "<cite>Evelyn</cite></blockquote>" : "") +
      (p.log.length ? '<details class="acct-plan-log"><summary>Visit notes</summary><ul>' + p.log.slice(0, 6).map(function (e) {
        return "<li><b>" + esc(new Date(e.at + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })) + "</b> " + esc(e.text) + "</li>";
      }).join("") + "</ul></details>" : "");
    planAsk.hidden = false;
  };
  var renderPlan = function () {
    var PL = window.LumevinaPlans;
    if (!session || !PL) return drawPlan(null);
    drawPlan(PL.get(session.email));
    if (PL.live) PL.mine().then(function (p) { if (session) drawPlan(p); });
  };
  if (planAsk) planAsk.addEventListener("click", function () {
    closeModal();
    if (window.LumevinaAsk) window.LumevinaAsk.open();
  });
  document.addEventListener("lumevina:plan-changed", function () {
    if (session && modal.getAttribute("aria-hidden") === "false" && window.LumevinaPlans) drawPlan(window.LumevinaPlans.get(session.email));
  });

  /* ── Membership card (drawn by js/membership.js) ── */
  var memberEl = modal.querySelector(".acct-member");
  var renderMember = function () {
    if (memberEl && session && window.LumevinaMembership) {
      window.LumevinaMembership.renderAccount(memberEl, session.email);
    }
  };
  document.addEventListener("lumevina:membership-changed", function () {
    if (session && modal.getAttribute("aria-hidden") === "false") renderMember();
  });

  /* ── Gift credit: value gift cards attached to this account ── */
  var creditAmtEl = modal.querySelector(".acct-credit-amt");
  var creditListEl = modal.querySelector(".acct-credit-list");
  var creditEmptyEl = modal.querySelector(".acct-credit-empty");
  var creditStatusEl = modal.querySelector(".acct-credit-status");
  var creditForm = modal.querySelector(".acct-credit-add");
  var creditInput = modal.querySelector(".acct-credit-input");

  var money = function (n) { return "$" + (Math.round(Number(n || 0) * 100) / 100).toLocaleString("en-US"); };

  var renderCredit = function () {
    var gc = window.LumevinaGiftCards;
    if (!creditAmtEl) return;
    var cards = (gc && session) ? gc.cardsForEmail(session.email) : [];
    var total = (gc && session) ? gc.accountCredit(session.email) : 0;
    creditAmtEl.textContent = money(total);
    var mirror = modal.querySelector(".acct-credit-mirror"); if (mirror) mirror.textContent = money(total);
    creditListEl.textContent = "";
    cards.forEach(function (c) {
      var li = document.createElement("li");
      li.className = "acct-credit-item";
      var left = document.createElement("span");
      var lab = document.createElement("span");
      lab.className = "cc-label";
      lab.textContent = c.label || "Gift card";
      var code = document.createElement("span");
      code.className = "cc-code";
      code.textContent = "  " + c.code;
      left.appendChild(lab);
      left.appendChild(code);
      var bal = document.createElement("span");
      bal.className = "cc-bal";
      bal.textContent = money(c.balance) + " left";
      li.appendChild(left);
      li.appendChild(bal);
      creditListEl.appendChild(li);
    });
    creditEmptyEl.hidden = cards.length > 0;
  };

  if (creditForm) {
    creditForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var gc = window.LumevinaGiftCards;
      creditStatusEl.className = "acct-credit-status";
      if (!gc || !session) { return; }
      var code = creditInput.value.trim();
      if (!code) { creditStatusEl.textContent = "Enter the code from your gift card."; return; }
      var res = gc.claim(code, session.email);
      if (!res.ok) {
        creditStatusEl.className = "acct-credit-status is-error";
        creditStatusEl.textContent =
          res.reason === "service"
            ? "That's a treatment gift — redeem it when you book that service, not here."
          : res.reason === "empty" ? "That card has no balance left."
          : "We couldn't find that code — please check and try again.";
        return;
      }
      creditInput.value = "";
      creditStatusEl.textContent = "✓ Added — " + money(res.card.balance) + " credit is on your account.";
      renderCredit();
    });
  }

  /* keep credit fresh when a gift is redeemed elsewhere (e.g. at booking) */
  document.addEventListener("lumevina:giftcards-changed", function () {
    if (session && modal.getAttribute("aria-hidden") === "false") renderCredit();
  });

  var renderIntake = function () {
    var intake = window.LumevinaIntake;
    var line = modal.querySelector(".acct-intake-status");
    var btn = modal.querySelector(".acct-intake");
    if (!line || !btn) return;
    var has = intake && session && intake.hasFormFor(session.email);
    line.textContent = has
      ? "✓ On file — you're all set. Tap to review or update."
      : "Not yet completed — please fill this out before your visit.";
    line.className = "acct-intake-status" + (has ? " done" : "");
    btn.textContent = has ? "Review pre-visit form" : "Complete pre-visit form";
  };

  /* ── Open / close ── */
  /* ── Welcome: what to call them, their skin, what they're working on (the last two save to their skin profile) ── */
  var SKIN = ["Dry", "Normal", "Combination", "Oily", "Sensitive", "Acne-prone"];
  var CONCERNS = ["Breakouts", "Dark spots", "Redness", "Dryness", "Oiliness", "Fine lines", "Texture", "Dullness", "Sensitivity"];
  var hi = { step: 0, name: "", skin: "", concerns: [] };
  var paintHello = function (known) {
    if (!helloEl) return;
    if (!hi.name && known) hi.name = firstOf(known);
    var dots = '<div class="acct-hi-dots" aria-hidden="true">' + [0, 1, 2].map(function (i) { return '<span class="' + (i <= hi.step ? "on" : "") + '"></span>'; }).join("") + "</div>";
    var chips = function (list, picked, multi) {
      return '<div class="acct-hi-chips" role="group">' + list.map(function (o) {
        var on = multi ? picked.indexOf(o) !== -1 : picked === o;
        return '<button type="button" class="acct-hi-chip" data-hi-pick="' + esc(o) + '" aria-pressed="' + on + '">' + esc(o) + "</button>";
      }).join("") + "</div>";
    };
    var f = firstOf(hi.name);
    var body = hi.step === 0
      ? '<p class="acct-hi-k">Welcome to Lumevina</p><h3 class="acct-hi-q">What should we call you?</h3>' +
        '<label class="sr-only" for="acct-hi-name">Your first name</label><input id="acct-hi-name" class="acct-hi-in" type="text" autocomplete="given-name" placeholder="Your first name" value="' + esc(hi.name) + '">' +
        '<button type="button" class="btn btn-solid acct-hi-next">Continue</button><p class="acct-hi-err" role="alert"></p>'
      : hi.step === 1
      ? '<p class="acct-hi-k">Nice to meet you, ' + esc(f) + '</p><h3 class="acct-hi-q">What’s your skin like most days?</h3>' + chips(SKIN, hi.skin, false) +
        '<button type="button" class="btn btn-solid acct-hi-next">Continue</button><button type="button" class="linklike acct-hi-skip">Skip for now</button>'
      : '<p class="acct-hi-k">Last one</p><h3 class="acct-hi-q">What are you working on?</h3><p class="acct-hi-sub">Tap all that fit.</p>' + chips(CONCERNS, hi.concerns, true) +
        '<p class="acct-hi-fine">Saved to your skin profile, so Evelyn and the chat can tailor what they tell you. Only you and Evelyn see it.</p>' +
        '<button type="button" class="btn btn-solid acct-hi-next">Finish</button><button type="button" class="linklike acct-hi-skip">Skip for now</button>';
    helloEl.innerHTML = dots + '<div class="acct-hi-body">' + body + "</div>" + (hi.step ? '<button type="button" class="acct-hi-back">&larr; Back</button>' : "");
    setTimeout(function () { var i = helloEl.querySelector("#acct-hi-name"); if (i && !hi.name) i.focus(); }, 60);
  };
  var finishHello = function () {
    var email = session.email, n = hi.name.trim();
    markWelcomed(email);
    var done = function () {
      render();
      welcomeEl.textContent = "You’re all set, " + firstOf(n) + ". Your portal has your routine, visits and products; your skin profile is below.";
      welcomeEl.hidden = false;
      hi = { step: 0, name: "", skin: "", concerns: [] };
    };
    var P = window.LumevinaProfile;
    var quick = (hi.skin || hi.concerns.length) && P && P.quick ? P.quick({ skinType: hi.skin, concerns: hi.concerns }).catch(function () { return null; }) : Promise.resolve(null);
    Promise.all([window.LumevinaAccount.setName(n), quick]).then(done, done);
  };
  if (helloEl) {
    helloEl.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-hi-pick")) {
        var v = b.getAttribute("data-hi-pick");
        if (hi.step === 1) hi.skin = hi.skin === v ? "" : v;
        else { var at = hi.concerns.indexOf(v); if (at === -1) hi.concerns.push(v); else hi.concerns.splice(at, 1); }
        paintHello(); return;
      }
      if (b.classList.contains("acct-hi-back")) { hi.step = Math.max(0, hi.step - 1); paintHello(); return; }
      if (b.classList.contains("acct-hi-skip")) { if (hi.step === 1) { hi.skin = ""; hi.step = 2; paintHello(); } else { hi.concerns = []; finishHello(); } return; }
      if (b.classList.contains("acct-hi-next")) {
        if (hi.step === 0) {
          var v0 = helloEl.querySelector("#acct-hi-name").value.trim();
          if (!realName(v0, session.email)) { helloEl.querySelector(".acct-hi-err").textContent = "Add your first name to continue."; helloEl.querySelector("#acct-hi-name").focus(); return; }
          hi.name = v0; hi.step = 1; paintHello(); return;
        }
        if (hi.step === 1) { hi.step = 2; paintHello(); return; }
        finishHello();
      }
    });
    helloEl.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.id === "acct-hi-name") { e.preventDefault(); helloEl.querySelector(".acct-hi-next").click(); } });
  }
  modal.addEventListener("click", function (e) {
    var g = e.target.closest && e.target.closest('[data-go="credit"]'); if (!g) return;
    var grp = modal.querySelector("#acct-credit-grp"); if (!grp) return;
    grp.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { var i = modal.querySelector(".acct-credit-input"); if (i) i.focus({ preventScroll: true }); }, 400);
  });

  var lastFocus = null, spot = { x: 0, y: 0 };

  var openModal = function () {
    lastFocus = document.activeElement;
    spot = { x: window.pageXOffset || 0, y: window.pageYOffset || 0 };   /* the exact place they were browsing */
    statusEl.textContent = "";
    render();
    if (!session && outView.getAttribute("data-step") !== "email") askStep("email");
    if (typeof paintGo === "function") paintGo();
    modal.setAttribute("aria-hidden", "false");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.focus();
    document.dispatchEvent(new CustomEvent("lumevina:account-opened"));   // Buy again, consults: fetch what's fresh
  };

  var closeModal = function () {
    modal.setAttribute("aria-hidden", "true");
    overlay.hidden = true;
    var mm = document.getElementById("mobile-menu");
    document.body.style.overflow = (mm && !mm.hidden) ? "hidden" : "";
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); } }
    /* focusing, and the page unlocking, must not move them: back to the exact spot */
    window.scrollTo(spot.x, spot.y);
    requestAnimationFrame(function () { window.scrollTo(spot.x, spot.y); });
  };

  modal.querySelector(".account-close").addEventListener("click", closeModal);
  overlay.addEventListener("click", closeModal);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modal.getAttribute("aria-hidden") === "false") {
      closeModal();
    }
  });

  document.querySelectorAll("[data-open-account]").forEach(function (el) {
    el.addEventListener("click", function () {
      var toggle = document.querySelector(".nav-toggle");
      if (toggle && toggle.getAttribute("aria-expanded") === "true") toggle.click();
      openModal();
    });
  });

  /* ── Signed out: the email first. Signing in needs only that; "Create a free profile" adds the name ── */
  var askStep = function (which) {
    outView.setAttribute("data-step", which);
    outView.querySelectorAll(".acct-q").forEach(function (q) { q.hidden = q.getAttribute("data-q") !== which; });
    statusEl.textContent = "";
    statusEl.classList.remove("is-ok");
    if (which === "name") setTimeout(function () { (emailInput.value.trim() ? nameInput : emailInput).focus(); }, 60);
  };
  var emailOk = function () { return !!emailInput.value.trim() && emailInput.checkValidity(); };
  var paintGo = function () { outView.classList.toggle("email-ok", emailOk()); outView.classList.toggle("name-ok", !!nameInput.value.trim()); };
  emailInput.addEventListener("input", paintGo);
  nameInput.addEventListener("input", paintGo);
  modal.querySelector(".acct-create-go").addEventListener("click", function () {
    try { var known = localStorage.getItem(NAME_KEY); if (known && !nameInput.value) nameInput.value = known; } catch (e) { /* private mode */ }
    paintGo();
    askStep("name");
  });
  modal.querySelector(".acct-guest-go").addEventListener("click", function () { closeModal(); });   /* back to where they were, no profile */
  emailInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); (outView.getAttribute("data-step") === "name" ? signinBtn : linkBtn).click(); } });
  nameInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); signinBtn.click(); } });
  outView.querySelector(".acct-back").addEventListener("click", function () { askStep("email"); });

  /* ── Sign in (magic-link mock — see header note) ── */
  /* the email also carries a 6-digit code: typing it here signs in on this device, even when the email app opens links elsewhere */
  var codeBox = null, codeFor = "";
  var hideCode = function () { if (codeBox) codeBox.hidden = true; outView.classList.remove("is-code"); };
  var showCode = function (email) {
    codeFor = email;
    if (!codeBox) {
      codeBox = document.createElement("div");
      codeBox.className = "acct-code";
      codeBox.innerHTML = '<p class="acct-code-h">Enter your code</p>' +
        '<p class="acct-sub acct-code-to"></p>' +
        '<label class="sr-only" for="acct-code-in">6-digit code</label>' +
        '<input id="acct-code-in" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="······" aria-describedby="acct-code-err">' +
        '<button type="button" class="btn btn-solid acct-code-go">Sign in</button>' +
        '<p class="acct-code-err" id="acct-code-err" role="alert"></p>' +
        '<p class="acct-fine">Or tap <b>Sign in</b> in the email. The code works once and expires in an hour.</p>' +
        '<div class="acct-code-alt"><button type="button" class="linklike acct-code-again">Send a new code</button><button type="button" class="linklike acct-code-back">Use a different email</button></div>';
      statusEl.parentNode.insertBefore(codeBox, statusEl);
      var inp = codeBox.querySelector("input"), go = codeBox.querySelector(".acct-code-go"), err = codeBox.querySelector(".acct-code-err");
      inp.addEventListener("input", function () { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); err.textContent = ""; if (inp.value.length === 6) go.click(); });
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go.click(); } });
      codeBox.querySelector(".acct-code-back").addEventListener("click", function () { hideCode(); statusEl.textContent = ""; emailInput.focus(); });
      codeBox.querySelector(".acct-code-again").addEventListener("click", function () { hideCode(); linkBtn.click(); });
      go.addEventListener("click", function () {
        var code = inp.value.trim();
        if (!/^\d{6}$/.test(code)) { err.textContent = "Type the 6 numbers from the email."; inp.focus(); return; }
        if (go.disabled) return;
        go.disabled = true; go.textContent = "Signing you in…"; err.textContent = "";
        authCall("/verify", { type: "email", email: codeFor, token: code }).then(function (j) {
          keepAuth(tokensFrom(j));
          return signedIn();
        }).then(function (ok) {
          go.disabled = false; go.textContent = "Sign in";
          if (!ok) throw new Error("user");
          inp.value = ""; hideCode(); statusEl.textContent = "";
          render();
          document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
        }).catch(function () {
          go.disabled = false; go.textContent = "Sign in";
          err.textContent = "That code didn't work. Check the newest email, or send a new code.";
          inp.select();
        });
      });
    }
    codeBox.querySelector(".acct-code-to").textContent = "We emailed a 6-digit code to " + email + ".";
    codeBox.querySelector(".acct-code-err").textContent = "";
    statusEl.textContent = "";
    codeBox.hidden = false; outView.classList.add("is-code");
    setTimeout(function () { var i = codeBox.querySelector("input"); if (i) i.focus(); }, 50);
  };

  var sendLink = function (btn, needName) {
    var email = emailInput.value.trim();
    var known = ""; try { known = localStorage.getItem(NAME_KEY) || ""; } catch (e) { /* private mode */ }
    /* signing in needs only the email: a returning client's name is already on their profile */
    var name = nameInput.value.trim() || (needName ? "" : known);
    if (!email || !emailInput.checkValidity()) { statusEl.classList.remove("is-ok"); statusEl.textContent = "Add your email and we'll send the link."; emailInput.focus(); return; }
    if (needName && !name) { statusEl.classList.remove("is-ok"); statusEl.textContent = "Add your name, and we'll send the link."; nameInput.focus(); return; }
    btn.disabled = true;
    statusEl.classList.remove("is-ok");
    statusEl.textContent = "Sending your sign-in code…";
    if (AUTH) {
      if (nameInput.value.trim()) { try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* private mode */ } }   /* only a name they typed, never the stand-in used for signing in */
      authCall("/otp?redirect_to=" + encodeURIComponent(location.origin + location.pathname), name ? { email: email, create_user: true, data: { name: name } } : { email: email, create_user: true })
        .then(function () {
          statusEl.classList.add("is-ok");
          statusEl.textContent = "Check your email: we sent a sign-in code and link to " + email + ".";
          showCode(email);
        }, function (err) {
          statusEl.textContent = err && err.status === 429
            ? "A link was just sent. Check your email, or try again in a minute."
            : "Couldn't send the link just now. Try again in a minute.";
        })
        .then(function () { btn.disabled = false; });
      return;
    }
    setTimeout(function () {
      btn.disabled = false;
      statusEl.textContent = "";
      session = { name: name, email: email, since: Date.now() };
      save();
      render();
      document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
      /* first sign-in on this device claims the welcome bonus */
      var bonus = rw() ? rw().claimWelcome() : 0;
      if (bonus) {
        welcomeEl.innerHTML = "<svg class='ev-ico' aria-hidden='true'><use href='#ev-mark'/></svg> " + Number(bonus) + " welcome points added — " +
          "you're halfway to your first $10 reward.";
        welcomeEl.hidden = false;
        pointsEl.textContent = String(rw().points());
      }
    }, 900);
  };
  signinBtn.addEventListener("click", function () { sendLink(signinBtn, true); });
  linkBtn.addEventListener("click", function () { sendLink(linkBtn, false); });

  modal.querySelector(".acct-signout").addEventListener("click", function () {
    if (AUTH && auth) authCall("/logout", {}, auth.access).catch(function () { /* the session ends here either way */ });
    clearTimeout(refreshTimer);
    endSession();
  });

  modal.querySelector(".acct-open-rewards").addEventListener("click", function () {
    closeModal();
    if (rw()) rw().open();
  });

  modal.querySelector(".acct-book").addEventListener("click", function () {
    closeModal();
    if (window.LumevinaBooking) window.LumevinaBooking.open();
  });

  modal.querySelector(".acct-intake").addEventListener("click", function () {
    if (window.LumevinaIntake) {
      window.LumevinaIntake.open(session
        ? { name: session.name, email: session.email } : {});
    }
  });

  document.addEventListener("lumevina:intake-saved", function () {
    if (session) renderIntake();
  });

  /* ── Boot ── */
  load();
  if (AUTH) {
    try { auth = JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch (e) { auth = null; }
    if (!auth) { session = null; save(); }                 /* a demo session isn't a real sign-in */
    else if (auth.expiresAt - Date.now() < 120000) refresh(); else scheduleRefresh();
    var landing = arrive();
    if (landing) landing.then(function (ok) {
      if (!ok) return;
      if (rw()) rw().claimWelcome();
      document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
      openModal();
    });
    if (linkError) setTimeout(function () { openModal(); statusEl.textContent = linkError; }, 0);
  }

  /* sign in without the form, e.g. right after joining a membership */
  var signIn = function (name, email) {
    if (session && session.email.toLowerCase() === String(email).toLowerCase()) return;
    session = { name: name, email: email, since: Date.now() };
    save();
    if (rw()) rw().claimWelcome();
    document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
  };

  window.LumevinaAccount = {
    current: function () { return session; },
    /* the live session for the server (Ask Lumevina, the skin plan); "" in the demo */
    token: function () { return auth && session && auth.expiresAt - Date.now() > 10000 ? auth.access : ""; },
    open: openModal,
    signIn: signIn,
    /* the client's real name (the portal asks when all we have is their email) */
    setName: function (name) {
      name = String(name || "").trim().slice(0, 80);
      if (!session || !name) return Promise.resolve(false);
      session.name = name; save();
      document.dispatchEvent(new CustomEvent("lumevina:account-changed"));
      if (!AUTH || !auth) return Promise.resolve(true);
      return fetch(AUTH + "/user", { method: "PUT", headers: { apikey: SHOP.key, "Content-Type": "application/json", Authorization: "Bearer " + auth.access },
        body: JSON.stringify({ data: { name: name } }) }).then(function (r) { return r.ok; }, function () { return false; });
    }
  };
})();
