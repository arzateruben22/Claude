# The business behind the websites

This folder is the part every site shares: booking, orders, payments, gift cards, client accounts and the owner's console. It has no look of its own. Each site brings its design, and this brings the business.

What it does:

1. Shows free times and takes bookings, for one person, a table, a session or an address.
2. Takes orders for pickup, with stock, pickup times and a live line.
3. Takes the money your rules ask for: all of it, a deposit, a held amount, or only a card kept on file.
4. Charges the balance, the tip and the fee for a late cancellation or a no-show, always by the rules the customer agreed to.
5. Sells gift cards, packs, plans and prepaid codes, and counts down what is left.
6. Sends confirmations, reminders and receipts, with a link to change or cancel.
7. Gives customers an account that opens with an emailed link. There is no password to forget.
8. Keeps a client book: visits, notes, photos and what was paid.
9. Gives the owner a console for the day, the calendar, checkout, prices, refunds and the money.
10. Writes down who changed what, and can hand over or erase everything about one client.

`API.md` is the technical contract. You do not need it for anything below.

## Demo mode

A site with `demo: true` in its `shop.js` is a demo. Everything works, and nothing is real:

- Bookings, clients and payments are kept on the device you are using, and start again after a day.
- No card is asked for, no money moves, and no email or text is sent.
- The sample people are made up, and every screen says it is a demo.
- The console opens with the demo code in `shop.js`.

A demo needs no accounts and costs nothing. A site with `preview: true` is a real business that has not confirmed all its facts yet. It works the same way.

## Before you go live

You need these four accounts, all in the shop's name and paid by the shop. If you part ways one day, the shop keeps its money and its customers.

| what | who | needed |
|---|---|---|
| Payments | Stripe | yes |
| Database | Supabase, one project for this shop and no other | yes |
| Email | Resend | yes: the sign-in code for the console comes by email |
| Texts | Twilio | no. Without it everything goes by email |

You also need the site's own address (a domain), a place that hosts plain web pages over https, and a password manager.

**About keys.** A key is like the key to the shop. Copy it from the page where it is made straight into the page where it belongs, and nowhere else. Never put one in a chat, an email, a note, or a file of this project. Nobody who helps you needs to see one, Claude included. The only one that may be seen is Stripe's publishable key, which starts with `pk_`.

Where a step says **run**, someone with this repository and Node 22 types the line in a terminal. All other steps are clicks on a web page. Menus on those pages get renamed now and then, so look for the nearest name.

Do the steps in order. After each one there is a check. If the check fails, stop there.

## Going live

### 1. Finish shop.js

Take out `demo: true` and `preview: true`, and fill in everything that is still `null` and shows on the site: hours, phone, address, prices, the cancellation rule. Under `confirm`, change each `false` to `true` once the shop has said yes to it. The site does not start while one of them is still `false`. `privacyUrl` has to be the address of the shop's privacy page. Take discount codes out of the file, because anyone can read it. You add them in the console later.

**Check.** Run `node sites/core/tools/check-static.mjs sites/<site>`. It ends with `PASS`.

### 2. The payment account

1. At stripe.com, open an account in the shop's name. Fill in the business details and the bank account. Under Settings, Public details, choose the name customers see on their card statement.
2. Switch to the test side (Stripe calls it test mode or a sandbox). Stay there until step 12.
3. Under Settings, Payment method domains, add the site's address. Apple Pay and Google Pay only show up on addresses that are in this list.

**Check.** Under Developers, API keys there are two keys. On the test side they start with `pk_test_` and `sk_test_`. Leave the page open. You need it in step 6.

### 3. The database

1. At supabase.com, make a new project for this shop only. Pick the region nearest to the shop. Let the page make the database password, and keep it in your password manager. Nothing here uses it.
2. Open the SQL Editor. Paste all of `sites/core/server/schema.sql` and press Run.
3. In a new query, paste this and press Run. It makes two long random secrets inside the database, so that nobody has to type or see them here.

```sql
do $$
declare
  app_password text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  cron_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  execute format('alter role core_app with password %L', app_password);
  perform vault.create_secret(app_password, 'core_app password');
  perform vault.create_secret(cron_secret, 'core cron secret');
end
$$;
```

**Check.** Both runs end with "Success". Under Integrations, Vault there are two secrets, `core_app password` and `core cron secret`.

