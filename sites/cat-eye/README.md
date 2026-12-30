# Slow Magnet (cat-eye)

A made-up nail studio in Tustin, California. Everything about it is sample: the name, the four people, prices, hours, address, and the client Dana with her six sets. Phone numbers are 555-01xx, emails are example.com, and every page says it is a demo and keeps `noindex, nofollow`.

**Run it:** `python3 -m http.server` in `sites/`, then open `/cat-eye/`. `?demoTime=2027-01-05T10:30` sets the clock, `?outcomes` shows a declined card and the bank's question at the payment step. The owner's console is `owner.html`, PIN 2468. The demo keeps its bookings on the device and starts over the next day.

**The files:** `index.html` with `app.js` (the hand, the rack, the price) and `book.js` (times, booking, deposit, waiting list, gift card). `account.html` with `sets.js` (her sets, and every link in an email). `nail.js` draws the nails, `set.js` turns a set into prices and words, `owner.html` is the shared console.

**Where to change things:** prices, times, hours, people, colors, the deposit, codes and gift cards are in `shop.js`, the same numbers written into `index.html` for readers without JavaScript. The look is the first forty lines of `style.css`. Skin tones are in `nail.js` and `style.css`.

**Missing, and who has it:** the real name, address, phone, hours, price list, gel colors by name with a photo of each swatch, the people and their days, the deposit and late rules, sales tax if any, and the licenses, all from the studio. Stripe, email and texts go in as `sites/core/README.md` says.

**Photos a real studio should take** (none is needed for the page to be complete):
- The table with a set in progress, daylight, from above: beside "Before you come" in `index.html`.
- Each technician at work: above her name in "Who's at the tables".
- The front of the building with the door: beside the address in "Find us".
- Each finished set, one hand, plain ground: the console, on the visit, "the client may see it". It then shows in her sets.

**Taps** (phone): price and time 0. Short against medium 0. From the hand to the payment step 2, with a name and an email. A fill of the set she has on 1, then 1 to pay with a saved card. Same again 1, book 1, pay 1. What taking off another studio's gel costs 2, or 1 on "Prices". Cat eye to a solid color 1. Address 1, directions 1.

Library prompt used: none.

**The end of the page** (`section.last`): the whole rack, off both edges, and one button back to the hand.
