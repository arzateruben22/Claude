# Fade District — one-page barber site (demo)

Static HTML/CSS/JS with no build step. Everything the shop owns is in `shop.js`.

**Demo:** `demo: true` shows the "Demo site" bar and footer line. Prices, hours and the address are **samples**, not a real shop's.

## To go live
1. In `shop.js`, set `demo: false` and fill in the real address, `mapsQuery`, `phone`/`phoneLabel` and `instagram`.
2. Set `bookingUrl` to the shop's Booksy / Square / Vagaro link. Book now then opens it. Until it's set, Book now shows a short demo note.
3. Replace `services` and `hours` with the owner's real ones (hours are 24h `"HH:MM"`, `null` = closed). Update the no-JS hours rows in `index.html` to match.
4. Photos: add files to `img/` and give each `gallery` entry a `src` (and `alt`). Portrait works best; the 5th slot is wide.
5. Update the street names on the map in `index.html` to match the real corner.
6. Remove `noindex` only once the owner approves going public.

Fonts: Bricolage Grotesque, Geist and Geist Mono (OFL), self-hosted in `fonts/`.
