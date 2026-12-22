/* The page every emailed link opens: one visit to move or cancel, a payment link, or the customer's own list. */
(function () {
  "use strict";
  const core = window.Core.init(window.SHOP);
  core.parts.fromLink(document.getElementById("visits"));
})();
