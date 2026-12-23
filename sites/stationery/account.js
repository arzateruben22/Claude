/* The page every link in a message opens: a visit, a place on the waiting list, something to pay, the way in to the
   client's own page. The shared parts do the work and draw the plain pieces. This file gives them Marchbank's words, puts a
   visit on the wall of the room it is in, and carries "Book again" back to the front page. */
(function (root) {
  "use strict";

  const document = root.document;
  const core = root.Core.init(root.SHOP);
  const shop = core.shop;
  const place = document.getElementById("place");

  const DRESS = {
    appearance: {
      theme: "flat",
      variables: { colorPrimary: "#15392c", colorText: "#15392c", colorBackground: "#fffdf6", colorDanger: "#a92e15", borderRadius: "0px", fontFamily: '"Ysabeau Office", sans-serif', fontSizeBase: "18px" },
      rules: { ".Input": { border: "1.5px solid #15392c", boxShadow: "none", padding: "12px" }, ".Input:focus": { outline: "3px solid #15392c", outlineOffset: "2px", boxShadow: "none" } }
    },
    fonts: [{ family: "Ysabeau Office", weight: "500", src: "url(" + new URL("fonts/ysabeau-office.woff2", root.location.href).href + ")" }]
  };

  const WORDS = {
    manage: {
      title: "Your visit", title_past: "This visit is behind you.", title_cancelled: "This visit is canceled.", title_expired: "This visit was not booked.",
      status_pending: "It isn’t paid for yet, so we’re only keeping the time for a few minutes.", status_cancelled: "There’s nothing more to do.",
      status_expired: "The payment wasn’t finished in time. Nothing was charged.", status_past: "It can’t be changed any more. We hope to see you again.",
      no_link: "The email about your visit has a link that opens it here.", old_link: "This link is too old. Your email address still opens your visits.", wrong_link: "This link doesn’t work. Your email address still opens your visits.",
      to_account: "Use my email address", loading: "Looking up your visit",
      name: "For", ref: "Our number", due: "At the visit", forms: "Before you come", form_open: "Fill in: {name}",
      move: "Move it", move_title: "Move it to when?", move_ask: "Move it from {from} to {to}?", move_yes: "Yes, move it", move_other: "Pick another time", moved: "Moved. See you {when}.",
      cancel: "Cancel it", cancel_title: "Cancel this visit?", cancel_yes: "Yes, cancel it", cancel_no: "Keep it", cancelled: "",
      card: "Use another card", card_title: "Another card for this visit", card_saved: "We’ll use the new card for this visit.",
      closed_online: "This can’t be changed here any more. Call us and we’ll see what we can do."
    },
    account: {
      title: "Your visits", title_named: "Hello {name}", loading: "Opening your page",
      signin: "Type your email address and we’ll send you a link. There’s no password.", email: "Your email", send: "Send me the link",
      sample: "See a sample guest’s visits",
      sent_title: "Look in your email", sent: "If {email} is in our book, a link is on its way. It works once, for 15 minutes.", other: "Use another address",
      demo_title: "Your way in", demo_sent: "No email was sent. This is a demo. In the real one this link comes by email.", demo_open: "Open it here",
      demo_none: "No email was sent. This is a demo, and nobody has booked with that address on this device yet. Book a visit or give a card first, then come back with the same address.",
      old_link: "That link was used already, or it is too old. Ask for a new one.", signed_out: "You’re signed out.", ended: "It has been a while, so we signed you out. Ask for a new link.",
      upcoming: "Coming up", none_upcoming: "Nothing is booked.", change: "Move or cancel", past: "Before", again: "Book it again", passes: "Your codes",
      receipts: "Paid", cards: "Cards we keep for you", details: "About you", signout: "Sign out", saved: "We’ve written that down.", news: "Email me reminders and news from Marchbank"
    },
    times: {
      title: "Pick a day and a time", loading: "Looking for free times", found_one: "One time is free on {day}.", found: "", off: "none", full: "full", closed: "closed", free: "",
      reason_full: "Nothing is left on {day}.", wait: "Tell me if {day} opens up", earlier: "Earlier", later: "Later"
    },
    paylink: { title: "Pay Marchbank", go: "Go on with {amount}", tip: "Would you like to leave a tip?", thanks: "Thank you. {amount} is paid.", total: "To pay" },
    wait: {
      title: "You’re on our list", no_link: "The email about it has a link that opens it here.", none: "Nothing on {day} yet. We’ll email you when something opens.", none_until: "Nothing from {day} to {until} yet. We’ll email you when something opens.",
      gone: "You’re off the list.", booked: "You’ve booked a time, so you’re off the list.", leave: "Take me off the list"
    }
  };

  function make(tag, attrs, words) {
    const el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    if (words) el.textContent = words;
    return el;
  }
  function say(words) { const line = document.getElementById("say"); line.textContent = (words || "").replace(/(\w)'(\w)/g, "$1\u2019$2"); line.hidden = !words; }
  function roomOf(id) { return (shop.resources || []).find(function (one) { return one.id === id && one.kind === "room"; }); }

  /* The front page takes this up as soon as it opens. */
  function carry(line, more) {
    if (!line) return;
    core.remember("again", Object.assign({ id: line.id, options: (line.options || []).map(function (one) { return one.id || one; }) }, more));
    root.location.href = "index.html#visit";
  }

  /* ---------- what the parts leave to the page ---------- */

  /* The room, which only this shop has: its door is at the end of the corridor, with the lamp on. */
  const hall = document.getElementById("hall");
  function showDoor(room) {
    const had = hall.querySelector(".booked__door");
    if (had) had.remove();
    const id = room && ["leaf", "trellis", "ripple", "ticking"].includes(room.id) ? room.id : null;
    hall.classList.toggle("has-door", !!id);
    if (id) hall.append(make("img", { class: "booked__door", src: "img/" + id + "-on.webp", width: 760, height: 1426, alt: "The door of the " + room.name + ", with the lamp on." }));
  }
  function dressVisit(booking) {
    const room = roomOf(booking.resourceId);
    place.dataset.view = "visit";
    showDoor(room);
    const when = place.querySelector(".c-manage__when");
    if (room && when && !place.querySelector(".mine__room")) when.after(make("p", { class: "mine__room" }, "In the " + room.name + "."));
  }

  function dressAccount(me) {
    place.dataset.view = "account";
    showDoor(null);
    sayGifts(me);
    const visits = place.querySelectorAll(".c-account__section--upcoming .c-account__item");
    me.upcoming.forEach(function (visit, at) {
      const room = roomOf(visit.resourceId), row = visits[at];
      if (room && row && !row.querySelector(".mine__door")) row.prepend(make("img", { class: "mine__door", src: "img/" + room.id + "-on.webp", width: 760, height: 1426, alt: "", loading: "lazy" }));
    });
  }

  /* The core lists what was paid for a gift card, but has no way back to the card itself from here. The email does. */
  function sayGifts(me) {
    const section = place.querySelector(".c-account__section--receipts");
    if (!section || section.querySelector(".mine__gifts") || !/gift/i.test(me.receipts.map(function (one) { return one.what || one.label || JSON.stringify(one); }).join(" "))) return;
    section.append(make("p", { class: "mine__gifts" }, "To see a card you gave, or print it again, open the link in the email with its receipt. Can’t find it? Call us and we’ll send it again."));
  }

  /* "Move it" and "Cancel it" on the confirmation open this page with the question already asked. */
  let wanted = new URLSearchParams(root.location.search).get("do");
  function openWanted() {
    const words = { move: WORDS.manage.move, cancel: WORDS.manage.cancel }[wanted];
    wanted = null;
    if (!words) return;
    root.history.replaceState(root.history.state, "", root.location.pathname);
    const button = Array.from(place.querySelectorAll("button")).find(function (one) { return one.textContent === words; });
    if (button) button.click();
  }

  /* A visit, a place on the list and a bill stand on a card. The way in is an envelope. */
  let shown = null;
  function dressDoor() { place.dataset.view = shown.name === "account" ? "door" : "visit"; showDoor(null); }
  root.addEventListener("hashchange", function () { if (shown && /^#(m|w|p|in)=/.test(root.location.hash)) setTimeout(dressDoor); });

  function hear(what, detail) {
    if (what === "loaded" && detail.booking) { dressVisit(detail.booking); openWanted(); }
    else if (what === "loaded" && detail.account) dressAccount(detail.account);
    else if (what === "signedout") place.dataset.view = "door";
  }

  function inner(name) {
    return { text: WORDS[name], inner: { times: { text: WORDS.times, short: true, on: hear }, pay: DRESS, manage: { text: WORDS.manage } } };
  }

  /* ---------- begin ---------- */

  async function begin() {
    const back = await core.pay.resume();       // from the bank's own page
    if (back) say(back.ok ? (back.message || "Thank you. That went through.") : back.error.message);
    shown = core.parts.fromLink(place, {
      level: 1, on: hear,
      manage: inner("manage"),
      paylink: Object.assign(inner("paylink"), {}),
      wait: Object.assign(inner("wait"), { onPick: function (slot, wait) { carry(wait.lines[0], { date: core.time.parts(slot.start).date, start: slot.start }); } }),
      account: Object.assign(inner("account"), { onAgain: function (answer) { if (answer.lines.length) carry(answer.lines[0]); else say(answer.message); } })
    });
    dressDoor();
  }
  begin();
})(window);
