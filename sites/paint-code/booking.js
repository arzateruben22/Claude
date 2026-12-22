/* One try at a booking or at saving a card, from the start to the bank's answer. The sheet and the account page draw
   around it; the card fields and the money are the core's.

     const attempt = BookingAttempt(core);
     await attempt.start(args, place, kept)   asks for the time and draws the card step in `place`.
                                              { ok, booking, token, payment }. No payment: it is booked already.
                                              null: the visitor left before the answer came
     await attempt.card(token, place, kept)   the card step for another card on a booking that exists
     await attempt.again(payment, token, place, kept)   the same card step once more, after the bank's own page
     await attempt.confirm()                  finishes it: { ok, status, booking } or { ok: false, error }
     attempt.leave()                          the visitor went back: the time is given up at once, not in ten minutes
     attempt.left                             a promise: the time given up is free again
     attempt.busy                             true while the bank is being asked

   The same args keep the same key, so a press that is sent twice books once. */
(function (root) {
  "use strict";

  /* Stripe draws its own fields on the live site. This makes them look like the other fields here. */
  const LOOK = {
    theme: "flat",
    variables: {
      fontFamily: '"Schibsted Grotesk", Arial, sans-serif', fontSizeBase: "17px", borderRadius: "0px", spacingUnit: "4px",
      colorPrimary: "#141516", colorText: "#141516", colorTextSecondary: "#3C3E40", colorBackground: "#FFFFFF", colorDanger: "#8F1B15"
    },
    rules: {
      ".Input": { border: "1px solid #141516", boxShadow: "none" }, ".Input:focus": { outline: "3px solid #141516", outlineOffset: "2px" },
      ".Tab": { border: "1px solid #141516", boxShadow: "none" }, ".Tab--selected": { backgroundColor: "#141516", color: "#F4F4F1" }, ".Label": { fontWeight: "600" }
    }
  };
  const DEMO_WORDS = {
    preview_title: "Your card",
    preview_note: "This demo saves no card and holds nothing. On the live site, Stripe’s own card form appears here."
  };

  root.BookingAttempt = function (core) {
    let open = null;              // what the core answered, while its card step is on the page
    let key = "", idem = "";
    let turn = 0;
    let busy = false;
    let left = Promise.resolve();

    function mount(place, payment, kept) {
      return core.pay.mount(place, payment, {
        appearance: LOOK, summary: false, text: DEMO_WORDS, keep: kept,
        fonts: [{ family: "Schibsted Grotesk", weight: "400 900", src: "url(" + new URL("fonts/schibsted-grotesk.woff2", root.location.href).href + ")" }]
      });
    }

    async function show(answer, place, kept, mine) {
      open = answer;
      const shown = await mount(place, answer.payment, Object.assign({ token: answer.token }, kept));
      if (mine !== turn) return null;
      return shown.ok ? answer : shown;
    }

    return {
      start: async function (args, place, kept) {
        const mine = ++turn;
        const words = JSON.stringify(args);
        if (words !== key) { key = words; idem = core.idem(); }
        await left;
        const answer = await core.book.start(Object.assign({ idem: idem }, args));
        if (mine !== turn) {
          if (answer.ok && answer.payment) left = core.manage.cancel(answer.token);
          return null;
        }
        if (!answer.ok) {
          if (["conflict", "expired"].includes(answer.error.code)) key = "";
          return answer;
        }
        if (!answer.payment) { key = ""; return answer; }
        return show(answer, place, kept, mine);
      },

      card: async function (token, place, kept) {
        const mine = ++turn;
        const answer = await core.manage.card(token);
        if (mine !== turn) return null;
        return answer.ok ? show({ ok: true, payment: answer.payment, token: token, isSwap: true }, place, kept, mine) : answer;
      },

      again: function (payment, token, place, kept) {
        return show({ ok: true, payment: payment, token: token, isSwap: kept.what === "card" }, place, kept, ++turn);
      },

      confirm: async function () {
        busy = true;
        const answer = await core.pay.confirm();
        busy = false;
        if (answer.ok || (answer.error && answer.error.final)) { open = null; key = ""; }
        return answer.ok ? answer : { ok: false, status: answer.status, error: Object.assign({ next: answer.next }, answer.error) };
      },

      leave: function () {
        turn += 1;
        if (!open) return;
        const old = open;
        open = null;
        key = "";
        core.pay.unmount();
        // Another card for a booking that stands: leaving the step changes nothing about the booking.
        if (!old.isSwap && old.token) left = core.manage.cancel(old.token);
      },

      get left() { return left; },
      get busy() { return busy; }
    };
  };
})(window);