**Never do this:** under Settings, API there is a list called "Exposed schemas". Do not add `core` to it. That list decides what anybody on the internet can ask for.

### 4. The shop and its owner

1. Run this with the owner's own email and name. The email is the one the owner will sign in with.

   `node sites/core/tools/seed-sql.mjs sites/<site> --email <owner's email> --name "<owner's name>"`

2. It says where it wrote a file. Open that file, copy all of it into the SQL Editor and press Run. Then delete the file. It has your email address in it, and git is told to ignore it.

**Check.** The result shows one line with the shop's id, `1` under `owners`, and how many things are counted. Under Storage there are two buckets, `core-private` and `core-public`. Only the second one is marked public.

### 5. The mail service

1. At resend.com, open an account in the shop's name.
2. Under Domains, add the site's domain. The page shows a few records. Enter them where the domain was bought.
3. Under API Keys, make a key that may only send, and only from this domain.

**Check.** The domain says "Verified". That can take an hour.

For texts, open an account at twilio.com and get a number. In the United States a business has to register before it may send texts, and that takes days, so start early or leave texts out. You can add them at any time.

### 6. The secrets

In the Supabase project open Edge Functions, Secrets, and add these one by one. The names have to be exactly these.

| name | what goes in |
|---|---|
| `CORE_SHOP_ID` | the `id` in `shop.js` |
| `CORE_SITE_URL` | the site's address, like `https://shop.com` |
| `CORE_ALLOWED_ORIGINS` | every address the site opens at, with a comma between them and nothing after the name: `https://shop.com,https://www.shop.com` |
| `CORE_DB_URL` | see below |
| `CORE_LINK_KEY` | 40 random letters and digits, made by your password manager |
| `CORE_CRON_SECRET` | the secret `core cron secret` from Integrations, Vault |
| `STRIPE_PUBLISHABLE_KEY` | the `pk_test_` key |
| `STRIPE_SECRET_KEY` | the `sk_test_` key |
| `STRIPE_WEBHOOK_SECRET` | comes in step 8. Until then put `whsec_` and 20 letters, so that the server can start |
| `RESEND_API_KEY` | the key from step 5 |
| `MAIL_FROM` | the sender customers see: `Shop Name <hello@shop.com>` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | only when you send texts. `TWILIO_FROM` is the number with `+1` in front |

**The database address.** Press Connect at the top of the project and choose "Transaction pooler". Copy the address. It has port `6543`. Change two things in it: the name `postgres.` in front of the project's letters becomes `core_app.`, and in place of the password goes the secret `core_app password` from Integrations, Vault. It then looks like `postgresql://core_app.PROJECT:PASSWORD@...:6543/postgres`.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are there by themselves. They are only used for photos.

**Check.** Read down the list once more and compare every name. A name with a typo counts as missing.

### 7. The server

Run these three lines. The first makes a folder with the three functions and this shop's facts. The second opens a page where you sign in to Supabase. In the third, the project's letters are the ones in the address of its dashboard.

```
bash sites/core/tools/package.sh --server sites/<site> <a new folder>
npx supabase login
npx supabase functions deploy --use-api --workdir <the new folder> --project-ref <the project's letters>
```

Do this again whenever `shop.js` changes.

**Check.** Under Edge Functions there are three: `api`, `stripe-webhook` and `cron`. For each one the setting "Verify JWT" is off. It has to be: customers and Stripe have no Supabase account, and the core checks everybody itself.

### 8. What Stripe reports back

This is how a payment is counted even when the customer's phone dies right after paying.

1. On the test side of Stripe open Developers, Webhooks, and add an endpoint (a "destination").
2. The address is `https://PROJECT.supabase.co/functions/v1/stripe-webhook`, with the project's letters in place of `PROJECT`.
3. The API version has to be `2026-12-16.endive`.
4. Choose exactly these events:

   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `payment_intent.amount_capturable_updated`
   - `payment_intent.canceled`
   - `setup_intent.succeeded`
   - `charge.refunded`
   - `charge.dispute.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`

5. Copy the signing secret (it starts with `whsec_`) into `STRIPE_WEBHOOK_SECRET` in Supabase.

**Check.** After the first test payment in step 11, this page in Stripe shows the deliveries, and each one says `200`.

### 9. The clock

