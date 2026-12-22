/* The one place where the site commits. sheet.js calls it when the visitor presses the last button.

     startBooking(core, request, step) -> Promise of { ok: true, ... } or { ok: false, error: { code, message } }

   request, ready for core.book.start:
     flow        "days" | "inspect" | "maint-wash" | "annual"
     lines       [{ id, qty, variants, options }]
     slot        { start, end, resourceId }
     client      { name, email, phone }
     vehicle     { year, make, model, color, size, paintCode }
     agreed      true: the terms were on screen and ticked
     idem        one key for this attempt. A new one comes with a new date or a new plan
     quote       what the page showed (core.local.quote)
   step:
     place       an empty element right under the terms, for core.parts.pay or core.pay.mount
     title       the element with the sheet's heading

   When it answers with an error the sheet shows error.message above the button. For the code "slot_taken" it goes back
   to the dates and says so there. */
(function (root) {
  "use strict";

  root.startBooking = async function (core) {
    return { ok: false, error: { code: "not_ready", message: "Booking on this page isn't connected yet. Call or text " + core.shop.phoneLabel + " and we'll hold your days by hand." } };
  };
})(window);
