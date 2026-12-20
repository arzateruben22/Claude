# BASALT backend (Supabase)

Without a backend, the site keeps everything in the browser of whoever is
using it. That's fine for a demo, but a booking made on a client's phone never
reaches the barber. Connecting Supabase fixes that: bookings go into one
database, the dashboard reads them live, and the barber signs in with an
emailed link instead of a PIN.

Nothing else changes. Same pages, same code: `js/remote.js` takes over as soon
as `CONFIG.supabaseUrl` and `CONFIG.supabaseKey` are filled in.

## Go live (about 10 minutes)

1. **Create a project** at supabase.com (the free plan is enough for one chair).
   Pick the region closest to the shop.
2. **Run the schema.** Project → SQL Editor → New query → paste all of
   `schema.sql` → Run. It's safe to run again later (after an update, say).
3. **Add the barber's email.** In the same editor, run the last line of
   `schema.sql` with the real address, lowercase:
   ```sql
   insert into public.barbers (email) values ('teo@yourshop.com') on conflict do nothing;
   ```
4. **Set the sign-in link destination.** Authentication → URL Configuration:
   - Site URL: `https://yourshop.com/dashboard.html`
   - Redirect URLs: add `https://yourshop.com/dashboard.html`
5. **Connect the site.** Project Settings → API. Copy the Project URL and the
   `anon` / publishable key into `js/store.js`:
   ```js
   supabaseUrl: "https://abcd1234.supabase.co",
   supabaseKey: "eyJhbGciOi...",   // the anon / publishable key, never the service_role / secret key
   ```
   The anon key is meant to be public. Everything it can do is limited by the
   rules in `schema.sql`.
6. **Bump `CACHE`** in `sw.js` and deploy the folder.
7. **First sign-in.** Open `/dashboard.html`, enter the barber email, open the
   link from the inbox **on the same device**.
8. **Close sign-ups.** Authentication → Providers → Email: turn off
   "Allow new users to sign up". The barber can still sign in; nobody else can
   make an account. (Even if someone did, the database would show them nothing.
   This just keeps the user list clean.)

To let a second device in, sign in on it the same way. To hand the chair to a
new email, insert it into `public.barbers` and delete the old row.

## What's protected, and how

| Who | Can read | Can change |
|---|---|---|
| Anyone | Prices, hours, chair rules, live reviews, portfolio photos, and *busy time ranges* (no names) | Nothing directly. Can only call `book`, `find_booking`, `cancel_booking`, `join_waitlist`, `submit_review`, `punches` |
| Signed in, not the barber | Same as anyone | Same as anyone |
| The barber | Everything | Everything |

Rules enforced by the database, so editing the page's JavaScript can't get around them:

- Price and length are computed from the `services` table. What the page sends is ignored.
- A slot must be inside opening hours, not blocked, on the time grid, past the
  same-day lead time and within the booking window.
- Two bookings can't overlap. An exclusion constraint makes this hold even when
  two phones tap the same slot at the same moment (tested: 8 at once, 1 wins).
- Add-ons only count with the services they're paired with (`services.fits`;
  empty means every service). Anything else sent with a booking is dropped.
- A service can have its own window (`only_dow`, `win_open`, `win_close`):
  Early Bird books only on Saturdays, 6:00 to 8:00 AM, before regular hours.
  The server checks it; outside it the booking is refused.
- Re-running `schema.sql` on a project that already has services keeps the
  existing menu (`on conflict do nothing`). To load the new one, delete the old
  rows in Table Editor → services first, or edit them there.
- A phone number can hold at most 3 upcoming bookings.
- Moving or cancelling needs the booking code **and** the phone number, and
  stops at the cutoff in chair rules.
- Reviews only for a finished visit, one per visit, held for approval, and the
  surname is cut to an initial.
- The punch card only returns counts, never names or dates.

Times are in the shop's timezone (`settings.tz`, default `America/Los_Angeles`).

## Limits worth knowing

- **Emails.** Supabase's built-in mailer sends only a few sign-in emails an
  hour. That's plenty for one barber. If links stop arriving, add your own SMTP
  under Authentication → Emails.
- **Texts are not automatic yet.** "Remind", "Running late" and "Text to rebook"
  open the barber's own messages app with the text written. Automatic
  confirmations and 24-hour reminders need an SMS provider (Twilio) and a
  scheduled Edge Function. That's the next piece to build.
- **Photos** are stored as compressed JPEGs in the `photos` table (about
  100 KB each). Fine for a few dozen. For hundreds, move them to Supabase Storage.
- **Free-plan projects pause** after a week with no traffic. A live booking
  site usually has traffic, but check the dashboard if the shop closes for a
  while.

## Testing it without a Supabase account

`test/` runs the real site and dashboard against a local Postgres that stands
in for Supabase: real roles and row-level security, and a small server
(`shim.js`) that speaks just enough of Supabase's API for `supabase-js`.

```sh
createdb basalt_test
cd server/test
PGHOST=localhost PGUSER=postgres PGDATABASE=basalt_test ./run.sh
```

It books, moves, double-books, reviews, signs in as a stranger and as the
barber, edits prices, hours and time off, approves a review, cancels, and
checks the public site after each change. Needs Postgres 15+, Node 18+ and
Playwright with Chromium.
