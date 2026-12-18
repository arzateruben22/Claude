/* Lumevina — appointment scheduler
   Client-side booking for every service except gift certificates,
   including MULTI-SERVICE sessions: add several services (say, a
   Brazilian wax + custom facial) and they book back-to-back as one
   block, with her 30 minutes of cleaning time after every appointment.
   Opening hours come from Evelyn's own settings (js/hours.js,
   edited in the dashboard): the usual week, days off, extra days she
   opens, and times she blocks out. Tuesday 12–7, Wednesday and Thursday
   11–7, Friday 10–5, Saturday 9:30–6; closed Sunday and Monday. With the Glow Membership switched on,
   extra Mondays for banked facials (js/extra-days.js) open to members
   first, everyone else from the Friday before.

   The day is a grid of 30-minute cells; each service occupies its
   rough duration (30 or 60 min) and a session needs consecutive
   free cells that never cross lunch. Capacity per day follows from
   the session length. Evelyn's own deposit for each service (her
   GlossGenius amounts, js/services.js) is collected in step two via the
   shared payment engine
   (js/payments.js — see its STRIPE INTEGRATION POINT).

   "Availability" is a labeled demo: a deterministic seed marks
   some cells busy so days look real, and the visitor's own
   bookings persist in localStorage and block those cells.

   LIVE (v3, js/site-config.js → shop filled in, booking on the site): the
   visit goes to functions/book, which prices it on the server, holds the
   time and opens Stripe's page for the deposit and the card on file (or
   books it at once for a member, or a signed-in client with a card already
   on file). Stripe sends them back with ?booked=<token>. Moving a booking
   from its email link (js/manage.js) uses the same calendar. A full day
   offers the waitlist. */

