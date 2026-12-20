# UPSCALE Members Barber Suite: three site directions

**Private preview.** Every page carries `noindex, nofollow`. Nothing has been published. Booking is not connected, so none of these pages can make a real appointment.

## Open them

From this folder, run `python3 -m http.server 8770`, then open:

| | URL | Leads with |
|---|---|---|
| Index of all three | http://localhost:8770/ | — |
| 01 The House Menu | http://localhost:8770/house-menu/ | The price list |
| 02 The Cut Index | http://localhost:8770/cut-index/ | The work (photos) |
| 03 The Studio Consultation | http://localhost:8770/studio/ | A question: "What are you coming in for?" |

Screenshots are in `screenshots/`: each site at 390 and 1440 px, plus `compare-grayscale-390.png`, which shows the three phone screens side by side in grayscale with the logos covered.

## Three different looks

The grayscale check showed 01 and 03 were too alike (both cream, a serif heading and a black pill button), so both were redesigned:

| | Look | Shop detail it's built on | Type |
|---|---|---|---|
| **01 House Menu** | A bottle-green sign board with an inset pinstripe above an ivory menu card with a double rule. Oxblood Book button. Prices sit on dotted leaders, like a printed menu. | The bracket in the UPSCALE logo. It frames the category headings and marks the open menu row. | Fraunces (sign-painter serif) + Instrument Sans |
| **02 Cut Index** | Ink-black, a chalk-white contact sheet with numbered frames ("FRAME 01") and crop marks. Electric cobalt for "Book this cut". | The shop's Instagram grid: real cuts are the reason people book. | Big Shoulders Display (condensed) + Familjen Grotesk |
| **03 Studio Consultation** | Cool limestone and graphite, square corners everywhere, numbered answer rows with radio marks, muted olive when picked. Reads like a consultation form, not an app. | The shop's confusable menu (Haircut vs Haircut/Beard vs Full Service) and the hair-unit services, which need explaining. | Source Sans 3 + Newsreader italic |

## Who each one serves, and my recommendation

- **01 House Menu:** the regular who knows what they want. The price and time for every cut are visible with no taps, and there is a "Book your usual" link.
- **02 Cut Index:** the person who saw a cut on Instagram and wants that one. Each photo says what to ask for and which menu item is closest. The URL in your screenshot shows the booking page opens from Instagram, so this matches how customers already arrive.
- **03 Studio:** the first-timer, and anyone considering a hair unit. One tap shows the closest service, its look-alike, and one sentence on the difference.

**Recommendation: 02 Cut Index.** Customers already come from Instagram photos, and this design keeps them on the photo while showing the exact service and price. If hair-unit clients ($450 installs) are where the shop wants to grow, choose 03, or add 03's question rows to 02's "All services" section.

## Measured tap counts

Measured on a 390 px phone, from page load, in scripted runs. Every run had no page errors.

| Task | 01 | 02 | 03 |
|---|---|---|---|
| 1. Price and duration of a basic haircut | 0 | 1 | 0 (shown in the answer rows) |
| 2. Compare two confusable services | 2, with a "vs" sentence in the row | 1 | 1, both services plus the difference |
| 3. Open a photo, find its service, go back without losing your place | 2, place kept | 2, phone Back closes the photo and keeps your place | 2, place kept |
| 4. Listing to booking handoff | 2 | 2 | 2 |
| 4b. Switch to another service, with no stale selection | pass | pass | pass |
| 5. Find the shop, hours and contact | 1 | 1 | 1 |

Other checks at 360, 390, 768 and 1440 px:
- no sideways scrolling;
- every photo loads;
- every tap target is at least 44 px;
- one `h1` per page;
- reduced motion is respected;
- at 200% text size there is no overflow, except 12 px on Cut Index at 360 px (the phone top bar).

## Not verified, or missing

**The booking link is not verified.** Your screenshot shows `aldomata178113.wlbookin…`, which is cut off. The full URL could not be checked because this environment blocks that host. Until it is set, every Book button opens a sheet that says "Preview. The booking link isn't connected yet". That sheet already names the exact service to tap on the booking page, because the shop's booking page opens on its own service list. Per-service deep links are not used: none are known to exist.

**Facts that are missing.** Each shows on the pages as a dashed "Preview" note, and none was invented:
- street address and city (also the one-line location under the logo);
- opening hours;
- phone number and any text/DM preference;
- Instagram handle and link;
- barber name(s) and a portrait;
- parking;
- walk-ins (yes or no);
- cancellation, late and payment terms.

**Wording I wrote, not the shop.** Please check these:
- The hair-unit descriptions are cut off at "read more" in your screenshots. The site shows "Free talk-through before any install" (consultation) and "Full install of a hair unit system" (install). The shop's visible text is kept as `shopText` in `shared/shop.js`.
- The category note "A hair unit is a non-surgical hair system, fitted and blended into your own hair."
- The "difference" sentences, which are worked out only from the menu's prices, times and includes.
- "Kids/Middle/Highschool": the shop's menu says "Highshcool".

**Photo-to-service matches.** Most are my best guess from the photo. Four are confirmed by the shop's own booking page, because the shop uses the photo on that service's tile:

| Photo | Service |
|---|---|
| high-fade | Haircut/Beard |
| taper-lineup | Full Service |
| lineup-waves | Early Bird |
| mullet-burst | Scissor |

The photos never set a price; they only point to the closest menu item. The braids photo carries a note that the menu doesn't list braiding.

**Photos to take.** The current photos are all close-ups from the chair. Still needed:
- a daylight wide shot of the room;
- the chair or station;
- a barber portrait;
- the front door or signage, so people can find the shop;
- a hair-unit before/after, if clients agree.

## Where to change things

Everything factual lives in **`shared/shop.js`**. All three sites read it.

- **Prices, times, names, includes:** `services` (stable `id`s, e.g. `haircut-beard`). Don't change an `id`: the photos and buttons point to it.
- **Hours, address, phone, parking, walk-ins, cancellation, Instagram, barbers:** the fields at the top, currently `null`. Fill one in and its Preview note disappears.
- **Booking:** set `booking.url` to the full wlbooking address. Every Book button then shows "Continue to booking". Set `preview: false` when everything is filled in.
- **Photos:** `photos` (look, what to ask for, `options` with service ids, and `focus` for cropping). The image files are in `shared/photos/` as `<id>-480.jpg` and `<id>-960.jpg`.
- **The "what's the difference" sentences:** `SHOP.difference` in the same file.
- **The booking sheet:** `shared/book.js`.
- **Each design:** `house-menu/`, `cut-index/`, `studio/` (`index.html`, `style.css`, `app.js`).

The fonts are open licence (OFL), kept in `shared/fonts/`.
