/* From a filled-in card to a booked visit. Nothing here draws the card; it asks the shop, holds the payment step, and
   tells the card what came of it.

     const book = Wall.book(card)
     book.send(draft)          what core.book.start takes, without idem. Pressing twice is one booking
     book.pay(token, host)     puts the payment step in host. After a reload it finds out what became of that booking
     book.leave(token)         the payment step was left: the time goes back to the shop
     book.busy()               an answer is on its way

     card = { working(bool), same(draft),     is this still what the card says?
              pay(token),                     the time is kept: show the payment step
              refused(error),                 a refusal with its code, and error.next when the time was taken
              over(words, error),             the payment step can not be finished: back to the form
              booked(booking, token) }        done

   The time is the customer's only while the payment step is open, and for ten minutes at most. */
(function () {
  "use strict";

  const Wall = window.Wall, core = Wall.core;
  const CLOSED = "The card step was closed before it was finished. Nothing was booked or charged.";

  /* Some banks open a page of their own and send the customer back here. Asked first, before anything is drawn. */
  const fromBank = Wall.fromBank = core.pay.resume();

  /* How the card field looks where the bank's own one stands in it. */
  Wall.cardLook = { theme: "flat", variables: { colorPrimary: "#7a2430", colorText: "#1e211c", colorBackground: "#fbf9f4", colorDanger: "#7a2430", borderRadius: "0px", fontSizeBase: "17px" } };

  Wall.book = function (card) {
    let attempt = null;          // { print, idem }: what was sent, so that the same thing sent twice is one booking
    let held = null;             // { token, payment, start }: the time the shop keeps while they pay
    let step = null;             // the payment step on the page: { token, part }
    let giving = null, looking = "", busy = false;

    async function send(draft) {
      if (busy) return;
      busy = true;
      card.working(true);
      if (giving) await giving;
      const print = JSON.stringify(draft);
      if (!attempt || attempt.print !== print) attempt = { print: print, idem: core.idem() };
      const answer = await core.book.start(Object.assign({ idem: attempt.idem }, draft));
      busy = false;
      card.working(false);
      const same = card.same(draft);
      if (!answer.ok) {
        // Without an answer the same press may have gone through, so the next one is sent as the same one.
        if (answer.error.code !== "server" && answer.error.code !== "rate_limited") attempt = null;
        if (same) card.refused(answer.error);
        return;
      }
      if (!answer.payment) return finish(answer.booking, answer.token);
      held = { token: answer.token, payment: answer.payment, start: draft.slot.start };
      if (same) card.pay(answer.token); else leave(answer.token);
    }

    function finish(booking, token) {
      const last = step;
      attempt = held = step = null;
      card.booked(booking, token);
      // The step goes once the card has turned, so that the side that turns away is not empty.
      if (last) setTimeout(function () { last.part.destroy(); }, 600);
    }

    function unmount() {
      if (step) step.part.destroy();
      step = null;
    }

    function pay(token, host) {
      if (step && step.token === token) return;
      unmount();
      if (!held || held.token !== token) return looking === token ? undefined : recover(token);
      const at = core.time.label(held.start, "weekday") + " at " + core.time.label(held.start, "time").replace(" ", "\u00a0");
      const no = "The card didn\u2019t go through and nothing was charged. Use another one and we\u2019ll keep " + at + " while you do.";
      const part = core.parts.pay(host, held.payment, {
        what: "booking", token: token, focus: false, level: 3, appearance: Wall.cardLook,
        text: { declined: no, error_payment_failed: no, kept: "We\u2019re keeping " + at + " for you for {minutes} minutes." }
      });
      step = { token: token, part: part };
      part.promise.then(function (result) {
        if (!result || !step || step.token !== token) return;
        if (result.ok) return finish(result.booking, token);
        attempt = null;
        held = null;
        unmount();
        const error = Object.assign({}, result.error, result.next ? { next: result.next } : {});
        if (error.code === "slot_taken") card.refused(error); else card.over(error.message, error);
      });
    }

    /* Gives the time back. Gives the booking when it had gone through after all. */
    function release(token) {
      attempt = null;
      if (held && held.token === token) held = null;
      if (step && step.token === token) unmount();
      const mine = giving = (async function () {
        const seen = await core.manage.get(token);
        if (!seen.ok) return null;
        if (seen.booking.status === "pending") { await core.manage.cancel(token); return null; }
        return ["confirmed", "arrived"].includes(seen.booking.status) ? seen.booking : null;
      })();
      mine.then(function () { if (giving === mine) giving = null; });
      return mine;
    }

    async function leave(token) {
      if (!held || held.token !== token) return;
      const went = await release(token);
      if (went) card.booked(went, token);
    }

    /* The payment step after a reload, with Forward, or on the way back from the bank's own page. */
    async function recover(token) {
      looking = token;
      const back = await fromBank;
      const mine = back && (!(back.kept || {}).token || back.kept.token === token);
      if (mine && back.ok) return finish(back.booking, token);
      if (mine && back.payment && !back.used) {
        back.used = true;
        const seen = await core.manage.get(token);
        looking = "";
        if (seen.ok) {
          held = { token: token, payment: back.payment, start: seen.booking.start };
          return card.pay(token, back.error && back.error.message);
        }
      }
      const went = await release(token);
      looking = "";
      if (went) return finish(went, token);
      card.over(mine && back.error ? back.error.message : CLOSED);
    }

    return { send: send, pay: pay, leave: leave, busy: function () { return busy; } };
  };
})();
