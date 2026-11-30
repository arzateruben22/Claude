/* Lumevina — Glow Rewards (Evelyn's update, Nov 30 2026)

   Profile      "Create my free profile" for signed-out visitors, "See my
                points" once signed in (js/account.js, js/my-lumevina.js).
   Welcome      $10 toward the first eligible $75+ booking or skincare order
                on the website, once, for new and existing clients who create
                a profile.
   Points       1 point per $1 on full-price treatments and skincare, online
                or at the studio (nothing on a visit or order that used a
                reward or a promo, nothing on gift certificates).
                100 points = $5 off. Points earned before the change keep their
                old value (100 = $10): they're held as "legacy" points and
                spent first.
   Referrals    Give $15, get $15: a friend who creates a profile through a
                referral link gets $15 off their first full-price facial
                booked online; the client who shared it gets $15 in Glow Points
                (300 points) once that visit is done.
   Birthday     With a birthday month on the profile, one treat that month:
                complimentary dermaplaning with a full-price Custom Returning
                Facial (the Custom Facial + Dermaplaning at the Custom Facial's
                price), or $10 off an online order of full-price skincare over
                $40, before tax and shipping.
   Checkout     One reward or promo per transaction (a flash opening's 10% off
                counts as the promo for that visit).
   Points cover up to half of a deposit, so real money always changes hands.

   DEMO: everything persists in localStorage, and the referral credit is
   explained rather than paid.
   LIVE (v3, js/site-config.js → shop): the server keeps the ledger
   (functions/rewards; points are written where the money is: bookings,
   checkouts and shop orders), so this shows a signed-in client's own
   balance, history and referral code on any device. The API below is the
   same either way. */

