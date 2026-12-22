# Rhomboid (style: Pressure Map)

A made-up three-person massage studio in Culver City, California. Every price, hour, name, number and address is a sample, and every page says so.

**Run it:** serve the repo (`npx serve .` or any static server) and open `sites/pressure-map/`. No build step. Bookings stay on the visitor's own device until the shop is connected (`sites/core/README.md`). The owner's page is `owner.html`, demo code 2468.

**The idea:** the page is an intake chart. The client picks a pressure and marks where it hurts, and the contour lines of the figure give under the mark. The marks set the length to book, go to the therapist with the booking, and come back in the client's own visits.

| Change | Where |
|---|---|
| Prices, lengths, hours, therapists, fees, minutes per mark | `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/pressure-map` lists what differs) |
| The figure and the four marks | `FIGURE` in `shop.js`. `figure.js` draws it, on the page and small in a visit |
| Colors, type, layout | the top of `style.css` |
| Marking, times, booking | `app.js` |
| The page behind emailed links: a booking, a pay link, the waiting list, "My visits" | `account.html`, `account.js`; its styles are at the end of `style.css` |

**Photos:** none, and nothing stands in for them. To take: the studio's own paper chart on a clipboard from above (square), each therapist at the table with hands in frame (4:5), a room with the table made up (3:2), the front door from the street (3:2). Put them in `img/`; the notes at the top of `shop.js` name the field for each.

**Taps from the first screen:** the price of a 60, 0. All four prices, 1. What each length leaves, 1. To the card step, 3 with nothing marked and 5 with two parts marked, plus a name and an email. Directions, 2. A signed-in client whose card is saved books in 3. On a phone the form is a scroll below the times, or one more tap on the bar.

**Missing until a real studio takes this style, all from the owner:** address and map link, a phone that can be called, license numbers if they are shown, hours and prices, how close each therapist's sessions may follow one another, photos.

**Effects:** the contour lines, drawn on a canvas. Under reduced motion they are simply there. No component library is used.

Fonts: Spectral and Albert Sans (both OFL), cut down to Latin, in `fonts/`.
