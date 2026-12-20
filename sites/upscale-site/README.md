# UPSCALE Members Barber Suite: website

This is the chosen direction (the "Cut Index") with one addition from the Studio design: a **"Not sure which one?"** picker beside the services list. It is a static site of plain HTML, CSS and JS with no build step. Upload the whole folder to any static host.

**Status: private.** The page carries `noindex, nofollow` and nothing has been published.

## How the page works

1. **Featured cut:** a real photo, what to ask the barber for, and the service(s) to book, each with its price, time and the one sentence that tells them apart.
2. **Cuts:** a contact sheet of the shop's photos, with tag filters. Tapping one opens it with the same "Ask for this / Book it as" details. The phone's Back button closes it.
3. **All services:** five plain questions (A haircut, Haircut and beard, Just a cleanup, Early or after hours, A hair unit system). Each shows the closest service next to the look-alike, plus the difference. Below that is the full menu with every price and time.
4. **Find us:** address, hours, phone and booking.

Every **Book** button opens a sheet that says which service was picked and tells the customer exactly what to tap on the shop's booking page.

## Where to change things

| To change | Edit |
|---|---|
| Prices, times, service names, what's included | `shop.js` → `services` (keep each `id` the same) |
| Address, hours, phone, Instagram, barbers, parking, walk-ins, cancellation | `shop.js` → fields at the top (currently `null`, shown as "Preview" notes) |
| Booking link | `shop.js` → `booking.url` |
| Photos and what to ask for | `shop.js` → `photos`. Image files: `photos/<id>-480.jpg` and `photos/<id>-960.jpg` |
| "What's the difference" sentences | `shop.js` → `SHOP.difference` |
| The five "Not sure which one?" questions | `app.js` → `CHOICES` |
| Look and layout | `style.css` |

## Launch checklist

- [ ] Get the full booking URL from the shop (the screenshot only showed `aldomata178113.wlbookin…`), set `booking.url`, and test that a Book button opens it on a phone.
- [ ] Fill in the address (with a Google Maps link in `address.mapsUrl`), hours and phone.
- [ ] Add the Instagram handle, so the footer link appears.
- [ ] Have the shop confirm the hair-unit descriptions, the difference sentences, and which service each photo points to. Only four are confirmed by the shop's own booking page.
- [ ] Set `preview: false` in `shop.js` once nothing is missing.
- [ ] Remove the `robots` line in `index.html` **only after the shop approves going public**.
- [ ] Optional: a daylight photo of the room, a barber portrait, and the front door.

## Tested

Tested at 360, 390, 768 and 1440 px wide, and at 200% text size: no sideways scrolling, every photo loads, every tap target is at least 44 px, and no page errors.

Customer tasks on a phone, counted from page load:

| Task | Taps |
|---|---|
| Find a price and time | 1 |
| Compare two look-alike services | 1 |
| Open a photo, find its service, go back to the same place | 2 |
| Get from a listing to the booking handoff, then switch service with no stale selection | 2 |
| "Not sure which one?" answer to the booking handoff | 2 |
| Find the shop | 1 |

Fonts are Big Shoulders Display, Familjen Grotesk and Archivo (for the logo), all under the SIL Open Font License. The photos are from the shop's Instagram, used with the owner's OK.