(function () {
  "use strict";

  /* held back on the website for now (js/site-config.js) */
  if (window.LumevinaFeatures && !window.LumevinaFeatures.on("rewards")) return;

  var STORAGE_KEY = "lumevina_rewards";
  var BLOCK_POINTS = 100;        /* one reward block…                         */
  var BLOCK_VALUE = 5;           /* …is worth $5 off                          */
  var LEGACY_BLOCK_VALUE = 10;   /* points earned before Nov 30 2026 keep $10 */
  var REFERRAL_BONUS = 300;      /* $15 in Glow Points                        */
  var REFERRAL_OFF = 15;         /* the friend's $15 off a first facial       */
  var WELCOME_OFF = 10, WELCOME_MIN = 75;            /* $10 off a $75+ booking or order */
  var BIRTHDAY_SHOP_OFF = 10, BIRTHDAY_SHOP_MIN = 40;   /* $10 off skincare over $40       */
  /* the birthday facial: the Custom Facial + Dermaplaning at the Custom Facial's price */
  var BIRTHDAY_FACIAL = "custom-facial-dermaplaning", BIRTHDAY_BASE = "lumevina-custom-facial";

  var money = function (n) { return "$" + n.toFixed(2); };
  var SHOPCFG = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOPCFG.supabase || "") && !!SHOPCFG.key;
  var liveShare = "";
  var signedToken = function () { return window.LumevinaAccount && window.LumevinaAccount.token ? window.LumevinaAccount.token() : ""; };
  var liveApi = function (body) {
    return fetch(SHOPCFG.supabase.replace(/\/$/, "") + "/functions/v1/rewards", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOPCFG.key, Authorization: "Bearer " + signedToken() },
      body: JSON.stringify(body)
    }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  };

  /* ── Ledger ── */
  var data = {
    points: 0, legacy: 0, history: [], lastVisit: null,
    birthMonth: null, birthdayClaimed: null, refCode: null,
    welcomeUsed: false, reviewEarned: false, reviewUsed: false, v: 2
  };

  var load = function () {
    if (LIVE) return;   /* the server's ledger (refreshLive) */
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (raw) {
        if (isFinite(raw.points) && raw.points >= 0) data.points = Math.floor(raw.points);
        if (Array.isArray(raw.history)) data.history = raw.history.slice(0, 40);
        if (typeof raw.lastVisit === "string") data.lastVisit = raw.lastVisit;
        if (isFinite(raw.birthMonth) && raw.birthMonth !== null) data.birthMonth = Number(raw.birthMonth);
        if (isFinite(raw.birthdayClaimed) && raw.birthdayClaimed !== null) data.birthdayClaimed = Number(raw.birthdayClaimed);
        if (typeof raw.refCode === "string") data.refCode = raw.refCode;
        if (raw.welcomeUsed) data.welcomeUsed = true;
        if (raw.reviewEarned) data.reviewEarned = true;
        if (raw.reviewUsed) data.reviewUsed = true;
        /* points from before the change keep their old value (100 = $10) */
        if (raw.v === 2) data.legacy = Math.min(data.points, Math.max(0, Math.floor(raw.legacy || 0)));
        else data.legacy = data.points;
      }
    } catch (err) { /* corrupt storage: start fresh */ }
    if (!data.refCode) {
      var chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      var code = "";
      for (var i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      data.refCode = "GLOW-" + code;
    }
    save();
  };

  var save = function () {
    if (LIVE) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (err) { /* private mode: points won't persist */ }
  };

  var record = function (delta, label) {
    if (LIVE) return;   /* the server writes the ledger; refreshLive shows it */
    data.points = Math.max(0, data.points + delta);
    if (delta < 0) data.legacy = Math.max(0, data.legacy + delta);   /* spending uses the older, $10 points first */
    data.legacy = Math.min(data.legacy, data.points);
    data.history.unshift({ ts: Date.now(), label: label, delta: delta });
    if (data.history.length > 40) data.history.length = 40;
    save();
    refresh();
    document.dispatchEvent(new CustomEvent("lumevina:points-changed"));
  };

  /* ── What points are worth ── whole blocks of 100: the legacy ones first at $10, then $5 */
  var legacyBlocks = function () { return Math.floor(data.legacy / BLOCK_POINTS); };
  var blocksValue = function (k) {
    var old = Math.min(k, legacyBlocks());
    return old * LEGACY_BLOCK_VALUE + (k - old) * BLOCK_VALUE;
  };
  var readyValue = function () { return blocksValue(Math.floor(data.points / BLOCK_POINTS)); };

  /* ── Earning ── 1 point per $1, only on full price (no reward, no promo) */
  var quote = function (amount, opts) {
    opts = opts || {};
    var full = opts.fullPrice !== false;
    var pts = full ? Math.max(0, Math.round(amount)) : 0;
    var notes = full ? [] : ["no points when a reward or promo is used"];
    return { points: pts, fullPrice: full, notes: notes };
  };

  var award = function (amount, opts, label) {
    var q = quote(amount, opts);
    if (q.points) record(q.points, label || "Payment");
    if (opts && opts.dayKey && (!data.lastVisit || opts.dayKey > data.lastVisit)) data.lastVisit = opts.dayKey;
    save();
    return q;
  };

  /* a booking cancelled in time hands back the points it earned and any reward it used */
  var reverse = function (b) {
    if (!b) return 0;
    if (b.reward === "welcome") data.welcomeUsed = false;
    if (b.reward === "birthday") data.birthdayClaimed = null;
    if (b.date && data.lastVisit === b.date) data.lastVisit = b.prevLastVisit || null;
    save();
    if (!b.points) return 0;
    record(-b.points, "Cancelled booking — points returned");
    return b.points;
  };

  /* redeemable blocks against a given deposit: points may cover up to half of it */
  var redeemableBlocks = function (deposit) {
    var k = 0, max = Math.floor(data.points / BLOCK_POINTS);
    while (k < max && blocksValue(k + 1) <= deposit / 2) k++;
    return k;
  };

  /* the birthday month on the profile (changing it doesn't hand out a second treat this year) */
  var setBirthMonth = function (m) {
    data.birthMonth = m === null || m === "" || !isFinite(m) ? null : Number(m);
    save();
    if (LIVE && data.birthMonth !== null && signedToken()) liveApi({ action: "birthday", month: data.birthMonth }).catch(function () { /* try again next time */ });
    document.dispatchEvent(new CustomEvent("lumevina:points-changed"));
  };

  /* ── Welcome: $10 off the first $75+ booking or skincare order, once, with a profile ── */
  var signedIn = function () { return !!(window.LumevinaAccount && window.LumevinaAccount.current()); };
  var welcome = {
    off: WELCOME_OFF, min: WELCOME_MIN,
    available: function () { return signedIn() && !data.welcomeUsed; },
    eligible: function (amount) { return welcome.available() && amount >= WELCOME_MIN; },
    use: function () { data.welcomeUsed = true; save(); document.dispatchEvent(new CustomEvent("lumevina:points-changed")); },
    release: function () { data.welcomeUsed = false; save(); }
  };

  /* ── Review thank-you: 10% off one visit or skincare order, once, for an honest website review (js/reviews.js) ── */
  var review = {
    rate: 0.10,
    available: function () { return data.reviewEarned && !data.reviewUsed && (!LIVE || signedIn()); },
    earn: function () { data.reviewEarned = true; save(); document.dispatchEvent(new CustomEvent("lumevina:points-changed")); },
    use: function () { data.reviewUsed = true; save(); document.dispatchEvent(new CustomEvent("lumevina:points-changed")); },
    release: function () { data.reviewUsed = false; save(); }
  };

  /* ── Birthday: one treat in the birthday month (a facial or an order) ── */
  var monthOf = function (when) { return (when ? new Date(when + "T00:00:00") : new Date()); };
  var birthday = {
    facial: BIRTHDAY_FACIAL, base: BIRTHDAY_BASE, shopOff: BIRTHDAY_SHOP_OFF, shopMin: BIRTHDAY_SHOP_MIN,
    month: function () { return data.birthMonth; },
    available: function (when) {
      if (!signedIn() || data.birthMonth === null) return false;
      var d = monthOf(when);
      return d.getMonth() === data.birthMonth && data.birthdayClaimed !== d.getFullYear();
    },
    claim: function (when) { data.birthdayClaimed = monthOf(when).getFullYear(); save(); document.dispatchEvent(new CustomEvent("lumevina:points-changed")); },
    release: function () { data.birthdayClaimed = null; save(); }
  };

  /* ── Share my code: the phone's own share menu (Messages, Instagram,
     WhatsApp…), or a copy to paste where there isn't one ── */
  var SITE = "https://lumevina.com";   /* the live address: set it when the domain is final */
  var shareLink = function () {
    if (liveShare) return liveShare;
    var live = /^https?:$/.test(location.protocol) &&
      !/claude|usercontent|localhost|127\.0\.0\.1/.test(location.hostname);
    return (live ? location.origin + location.pathname : SITE + "/") + "?ref=" + encodeURIComponent(data.refCode);
  };
  var shareText = function () {
    return "I love my facials at Lumevina Aesthetics Spa in Woodland Hills. Use my code " + data.refCode + " for $15 off your first facial, after you create your free profile:";
  };
  var share = function (statusEl) {
    var url = shareLink(), text = shareText(), all = text + " " + url;
    var say = function (m) { if (statusEl) { statusEl.textContent = m; statusEl.hidden = false; } };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(all).then(function () { say("Copied. Paste it into a text or a DM."); },
          function () { say("Copy this: " + all); });
      } else say("Copy this: " + all);
    };
    if (navigator.share) {
      navigator.share({ title: "Lumevina Aesthetics Spa", text: text, url: url }).then(function () {
        say("Sent. They get $15 off their first facial, and you get $15 in Glow Points when it's done.");
      }, function (e) { if (!(e && e.name === "AbortError")) copy(); });
    } else copy();
  };

  var claimWelcome = function () { return 0; };   /* points on sign-in are retired: the welcome is $10 off (welcome.*) */

  /* ── on the account button, once there are points ── */
  var refresh = function () {
    document.querySelectorAll(".rw-count").forEach(function (el) {
      el.textContent = String(data.points);
    });
    document.querySelectorAll(".nav-pts").forEach(function (el) { el.hidden = data.points <= 0; });
  };

  /* ── Rewards modal ── */
  var overlay = document.querySelector(".rewards-overlay");
  var modal = document.querySelector(".rewards-modal");
  var lastFocus = null;

  var renderModal = function () {
    if (!modal) return;
    var bal = modal.querySelector(".rw-balance-num");
    bal.textContent = String(data.points);
    if (window.LumevinaFX) window.LumevinaFX.countUp(bal);   /* counts in from what it showed last */

    var toNext = BLOCK_POINTS - (data.points % BLOCK_POINTS);
    var blocks = Math.floor(data.points / BLOCK_POINTS);
    var note = modal.querySelector(".rw-progress-note");
    note.textContent = blocks > 0
      ? money(readyValue()) + " in rewards ready — use it on a deposit"
      : toNext + " points to your first $" + BLOCK_VALUE + " off";
    modal.querySelector(".rw-bar-fill").style.width =
      ((data.points % BLOCK_POINTS) / BLOCK_POINTS * 100) + "%";

    modal.querySelector(".rw-ref-code").textContent = data.refCode;
    var bday = modal.querySelector("#rw-bmonth");
    bday.value = data.birthMonth === null ? "" : String(data.birthMonth);

    /* signed-out nudge: the welcome bonus, front and center */
    var acct = window.LumevinaAccount && window.LumevinaAccount.current();
    modal.querySelector(".rw-signup").hidden = !!acct;

    var hist = modal.querySelector(".rw-history");
    hist.textContent = "";
    if (!data.history.length) {
      var li = document.createElement("li");
      li.className = "rw-history-empty";
      li.textContent = "No activity yet — book a visit or shop skincare to start earning.";
      hist.appendChild(li);
    }
    data.history.slice(0, 8).forEach(function (h) {
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = h.label;
      var delta = document.createElement("span");
      delta.className = h.delta >= 0 ? "rw-plus" : "rw-minus";
      delta.innerHTML = (h.delta >= 0 ? "+" : "") + Number(h.delta) + " <svg class='ev-ico' aria-hidden='true'><use href='#ev-mark'/></svg>";
      li.appendChild(label);
      li.appendChild(delta);
      hist.appendChild(li);
    });
  };

  var openModal = function () {
    if (!modal) return;
    lastFocus = document.activeElement;
    renderModal();
    modal.setAttribute("aria-hidden", "false");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.focus();
  };

  var closeModal = function () {
    modal.setAttribute("aria-hidden", "true");
    overlay.hidden = true;
    /* keep scroll locked if the mobile menu is still open underneath */
    var mm = document.getElementById("mobile-menu");
    document.body.style.overflow = (mm && !mm.hidden) ? "hidden" : "";
    if (lastFocus) lastFocus.focus();
  };

  if (modal) {
    modal.querySelector(".rw-signup-btn").addEventListener("click", function () {
      closeModal();
      if (window.LumevinaAccount) window.LumevinaAccount.open();
    });
    modal.querySelector("#rw-bmonth").addEventListener("change", function () {
      setBirthMonth(this.value === "" ? null : Number(this.value));
    });
    modal.querySelector(".rw-share").addEventListener("click", function () {
      share(modal.querySelector(".rw-share-status"));
    });
    modal.querySelector(".rw-copy").addEventListener("click", function () {
      var btn = this;
      var done = function (ok) {
        btn.textContent = ok ? "Copied ✓" : "Copy failed";
        setTimeout(function () { btn.textContent = "Copy"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(data.refCode)
          .then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
    modal.querySelector(".rewards-close").addEventListener("click", closeModal);
    overlay.addEventListener("click", closeModal);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.getAttribute("aria-hidden") === "false") {
        closeModal();
      }
    });
    document.querySelectorAll("[data-open-rewards]").forEach(function (el) {
      el.addEventListener("click", function () {
        /* close the mobile menu first so the modal isn't underneath it */
        var toggle = document.querySelector(".nav-toggle");
        if (toggle && toggle.getAttribute("aria-expanded") === "true") toggle.click();
        openModal();
      });
    });
  }

  /* ── live: the signed-in client's ledger ── */
  var refreshLive = function () {
    if (!LIVE) return;
    if (!signedToken()) {
      data.points = 0; data.history = []; liveShare = "";
      refresh();
      return;
    }
    liveApi({ action: "status" }).then(function (j) {
      data.points = Number(j.points) || 0;
      data.legacy = Math.min(data.points, Number(j.legacy) || 0);
      data.welcomeUsed = !!j.welcome_used;
      data.reviewEarned = !!j.review_earned; data.reviewUsed = !!j.review_used;
      data.birthdayClaimed = j.birthday_claimed_year == null ? null : Number(j.birthday_claimed_year);
      data.history = Array.isArray(j.history) ? j.history : [];
      if (j.ref_code) data.refCode = j.ref_code;
      data.birthMonth = j.birth_month == null ? null : Number(j.birth_month);
      liveShare = j.share_link || "";
      refresh();
      if (modal && modal.getAttribute("aria-hidden") === "false") renderModal();
      document.dispatchEvent(new CustomEvent("lumevina:points-changed"));
    }, function () { /* offline: keep what's shown */ });
  };
  if (LIVE) {
    document.addEventListener("lumevina:account-changed", refreshLive);
    /* the booking's points land when Stripe's confirmation reaches the server */
    document.addEventListener("lumevina:booked", function () { setTimeout(refreshLive, 2500); });
  }

  /* ── Boot ── */
  load();
  refresh();
  /* after the page's scripts: the sign-in (js/account.js) loads after this one */
  if (LIVE) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refreshLive);
    else refreshLive();
  }

  window.LumevinaRewards = {
    points: function () { return data.points; },
    legacy: function () { return data.legacy; },
    quote: quote,
    award: award,
    reverse: reverse,
    lastVisit: function () { return data.lastVisit; },
    spend: function (pts, label) { record(-pts, label || "Reward redeemed"); },
    redeemableBlocks: redeemableBlocks,
    blocksValue: blocksValue,
    readyValue: readyValue,
    blockPoints: BLOCK_POINTS,
    blockValue: BLOCK_VALUE,
    legacyBlockValue: LEGACY_BLOCK_VALUE,
    referralBonus: REFERRAL_BONUS,
    referralOff: REFERRAL_OFF,
    welcome: welcome,
    review: review,
    birthday: birthday,
    setBirthMonth: setBirthMonth,
    claimWelcome: claimWelcome,
    refCode: function () { return data.refCode; },
    share: share,
    shareLink: shareLink,
    open: openModal,
    refresh: refreshLive,
    live: LIVE
  };
})();
