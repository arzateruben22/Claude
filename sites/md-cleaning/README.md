# MD Cleaning Solutions

Mobile car detailing across Los Angeles and Orange County. Static site, no build step:
open `index.html` from any web server.

| File | What it holds |
|---|---|
| `shop.js` | Every fact on the site: phone, Instagram, area ZIPs, packages and prices (from the owner's flyer), add-ons, booking windows |
| `index.html` | Page markup and the request-a-time sheet |
| `style.css` | Studio-bay look: near-black, light strips, ice-blue action |
| `grime.js` | The dirt drawn over the photo, and the squeegee that wipes it |
| `app.js` | Scroll wash, packages table/cards, before/after slider, ZIP check, request flow |

**How booking works now:** the customer picks a package (and add-ons), a day and a time of day,
the car's address and the car, then their name and number. The site writes the message and opens
their texting app addressed to (916) 945-4843, with Copy and Call as fallbacks. Nothing is charged.
Name, number, address and car are remembered on that phone for next time.

**Still to confirm with the owner before launch**
- Name for the $50 package (the flyer says "Top tier"; the site says "Wash & Vacuum")
- Add-ons and prices: pet hair, headlight restoration and engine bay are drafts (`showDraftAddons`)
- Booking hours per time of day and any days off (`windows`, `closedDays`)
- Whether the Gmail address on the flyer can be shown (`email`)
- 2–3 real before/after photo pairs (the slider uses simulated dirt until then)
- Exact service area, if not all of LA and Orange County
- Remove the `noindex` line when they approve going public
