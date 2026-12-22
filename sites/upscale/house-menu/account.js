/* The page behind every emailed link: a visit to move or cancel (#m=), a sign-in (#in=), something to pay (#p=), a
   place on the waiting list (#w=), or the customer's own visits. The core draws the right one for the link it was
   opened with; what is here is how the shop says it, and what happens around it. */
(function () {
  "use strict";

  const Wall = window.Wall, core = Wall.core, el = Wall.el;
  const page = document.querySelector("[data-page]"), more = document.querySelector("[data-more]");

  const DECLINED = "The card didn\u2019t go through and nothing was charged. Use another one.";
  const WORDS = {
    pay: { declined: DECLINED, error_payment_failed: DECLINED },
    manage: {
      title: "Your visit", day_time: "{day} at\u00a0{time}", back: "Close", title_expired: "This booking was not finished", title_cancelled: "This visit is cancelled",
      no_link: "Open the link in your confirmation email to see your visit here.",
      move_title: "Pick a new time", move_ask: "Move your visit from {from} to {to}?", moved: "Moved to {when}.",
      cancel_title: "Cancel this visit?", cancel_no: "Keep my visit", cancelled: "Done.",
      card: "Another card", card_title: "Another card for this visit", card_saved: "Your new card is saved for this visit.",
      closed_online: "This can\u2019t be changed online any more. Please ask the shop."
    },
    account: {
      title: "Your visits", title_named: "Your visits", signin: "Type your email and we\u2019ll send you a link. There is no password.",
      demo_sent: "This is a preview, so no email is sent. In the real one this comes by email. Open it here.",
      day_time: "{day} at\u00a0{time}", back: "Close", change: "Move or cancel", details: "Your details", past: "Past visits"
    },
    wait: { title: "Your place on the list" },
    paylink: { title: "Pay {shop}" }
  };
  const inner = {
    pay: { appearance: Wall.cardLook, text: WORDS.pay }, times: { short: true },
    manage: { text: WORDS.manage }
  };

  // ------------------------------------------------------------ what is kept on this phone about the next visit

  function changed(what, detail) {
    const b = detail && detail.booking, kept = core.recall("next");
    if (!b || !kept) return;
    const mine = kept.start === before || kept.start === b.start;
    if (what === "loaded") before = b.start;
    if (mine && what === "cancelled") core.forget("next");
    if (mine && what === "moved") core.remember("next", Object.assign({}, kept, { start: b.start }));
  }
  let before = null;

  /* The same service again, or a time that came free: the card opens with it on the page with the prices. */
  function goBook(id, choice) {
    core.remember("again", Object.assign({ id: id }, choice));
    location.href = "index.html";
  }

  // ------------------------------------------------------------ Back closes what is open

  /* Each panel that is open is one step in the browser's history, so Back closes it and stays on the page. */
  let at = (history.state || {}).at || 0, walking = false;
  const panels = function () { return Array.from(page.querySelectorAll(".c-manage__panel, .c-account__panel")); };

  function follow() {
    const open = panels().length;
    if (walking || open === at) return;
    if (open < at) { walking = true; return history.go(open - at); }
    while (at < open) { at += 1; history.pushState(Object.assign({}, history.state, { at: at }), ""); }
  }

  addEventListener("popstate", function (event) {
    if (event.state === null) return;                    // another link was opened on this page
    at = event.state.at || 0;
    if (walking) { walking = false; return follow(); }
    panels().slice(at).reverse().forEach(function (box) { box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    follow();
  });

  // ------------------------------------------------------------ around the sign-in

  // While nobody is named, "The chair" after a service says nothing to a customer.
  const unnamed = core.sample.includes("resources") && core.shop.resources.length === 1 ? ", " + core.shop.resources[0].name : "";

  /* A date and its month, a time and its AM or PM, stay together at the end of a line. */
  function typeset() {
    if (unnamed) page.querySelectorAll(".c-account__item-what").forEach(function (node) {
      if (node.textContent.endsWith(unnamed)) node.textContent = node.textContent.slice(0, -unnamed.length);
    });
    page.querySelectorAll("time, p").forEach(function (node) {
      if (node.children.length) return;
      const better = node.textContent.replace(/([A-Z][a-z]+) (\d{1,2})(?!:)\b/g, "$1\u00a0$2").replace(/(\d) ([AP]M)/g, "$1\u00a0$2");
      if (better !== node.textContent) node.textContent = better;
    });
  }

  function around() {
    typeset();
    const asks = page.querySelector(".c-account__signin"), none = asks && !more.firstChild;
    if (none) {
      more.replaceChildren(el("p", {}, "First time here? ", el("a", { class: "word", href: "index.html#prices" }, "Pick a price")),
        ...(core.mode === "demo" ? [el("p", {}, "To look around: ", el("button", { type: "button", class: "word", onclick: function () {
          const field = page.querySelector("input[type=email]");
          field.value = "sample.client.3@example.com";
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.focus();
        } }, "use a sample client"))] : []));
      const known = core.recall("me"), field = page.querySelector("input[type=email]");
      if (known && known.email && field && !field.value) field.value = known.email;
    }
    if (!asks && more.firstChild) more.replaceChildren();
    follow();
  }

  /* From one visit to all of them is the same address, and the browser would open the same visit again. */
  document.addEventListener("click", function (event) {
    if (!event.target.closest("a[href='account.html']")) return;
    event.preventDefault();
    history.replaceState(null, "", "account.html");
    location.reload();
  });

  // ------------------------------------------------------------ start

  async function start() {
    page.classList.toggle("no-names", core.sample.includes("resources"));
    if (at) history.replaceState(Object.assign({}, history.state, { at: 0 }), "");
    at = 0;
    // First, because it also puts back which link this was.
    const back = await Wall.fromBank;
    new MutationObserver(around).observe(page, { childList: true, subtree: true });
    core.parts.fromLink(page, {
      level: 1, inner: inner, appearance: Wall.cardLook, on: changed,
      manage: { text: WORDS.manage }, account: { text: WORDS.account, onAgain: function (answer) {
        if (answer.lines.length) goBook(answer.lines[0].id, { said: answer.message || null });
        else page.prepend(Wall.problem(answer.message));
      } },
      paylink: { text: WORDS.paylink },
      wait: { text: WORDS.wait, onPick: function (slot, wait) { goBook(wait.lines[0].id, { start: slot.start, resourceId: slot.resourceId }); } }
    });
    if (back) page.before(el("p", { class: "said", role: "status" }, back.ok ? "Your bank approved it." : back.error.message));
  }
  start();
})();
