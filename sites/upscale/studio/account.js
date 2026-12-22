/* The page every emailed link opens: one visit, the customer's own list, or a way to ask for that link. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), page = document.querySelector("[data-page]");
  core.ready().then(function () { core.parts.fromLink(page, { level: 1 }); });
  addEventListener("hashchange", function () { if (/#(m|in|p|w)=/.test(location.hash)) location.reload(); });
})();
