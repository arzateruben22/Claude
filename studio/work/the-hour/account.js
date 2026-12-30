/* The page behind every link in the shop's messages: one visit, the client's own page, a pay link, a place on the
   waiting list. The core draws the part that fits the link. This adds the clock, which shows the visit that is meant
   and turns while another time is picked, and the shop's way of saying things. */
(function (Hour) {
  "use strict";

  const core = Hour.core, $ = Hour.$, put = Hour.put, EN_SPACE = "\u2002";
  const HEADS = { manage: "Your visit", account: "Your visits", paylink: "The rest of it", wait: "The waiting list" };
  const page = $("mine"), box = $("part");
  let shown = null;            // the visit on the clock
  let wants = Hour.wants;      // a link that said what it is for opens that at once

  const clock = window.Dial.clock(document.querySelector(".dial"), { names: window.Dial.STEPS.map(function (id) { return Hour.step(id).name; }) });
  clock.go({ start: 0, steps: [], reach: 0 }, 0);

  function show(visit, start) {
    const service = visit && Hour.facial((visit.lines[0] || {}).id);
    shown = service ? visit : null;
    page.classList.toggle("has-visit", !!service);
    const at = service ? start || visit.start : 0;
    clock.go(service ? { start: core.time.parts(at).minutes, steps: service.steps, reach: service.minutes } : { steps: [], reach: 0 });
    put($("in-label"), !service || !Hour.daysAway(at) ? "Sit at" : Hour.capital(Hour.dayWord(at)) + " at");
    put($("in"), service ? Hour.clockTime(at) : EN_SPACE);
    put($("out"), service ? Hour.clockTime(at + service.minutes * 60000) : EN_SPACE);
  }

  /* A small dial in front of every visit. */
  function drawDials(name, visits) {
    const items = box.querySelectorAll(".c-account__section--" + name + " .c-account__item");
    (visits || []).forEach(function (visit, i) {
      const service = Hour.facial((visit.lines[0] || {}).id);
      if (items[i] && service && !items[i].querySelector(".small")) items[i].prepend(window.Dial.small(service.steps));
    });
  }

  /* The questions before a peel, asked the way the confirmation asks them. */
  function drawQuestions() {
    const part = box.querySelector(".c-manage__forms"), token = core.token("m");
    if (!part || !token || page.dataset.part !== "manage" || !part.querySelector("button")) return;
    const ask = Hour.make("div", "ask-skin");
    ask.append(Hour.make("p", "", "Four questions about your skin, before you come. It takes about a minute."),
      Hour.mainButton("Answer them now", "", function () { Hour.questions(ask, token); }));
    part.querySelector("ul").replaceWith(ask);
  }

  function press(words) {
    const button = Array.from(box.querySelectorAll(".c-manage__actions button")).find(function (one) { return one.textContent === words; });
    if (button) button.click();
  }

  function on(what, detail) {
    const name = part ? part.name : "";
    if (page.dataset.part !== name) show(null);                            // another link was opened in the same tab
    page.dataset.part = name;
    put($("ask"), HEADS[page.dataset.part] || HEADS.account);
    if (what === "slot" && shown) return show(shown, detail.slot.start);
    if (what === "signedout" || what === "nolink") return show(null);
    if (what !== "loaded") return;
    if (detail.booking) {
      show(["confirmed", "arrived", "pending", "done"].includes(detail.booking.status) ? detail.booking : null);
      drawQuestions();
      const then = wants;
      wants = null;
      if (then) press(then === "move" ? TEXT.move : TEXT.cancel);
    }
    if (detail.account) {
      show((detail.account.upcoming || [])[0]);
      drawDials("upcoming", detail.account.upcoming);
      drawDials("past", detail.account.past);
    }
  }

  /* Back to the page with the clock, with the same facial or the time that opened up already on it. */
  function bookAgain(line, start, who) {
    core.remember("again", { id: line.id, extras: (line.options || []).map(function (one) { return one.id || one; }), start: start || null, who: who || null });
    location.href = "index.html";
  }

  const TEXT = {
    move: "Move it", cancel: "Cancel it", back: "Go back", close: "Close",
    move_yes: "Move it", move_other: "Another time", moved: "Moved. See you {when}.",
    cancel_title: "Cancel this visit?", cancel_yes: "Cancel it", cancel_no: "Keep it", cancelled: "It’s canceled.",
    card: "Use another card", forms: "Before you come",
    broken: "We couldn’t reach the shop. Check your connection and try again."
  };

  const part = core.parts.fromLink(box, Object.assign({
    on: function (what, detail) { setTimeout(on, 0, what, detail); },     // once the part has finished drawing
    level: 2,
    text: TEXT,
    inner: {
      // A day off of the one they booked counts as closed for the core, so these say what is true of both.
      times: { text: { title: "Pick a new time", wait: "Tell me if it opens up", closed: "Off", reason_closed: "There is no chair to book on {day}." } },
      manage: { text: Object.assign({}, TEXT, { title: "Booked" }) }
    },
    manage: { text: Object.assign({}, TEXT, {
      title: "You’re booked", title_cancelled: "Canceled", title_expired: "Not booked", title_past: "Your visit",
      due: "At the chair", status_expired: "The deposit wasn’t paid in time, so we let the chair go. Nothing was charged.",
      status_cancelled: "Nothing more to do. The chair is free for someone else.",
      no_link: "Open the link in your confirmation email to see your visit here."
    }) },
    account: {
      text: Object.assign({}, TEXT, {
        title: "Sign in", signin: "Type the email you booked with. We send you a link, so there’s no password.",
        sample: "See a sample client’s visits",
        change: "Move or cancel", none_upcoming: "Nothing booked right now.", past: "Past and canceled",
        demo_title: "Your link", demo_sent: "In the real one this comes by email. Open it here.",
        demo_none: "Nobody with that email has booked in this demo yet. Book a facial first, then sign in with the same email."
      }),
      onAgain: function (answer) { if (answer.lines[0]) bookAgain(answer.lines[0], null, answer.resourceId); }
    },
    paylink: { text: { title: "Pay {shop}", tip: "Add a tip?", total: "To pay" } },
    wait: { text: { title: "You’re on the list", leave: "Take me off the list" }, onPick: function (slot, wait) { bookAgain(wait.lines[0], slot.start, slot.resourceId); } }
  }, Hour.LOOKS));

  // Closing the list of times without moving: the clock goes back to the visit as it is booked.
  box.addEventListener("click", function () {
    setTimeout(function () { if (shown && !box.querySelector("[data-start].is-chosen")) show(shown); }, 60);
  });

  // The hour is empty until there is a visit to show.
  page.dataset.part = part.name;
  put($("ask"), HEADS[part.name] || HEADS.account);
  const offline = function () { $("offline").hidden = navigator.onLine !== false; };
  window.addEventListener("online", offline);
  window.addEventListener("offline", offline);
  offline();
})(window.Hour);
