/* Lumevina's First-Ever Holiday Sale (Dec 18–31 2026), the home page: a slim banner and three promotion cards, each with its own
 * deadline. Dates, amounts and prices come from js/holiday.js (the same ones the server uses), in California time; every card
 * and the banner hide themselves when their promotion ends, and nothing shows before Dec 18. No deploy needed to start or stop.
 */
(function () {
  "use strict";
  var H = window.LumevinaHoliday;
  var section = document.getElementById("holiday"), banner = document.getElementById("holiday-banner");
  if (!H || (!section && !banner)) return;   /* product pages and guides have the banner only (its link goes to the home page's section) */
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var md = function (day) { return MON[+day.slice(5, 7) - 1] + " " + (+day.slice(8)); };
  var mdFull = function (day) { return FULL[+day.slice(5, 7) - 1] + " " + (+day.slice(8)); };
  var range = function (a, b) { return md(a) + "–" + (a.slice(5, 7) === b.slice(5, 7) ? String(+b.slice(8)) : md(b)); };
  var ends = function (day) { return "ends " + md(day) + ", 11:59 PM PT"; };
  var money = function (c) { return "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)); };
  var NAMES = {
    "new-client-consultation": "First Visit Facial", "new-client-consultation-acne": "Acne Program Consultation + Treatment",
    "lumevina-custom-facial": "Lumevina Custom Facial", "monthly-acne-treatment": "Monthly Acne Treatment"
  };
  var set = function (key, text) { if (section) Array.prototype.forEach.call(section.querySelectorAll('[data-hol="' + key + '"]'), function (n) { n.textContent = text; }); };

  /* the words, from the shared constants */
  var S = H.skincare, F = H.facials, G = H.gift;
  set("skincare-when", range(S.from, S.to) + " · " + ends(S.to));
  set("skincare-pct", S.pct + "%"); set("skincare-big-pct", S.bigPct + "%"); set("skincare-big-at", money(S.bigAtCents));
  set("facials-when", "Book " + range(F.bookFrom, F.bookTo) + " · " + ends(F.bookTo) + " · appointments through " + mdFull(F.visitTo) + ", " + F.visitTo.slice(0, 4));
  set("glow-gift", "Glow Premium Facial: a complimentary luxury skincare gift with your full-price treatment.");
  /* the worked examples: the 25% replaces the 20% at $200, never on top of it */
  set("skincare-examples", [10000, 15000, 20000, 30000, 50000].map(function (c) { var pct = c >= S.bigAtCents ? S.bigPct : S.pct; return money(c) + " → " + money(Math.round(c * (100 - pct) / 100)); }).join(" · "));
  set("gift-when", range(G.from, G.to) + " · " + ends(G.to));
  set("gift-min", money(G.minCents)); set("gift-bonus", money(G.bonusCents));
  set("gift-use", "to use " + mdFull(G.useFrom) + " – " + mdFull(G.useTo) + ", " + G.useTo.slice(0, 4));
  var list = section && section.querySelector('[data-hol="facials-list"]');
  if (list) {
    list.textContent = "";
    Object.keys(H.specials).forEach(function (id) {
      var li = document.createElement("li"), name = document.createElement("span"), price = document.createElement("span"), was = document.createElement("s"), now = document.createElement("b");
      name.textContent = NAMES[id] || id; was.textContent = money(H.specials[id].regular); now.textContent = money(H.specials[id].promo);
      was.setAttribute("aria-label", "was " + was.textContent); price.append(was, now); li.append(name, price); list.appendChild(li);
    });
  }

  /* what shows right now (and again every half minute, so an ending promotion goes by itself) */
  var paint = function () {
    var on = { skincare: H.skincareActive(), facials: H.facialsBookingOpen(), gift: H.giftBonusActive() }, any = on.skincare || on.facials || on.gift;
    if (section) {
      Array.prototype.forEach.call(section.querySelectorAll("[data-promo]"), function (c) { c.hidden = !on[c.getAttribute("data-promo")]; });
      section.hidden = !any;
    }
    if (banner) {
      banner.hidden = !any;
      /* the words follow what is still running, so an ended offer is never advertised (skincare ends Dec 21, the gift bonus Dec 24, the treatment specials Dec 31) */
      var words = on.skincare ? ["Our first-ever holiday sale is here. Enjoy up to " + S.bigPct + "% off skincare + exclusive treatment specials.", "Shop now"]
        : on.gift ? ["Our first-ever holiday sale is here. Enjoy exclusive treatment specials + a " + money(G.bonusCents) + " bonus with gift certificates.", "Book now"]
        : ["Our first-ever holiday sale is here. Enjoy exclusive treatment specials through " + mdFull(F.bookTo) + ".", "Book now"];
      var t = banner.querySelector(".hol-banner-text"), g = banner.querySelector(".hol-banner-go");
      if (t) t.textContent = words[0];
      if (g) { g.textContent = words[1] + " →"; }
    }
    document.documentElement.classList.toggle("hol-on", !!any && !!banner);
  };
  paint();
  setInterval(paint, 30000);
})();
