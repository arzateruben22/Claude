/* What is only this page's: its links, the colors the owner's console borrows, and how the wall and the card speak.
   Every fact is in shop.js, which is a copy of ../../upscale-site/shop.js. Change it there. */
Object.assign(window.SHOP, {
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },
  console: { ground: "#FBF9F4", ink: "#1E211C", accent: "#7A2430" },

  wall: {
    // The service each one is most often mixed up with. The card prints the sentence from "differences" in shop.js.
    beside: {
      "haircut": "haircut-beard", "haircut-beard": "haircut", "full-service": "haircut", "scissor": "haircut",
      "kids": "haircut", "line-up": "haircut"
    },
    // How much of what is included the card says before that sentence. The rest is in the sentence already.
    before: { "haircut": 2, "haircut-beard": 1, "full-service": 1 },
    // Said on the card instead of that sentence and of what is included. How to book the Sunday and after hours
    // visits is not known yet, so this one says only what its name says.
    says: { "early-bird": "A haircut at 6 AM on a Saturday." },
    // The photos under Cuts, in this order. The first one hangs biggest.
    photos: ["high-fade", "waves-taper", "taper-lineup", "mullet-burst", "low-taper"]
  }
});
