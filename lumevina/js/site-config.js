/* Lumevina — site switches
 *
 * The choices Evelyn makes about the website, in one place. Loaded first,
 * in the <head>, so the page never flashes a section that's off.
 *
 * 1. Which version runs: one switch.
 *      "v2"  products first. Booking stays on GlossGenius (her choice,
 *            Oct 19), and Glow Membership and Glow Points are held back.
 *      "v3"  everything moves home: booking on this website (deposits, a
 *            card on file, reminders, cancelling and moving online),
 *            Glow Membership and Glow Points. GlossGenius stays only as a
 *            link for appointments already booked there.
 *    Try v3 before switching: open the site with ?preview=v3 at the end of
 *    the address. Only that browser sees it (until the tab closes), with a
 *    small "Previewing v3" note to leave it. ?preview=v2 previews v2 the
 *    same way once v3 is on.
 *
 * 2. Extra sections, on top of the version (hidden, not deleted):
 *      "routine"     Glow Routine (the monthly product refill)
 *      "school"      Skin School (the online course)
 *      "partners"    links out to the brands' own websites (GlyMed Plus,
 *                    Le Mieux, Beautology Lab), off while the shop sells
 *                    those lines here
 *      "app"         the app page: the website on the home screen, with the membership
 *    (v3 brings "membership", "rewards" and "app" with it.)
 *
 * 3. Where clients book, in v2 (v3 always books here).
 *      "glossgenius"  every Book button opens her GlossGenius page (now:
 *                     she keeps her calendar, deposits and checkout there;
 *                     the page shows no "coming soon" badge any more: clients
                     can already book online through GlossGenius)
 *      "both"         this website's calendar, plus a "Book there instead"
 *                     link to her GlossGenius page
 *      "site"         this website's calendar only
 *    With "both" (and in v3, while GlossGenius appointments are still on
 *    her calendar), the two calendars see each other's bookings through
 *    her Google Calendar (server/README.md → Running both calendars).
 */
