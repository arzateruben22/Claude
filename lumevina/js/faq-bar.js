/* Lumevina — FAQs & Policies is one bar that opens to the whole list (Jan 2 2027).
 * It opens by itself whenever something points at it: the menu, the footer, a link in an email (/#policies), the chat's
 * "All policies". Without this script the bar still opens with a tap. */
(function () {
  "use strict";
  var bar = document.getElementById("fq");
  if (!bar) return;
  var show = function () { bar.open = true; };
  var check = function () { if (location.hash === "#policies") show(); };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href$="#policies"]');
    if (a && !a.hasAttribute("data-policy-sheet")) show();
  }, true);
  window.addEventListener("hashchange", check);
  window.LumevinaFaq = { open: show };
  check();
})();
