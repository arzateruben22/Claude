/* Your cuts: the next appointment, and the ones before it. Opened from an emailed link, or by asking for one. */
(function () {
  "use strict";

  const Cut = window.Cut, core = Cut.core, el = Cut.el;
  const page = document.querySelector("[data-page]");
  let choice = null, block = null;      // the past visit that is being booked again

  const word = function (text, run) { return el("button", { type: "button", class: "word", onclick: run }, text); };
  const put = function (...parts) { page.replaceChildren(...parts.filter(Boolean)); };
  const names = function (booking) { return booking.lines.flatMap(function (l, i) { return (i ? [", "] : []).concat(Cut.name(l.name)); }); };

  // ------------------------------------------------------------ not signed in

  function askEmail(message) {
    const say = el("div", { "aria-live": "polite" });
    const field = el("input", { id: "email", name: "email", type: "email", autocomplete: "email", inputmode: "email", required: true });
    const form = el("form", { class: "fields mine-ask", novalidate: true },
      el("div", { class: "field" }, el("label", { for: "email" }, "Your email"), field),
      el("button", { type: "submit", class: "solid" }, "Send me the link"), say);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!/^\S+@\S+\.\S+$/.test(field.value.trim())) { say.replaceChildren(Cut.problem("That email doesn't look complete.")); return field.focus(); }
      const button = form.querySelector("button");
      button.disabled = true;
      const answer = await core.account.link(field.value.trim());
      button.disabled = false;
      if (!answer.ok) return say.replaceChildren(Cut.problem(answer.error.message));
      say.replaceChildren(el("p", { class: "ask" }, "If that email has booked here, a link is on its way."));
      if (core.mode !== "demo") return;
      say.append(el("p", { class: "aside" }, "Preview. No email is sent."));
      if (answer.demoLink) say.append(el("a", { class: "word", href: answer.demoLink }, "Open the link from the email"));
    });
    put(el("h1", { class: "mine-title" }, "Your cuts"),
      message ? Cut.problem(message) : null,
      el("p", { class: "ask" }, "See your next cut, move it, or book the same again."), form,
      core.mode === "demo" ? el("p", { class: "aside" }, "To look around: ", el("button", { type: "button", class: "word", onclick: function () { field.value = "sample.client.3@example.com"; field.focus(); } }, "use a sample client")) : null,
      el("p", { class: "mine-first" }, "First time here? ", el("a", { class: "word", href: "index.html#cuts" }, "Pick a cut")));
  }

  // ------------------------------------------------------------ signed in

  function draw(me) {
    const last = me.past.find(function (v) { return v.status === "done" && Cut.service(v.lines[0].id); });
    put(el("div", { class: "mine-next" }, me.upcoming.length ? me.upcoming.map(next) : nothing(last)),
      me.past.length ? el("section", { class: "mine-past", "aria-labelledby": "past-h" }, el("h2", { id: "past-h" }, "Your cuts"),
        el("ol", {}, me.past.map(past))) : null,
      el("div", { class: "words mine-foot" }, word("Sign out", async function () { await core.account.out(); askEmail(); })));
    page.querySelectorAll("[data-when]").forEach(function (when) {
      const big = when.offsetHeight > 200;
      window.CutRing.around(when, { seed: when.dataset.when, pad: big ? 32 : 20, corner: big ? 4 : 3.6, width: big ? 10 : 8 });
    });
  }

  function next(b, i) {
    const day = core.time.label(b.start, "weekday");
    return el("article", { class: "coming" },
      el(i ? "h2" : "h1", { class: "coming-title" }, i ? "After that" : "Your next cut",
        el("span", { class: "unseen" }, ", " + core.time.label(b.start, "full"))),
      el("p", { class: "when" + (day.length > 7 ? " when--long" : ""), "data-when": b.id, "aria-hidden": "true" }, el("span", {}, day), el("span", {}, core.time.label(b.start, "time"))),
      el("p", { class: "coming-what" }, core.time.label(b.start, "date") + ". ", names(b), ", " + Cut.long(b.quote.minutes) + ". " + (b.due ? core.money(b.due) + " at the chair." : "")),
      el("div", { class: "pair" }, el("a", { class: "outlined", href: "#m=" + b.token }, "Move or cancel")),
      el("a", { class: "word", href: core.ics(b), download: "upscale.ics" }, "Add to calendar"));
  }

  function nothing(last) {
    const s = last && Cut.service(last.lines[0].id);
    return el("div", { class: "coming" }, el("h1", { class: "mine-title" }, "Nothing booked"),
      s ? el("button", { type: "button", class: "solid", onclick: function () { again(last); } }, "Same again: " + (s.short || s.name) + ", " + Cut.price(s))
        : el("a", { class: "solid", href: "index.html#cuts" }, "Pick a cut"));
  }

  function past(b) {
    const s = Cut.service(b.lines[0].id), missed = b.status === "no_show" ? "Missed" : b.status === "cancelled" ? "Cancelled" : "";
    return el("li", { class: "visit-row", "data-visit": b.id },
      el("p", { class: "visit-date" }, core.time.label(b.start, "day").split(", ")[1], el("small", {}, core.time.parts(b.start).y)),
      el("div", { class: "visit-what" }, el("p", { class: "visit-name" }, names(b), missed ? el("small", {}, missed) : null),
        b.visit.map(function (note) { return el("p", {}, note.label + ": " + note.value); })),
      s ? word("Book again", function () { again(b); }) : null);
  }

  /* The times open inside the row of the visit they are about, on the same block as the shop's page. */
  function again(b) {
    if (block) { block.destroy(); block = null; }
    const row = page.querySelector("[data-visit='" + b.id + "']");
    choice = { id: b.lines[0].id, photo: null, step: "when", day: null, start: null, resourceId: null, taken: null };
    block = Cut.booking(row, {
      go: function (change) { choice = Object.assign({}, choice, change); block.draw(choice); Cut.reveal(block.root); },
      close: function () { block.destroy(); block = null; row.querySelector(".word").focus(); }
    });
    block.draw(choice);
    Cut.grow(block.root);
    Cut.reveal(row);
  }

  // ------------------------------------------------------------ start

  async function start() {
    if (/#m=/.test(location.hash)) {
      const host = el("div", { class: "mine-manage" });
      put(host);
      return core.parts.manage(host);
    }
    const token = core.token("in");
    if (token) {
      const opened = await core.account.open(token);
      if (!opened.ok) return askEmail(opened.error.message);
    }
    if (!core.account.signedIn()) return askEmail();
    const me = await core.account.me();
    if (!me.ok) return askEmail(me.error.code === "server" ? me.error.message : "");
    draw(me);
  }

  addEventListener("hashchange", function () { if (/#(m|in)=/.test(location.hash)) location.reload(); });
  start();
})();
