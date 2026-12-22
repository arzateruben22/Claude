/* The page behind every emailed link: a visit to move or cancel, a pay link, a place on the waiting list, or the
   customer's own visits. The core draws the right one for the link it was opened with. */
(function () {
  "use strict";
  const page = document.querySelector("[data-page]");
  window.Wall.core.parts.fromLink(page, { level: 1, account: { text: { title: "Your visits" } } });
})();