(function () {
  "use strict";
  var F_NAME = "Lumevina Aesthetics Spa";   /* the full name, on calendar invites */

  var STORAGE_KEY = "lumevina_bookings";

  var CELL = 30;
  /* Evelyn needs 30 minutes after every appointment to clean and sanitize
     the room, so no appointment starts within 30 minutes of another one
     ending, on either side. Several treatments booked together are one
     appointment: the 30 minutes come after the whole visit. It doesn't
     apply to times she blocks herself or to the end of her day. */
  var CLEAN = 30;
  /* Since Dec 7 2026 Evelyn sets that time per service in Studio → Services: minutes kept free before (prep) and after
     (clean-up, a break), CLEAN after and none before unless she changes it. Clients never see it: some start times
     just aren't offered. A visit of several treatments takes the longest of each. */
  var bufferOf = function (ids) {
    var ST = window.LumevinaServiceSettings;
    if (!ids) ids = stateIds();
    return ST && ST.buffers ? ST.buffers(ids) : { pre: 0, post: CLEAN };
  };
  /* the usual day, used when hours.js isn't on the page */
  var STD = { open: 11 * 60, close: 19 * 60, lunch: null, lunchEnd: null };
  var H = window.LumevinaHours || null;
  /* v2 switches (js/site-config.js): which held-back features are on,
     and whether Book buttons go to Evelyn's GlossGenius page instead */
  var feat = function (f) { return !window.LumevinaFeatures || window.LumevinaFeatures.on(f); };
  var GG = (function () {
    var b = window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.booking;
    return b && b.mode === "glossgenius" && /^https:\/\//.test(b.glossgenius || "") ? b.glossgenius : null;
  })();
  var SHOPCFG = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = !GG && /^https:\/\//.test(SHOPCFG.supabase || "") && !!SHOPCFG.key;
  /* functions/book: the client's own sign-in rides along when there is one */
  var bookApi = function (body) {
    var token = window.LumevinaAccount && window.LumevinaAccount.token ? window.LumevinaAccount.token() : "";
    return fetch(SHOPCFG.supabase.replace(/\/$/, "") + "/functions/v1/book", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOPCFG.key, Authorization: "Bearer " + (token || SHOPCFG.key) },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); });
  };

  /* rough 30-minute services; everything else books at 60 */
  var DUR30 = {
    "virtual-consultation": 1, "in-person-consultation": 1,
    "brow-wax-tweeze": 1, "upper-lip-wax": 1, "full-face-wax": 1,
    "sideburn-wax": 1, "hairline-wax": 1, "nose-wax": 1, "nostril-wax": 1,
    "underarm-wax": 1, "half-arm-wax": 1, "full-arm-wax": 1,
    "half-back-wax": 1, "half-leg-wax": 1, "full-stomach-wax": 1,
    "stomach-strip-wax": 1, "full-butt-wax": 1,
    "bikini-line-wax": 1, "extended-bikini-line": 1,
    "inner-thigh-add-on": 1, "brazilian-wax": 1, "wax-wednesday": 1
  };

  /* ── Service list, derived from the page's own products ── */
  var services = [];
  var byId = {};
  document.querySelectorAll(".add-to-cart").forEach(function (btn) {
    var id = btn.dataset.id;
    /* products and gift certificates go in the cart, not on the calendar */
    if (!id || /^(retail-|gift-)/.test(id) || byId[id]) return;
    var s = {
      id: id,
      name: btn.dataset.name,
      price: Number(btn.dataset.price),
      /* her own time and deposit for it (js/services.js, written into the menu) */
      dur: Number(btn.dataset.dur) || (DUR30[id] ? 30 : 60),
      deposit: Number(btn.dataset.deposit || 0)
    };
    byId[id] = s;
    services.push(s);
  });
  if (!services.length) return;
  services.sort(function (a, b) { return a.name.localeCompare(b.name); });
  /* Evelyn's deposits (dashboard → Deposits, js/service-settings.js): kept current while the page is open */
  var ALL = services.slice();
  var syncEdits = function () {
    var SVX = window.LUMEVINA_SERVICES;
    /* a service Evelyn added (js/service-settings.js puts its row on the page) */
    document.querySelectorAll(".add-to-cart[data-id], .wax-book[data-id]").forEach(function (btn) {
      var id = btn.dataset.id;
      if (!id || /^(retail-|gift-)/.test(id) || ALL.some(function (x) { return x.id === id; })) return;
      ALL.push({ id: id, name: btn.dataset.name, price: Number(btn.dataset.price), dur: Number(btn.dataset.dur) || 60, deposit: Number(btn.dataset.deposit || 0) });
    });
    ALL = ALL.filter(function (s) { return !SVX || SVX.get(s.id) || !/^x-/.test(s.id); });
    if (typeof convertWaxAdd === "function" && typeof CAL_ICON === "string") document.querySelectorAll(".wax-add").forEach(convertWaxAdd);
    ALL.forEach(function (s) {
      s.deposit = window.LumevinaServiceSettings ? window.LumevinaServiceSettings.deposit(s.id) : s.deposit;
      var info = SVX && SVX.get(s.id), hide = !!(info && info.hidden);
      if (info && info.price != null) s.price = Number(info.price);
      if (info && info.name) s.name = info.name;
      if (info && info.min) s.dur = Math.max(5, Math.round(info.min));   // her real minutes (Dec 11 2026)
      if (hide) delete byId[s.id]; else byId[s.id] = s;
    });
    services.length = 0;
    ALL.forEach(function (s) { if (byId[s.id] === s) services.push(s); });
  };
  syncEdits();
  /* her changes in Studio reach the booking page while it's open: a deleted service's card goes (Dec 8 2026) */
  var rebuildCards = null;
  if (window.LumevinaServiceSettings) window.LumevinaServiceSettings.onChange(function () { syncEdits(); if (rebuildCards) rebuildCards(); });

  /* ── Modal elements ── */
  var overlay = document.querySelector(".booking-overlay");
  var modal = document.querySelector(".booking-modal");
  if (!overlay || !modal) return;
  var formView = modal.querySelector(".booking-form-view");
  var successView = modal.querySelector(".booking-success");
  var chipsEl = modal.querySelector(".booking-chips");
  var metaEl = modal.querySelector(".booking-meta");
  var daysEl = modal.querySelector(".booking-days");
  var slotsEl = modal.querySelector(".booking-slots");
  var nameInput = modal.querySelector("#bk-name");
  var phoneInput = modal.querySelector("#bk-phone");
  var smsCheck = modal.querySelector("#bk-sms");
  var liveNote = modal.querySelector(".bk-live-note");
  if (LIVE) { modal.classList.add("is-live"); if (liveNote) liveNote.hidden = false; }
  var emailInput = modal.querySelector("#bk-email");
  var confirmBtn = modal.querySelector(".booking-confirm");
  var statusEl = modal.querySelector(".booking-status");
  var summaryEl = modal.querySelector(".booking-summary");
  var previewEl = modal.querySelector(".session-preview");
  var costsEl = modal.querySelector(".session-costs");

  var pay = window.LumevinaPayments;
  var payView = modal.querySelector(".booking-pay-view");
  var payLines = modal.querySelector(".booking-lines");
  var depositAmtEl = modal.querySelector(".booking-deposit-amt");
  var payBtn = modal.querySelector(".booking-pay");
  var payStatus = modal.querySelector(".booking-pay-status");
  /* the box to tick, above the button that confirms: the FAQs and the booking policies (js/policy-sheet.js) */
  var policyAck = modal.querySelector(".bk-policy-input"), policyBox = modal.querySelector(".bk-policy-ack");
  var ackMessage = "Please tick “I’ve read and agree to the booking policies” above the button.";
  if (policyAck) policyAck.addEventListener("change", function () {
    policyBox.classList.remove("is-missing");
    if (payStatus.textContent === ackMessage) payStatus.textContent = "";
  });
  var backBtn = modal.querySelector(".booking-back");
  var consentView = modal.querySelector(".booking-consent-view");
  var consentContinue = modal.querySelector(".booking-consent-continue");
  var consentBack = modal.querySelector(".consent-back");
  var consentTerms = modal.querySelector(".consent-terms");
  var consentSign = modal.querySelector("#bk-consent-sign");
  var consentStatus = modal.querySelector(".booking-consent-status");
  var cardNameInput = modal.querySelector("#bk-card-name");
  var cardInput = modal.querySelector("#bk-card");
  var expiryInput = modal.querySelector("#bk-expiry");
  var cvcInput = modal.querySelector("#bk-cvc");
  pay.bindCardFields(cardInput, expiryInput, cvcInput);

  /* saved card on file */
  var cardFields = modal.querySelector(".booking-card-fields");
  var savedCardWrap = modal.querySelector(".saved-card");
  var savedCardInfo = modal.querySelector(".saved-card-info");
  var savedCardChange = modal.querySelector(".saved-card-change");
  var saveCardCheck = modal.querySelector("#bk-save-card");
  var usingSavedCard = false;

  /* Glow Rewards (js/rewards.js): earning and redemption */
  var rw = window.LumevinaRewards;
  var redeemRow = modal.querySelector(".rw-redeem");
  var redeemCheck = modal.querySelector("#bk-use-points");
  var redeemText = modal.querySelector(".rw-redeem-text");
  var earnedEl = modal.querySelector(".rw-earned");
  var refNoteEl = modal.querySelector(".rw-ref-note");
  var refField = modal.querySelector(".rw-ref-field");
  /* a friend's shared link (…/?ref=GLOW-XXXX): remember the code for their first booking */
  var incomingRef = (function () {
    try {
      var r = new URLSearchParams(location.search).get("ref");
      if (r && /^GLOW-[A-Z0-9]{4}$/i.test(r)) localStorage.setItem("lumevina_ref_in", r.toUpperCase());
      return localStorage.getItem("lumevina_ref_in");
    } catch (e) { return null; }
  })();
  var refInput = modal.querySelector("#bk-ref");
  /* the code field says whether the code counts, and the price updates as it's typed */
  var refHint = modal.querySelector(".rw-ref-hint");
  var paintRefHint = function () {
    if (!refHint) return;
    var c = refInput.value.trim().toUpperCase();
    if (c && holidayActive()) {   /* one promotion per booking: a friend's code can't go on a holiday special */
      refHint.textContent = "Only one promotion or reward may be applied per booking or order. Your holiday special is already applied.";
      refHint.classList.remove("is-ok"); return;
    }
    refHint.textContent = !c ? "A friend’s code takes $15 off your first visit."
      : referralCode() ? "✓ $15 off your first visit"
      : (rw && c === rw.refCode()) ? "That’s your own code: share it with a friend instead."
      : "Codes look like GLOW-AB12.";
    refHint.classList.toggle("is-ok", !!referralCode());
  };
  refInput.addEventListener("input", function () { paintRefHint(); renderPreview(); });
  var calBtn = modal.querySelector(".booking-cal");
  var gcalLink = modal.querySelector(".booking-gcal");
  var intakeBtn = modal.querySelector(".booking-intake-open");
  var intakeStatusEl = modal.querySelector(".booking-intake-status");
  var pendingBlocks = 0;
  var lastBooking = null;
  var consentSignature = null;
  var rescheduleNote = modal.querySelector(".booking-reschedule-note");
  var repickView = modal.querySelector(".booking-repick");
  var repickList = modal.querySelector(".repick-list");
  var rescheduleMode = false;
  var rescheduleIndex = -1;
  var CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;   /* her policy: js/policy.js */

  /* gift certificate redemption (applied against the deposit) */
  var giftToggle = modal.querySelector(".gift-redeem-toggle");
  var giftBody = modal.querySelector(".gift-redeem-body");
  var giftInput = modal.querySelector(".gift-redeem-input");
  var giftApplyBtn = modal.querySelector(".gift-redeem-apply");
  var giftStatus = modal.querySelector(".gift-redeem-status");
  var giftCode = null;
  var giftApplied = 0;
  var giftIsService = false;   /* a treatment gift prepays the whole service */

  /* ── Session state ── */
  var state = {
    services: [byId["new-client-consultation"] || services[0]],
    dayKey: null,
    slot: null
  };

  var totalDur = function () {
    return state.services.reduce(function (a, s) { return a + s.dur; }, 0);
  };

  var totalPrice = function () {
    return state.services.reduce(function (a, s) { return a + s.price; }, 0);
  };

  /* ── Last-Minute Openings (js/flash.js) ──
     Evelyn sets each opening by hand: a day, an exact time, a treatment, a
     flash price (or another offer) and who it's for. The calendar no longer
     stars a time by itself (Evelyn, Nov 30 2026: openings are hers to switch
     on). An opening's exact time (1:15 PM) joins the day's half-hour times
     for the clients it's for, marked ✦ (candidateStarts). */
  var FLASH_OFF = 0.10;
  var autoFlash = false;   /* the old automatic starred time, kept off */

  /* the day's one starred time for a session of this length, or null */
  var flashFor = function (dayKey, dur) {
    if (!autoFlash) return null;
    var userSet = userBusyCells(dayKey);
    var opts = candidateStarts(dur, dayKey).filter(function (t) {
      if (tooSoon(dayKey, t)) return false;
      return blockFree(dayKey, t, dur, userSet);
    });
    if (!opts.length) return null;
    var str = dayKey + ":flash";
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return opts[h % opts.length];
  };

  var flashStart = function () {
    if (!state.dayKey || !state.services.length) return null;
    return flashFor(state.dayKey, totalDur());
  };

  /* new or returning: what they chose in the Book section, else whether they've booked before (null: not known) */
  var isNewClient = function () {
    if (state.clientType === "new") return true;
    if (state.clientType === "returning") return false;
    return loadBookings().length > 0 ? false : null;
  };
  /* true / false / null from "new" / "returning" / not said (what the Book section and an opening's card pass in) */
  var asNew = function (t) { return t === "new" ? true : t === "returning" ? false : null; };
  var stateIds = function () { return state.services.map(function (s) { return s.id; }); };
  /* the opening for this exact day and time that fits these treatments and this client:
     its incentive applies by itself, from its card or from the regular calendar */
  var currentOffer = function () {
    var F = window.LumevinaFlash;
    if (!F || rescheduleMode || state.slot === null || !state.dayKey) return null;
    return F.match(state.dayKey, state.slot, state.services.map(function (s) { return s.id; }), isNewClient());
  };
  /* an opening with a perk is the visit's one promo; one with no incentive leaves their rewards free */
  var manualFlash = function () { var o = currentOffer(); return !!o && o.incentive.type !== "none"; };

  var flashActive = function () {
    return state.slot !== null && (state.slot === flashStart() || manualFlash());
  };

  /* ── Glow Membership: a banked facial covers its plan's treatment, and
     anything else booked in the same visit is 15% off (js/membership.js) ── */
  var memberUse = true;          /* the client can untick it to pay instead */
  var memberRecord = function () {
    var LM = window.LumevinaMembership;
    if (!LM || rescheduleMode || giftIsService) return null;
    var email = emailInput.value.trim() ||
      ((window.LumevinaAccount && window.LumevinaAccount.current()) || {}).email;
    var r = email ? LM.get(email) : null;
    return LM.usable(r) ? r : null;
  };
  var memberService = function () {
    var r = memberRecord();
    if (!r) return null;
    var LM = window.LumevinaMembership;
    for (var i = 0; i < state.services.length; i++) {
      if (LM.covers(r, state.services[i].id)) return state.services[i];
    }
    return null;
  };
  var memberActive = function () { return memberUse && !!memberService(); };
  var memberCovered = function () { return memberActive() ? memberService().price : 0; };

  /* everything the client actually pays for this visit */
  var payablePrice = function () { return totalPrice() - memberCovered(); };

  /* the holiday special (js/holiday.js): $20 off each special service on a visit Dec 18–Jan 31 booked Dec 18–31. Not with a flash
     time, a member's covered facial, a gift that prepays a service or a reschedule; the server prices it again and decides. */
  var holidayDiscount = function () {
    if (!HOL || !state.dayKey || rescheduleMode || giftIsService || memberActive() || flashActive()) return 0;
    return state.services.reduce(function (a, s) {
      var p = HOL.specialPrice(s.id, state.dayKey);
      return a + (p != null && s.price > p / 100 ? s.price - p / 100 : 0);
    }, 0);
  };
  var holidayActive = function () { return holidayDiscount() > 0; };
  /* Glow Premium in the holiday window: a complimentary skincare gift with the full-price treatment. It is one of the "one offer"
     choices (picked for them first), so a welcome reward, a birthday treat or Glow Points can be chosen instead, never both. */
  var glowGiftOk = function () {
    if (!HOL || !state.dayKey || rescheduleMode || giftIsService || flashActive()) return false;
    if (!HOL.facialsBookingOpen() || !HOL.facialVisitOk(state.dayKey)) return false;
    return state.services.some(function (s) { return HOL.glowGift.indexOf(s.id) !== -1 && !(memberActive() && memberService().id === s.id); });
  };

  var flashDiscount = function () {
    var o = currentOffer();
    if (o) return window.LumevinaFlash.discount(o, payablePrice(), state.services.map(function (s) { return { id: s.id, price: s.price }; }), memberActive() ? memberService().id : null);
    return flashActive() ? Math.round(payablePrice() * FLASH_OFF * 100) / 100 : 0;
  };
  var offerLabel = function () { var o = currentOffer(); return o ? window.LumevinaFlash.label(o) : ""; };

  /* the member's 15% off the rest of the visit: it counts as the visit's one discount
     (Evelyn, Nov 30: members earn points and use rewards, but nothing combines) */
  /* ProCell is outside the memberships (Nov 30 2026): never covered, discounted or deposit-free */
  var procellOf = function (s) { var LM = window.LumevinaMembership; return !!(LM && LM.excluded && LM.excluded(s.id)); };
  var memberExtrasRaw = function () {
    if (!memberActive() || flashActive()) return 0;
    var LM = window.LumevinaMembership;
    var rate = LM.extrasFor ? LM.extrasFor(memberRecord()) : LM.extrasRate;   /* Glow's 15%; Glow Premium's upgrades are in the facial */
    var base = payablePrice() - state.services.filter(procellOf).reduce(function (a, s) { return a + s.price; }, 0);
    return Math.max(0, Math.round(base * rate * 100) / 100);
  };
  var memberExtrasOff = function () { return activeReward() === "member" ? memberExtrasRaw() : 0; };

  /* ── Rewards: one reward or promo per visit (js/rewards.js) ──
     flash      the time is a flash opening: 10% off, and that's the visit's promo
     referral   a friend's code: $15 off a first full-price facial booked online
     welcome    $10 off the first $75+ booking, once, with a profile
     birthday   in the birthday month: the Custom Facial + Dermaplaning at the Custom Facial's price
     points     Glow Points on the deposit (chosen on the deposit step)
     member     a member's 15% off the rest of the visit (also counts as the one discount)
     A reward picked by hand wins; otherwise the member discount, a friend's code,
     the welcome, then the birthday treat apply by themselves. */
  var REF_OFF = 15;
  var rewardChoice = null;   /* null = pick for me; "none" = no reward this time */
  var isFacial = function (s) { var m = MENU && MENU.get ? MENU.get(s.id) : null; return !!m && m.sector === "facials"; };
  var referralCode = function () {
    var c = refInput.value.trim().toUpperCase();
    return !refField.hidden && /^GLOW-[A-Z0-9]{4}$/.test(c) && !(rw && c === rw.refCode()) ? c : null;
  };
  var birthdayDiff = function () {
    if (!rw || !rw.birthday) return 0;
    var hasFacial = state.services.some(function (s) { return s.id === rw.birthday.facial; });
    var base = byId[rw.birthday.base];
    var facial = byId[rw.birthday.facial];
    return hasFacial && base && facial && !memberActive() ? Math.max(0, facial.price - base.price) : 0;   /* not for members: they have their own perks */
  };
  /* what each reward could take off right now, before any is applied */
  var rewardOptions = function () {
    var out = [];
    if (!rw || rescheduleMode || giftIsService || !state.services.length || holidayActive()) return out;   /* one promo per visit */
    var room = Math.max(0, payablePrice());
    if (glowGiftOk()) out.push({ id: "holiday_gift", label: "Holiday gift: a complimentary luxury skincare gift with your Glow Premium Facial", off: 0 });
    if (memberExtrasRaw() > 0) out.push({ id: "member", label: "Member 15% off the rest of this visit", off: memberExtrasRaw() });
    if (referralCode() && state.services.some(isFacial)) out.push({ id: "referral", label: "Friend's code: $" + REF_OFF + " off your first facial", off: Math.min(REF_OFF, room) });
    if (rw.welcome && rw.welcome.eligible(payablePrice())) out.push({ id: "welcome", label: "Welcome reward: $" + rw.welcome.off + " off", off: Math.min(rw.welcome.off, room) });
    if (rw.birthday && rw.birthday.available(state.dayKey) && birthdayDiff() > 0) out.push({ id: "birthday", label: "Birthday treat: free add-on", off: Math.min(birthdayDiff(), room) });
    return out;
  };
  var activeReward = function () {
    if (flashActive()) return "flash";
    if (holidayActive()) return "holiday";
    if (rewardChoice === "points") return "points";
    var opts = rewardOptions();
    var has = function (id) { return opts.some(function (o) { return o.id === id; }); };
    if (rewardChoice === "none") return null;
    if (rewardChoice && has(rewardChoice)) return rewardChoice;
    return has("holiday_gift") ? "holiday_gift" : has("member") ? "member" : has("referral") ? "referral" : has("welcome") ? "welcome" : has("birthday") ? "birthday" : null;
  };
  var rewardOff = function (id) {
    if (activeReward() !== id) return 0;
    var o = rewardOptions().filter(function (x) { return x.id === id; })[0];
    return o ? o.off : 0;
  };
  var referralOff = function () { return rewardOff("referral"); };
  var welcomeOff = function () { return rewardOff("welcome"); };
  var birthdayOff = function () { return rewardOff("birthday"); };

  var sessionTotal = function () { return payablePrice() - flashDiscount() - holidayDiscount() - memberExtrasOff() - referralOff() - welcomeOff() - birthdayOff(); };

  /* a current member books with no deposit: the card on file holds it */
  var visitorMember = function () {
    var LM = window.LumevinaMembership;
    if (!LM) return false;
    var email = emailInput.value.trim() || ((window.LumevinaAccount && window.LumevinaAccount.current()) || {}).email;
    return !!(email && LM.isMember(LM.get(email)));
  };
  /* her deposit for each service booked (0 for some), never more than the total */
  var depositDue = function () {
    /* members book without a deposit, except ProCell, which keeps its usual deposit */
    var d = state.services.filter(function (s) { return !visitorMember() || procellOf(s); }).reduce(function (a, s) { return a + (s.deposit || 0); }, 0);
    return Math.max(0, Math.min(d, sessionTotal()));
  };

  /* ── Time helpers ── */
  var fmtTime = function (mins) {
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    var ampm = h >= 12 ? "PM" : "AM";
    var hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ":" + (m < 10 ? "0" + m : m) + " " + ampm;
  };

  var dateKey = function (d) {
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  };

  /* Online booking needs 12 hours' notice (Evelyn, Dec 2026); the server holds the same line (book/index.ts).
     Worked out in studio time (Los Angeles), so a phone in another time zone sees the same times. */
  var LEAD_HOURS = 12;
  var laParts = function (ms) {
    var p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { key: p.year + "-" + p.month + "-" + p.day, mins: Number(p.hour) * 60 + Number(p.minute) };
  };
  var tooSoon = function (key, mins) {
    var edge = laParts(Date.now() + LEAD_HOURS * 3600000);
    return key < edge.key || (key === edge.key && mins < edge.mins);
  };

  /* deterministic pseudo-availability, per 30-minute cell */
  /* LIVE (js/site-config.js → booking.availability): every taken stretch of
     each day, from both calendars at once — website bookings and her Google
     Calendar, which carries her GlossGenius appointments
     (server/functions/availability). Read on load, when the page comes back
     into view, and every two minutes; the server checks again before any
     deposit, so a time taken a moment ago can't be booked twice. */
  var AV = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.booking && window.LUMEVINA_CONFIG.booking.availability) ||
    (LIVE ? SHOPCFG.supabase.replace(/\/$/, "") + "/functions/v1/availability" : "");
  var liveBusy = null;
  var liveTaken = function (dayKey, start, dur, buf) {
    /* every taken stretch already includes the time she keeps around it (server/functions/availability);
       this visit adds its own prep before and clean-up after */
    return (liveBusy && liveBusy[dayKey] || []).some(function (b) { return start - buf.pre < b[1] && start + dur + buf.post > b[0]; });
  };
  /* ── Holiday specials (Dec 2026, js/holiday.js: California time, the server decides) ──
     While booking is open (Dec 18–31) the five special services can be booked for any day through Jan 31 2027, even past the usual
     month ahead; a visit in that window is priced at the holiday price, locked in once booked. One promo per visit: no rewards,
     points, flash price or membership discount on top of it. */
  var HOL = window.LumevinaHoliday;
  var holidayId = function (id) { return !!(HOL && (HOL.specials[id] || HOL.glowGift.indexOf(id) !== -1)); };   /* the four specials, and Glow Premium (its gift) */
  var holidayEnd = function (ids) {
    if (!HOL || !HOL.facialsBookingOpen() || !(ids || []).some(holidayId)) return null;
    var p = HOL.facials.visitTo.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]);
  };
  /* the last day a visit with these services can be booked: a month ahead, or Jan 31 for a holiday special while booking is open */
  var lastBookableFor = function (ids) {
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate()); t.setDate(t.getDate() + BOOK_AHEAD_DAYS);
    var e = holidayEnd(ids);
    return e && e > t ? e : t;
  };
  var pullBusy = function () {
    if (!AV || !window.fetch) return;
    var from = new Date(), to = new Date();
    to.setDate(to.getDate() + BOOK_AHEAD_DAYS + 1);
    var hEnd = holidayEnd(HOL ? Object.keys(HOL.specials) : []);   /* the specials reach Jan 31: ask for those days too */
    if (hEnd && hEnd >= to) { to = hEnd; }
    var k = function (d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
    fetch(AV + (AV.indexOf("?") === -1 ? "?" : "&") + "from=" + k(from) + "&to=" + k(to))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        liveBusy = j.busy || {};
        document.dispatchEvent(new CustomEvent("lumevina:availability"));
      })
      .catch(function () { /* unreachable: times show as open; the server still refuses a taken one */ });
  };
  if (AV) {
    setTimeout(pullBusy, 0);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) pullBusy(); });
    setInterval(function () { if (!document.hidden) pullBusy(); }, 120000);
  }

  var cellSeedBusy = function (dayKey, cell) {
    if (AV) return false;   /* live: real bookings only, no sample busy times */
    /* the demo's sample busy times never cover one of Evelyn's openings: she opened that time on purpose */
    var F = window.LumevinaFlash;
    if (F && F.near && F.near(dayKey, cell)) return false;
    var str = dayKey + ":c:" + cell;
    var h = 0;
    for (var i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    /* an extra day was opened on purpose, so it starts emptier */
    return (h % 100) < (extraKind(keyDate(dayKey)) ? 10 : 22);
  };

  /* ── extra Mondays (js/extra-days.js): only with the Glow Membership on,
     since they exist to clear banked facials ── */
  var XD = feat("membership") ? (window.LumevinaExtraDays || null) : null;

  /* ── the day's hours, or null when closed ── */
  var hoursOf = function (dayKey) {
    var d = keyDate(dayKey);
    var h = H ? H.hoursFor(d) : (d.getDay() === 0 || d.getDay() === 1 ? null : STD);
    if (!h && XD && XD.isExtra(d) && !(H && H.isOff(d))) h = STD;
    return h;
  };
  /* "monday" for a members' extra Monday, "day" for a day Evelyn opened, or "" */
  var extraKind = function (d) {
    if (H && H.isExtra(d)) return "day";
    if (XD && XD.isExtra(d) && !(H && H.isOff(d)) && !(H ? H.hoursFor(d) : false)) return "monday";
    return "";
  };
  var keyDate = function (key) {
    var p = String(key).split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]);
  };
  /* anyone with a membership (banked facial or not) gets first look */
  var visitorIsMember = function () {
    var LM = window.LumevinaMembership;
    if (!LM) return false;
    var email = emailInput.value.trim() ||
      ((window.LumevinaAccount && window.LumevinaAccount.current()) || {}).email;
    return !!email && LM.isMember(LM.get(email));
  };
  var lockedForVisitor = function (d) { return !!XD && XD.membersOnly(d) && !visitorIsMember(); };

  var loadBookings = function () {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch (err) { return []; }
  };

  var saveBooking = function (b) {
    var all = loadBookings();
    all.push(b);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); }
    catch (err) { /* private mode */ }
  };

  /* cells occupied by the visitor's own bookings on a given day */
  var userBusyCells = function (dayKey) {
    var set = {};
    loadBookings().forEach(function (b) {
      if (b.date !== dayKey || b.cancelled) return;   /* a booking Evelyn cancelled in the Studio frees its time */
      var d = b.dur ||
        (byId[b.service] ? byId[b.service].dur : 60);
      /* an appointment on an exact time (a Last-Minute Opening at 1:15) fills the half-hour cells it touches */
      for (var t = Math.floor(b.time / CELL) * CELL; t < b.time + d; t += CELL) set[t] = true;
    });
    return set;
  };

  var overlapsLunch = function (start, dur, h) {
    return h.lunch != null && start < h.lunchEnd && start + dur > h.lunch;
  };
  /* a time Evelyn blocked out in the dashboard */
  var overlapsBlock = function (dayKey, start, dur) {
    return !!H && (H.allBlocksFor || H.blocksFor)(dayKey).some(function (b) { return start < b[1] && start + dur > b[0]; });
  };

  /* a session block fits if the day is open, every cell is free,
     and it stays clear of lunch and anything blocked out */
  var blockFree = function (dayKey, start, dur, userSet, ids) {
    var h = hoursOf(dayKey), buf = bufferOf(ids);
    if (!h || start < h.open || start + dur > h.close) return false;
    /* an existing appointment can't be moved into one of the Last-Minute Openings */
    if (rescheduleMode && window.LumevinaFlash && window.LumevinaFlash.holds(dayKey, start, dur)) return false;
    if (overlapsLunch(start, dur, h) || overlapsBlock(dayKey, start, dur) || liveTaken(dayKey, start, dur, buf)) return false;
    /* the appointment, plus her cleaning time before (after the last client)
       and after (before the next one) */
    /* from the cell the cleaning before it begins in: an exact time (1:15) starts inside a half-hour cell */
    for (var t = Math.floor((start - Math.max(buf.pre, CLEAN)) / CELL) * CELL; t < start + dur + buf.post; t += CELL) {
      if (cellSeedBusy(dayKey, t) || userSet[t]) return false;
    }
    return true;
  };

  /* every start time the day's hours allow for a session this long: the half hours, plus (when the treatments and the kind of
     client are given) the exact times Evelyn opened that day for them. Moving an existing appointment never gets them. */
  var candidateStarts = function (dur, dayKey, ids, isNew) {
    var out = [], h = hoursOf(dayKey);
    if (!h) return out;
    for (var t = h.open; t + dur <= h.close; t += CELL) {
      if (overlapsLunch(t, dur, h)) continue;
      out.push(t);
    }
    var F = window.LumevinaFlash;
    if (F && F.slots && ids && ids.length && !rescheduleMode) {
      F.slots(dayKey, ids, isNew).forEach(function (t) {
        if (t % CELL && out.indexOf(t) === -1 && t >= h.open && t + dur <= h.close && !overlapsLunch(t, dur, h)) out.push(t);
      });
      out.sort(function (a, b) { return a - b; });
    }
    return out;
  };

  var dayCapacity = function (dur, h) {
    /* how many sessions of this length fit in a usual day, either side of lunch */
    h = h || STD;
    if (h.lunch == null) return Math.floor((h.close - h.open) / dur);
    return Math.floor((h.lunch - h.open) / dur) + Math.floor((h.close - h.lunchEnd) / dur);
  };
  /* the usual day: the first open weekday in Evelyn's week */
  var usualHours = function () {
    var w = H ? H.week() : [null, null, STD, STD, STD, STD, STD];
    for (var i = 2; i < 9; i++) if (w[i % 7]) return w[i % 7];
    return STD;
  };

  /* ── Rendering ── */

  /* earliest bookable start for the current day & session length —
     it anchors the rail's clock times before a slot is chosen */
  var projectedStart = function () {
    if (!state.dayKey || !state.services.length) return (hoursOf(state.dayKey || dateKey(new Date())) || usualHours()).open;
    var dur = totalDur();
    var userSet = userBusyCells(state.dayKey);
    var starts = candidateStarts(dur, state.dayKey);
    for (var i = 0; i < starts.length; i++) {
      var t = starts[i];
      if (tooSoon(state.dayKey, t)) continue;
      if (blockFree(state.dayKey, t, dur, userSet)) return t;
    }
    return (hoursOf(state.dayKey) || usualHours()).open;
  };

  /* the session builder is a mini calendar: services stack as
     proportional back-to-back blocks with a clock start time beside
     each one — projected from the day's earliest opening while
     composing (1:00 PM, then 1:30 PM, then 2:30 PM…), locked to the
     chosen time once a slot is picked */
  var renderChips = function () {
    chipsEl.textContent = "";
    if (!state.services.length) {
      var none = document.createElement("p");
      none.className = "mini-empty";
      none.textContent = "No services yet. Go back to Services to pick one.";
      chipsEl.appendChild(none);
      return;
    }
    var projected = state.slot === null;
    var anchor = projected ? projectedStart() : state.slot;
    var offset = 0;
    state.services.forEach(function (s, i) {
      var row = document.createElement("div");
      row.className = "mini-row";
      var time = document.createElement("span");
      time.className = "mini-time" + (projected ? " mini-time-proj" : "");
      time.textContent = fmtTime(anchor + offset);
      var block = document.createElement("div");
      block.className = "mini-block tl-tint-" + ((i % 5) + 1);
      block.style.minHeight = (s.dur * 0.6 + 16) + "px";
      var info = document.createElement("span");
      info.className = "mini-info";
      var nm = document.createElement("strong");
      nm.textContent = s.name;
      var meta = document.createElement("span");
      meta.className = "mini-meta";
      meta.textContent = s.dur + " min · " + pay.money(s.price);
      info.appendChild(nm);
      info.appendChild(meta);
      var x = document.createElement("button");
      x.type = "button";
      x.className = "mini-x";
      x.textContent = "×";
      x.setAttribute("aria-label", "Remove " + s.name + " from this session");
      x.addEventListener("click", function () {
        state.services.splice(i, 1);
        state.slot = null;
        renderAll();
      });
      block.appendChild(info);
      block.appendChild(x);
      row.appendChild(time);
      row.appendChild(block);
      chipsEl.appendChild(row);
      offset += s.dur;
    });
    var endRow = document.createElement("div");
    endRow.className = "mini-row mini-end";
    var endTime = document.createElement("span");
    endTime.className = "mini-time" + (projected ? " mini-time-proj" : "");
    endTime.textContent = fmtTime(anchor + offset);
    var endLbl = document.createElement("span");
    endLbl.className = "mini-meta";
    endLbl.textContent = projected
      ? "session ends · earliest opening shown — pick your time below"
      : "session ends — you float out ✨";
    endRow.appendChild(endTime);
    endRow.appendChild(endLbl);
    chipsEl.appendChild(endRow);
  };

  var setConfirmLabel = function (withDeposit) {
    /* one button, two jobs: new booking → deposit · rescheduling → confirm move */
    confirmBtn.querySelector(".btn-mb-inner").textContent = rescheduleMode
      ? "Confirm new time"
      : (withDeposit && memberActive() && depositDue() === 0) ? "Continue · nothing due today"
      : (withDeposit ? "Continue to deposit · " + pay.money(depositDue())
                     : "Continue to deposit");
  };

  var renderMeta = function () {
    var n = state.services.length;
    if (!n) {
      metaEl.textContent = "Add at least one service to build your session.";
      setConfirmLabel(false);
      return;
    }
    var dur = totalDur();
    metaEl.textContent =
      (n > 1 ? n + " services, back to back · " : "") +
      dur + " min · " + pay.money(totalPrice()) +
      " · up to " + dayCapacity(dur, usualHours()) + " session" +
      (dayCapacity(dur, usualHours()) === 1 ? "" : "s") +
      " a day · " + (H ? H.summary() : "Tue–Sat, 8:00 AM–6:00 PM · lunch 12:00–12:30") +
      (XD && XD.label() ? ", plus " + XD.label() : "");
    setConfirmLabel(true);
  };

  /* ── The calendar ──
     A month at a time, about eight weeks ahead. Each open day shows how
     much is left for this session's length: plenty (a sage dot), a few
     left (how many), or full. Sundays and Mondays are closed unless
     Evelyn opened an extra Monday (js/extra-days.js). Arrow keys move
     between days, and the chosen day's times appear below. */
  var BOOK_AHEAD_DAYS = 31;      /* Evelyn: clients book up to a month ahead */
  var FEW_LEFT = 3;
  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var calMonth = null;            /* the 1st of the month on screen */

  var startOfDay = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  var lastBookable = function () { return lastBookableFor(stateIds()); };

  /* how many start times are still open that day for this session
     (null until a service is picked) */
  var openCount = function (d) {
    if (!state.services.length) return null;
    var key = dateKey(d), dur = totalDur();
    var userSet = userBusyCells(key);
    return candidateStarts(dur, key, stateIds(), isNewClient()).filter(function (t) {
      return !tooSoon(key, t) && blockFree(key, t, dur, userSet);
    }).length;
  };

  var dayInfo = function (d) {
    var kind = extraKind(d);
    var info = { date: d, key: dateKey(d), extra: !!kind, kind: kind, locked: false, count: null, state: "open" };
    if (d < startOfDay(new Date()) || d > lastBookable()) { info.state = "out"; return info; }
    if (!hoursOf(info.key)) { info.state = "closed"; return info; }
    info.locked = kind === "monday" && lockedForVisitor(d);
    info.count = openCount(d);
    if (info.count === 0) info.state = "full";
    else if (info.count !== null && info.count <= FEW_LEFT) info.state = "few";
    return info;
  };
  var bookable = function (info) { return info.state === "open" || info.state === "few"; };

  var firstOpenDay = function () {
    var d = startOfDay(new Date());
    for (var i = 0; i <= BOOK_AHEAD_DAYS; i++) {
      var info = dayInfo(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i));
      if (bookable(info) && !info.locked) return info.key;
    }
    return null;
  };

  var dayLabel = function (info) {
    var when = info.date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    if (info.state === "closed") return when + ", closed";
    if (info.state === "out") return when + ", not bookable yet";
    if (info.state === "full") return when + ", fully booked";
    var what = info.count === null ? "open"
      : info.count + (info.count === 1 ? " opening" : " openings") + (info.state === "few" ? " left" : "");
    if (info.kind === "monday") what += info.locked ? ", an extra Monday, members first" : ", an extra Monday";
    else if (info.kind === "day") what += ", an extra day";
    return when + ", " + what;
  };

  var pickDay = function (key, keepFocus) {
    state.dayKey = key;
    state.waitlistDay = dayInfo(keyDate(key)).state === "full" ? key : null;
    state.slot = null;
    renderDays();
    renderSlots();
    renderChips();
    renderPreview();
    if (keepFocus) {
      var b = daysEl.querySelector('.cal-day[data-key="' + key + '"]');
      if (b) b.focus();
    }
  };

  var moveMonth = function (dir, focusKey) {
    calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + dir, 1);
    renderDays();
    var b = focusKey && daysEl.querySelector('.cal-day[data-key="' + focusKey + '"]:not(:disabled)');
    (b || daysEl.querySelector('.cal-day[tabindex="0"]') || daysEl.querySelector(".cal-nav")).focus();
  };

  var renderDays = function () {
    /* keep the chosen day while it can still be booked, otherwise the first that can */
    var before = state.dayKey;
    /* a day that isn't bookable lets go, except a full one the client chose for the waitlist */
    if (state.dayKey && !bookable(dayInfo(keyDate(state.dayKey))) && !(state.waitlistDay === state.dayKey && !rescheduleMode)) state.dayKey = null;
    if (!state.dayKey) state.dayKey = firstOpenDay();
    var sel = state.dayKey ? keyDate(state.dayKey) : startOfDay(new Date());
    if (!calMonth || state.dayKey !== before) calMonth = new Date(sel.getFullYear(), sel.getMonth(), 1);

    var now = new Date();
    var firstMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    var endMonth = new Date(lastBookable().getFullYear(), lastBookable().getMonth(), 1);
    var todayKey = dateKey(now);

    daysEl.textContent = "";
    var cal = document.createElement("div");
    cal.className = "cal";

    var head = document.createElement("div");
    head.className = "cal-head";
    var nav = function (dir, label, on) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cal-nav";
      b.setAttribute("aria-label", label);
      b.innerHTML = dir < 0 ? "&#8249;" : "&#8250;";
      b.disabled = !on;
      b.addEventListener("click", function () { moveMonth(dir); });
      return b;
    };
    var title = document.createElement("p");
    title.className = "cal-title";
    title.id = "cal-title";
    title.setAttribute("aria-live", "polite");
    title.textContent = calMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    head.appendChild(nav(-1, "Previous month", calMonth > firstMonth));
    head.appendChild(title);
    head.appendChild(nav(1, "Next month", calMonth < endMonth));
    cal.appendChild(head);

    var grid = document.createElement("div");
    grid.className = "cal-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-labelledby", "cal-title");
    WEEKDAYS.forEach(function (w) {
      var s = document.createElement("span");
      s.className = "cal-wd";
      s.setAttribute("aria-hidden", "true");
      s.textContent = w;
      grid.appendChild(s);
    });
    for (var pad = 0; pad < calMonth.getDay(); pad++) {
      var gap = document.createElement("span");
      gap.className = "cal-gap";
      grid.appendChild(gap);
    }

    var days = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
    var focusable = null;
    for (var n = 1; n <= days; n++) {
      var info = dayInfo(new Date(calMonth.getFullYear(), calMonth.getMonth(), n));
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cal-day is-" + info.state + (info.extra && info.state !== "out" ? " is-extra" : "") +
        (info.locked ? " is-members" : "") + (info.key === todayKey ? " is-today" : "") +
        (info.key === state.dayKey ? " is-selected" : "");
      b.dataset.key = info.key;
      /* a full day still opens, to offer the waitlist (not while moving a booking) */
      b.disabled = !bookable(info) && !(info.state === "full" && !rescheduleMode);
      b.tabIndex = -1;
      b.setAttribute("aria-label", dayLabel(info));
      b.setAttribute("aria-pressed", String(info.key === state.dayKey));
      var num = document.createElement("span");
      num.className = "cal-num";
      num.textContent = n;
      var note = document.createElement("span");
      note.className = "cal-note";
      note.setAttribute("aria-hidden", "true");
      if (info.extra && bookable(info)) note.textContent = info.locked ? "Members" : "Extra";
      else if (info.state === "few") note.textContent = info.count + " left";
      else if (info.state === "full") note.textContent = "Full";
      b.appendChild(num);
      b.appendChild(note);
      if (info.key === state.dayKey) focusable = b;
      b.addEventListener("click", function () { pickDay(this.dataset.key, true); });
      grid.appendChild(b);
    }
    /* one day in the tab order: the chosen one, or the month's first open day */
    (focusable || grid.querySelector(".cal-day:not(:disabled)") || { tabIndex: 0 }).tabIndex = 0;

    grid.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      var from = e.target.closest && e.target.closest(".cal-day");
      if (!step || !from) return;
      e.preventDefault();
      var d = keyDate(from.dataset.key);
      for (var i = 0; i < 62; i++) {
        d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
        if (d < startOfDay(new Date()) || d > lastBookable()) return;
        if (!bookable(dayInfo(d))) continue;
        var key = dateKey(d);
        if (d.getMonth() !== calMonth.getMonth()) { moveMonth(d > calMonth ? 1 : -1, key); return; }
        var t = grid.querySelector('.cal-day[data-key="' + key + '"]');
        if (t) { from.tabIndex = -1; t.tabIndex = 0; t.focus(); }
        return;
      }
    });
    cal.appendChild(grid);

    var legend = document.createElement("p");
    legend.className = "cal-legend";
    legend.innerHTML = '<span><i class="cal-dot"></i>Open</span>' +
      '<span><i class="cal-dot is-few"></i>A few left</span>' +
      '<span>' + (H ? H.closedLabel() : "Closed Sundays and Mondays") +
      (XD && XD.label && XD.label() ? ", except extra Mondays" : "") + '</span>';
    cal.appendChild(legend);
    daysEl.appendChild(cal);
  };

  var slotsLabel = slotsEl.previousElementSibling;
  var renderSlots = function () {
    slotsEl.textContent = "";
    if (slotsLabel && slotsLabel.classList.contains("booking-label")) {
      slotsLabel.textContent = state.dayKey && state.services.length
        ? "Pick a time · " + keyDate(state.dayKey).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
        : "Pick a time";
    }
    if (!state.dayKey && state.services.length) {
      var none = document.createElement("p");
      none.className = "booking-open-note";
      none.textContent = "No openings for this session in the next eight weeks. Try a shorter session, or ask me about an extra day.";
      slotsEl.appendChild(none);
      return;
    }
    if (!state.services.length) {
      var empty = document.createElement("p");
      empty.className = "booking-open-note";
      empty.textContent = "Pick a service first to see available times.";
      slotsEl.appendChild(empty);
      return;
    }
    /* an extra Monday that's still members-only: say when it opens */
    var dayD = keyDate(state.dayKey);
    if (lockedForVisitor(dayD)) {
      var lock = document.createElement("div");
      lock.className = "booking-extra-lock";
      var lp = document.createElement("p");
      var lb = document.createElement("strong");
      lb.textContent = "Members book extra Mondays first.";
      lp.appendChild(lb);
      lp.appendChild(document.createTextNode(" I open these days to catch up on facials members have banked. " +
        "This one opens to everyone on " + XD.openToAllFrom(dayD).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) +
        ". Members: add the email on your membership below to book it now."));
      lock.appendChild(lp);
      var LMx = window.LumevinaMembership;
      if (LMx && LMx.plans && LMx.plans[0]) {
        var jn = document.createElement("button");
        jn.type = "button";
        jn.className = "linklike bk-upsell-go";
        jn.setAttribute("data-join", LMx.plans[0].id);   /* the join window opens from membership.js */
        jn.textContent = "See the Glow Membership →";
        jn.addEventListener("click", function () { closeModal(); });
        lock.appendChild(jn);
      }
      slotsEl.appendChild(lock);
      return;
    }
    /* a full day: the waitlist */
    if (dayInfo(dayD).state === "full") {
      var wl = waitBox(state.dayKey, "<strong>" + dayD.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) +
        " is full.</strong> Join the waitlist: if a time opens that day, you hear first, and the first to book it gets it.");
      slotsEl.appendChild(wl);
      return;
    }
    var dur = totalDur();
    var userSet = userBusyCells(state.dayKey);
    var fs = flashStart();
    var open = 0;
    var LF = window.LumevinaFlash;
    candidateStarts(dur, state.dayKey, stateIds(), isNewClient()).forEach(function (mins) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      var lm = LF && LF.match(state.dayKey, mins, stateIds(), isNewClient());   /* one of the Last-Minute Openings */
      btn.textContent = (mins === fs ? "⚡ " : lm ? "✦ " : "") + fmtTime(mins);
      var past = tooSoon(state.dayKey, mins);
      var free = blockFree(state.dayKey, mins, dur, userSet);
      /* a chosen time holds its whole block: any start that would
         cross it greys out until the session ends */
      var heldBySelection = state.slot !== null && mins !== state.slot &&
        mins < state.slot + dur && state.slot < mins + dur;
      if (past || !free) {
        btn.disabled = true;
        btn.classList.add("taken");
      } else if (heldBySelection) {
        btn.disabled = true;
        btn.classList.add("held");
      } else {
        open++;
        btn.addEventListener("click", function () {
          /* tap the selected time again to release the block */
          state.slot = (state.slot === mins) ? null : mins;
          statusEl.textContent = "";
          renderChips();
          renderSlots();
          renderPreview();
        });
      }
      if (mins === fs && !btn.disabled) {
        btn.classList.add("flash");
        btn.title = "Flash opening — 10% off this session";
      } else if (lm && !btn.disabled) {
        btn.classList.add("flash");
        btn.title = "Last-Minute Opening" + (LF.label(lm) ? ": " + LF.label(lm) : "");
      }
      if (state.slot === mins && !btn.disabled) {
        btn.classList.add("selected");
        btn.title = "Tap again to unselect";
      }
      slotsEl.appendChild(btn);
    });
    var note = document.createElement("p");
    note.className = "booking-open-note";
    note.textContent = open + " opening" + (open === 1 ? "" : "s") +
      " for this " + dur + "-minute session" +
      (fs !== null ? " · ⚡ the starred time books at 10% off" : "") +
      (extraKind(dayD) === "monday" ? " · an extra Monday, opened for banked facials"
        : extraKind(dayD) === "day" ? " · an extra day I opened" : "");
    slotsEl.appendChild(note);
  };

  /* money summary once a time is chosen — the mini calendar above
     carries the timeline */
  var renderPreview = function () {
    if (typeof paintNext === "function") paintNext();
    if (state.slot === null || !state.services.length) {
      previewEl.hidden = true;
      return;
    }
    previewEl.hidden = false;

    costsEl.textContent = "";
    var addRow = function (label, value, cls) {
      var li = document.createElement("li");
      if (cls) li.className = cls;
      var l = document.createElement("span");
      l.textContent = label;
      var v = document.createElement("span");
      v.textContent = value;
      li.appendChild(l);
      li.appendChild(v);
      costsEl.appendChild(li);
    };
    /* the chosen time leads, so it reads right even when the sheet opens
       scrolled to this summary (from the homepage's Start here card) */
    addRow(keyDate(state.dayKey).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
      fmtTime(state.slot), "sc-when");
    state.services.forEach(function (s, i) {
      var info = window.LUMEVINA_SERVICES && window.LUMEVINA_SERVICES.get(s.id);
      addRow((i && info && info.addon ? "Add-on · " : "") + s.name, pay.money(s.price));
    });
    addRow("Appointment length", totalDur() + " min", "sc-len");
    if (memberActive()) {
      addRow("Membership facial — included", "−" + pay.money(memberCovered()), "sc-member");
    }
    if (flashDiscount() > 0) {
      addRow("Last-minute opening — " + offerLabel(), "−" + pay.money(flashDiscount()), "sc-flash");
    } else if (currentOffer() && offerLabel()) {
      addRow("Last-minute opening — " + offerLabel(), "Included", "sc-flash");
    }
    if (memberExtrasOff() > 0) {
      addRow("Member 15% off the rest of this visit", "−" + pay.money(memberExtrasOff()), "sc-member");
    }
    if (holidayDiscount() > 0) {
      addRow("Holiday special: your price is locked in", "−" + pay.money(holidayDiscount()), "sc-flash");
    }
    if (referralOff() > 0) {
      addRow("Friend’s code — $" + REF_OFF + " off your first facial", "−" + pay.money(referralOff()), "sc-flash");
    }
    if (welcomeOff() > 0) {
      addRow("Welcome reward — $" + rw.welcome.off + " off", "−" + pay.money(welcomeOff()), "sc-flash");
    }
    if (birthdayOff() > 0) {
      addRow("Birthday treat — free add-on", "−" + pay.money(birthdayOff()), "sc-flash");
    }
    addRow("Total", pay.money(sessionTotal()), "sc-total");
    addRow(depositDue() > 0 ? "Due now — deposit" : "Due now", depositDue() > 0 ? pay.money(depositDue()) : "Nothing", "sc-due");
    addRow("Due in person at your visit", pay.money(sessionTotal() - depositDue()), "sc-rest");
    if (rw) {
      var q = rw.quote(depositDue(), { fullPrice: !activeReward() });
      /* the rest earns when Evelyn checks the visit out */
      if (q.points > 0) addRow("✦ Glow Points now", "+" + q.points + " ✦", "sc-earn");
      else if (!q.fullPrice) addRow("✦ Glow Points", "None with a reward or promo", "sc-earn");
    }
    paintRewards();
  };

  /* the one-reward chooser under the summary */
  var rewardsBox = document.createElement("div");
  rewardsBox.className = "bk-rewards";
  rewardsBox.hidden = true;
  previewEl.parentNode.insertBefore(rewardsBox, previewEl.nextSibling);
  var paintRewards = function () {
    rewardsBox.textContent = "";
    if (previewEl.nextSibling !== rewardsBox) previewEl.parentNode.insertBefore(rewardsBox, previewEl.nextSibling);
    var opts = rewardOptions();
    var flash = flashActive();
    if (holidayActive()) {
      rewardsBox.hidden = false;
      var hk = document.createElement("p"); hk.className = "bk-rewards-k"; hk.textContent = "One promo per visit";
      var hn = document.createElement("p"); hn.className = "bk-rewards-note";
      hn.textContent = "Your holiday special is applied and locked in, even after the sale ends. Only one promotion or reward may be applied per booking or order.";
      rewardsBox.append(hk, hn);
      return;
    }
    if (!rw || (!opts.length && !flash)) { rewardsBox.hidden = true; return; }
    rewardsBox.hidden = false;
    var k = document.createElement("p");
    k.className = "bk-rewards-k";
    k.textContent = "One reward or promo per visit";
    rewardsBox.appendChild(k);
    if (flash) {
      if (!opts.length) { rewardsBox.hidden = true; return; }
      var n = document.createElement("p");
      n.className = "bk-rewards-note";
      n.textContent = "This opening already has its own perk (" + (offerLabel() || "a special") + "), so your other rewards wait for your next visit.";
      rewardsBox.appendChild(n);
      return;
    }
    var cur = activeReward();
    opts.concat([{ id: "none", label: "No reward this time", off: 0 }]).forEach(function (o) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "bk-reward";
      var on = o.id === "none" ? !cur : cur === o.id;
      b.setAttribute("aria-pressed", String(on));
      b.textContent = o.label + (o.off ? " · −" + pay.money(o.off) : "");
      b.addEventListener("click", function () { rewardChoice = o.id; renderAll(); });
      rewardsBox.appendChild(b);
    });
    if (rw.points() >= rw.blockPoints && depositDue() > 0) {
      var p2 = document.createElement("p");
      p2.className = "bk-rewards-note";
      p2.textContent = "Or keep these for later and use Glow Points on the deposit instead (pick “No reward this time”).";
      rewardsBox.appendChild(p2);
    }
  };

  var memberRow = document.createElement("label");
  memberRow.className = "bk-member";
  memberRow.hidden = true;
  var memberCheck = document.createElement("input");
  memberCheck.type = "checkbox";
  memberCheck.checked = true;
  var memberText = document.createElement("span");
  memberRow.appendChild(memberCheck);
  memberRow.appendChild(memberText);
  previewEl.parentNode.insertBefore(memberRow, previewEl.nextSibling);
  memberCheck.addEventListener("change", function () {
    memberUse = memberCheck.checked;
    renderMeta();
    renderPreview();
  });

  /* not a member yet? offer the membership that covers this facial,
     right where the price is being weighed */
  var upsell = document.createElement("div");
  upsell.className = "bk-upsell";
  upsell.hidden = true;
  memberRow.parentNode.insertBefore(upsell, memberRow.nextSibling);
  var renderUpsell = function () {
    var LM = window.LumevinaMembership;
    upsell.hidden = true;
    if (!LM || rescheduleMode || giftIsService) return;
    var email = emailInput.value.trim() ||
      ((window.LumevinaAccount && window.LumevinaAccount.current()) || {}).email;
    if (email && LM.isMember(LM.get(email))) return;
    var svc = null, plan = null;
    for (var i = 0; i < state.services.length && !plan; i++) {
      for (var j = 0; j < LM.plans.length; j++) {
        if (LM.plans[j].covers.indexOf(state.services[i].id) !== -1) { svc = state.services[i]; plan = LM.plans[j]; break; }
      }
    }
    if (!plan) return;
    var left = LM.fiveLeft();
    upsell.textContent = "";
    var p = document.createElement("p");
    var b = document.createElement("strong");
    b.textContent = "Members pay $" + plan.price + " a month";
    p.appendChild(b);
    p.appendChild(document.createTextNode(" for the " + svc.name + " (today $" + svc.price + "), banked if you're busy." +
      (left > 0 ? " The first five members also get a free skincare kit: " + left + (left === 1 ? " spot" : " spots") + " left." : "")));
    var go = document.createElement("button");
    go.type = "button";
    go.className = "linklike bk-upsell-go";
    go.setAttribute("data-join", plan.id);   /* the join window opens from membership.js */
    go.textContent = "See the " + plan.name + " Membership →";
    go.addEventListener("click", function () { closeModal(); });
    upsell.appendChild(p);
    upsell.appendChild(go);
    upsell.hidden = false;
  };

  var renderMember = function () {
    renderUpsell();
    var svc = memberService();
    var r = memberRecord();
    memberRow.hidden = !svc;
    if (!svc) return;
    var plan = window.LumevinaMembership.plan(r.plan);
    memberCheck.checked = memberUse;
    memberText.textContent = "";
    var b = document.createElement("strong");
    b.textContent = "Use a " + plan.name + " membership facial";
    memberText.appendChild(b);
    memberText.appendChild(document.createTextNode(
      " on your " + svc.name + " — you have " + r.credits + " banked." +
      (state.services.length > 1 && window.LumevinaMembership.extrasFor(r) > 0 ? " Everything else this visit is 15% off." : "") +
      (window.LumevinaMembership.fiveAddonReady(r) ? " Founding Five: a free LED or dermaplaning add-on is included." : "")));
  };

  var renderAll = function () {
    renderDays();      /* first — projected rail times need the day */
    renderChips();
    renderMeta();
    renderSlots();
    renderPreview();
    renderMember();
  };

  /* membership is looked up by email, so re-check as it's typed */
  emailInput.addEventListener("change", function () {
    renderMeta(); renderPreview(); renderMember();
    /* a member's email unlocks extra Mondays that are still members-only */
    if (XD) { renderDays(); renderSlots(); }
  });
  /* live: her extra-Mondays choice arrives from the server */
  document.addEventListener("lumevina:extra-days", function () { if (XD) { renderDays(); renderSlots(); } });

  /* ── The steps, in GlossGenius's order ──
     1 Services: a category menu and a card for each service → "Your service":
       its options and a running total → 2 A day and a time → 3 Your details →
       the sign-off and the deposit (below). Everything that picks, prices,
       holds and charges is the code around this; this is how it is laid out.
       Moving a booking skips to the day and time (the "classic" layout). */
  var MENU = window.LUMEVINA_SERVICES;
  var panels = {};
  [].forEach.call(modal.querySelectorAll(".bk-panel"), function (p) { panels[p.getAttribute("data-panel")] = p; });
  var stepsEl = modal.querySelector(".bk-steps");
  var stepBtns = [].slice.call(modal.querySelectorAll(".bk-step"));
  var captionEl = modal.querySelector(".bk-caption");
  var catSel = modal.querySelector(".bk-cat-select");
  var cardsEl = modal.querySelector(".bk-cards");
  var yourName = modal.querySelector(".bk-your-name");
  var yourFrom = modal.querySelector(".bk-your-from");
  var yourRemove = modal.querySelector(".bk-your-remove");
  var optsWrap = modal.querySelector(".bk-opts");
  var optsList = modal.querySelector(".bk-opts-list");
  var yourAbout = modal.querySelector(".bk-your-about");
  var barPrice = modal.querySelector(".bk-bar-price");
  var barMore = modal.querySelector(".bk-bar-more");
  var barList = modal.querySelector(".bk-bar-list");
  var selectBtn = modal.querySelector(".bk-select");
  var nextBtn = modal.querySelector(".bk-next");
  var waitBtn = modal.querySelector(".bk-wait");
  var waitHost = modal.querySelector(".bk-wait-box");
  var dayStatus = modal.querySelector(".bk-day-status");
  var STEPS = ["services", "day", "details"];
  var CAPTION = { services: "Select a service", your: "Your service", day: "Select a day", details: "Your details" };
  var step = "services";

  var paintSteps = function () {
    var at = step === "your" ? "services" : step;
    stepBtns.forEach(function (b) {
      var k = b.getAttribute("data-step");
      b.classList.toggle("is-on", k === at);
      b.classList.toggle("is-done", STEPS.indexOf(k) < STEPS.indexOf(at));
      b.disabled = (k === "day" && !state.services.length) || (k === "details" && state.slot === null);
    });
  };
  var showStep = function (name) {
    step = name;
    var classic = name === "classic";
    modal.classList.toggle("is-classic", classic);
    Object.keys(panels).forEach(function (k) {
      panels[k].hidden = classic ? !(k === "day" || k === "details") : k !== name;
    });
    stepsEl.hidden = captionEl.hidden = classic;
    captionEl.textContent = CAPTION[name] || "";
    /* each step arrives the way the sign-in questions do: a short fade up out of a blur (css "Booking, on a soft gradient") */
    captionEl.classList.remove("is-in"); void captionEl.offsetWidth; captionEl.classList.add("is-in");
    waitHost.hidden = true; waitHost.textContent = "";
    dayStatus.textContent = ""; statusEl.textContent = "";
    if (name === "services") paintCards();
    paintSteps(); paintNext();
    toTop();
  };
  var toTop = function () {
    var inner = modal.querySelector(".booking-inner");
    if (inner) inner.scrollTop = 0;
  };
  var paintNext = function () {
    nextBtn.disabled = state.slot === null || !state.services.length;
    paintSteps();
  };

  /* what each card on the menu books: the cards are the page's own services (js/services.js), in her order */
  var ENTRIES = [];
  var buildEntries = function () {
    ENTRIES = [];
    if (!MENU) return;
    MENU.menu.forEach(function (g) {
      var add = function (items, sub) {
        items.forEach(function (it) {
          if (it.ask) return;
          var opts = (it.options || []).map(function (o) { return byId[o.id] ? { o: o, svc: byId[o.id] } : null; }).filter(Boolean);
          var single = it.options ? null : byId[it.id];
          if (it.options ? !opts.length : !single) return;
          ENTRIES.push({ group: g.group, sub: sub || "", it: it, opts: opts, single: single });
        });
      };
      if (g.subs) g.subs.forEach(function (sg) { add(sg.items, sg.group); }); else add(g.items, "");
    });
    /* waxing is one list on her GlossGenius page, in her order, without the menu's sub-headings */
    var wax = ENTRIES.filter(function (e) { return e.group === "Waxing"; });
    if (wax.length) {
      var rank = function (e) { var i = WAX_ORDER.indexOf(e.it.id); return i === -1 ? 99 : i; };
      wax.forEach(function (e) { e.sub = ""; });
      wax.sort(function (a, b) { return rank(a) - rank(b); });
      ENTRIES = ENTRIES.filter(function (e) { return e.group !== "Waxing"; }).concat(wax);
    }
  };
  var WAX_ORDER = ["brazilian-wax", "wax-wednesday", "bikini-line-wax", "brazilian-wax-mini-vajacial", "underarm-wax", "inner-thigh-add-on",
    "stomach-strip-wax", "full-stomach-wax", "full-butt-wax", "nostril-wax", "upper-lip-wax", "brow-menu", "full-arm-wax", "half-arm-wax",
    "full-back-wax", "half-back-wax"];
  var listOf = function (e) { return e.opts.length ? e.opts.map(function (x) { return x.o; }) : [e.it]; };
  var svcOf = function (x) { return byId[x.id]; };
  /* "$220+" and "60+ min": the lowest, and a + when the options differ */
  var spanOf = function (e) {
    var list = listOf(e);
    var prices = list.map(function (x) { return x.price; });
    var paid = prices.filter(function (p) { return p > 0; });
    var lo = paid.length ? Math.min.apply(null, paid) : 0, hi = Math.max.apply(null, prices);
    var mins = list.map(function (x) { return x.min || (svcOf(x) ? svcOf(x).dur : 0); }).filter(Boolean);
    var m0 = mins.length ? Math.min.apply(null, mins) : 0, m1 = mins.length ? Math.max.apply(null, mins) : 0;
    var opts = e.opts.length > 1;   /* as on GlossGenius: a service with options shows "$220+ | 60+ min", even when they match */
    var plus = opts || hi > lo || list.some(function (x) { return x.from; });
    return {
      lo: lo, plus: plus,
      price: usd(lo) + (plus ? "+" : ""),
      time: m0 ? m0 + (opts || m1 > m0 ? "+" : "") + " min" : "",
      mins: m0
    };
  };
  var depositOf = function (e) {
    var ds = (e.opts.length ? e.opts.map(function (x) { return x.svc.deposit; }) : [e.single.deposit]).filter(function (d) { return d > 0; });
    return ds.length && ds.every(function (d) { return d === ds[0]; }) ? ds[0] : 0;
  };
  var idsOf = function (e) { return e.opts.length ? e.opts.map(function (x) { return x.svc.id; }) : [e.single.id]; };
  var inSession = function (e) {
    var ids = idsOf(e);
    return state.services.filter(function (s) { return ids.indexOf(s.id) !== -1; })[0] || null;
  };
  /* her words when they are short (as GlossGenius shows the whole description), else the short menu line */
  var cardText = function (e) {
    var full = String(e.it.about || "");
    var t = full && full.length <= 520 ? full : String(e.it.desc || "");
    return t.split(/\n+/).filter(Boolean);
  };
  var PAY_LATER_MIN = 50;   /* GlossGenius shows the pay-over-time line from about $50 up (Affirm starts there) */
  var payLaterOn = function () { return !(window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.payLater === false); };
  var usd = function (n) { return "$" + (Math.round(n) === n ? n.toLocaleString("en-US") : n.toFixed(2)); };   /* $220, $83.20 */
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  var buildCats = function () {
    catSel.textContent = "";
    var all = el("option", "", "View All"); all.value = "";
    catSel.appendChild(all);
    var seen = {};
    ENTRIES.forEach(function (e) {
      if (seen[e.group]) return;
      seen[e.group] = 1;
      var o = el("option", "", e.group); o.value = e.group;
      catSel.appendChild(o);
    });
  };
  var paintCards = function () {
    cardsEl.textContent = "";
    var only = catSel.value;
    var haveService = state.services.some(function (s) {
      return !ENTRIES.some(function (e) { return e.it.addon && idsOf(e).indexOf(s.id) !== -1; });
    });
    var lastHead = null;
    ENTRIES.forEach(function (e) {
      if (only && e.group !== only) return;
      if (e.it.addon && !haveService && !inSession(e)) return;   /* add-ons come alongside another service */
      /* an add-on for certain treatments only (Dermaplaning Add On: Custom Procell) */
      if (e.it.addon && e.it.only && !inSession(e) && !state.services.some(function (s) { return e.it.only.indexOf(s.id) !== -1; })) return;
      var head = e.sub || (only ? "" : e.group);
      if (head && head !== lastHead) cardsEl.appendChild(el("p", "bk-group", head));
      lastHead = head;
      var span = spanOf(e), dep = depositOf(e), mine = inSession(e);
      var card = el("article", "bk-card" + (mine ? " is-added" : ""));
      var top = el("div", "bk-card-top");
      top.appendChild(el("h3", "bk-card-title", e.it.name));
      if (e.it.note) top.appendChild(el("span", "bk-card-note", e.it.note));
      card.appendChild(top);
      if (dep) card.appendChild(el("p", "bk-card-dep", "$" + dep.toFixed(2) + " deposit required"));
      cardText(e).forEach(function (t) { card.appendChild(el("p", "bk-card-desc", t)); });
      var foot = el("div", "bk-card-foot");
      if (e.opts.length > 1) foot.appendChild(el("p", "bk-card-opts", e.opts.length + " options"));
      var pt = el("p", "bk-card-pt");
      pt.appendChild(el("span", "", span.price));
      if (span.time) { pt.appendChild(el("i", "", "|")); pt.appendChild(el("span", "", span.time)); }
      foot.appendChild(pt);
      if (payLaterOn() && span.lo >= PAY_LATER_MIN) {
        var pl = el("p", "bk-card-later");
        var marks = el("span", "bnpl"); marks.setAttribute("aria-label", "Afterpay, Klarna or Affirm");
        [["afterpay", "afterpay"], ["klarna", "Klarna."], ["affirm", "affirm"]].forEach(function (n) { marks.appendChild(el("span", "bnpl-m bnpl-" + n[0], n[1])); });
        pl.appendChild(marks);
        pl.appendChild(el("span", "", "Pay over time where your total qualifies."));
        foot.appendChild(pl);
      }
      var go = el("button", "btn btn-solid bk-card-select", mine ? "Change" : "Select");
      go.type = "button";
      go.setAttribute("aria-label", (mine ? "Change " : "Select ") + e.it.name);
      go.addEventListener("click", function () { openYour(e); });
      foot.appendChild(go);
      card.appendChild(foot);
      cardsEl.appendChild(card);
    });
    if (!cardsEl.firstChild) cardsEl.appendChild(el("p", "bk-empty", "Nothing here yet."));
  };
  catSel.addEventListener("change", paintCards);

  /* "Your service": pick an option, see the total, then Select */
  var cur = null;   /* { e, pick } */
  var openYour = function (e) {
    var had = inSession(e);
    cur = { e: e, pick: null };
    if (e.opts.length === 1) cur.pick = e.opts[0].svc;
    else if (!e.opts.length) cur.pick = e.single;
    else if (had) cur.pick = had;
    paintYour();
    showStep("your");
  };
  var optLine = function (svc, o) {
    return usd(svc.price) + (o && o.from ? "+" : "") + " · " + (o && o.min ? o.min : svc.dur) + " mins";
  };
  var paintYour = function () {
    var e = cur.e, span = spanOf(e), had = inSession(e);
    yourName.textContent = e.it.name;
    yourFrom.textContent = (e.opts.length > 1 || e.it.from ? "Starts from " : "") + span.price + (span.time ? " · " + span.time : "");
    yourRemove.hidden = !had;
    optsWrap.hidden = e.opts.length < 2;
    optsList.textContent = "";
    e.opts.forEach(function (x) {
      var on = cur.pick && cur.pick.id === x.svc.id;
      var b = el("button", "bk-opt" + (on ? " is-on" : ""));
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", on ? "true" : "false");
      var txt = el("span", "bk-opt-txt");
      txt.appendChild(el("strong", "", x.o.name));
      txt.appendChild(el("span", "", x.svc.price > 0 ? optLine(x.svc, x.o) : "Already paid · " + (x.o.min || x.svc.dur) + " mins"));
      b.appendChild(txt);
      b.appendChild(el("span", "bk-opt-dot"));
      b.addEventListener("click", function () { cur.pick = x.svc; paintYour(); });
      optsList.appendChild(b);
    });
    yourAbout.textContent = "";
    var picked = cur.pick && e.opts.filter(function (x) { return x.svc.id === cur.pick.id; })[0];
    /* the option picked: its own description (Dec 8 2026: every option showed the heading's, so the Advanced package
       showed the Custom package's text); without its own, the heading's plus what the option adds. Nothing picked yet
       and the options differ: the heading's own text and a nudge to pick one. */
    var o = picked && picked.o, ownText = o && o.ownAbout;
    var aboutText = o ? (o.about || e.it.about || e.it.desc || "") : (e.it.about || e.it.desc || "");
    String(aboutText).split(/\n+/).filter(Boolean).forEach(function (t) { yourAbout.appendChild(el("span", "", t)); });
    if (o && o.extra && !ownText) yourAbout.appendChild(el("span", "bk-your-extra", o.extra));
    if (!o && e.opts.some(function (x) { return x.o.ownAbout; })) yourAbout.appendChild(el("span", "bk-your-extra", "Pick an option above to see everything it includes."));
    var price = cur.pick ? cur.pick.price : span.lo;
    barPrice.textContent = usd(price) + (!cur.pick && span.plus ? "+" : "") + " · " + (cur.pick ? (picked && picked.o.min ? picked.o.min : cur.pick.dur) : span.mins) + " mins";
    selectBtn.disabled = !cur.pick;
    /* the running list under the bar: what's already in the session, and this one */
    barList.textContent = "";
    var ids = idsOf(e);
    var lines = state.services.filter(function (s) { return ids.indexOf(s.id) === -1; }).concat(cur.pick ? [cur.pick] : []);
    var sum = 0, dep = 0;
    lines.forEach(function (s) {
      var li = el("li");
      li.appendChild(el("span", "", s.name));
      li.appendChild(el("span", "", usd(s.price)));
      barList.appendChild(li);
      sum += s.price; dep += s.deposit || 0;
    });
    if (lines.length) {
      var t = el("li", "bk-bar-sum");
      t.appendChild(el("span", "", dep ? "Total · " + usd(dep) + " deposit due when you book" : "Total · nothing due until your visit"));
      t.appendChild(el("span", "", usd(sum)));
      barList.appendChild(t);
    }
    barMore.hidden = !lines.length;
    if (!lines.length) { barList.hidden = true; barMore.setAttribute("aria-expanded", "false"); }
  };
  barMore.addEventListener("click", function () {
    var open = barList.hidden;
    barList.hidden = !open;
    barMore.setAttribute("aria-expanded", open ? "true" : "false");
  });
  selectBtn.addEventListener("click", function () {
    if (!cur || !cur.pick) return;
    var e = cur.e, ids = idsOf(e);
    state.services = state.services.filter(function (s) { return ids.indexOf(s.id) === -1; });
    state.services.push(cur.pick);
    state.slot = null;
    renderAll();
    showStep("day");
  });
  yourRemove.addEventListener("click", function () {
    var ids = idsOf(cur.e);
    state.services = state.services.filter(function (s) { return ids.indexOf(s.id) === -1; });
    state.slot = null;
    renderAll();
    showStep("services");
  });
  modal.querySelector(".bk-your-back").addEventListener("click", function () { showStep("services"); });
  modal.querySelector(".bk-day-back").addEventListener("click", function () { showStep("services"); });
  modal.querySelector(".bk-details-back").addEventListener("click", function () { showStep("day"); });
  modal.querySelector(".bk-more").addEventListener("click", function () { showStep("services"); });
  stepBtns.forEach(function (b) {
    b.addEventListener("click", function () { if (!b.disabled) showStep(b.getAttribute("data-step")); });
  });
  nextBtn.addEventListener("click", function () {
    if (state.slot === null) { dayStatus.textContent = "Pick a time first."; return; }
    showStep("details");
  });

  /* the waitlist, for a full day or any day: it needs a name and an email, so it asks for them right here */
  var waitBox = function (key, intro) {
    var wl = el("div", "booking-waitlist");
    var p = el("p"); p.innerHTML = intro;
    wl.appendChild(p);
    var row = el("div", "field-row");
    [["Name", "bk-wl-name", "text", "name", nameInput.value], ["Email", "bk-wl-email", "email", "email", emailInput.value]].forEach(function (f) {
      var fl = el("label", "field");
      fl.appendChild(el("span", "", f[0]));
      var inp = el("input", f[1]); inp.type = f[2]; inp.autocomplete = f[3]; inp.value = f[4];
      fl.appendChild(inp);
      row.appendChild(fl);
    });
    wl.appendChild(row);
    var join = el("button", "btn btn-ghost wl-join", "Join the waitlist");
    join.type = "button";
    join.addEventListener("click", function () {
      nameInput.value = wl.querySelector(".bk-wl-name").value.trim();
      emailInput.value = wl.querySelector(".bk-wl-email").value.trim();
      joinWaitlist(key, wl);
    });
    wl.appendChild(join);
    var say = el("p", "wl-status"); say.setAttribute("role", "status"); say.setAttribute("aria-live", "polite");
    wl.appendChild(say);
    return wl;
  };
  waitBtn.addEventListener("click", function () {
    if (!state.dayKey || !state.services.length) { dayStatus.textContent = "Pick a service and a day first, then join that day's waitlist."; return; }
    if (!waitHost.hidden) { waitHost.hidden = true; waitHost.textContent = ""; return; }
    waitHost.textContent = "";
    waitHost.appendChild(waitBox(state.dayKey, "Join the waitlist for <strong>" +
      keyDate(state.dayKey).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) +
      "</strong>: if a time opens that day, you hear first, and the first to book it gets it."));
    waitHost.hidden = false;
  });

  buildEntries();
  rebuildCards = function () { buildEntries(); try { paintCards(); } catch (e) { /* not drawn yet */ } };
  buildCats();

  /* ── The next few openings for one service ── the homepage's "Start
     here" card shows these so a new client can tap a real time. One per
     day (the earliest), skipping closed days, members-only Mondays and
     anything starting within the hour. */
  var openings = function (serviceId, n) {
    var s = byId[serviceId];
    if (!s) return [];
    var out = [];
    /* a morning, an afternoon, a late morning: three real openings that
       give a choice of time of day, not three 8:00 AMs */
    var PREFER = [0, 15 * 60, 12 * 60];
    var now = new Date();
    for (var i = 0; i < 21 && out.length < (n || 3); i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      var key = dateKey(d);
      if (!hoursOf(key)) continue;
      if (extraKind(d) === "monday" && lockedForVisitor(d)) continue;
      var userSet = userBusyCells(key);
      var free = candidateStarts(s.dur, key).filter(function (t) {
        return !tooSoon(key, t) && blockFree(key, t, s.dur, userSet, [serviceId]);
      });
      if (!free.length) continue;
      var want = PREFER[out.length % PREFER.length];
      var t = free.filter(function (x) { return x >= want; })[0];
      if (t === undefined) t = free[0];
      out.push({ dayKey: key, slot: t, date: d, time: fmtTime(t), flash: flashFor(key, s.dur) === t });
    }
    return out;
  };

  /* ── Open / close ── */
  var lastFocus = null;

  /* openModal(serviceId, pick) — pick = { dayKey, slot } opens the sheet
     on that exact time (from the homepage's "Start here" card) */
  var openModal = function (serviceId, pick) {
    /* booking runs on GlossGenius for now: every Book button goes there */
    if (GG) { window.open(GG, "_blank", "noopener"); return; }
    lastFocus = document.activeElement;
    rescheduleMode = false;
    liveMove = null;
    modal.classList.remove("rescheduling");
    rescheduleNote.hidden = true;
    resetGift();
    memberUse = true;
    usingSavedCard = false;
    savedCardWrap.hidden = true;
    cardFields.hidden = false;
    saveCardCheck.checked = false;
    if (serviceId && byId[serviceId]) {
      state.services = [byId[serviceId]];
      /* add-ons picked in the Book section before the times showed */
      ((pick && pick.addons) || []).forEach(function (id) { if (byId[id] && state.services.indexOf(byId[id]) === -1) state.services.push(byId[id]); });
      state.clientType = pick && pick.clientType ? pick.clientType : null;
    } else {
      /* generic "Book now" — start empty so the client picks a service first,
         instead of defaulting to the New Client Consultation */
      state.services = [];
    }
    state.slot = null;
    rewardChoice = null;
    if (pick && pick.dayKey && state.services.length) {
      state.dayKey = pick.dayKey;
      if (typeof pick.slot === "number" &&
          blockFree(pick.dayKey, pick.slot, totalDur(), userBusyCells(pick.dayKey))) state.slot = pick.slot;
    }
    collectedForms = null;
    state.flashPick = pick && (pick.flash || pick.offer) && state.slot !== null && state.slot === pick.slot && state.dayKey === pick.dayKey
      ? { dayKey: pick.dayKey, slot: pick.slot } : null;
    statusEl.textContent = "";
    payStatus.textContent = "";
    if (policyAck) { policyAck.checked = false; policyBox.classList.remove("is-missing"); }   /* each booking is agreed to on its own */
    /* referral code: first visit only, filled in when they came from a shared link */
    refField.hidden = !rw || loadBookings().length > 0;
    if (!refField.hidden && !refInput.value && incomingRef && !(rw && incomingRef === rw.refCode())) refInput.value = incomingRef;
    paintRefHint();
    /* signed-in clients skip retyping name & email */
    var acct = window.LumevinaAccount && window.LumevinaAccount.current();
    if (acct) {
      if (!nameInput.value) nameInput.value = acct.name || "";
      if (!emailInput.value) emailInput.value = acct.email || "";
    }
    formView.hidden = false;
    consentView.hidden = true;
    payView.hidden = true;
    successView.hidden = true;
    repickView.hidden = true;
    calMonth = null;
    renderAll();
    catSel.value = "";
    showStep(state.services.length && state.slot !== null ? "details" : state.services.length ? "day" : "services");
    modal.setAttribute("aria-hidden", "false");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.focus();
    toTop();
    /* opened on a chosen time: skip past the picker to the total and the name field */
    if (pick && state.slot !== null) {
      setTimeout(function () {
        (previewEl.hidden ? nameInput : previewEl).scrollIntoView({ block: "start", behavior: "auto" });
      }, 40);
    }
  };

  /* ── Reschedule an existing booking ── deposit already paid & consent
     already given, so we only re-pick a day/time and move the record. */
  var liveMove = null;   /* { token, done } while moving a live booking from its email link */
  var moveNoteText = rescheduleNote.textContent;
  var openReschedule = function (booking, index) {
    lastFocus = document.activeElement;
    rescheduleMode = true;
    rescheduleNote.textContent = moveNoteText;
    if (index !== -1) liveMove = null;
    rescheduleIndex = index;
    var svcs = (booking.services || []).map(function (id) { return byId[id]; })
      .filter(Boolean);
    state.services = svcs.length ? svcs
      : [byId["new-client-consultation"] || services[0]];
    state.dayKey = null;
    state.slot = null;
    statusEl.textContent = "";
    modal.classList.add("rescheduling");
    rescheduleNote.hidden = false;
    formView.hidden = false;
    consentView.hidden = true;
    payView.hidden = true;
    successView.hidden = true;
    repickView.hidden = true;
    calMonth = null;
    renderAll();
    showStep("classic");
    modal.setAttribute("aria-hidden", "false");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.focus();
    toTop();
  };

  /* ── Reschedule entry point (from the "Reschedule it instead" link) ──
     Finds the client's upcoming appointment(s) on this device and routes:
     none → a gentle notice · one → straight into the move (inside 24 hours,
     a warning with the 50% charge first) · several → a small picker so they choose which to move. */
  var bookingStartOf = function (b) {
    var d = new Date(b.date + "T00:00:00");
    d.setMinutes(b.time);
    return d;
  };

  /* show a pop-up — prefer the shared styled notice, but never depend on it:
     if account.js hasn't loaded, fall back to a plain dialog so the link
     always responds instead of silently doing nothing. */
  var showNotice = function (title, body) {
    if (window.LumevinaNotice && window.LumevinaNotice.show) {
      window.LumevinaNotice.show(title, body);
    } else {
      window.alert(title + "\n\n" + body);
    }
  };

  /* the policy before every move (this device's demo booking): free more than 24 hours ahead; inside it, the warning with the exact charge */
  var demoLateMove = false;
  var moveWarning = function (booking, late, go) {
    var P = window.LumevinaPolicy;
    if (!P) { go(); return; }
    var service = P.priceOf(booking.services), paid = Number(booking.deposit || 0);
    P.confirmChange({ action: "reschedule", late: late, service: service, paid: paid, fee: P.fee(service, paid),
      names: (booking.services || []).map(function (id) { return (byId[id] && byId[id].name) || id; }).join(" + "),
      when: bookingStartOf(booking).toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
      onConfirm: function () { demoLateMove = late; go(); } });
  };

  /* her policy: an appointment can be moved online once (the server counts it; the demo counts on the saved booking) */
  var moveLimitNotice = function () {
    showNotice("This appointment was already moved",
      "An appointment can be moved online once, and this one has been. To change it " +
      "again, ask the chat and I’ll help.");
  };

  var beginReschedule = function (booking, index) {
    demoLateMove = false;
    if ((booking.moves || 0) >= 1) {
      moveLimitNotice();
      return;
    }
    moveWarning(booking, bookingStartOf(booking).getTime() - Date.now() <= CANCEL_WINDOW_MS, function () { openReschedule(booking, index); });
  };

  var renderRepick = function (upcoming) {
    repickList.textContent = "";
    upcoming.forEach(function (x) {
      var b = x.b;
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "repick-item";
      var when = bookingStartOf(b).toLocaleDateString("en-US", {
        weekday: "short", month: "short", day: "numeric"
      });
      var svc = (b.services || []).map(function (id) {
        return byId[id] ? byId[id].name : id;
      }).join(" + ");
      btn.innerHTML = '<span class="repick-when">' + when + " · " +
        fmtTime(b.time) + '</span><span class="repick-what">' + svc + "</span>";
      btn.addEventListener("click", function () { beginReschedule(b, x.i); });
      li.appendChild(btn);
      repickList.appendChild(li);
    });
    formView.hidden = true;
    consentView.hidden = true;
    payView.hidden = true;
    successView.hidden = true;
    repickView.hidden = false;
  };

  var startReschedule = function () {
    if (LIVE) {
      /* live: every booking has its own link; signed in, My Profile lists them */
      if (window.LumevinaAccount && window.LumevinaAccount.current()) { closeModal(); window.LumevinaAccount.open(); return; }
      showNotice("Use the link in your confirmation email",
        "Every confirmation and reminder email has a Cancel or move it button. Signed in? Your appointments are under My Profile too.");
      return;
    }
    var now = Date.now();
    var upcoming = loadBookings()
      .map(function (b, i) { return { b: b, i: i, start: bookingStartOf(b) }; })
      .filter(function (x) { return !x.b.cancelled && x.start.getTime() + (x.b.dur || 0) * 60000 > now; })
      .sort(function (a, c) { return a.start - c.start; });

    if (!upcoming.length) {
      showNotice("No upcoming appointment found",
        "We don't see an upcoming appointment saved on this device. If you booked on " +
        "another phone or computer, open “My Profile” there — or just ask the chat " +
        "and we'll move it for you.");
      return;
    }
    if (upcoming.length === 1) {
      /* straight into the move, or a notice (too close, or already moved once): the window opens only for the move itself,
         so a notice doesn't leave an empty booking window open behind it */
      beginReschedule(upcoming[0].b, upcoming[0].i);
    } else {
      if (modal.getAttribute("aria-hidden") !== "false") {
        lastFocus = document.activeElement;
        modal.setAttribute("aria-hidden", "false");
        overlay.hidden = false;
        document.body.style.overflow = "hidden";
      }
      modal.focus();
      renderRepick(upcoming);
    }
  };

  var closeModal = function () {
    modal.setAttribute("aria-hidden", "true");
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  };

  modal.querySelector(".booking-close").addEventListener("click", closeModal);
  modal.querySelector(".booking-done").addEventListener("click", closeModal);
  overlay.addEventListener("click", closeModal);
  modal.querySelector(".booking-resched-start").addEventListener("click", startReschedule);
  /* Delegated so it works even for the cloned copy of this button that the
     desktop policies "shelf" renders into its detail card (that clone is
     built with innerHTML, so a directly-bound listener wouldn't survive). */
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t && t.closest && t.closest(".policy-resched-start")) {
      e.preventDefault();
      startReschedule();
    }
  });
  modal.querySelector(".booking-repick-back").addEventListener("click", function () {
    repickView.hidden = true;
    formView.hidden = false;
    modal.focus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modal.getAttribute("aria-hidden") === "false") {
      closeModal();
    }
  });

  /* ── Step 1 → 2: on to the deposit ── */
  var whenText = function () {
    var d = new Date(state.dayKey + "T00:00:00");
    return d.toLocaleDateString("en-US", {
      weekday: "long", month: "long", day: "numeric"
    });
  };

  var sessionName = function () {
    return state.services.map(function (s) { return s.name; }).join(" + ");
  };

  var rewardsOff = function () {
    return (rw && redeemCheck.checked) ? rw.blocksValue(pendingBlocks) : 0;
  };
  /* the gift covers whatever's left after points, up to its applied value */
  var giftOff = function () {
    return Math.min(giftApplied, Math.max(0, depositDue() - rewardsOff()));
  };

  var chargeNow = function () {
    return Math.max(0, depositDue() - rewardsOff() - giftOff());
  };

  var updatePayAmount = function () {
    var free = chargeNow() === 0;
    depositAmtEl.textContent = free ? "Nothing" : pay.money(chargeNow());
    payBtn.querySelector(".btn-mb-inner").textContent = LIVE
      ? (free ? (visitorMember() ? "Confirm my booking" : "Hold my time · add a card") : "Continue to pay · " + pay.money(chargeNow()))
      : free
      ? "Confirm booking · nothing due today"
      : "Pay deposit · " + pay.money(chargeNow());
    /* nothing due (a service with no deposit, or it's covered): no card needed */
    payView.classList.toggle("is-free", free);
  };

  redeemCheck.addEventListener("change", function () {
    /* Glow Points are this visit's one reward */
    rewardChoice = redeemCheck.checked ? "points" : (rewardChoice === "points" ? "none" : rewardChoice);
    updatePayAmount();
  });

  /* ── Gift certificate redemption ── */
  var resetGift = function () {
    giftCode = null;
    giftApplied = 0;
    giftIsService = false;
    if (giftInput) giftInput.value = "";
    if (giftStatus) giftStatus.textContent = "";
    if (giftBody) giftBody.hidden = true;
  };

  if (giftToggle) {
    giftToggle.addEventListener("click", function () {
      giftBody.hidden = !giftBody.hidden;
      if (!giftBody.hidden) giftInput.focus();
    });
    giftApplyBtn.addEventListener("click", function () {
      var gc = window.LumevinaGiftCards;
      var code = giftInput.value.trim();
      if (!code) { giftStatus.textContent = "Enter your certificate code."; return; }
      if (!gc) { giftStatus.textContent = "Gift redemption isn't available right now."; return; }
      var card = gc.lookup(code);
      if (!card) {
        giftStatus.textContent = "We couldn't find that code — please check and try again.";
        giftCode = null; giftApplied = 0; giftIsService = false; updatePayAmount();
        return;
      }
      if (card.balance <= 0 || card.status === "void") {
        giftStatus.textContent = "That certificate has no balance left.";
        giftCode = null; giftApplied = 0; giftIsService = false; updatePayAmount();
        return;
      }

      /* Treatment gift: all-or-nothing. It only works for its own service,
         booked on its own, and then it prepays that whole treatment. */
      if (card.kind === "service") {
        var ids = state.services.map(function (s) { return s.id; });
        if (ids.length !== 1 || ids[0] !== card.serviceId) {
          giftStatus.textContent = "This certificate is for the " + card.label +
            " — book just that treatment on its own to redeem it.";
          giftCode = null; giftApplied = 0; giftIsService = false; updatePayAmount();
          return;
        }
        giftCode = card.code;
        giftIsService = true;                  /* (membership facial steps aside) */
        giftApplied = card.balance;            /* covers the whole treatment */
        giftStatus.textContent = "✓ Your " + card.label +
          " is prepaid in full — nothing due today, nothing at the visit.";
        updatePayAmount();
        return;
      }

      /* Value gift: draws down; remainder stays as account credit. */
      giftCode = card.code;
      giftIsService = false;
      giftApplied = card.balance; /* giftOff() caps it to what's due */
      var applied = giftOff();
      var remaining = Math.max(0, card.balance - applied);
      giftStatus.textContent = "✓ Applied −" + pay.money(applied) +
        " toward your deposit" +
        (remaining > 0 ? " · the other " + pay.money(remaining) + " on your certificate comes off your bill at the visit." : ".");
      updatePayAmount();
    });
  }


  /* reschedule: just move the existing booking to the new slot */
  /* move an existing booking to the newly picked slot (reschedule mode) */
  var doReschedule = function () {
    if (!state.slot) { statusEl.textContent = "Please pick a new time."; return; }
    if (liveMove) {
      var mv = liveMove;
      confirmBtn.disabled = true;
      statusEl.textContent = "Moving it…";
      bookApi({ action: "reschedule", token: mv.token, date: state.dayKey, start_min: state.slot, accept_late: !!mv.acceptLate }).then(function (r) {
        confirmBtn.disabled = false;
        if (r.j.booking) {
          statusEl.textContent = "";
          liveMove = null;
          closeModal();
          var feeSaid = r.j.fee && r.j.fee.ok ? " As the policy says for a change less than 24 hours ahead, $" + (r.j.fee.cents / 100).toFixed(r.j.fee.cents % 100 ? 2 : 0) + " (50% of the service" + (r.j.booking.paid_cents ? ", less your deposit" : "") + ") was charged to " + (r.j.fee.card || "your card on file") + "."
            : r.j.fee ? " The 50% late-change charge couldn't go through on your card, so I’ll be in touch." : "";
          showNotice("Appointment moved", r.j.booking.names + " is now " + r.j.booking.when + ". Your deposit came with it; a new confirmation is on its way." + feeSaid + " That was your one online move: to change it again, reply to your confirmation email and I’ll help.");
          if (mv.done) mv.done(r.j.booking);
          return;
        }
        statusEl.textContent = r.j.reason === "slot_taken" ? "That time was just taken. Pick another." :
          r.j.reason === "late" ? "It's less than 24 hours away now, so moving it is charged 50% of the service. Close this and open Move it again to see the amount." :
          r.j.reason === "limit" ? "This appointment was already moved once, which is the limit online. Reply to your confirmation email and Evelyn will help." :
          r.j.reason === "saturday" ? "Saturday appointments can't be moved (see policies)." :
          r.j.reason === "opening" ? "That time is a Last-Minute Opening, which is for a new booking, so it can't be used to move this appointment. Your appointment stays as scheduled. Pick another time." :
          r.j.reason === "hours" ? "That time isn't open. Pick another." : "";
        if (!statusEl.textContent) ourEnd(statusEl, "It didn't move.", "Message me and I'll move it");
        if (r.j.reason === "slot_taken") pullBusy();
      }, function () { confirmBtn.disabled = false; statusEl.textContent = "It didn't move. Check your connection and try again."; });
      return;
    }
    var all = loadBookings();
    var b = all[rescheduleIndex];
    if (b) {
      b.date = state.dayKey;
      b.time = state.slot;
      b.dur = totalDur();
      b.moves = (b.moves || 0) + 1;   /* her policy: one online move */
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); }
      catch (err) { /* private mode */ }
      document.dispatchEvent(new CustomEvent("lumevina:booking-changed"));
    }
    closeModal();
    showNotice("Appointment moved",
      sessionName() + " is now " + whenText() + " at " + fmtTime(state.slot) +
      ". Your deposit carried over" + (demoLateMove ? ". As the policy says for a move less than 24 hours ahead, 50% of the service was charged to your card on file (this is a demo: nothing real is charged)" : " — nothing more to pay") + ". That was your one online move: " +
      "to change it again, reply to your confirmation email and I’ll help.");
  };

  confirmBtn.addEventListener("click", function () {
    /* the same button confirms a move when rescheduling */
    if (rescheduleMode) { doReschedule(); return; }

    var problems = [];
    if (!state.services.length) problems.push("at least one service");
    if (!state.slot) problems.push("a time slot");
    if (!nameInput.value.trim()) problems.push("your name");
    if (!emailInput.value.trim() || !emailInput.checkValidity()) {
      problems.push("a valid email");
    }
    if (problems.length) {
      statusEl.textContent = "Please choose: " + problems.join(", ") + ".";
      return;
    }

    var deposit = depositDue();
    payLines.textContent = "";
    var rows = state.services.map(function (s) {
      return [s.name + " (" + s.dur + " min)", pay.money(s.price)];
    });
    if (memberActive()) {
      rows.push(["Membership facial — included", "−" + pay.money(memberCovered())]);
    }
    if (flashDiscount() > 0) {
      rows.push(["This week’s opening — " + offerLabel(), "−" + pay.money(flashDiscount())]);
    }
    if (memberExtrasOff() > 0) {
      rows.push(["Member 15% off the rest of this visit", "−" + pay.money(memberExtrasOff())]);
    }
    rows.push([whenText() + " · " + fmtTime(state.slot) + " – " +
      fmtTime(state.slot + totalDur()), ""]);
    rows.push(["Balance due at appointment", pay.money(sessionTotal() - deposit)]);
    rows.forEach(function (row) {
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.textContent = row[0];
      var amount = document.createElement("span");
      amount.textContent = row[1];
      li.appendChild(label);
      li.appendChild(amount);
      payLines.appendChild(li);
    });

    /* Glow Points may cover up to half the deposit */
    /* only when no other reward or promo is on this visit */
    var otherReward = activeReward() && activeReward() !== "points";
    pendingBlocks = rw && !otherReward ? rw.redeemableBlocks(deposit) : 0;
    redeemCheck.checked = rewardChoice === "points" && pendingBlocks > 0;
    redeemRow.hidden = pendingBlocks < 1;
    if (pendingBlocks >= 1) {
      redeemText.textContent = "Use " + (pendingBlocks * rw.blockPoints) +
        " ✦ for " + pay.money(rw.blocksValue(pendingBlocks)) +
        " off this deposit (you have " + rw.points() + " ✦)";
    }
    updatePayAmount();
    if (!cardNameInput.value) cardNameInput.value = nameInput.value.trim();

    /* form → quick consent gate (then → deposit) */
    consentTerms.checked = false;
    consentSign.value = "";
    consentStatus.textContent = "";
    formView.hidden = true;
    consentView.hidden = false;
    consentTerms.focus();
  });

  /* saved card: if this client has one on file, offer it instead of re-entry */
  var setupSavedCard = function () {
    var card = pay.getCard && pay.getCard(emailInput.value);
    if (card) {
      usingSavedCard = true;
      savedCardInfo.textContent = "💳 " + card.brand + " •••• " + card.last4 + " on file";
      savedCardWrap.hidden = false;
      cardFields.hidden = true;
    } else {
      usingSavedCard = false;
      savedCardWrap.hidden = true;
      cardFields.hidden = false;
    }
    saveCardCheck.checked = false;
  };

  savedCardChange.addEventListener("click", function () {
    usingSavedCard = false;
    savedCardWrap.hidden = true;
    cardFields.hidden = false;
    cardInput.focus();
  });

  /* Evelyn's forms for these services (dashboard → Forms, js/visit-forms.js): filled in
     here, before the deposit, and saved with the booking */
  var collectedForms = null;
  var formsBox = document.createElement("div");
  formsBox.className = "booking-forms";
  formsBox.hidden = true;
  consentContinue.parentNode.insertBefore(formsBox, consentContinue);
  /* a signed-in client's forms already on file (current version) aren't asked again: functions/book → forms_needed */
  var formsOnFile = null, formsOnFileFor = "", formsPrevious = null;
  /* Dec 8 2026 (Evelyn): clients don't fill in forms when booking. She texts them the link before the visit and they
     complete them 24 hours before, so she can review their chart. The booking only says so (formsLater). */
  var formsNeeded = function () { return []; };
  var formsLater = function () {
    var VF = window.LumevinaVisitForms;
    return VF ? VF.formsFor(state.services.map(function (s) { return s.id; })) : [];
  };
  var checkOnFile = function () {
    var key = state.services.map(function (s) { return s.id; }).join(","), A = window.LumevinaAccount;
    var tok = A && A.token ? A.token() : "";
    if (!LIVE_FORMS || !tok || key === formsOnFileFor) return;
    formsOnFileFor = key;
    fetch(SHOP_FORMS.supabase.replace(/\/$/, "") + "/functions/v1/book", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP_FORMS.key, Authorization: "Bearer " + tok },
      body: JSON.stringify({ action: "forms_needed", services: key.split(",") }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.signed_in && Array.isArray(j.forms)) { formsOnFile = j.forms; formsPrevious = j.previous || null; paintForms(); } }, function () {});
  };
  var SHOP_FORMS = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE_FORMS = /^https:\/\//.test(SHOP_FORMS.supabase || "") && !!SHOP_FORMS.key;
  var paintForms = function () {
    var need = formsNeeded(), later = formsLater();
    formsBox.textContent = "";
    if (!need.length && later.length) {
      formsBox.hidden = false;
      var pl = document.createElement("p");
      pl.textContent = "I'll text you " + (later.length === 1 ? "a short form" : "your forms") + " for this visit. Please complete " + (later.length === 1 ? "it" : "them") + " 24 hours before your appointment so I can review your chart.";
      formsBox.appendChild(pl);
      return;
    }
    formsBox.hidden = !need.length;
    if (!need.length) return;
    var done = collectedForms && collectedForms.length >= need.length;
    var p = document.createElement("p");
    p.textContent = done ? "✓ Your " + (need.length === 1 ? "form is" : need.length + " forms are") + " filled in: " + need.map(function (f) { return f.title; }).join(", ") + "."
      : "I ask for " + (need.length === 1 ? "one form" : need.length + " forms") + " with this treatment: " + need.map(function (f) { return f.title; }).join(", ") + ".";
    formsBox.appendChild(p);
    var b = document.createElement("button");
    b.type = "button";
    b.className = done ? "linklike" : "btn btn-ghost booking-forms-go";
    b.textContent = done ? "Look over or change them" : "Fill in " + (need.length === 1 ? "the form" : "the forms");
    b.addEventListener("click", function () {
      window.LumevinaVisitForms.open({ services: state.services.map(function (s) { return s.id; }), forms: formsNeeded(), collect: true, previous: formsPrevious,
        name: nameInput.value.trim(), email: emailInput.value.trim(), profile: { phone: phoneInput ? phoneInput.value.trim() : "" },
        visit: { date: state.dayKey || null, services: state.services.map(function (s) { return s.name; }) },
        onCollect: function (rows) { collectedForms = rows; paintForms(); consentStatus.textContent = ""; } });
    });
    formsBox.appendChild(b);
  };
  /* show them whenever the consent step opens */
  new MutationObserver(function () { if (!consentView.hidden) { paintForms(); checkOnFile(); } }).observe(consentView, { attributes: true, attributeFilter: ["hidden"] });

  /* consent gate → deposit */
  consentContinue.addEventListener("click", function () {
    var problems = [];
    var needForms = formsNeeded();
    if (needForms.length && !(collectedForms && collectedForms.length >= needForms.length)) problems.push("fill in your " + (needForms.length === 1 ? "form" : "forms") + " (above)");
    if (!consentTerms.checked) problems.push("agree to the treatment & policies");
    var sig = consentSign.value.trim();
    if (!sig) problems.push("type your name to sign");
    else if (sig.toLowerCase() !== nameInput.value.trim().toLowerCase()) {
      problems.push("a signature matching your name");
    }
    if (problems.length) {
      consentStatus.textContent = "Please " + problems.join(", ") + ".";
      return;
    }
    consentSignature = sig;
    consentView.hidden = true;
    payView.hidden = false;
    payStatus.textContent = "";
    setupSavedCard();
    if (!usingSavedCard) cardInput.focus();
  });

  consentBack.addEventListener("click", function () {
    consentView.hidden = true;
    formView.hidden = false;
  });

  backBtn.addEventListener("click", function () {
    payView.hidden = true;
    consentView.hidden = false;
  });

  /* ── Step 2: pay the deposit (shared engine, Stripe-ready) ── */
  payBtn.addEventListener("click", function () {
    /* the FAQs and the booking policies: looked over and agreed to before the booking is confirmed */
    if (policyAck && !policyAck.checked) {
      policyBox.classList.add("is-missing");
      payStatus.textContent = ackMessage;
      policyAck.focus();
      return;
    }
    if (LIVE) { liveBook(); return; }
    var problems = [];
    if (!usingSavedCard && chargeNow() > 0) {
      if (!cardNameInput.value.trim()) problems.push("the name on the card");
      if (!pay.cardValid(cardInput.value)) problems.push("a valid card number");
      if (!pay.expiryValid(expiryInput.value)) problems.push("a future expiry (MM/YY)");
      if (!pay.cvcValid(cvcInput.value)) problems.push("a 3–4 digit CVC");
    }
    if (problems.length) {
      payStatus.textContent = "Please check: " + problems.join(", ") + ".";
      return;
    }

    var deposit = depositDue();
    var redeemedPts = (rw && redeemCheck.checked)
      ? pendingBlocks * rw.blockPoints : 0;
    var giftUsed = giftOff();
    var charge = chargeNow();
    var memberSvc = memberActive() ? memberService() : null;
    var memberPlan = memberSvc ? memberRecord().plan : null;
    var memberValue = memberCovered();
    var totalAtPay = sessionTotal();   /* fixed before the facial is used up */
    var firstVisit = !refField.hidden;
    payBtn.disabled = true;
    payStatus.textContent = "Processing…";
    pay.process({
      amount: charge,
      description: "Deposit — " + sessionName() + " (" + state.dayKey + ")"
    }, function (err, result) {
      payBtn.disabled = false;
      if (err) {
        payStatus.textContent = "Payment failed — please try again.";
        return;
      }
      payStatus.textContent = "";
      /* vault the card on file when the client opts in (demo: brand + last4) */
      if (!usingSavedCard && saveCardCheck.checked && pay.saveCard) {
        pay.saveCard(emailInput.value, cardInput.value, expiryInput.value);
      }
      /* what this booking earns, worked out before it's saved, so a cancellation
         in time can hand back exactly these points (js/account.js) */
      var usedReward = redeemedPts ? "points" : activeReward();
      var earnOpts = { dayKey: state.dayKey, fullPrice: !usedReward };
      var earnQ = rw ? rw.quote(charge, earnOpts) : null;
      var prevLastVisit = rw ? rw.lastVisit() : null;
      var rewardValue = usedReward === "referral" ? referralOff() : usedReward === "welcome" ? welcomeOff()
        : usedReward === "birthday" ? birthdayOff() : usedReward === "points" ? rewardsOff() : usedReward === "flash" ? flashDiscount() : usedReward === "member" ? memberExtrasOff() : usedReward === "holiday" ? holidayDiscount() : 0;
      saveBooking({
        referral: usedReward === "referral" ? referralCode() : null,
        referralOff: referralOff(),
        reward: usedReward || null,
        rewardOff: rewardValue,
        points: earnQ ? earnQ.points : 0,
        prevLastVisit: prevLastVisit,
        date: state.dayKey,
        time: state.slot,
        dur: totalDur(),
        services: state.services.map(function (s) { return s.id; }),
        /* who booked — lets the owner CRM group bookings by client */
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        phone: phoneInput ? phoneInput.value.trim() : "",
        sms: !!(smsCheck && smsCheck.checked),
        order: result.id,
        deposit: deposit,
        /* what the card was actually charged (0 when a treatment gift covers
           the visit). The gift value is tracked separately so the books don't
           count a redemption as new cash — that cash arrived when it was sold. */
        paid: charge,
        total: sessionTotal(),
        giftCode: giftCode || null,
        /* a membership facial: its value was paid by the monthly dues, so
           the books count it separately (like a prepaid gift) */
        memberCredit: memberPlan,
        memberValue: memberValue,
        giftPrepaid: giftIsService,
        giftValue: giftIsService ? sessionTotal() : 0,
        flash: flashActive(),
        /* stamp where the booking came from — 'app' inside the
           Capacitor shell, 'homescreen' when installed from the
           browser, 'web' otherwise. Powers the app-vs-web
           split in the owner dashboard, captured from booking #1. */
        source: window.Capacitor ? "app"
          : (window.navigator.standalone === true ||
             (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches))
            ? "homescreen" : "web",
        /* the pre-pay consent + signature (the binding sign-off; the
           full clinical intake is completed before the visit) */
        consent: { signature: consentSignature, signedAt: new Date().toISOString() }
      });
      /* the opening is taken now; the forms filled in at the consent step belong to this booking */
      var usedOffer = currentOffer();
      if (usedOffer && window.LumevinaFlash) window.LumevinaFlash.claim(usedOffer.id, result.id);
      if (collectedForms && collectedForms.length) {
        try {
          var fr = JSON.parse(localStorage.getItem("lumevina_form_responses")) || [];
          collectedForms.forEach(function (r) { r.ref = result.id; r.email = emailInput.value.trim(); r.name = nameInput.value.trim(); fr.push(r); });
          localStorage.setItem("lumevina_form_responses", JSON.stringify(fr.slice(-300)));
        } catch (e) { /* private mode */ }
      }
      document.dispatchEvent(new CustomEvent("lumevina:booked", { detail: { formsDone: !!(collectedForms && collectedForms.length) } }));
      summaryEl.textContent = sessionName() + " · " + whenText() + " · " +
        fmtTime(state.slot) + " – " + fmtTime(state.slot + totalDur());
      var fiveAddon = false;
      if (memberSvc) {
        var LM = window.LumevinaMembership;
        LM.useCredit(emailInput.value.trim(), memberSvc.id, { order: result.id });
        /* Founding Five: the free add-on rides on this membership facial */
        fiveAddon = LM.useFiveAddon(emailInput.value.trim(), { order: result.id }).ok;
      }
      var memberLeft = memberSvc ? window.LumevinaMembership.get(emailInput.value.trim()) : null;
      modal.querySelector(".booking-paid").textContent = giftIsService
        ? "Prepaid in full by gift certificate — nothing due today or at the visit."
        : (memberSvc && totalAtPay === 0)
        ? "Your " + memberSvc.name + " is included in your membership — nothing due today or at the visit." +
          " " + memberLeft.credits + " banked " + (memberLeft.credits === 1 ? "facial" : "facials") + " left." +
          (fiveAddon ? " Your free Founding Five add-on (LED or dermaplaning) is included." : "")
        : (memberSvc ? memberSvc.name + " included in your membership" +
          (fiveAddon ? " with your free Founding Five add-on" : "") + " · " : "") +
          ((totalAtPay - deposit) <= 0 ? "Paid in full: " : "Deposit paid: ") + pay.money(charge) +
          (redeemedPts ? " (" + redeemedPts + " ✦ applied)" : "") +
          (giftUsed > 0 ? " (gift −" + pay.money(giftUsed) + ")" : "") +
          ((totalAtPay - deposit) <= 0 ? "" : " · Balance due: " + pay.money(totalAtPay - deposit));
      modal.querySelector(".booking-order-id").textContent = result.id;
      var activesEl = modal.querySelector(".booking-actives");   /* every facial confirmation: pause actives at least 3 days before */
      if (activesEl) activesEl.hidden = !state.services.some(isFacial);

      /* commit the gift redemption: a treatment gift is spent in full;
         a value gift draws down and binds to this account by email */
      if (giftCode && window.LumevinaGiftCards) {
        if (giftIsService) {
          window.LumevinaGiftCards.redeem(giftCode);
        } else if (giftUsed > 0) {
          window.LumevinaGiftCards.redeem(giftCode, giftUsed, { email: emailInput.value.trim() });
        }
        document.dispatchEvent(new CustomEvent("lumevina:giftcards-changed"));
      }

      /* Glow Rewards: spend the redemption, earn on what was paid */
      if (rw) {
        if (redeemedPts) rw.spend(redeemedPts, "Redeemed on deposit");
        if (usedReward === "welcome") rw.welcome.use();
        if (usedReward === "birthday") rw.birthday.claim(state.dayKey);
        var q = rw.award(charge, earnOpts, "Deposit — " + sessionName());
        earnedEl.textContent = q.points
          ? "✦ +" + q.points + " Glow Points earned · balance " + rw.points() + " ✦"
          : usedReward && usedReward !== "points"
          ? "✦ A reward was used on this visit, so it earns no points. Balance " + rw.points() + " ✦"
          : "✦ Balance " + rw.points() + " Glow Points";
        earnedEl.hidden = false;
      }
      var code = refInput.value.trim().toUpperCase();
      if (firstVisit && code && rw && code !== rw.refCode() && usedReward === "referral") {
        refNoteEl.textContent = "✉ Referral code " + code +
          " applied: $" + REF_OFF + " off this first facial, and your friend gets $15 in Glow Points once it's done.";
        refNoteEl.hidden = false;
      } else {
        refNoteEl.hidden = true;
      }

      /* remember this booking for add-to-calendar + the pre-visit form */
      lastBooking = {
        title: F_NAME + " — " + sessionName(),
        start: state.dayKey, startMin: state.slot, durMin: totalDur(),
        name: nameInput.value.trim(), email: emailInput.value.trim()
      };
      /* Google Calendar works everywhere; the calendar file can't be saved
         inside a claude.ai preview (js/save-file.js), so it steps aside there */
      if (gcalLink) {
        gcalLink.href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
          "&text=" + encodeURIComponent(lastBooking.title) +
          "&dates=" + icsStamp(lastBooking.start, lastBooking.startMin) + "/" + icsStamp(lastBooking.start, lastBooking.startMin + lastBooking.durMin) +
          "&ctz=America/Los_Angeles" +
          "&details=" + encodeURIComponent("Your appointment at Lumevina Aesthetics Spa. The deposit is paid; the balance is due at your visit.") +
          "&location=" + encodeURIComponent("Lumevina Aesthetics Spa, Woodland Hills, CA");
      }
      calBtn.hidden = !!(window.LumevinaSave && !window.LumevinaSave.canSave("ics"));
      intakeStatusEl.hidden = true;
      if (window.LumevinaIntake &&
          window.LumevinaIntake.hasFormFor(lastBooking.email)) {
        intakeStatusEl.textContent = "✓ Pre-visit form on file — tap to update.";
        intakeStatusEl.hidden = false;
      }

      payView.hidden = true;
      successView.hidden = false;
      /* React Bits effects (js/react-bits.js): a burst of sparks from the rose,
         and the points count in */
      if (window.LumevinaFX) {
        window.LumevinaFX.burst(successView.querySelector(".success-glyph"));
        if (rw) window.LumevinaFX.countUp(earnedEl);
      }
      modal.querySelector(".booking-done").focus();
    });
  });

  /* ── Add to calendar (.ics) + pre-visit form, from the success view ── */
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };

  var icsStamp = function (dayKey, mins) {
    /* local wall-clock time, no timezone suffix (floating) */
    var d = new Date(dayKey + "T00:00:00");
    d.setMinutes(mins);
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" +
      pad(d.getHours()) + pad(d.getMinutes()) + "00";
  };

  var downloadICS = function (b) {
    var uid = "lum-" + Date.now() + "@lumevina";
    var now = new Date();
    var dtstamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) +
      pad(now.getUTCDate()) + "T" + pad(now.getUTCHours()) +
      pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + "Z";
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lumevina//Booking//EN",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + dtstamp,
      "DTSTART:" + icsStamp(b.start, b.startMin),
      "DTEND:" + icsStamp(b.start, b.startMin + b.durMin),
      "SUMMARY:" + b.title,
      "DESCRIPTION:Your appointment at Lumevina Aesthetics Spa. A 50% deposit " +
        "has been paid; the balance is due at your visit.",
      "LOCATION:Lumevina Aesthetics Spa\\, Woodland Hills\\, CA",
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY",
      "DESCRIPTION:Lumevina Aesthetics Spa appointment tomorrow", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ];
    if (window.LumevinaSave) {
      window.LumevinaSave.file("lumevina-appointment.ics", lines.join("\r\n"), "text/calendar").catch(function () {});
      return;
    }
    var blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "lumevina-appointment.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  calBtn.addEventListener("click", function () {
    if (lastBooking) downloadICS(lastBooking);
  });

  intakeBtn.addEventListener("click", function () {
    if (window.LumevinaIntake) {
      window.LumevinaIntake.open(lastBooking
        ? { name: lastBooking.name, email: lastBooking.email, token: lastBooking.token || lastBooking.manage_token || "" } : {});
    }
  });

  document.addEventListener("lumevina:intake-saved", function () {
    intakeStatusEl.textContent = "✓ Pre-visit form received — thank you.";
    intakeStatusEl.hidden = false;
  });

  /* ── Book buttons, injected next to every add-to-cart ── */
  var CAL_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

  /* Services are booked (pick a time + 50% deposit), not bought — so the
     card's primary action is Book. Only the gift certificate stays a cart
     purchase, keeping "book" and "buy" from reading as the same thing. */
  /* With booking on GlossGenius, every Book control is a real link to her
     page: a link opens a new tab everywhere, where a script-opened window
     can be blocked */
  var bookControl = function () {
    if (!GG) { var bt = document.createElement("button"); bt.type = "button"; return bt; }
    var a = document.createElement("a");
    a.href = GG;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };
  if (GG) {
    document.querySelectorAll("a[data-open-booking]").forEach(function (a) {
      a.href = GG;
      a.target = "_blank";
      a.rel = "noopener";
    });
  }

  document.querySelectorAll(".product-foot .add-to-cart").forEach(function (btn) {
    if (btn.closest("#gift")) return;  // the gift card is a purchase, not a booking
    var b = bookControl();
    b.className = "btn btn-solid book-btn";
    b.textContent = "Book";
    /* keep the menu data on the page (Ask Lumevina reads prices from it) */
    b.setAttribute("data-id", btn.dataset.id); b.setAttribute("data-name", btn.dataset.name); b.setAttribute("data-price", btn.dataset.price);
    if (!GG) b.addEventListener("click", function () { openModal(btn.dataset.id); });
    btn.parentNode.insertBefore(b, btn);
    btn.remove();
  });

  function convertWaxAdd(btn) {
    var b = bookControl();
    b.className = "wax-book";
    b.innerHTML = CAL_ICON + '<span class="wax-book-label">Book</span>';
    /* keep the menu data on the page (Ask Lumevina reads prices from it) */
    b.setAttribute("data-id", btn.dataset.id); b.setAttribute("data-name", btn.dataset.name); b.setAttribute("data-price", btn.dataset.price);
    b.setAttribute("aria-label", "Book " + btn.dataset.name);
    if (!GG) b.addEventListener("click", function () { openModal(btn.dataset.id); });
    btn.parentNode.insertBefore(b, btn.nextSibling);
    btn.remove();
  }
  document.querySelectorAll(".wax-add").forEach(convertWaxAdd);

  /* the shop's "Book a consultation" opens Consultations in Services & Pricing instead (js/sectors.js, data-open-sector) */

  /* Site-wide Book links open this calendar instead of navigating */
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest &&
      e.target.closest("[data-open-booking]");
    if (!el) return;
    if (GG && el.tagName === "A") return;   /* a real link to her GlossGenius page */
    e.preventDefault();
    openModal();
  });

  /* ── LIVE (v3): the server books it (functions/book) ── */
  var framedPage = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  var go = function (url) {
    if (framedPage) {
      var w = window.open(url, "_blank", "noopener");
      if (!w) payStatus.innerHTML = 'Tap to <a href="' + url.replace(/"/g, "&quot;") + '" target="_blank" rel="noopener">open the secure payment page</a>.';
    } else location.assign(url);
  };
  var REASONS = {
    slot_taken: "That time was just taken. Go back and pick another.",
    forms: "One of the forms for this treatment is missing an answer. Go back to the sign-off step and fill it in.",
    hours: "That time isn't open any more. Go back and pick another.",
    members_first: "That Monday is for members until the Friday before. Pick another day, or book it from then.",
    time: "That time can't be booked online (it's too soon or too far ahead). Go back and pick another.",
    services: "One of these treatments can't be booked online. Ask me and I’ll book it for you.",
    email: "Check your name and email (signed in? book with your own email).",
    consent: "Please sign the consent first.",
    policies: ackMessage,
    offer_gone: "That Last-Minute Opening was just booked or taken down. Go back and pick another time.",
    offer_taken: "That Last-Minute Opening was just booked. Go back and pick another time.",
    offer_service: "That Last-Minute Opening is for a different treatment. Go back and pick it from the Last-Minute Openings.",
    offer_for_returning: "That opening is for returning clients, and there's no earlier visit under this email. Go back and pick a regular time, or use the email you've booked with before.",
    offer_for_new: "That opening is for new clients. Go back and pick a regular time.",
    holiday_month: "A holiday special is for a visit between Dec 18 and Jan 31. Pick a date in that window to keep your price.",
    holiday_rebook: "The holiday specials are for new bookings only, not for an appointment you cancelled to rebook. Evelyn is happy to help with any question.",
    holiday_member: "Only one promotion or reward may be applied per booking or order. A holiday special can’t be combined with a membership benefit.",
    holiday_stack: "Only one promotion or reward may be applied per booking or order.",
    bonus_used: "That holiday bonus has already been used. Remove the code to book without it.",
    bonus_dates: "The holiday bonus can only be used for a visit between Jan 1 and Mar 31, 2027. Pick a date in that window, or remove the code.",
    bonus_facial: "The holiday bonus is for a full-price facial. Pick a facial, or remove the code.",
    bonus_combine: "Only one promotion or reward may be applied per booking or order. Remove the bonus code, or the other discount.",
    payment_unavailable: "Payments aren't available right now. Please try again in a few minutes.",
    slow_down: "That's a lot of tries in a row. Give it a few minutes and try again."
  };
  /* the server answered but something broke on our side (Dec 9 2026): say so plainly (it was "check your connection",
     which read as their Wi-Fi) and offer the chat, where Evelyn sees it. She's alerted by the server either way. */
  var ourEnd = function (el, lead, cta) {
    el.textContent = (lead ? lead + " " : "") + "Something went wrong on my end, not your connection, and I've been alerted. ";
    if (window.LumevinaAsk && window.LumevinaAsk.open) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "linklike"; b.textContent = cta;
      b.addEventListener("click", function () { window.LumevinaAsk.open("", { top: true }); });
      el.appendChild(b);
    } else el.appendChild(document.createTextNode(cta + " in the chat."));
  };
  var noEmbed = false;
  var liveBook = function () {
    payBtn.disabled = true;
    payStatus.textContent = "Holding your time…";
    bookApi({
      action: "create", date: state.dayKey, start_min: state.slot,
      services: state.services.map(function (x) { return x.id; }),
      name: nameInput.value.trim(), email: emailInput.value.trim(),
      phone: phoneInput ? phoneInput.value.trim() : "", sms_ok: !!(smsCheck && smsCheck.checked),
      consent: { signature: consentSignature, policies: true }, flash: flashActive(), holiday: holidayActive(), offer: currentOffer() ? currentOffer().id : "",
      client_type: state.clientType || "",
      forms: (collectedForms || []).map(function (r) { return { form_id: r.form_id, answers: r.answers, signed_name: r.signed_name || "", signature_png: r.signature_png || "", guardian: r.guardian || null }; }), ref_code: activeReward() === "referral" ? referralCode() || "" : "", reward: activeReward() || "",
      points: (rw && redeemCheck.checked) ? pendingBlocks * rw.blockPoints : 0,
      gift_code: giftCode || "", use_member: memberUse,
      returnUrl: location.href.split(/[?#]/)[0],
      embedded: !!(window.LumevinaPay && window.LumevinaPay.on()) && !noEmbed   /* checkout on lumevina.com (js/pay-embed.js) */
    }).then(function (r) {
      payBtn.disabled = false;
      if (r.j.client_secret) {
        payStatus.textContent = "";
        try { sessionStorage.setItem("lumevina_booking_token", r.j.token); } catch (e) { /* private mode */ }
        var tok = r.j.token;
        window.LumevinaPay.open(r.j.client_secret, {
          title: r.j.due_cents ? "Your deposit" : "Card on file",
          onClose: function () {
            /* closed without paying: let the held time go, as the old "cancel" page did */
            if (tok) bookApi({ action: "release", token: tok });
            payStatus.textContent = "Your time wasn't held and nothing was charged. Pick a time to try again.";
            pullBusy();
          }
        }).catch(function () {
          if (tok) bookApi({ action: "release", token: tok });
          noEmbed = true;
          payStatus.textContent = "Couldn't open the payment form here. Tap the button again to pay on Stripe's secure page.";
        });
        return;
      }
      if (r.j.url) {
        payStatus.textContent = "Opening the secure payment page…";
        try { sessionStorage.setItem("lumevina_booking_token", r.j.token); } catch (e) { /* private mode */ }
        go(r.j.url);
        return;
      }
      if (r.j.confirmed) { showServerSuccess(r.j.booking); return; }
      if (!REASONS[r.j.reason]) { ourEnd(payStatus, "", "Message me and I'll book you"); return; }
      payStatus.textContent = REASONS[r.j.reason];
      if (r.j.reason === "slot_taken") pullBusy();
    }, function () {
      payBtn.disabled = false;
      payStatus.textContent = "Couldn't reach the booking server. Check your connection and try again.";
    });
  };

  /* the success view, from the server's booking */
  var showServerSuccess = function (v) {
    var hhmm = function (m) { return fmtTime(m) + " – " + fmtTime(m + v.dur_min); };
    summaryEl.textContent = v.names + " · " + keyDate(v.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + " · " + hhmm(v.start_min);
    modal.querySelector(".booking-paid").textContent = v.member ? "Your membership facial: nothing to pay today."
      : v.paid_cents ? "Deposit paid: " + pay.money(v.paid_cents / 100) + ". It goes toward your total."
      : "Your card holds the time" + (v.card ? " (" + v.card + ")" : "") + ". Nothing was charged.";
    modal.querySelector(".success-order").hidden = true;
    if (v.points_earned) {
      earnedEl.textContent = v.points_earned ? "✦ +" + v.points_earned + " Glow Points" : (v.reward ? "✦ A reward was used on this visit, so it earns no points" : "✦ Glow Points land when your visit is checked out");
      earnedEl.hidden = false;
    } else earnedEl.hidden = true;
    refNoteEl.hidden = true;
    var sub = modal.querySelector(".booking-success-sub");
    if (sub) sub.textContent = "A confirmation email is on its way, with a link to move it once or cancel it. Up to 24 hours before, there's no charge. The balance is due at your visit.";
    lastBooking = { title: F_NAME + " — " + v.names, start: v.date, startMin: v.start_min, durMin: v.dur_min,
      name: v.name || nameInput.value.trim(), email: emailInput.value.trim() };
    if (gcalLink) {
      gcalLink.href = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(lastBooking.title) +
        "&dates=" + icsStamp(v.date, v.start_min) + "/" + icsStamp(v.date, v.start_min + v.dur_min) + "&ctz=America/Los_Angeles" +
        "&location=" + encodeURIComponent("Lumevina Aesthetics Spa, Woodland Hills, CA");
    }
    calBtn.hidden = !!(window.LumevinaSave && !window.LumevinaSave.canSave("ics"));
    intakeStatusEl.hidden = true;
    if (modal.getAttribute("aria-hidden") !== "false") {
      lastFocus = document.activeElement;
      modal.setAttribute("aria-hidden", "false");
      overlay.hidden = false;
      document.body.style.overflow = "hidden";
    }
    formView.hidden = true; consentView.hidden = true; payView.hidden = true; repickView.hidden = true;
    successView.hidden = false;
    if (window.LumevinaFX) window.LumevinaFX.burst(successView.querySelector(".success-glyph"));
    document.dispatchEvent(new CustomEvent("lumevina:booked", { detail: { live: true, booking: v, formsDone: !!(collectedForms && collectedForms.length) } }));
    modal.querySelector(".booking-done").focus();
  };

  /* back from Stripe: ?booked=<token> (the webhook confirms it a moment later),
     or ?booked=cancelled&b=<token> (the time is let go) */
  var returned = function () {
    var q = /[?&]booked=([0-9a-f]{32}|cancelled)/.exec(location.search);
    if (!q || !LIVE) return;
    var token = q[1] === "cancelled" ? (/[?&]b=([0-9a-f]{32})/.exec(location.search) || [])[1] : q[1];
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* old browser */ }
    if (q[1] === "cancelled") {
      if (token) bookApi({ action: "release", token: token });
      openModal();
      statusEl.textContent = "Your time wasn't held and nothing was charged. Pick a time to try again.";
      return;
    }
    var tries = 0;
    var look = function () {
      bookApi({ action: "get", token: token }).then(function (r) {
        var b = r.j.booking;
        if (b && b.status === "pending" && ++tries < 6) { setTimeout(look, 1500); return; }
        if (b) showServerSuccess(b);
      });
    };
    look();
  };

  /* moving a live booking (js/manage.js): the calendar, then functions/book → reschedule */
  var openLiveMove = function (v, done) {
    if (v.moves_left === 0) { moveLimitNotice(); return; }
    openReschedule({ services: v.services }, -1);
    liveMove = { token: v.token, done: done, acceptLate: !!v.accept_late };
    rescheduleNote.textContent = "Moving " + v.names + " (now " + v.when + "). Pick a new day and time: your deposit comes with it. An appointment can be moved online once. " +
      (v.accept_late ? "It's less than 24 hours away, so moving it is charged 50% of the service price when you confirm the new time."
        : "More than 24 hours ahead, so there's no charge; moving it less than 24 hours before is charged 50% of the service price.");
  };

  /* ── a full day: the waitlist ── */
  var joinWaitlist = function (key, box) {
    var name = nameInput.value.trim(), email = emailInput.value.trim();
    var say = box.querySelector(".wl-status");
    if (!name || !email || !emailInput.checkValidity()) {
      say.textContent = "Add your name and email first, then tap Join the waitlist.";
      nameInput.focus();
      return;
    }
    var entry = { date: key, services: state.services.map(function (x) { return x.id; }), name: name, email: email,
      phone: phoneInput ? phoneInput.value.trim() : "", sms_ok: !!(smsCheck && smsCheck.checked) };
    var done = function () {
      say.textContent = "You're on the waitlist. If a time opens that day, you'll hear by email" + (entry.sms_ok && entry.phone ? " and text" : "") + ", and the first to book gets it.";
      box.querySelector(".wl-join").disabled = true;
    };
    if (LIVE) {
      bookApi(Object.assign({ action: "waitlist" }, entry)).then(function (r) { if (r.ok) done(); else say.textContent = "That didn't go through. Try again."; },
        function () { say.textContent = "Couldn't reach the server. Try again."; });
      return;
    }
    /* demo: this browser keeps it, and the dashboard shows it */
    try {
      var list = JSON.parse(localStorage.getItem("lumevina_waitlist")) || [];
      if (!list.some(function (w) { return w.date === key && w.email.toLowerCase() === email.toLowerCase(); })) {
        list.push(Object.assign({ id: "w" + Date.now().toString(36), at: new Date().toISOString(), status: "waiting" }, entry));
        localStorage.setItem("lumevina_waitlist", JSON.stringify(list));
      }
    } catch (e) { /* private mode */ }
    done();
  };

  /* ── for the calendar on the page (js/book-section.js) ──
     the same rules as the booking sheet, for one service's length */
  var startsOpen = function (key, dur, ids, isNew) {
    var userSet = userBusyCells(key);
    return candidateStarts(dur, key, ids, isNew).filter(function (t) {
      return !tooSoon(key, t) && blockFree(key, t, dur, userSet, ids);
    });
  };
  /* a session's length with any add-ons picked before the times show (the Book section) */
  var withAddons = function (s, addons) {
    return s ? s.dur + (addons || []).reduce(function (a, id) { return a + (byId[id] ? byId[id].dur : 0); }, 0) : 0;
  };
  var publicDay = function (d, serviceId, addons, clientType) {
    var s = byId[serviceId];
    var kind = extraKind(d);
    var info = { date: d, key: dateKey(d), extra: !!kind, kind: kind, locked: false, count: 0, state: "open" };
    if (d < startOfDay(new Date()) || d > lastBookableFor([serviceId])) { info.state = "out"; return info; }
    if (!hoursOf(info.key)) { info.state = "closed"; return info; }
    info.locked = kind === "monday" && lockedForVisitor(d);
    info.count = s ? startsOpen(info.key, withAddons(s, addons), [serviceId], asNew(clientType)).length : 0;
    info.state = info.count === 0 ? "full" : info.count <= FEW_LEFT ? "few" : "open";
    return info;
  };

  window.LumevinaBooking = {
    open: openModal,
    external: GG,
    list: function () { return services.slice(); },
    ahead: BOOK_AHEAD_DAYS,
    lastBookable: function (serviceId) { return lastBookableFor([serviceId]); },   /* a holiday special reaches Jan 31 while booking is open */
    day: publicDay,
    /* every start the day's hours allow, each marked free or taken */
    times: function (key, serviceId, addons, clientType) {
      var s = byId[serviceId];
      if (!s) return [];
      var dur = withAddons(s, addons), isNew = asNew(clientType), free = startsOpen(key, dur, [serviceId], isNew), F = window.LumevinaFlash;
      return candidateStarts(dur, key, [serviceId], isNew).map(function (t) {
        /* one of the Last-Minute Openings at this time, for this treatment and this kind of client */
        var o = F && F.match(key, t, [serviceId], isNew);
        return { slot: t, time: fmtTime(t), free: free.indexOf(t) !== -1, flash: !!o, offer: o ? F.label(o) : "", exact: t % CELL !== 0 };
      });
    },
    closedLabel: function () { return H ? H.closedLabel() : "Closed Sundays and Mondays"; },
    summary: function () { return H ? H.summary() : "Tue–Sat, 8:00 AM–6:00 PM · lunch 12:00–12:30"; },
    reschedule: openReschedule,
    startReschedule: startReschedule,
    moveLive: openLiveMove,
    live: LIVE,
    openings: openings,
    service: function (id) { return byId[id] || null; },
    hasBooked: function () { return loadBookings().length > 0; },
    /* when the next appointment on this device starts, or null */
    next: function () {
      var now = Date.now();
      var starts = loadBookings().filter(function (b) { return !b.cancelled; }).map(bookingStartOf).filter(function (d) { return d.getTime() > now; })
        .sort(function (a, b) { return a - b; });
      return starts[0] || null;
    }
  };
  returned();
})();
