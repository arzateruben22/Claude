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
- The client's page has a button that opens it as one of them, the one with the most to show. `sampleRegular` in `shop.js` can name another by email, and `core.parts.account(el, { sample: false })` leaves the button out. On a real shop the operation is refused.
- The console opens with the demo code in `shop.js`.

A demo needs no accounts and costs nothing. A site with `preview: true` is a real business that has not confirmed all its facts yet. It works the same way. Neither can go live by accident: the tools below refuse a demo, and for a preview they say what the shop still has to confirm.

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

**Who does what.** Where a step says **run**, a line is typed into a terminal: a window where a computer takes typed commands. If you have never used one, leave those lines to whoever built your site, and do the rest yourself. All other steps are clicks on a web page.

For the person at the terminal:

- You need this repository, Node 22 and `bash`. A Mac and Linux have `bash`. On Windows use Git Bash or WSL. Start in the top folder of the repository.
- Put your own words in place of everything between `<` and `>`, the two signs included. `sites/<site>` is the folder of the site, like `sites/md-cleaning`. For the site at the top of the repository write a single dot instead: `.`
- "A new folder" is one outside the repository that does not exist yet, like `~/shop-website-1`. Keep the old ones: they are your way back.
- `PROJECT` is the row of 20 letters in the address of your Supabase dashboard. It is not a secret.

**What was tried, and what was not.** The commands of this project and every piece of SQL here are run by its own tests, against stand-ins. The pages of Stripe, Supabase and Resend and the `supabase` command could not be tried where this was written. Their menus also get renamed now and then, so look for the nearest name. That is why every step ends with a check that would show a mistake.

Do the steps in order. If a check fails, stop there.

## Going live

### 1. Finish shop.js

1. Go through the site with the shop and get a yes to the prices, the hours, what a customer agrees to, and the way cards are used. In `shop.js`, `confirm` lists what is open. Each one becomes `true` when the shop has said yes, and not before.
2. Fill in what is still `null`: hours, phone, address, the cancellation rule. The hours also have to stand on the page. Take `sample` out: it only held stand-ins.
3. Set `demo` and `preview` to `false`. From here on the site is not a demo and not a preview any more.
4. `privacyUrl` has to be the https address of the shop's privacy page.
5. Take discount codes out of the file, because anyone can read it. You add them in the console later.
6. Take the lines that say demo or preview out of the pages.

**Check.** Run `bash sites/core/tools/package.sh --check sites/<site>`. It ends with "Ready to go live". If not, it lists what is missing, one line for each. A `NOTE` does not stop you, but look at each one: it names what is still empty in `shop.js`, and the pages that still say demo or preview. Without hours nobody can pick a time. The command changes nothing.

### 2. The payment account

1. At stripe.com, open an account in the shop's name. Fill in the business details and the bank account. Under Settings, Public details, choose the name customers see on their card statement.
2. Switch to the test side (Stripe calls it test mode or a sandbox). Stay there until step 12.
3. Under Settings, Payment method domains, add the site's address, and the one with `www.` too if the site opens at both. Apple Pay and Google Pay only show up on addresses that are in this list.

**Check.** The domains page says the address is enabled, for Apple Pay too. If it asks for a file on your site first, do step 10 and come back. Under Developers, API keys there are two keys. On the test side they start with `pk_test_` and `sk_test_`. Leave the page open. You need it in step 6.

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

   The first of them is the password of `core_app`. That is the only user the shop's server signs in to the database as, and it can reach the shop's own tables and nothing else. Until this has run, `core_app` has no password and nobody can sign in with it.

4. Under Database, Settings, SSL Configuration, press "Download certificate" and keep the file for step 6. Switch on "Enforce SSL on incoming connections" there.

**Check.** Both runs end with "Success". Under Integrations, Vault there are two secrets, `core_app password` and `core cron secret`. Whether the password works shows in step 7.

