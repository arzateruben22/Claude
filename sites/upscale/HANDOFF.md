# UPSCALE Members Barber Suite: the two studies

UPSCALE is a real barbershop whose owner has agreed to be shown. Three designs were made for it. **The shop chose Cut Index**, which is now its own site in `../upscale-site/`. The two it did not choose stay in the showcase as styles of their own:

| | Opens with | For |
|---|---|---|
| `house-menu/` | Every price, painted on one green wall. Tap a price and the appointment card comes up, already filled in | The regular who asks what it costs |
| `studio/` | One question: "What are you coming in for?" | The first-timer who asks which one they need |

Everything is private: `noindex, nofollow` on every page and `preview: true`. Booking runs on the shared core in `../core/`, on the visitor's own device. Nothing is sent, booked or charged.

## Where the facts live

Only in `../upscale-site/shop.js`. Each study has a copy, because the checks compare a page with the `shop.js` beside it. Never edit a copy: change the first one, run `bash sites/studio/build.sh` to copy it again, and change the same words in each `index.html`. `node sites/core/tools/check-static.mjs sites/upscale/house-menu sites/upscale/studio` names anything that was missed. What belongs to one study only is in its `skin.js`. Photos and the drawn logo load from `../upscale-site/`.

All three share `id: "upscale"` on purpose: a visit booked on one shows in the same console and the same client book as the others.

## The shop still has to give

- Address and map link, phone, email, Instagram handle
- Hours. Until then: Tuesday to Saturday, 9 to 6, marked as a sample
- Terms: deposits, notice to cancel, late and missed visits. Until then a sample, marked too
- Who cuts, or how many chairs
- Parking, and whether walk-ins are welcome
- How to book the Sunday and the before or after hour visits its Early Bird text mentions
- An email for alerts, its own Stripe account and a mail service

The booking page the shop used before has not been checked, so nothing links to it.

## The barber still has to check

- The cut names and the "Ask for" sentences under the photos, and which service each photo points to
- The sentences that tell two services apart, and the short service names
- The sentence about hair units
- House Menu: "A haircut at 6 AM on a Saturday" for the Early Bird
- Studio: its six answers and their sentences
- "Kids/Middle/Highschool": the shop's own list spells it "Highshcool"
- That everyone in the photos agreed to be shown, and whether anyone is under 18
