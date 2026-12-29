# The first big update's server and store (finished by the helper, 2026-12-29; NOT merged)

Gems, Starter, Club, Pass, paid cases, the 333 Founder Edition, accounts, cloud save. Kept as a patch because its branch (`claude/live-store-local`, 5 commits) exists only on the build machine.
Restore it after version 1 is with Apple: `git checkout -b live-store 88b964d4b && gunzip -c live-store-2026-12-29.patch.gz | git am`, then merge.

- **The helper's own results:** live-store 33/33, live-app 23/23, live-ui 8/8, store and account suites pass; `iap-v1` never had one clean full run there (32/33, then 29/33; the part that stopped passed alone). Not reviewed by the main chat. Not tried on an iPhone, with Apple or on a deployed server.
- **Merging:** conflicts in `src/store/account.ts` (keep both functions; save `ok18` and `band`) and the progress log. The mystery car must be off in a live build. `founder-200` has two checks that expect the regular car on sale. The Founder review note's $9.99 goes. Sign in with Apple comes back to the entitlements (version 1 took it out).
  Then `npm run store:sync` and `node tools/store-server-files.mjs`.
- **For the owner to decide:** the Pass season's end (it is January 11, 2027; February 8 suggested); a paid Supabase plan (backups); gems earned before signing in stay on the phone.
- **Before it ships:** a new privacy policy (accounts and a server), the age rating's paid random items, the Club's renewal rules and yearly reminder, US only, state age laws (a lawyer's look).
- **Known limit:** somebody faking reports can claim an honest day's worth (about 60 gems a day, about 40 a week, 2 cases a week, 250 once) without driving; no more than that, and never a payment, the odds or another account.
