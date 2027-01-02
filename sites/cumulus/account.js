/* The page behind every emailed link: one wash to move or cancel, a payment, or all of someone's visits.
   core.parts.fromLink reads from the link which one it is. The words that belong to this shop are here. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP), shop = core.shop, say = document.querySelector(".mine__say");
  const kept = core.recall("car"), paint = kept && shop.site.paints.find(function (one) { return one.id === kept.paint; });
  if (paint) document.documentElement.style.setProperty("--paint", paint.css);

  function tell(words) { say.textContent = words || ""; say.hidden = !words; }

  /* The wash waits on this device for the first page, which opens its booking with it. */
  function goBook(id, start) {
    if (!shop.services.some(function (one) { return one.id === id && !one.hidden; })) return tell("We don’t offer that wash any more. The ones we have are on the first page.");
    core.remember("again", { service: id, start: start || null });
    location.href = "index.html#book";
  }

  const visit = {
    title: "Your wash", car: "Car", ref: "Number", place: "Where", total: "Price", due: "On the day",
    title_cancelled: "Canceled", title_past: "Your wash", status_past: "This one is done.", closed_online: "It is too late to change this online. Please call.",
    move: "Pick another time", move_title: "Pick another time", move_ask: "Move it from {from} to {to}?", move_other: "Look at other times", moved: "Moved to {when}.",
    cancel: "Cancel the wash", cancel_title: "Cancel this wash?", cancel_no: "Keep it", cancelled: "The wash is canceled.",
    card: "Use another card", card_title: "Use another card", back: "Never mind"
  };
  const fonts = ["400", "500"].map(function (weight) { return { family: "Maru", weight: weight, src: "url(" + new URL("fonts/zen-maru-gothic-latin-" + weight + "-normal.woff2", document.baseURI) + ")" }; });

  async function start() {
    // First, because it also puts back which link this was when the bank's own page was in between.
    const back = await core.pay.resume();
    core.parts.fromLink(document.getElementById("visits"), {
      level: 1, fonts: fonts,
      appearance: { theme: "flat", variables: { fontFamily: "Maru, sans-serif", colorPrimary: "#0c2033", colorText: "#0c2033", colorBackground: "#ffffff", colorDanger: "#8c1526", borderRadius: "14px" } },
      inner: { times: { short: true }, manage: { text: visit } },
      manage: { text: visit },
      account: {
        text: { title: "Your visits", signin: "Type the email you booked with and we send you a link. There is no password.", sample: "See a sample customer’s visits",
          upcoming: "Coming up", past: "Done", change: "Move or cancel", back: "Never mind", vehicles: "Your cars", vehicle_add: "Add a car", vehicle_title: "Car", color: "Color", plate: "License plate" },
        onAgain: function (answer) { if (answer.lines.length) goBook(answer.lines[0].id); else tell("We don’t offer that wash any more."); }
      },
      wait: { onPick: function (slot, wait) { goBook(wait.lines[0].id, slot.start); } }
    });
    if (back) tell(back.ok ? back.message || "Your bank approved it." : back.error.message);
  }

  start();
})();
