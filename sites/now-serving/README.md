# Now Serving

Ostuni Bros. Delicatessen, a made-up Italian-American deli counter in Orange, California. Order ahead, pay, and take a number in the same line as everybody at the counter. Every name, price, hour, address, count and number in the line is a sample, and every page says so.

**Run it.** Serve the `sites/` folder and open `now-serving/`.

**The one idea.** The red number is where the line is. The tab beside it is your place in it. Pull the tab down or tap it, or tap any price, and it moves to the strip with your order. A number on this page never means anything else.

**Files.** `shop.js` holds every fact. `index.html` reads as a finished page with JavaScript off. `app.js` draws the page from the choice and the counter. `line.js` is the number that rolls and the tab you pull. `demo.js` is for the demo only: the shop at another hour or on a bad day (the list is at the top of the file). Leave it out of a live site.

**Change things.** Prices, hours, rolls and rules: `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/now-serving` compares them). `quick` is the list of changes shown first in an order. `tell` is what the line over the board counts after the rolls. The look: the top of `style.css`.

**Tap counts.** A price and the time it would be ready: 0. Small or large: 0. Add a sandwich and stay where you are: 1. The same with no onion: 4. Swap a sandwich and reach the payment step: 4, and a name and an email. Address, hours, directions: 1, then 1. Your usual on a phone that remembers it: 2.

**Photos to take when there is a shop.** The page leaves no room for one until then. The counter at noon with the number sign in frame, from the door (4:5). The Italian cut in half on deli paper (5:3). The pickup shelf with bags on it (5:3). The people behind the counter, working (4:5). The storefront from across the street in daylight (5:3).

**A real shop has to say:** which things are taxed (its bookkeeper), how many orders the kitchen takes in five minutes, when online orders stop before closing, and whether its paper numbers can follow the site's line. If they can not, take the red number off and lead with the time.

Type: Libre Franklin, SIL Open Font License, in `fonts/`.
