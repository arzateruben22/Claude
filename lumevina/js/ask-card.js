/* Lumevina — the Ask Lumevina card (index.html #contact) and the floating chat button (Dec 3 2026)
 *
 * The card: type a question and send it, or tap a suggested one (those are wired by js/ask.js through data-ask-q).
 * Either one opens the chat and sends the question.
 *
 * The floating button hides while the card is on screen. On a phone it also steps aside while the FAQ, the gift certificate copy
 * and its balance link, the My Profile sign-up button, the Glow Points fine print or the footer copyright are in view, so it never covers them.
 */
(function () {
  "use strict";
  var form = document.getElementById("ask-card-form"), input = document.getElementById("ask-card-q");
  if (form && input) form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q) { input.focus(); return; }
    if (window.LumevinaAsk && window.LumevinaAsk.open) { window.LumevinaAsk.open(q); input.value = ""; }
  });

  if (!("IntersectionObserver" in window)) return;
  var root = document.documentElement, seen = new Set();
  var phone = window.matchMedia && matchMedia("(max-width: 640px)");
  var paint = function () {
    var any = false;
    seen.forEach(function (el) { if (el.classList.contains("ask-card") || (phone && phone.matches)) any = true; });
    root.classList.toggle("ask-fab-away", any);
  };
  var io = new IntersectionObserver(function (list) {
    list.forEach(function (en) { if (en.isIntersecting) seen.add(en.target); else seen.delete(en.target); });
    paint();
  }, { rootMargin: "0px 0px -10% 0px" });
  [".ask-card", "#policies .fp-list", "#policies .policies-ask", "#policies .fq-bar", "#my .gp-else", ".gift-cert-fine", ".gift-check-toggle", ".gift-check", "#my .my-go", "#my .my-guest",
   "#rewards .pts-fine", ".footer-fine"].forEach(function (sel) { document.querySelectorAll(sel).forEach(function (el) { io.observe(el); }); });
  if (phone && phone.addEventListener) phone.addEventListener("change", paint);
})();
