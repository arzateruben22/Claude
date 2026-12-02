/* Lumevina — FAQ & Policies as a row of chips
 *
 * The questions stay as <details> in the page (the chat's knowledge build reads
 * them, and they work without this script). With it, the questions become small
 * chips that wrap a few to a line; tapping one opens its answer in a card under
 * the chips, and tapping it again (or another) closes it. One open at a time.
 */
(function () {
  "use strict";
  var list = document.querySelector(".fp-list");
  if (!list) return;
  var items = Array.prototype.slice.call(list.querySelectorAll("details.policy"));
  if (!items.length) return;

  /* shorter chip labels, so a phone fits three or four to a line (the full question stays as the label for screen readers) */
  var SHORT = {
    "New here? What to book": "What to book", "Deposits & payment": "Deposits", "Can I pay over time?": "Pay over time",
    "Shipping, returns & the actives": "Shipping & returns", "Cancelling & rescheduling": "Cancelling",
    "Late arrivals & refunds": "Late & refunds", "Before & after your facial": "Before & after",
    "Location & Parking": "Location", "Products, virtual visits & gift cards": "Products & gifts"
  };
  var bar = document.createElement("div");
  bar.className = "fp-chips";
  var btns = items.map(function (d, i) {
    var sum = d.querySelector("summary");
    var b = document.createElement("button");
    b.type = "button";
    b.className = "fp-chip";
    var full = (sum ? sum.textContent : "Question").replace(/\s+/g, " ").trim();
    b.textContent = SHORT[full] || full;
    if (SHORT[full]) b.setAttribute("aria-label", full);
    var id = "fp-a-" + i;
    var body = d.querySelector(".policy-body");
    if (body) { body.id = body.id || id; b.setAttribute("aria-controls", body.id); }
    b.addEventListener("click", function () {
      var open = !d.open;
      items.forEach(function (x) { x.open = false; });
      d.open = open;
      paint();
    });
    bar.appendChild(b);
    return b;
  });
  var paint = function () {
    items.forEach(function (d, i) { btns[i].setAttribute("aria-expanded", String(d.open)); });
  };
  items.forEach(function (d) { d.addEventListener("toggle", paint); });
  list.insertBefore(bar, list.firstChild);
  list.classList.add("fp-chipped");
  paint();
})();
