# The example site

A made-up shop on the plainest page that works. It shows how a site is wired to the core. Copy the wiring, not the look.

| File | What it is |
|---|---|
| `shop.js` | the facts of the shop: hours, prices, terms. The only place they are written |
| `app.js` | the wiring: which part goes where, and what happens next |
| `style.css` | a plain style, with the classes of the parts under their own heading |
| `index.html` | booking, ordering for pickup, a pack |
| `account.html` | the emailed links for a booking, a pay link and the waiting list, and the client's account |
| `order.html` | an order that updates itself |
| `gift.html` | buying a gift card, and the page of one that was bought or received |
| `owner.html` | loads the console from `../console/console.js` |

What it sells, and what each thing shows:

- Haircut: half is paid when booking.
- Beard trim: nothing is paid when booking, but a card is kept. It asks a question and has a form for before the visit.
- Table for dinner: $50 is held on the card.
- Coffee and cake: an order for pickup, with stock. As soon as it is ready, or at one of the pickup times.
- Five haircuts: a pack. The visits are in the account.
- A gift card.

## Run it

```
npx http-server sites/core -p 8080
```

Then open `http://localhost:8080/example/`. It is in demo mode: everything stays in this browser, and nothing is charged or sent.

Add `?outcomes` to the address to choose what the bank says: approved, declined, or asks for approval. After "asks for
approval" the next press of the button stands for the customer approving it.

Add `?demoTime=11:20` to see the shop at that time of its day, for example when it is closed right now. `?demoTime=now` goes back.

An emailed link can be opened from the account: book something, then sign in with the same email.

## Check it

```
node sites/core/tools/check-static.mjs sites/core/example
node sites/core/test/parts-browser.mjs
```

## Making a site from it

1. Write your own `shop.js`. `API.md` section 4 explains every field.
2. Copy `app.js`, and keep the order of the booking: the time, the details with the terms, the payment.
3. Repeat the names, prices and hours in the HTML, for people without JavaScript. The first check fails when they differ from `shop.js`.
4. Write your own style. The class names are listed at the top of `parts.js`.
