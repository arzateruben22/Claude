# Turning on online play: a guide for the owner

Online Free Drive is built and tested on our own machine. **It is off, and nothing has been put on the internet.** This page is what you do when you are ready. No programming. If a screen looks different from what is written here, send Claude a screenshot with the keys covered.

**Never send anyone, Claude included, a key marked secret below.** Store payments stay in test mode. Nothing here touches them.

## What it costs

| When | Cloudflare | Supabase | A month |
| --- | --- | --- | --- |
| Your own two-phone test | $5 | Free | $5 |
| Sign-in emails to anyone but you: a web address of your own (Resend's free plan then sends 3,000 a month, 100 a day) | | | about $1 (about $10 a year) |
| Friends you invite, then everyone, 100 at once for 3 hours a day | $10 to $29 | $25 | $35 to $54 |
| Full (128) for 3 hours a day | $12 to $37 | $25 | $37 to $62 |
| A very bad month: 128 people driving day and night, every day | $96 to $299 | $25 | $121 to $324 |

The low number is with eight in every room, the high one with two. Cloudflare charges for each open room, however many are in it.

These come from our load test and prices found on the web on December 21, 2026. Check them on both price pages before you pay. Cloudflare has no switch that stops at a dollar limit. The limit is ours: 128 players, then "Online is full right now."

## Accounts, in this order

1. **Supabase** (supabase.com): knows who is signed in. Make a project called `oc-ultra`, region West US, **Free** plan. Move to **Pro** ($25) before you invite friends. If you already made it for the store, use the same one.
2. **Cloudflare** (cloudflare.com): runs the rooms. Make an account, open **Workers & Pages**, and choose the **Workers Paid** plan ($5). In **Notifications**, add a billing or usage alert to your email at $50.

## Set it up

1. **Tell Claude "merge online rooms into the live game".** The files must be on the branch `claude/pursuit-one` first. **Not on `main`: that branch is the Taqueria's website.** A branch is one version of the files.
2. **Supabase tables.** On GitHub open this repository, press the branch button (it says `main`) and choose `claude/pursuit-one`. Then open the folder [`top-speed-ultra/server/supabase/migrations`](../server/supabase/migrations). In Supabase open **SQL Editor**. Take the files in number order. For each: copy all of it, paste, press **Run**, and wait for "Success".
   - **Numbers may be missing.** The folder has 0001 to 0007 and then 0011. Nothing is lost. Run every file that is there.
   - Files you already ran for the store can be skipped.
3. **Connect the room server.** In Cloudflare: **Workers & Pages → Create → Import a repository**. GitHub asks which repositories Cloudflare may read. Choose **Only select repositories** and pick only this one. Then fill in:

   | Box | Paste |
   | --- | --- |
   | Name | `oc-ultra-rooms` |
   | Root directory | `top-speed-ultra/server/rooms` |
   | Build command | `npm ci --prefix ../.. && npm ci` |
   | Deploy command | `npx wrangler deploy` |
   | Build variable | `NODE_VERSION` = `24` |

   Press **Deploy**. This first try may fail or build the wrong files, because Cloudflare starts with `main`. That is harmless: online is off until step 9. Now open the Worker's **Settings → Build** and set:

   | Box | Value |
   | --- | --- |
   | Production branch | `claude/pursuit-one` |
   | Builds for other branches | off |
   | Build watch paths, include | `top-speed-ultra/server/*`, `top-speed-ultra/src/net/*`, `top-speed-ultra/src/data/*` |

   Save. Then open **Deployments**, start a new build of `claude/pursuit-one` and wait until it is green. (If there is no button for it, ask Claude for a small update to the branch: that starts one.) Write down the address. It ends in `workers.dev`.

   The watch paths matter: **every update of the room server drops everybody once**, and they join again with the same code. With them, only changes to the rooms or the roads do that, not every change to the game.
4. **Paste the settings.** In the new Worker: **Settings → Variables and Secrets → Add**. Choose type **Secret** for every one. Secrets stay when the room server is updated. Plain text ones are wiped. Three rows are filled in later. When the others are in, press **Deploy**: without it nothing is saved.

   | Name | What to paste | Where it is |
   | --- | --- | --- |
   | `SUPABASE_URL` | Project URL | Supabase → Project Settings → API |
   | `SUPABASE_ANON_KEY` | the key named **anon**, or in newer projects **publishable** (starts with `sb_publishable_`) | same page, API Keys |
   | `SUPABASE_SERVICE_KEY` | the key named **service_role**, or in newer projects **secret** (starts with `sb_secret_`). **Never show it to anyone** | same page, API Keys |
   | `ALLOWED_ORIGINS` | the test page's address, such as `https://example.com`, no slash at the end | **later**, from Claude in step 5 |
   | `ONLINE_COUNTS_KEY` | a password of 24 characters or more that you make up. **Secret** | your password manager |
   | `DRIVE_OWNER_ACCOUNTS` | your two player IDs, with a comma between them | **later**, step 7 |
   | `ONLINE_ACCESS` | who may play: `off`, `owner`, `testers` or `everyone`. Not there means off | **later**, step 9 |

5. **Ask Claude for the private test page.** *It does not exist yet.* The normal game has no online button that works, on purpose. Give Claude the `workers.dev` address, the Project URL and the anon key. Those three are safe to share. When you have the page's address, add `ALLOWED_ORIGINS` (step 4) and press **Deploy**.
6. **Make the sign-in email work.** Signing in is a link sent by email. In Supabase:
   - **Authentication → URL Configuration.** **Site URL**: the test page's address. **Redirect URLs**: add the same address with `/**` behind it, such as `https://example.com/**`. Without this the link opens the wrong page.
   - **Who gets an email.** Supabase's own sender only writes to people on your Supabase team, about two emails an hour. For your own test that can be enough: invite your second address under **Organization → Team**, or wait half an hour between tries. **Before any friend joins** you need your own sender: a web address (about $10 a year) and a free account at resend.com. The steps are in [server/README.md, part 3](../server/README.md#3-sign-in-email-settings-and-a-mail-sender).
   - **No email?** Look in spam. Wait an hour: two an hour is the limit. Check that the address is on your team. Then look in **Authentication → Logs** for the reason and send Claude a screenshot of it.

## The first test: two phones

7. Open the test page on both phones and sign in with two email addresses of yours. In Supabase, **Authentication → Users** then shows two people. Copy both IDs into `DRIVE_OWNER_ACCOUNTS` (step 4) and press **Deploy**.
8. In **SQL Editor**, run this once for each ID. It says the person is an adult (use `13` for ages 13 to 17):

   ```sql
   insert into public.ultra_policy (user_id, age_band, country) values ('PASTE-THE-ID-HERE', 18, 'US')
   on conflict (user_id) do update set age_band = excluded.age_band, country = excluded.country;
   ```
9. In the Worker's settings, add `ONLINE_ACCESS` as a **Secret** with the word `owner` and press **Deploy**.
10. Phone 1: start Free Drive and open a room. It shows a six-character code. Phone 2: type the code.
11. Check these: you see each other move smoothly. One phone on Wi-Fi and one on mobile data works. Lock a phone for ten seconds, then join again with the same code. Report and Block answer. Drive for 15 minutes: note the battery, the heat and the data used (we worked out about 30 MB an hour with two cars and 120 with eight; no phone has measured it).
12. Set `ONLINE_ACCESS` back to `off`. Tell Claude what you saw.

## See how busy it is

Open `https://YOUR-ADDRESS.workers.dev/drive/counts` and type your counts key. It shows players now, today's most at once, who may play (off, owner, testers, everyone), people turned away because it was full, and the month's cost so far. It never shows who. It tells you when it is time to go bigger.

## Turn it off

Worker → **Settings → Variables and Secrets** → `ONLINE_ACCESS` → type `off` → **Deploy**. Everyone online goes back to solo and keeps driving. Do this first if anything looks wrong, then ask.

**It stays off.** It is a Secret, so an update of the room server does not touch it. Keep it a Secret: a plain text one is lost at the next update, which also means off. The counts page shows which step is on. Cloudflare hides the value of a Secret, so look there. Cancelling the paid plans stops the monthly bills.

One player only: in Supabase **Table Editor → room_bans**, add a row with their ID, `kind` = `ban`, and `until` empty for good or a date. They are out of a running room within about three minutes.

If Supabase stops answering, people already driving go on for a quarter of an hour, then return to solo. Nobody new gets in meanwhile.

## Let more people in

First your own email sender (step 6) and Supabase **Pro**. Then the same place, the same setting: `owner` (you), then `testers` (add each friend's ID to the `room_testers` table in Supabase, and run the SQL from step 8 for them), then `everyone`.

**Before `everyone`, two things are missing.** The game needs an age question that fills in step 8 by itself: today a player without that row is refused. And somebody has to read `room_reports` every day.

## Raise the limit

Only when the counts page says so. Tell Claude first: the bigger size gets tested again. Then change `ONLINE_CAP`:

| From → to | A month, full 3 hours a day | A month, full day and night |
| --- | --- | --- |
| `128` → `300` | $52 to $112 | $246 to $721 |
| `300` → `1000` | $115 to $314 | $744 to $2,335 |

Pick a quiet hour: any change of settings drops everybody once, and they join again with the same code. `ONLINE_CAP` is a plain setting, not a Secret. **Tell Claude the new number**, so it goes into `wrangler.toml` as well. Otherwise the next update puts the old one back. Above 128, Claude first measures memory and delay on Cloudflare itself. Above 300 it needs a full test there: our own machine could not prove it. More than 1,000 needs new work, not a setting.
