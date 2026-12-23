/* The page behind every emailed link: one visit to move or cancel, a payment, or the customer's own visits.
   core.parts.fromLink reads from the link which one it is. The words that belong to this trade are here. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), shop = core.shop;
  const isDemo = core.mode === "demo";
  const each = function (query, task) { document.querySelectorAll(query).forEach(task); };
  const say = document.querySelector("[data-say]");

  // A calendar entry needs an end time, and how long a visit takes is not known until the business has said it.
  document.documentElement.classList.toggle("has-lengths", window.SHOP.site.lengths === true);
  each("[data-preview]", function (one) { one.hidden = !shop.preview; });
  each("[data-demo]", function (one) { one.hidden = !isDemo; });
  each("[data-tel]", function (a) { a.href = "tel:" + shop.phone; a.textContent = "Call " + shop.phoneLabel; });
  each("[data-sms]", function (a) { a.href = "sms:" + shop.phone; });

  function tell(words) {
    say.textContent = words || "";
    say.hidden = !words;
  }

  /* The package waits on this device for the request sheet, which takes the address and the car from the account. */
  function goBook(id, start) {
    const isSold = shop.services.some(function (one) { return one.id === id && !one.hidden; });
    if (!isSold) return tell("That package is not offered any more. The ones we have are on the first page.");
    core.remember("again", { service: id, start: start || null });
    location.href = "index.html";
  }

  /* "January 1" and "10:00 AM" stay together, however large they are set. */
  function holdTogether() {
    each(".c-manage__when time, .c-account__item-when", function (one) {
      one.textContent = one.textContent.replace(/([a-z]) (\d{1,2})(?=,| at)/, "$1\u00a0$2").replace(/ at (\S+) /, " at\u00a0$1\u00a0");
    });
  }

  const visitWords = {
    title: "Your visit", car: "Car", ref: "Number", place: "Where", total: "Price", due: "When it’s done",
    title_cancelled: "Canceled", title_past: "Your visit", status_past: "This visit is done.", closed_online: "It is too late to change this online. Please call or text.",
    move: "Pick another time", move_title: "Pick another time", move_ask: "Move it from {from} to {to}?", move_other: "Look at other times", moved: "Moved to {when}.",
    cancel: "Cancel the visit", cancel_title: "Cancel this visit?", cancel_no: "Keep it", cancelled: "The visit is canceled.",
    card: "Use another card", card_title: "Use another card", back: "Never mind"
  };
  const payWords = isDemo ? { setup: "Finish (preview, no card is kept)", pay: "Finish (preview, no charge)", hold: "Finish (preview, no charge)" } : {};
  const fonts = ["400", "500"].map(function (weight) {
    return { family: "Onest", weight: weight, src: "url(" + new URL("fonts/onest-latin-" + weight + "-normal.woff2", document.baseURI) + ")" };
  });

  async function start() {
    // First, because it also puts back which link this was when the bank's own page was in between.
    const back = await core.pay.resume();
    core.parts.fromLink(document.getElementById("visits"), {
      level: 1,
      on: function (what) { if (what === "loaded") holdTogether(); },
      fonts: fonts,
      appearance: { theme: "flat", variables: { fontFamily: "Onest, sans-serif", colorPrimary: "#0B0D10", colorText: "#0B0D10", colorBackground: "#FFFFFF", colorDanger: "#9B1C1C", borderRadius: "6px" } },
      inner: { times: { short: true }, pay: { text: payWords }, manage: { text: visitWords } },
      manage: { text: visitWords },
      account: {
        text: {
          title: "Your visits", signin: "Type the email you booked with and we send you a link. There is no password.",
          sample: "See a sample client’s visits",
          upcoming: "Coming up", past: "Done", change: "Move or cancel", back: "Never mind",
          vehicles: "Your cars", vehicle_add: "Add a car", vehicle_title: "Car", color: "Color", plate: "License plate"
        },
        onAgain: function (answer) { if (answer.lines.length) goBook(answer.lines[0].id); else tell("That package is not offered any more."); }
      },
      // In the preview no sentence on its own may say that money moved.
      paylink: { text: isDemo ? { thanks: "On the live site {amount} is paid now." } : {} },
      wait: { onPick: function (slot, wait) { goBook(wait.lines[0].id, slot.start); } }
    });
    if (back) tell(back.ok ? back.message || "Your bank approved it." : back.error.message);
  }

  start();
})();
