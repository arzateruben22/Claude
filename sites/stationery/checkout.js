/* Where choosing ends and money starts. The page calls these two functions and nothing else in this file.

     Marchbank.startGift(args, gift)      args is ready for core.gift.start(), it only needs an idem key
     Marchbank.startBooking(args, visit)  args is ready for core.book.start(), it only needs an idem key

   What they can show:
     const { el, label } = Marchbank.giving.pay();   the payment step in the pocket, and the words for its button
     Marchbank.giving.failed(error);                  a refusal, in the step that is open
     Marchbank.giving.sent({ see, print });           the card goes into its envelope
     Marchbank.visiting.pay() / .failed(error) / .taken(error) / .booked(booking, links)      the same for a visit */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank;

  Marchbank.startGift = async function () {
    const step = Marchbank.giving.pay();
    step.el.replaceChildren(Marchbank.make("p", { class: "pocket__note" }, "Preview. Nothing is charged."));
  };

  Marchbank.startBooking = async function () {
    const step = Marchbank.visiting.pay();
    step.el.replaceChildren(Marchbank.make("p", { class: "pocket__note" }, "Preview. Nothing is booked or charged."));
  };
})(window);
