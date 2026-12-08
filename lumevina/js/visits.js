/* Lumevina — the website's own visit counter, for Studio → Website visits
 *
 * One record per page load, sent to functions/track: the page, where the visitor came from (Instagram, Google, a
 * GlossGenius link, typed in), phone or computer, which parts of the page came on screen, and how long the page was in
 * front of them. No name, email, IP address or cookie is kept. To count unique visitors per day, this browser keeps a
 * random id and sends only a one-way hash of it with the date, so no visit can be linked to another day's.
 *
 * Not counted: automated browsers and crawlers, and any browser where Evelyn is signed in to Studio (her own visits).
 */
(function () {
  "use strict";

  try {
    if (navigator.webdriver) return;
    if (/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent)) return;
    if (localStorage.getItem("lumevina_studio_key")) return;
  } catch (e) { /* private mode: still count */ }

  var shop = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var base = /^https:\/\//.test(shop.supabase || "") ? shop.supabase.replace(/\/$/, "") : "https://jvyfpinskbcuojpbvrhu.supabase.co";
  var URL_ = base + "/functions/v1/track";

  var path = location.pathname.replace(/\/index\.html$/, "/");
  var page = path === "/" || /\/$/.test(path) ? "/" : "/" + path.split("/").pop();
  if (["/", "/school.html", "/privacy.html", "/404.html"].indexOf(page) === -1) return;

  var uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  };
  var day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  /* the browser's random id, and whether it has been here before today */
  var vid = "", ret = false;
  try {
    vid = localStorage.getItem("lumevina_vid") || "";
    if (!vid) { vid = uuid(); localStorage.setItem("lumevina_vid", vid); }
    var seen = localStorage.getItem("lumevina_seen");
    ret = !!seen && seen < day;
    if (!seen) localStorage.setItem("lumevina_seen", day);
  } catch (e) { vid = uuid(); }

  /* where they came from: a tagged link first, then the site that sent them */
  var q = new URLSearchParams(location.search);
  var tag = (q.get("utm_source") || q.get("ref") || "").toLowerCase();
  var refHost = "";
  try { refHost = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch (e) { refHost = ""; }
  if (refHost && refHost === location.hostname.replace(/^www\./, "")) refHost = "";
  var source = (function () {
    var t = tag || refHost;
    if (q.get("fbclid") && !tag) t = "facebook";
    if (q.get("gclid") && !tag) t = "google";
    if (!t) return "direct";
    if (/instagram|^ig$/.test(t)) return "instagram";
    if (/facebook|^fb$|fb\.me|messenger/.test(t)) return "facebook";
    if (/google/.test(t)) return "google";
    if (/bing/.test(t)) return "bing";
    if (/tiktok/.test(t)) return "tiktok";
    if (/yelp/.test(t)) return "yelp";
    if (/glossgenius/.test(t)) return "glossgenius";
    if (/mail|newsletter|resend/.test(t)) return "email";
    if (/sms|text/.test(t)) return "text";
    return "other";
  })();

  var coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  var w = Math.min(screen.width || innerWidth, screen.height || innerHeight);
  var device = coarse ? (w >= 700 ? "tablet" : "phone") : "computer";

  var send = function (body, closing) {
    var text = JSON.stringify(body);
    try {
      if (closing && navigator.sendBeacon) { navigator.sendBeacon(URL_, new Blob([text], { type: "text/plain" })); return; }
      fetch(URL_, { method: "POST", body: text, headers: { "Content-Type": "text/plain" }, keepalive: true, mode: "cors" }).catch(function () {});
    } catch (e) { /* never break the page */ }
  };

  var hash = function (s) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join("").slice(0, 32);
      });
    }
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0; h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519) >>> 0; }
    return Promise.resolve(("00000000" + h1.toString(16)).slice(-8) + ("00000000" + h2.toString(16)).slice(-8));
  };

  var id = uuid(), visit = null;
  var seenSections = {};
  var shown = 0, since = document.visibilityState === "visible" ? Date.now() : 0;
  var seconds = function () { return Math.round((shown + (since ? Date.now() - since : 0)) / 1000); };

  hash(vid + "|" + day).then(function (visitor) {
    visit = { id: id, page: page, source: source, ref: refHost, device: device, visitor: visitor, ret: ret };
    send(visit, false);
  });

  /* the parts of the page that came on screen: a section counts once a third of it, or half the screen, shows it
     (checked as the page scrolls, so a section taller than the screen counts too) */
  var IDS = ["shop", "services", "flash", "book", "membership", "rewards", "my", "results", "reviews", "gift", "contact", "about", "watch", "policies"];
  var check = function () {
    var vh = window.innerHeight || 1;
    IDS.forEach(function (sid) {
      if (seenSections[sid]) return;
      var el = document.getElementById(sid);
      if (!el || el.hidden || !el.offsetParent) return;
      var r = el.getBoundingClientRect();
      var shown = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (shown > 0 && (shown >= vh * 0.5 || shown >= r.height * 0.33)) seenSections[sid] = 1;
    });
  };
  var timer = 0;
  var soon = function () { if (!timer) timer = setTimeout(function () { timer = 0; check(); }, 250); };
  window.addEventListener("scroll", soon, { passive: true });
  window.addEventListener("resize", soon);
  window.addEventListener("load", soon);

  /* as the page is hidden or left: what they saw and for how long (sent again if they come back and leave again) */
  var flush = function () {
    if (!visit) return;
    send({ id: visit.id, page: visit.page, source: visit.source, ref: visit.ref, device: visit.device, visitor: visit.visitor, ret: visit.ret,
      sections: Object.keys(seenSections), seconds: seconds() }, true);
  };
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") { if (since) { shown += Date.now() - since; since = 0; } flush(); }
    else if (!since) since = Date.now();
  });
  window.addEventListener("pagehide", flush);
})();
