# Now Serving

Ostuni Bros. Delicatessen, a made-up Italian-American deli counter in Orange, California. Order ahead, pay, and take a number in the same line as everybody at the counter. Every name, price, hour, address, count and number in the line is a sample, and every page says so.

**Run it.** Serve the `sites/` folder and open `now-serving/`.

**The one idea.** The red number is where the line is. The tab beside it is your place in it. Pull it down or tap it, or tap any price, and it moves to the strip with your order. Pay, and it goes back to the machine and turns red: that number is yours. A number on this page never means anything else.

**Pages.** `index.html` is the board, the order, the payment and your number afterwards (`#o=` in an email opens it). `account.html` is for every other link in an email: past orders and receipts, a gift card bought or received, a pay link. It also sells gift cards (`#gift`). `owner.html` is the shop's console, PIN 2468 in the demo.

**Files.** `shop.js` holds every fact. `app.js` draws the board and the order and takes the payment. `ticket.js` is your number after paying. `line.js` is the number that rolls and the tab you pull. `account.js` runs the second page. `bits.js` is what they share. `demo.js` is for the demo only. Leave it out of a live site.

**Try it.** `?demoTime=12:04` opens the shop at lunchtime, `?demoTime=now` goes back. `?outcomes` lets you pick a declined card or a bank that asks for approval. `?show=` puts on a bad day at the counter; the list is at the top of `demo.js`. Order something, start it on the Orders screen of `owner.html` in a second tab, and watch the number. (On December 22, 2026 the shared console did not have that screen yet.)

**Change things.** Prices, hours, rolls and rules: `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/now-serving` compares them). `quick` is the list of changes shown first in an order. `tell` is what the line over the board counts after the rolls. The look: the top of `style.css`. How to take real orders and money: `sites/core/README.md`.

**Tap counts, measured.** A price and the time it would be ready: 0. Small or large: 0. Now or later: 1. Add a sandwich and stay where you are: 1. The same with no onion: 4. Swap a sandwich and reach the payment step: 4, and a name and an email. Address, hours, directions: 1, then 1. Your usual on a phone that remembers it: 2 to the payment step, 3 to a number.

**Photos to take when there is a shop.** The page leaves no room for one until then. The counter at noon with the number sign in frame, from the door (4:5). The Italian cut in half on deli paper (5:3). The pickup shelf with bags on it (5:3). The people behind the counter, working (4:5). The storefront from across the street in daylight (5:3).

**A real shop has to say:** which things are taxed (its bookkeeper), how many orders the kitchen takes in five minutes, when online orders stop before closing, and whether its paper numbers can follow the site's line. If they can not, take the red number off and lead with the time. It also has to say how refunds on gift cards work.

Waiting for the counter or for a payment is drawn as a thin line where each number will stand, after a skeleton-line loader from the studio's component library, redrawn in plain CSS. Type: Libre Franklin, SIL Open Font License, in `fonts/`.
