/* From a filled-in form to a booking: the time that is kept, the payment step, the confirmation, and moving a visit.
   block.js draws the steps before these and calls:

     const booking = Studio.booking(page, block)
       .meet(view)        the page is about to show this view: gives back what does not belong to it any more
       .holds(view)       true while the payment step of this view is on the page and has to be left alone
       .send(view, draft, ui)     draft is what core.book.start takes, without idem. ui: { button, say(text), field(error) }
       .pay(view) .done(view, s) .sure(view, visit)     the pieces of the block for these steps

   The time is the customer's from the moment the form is sent until it is paid, given back, or ten minutes have passed. */
(function () {
  "use strict";

  const Studio = window.Studio, core = Studio.core, el = Studio.el;

  /* The payment step on this page's olive: what a refusal says, and how the card field looks. */
  const REFUSED = "That card was refused. You haven\u2019t been charged. Try another?";
  Studio.cardWords = { error_payment_failed: REFUSED, declined: REFUSED };
  Studio.cardLook = {
    theme: "flat",
    variables: { colorPrimary: "#4c5233", colorText: "#26282a", colorBackground: "#ffffff", colorDanger: "#26282a", borderRadius: "0px", fontSizeBase: "17px" },
    rules: { ".Input": { border: "1px solid #26282a" }, ".Error": { fontWeight: "600" } }
  };

  /* Some banks open a page of their own and send the customer back here. Asked first, before anything is drawn. */
  Studio.returned = /[?&](payment|setup)_intent=/.test(location.search);
  const fromBank = Studio.fromBank = core.pay.resume();

  const TIME_GONE = ["slot_taken", "closed", "too_soon", "too_far", "full", "sold_out", "not_that_day", "out_of_area"];

  Studio.booking = function (page, block) {
    let attempt = null;       // { print, idem, token, id, start }: print is what was sent, so the same thing sent twice is one booking
    let paying = null;        // { token, payment }: the payment step that belongs to it
    let step = null;          // { token, part, place }: that step on the page
    let busy = false;
    const booked = {}, given = {};      // by token: what was booked here, and what was given back

    const here = function (view) { const now = page.view(); return !!now && now.id === view.id && now.start === view.start && now.at === view.at && now.key === view.key; };

    /* Gives back a time that was not paid for. Answers with the booking when it went through after all. */
    async function letGo(token) {
      if (attempt && attempt.token === token) attempt = null;
      if (paying && paying.token === token) paying = null;
      if (given[token] || booked[token]) return null;
      given[token] = true;
      const seen = await core.manage.get(token);
      block.forget();
      if (!seen.ok) return null;
      if (seen.booking.status === "pending") { await core.manage.cancel(token); block.forget(); return null; }
      return ["confirmed", "arrived"].includes(seen.booking.status) ? seen.booking : null;
    }

    function unmount() {
      if (step) step.part.destroy();
      step = null;
    }

    function meet(view) {
      if (step && !(view && view.step === "pay" && view.token === step.token)) unmount();
      if (!attempt || !attempt.token || busy) return;
      if (view && ["who", "pay"].includes(view.step) && view.id === attempt.id && view.start === attempt.start) return;
      const token = attempt.token, id = attempt.id;
      letGo(token).then(function (went) {
        if (went) finish(went, token, id);
        else if (page.view() && page.view().step === "when") page.again();
      });
    }

    const holds = function (view) { return !!step && view.step === "pay" && view.token === step.token && step.place.isConnected; };

    // ------------------------------------------------------------ sending the form

    /* Pressing twice, or coming back with the same details, is still one booking. */
    async function send(view, draft, ui) {
      if (busy) return;
      const text = ui.button.textContent, print = JSON.stringify(draft);
      const release = function () { busy = false; ui.button.removeAttribute("aria-disabled"); ui.button.textContent = text; };
      busy = true;
      ui.button.setAttribute("aria-disabled", "true");
      ui.button.textContent = "One moment";
      ui.say("");
      if (attempt && attempt.print !== print) {
        // Something was changed after the time was kept: the first one is given back, so that it is not in the way.
        const old = attempt.token, went = old ? await letGo(old) : null;
        attempt = null;
        if (went) { release(); return finish(went, old, view.id); }
      }
      if (!attempt) attempt = { print: print, idem: core.idem(), token: null, id: view.id, start: view.start };
      const mine = attempt, answer = Studio.pretend === "taken" ? await pretendTaken(draft) : await core.book.start(Object.assign({ idem: mine.idem }, draft));
      release();
      if (answer.ok) mine.token = answer.token || mine.token;
      if (!here(view) || page.view().step !== "who") { if (answer.ok && answer.payment) letGo(mine.token); return; }
      if (!answer.ok) return refused(answer.error, ui);
      if (!answer.payment) return finish(answer.booking, mine.token, view.id);
      paying = { token: mine.token, payment: answer.payment };
      Studio.settled();
      page.go({ step: "pay", token: mine.token, said: null });
    }

    async function pretendTaken(draft) {
      const next = await core.next({ lines: draft.lines, count: 3, scan: 14 });
      return { ok: false, error: { code: "slot_taken", message: "That time was just taken.", next: next.ok ? next.slots : [] } };
    }

    /* Every refusal says what to do next, on the screen where it can be done. What was typed stays. */
    function refused(error, ui) {
      if (error.code !== "server" && error.code !== "rate_limited") attempt = null;
      if (TIME_GONE.includes(error.code)) {
        block.forget();
        const next = error.code === "slot_taken" && error.next && error.next.length ? error.next : null;
        return page.go({ step: "when", start: null, resourceId: null, day: null, token: null, taken: next, said: next ? null : error.message });
      }
      if (error.field === "cardId") { block.person.card = "new"; return page.go({ said: error.message, token: null }); }
      if (ui && ui.field(error)) return;
      const words = navigator.onLine === false ? "No signal. Nothing was booked. Try again when you have one." : error.message;
      if (ui) ui.say(words); else page.go({ step: "who", token: null, said: words });
    }

    // ------------------------------------------------------------ paying

    const chosen = function (view, more) {
      return el("div", { class: "chosen" }, el("h3", { class: "ask", tabindex: -1, "data-head": true, "data-key": "head" }, Studio.inFull(view.start)), more);
    };
    const wait = function () { return el("p", { class: "say wait", role: "status" }, "One moment"); };

    function pay(view) {
      const known = paying && paying.token === view.token, place = el("div", { class: "paying" }, known ? null : wait());
      if (known) queueMicrotask(function () { mount(view, place); }); else recover(view);
      return [chosen(view), view.said ? Studio.problem(view.said) : null, place, el("div", { class: "foot-words" }, Studio.word("Back", "back", function () { page.go({ step: "who" }); }))];
    }

    function mount(view, place) {
      if (!place.isConnected || !paying) return;
      unmount();
      const token = view.token;
      const part = core.parts.pay(place, paying.payment, { what: "booking", token: token, focus: false, level: 4, appearance: Studio.cardLook, text: Studio.cardWords });
      step = { token: token, part: part, place: place };
      part.promise.then(function (result) {
        if (!result || !step || step.part !== part) return;
        if (result.ok) return finish(result.booking, token, view.id);
        // It can not be finished any more: the time went to someone else, or the bank said no too often.
        attempt = paying = null;
        refused(Object.assign({}, result.error, { next: result.error.next || result.next }), null);
      });
    }

    /* The payment step after a reload, or on the way back from the bank's own page. */
    async function recover(view) {
      const token = view.token, back = await fromBank;
      const gone = function () { const now = page.view(); return !now || now.step !== "pay" || now.token !== token; };
      if (gone()) return;
      if (back && back.ok) return finish(back.booking, token, view.id);
      if (back && back.payment) {
        attempt = { print: "", idem: core.idem(), token: token, id: view.id, start: view.start };
        paying = { token: token, payment: back.payment };
        return page.go({ said: REFUSED });
      }
      const went = await letGo(token);
      if (gone()) return;
      if (went) return finish(went, token, view.id);
      page.go({ step: "who", token: null, said: back && back.error ? back.error.message : "The card step was closed before it was finished. Nothing was booked or charged." });
    }

    // ------------------------------------------------------------ booked

    function finish(b, token, id) {
      const who = block.person;
      Studio.settled();
      attempt = paying = null;
      block.forget();
      who.note = "";
      booked[token] = b;
      core.remember("last", id);
      if (!core.account.signedIn()) core.remember("me", who.remember ? { name: who.name.trim(), email: who.email.trim(), phone: who.phone.trim() } : null, { personal: true });
      const change = { step: "done", token: token, said: null, taken: null, was: null, start: b.start };
      if (page.view() && page.view().id === id) return page.go(change);
      const a = Studio.answers().find(function (one) { return one.services[0] === id; });
      page.open(Object.assign({ at: a ? "ask" : "prices", key: a ? a.id : id, id: id }, change));
    }

    const TITLES = { pending: "Your payment is still going through.", cancelled: "This one is cancelled.", expired: "This one was not finished, so nothing is booked." };

    function done(view) {
      const b = booked[view.token];
      if (!b) { look(view); return [wait()]; }
      const on = ["confirmed", "arrived"].includes(b.status), mine = core.shop.links.manage + "#m=" + view.token;
      return [
        el("h3", { class: "booked", tabindex: -1, "data-head": true, "data-key": "head" }, on ? ["We have you down for ", Studio.at(b.start), "."] : TITLES[b.status] || "Nothing is booked."),
        el("p", { class: "say" }, Studio.inFull(b.start) + ". ", Studio.owed(b)),
        on ? pair(el("a", { class: "main", href: core.ics(b), download: "upscale-" + b.ref + ".ics" }, "Add to calendar"), el("a", { class: "other", href: mine }, "Move or cancel")) : null,
        on && core.shop.mapsUrl ? el("p", { class: "say" }, el("a", { href: core.shop.mapsUrl, rel: "noopener" }, "Directions")) : null,
        b.status === "pending" ? el("p", { class: "say" }, "We'll email you as soon as it is booked.") : on && core.mode !== "demo" ? el("p", { class: "say" }, "We'll email you the details, with a link to move or cancel.") : null,
        Studio.preview(on ? ["In the real one these details and the link to move or cancel come by email. ", el("a", { class: "word", href: mine }, "Open it here")] : null),
        el("div", { class: "foot-words" }, Studio.word("Close", "shut", page.close), on ? el("a", { class: "word", href: core.shop.links.account }, "Your visits") : null)
      ];
    }

    /* After a reload, or when it was moved or cancelled on another page. */
    async function look(view) {
      const token = view.token, seen = await core.manage.get(token), now = page.view();
      if (!now || now.token !== token || now.step !== "done") return;
      if (!seen.ok) return page.close();
      booked[token] = seen.booking;
      page.redraw();
    }
    function changed(event) {
      const now = page.view();
      if (!now || now.step !== "done" || !(event.elsewhere || event.persisted)) return;
      delete booked[now.token];
      look(now);
    }
    core.on("booking", changed);
    addEventListener("pageshow", changed);

    // ------------------------------------------------------------ moving a visit

    function sure(view, visit) {
      const said = el("div", { "aria-live": "assertive" });
      const button = el("button", { type: "button", class: "main", "data-key": "move", onclick: async function () {
        if (busy) return;
        busy = true;
        button.setAttribute("aria-disabled", "true");
        button.textContent = "One moment";
        said.replaceChildren();
        const answer = await core.manage.move(visit.token, { start: view.start, resourceId: view.resourceId });
        busy = false;
        button.removeAttribute("aria-disabled");
        button.textContent = "Move it";
        if (!here(view)) return;
        if (!answer.ok) return refused(answer.error, { field: function () { return false; }, say: function (text) { said.replaceChildren(Studio.problem(text)); } });
        block.forget();
        Studio.settled();
        visit.moved(answer.booking);
      } }, "Move it");
      return [
        chosen(view, Studio.word("Change", "change", function () { page.go({ step: "when" }); }, { "aria-label": "Change the time" })),
        el("p", { class: "say" }, "This moves your visit from " + Studio.inFull(visit.start) + " to " + Studio.inFull(view.start) + "."),
        pair(button), said
      ];
    }

    const pair = function (...kids) { return el("div", { class: "pair" }, kids); };

    return { meet: meet, unmount: unmount, holds: holds, send: send, pay: pay, done: done, sure: sure };
  };
})();