**Never do this:** under Settings, API (or Data API) there is a list called "Exposed schemas". **Do not add `core` to it, not now and not later, whoever asks.** That list decides what anybody on the internet can ask the database for. Look now: `core` is not on it. Step 9 has a second check.

### 4. The shop and its owner

1. Run this with the owner's own email and name. The email is the one the owner will sign in with.

   `node sites/core/tools/seed-sql.mjs sites/<site> --email <owner's email> --name "<owner's name>"`

2. It says where it wrote a file. (If it says that the shop is still a preview, go back to step 1.) Open that file, copy all of it into the SQL Editor and press Run. Then delete the file. It has your email address in it, and git is told to ignore it.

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
| `CORE_DB_CA` | see below. The shop also works without it, but then the server does not check that it is talking to your database |
| `CORE_LINK_KEY` | 40 random letters and digits, made by your password manager |
| `CORE_CRON_SECRET` | the secret `core cron secret` from Integrations, Vault |
| `STRIPE_PUBLISHABLE_KEY` | the `pk_test_` key |
| `STRIPE_SECRET_KEY` | the `sk_test_` key |
| `STRIPE_WEBHOOK_SECRET` | comes in step 8. Until then put `whsec_` and 20 letters, so that the server can start |
| `RESEND_API_KEY` | the key from step 5 |
| `MAIL_FROM` | the sender customers see: `Shop Name <hello@shop.com>` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | only when you send texts. `TWILIO_FROM` is the number with `+1` in front |

**The database address.** Press Connect at the top of the project and choose "Transaction pooler". Copy the address. It has port `6543`. Change two things in it: the name `postgres.` in front of the project's letters becomes `core_app.`, and in place of the password goes the secret `core_app password` from Integrations, Vault. It then looks like `postgresql://core_app.PROJECT:PASSWORD@...:6543/postgres`.

**The database's certificate.** Open the file from step 3 with a plain text editor (Notepad, or TextEdit), copy all of it, the lines with `BEGIN CERTIFICATE` and `END CERTIFICATE` too, and paste it as `CORE_DB_CA`. It is not a secret. With it the server makes sure that it talks to your database and to nobody in between. Without it the line is still encrypted, but somebody who sits in between could read everything, and the log says once that it is missing.

**What is there by itself.** `SUPABASE_URL` and a key for the photos: `SUPABASE_SECRET_KEYS` (or `SUPABASE_SECRET_KEY`) in newer projects, `SUPABASE_SERVICE_ROLE_KEY` in older ones. Any of them will do. You can not add or change names that start with `SUPABASE_`, and you do not have to.

**Check.** Read down the list once more and compare every name. A name with a typo counts as missing. The real check comes with the next step.

### 7. The server

Run these three lines. The first makes a folder with the three functions and this shop's facts. The second opens a page where you sign in to Supabase. In the third, the project's letters are the ones in the address of its dashboard.

```
bash sites/core/tools/package.sh --server sites/<site> <a new folder>
npx supabase login
npx supabase functions deploy --use-api --workdir <the new folder> --project-ref <the project's letters>
```

Do this again whenever `shop.js` changes.

**Check, on the page.** Under Edge Functions there are three: `api`, `stripe-webhook` and `cron`. For each one the setting "Verify JWT" is off. It has to be: customers and Stripe have no Supabase account, and the core checks everybody itself.

**Check, by asking it.** Run this, with the project's letters and the `id` from `shop.js`:

```
curl -s https://PROJECT.supabase.co/functions/v1/api -H 'content-type: application/json' -d '{"op":"queue.get","shop":"<id>"}'
```

The answer starts with `{"ok":true`. Then the settings are complete, and `core_app` got into the database with its password. Anything else says what is wrong:

