/* Rhomboid: the page behind every link the studio emails. A booking, a pay link, a place on the waiting list, and the
   client's own visits after signing in.

   The core's parts know the steps and the words of each. Added here: the chart of a visit, wherever a visit is shown,
   and the way back to the page where times are picked. */
(function () {
  "use strict";

  const core = window.Core.init(window.SHOP);
  const QUESTION = window.SHOP.services[0].questions[0];
  const place = document.getElementById("place");
  let wanted = new URLSearchParams(location.search).get("do");      // "move" or "cancel": what the link was pressed for

  const words = {
    account: {
      title: "My visits", title_named: "{name}'s visits",
      signin: "Move or cancel a booking, see your charts and receipts, or book again. There is no password.",
      send: "Email me a sign-in link", sent_title: "Check your email", sent: "If {email} has booked here, a link is on its way. It works for 15 minutes.",
      upcoming: "Coming up", past: "Before", change: "Move or cancel", again: "Book this again", cards: "Your cards"
    },
    manage: {
      move: "Move this booking", cancel: "Cancel this booking", card: "Use a different card", directions: "Get directions",
      cancelled: "Cancelled.", due: "To pay after your session", who: "Therapist"
    },
    paylink: { title: "Pay {shop}", tip: "A tip, if you like" },
    // Most days without times are the therapist's days off, not the studio's.
    times: { closed: "Off", off: "Full", reason_closed: "No sessions on {day}. Pick another day." },
    pay: { setup: "Save the card" }
  };

  const step = {
    fonts: [{ family: "Albert Sans", src: "url(" + new URL("fonts/albert-sans-latin-wght-normal.woff2", location.href).href + ")", weight: "100 900" }],
    appearance: {
      theme: "flat",
      variables: { fontFamily: "Albert Sans, Arial, sans-serif", fontSizeBase: "17px", borderRadius: "0px", colorPrimary: "#1B1D1F", colorText: "#1B1D1F", colorTextSecondary: "#33403A", colorBackground: "#FBFCFD", colorDanger: "#8F1B15" },
      rules: { ".Input": { border: "1.5px solid #1B1D1F" }, ".Tab": { border: "1.5px solid #1B1D1F" }, ".Tab--selected": { backgroundColor: "#1B1D1F", color: "#FBFCFD" } }
    }
  };

  /* The chart, and what was typed under it, below the lines of a booking. */
  function addChart(booking) {
    const lines = place.querySelector(".c-manage__lines");
    if (!lines || !booking || place.querySelector(".chart-of")) return;
    const answers = booking.answers || {}, map = window.smallMap(QUESTION, answers.map);
    if (!map && !answers.note) return;
    const box = document.createElement("div");
    box.className = "chart-of";
    if (map) box.append(map);
    if (answers.note) {
      const note = document.createElement("p");
      note.textContent = "Your note: " + answers.note;
      box.append(note);
    }
    lines.after(box);
  }

  /* In the list every visit has its own small chart. The items stand in the order of the answer they were drawn from. */
  function addCharts(me) {
    ["upcoming", "past"].forEach(function (name) {
      const items = place.querySelectorAll(".c-account__section--" + name + " > ul > li");
      (me[name] || []).forEach(function (visit, i) {
        const map = window.smallMap(QUESTION, (visit.answers || {}).map), what = items[i] && items[i].querySelector(".c-account__item-what");
        if (map && what) what.after(map);
      });
    });
  }

  /* From "Move this booking" on the page before: the part has it ready behind a button, so press it. */
  function openWanted() {
    const label = words.manage[wanted];
    wanted = null;
    const button = label && Array.from(place.querySelectorAll(".c-manage__actions button")).find(function (one) { return one.textContent === label; });
    if (button) button.click();
  }

  function heard(what, detail) {
    if (what === "loaded" && detail.booking) {
      if (!place.querySelector(".c-account")) addChart(detail.booking);
      openWanted();
    }
    if (what === "loaded" && detail.account) addCharts(detail.account);
  }

  /* What was chosen waits on this device for the page where times are picked. */
  function book(again) {
    core.remember("again", again);
    location.href = "index.html#times";
  }

  async function start() {
    document.querySelector(".without-js").remove();
    const back = await core.pay.resume();        // first: it also puts back which link this was
    core.parts.fromLink(place, Object.assign({
      level: 1, on: heard, inner: { manage: { text: words.manage }, pay: { text: words.pay }, times: { short: true, text: words.times } },
      manage: { text: words.manage },
      paylink: { text: words.paylink },
      account: {
        text: words.account,
        onAgain: function (answer, visit) {
          const marks = (visit.answers || {}).map;
          if (marks) core.remember("map", { at: visit.start, marks: marks });
          book({ lines: answer.lines, who: visit.resourceId });
        }
      },
      wait: { onPick: function (slot, wait) { book({ lines: wait.lines, who: wait.resourceId, slot: { start: slot.start, end: slot.end, resourceId: slot.resourceId } }); } }
    }, step));
    if (!back) return;
    const line = document.createElement("p");
    line.className = back.ok ? "said" : "wrong";
    line.setAttribute("role", "status");
    line.textContent = back.ok ? back.message || "Your bank approved it." : back.error.message;
    place.before(line);
  }

  // Another emailed link opened in this same tab changes only what follows the "#".
  window.addEventListener("hashchange", function () { if (/^#[a-z]=/.test(location.hash)) location.reload(); });

  start();
})();
