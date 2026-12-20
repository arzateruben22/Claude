# UPSCALE Members Barber Suite

A website for a solo, appointment-only barber. Static files, no build step, no
framework. Host the folder anywhere that serves static files.

Built as a demo for UPSCALE Members Barber Suite, with the owner's OK to use
their name, logo, menu and Instagram photos. The folder is still called
`basalt` (the working name before the rebrand).

Still **placeholders**: street address (in square brackets), phone, Instagram
and TikTok handles (empty = links hidden), sample clients and reviews. Swap
them before launch (checklist below).

Logo: rebuilt as inline SVG from the 90px original, set in the site's own
Archivo. Replace it with the shop's vector file if they have one.
Portfolio: `media/work/`, cropped from Instagram screenshots and upscaled 2×
(EDSR), each in a 960px and a 480px size.

## Pages

| Page | For | What it does |
|---|---|---|
| `index.html` | Clients | Five sections, booking first: short walk-in hero (3D on computers, flat on phones), booking (step 1 is the services and price list), cut sheets + portfolio, reviews wall, hours/directions. Move/cancel and add-to-home-screen live in the menu; the punch card shows on the booking confirmation |
| `dashboard.html` | The barber | PIN in demo mode, emailed sign-in link in live mode. Today's chair, schedule + phone bookings, clients with notes and a "due for a cut" list, numbers, hours + time off, portfolio uploads, review approval, prices and chair rules, CSV export |

## Files

| Path | What it is |
|---|---|
| `js/store.js` | **The single data layer.** Services, hours, bookings, reviews, photos, settings. Edit `CONFIG` here for name, address, phone, socials, deposit link |
| `js/main.js` | Public site behaviour |
| `js/remote.js` | Live mode: the same functions as `store.js`, backed by Supabase |
| `js/dashboard.js` | Barber dashboard |
| `server/schema.sql` | Supabase tables, security rules and booking functions |
| `server/test/` | Runs the site against a local stand-in for Supabase |
| `css/styles.css` | Design system + public site |
| `css/dashboard.css` | Dashboard layout |
| `media/concrete.jpg`, `media/grain.jpg` | Generated concrete/grain tiles (no stock photos) |
| `fonts/` | Archivo (variable width, pushed to 125% for display) + IBM Plex Mono, self-hosted |
| `js/vendor/` | GSAP + ScrollTrigger + supabase-js 2.120.1, self-hosted |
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

## Where the data lives

Two modes, same pages:

- **Demo mode** (default, `CONFIG.supabaseUrl` empty): everything lives in the
  browser's `localStorage`. The whole product works, with sample clients and
  reviews, but a booking made on a client's phone doesn't reach the barber's
  phone. The dashboard is behind a PIN (2468).
- **Live mode** (`supabaseUrl` + `supabaseKey` set): `js/remote.js` loads
  supabase-js and every read and write goes to one Supabase database. Clients
  only ever see busy time ranges, never names. The barber signs in with an
  emailed link, and the database rules decide who sees what.

Setup, the security rules, and a local test you can run without an account:
**[server/README.md](server/README.md)**.

## Launch checklist

- [ ] `CONFIG` in `js/store.js`: shop name, barber, street, city, phone, Instagram, TikTok
- [ ] Hero copy in `index.html`
- [ ] Prices and durations (Dashboard → Settings, or `SEED_SERVICES`)
- [ ] Early Bird window (`days`/`win` on the service in `SEED_SERVICES`, or `only_dow`/`win_open`/`win_close` in Supabase). Default: Saturdays 6–8 AM
- [ ] Hours (Dashboard → Hours, or `SEED_HOURS`) and the address paragraph in Visit
- [ ] Optional deposit link (Stripe Payment Link / Square / Venmo) in `CONFIG.depositLink`
- [ ] More cut photos: add to `media/work/` and the `WORK` list in `js/main.js`, or upload in Dashboard → Work
- [ ] Connect Supabase ([server/README.md](server/README.md)) before sharing the booking link. Live mode starts with no sample data
- [ ] Custom domain, Google Business Profile link, bump `CACHE` in `sw.js`
