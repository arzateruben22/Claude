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
  var money = function (c) { return "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)); };
  var NAMES = {
    "new-client-consultation": "First Visit Facial", "new-client-consultation-acne": "Acne Program Consultation + Treatment",
    "lumevina-custom-facial": "Lumevina Custom Facial", "monthly-acne-treatment": "Monthly Acne Treatment"
  };
  var set = function (key, text) { if (section) Array.prototype.forEach.call(section.querySelectorAll('[data-hol="' + key + '"]'), function (n) { n.textContent = text; }); };

  /* the words, from the shared constants */
  var S = H.skincare, F = H.facials, G = H.gift;
  var endsLine = function (day) { return "Ends " + mdFull(day) + " at 11:59 PM PT."; };
  set("skincare-when", range(S.from, S.to)); set("skincare-ends", endsLine(S.to));
  set("skincare-pct", S.pct + "%"); set("skincare-big-pct", S.bigPct + "%"); set("skincare-big-at", money(S.bigAtCents));
  set("facials-when", "Book " + range(F.bookFrom, F.bookTo) + " · visits through " + md(F.visitTo));
  set("facials-ends", "Booking ends " + mdFull(F.bookTo) + " at 11:59 PM PT.");
  /* the worked examples: the 25% replaces the 20% at $200, never on top of it */
  set("skincare-examples", "For example: " + [10000, 15000, 20000, 30000, 50000].map(function (c) { var pct = c >= S.bigAtCents ? S.bigPct : S.pct; return money(c) + " → " + money(Math.round(c * (100 - pct) / 100)); }).join(" · "));
  set("gift-when", range(G.from, G.to)); set("gift-ends", "The bonus ends " + mdFull(G.to) + " at 11:59 PM PT. Gift certificates remain available afterward.");
  set("gift-min", money(G.minCents)); set("gift-bonus", money(G.bonusCents));
  set("gift-use", mdFull(G.useFrom) + " – " + mdFull(G.useTo) + ", " + G.useTo.slice(0, 4));
  var list = section && section.querySelector('[data-hol="facials-list"]');
  if (list) {
    list.textContent = "";
    Object.keys(H.specials).forEach(function (id) {
      var li = document.createElement("li"), name = document.createElement("span"), price = document.createElement("span"), was = document.createElement("s"), now = document.createElement("b");
      name.textContent = NAMES[id] || id; was.textContent = money(H.specials[id].regular); now.textContent = money(H.specials[id].promo);
      was.setAttribute("aria-label", "was " + was.textContent); price.append(was, now); li.append(name, price); list.appendChild(li);
    });
    /* Glow Premium: its price stays, a gift comes with it */
    var gli = document.createElement("li"), gn = document.createElement("span"), gp = document.createElement("span");
    gn.textContent = "Glow Premium Facial"; gp.className = "hol-gift-tag"; gp.textContent = "+ luxury gift"; gli.append(gn, gp); list.appendChild(gli);
  }

  /* what shows right now (and again every half minute, so an ending promotion goes by itself) */
  var paint = function () {
    var on = { skincare: H.skincareActive(), facials: H.facialsBookingOpen(), gift: H.giftBonusActive() }, any = on.skincare || on.facials || on.gift;
    if (section) {
      Array.prototype.forEach.call(section.querySelectorAll("[data-promo]"), function (c) { c.hidden = !on[c.getAttribute("data-promo")]; });
      section.hidden = !any;
      /* the intro names only what is still running */
      var live = [on.skincare && "professional skincare", on.facials && "facial treatments", on.gift && "gift certificates"].filter(Boolean);
      if (live.length) set("on-now", live.length > 1 ? live.slice(0, -1).join(", ") + " and " + live[live.length - 1] : live[0]);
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
    if (banner && any) document.documentElement.style.setProperty("--hol-h", banner.offsetHeight + "px");
  };
  paint();
  setInterval(paint, 30000);
  window.addEventListener("resize", paint);
})();
