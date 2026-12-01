# Security tests

Written for the Dec 1 2026 security pass and Evelyn's sign-in. Re-run them before launch and after any change to
`server/functions/_shared/studio.ts`, `_shared/guard.ts`, `js/studio-auth.js` or the dashboard's lists.

They need Node 22+ (the server tests strip TypeScript types with `node:module`) and, for the two browser tests,
`playwright` with a Chromium (`npm i playwright && npx playwright install chromium`). Nothing here touches a real
Supabase: the server tests use a fake database and a fake Supabase Auth; the browser tests intercept every call to
`*.supabase.co` and answer them with a small fake. All emails and tokens in them are made up.

| Test | What it proves |
| --- | --- |
| `server-studio-gate.mjs` | The studio functions' door: owner-only, second step (aal2) required, a signed-out device refused, a second authenticator on the account shuts it, expired tokens never lock her out, the old key opens nothing in sign-in mode, the cron key is separate, guesses are throttled |
| `server-calendar-prefs.mjs` | The calendar feed (long token, constant-time compare, escaped text, throttled) and the unsubscribe token (no secret, no token) |
| `signin-browser.js` | The whole sign-in screen in a real browser: first-time setup, the daily two codes, wrong codes, expired / ended / signed-out sessions, two tabs sharing one session, the old key mode, the preview, the strict policy on `checkout.html` |
| `dashboard-poisoned-names.js` | Client-typed names, emails and form answers (with script in them) are shown as text on Evelyn's dashboard, never run |

```sh
node scripts/security-tests/server-studio-gate.mjs . /tmp/gate-test
node scripts/security-tests/server-calendar-prefs.mjs . /tmp/cal-test
python3 -m http.server 8765 &            # from the lumevina folder
node scripts/security-tests/signin-browser.js http://localhost:8765 /tmp/shots
node scripts/security-tests/dashboard-poisoned-names.js "http://localhost:8765/dashboard.html?preview=v3"
```

What they can't prove: how the *real* Supabase behaves. GO-LIVE.md → *Evelyn's sign-in* lists the checks to run once
against the real project (including trying to add a second authenticator from an email-only session).