Every minute something has to look at what is due: reminders, balances, plans, unpaid bookings. The database does that. In the SQL Editor paste this, put the project's letters in place of `PROJECT`, and press Run. The secret is read from the vault each time. It is not written in the job.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('core-every-minute', '* * * * *', $job$
  select net.http_post(
    url := 'https://PROJECT.supabase.co/functions/v1/cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'core cron secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 50000
  );
$job$);
```

**Check.** Wait two minutes, then run this. The newest lines say `200` and `"ok":true`.

```sql
select status_code, content, created from net._http_response order by id desc limit 3;
```

- `400`: the secret in the vault and `CORE_CRON_SECRET` are not the same.
- `500` and "This server is not set up": a secret is missing or wrong. Under Edge Functions, `cron`, Logs there is a line that names which one. It never shows a value.
- `404`: the letters of the project are wrong, or step 7 is not done.

Then run this once. It asks whether the shop's own database user can reach anything it should not. All four answers have to be `false`. If one is not, send the result to whoever looks after the code before you go on.

```sql
select has_schema_privilege('core_app', 'vault', 'usage') as vault, has_schema_privilege('core_app', 'net', 'usage') as net,
  has_schema_privilege('core_app', 'cron', 'usage') as cron, has_schema_privilege('core_app', 'public', 'usage') as public;
```

### 10. The site

1. Make a small file outside this project, called `live.json`. Both values are public.

   `{ "api": "https://PROJECT.supabase.co/functions/v1/api", "stripeKey": "pk_test_..." }`

2. Run `bash sites/core/tools/package.sh sites/<site> <a new folder> --live <path to live.json>`

   This is what switches the site from the device to the server. It adds `live` to the copy of `shop.js` in the new folder. The project itself never has it.

3. Put the new folder online where the site is hosted.

Search engines are still told to stay away. That stays so until step 12.

**Check.** Open the site. The demo line is gone, and free times show up. Open `/owner.html`, sign in with the owner's email, and type the code that arrives. If no code comes, look at Resend under Logs.

### 11. Try everything with test cards

Stripe's test cards work on the test side only. The date is any month in the future, and the code any three digits.

| card | what happens |
|---|---|
| `4242 4242 4242 4242` | pays, now and later |
| `4000 0000 0000 0002` | is declined. The page says so and lets you try another card |
| `4000 0000 0000 0341` | is accepted now and declined later: for a balance, a no-show fee or the next month of a plan |
| `4000 0027 6000 3184` | asks for the bank's approval, every time |

Go through this list with the console open next to it:

1. Book with the first card. The booking shows up in the console, and the confirmation arrives.
2. Book again, pay, and close the page before it says it is done. Within a minute the booking is confirmed anyway.
3. Try the declined card. Nothing is booked, and the time is free again after ten minutes.
4. Cancel a booking from the link in the email, once in time and once late. Each time the amount is the one the page showed before you pressed the button.
5. Mark a visit as a no-show, and check the fee.
6. Give a refund in the console, and look at it in Stripe.
7. If you sell them: buy a gift card and spend part of it. Buy a pack. Start a plan.
8. Order something for pickup, if you take orders.
9. Look at the console's page about what is connected. Payments, email and the clock say they work.

**Check.** Every payment in Stripe is in the console with the same amount, and the other way round.

### 12. Real money

1. Remove the test bookings. Their cards and customers do not exist on the real side. This empties everything except the shop's settings, its staff and its stock list. **It can not be undone. Only do this before the first real customer.**

```sql
do $$
declare
  t text;
begin
  for t in
    select relname from pg_class
    where relnamespace = 'core'::regnamespace and relkind = 'r' and relname not in ('shops', 'staff', 'stock')
  loop
    execute format('truncate table core.%I', t);
  end loop;
