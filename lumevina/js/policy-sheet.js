/* Lumevina — the FAQs and the booking policies, opened on top of the booking
 *
 * Right above the button that confirms an appointment, the booking sheet asks the
 * client to look over the FAQs and the booking policies (and to tick that they have).
 * Its two links open this sheet over the booking, so the treatment and the time they
 * chose stay exactly where they were: close it and they're back on the same step.
 *
 *   <a data-policy-sheet="faqs">          the questions: what to book, hours, paying over time, shipping…
 *   <a data-policy-sheet="policies">      deposits, cancelling and rescheduling (the 50% charge inside 24 hours),
 *                                         late arrivals and refunds, before and after a facial
 *   LumevinaPolicySheet.open("policies")
 *
 * There is one copy of the words: the FAQs & Policies section of the page. This reads
 * its questions as they are (the part for booking on GlossGenius or on this website,
 * whichever the page is running, follows the page's own switch) and shows them in a
 * sheet. Without this script, or on a page with no such section, the links open that
 * section in a new tab, which also leaves the booking alone.
 */
(function () {
  "use strict";

  var list = document.querySelector("#policies .fp-list");
  if (!list) return;

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var clean = function (s) { return String(s || "").replace(/\s+/g, " ").trim(); };
  /* which questions are the booking policies (the rest are the FAQs), by their own headings */
  var POLICY = /^(Deposits|Cancelling|Late arrivals|Before & after)/;
  var START = { faqs: /^New here/, policies: /^Cancelling/ };   /* the one that opens first */
  var TITLE = { faqs: "FAQs", policies: "Booking policies" };
  var INTRO = {
    faqs: "Your treatment and time are saved. Close this and you're back where you left off.",
    policies: "Your treatment and time are saved. Close this and you're back where you left off."
  };

  /* a copy of one question: its answer as it reads on the page, with nothing that only works there */
  var copyOf = function (d) {
    var c = d.cloneNode(true);
    c.removeAttribute("name");                        /* its own group: opening one here never closes one on the page */
    c.open = false;
    [].forEach.call(c.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
    [].forEach.call(c.querySelectorAll("[aria-controls]"), function (n) { n.removeAttribute("aria-controls"); });
    [].forEach.call(c.querySelectorAll(".policy-resched"), function (n) { n.remove(); });   /* "Move an appointment" belongs to the page */
    /* a link to another part of the page, or a chat or form that opens from it, would act behind the sheet: its words stay */
    [].forEach.call(c.querySelectorAll("a"), function (a) {
      var s = el("span", "ps-term", a.textContent); a.replaceWith(s);
    });
    return c;
  };

  var open = function (which, from) {
    which = which === "faqs" ? "faqs" : "policies";
    var last = from || document.activeElement;
    var back = el("div", "vf-overlay ps-overlay"), box = el("div", "vf-modal ps-modal");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "ps-title"); box.tabIndex = -1;
    var close = function () {
      back.remove(); box.remove();
      document.removeEventListener("keydown", onKey, true);
      if (last && last.focus) last.focus();
    };
    /* Escape closes this sheet only: the booking under it stays open */
    var onKey = function (e) { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("click", close);
    var x = el("button", "vf-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
    box.appendChild(x);
    box.appendChild(el("p", "vf-kick", "Before you confirm"));
    box.appendChild(el("h2", "vf-title", TITLE[which])).id = "ps-title";
    box.appendChild(el("p", "vf-intro", INTRO[which]));

    var wrap = el("div", "fp-list ps-list");
    var first = null;
    [].forEach.call(list.querySelectorAll("details.policy"), function (d) {
      var heading = clean((d.querySelector("summary") || {}).textContent);
      if (POLICY.test(heading) !== (which === "policies")) return;
      var c = copyOf(d);
      if (START[which].test(heading)) first = c;
      wrap.appendChild(c);
    });
    if (first) first.open = true;
    box.appendChild(wrap);

    /* the other half is one tap away */
    var other = which === "policies" ? "faqs" : "policies";
    var sw = el("button", "linklike ps-switch", which === "policies" ? "Read the FAQs too" : "Read the booking policies too");
    sw.type = "button";
    sw.addEventListener("click", function () { var f = last; close(); open(other, f); });
    var done = el("button", "btn btn-solid ps-done", "Back to my booking"); done.type = "button";
    done.addEventListener("click", close);
    var row = el("div", "ps-actions"); row.append(sw, done);
    box.appendChild(row);

    document.body.append(back, box);
    box.focus();
    if (first) first.scrollIntoView({ block: "nearest" });
  };

  document.addEventListener("click", function (e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   /* a new tab someone asked for is theirs */
    var a = e.target.closest && e.target.closest("[data-policy-sheet]");
    if (!a) return;
    e.preventDefault();
    open(a.getAttribute("data-policy-sheet"), a);
  });

  window.LumevinaPolicySheet = { open: open };
})();