(function () {
  "use strict";

  var CONFIG = window.LUMEVINA_CONFIG = {
    version: "v3",
    features: [],
    /* pay over time (Klarna, Afterpay, Affirm): true = the site says so (cart, each service, the FAQ).
       The methods themselves are switched on in Evelyn's Stripe Dashboard (GO-LIVE.md); set false here
       if she doesn't switch them on. PAY_LATER=off on the server hides them on Stripe's page too. */
    payLater: true,
    /* flip to true the day Stripe takes real payments: the footer's "Demo storefront" notice goes away (GO-LIVE.md) */
    paymentsLive: true,
    /* the assistant: Claude answers from Evelyn's playbook through the server
       (server/functions/ask). Empty = the keyword answers in js/ask.js. */
    ask: {
      endpoint: "https://jvyfpinskbcuojpbvrhu.supabase.co/functions/v1/ask",   /* e.g. https://<project>.supabase.co/functions/v1/ask */
      key: "sb_publishable_G_tN1usSB5Lup8AM6eR5XA_0XsaCvyL"         /* the Supabase anon key (public), sent with each question */
    },
    /* the shop's live stock and checkout (server/: the products table and
       shelf view, the create-checkout and studio functions). Empty = demo:
       stock is kept in this browser and the card form is a test. Filled
       in = one shared count for the website and the dashboard, real
       payments through Stripe Checkout, and Lumevina Studio's notifications. */
    shop: {
      supabase: "https://jvyfpinskbcuojpbvrhu.supabase.co",   /* e.g. https://<project>.supabase.co */
      key: "sb_publishable_G_tN1usSB5Lup8AM6eR5XA_0XsaCvyL",        /* the Supabase anon key (public) */
      /* Stripe's publishable key (pk_live_…, public: Stripe → Developers → API keys). Filled in = checkout opens on
         lumevina.com (js/pay-embed.js). Empty = Stripe's own page, as before. */
      /* the payment box right inside the skincare checkout form (js/pay-inline.js). false = the checkout panel instead */
      inlinePay: true,
      stripeKey: "pk_live_51KRCB3J1cpTziHwKYYWKMceWcLLiD6XCWur2Cs6cs0VR0QygXKirvBey56sbOlU1JOvf6LYS8mVizIptu2RSJasP0066sbuuV0",
      /* true = the shelf is counted: Evelyn's Nov 20 inventory (js/catalog.js) is
         the count, so a product at 0 reads "Out of stock" ("Request this product")
         and one that runs low reads "Only N left". Keep the counts right in the
         dashboard's Inventory as stock arrives and sells.
         false = the shelf isn't counted yet: every product without a count of
         hers reads "In stock" and sells without limit, online and in the
         dashboard. Remove the line to go back to "Ask about stock" for
         products with no count. */
      countStock: true
    },
    booking: {
      /* new clients book here; clients who already book with Evelyn on
         GlossGenius can still use it for now, with a note that everything
         is moving here */
      /* Evelyn, Oct 19: hold off on booking through the website while she
         gets used to it. Every Book button opens her GlossGenius page. When
         she's ready: mode "both" (both places), later "site" (website only). */
      mode: "glossgenius",
      soon: true,
      glossgenius: "https://lumevina.glossgenius.com/",
      /* both calendars in sync: the server's availability function
         (website bookings + her Google Calendar, where GlossGenius writes
         its appointments). Empty = sample times. */
      availability: "https://jvyfpinskbcuojpbvrhu.supabase.co/functions/v1/availability"   /* e.g. https://<project>.supabase.co/functions/v1/availability */
    }
  };

  /* each version's sections and booking */
  var VERSIONS = {
    v2: { features: [], booking: null },
    v3: { features: ["membership", "rewards", "app"], booking: "site" },
    /* everything at once (v3 plus the app page). Skin School came off the website on
       Nov 16: add "school" back here, or to features above, to bring it back */
    v4: { features: ["membership", "rewards", "app"], booking: "site" }
  };
  /* ?preview=v3 (or v2, v4): this browser only, until the tab closes */
  var preview = null;
  try {
    var asked = /[?&]preview=(v2|v3|v4|off)\b/.exec(location.search);
    if (asked) {
      if (asked[1] === "off") sessionStorage.removeItem("lumevina_preview");
      else sessionStorage.setItem("lumevina_preview", asked[1]);
    }
    preview = sessionStorage.getItem("lumevina_preview");
  } catch (e) { /* storage off: no preview */ }
  if (preview && VERSIONS[preview] && preview !== CONFIG.version) CONFIG.previewing = preview;
  CONFIG.running = CONFIG.previewing || (VERSIONS[CONFIG.version] ? CONFIG.version : "v2");
  var V = VERSIONS[CONFIG.running];
  V.features.forEach(function (f) { if (CONFIG.features.indexOf(f) === -1) CONFIG.features.push(f); });
  if (V.booking) { CONFIG.booking.mode = V.booking; CONFIG.booking.soon = false; }

  var root = document.documentElement;
  root.classList.add("is-" + CONFIG.running);
  CONFIG.features.forEach(function (f) { root.classList.add("has-" + f); });
  if (CONFIG.payLater === false) root.classList.add("no-pay-later");
  if (CONFIG.paymentsLive) root.classList.add("payments-live");
  /* opened inside an app's viewer on a phone (the Claude app shows the site in
     a frame, with its own × and ⋯ floating over the top strip, and taps there
     never reach the page): the header moves down, clear of them (css: html.in-app) */
  var framed = true;
  try { framed = window.self !== window.top; } catch (e) { /* a cross-origin frame */ }
  if (framed && window.matchMedia && window.matchMedia("(pointer: coarse)").matches) root.classList.add("in-app");
  var gg = /^https:\/\//.test(CONFIG.booking.glossgenius || "");
  root.classList.add(CONFIG.booking.mode === "glossgenius" && gg ? "book-glossgenius"
    : CONFIG.booking.mode === "both" && gg ? "book-both" : "book-site");
  if (CONFIG.booking.mode === "glossgenius" && gg && CONFIG.booking.soon) root.classList.add("book-soon");

  window.LumevinaFeatures = {
    on: function (f) { return CONFIG.features.indexOf(f) !== -1; },
    version: CONFIG.running
  };

  /* previewing: a small note to leave it */
  if (CONFIG.previewing) {
    var note = function () {
      if (document.querySelector(".preview-note")) return;
      var a = document.createElement("a");
      a.className = "preview-note";
      a.href = location.pathname + "?preview=off" + location.hash;
      a.innerHTML = "Previewing " + CONFIG.previewing + " <span>· leave</span>";
      a.setAttribute("aria-label", "Previewing " + CONFIG.previewing + ". Leave the preview");
      document.body.appendChild(a);
    };
    if (document.body) note(); else document.addEventListener("DOMContentLoaded", note);
  }
})();