end
$$;
```

2. In Stripe, switch to the real side. Do step 8 once more there: the real side has its own webhook and its own signing secret. Look at Payment method domains there too.
3. In Supabase, replace the three `STRIPE_` secrets with the real ones. The keys start with `pk_live_` and `sk_live_`.
4. In `live.json`, put the `pk_live_` key. Make the folder again as in step 10 and put it online.
5. Set the real stock numbers in the console, and add your discount codes.
6. **One real dollar.** In the console, add something called "Test" for $1 that is paid when booking or ordering. Buy it on the site with your own card. See it in the console and in Stripe, with `200` at the webhook. Refund it in the console. Then take "Test" out again. Stripe may keep its fee for the payment.
7. When you are happy and want to be found, make the folder once more with `--public` at the end of the line, and put it online. Search engines may then list the public pages. The owner's page and the pages behind emailed links stay hidden.

**Check.** The console says payments are live. The dollar is back, or on its way back, on your statement.

## What costs money

Check the current price on each of these pages before you decide. They change.

- **Supabase**, every month. There is a free plan. Look at two things before you use it for a real shop: whether it pauses a project that is quiet, and whether it makes backups. If it pauses or has no backups, take the paid plan.
- **Stripe**, a part of every payment. No monthly fee for what is used here. Ask about the fee for plans (Billing) and for a dispute.
- **Resend**, every month above a certain number of emails.
- **Twilio**, for the number every month, and for each text.
- **The domain**, every year, and the web hosting.

## Going back to demo mode

For a site that has had no real customers: put `demo: true` back in `shop.js`, make the folder again without `--live`, and put it online. Then stop the clock:

```sql
select cron.unschedule('core-every-minute');
```

For a shop with real bookings, do not do this. Customers have links, gift cards and plans that have to keep working. To take a break, close the days in the console. To stop for good, first stop every plan, settle every open booking, tell the people with gift cards, and download the lists from the console. Let the clock run until all of that is done.

## If a key leaks

A key leaked when anyone who should not have it could have seen it: a chat, an email, a screenshot, a public file. Do not wait to see whether something happens. Replace it now, then find out how it got there.

| what leaked | what to do |
|---|---|
| `STRIPE_SECRET_KEY` | In Stripe, Developers, API keys: roll the key and let the old one end now. Put the new one in Supabase. Look through the latest payments and refunds |
| `STRIPE_WEBHOOK_SECRET` | In Stripe, open the webhook and roll its secret. Put the new one in Supabase |
| `CORE_DB_URL` | Run the lines below, then put the new password into `CORE_DB_URL`. Somebody may have read the client book: ask a lawyer whether customers have to be told |
| `CORE_CRON_SECRET` | In Vault, edit `core cron secret`: 40 new letters and digits. Put the same ones in `CORE_CRON_SECRET` |
| `CORE_LINK_KEY` | Put in a new one. Links in emails that were already sent stop working, and people have to ask for a new one |
| `RESEND_API_KEY`, `TWILIO_AUTH_TOKEN` | Delete the key on that page, make a new one, put it in Supabase |
| `SUPABASE_SERVICE_ROLE_KEY`, or the database password | In Supabase, Settings: replace the API keys and reset the database password. These open everything, so treat it like `CORE_DB_URL` |
| the owner's email account | Change its password first. Then, as another owner, switch that person off in the console. That signs them out everywhere |

New password for the shop's database user:

```sql
do $$
declare
  app_password text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  execute format('alter role core_app with password %L', app_password);
  perform vault.update_secret((select id from vault.secrets where name = 'core_app password'), app_password);
end
$$;
```

If the old secret still seems to be in use after a few minutes, run the third line of step 7 again. Until `CORE_DB_URL` has the new password too, the site can not book anything, so do both in one go.

## Backups

- **The database** is copied by Supabase, on the paid plans once a day. Under Database, Backups you see the copies and can go back to one. Check that page now and then: the newest copy should be from today or yesterday.
- **Photos are not in those copies.** The ones that matter should also be kept somewhere else.
- **Payments are safe either way.** Stripe has its own books. After going back to an older copy, compare the days since then in Stripe with the console. A booking made in between is gone from the console, but its payment is still in Stripe.
- **Your own copy.** Once a month, download bookings, orders, payments and clients from the console. Those files have people's names and phone numbers in them, so keep them the way you keep the till.
- **Prices and texts** in `shop.js` are in this project. What was changed in the console is in the database.

If the only owner can not sign in any more, do step 4 again. It switches the owner back on, or adds a new one, and leaves everything else alone.

## For whoever works on the code

- `API.md` is the contract, `example/` a bare site wired to it.
- All tests: `node --test sites/core/test/*.test.mjs sites/core/server/test/*.test.mjs`. The ones for the server need `npm ci` in `sites/core/server` first, and Postgres 16 on `127.0.0.1:54329`.
- `server/test/harness-pg.mjs` runs a scenario on Postgres and a stand-in for Stripe. It is the same rig as `test/harness.mjs`.
- The functions are three thin files in `server/functions/`. All rules are in `server/http.mjs`.
