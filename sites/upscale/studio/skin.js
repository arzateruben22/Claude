/* What belongs to this page and to no other: the six questions a visitor may come in with, in their own words, and
   the colors the owner's pages borrow. Every fact about the shop is in shop.js, which is a copy of
   ../../upscale-site/shop.js. Change it there.

   ANSWERS
     services   the one it lands on first, then the ones it is mixed up with
     say        what is in it and how the others differ. {price:id} and {time:id} are filled in from shop.js, so a
                sentence never holds an old number. The barber has not checked these yet. */
(function (shop) {
  "use strict";

  window.ANSWERS = [
    { id: "cut", label: "A haircut", services: ["haircut", "full-service"],
      say: "Any haircut of choice. Full Service adds a wash and hot towel, and a beard line up if you need one. It takes {time:full-service}." },
    { id: "cut-beard", label: "A haircut and my beard", services: ["haircut-beard", "haircut"],
      say: "Any haircut of choice, beard line up. A Haircut on its own is {price:haircut} and leaves the beard out." },
    { id: "line", label: "Just the line up", services: ["line-up", "haircut"],
      say: "Hairline and nape area. Choose Haircut if you want the length taken down." },
    { id: "kid", label: "A cut for my kid", services: ["kids", "haircut"],
      say: "Any haircut of choice, for kids through high school." },
    { id: "unit", label: "A hair unit", services: ["unit-consult", "unit-install", "unit-reapply"],
      say: "A hair unit is a non-surgical hair system. The consultation is {price:unit-consult}. Already have one? Reapplication is {price:unit-reapply}." },
    { id: "early", label: "A time before or after hours", services: ["early-bird", "haircut"],
      say: "A 6 AM start, Saturdays only. A Haircut in shop hours is {price:haircut}." }
  ];

  shop.console = { ground: "#F3F2EE", ink: "#26282A", accent: "#4C5233" };
  shop.links = { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" };
})(window.SHOP);
