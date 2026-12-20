# BASALT — Teo Marín, Barber (demo brand)

A website for a solo, appointment-only barber. Static files, no build step, no
framework. Host the folder anywhere that serves static files.

The brand, address, phone, prices, clients and reviews are **placeholders**.
Swap them before launch (checklist below).

## Pages

| Page | For | What it does |
|---|---|---|
| `index.html` | Clients | Walk-in 3D hero, cut sheets + portfolio, receipt price list, 4-step booking, move/cancel by code, reviews wall, punch card, install-to-home-screen, hours/directions |
| `dashboard.html` | The barber | PIN-gated. Today's chair, schedule + phone bookings, clients with notes and a "due for a cut" list, numbers, hours + time off, portfolio uploads, review approval, prices and chair rules, CSV export |

## Files

| Path | What it is |
|---|---|
| `js/store.js` | **The single data layer.** Services, hours, bookings, reviews, photos, settings. Edit `CONFIG` here for name, address, phone, socials, deposit link |
| `js/main.js` | Public site behaviour |
| `js/dashboard.js` | Barber dashboard |
| `css/styles.css` | Design system + public site |
| `css/dashboard.css` | Dashboard layout |
| `media/concrete.jpg`, `media/grain.jpg` | Generated concrete/grain tiles (no stock photos) |
| `fonts/` | Archivo (variable width, pushed to 125% for display) + IBM Plex Mono, self-hosted |
| `js/vendor/` | GSAP + ScrollTrigger, self-hosted |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installable app (PWA). Bump `CACHE` in `sw.js` on each deploy |

## Ported components

- **Booking stepper**: vanilla port of the 21st.dev onboarding stepper
  (`21st-dev-prompts/4-onboarding-stepper.md`): numbered rail with a ring on the
  current step, check-on-complete, directional slide + blur between panes, shake
  on invalid fields, live region announcing the step.
- **Reviews wall**: vanilla port of the 21st.dev 3D testimonials marquee
  (`21st-dev-prompts/2-testimonials-marquee-3d.md`): four tilted columns
  alternating direction, pause on hover/focus, edge fades. A hidden list carries
  the same reviews for screen readers.

## Important: where the data lives today

Everything is stored in the browser's `localStorage` on **one device**. That
means the full product works for a demo, and a barber can run it on their own
phone, but **bookings made on a client's phone do not reach the barber's phone**
until a backend is connected. To go live:

1. Create tables for `bookings`, `services`, `hours`, `blocks`, `reviews`,
   `waitlist`, `photos` (Supabase is the easiest fit; the Lumevina kit's
   `server/` folder has working booking functions to borrow from).
2. Replace `load()` / `save()` and the mutation functions in `js/store.js` with
   API calls. Every function the pages call keeps the same name and shape.
3. Replace the dashboard PIN with real auth (Supabase Auth magic link).
4. Send texts (confirmation, 24h reminder, waitlist) with Twilio from the backend.

## Launch checklist

- [ ] `CONFIG` in `js/store.js`: shop name, barber, street, city, phone, Instagram, TikTok
- [ ] Hero copy, about copy and the four ledger numbers in `index.html`
- [ ] Prices and durations (Dashboard → Settings, or `SEED_SERVICES`)
- [ ] Hours (Dashboard → Hours, or `SEED_HOURS`) and the address paragraph in Visit
- [ ] Optional deposit link (Stripe Payment Link / Square / Venmo) in `CONFIG.depositLink`
- [ ] Dashboard → Settings → **Clear sample data** (removes sample bookings + reviews)
- [ ] Change the dashboard PIN
- [ ] Upload real cut photos in Dashboard → Work
- [ ] Connect the backend (above) before sharing the booking link publicly
- [ ] Custom domain, Google Business Profile link, bump `CACHE` in `sw.js`