| answer | what it means |
|---|---|
| `This server is not set up.` | A secret from step 6 is missing or wrong. Under Edge Functions, `api`, Logs a line names which one. It never shows a value |
| `Something went wrong on our side` | Look in the same log. `28P01`: the password in `CORE_DB_URL` is not the one in the vault. A word about a `certificate`: `CORE_DB_CA` is not this project's file, so download it again. `this shop file is ...`: step 1 or `CORE_SHOP_ID` |
| `That shop is not here.` | The `id` in the line is not `CORE_SHOP_ID` |
| something about a missing authorization header or JWT | "Verify JWT" is on. Switch it off for all three |
| `Function not found` | The letters are wrong, or the third line did not finish |

In that log there is no line that says `CORE_DB_CA is not set`. If there is one, go back to step 6.

### 8. What Stripe reports back

This is how a payment is counted even when the customer's phone dies right after paying.

1. On the test side of Stripe open Developers, Webhooks, and add an endpoint (a "destination").
2. The address is `https://PROJECT.supabase.co/functions/v1/stripe-webhook`, with the project's letters in place of `PROJECT`.
3. The API version has to be `2026-12-16.endive`.
4. Choose exactly these events. They are the ones the server reads. Any other is answered and does nothing.

   - `payment_intent.succeeded`
   - `payment_intent.payment_failed`
   - `payment_intent.amount_capturable_updated`
   - `payment_intent.canceled`
   - `setup_intent.succeeded`
   - `charge.refunded`
   - `charge.dispute.created`
   - `refund.updated`
   - `refund.failed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `invoice_payment.paid`

5. Copy the signing secret (it starts with `whsec_`) into `STRIPE_WEBHOOK_SECRET` in Supabase.

**Check.** The page of the endpoint shows the version `2026-12-16.endive` and 14 events. If it shows another version, make the endpoint again: the version can not be changed later. After the first test payment in step 11 the same page shows the deliveries, and each one says `200`. A `400` means that the signing secret in Supabase is not this endpoint's.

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

Then run this once. The first four ask whether the shop's own database user can reach anything it should not. The last two ask whether a visitor could get at the shop's tables through Supabase's own door. All six answers have to be `false`. If one is not, send the result to whoever looks after the code before you go on.

```sql
select has_schema_privilege('core_app', 'vault', 'usage') as vault, has_schema_privilege('core_app', 'net', 'usage') as net,
  has_schema_privilege('core_app', 'cron', 'usage') as cron, has_schema_privilege('core_app', 'public', 'usage') as public,
  has_schema_privilege('anon', 'core', 'usage') as visitor, has_schema_privilege('authenticated', 'core', 'usage') as signed_in;