/* The holiday promos (Dec 2026), decided by the day in Los Angeles. The same dates and amounts as
   server/functions/_shared/promos.ts: change both together. The server decides what's charged; this
   only keeps the words on the page in step.
     Give $25, get $25   through Jan 31 2027 (normally $15 and $15 in points)
     Holiday gift bonus  through Dec 31 2026: $200+ in gift certificates online, a $25 bonus certificate for the buyer
   On the page: [data-promo-amt="referral"] shows the friend's amount ("$25" or "$15"), and
   [data-promo-show="referral-holiday" | "gift-bonus"] shows only while that promo runs. */
(function () {
  var REFERRAL_UNTIL = "2027-01-31", GIFT_UNTIL = "2026-12-31";
  var laDay = function (ms) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" })
        .format(new Date(ms == null ? Date.now() : ms));
    } catch (e) { return new Date(ms == null ? Date.now() : ms).toISOString().slice(0, 10); }
  };
  var P = window.LumevinaPromos = {
    laDay: laDay,
    referralHoliday: function (ms) { return laDay(ms) <= REFERRAL_UNTIL; },
    referralOff: function (ms) { return P.referralHoliday(ms) ? 25 : 15; },         /* dollars off the friend's first facial */
    referralBonus: function (ms) { return P.referralHoliday(ms) ? 500 : 300; },     /* Glow Points for the client who shared */
    referralUntil: "January 31",
    giftBonusOn: function (ms) { return laDay(ms) <= GIFT_UNTIL; },
    giftBonus: { min: 200, amount: 25, until: "December 31", use: "January 1 – March 31, 2027" },
    on: function (name) { return name === "referral-holiday" ? P.referralHoliday() : name === "gift-bonus" ? P.giftBonusOn() : false; }
  };
  var paint = function () {
    var amt = document.querySelectorAll('[data-promo-amt="referral"]');
    for (var i = 0; i < amt.length; i++) amt[i].textContent = "$" + P.referralOff();
    var show = document.querySelectorAll("[data-promo-show]");
    for (var j = 0; j < show.length; j++) show[j].hidden = !P.on(show[j].getAttribute("data-promo-show"));
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint); else paint();
})();

/* The home page always opens at the top (Dec 7 2026): a refresh, or coming back to it, starts at the opening photo
   instead of wherever the page was left. Plain section addresses (#shop, #services…) are dropped on a refresh;
   private links that do something (#form=…, ?intake=1, a booking's manage link) are left alone. */
(function () {
  if (!/(^|\/)(index\.html)?$/.test(location.pathname)) return;
  try { history.scrollRestoration = "manual"; } catch (e) { /* old browser */ }
  var nav = null;
  try { nav = performance.getEntriesByType("navigation")[0]; } catch (e) { /* old browser */ }
  var reload = nav ? nav.type === "reload" || nav.type === "back_forward" : false;
  if (reload && /^#[A-Za-z][\w-]*$/.test(location.hash)) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* file:// */ }
  }
  var top = function () { if (!location.hash) window.scrollTo(0, 0); };
  top();
  window.addEventListener("load", function () { top(); setTimeout(top, 0); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) top(); });
})();
