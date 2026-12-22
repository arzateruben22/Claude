# Turning on online play: a guide for the owner

Online Free Drive is built and tested on our own machine. **It is off, and nothing has been put on the internet.** This page is what you do when you are ready. No programming. If a screen looks different from what is written here, send Claude a screenshot with the keys covered.

**Never send anyone, Claude included, a key marked secret below.** Store payments stay in test mode. Nothing here touches them.

## What it costs

| When | Cloudflare | Supabase | A month |
| --- | --- | --- | --- |
| Your own two-phone test | $5 | Free | $5 |
| Friends you invite, then everyone, 100 at once for 3 hours a day | $10 to $29 | $25 | $35 to $54 |
| Full (128) for 3 hours a day | $12 to $37 | $25 | $37 to $62 |
| A very bad month: 128 people driving day and night, every day | $96 to $299 | $25 | $121 to $324 |

The low number is with eight in every room, the high one with two. Cloudflare charges for each open room, however many are in it.

These come from our load test and prices found on the web on December 21, 2026. Check them on both price pages before you pay. Cloudflare has no switch that stops at a dollar limit. The limit is ours: 128 players, then "Online is full right now."

## Accounts, in this order

1. **Supabase** (supabase.com): knows who is signed in. Make a project called `oc-ultra`, region West US, **Free** plan. Move to **Pro** ($25) before you invite friends. If you already made it for the store, use the same one.
2. **Cloudflare** (cloudflare.com): runs the rooms. Make an account, open **Workers & Pages**, and choose the **Workers Paid** plan ($5). In **Notifications**, add a billing or usage alert to your email at $50.

## Set it up

1. **Tell Claude "merge online rooms".** The files must be on the main branch first.
2. **Supabase tables.** Open **SQL Editor**. On GitHub, open the folder `top-speed-ultra/server/supabase/migrations`. Take the files in number order, 0001 up to 0011. For each: copy all of it, paste, press **Run**, and wait for "Success".
3. **Connect the room server.** In Cloudflare: **Workers & Pages → Create → Import a repository**. Pick the game's GitHub repository and fill in:

   | Box | Paste |
   | --- | --- |
   | Name | `oc-ultra-rooms` |
   | Root directory | `top-speed-ultra/server/rooms` |
   | Build command | `npm ci --prefix ../.. && npm ci` |
   | Deploy command | `npx wrangler deploy` |
   | Build variable | `NODE_VERSION` = `24` |

   Press **Deploy**. Write down the address it gives you. It ends in `workers.dev`. Online is still off.
4. **Paste the settings.** In the new Worker: **Settings → Variables and Secrets → Add**. Choose type **Secret** for every one. Plain text ones are wiped at the next update.

   | Name | What to paste | Where it is |
   | --- | --- | --- |
   | `SUPABASE_URL` | Project URL | Supabase → Project Settings → API |
   | `SUPABASE_ANON_KEY` | anon or publishable key | same page |
   | `SUPABASE_SERVICE_KEY` | service_role key. **Secret** | same page |
   | `ALLOWED_ORIGINS` | the test page's address, such as `https://example.com`, no slash at the end | from Claude, step 5 |
   | `ONLINE_COUNTS_KEY` | a password of 24 characters or more that you make up. **Secret** | your password manager |
   | `DRIVE_OWNER_ACCOUNTS` | your two player IDs, with a comma between them | step 6 |

5. **Ask Claude for the private test page.** *It does not exist yet.* The normal game has no online button that works, on purpose. Give Claude the `workers.dev` address, the Project URL and the anon key. Those three are safe to share.

## The first test: two phones

6. Open the test page on both phones and sign in with two email addresses of yours. In Supabase, **Authentication → Users** then shows two people. Copy both IDs into `DRIVE_OWNER_ACCOUNTS`. In **SQL Editor**, run this once for each ID. It says the person is an adult (use `13` for ages 13 to 17):

   ```sql
   insert into public.ultra_policy (user_id, age_band, country) values ('PASTE-THE-ID-HERE', 18, 'US')
   on conflict (user_id) do update set age_band = excluded.age_band, country = excluded.country;
   ```
7. In the Worker's settings, change `ONLINE_ACCESS` from `off` to `owner` and press **Deploy**.
8. Phone 1: start Free Drive and open a room. It shows a six-character code. Phone 2: type the code.
9. Check these: you see each other move smoothly. One phone on Wi-Fi and one on mobile data works. Lock a phone for ten seconds, then join again with the same code. Report and Block answer. Drive for 15 minutes: note the battery, the heat and the data used (we worked out about 30 MB an hour with two cars and 120 with eight; no phone has measured it).
10. Set `ONLINE_ACCESS` back to `off`. Tell Claude what you saw.

## See how busy it is

Open `https://YOUR-ADDRESS.workers.dev/drive/counts` and type your counts key. It shows players now, today's most at once, people turned away because it was full, and the month's cost so far. It never shows who. It tells you when it is time to go bigger.

## Turn it off

Worker → **Settings → Variables and Secrets** → set `ONLINE_ACCESS` to `off` → **Deploy**. Everyone online goes back to solo and keeps driving. Do this first if anything looks wrong, then ask. Cancelling the paid plans stops the monthly bills.

## Let more people in

Same place, same setting: `owner` (you), then `testers` (add each friend's ID to the `room_testers` table in Supabase, and run the SQL from step 6 for them), then `everyone`.

**Before `everyone`, two things are missing.** The game needs an age question that fills in step 6 by itself: today a player without that row is refused. And somebody has to read `room_reports` every day.

## Raise the limit

Only when the counts page says so. Tell Claude first: the bigger size gets tested again. Then change `ONLINE_CAP`:

| From → to | A month, full 3 hours a day | A month, full day and night |
| --- | --- | --- |
| `128` → `300` | $52 to $112 | $246 to $721 |
| `300` → `1000` | $115 to $314 | $744 to $2,335 |

Pick a quiet hour: any change of settings drops everybody once, and they join again with the same code. **Tell Claude the new number**, so it goes into `wrangler.toml` as well. Otherwise the next update puts the old one back. Above 300, Claude first has to test on Cloudflare itself: our own machine could not prove it. More than 1,000 needs new work, not a setting.