```

### 10. The site

1. Make a small file outside this project, called `live.json`. Both values are public.

   `{ "api": "https://PROJECT.supabase.co/functions/v1/api", "stripeKey": "pk_test_..." }`

2. Run `bash sites/core/tools/package.sh sites/<site> <a new folder> --live <path to live.json>`

   This is what switches the site from the device to the server. It adds `live` to the copy of `shop.js` in the new folder. The project itself never has it.

3. Put the new folder online where the site is hosted.

Search engines are still told to stay away. That stays so until step 12.

**Check.** Open the site. No page says demo or preview any more, and free times show up. Open `/owner.html`, sign in with the owner's email, and type the code that arrives. If no code comes, look at Resend under Logs. If the site says that it could not reach the shop, its address is not in `CORE_ALLOWED_ORIGINS` exactly as the browser shows it.

### 11. Try everything with test cards

Stripe's test cards work on the test side only. The date is any month in the future, and the code any three digits. **The numbers below are the ones we know. Stripe keeps the list at docs.stripe.com/testing: compare them there before you start.**

| card | what happens |
|---|---|
| `4242 4242 4242 4242` | pays, now and later |
| `4000 0000 0000 0002` | is declined. The page says so and lets you try another card |
| `4000 0000 0000 9995` | is declined: not enough money on it |
| `4000 0000 0000 0341` | can be saved, and is declined later: for a balance, a no-show fee or the next bill of a plan |
| `4000 0025 0000 3155` | asks for the bank's approval once, and pays later without asking |
| `4000 0027 6000 3184` | asks for the bank's approval, every time |
| `4000 0000 0000 0259` | pays, and the customer disputes it right after |

**The everyday things.** Go through this list with the console open next to it:

1. Book with the first card. The booking shows up in the console, and the confirmation arrives.
2. Book again, pay, and close the page before it says it is done. Within a minute the booking is confirmed anyway.
3. Try the declined card. Nothing is booked, and the time is free again after ten minutes.
4. Cancel a booking from the link in the email, once in time and once late. Each time the amount is the one the page showed before you pressed the button.
5. Mark a visit as a no-show, and check the fee.
6. Give a refund in the console, and look at it in Stripe.
7. If you sell them: buy a gift card and spend part of it. Buy a pack. Start a plan.
8. Order something for pickup, if you take orders.
9. Put a photo in the client book and open it again. If the console says that there is no place for photos, neither of the keys at the end of step 6 is there.
10. Look at the console's page about what is connected. Payments, email and the clock say they work.
11. Open the payment step on an iPhone, in Safari, with a card in its Wallet. The Apple Pay button is there. If not, look at step 2, point 3. On the test side the card is not charged.

**What only Stripe itself can prove.** This project was tested against a stand-in for Stripe. These cases depend on how Stripe behaves, so each one has to be seen once. Skip what the shop does not sell or use.

| do this | and see this |
|---|---|
| **A part of a held amount.** Book with a hold, then charge a fee that is smaller than the hold | In Stripe the payment shows the fee as captured, and the rest as released |
| **Refunds of that part.** Refund half of the fee in the console, and the other half on Stripe's own page | A minute later the console shows both. Together they are the fee, not the hold. A third refund is refused |
| **A plan that is not paid the first time.** Start a plan with the card that ends in 3184, and refuse at the bank's page. Close the site and wait half an hour | In Stripe the subscription has ended and nothing was paid. The console shows no plan |
| **A renewal.** Add a plan that is billed every week in the console, and buy it with 4242. Look again after a week. Start this one first | There is a second bill, paid. The visits of the plan are full again, once, not twice |
| **A renewal that fails.** On the customer's account page, change that plan's card to the one that ends in 0341, and wait for the next bill | The customer gets an email with a link, and the console lists the plan as past due. With a good card it is paid at once |
| **The bank's approval.** Pay a deposit with 3184. Approve once, refuse once | Approved: booked. Refused: not booked, and the page offers another try |
| **The bank's approval with nobody there.** Charge a no-show fee to a booking made with 3184 | The console says that it did not go through, and the customer gets a link to pay |
| **A card that is refused later.** The same with a booking made with 0341 | The same |
| **A dispute.** Buy a gift card with the card that ends in 0259 | A minute later the console shows a dispute, and the gift card can not be spent |
| **An event that comes twice.** On the webhook's page in Stripe, send an old event again | `200`, and nothing in the console changes |

**Check.** Every payment in Stripe is in the console with the same amount, and the other way round. Write down what you saw for each line of the second table. If one of them behaves in another way, do not go on to real money: send that line to whoever looks after the code.

### 12. Real money

1. Take the photos you added for the test out of the client book. Then remove the test bookings. Their cards and customers do not exist on the real side. This empties everything except the shop's settings, its staff and its stock list. **It can not be undone. Only do this before the first real customer.**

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

2. In Stripe, switch to the real side. Do step 8 once more there: the real side has its own webhook and its own signing secret, with the same version and the same events. Look at Payment method domains there too: the address has to be on the real side's list as well.
3. In Supabase, replace the three `STRIPE_` secrets with the real ones. The keys start with `pk_live_` and `sk_live_`.
4. In `live.json`, put the `pk_live_` key. Make the folder again as in step 10 and put it online.
   On the test side of Stripe, stop the test plans and switch the test endpoint off. The server does not know its secret any more, and Stripe would write to you about it.
5. Set the real stock numbers in the console, and add your discount codes. Take the weekly test plan out.
6. **One real dollar.** In the console, add something called "Test" for $1 that is paid when booking or ordering. Buy it on the site with your own card. See it in the console and in Stripe, with `200` at the webhook. Refund it in the console. Then take "Test" out again. Stripe may keep its fee for the payment.
7. When you are happy and want to be found, make the folder once more with `--public` at the end of the line, and put it online. Search engines may then list the public pages. The owner's page and the pages behind emailed links stay hidden.

**Check.** The console says payments are live, and has nothing left under what the shop still has to confirm. No page says demo, preview or test. The dollar is back, or on its way back, on your statement.

## The list, once more

Before the first real customer, somebody other than the person who did it goes down this list.

| what | how to see that it is right | step |
|---|---|---|
| The demo and the preview are off | `package.sh --check` ends with "Ready to go live" | 1 |
| `core_app` has its own password | the answer in step 7 starts with `{"ok":true` | 3, 7 |
| `core` is not in the exposed schemas | it is not on the list under Settings, API, and the six answers in step 9 are `false` | 3, 9 |
| The database shows its certificate | no log says `CORE_DB_CA is not set` | 6, 7 |
| The webhook has the right version and the 14 events, on both sides of Stripe | the endpoint's page, and `200` for every delivery | 8, 12 |
| The clock runs | the newest lines in step 9 say `200` | 9 |
| The site's address is registered for Apple Pay, on both sides of Stripe | the button shows on an iPhone | 2, 11, 12 |
| Every case in both lists of step 11 was seen once | your notes say so | 11 |
| Test bookings are gone, and one real dollar went there and back | the console and your statement | 12 |
| Somebody knows what to do when a key leaks, and how to go back | they read the two parts below | |

## What costs money

Check the current price on each of these pages before you decide. They change.

- **Supabase**, every month. There is a free plan. Look at two things before you use it for a real shop: whether it pauses a project that is quiet, and whether it makes backups. If it pauses or has no backups, take the paid plan.
- **Stripe**, a part of every payment. No monthly fee for what is used here. Ask about the fee for plans (Billing) and for a dispute.
- **Resend**, every month above a certain number of emails.
- **Twilio**, for the number every month, and for each text.
- **The domain**, every year, and the web hosting.

## Going back

**The website, to how it was before.** Put the folder from last time online again. That is why you keep them. Check: open the site, and book something with the page's own first free time, up to the payment step.

**The server, to how it was before.** Take the repository as it was at that time, and do step 7 again with it. The settings, the bookings and the money stay as they are. Check: ask it as in step 7. If `schema.sql` changed in between, ask whoever looks after the code first: the database does not go back with it.

**Stop taking bookings now, whatever the reason.** In the console, close the days and pause the orders. If the console is the trouble, take the website offline where it is hosted. Leave the server and the clock running, so that nobody who has booked is forgotten.

**The database.** See Backups below.

**Back to a demo.** Only for a site that has had no real customers: put `demo: true` back in `shop.js`, make the folder again without `--live`, and put it online. Then stop the clock:

```sql
select cron.unschedule('core-every-minute');
```

Check: the site says that it is a demo, and in step 9 no new lines come in.

For a shop with real bookings, do not do this. Customers have links, gift cards and plans that have to keep working. To stop for good, first stop every plan, settle every open booking, tell the people with gift cards, and download the lists from the console. Let the clock run until all of that is done.

## If a key leaks

A key leaked when anyone who should not have it could have seen it: a chat, an email, a screenshot, a public file. Do not wait to see whether something happens. Replace it now, then find out how it got there.

| what leaked | what to do |
|---|---|
| `STRIPE_SECRET_KEY` | In Stripe, Developers, API keys: roll the key and let the old one end now. Put the new one in Supabase. Look through the latest payments and refunds |
| `STRIPE_WEBHOOK_SECRET` | In Stripe, open the webhook and roll its secret. Put the new one in Supabase |
| `CORE_DB_URL` | Run the lines below, then put the new password into `CORE_DB_URL`. Then restart the project (Settings, General), which also throws out whoever is still connected with the old one. Somebody may have read the client book: ask a lawyer whether customers have to be told |
| `CORE_CRON_SECRET` | In Vault, edit `core cron secret`: 40 new letters and digits. Put the same ones in `CORE_CRON_SECRET` |
| `CORE_LINK_KEY` | Put in a new one, and do the third line of step 7 again. Every link in an email and every code of a gift card, a prepaid wash or a pass stops working at once, printed ones too. With its next round the clock gives each of them a new one: in step 9 the newest answers show a number above 0 behind `links.new_key`, one time. Nothing is sent by itself. In the console, send every gift card and code again, and the confirmation to everyone with a coming visit. No money and no booking is lost, and nobody is signed out |
| `RESEND_API_KEY`, `TWILIO_AUTH_TOKEN` | Delete the key on that page, make a new one, put it in Supabase |
| one of Supabase's own keys (`sb_secret_...`, `SUPABASE_SERVICE_ROLE_KEY`), or the project's database password | In Supabase, Settings: make a new secret key and delete the old one, or replace the older keys all together, and reset the database password. Do the third line of step 7 again. These open everything, so treat it like `CORE_DB_URL` |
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

**Check, every time.** Ask the server as in step 7, and look at the clock as in step 9: `{"ok":true` and `200`. For a Stripe key, make one payment and see `200` at the webhook. Then make sure that the old key is dead: it is gone from the page where it was made, or marked as expired there. A key that was only replaced here and not ended there still opens the door.

`CORE_DB_CA` and the key that starts with `pk_` are not secrets. Nothing has to be done when somebody sees them.

## Backups

- **The database** is copied by Supabase, on the paid plans once a day. Under Database, Backups you see the copies and can go back to one. Check that page now and then: the newest copy should be from today or yesterday.
- **Photos are not in those copies.** The ones that matter should also be kept somewhere else.
- **Payments are safe either way.** Stripe has its own books. After going back to an older copy, compare the days since then in Stripe with the console. A booking made in between is gone from the console, but its payment is still in Stripe.
- **Your own copy.** Once a month, download bookings, orders, payments and clients from the console. Those files have people's names and phone numbers in them, so keep them the way you keep the till.
- **Prices and texts** in `shop.js` are in this project. What was changed in the console is in the database.

If the only owner can not sign in any more, do step 4 again. It switches the owner back on, or adds a new one, and leaves everything else alone.

## For whoever works on the code

- `API.md` is the contract, `example/` a bare site wired to it.
- All tests: `node --test sites/core/test/*.test.mjs sites/core/server/test/*.test.mjs`. The ones for the server need `npm ci` in `sites/core/server` first, and Postgres 16 on `127.0.0.1:54329`: a throwaway one, in UTF-8 (`initdb -E UTF8 --locale=C.UTF-8 -A trust -U postgres`), in a folder that the user it runs as can read. Without it the tests that need it fail, and `ops-book.test.mjs` never ends.
- The owner's console and the customer parts have walks in a real browser: `node sites/core/test/console-browser.mjs` and the other files there that end in `-browser.mjs` or begin with `console-`. A piece of a walk's name after the file runs only that one. Give each run its own folder in `CORE_TEST_TMP` when two run at once.
- The sample data in `seed.js` is drawn with one row of dice for all shops. One more throw anywhere gives every demo other clients and other free times, and the showcase's pictures are out of date.
- Before you put a new version of the server online, run `server/test/deno.test.mjs` with a deno program on the path or in `CORE_DENO`: it packs the three functions and starts them the way Supabase does. Without deno it says that it was skipped.
- `server/test/harness-pg.mjs` runs a scenario on Postgres and a stand-in for Stripe. It is the same rig as `test/harness.mjs`.
- The functions are three thin files in `server/functions/`. All rules are in `server/http.mjs`.
