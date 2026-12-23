# Ultra accounts · sandbox

No service is deployed. The local guest ledger remains independent. The first cloud account starts with a server-owned wallet. Store receipts, local gems, entitlements, authentication state and payment approvals stay out of gameplay backups. Existing Stripe purchases, serial numbers and balances keep their original storage.

## Owner setup for a sandbox project

Apply the SQL migrations in numeric order. Use the existing Supabase Auth and allowed-origin settings described in `server/README.md`. The wallet verifies the bearer token with Auth on every POST. Configure the Apple sandbox trust root for signed purchases. Keep the service-role secret and certificate configuration in Edge Function settings. Run `npm run store:sync`, inspect changes in `functions/_shared`, then run `npm run store:check` before packaging the Edge Functions. The server ships its own checked copies of wallet rules, settings version and catalog.

| Setting | Behavior |
| --- | --- |
| `ULTRA_CHECKOUT` | Exactly `sandbox` permits test purchases. An unset value or any other value closes checkout. |
| `ULTRA_GARAGE`, `ULTRA_WARDROBE` | Set each to `1` only after its corresponding game feature ships. Both must be present to sell or open cases, including Starter. |
| `ULTRA_CREW` | Set to `1` only when Crew Arrival is installed. |
| `ULTRA_OFF` | Comma-separated emergency switches from `checkout,cases,pass,projects,rewards,social`. |

Provision `public.ultra_policy` in trusted database administration using a verified account UUID, an age band of 0 for unknown, 1 for under 13, 13 for ages 13–17 or 18 for adults, and a verified uppercase storefront country. Store no birth date. Per-account `disabled` names combine with the emergency switches. Missing eligibility blocks purchases. Never derive these fields from user-editable profile metadata. US only for products and paid cases. Paid cases require an adult. Minor purchases require a guardian acknowledgement. Club requires explicit renewal consent. A real release needs its own age and guardian review.

## Data and authority

`ultra-wallet` accepts authenticated POSTs. `read` returns ledger and effective policy. `submit` accepts a command, unique request ID and expected revision. Trusted code computes the next ledger, then `ultra_apply` locks by account and checks the revision again. The journal, source consumption, provider record and ledger update commit together. A stale device must read and confirm again. Retrying a committed key returns current state with the original receipt in history. In particular a failed connection during a reveal cannot buy another draw.

Signed-in players keep earning on the device, even when viewing their separate cloud wallet. They can switch wallets without copying balances. A future cloud gameplay reporter must independently verify a completed activity and insert one row into `ultra_activity` via a trusted service worker. Its user ID, exact event key, objective and Pacific date must match. The public client can only reference this row. The service cannot turn an uploaded save, mileage total or arbitrary event into gems. No trusted gameplay reporter is deployed. Until connected, online activity awards remain unavailable and the offline test wallet continues to run its own game hooks.

For device tests, `authorize` checks the product and consent and records a 15-minute approval. It grants nothing. If StoreKit reports Ask to Buy or another deferred decision, `pending` extends that user's unused approval once, up to seven days from the original review. `apple` accepts a signed sandbox transaction and optional approval ID. The verifier checks the app, account, product, environment and signed price. The database matches purchase time to the prior approval. A delayed delivery or notification can recover the approval by account and product if the device lost its ID. A renewal follows its original consent even if an earlier period was refunded. Region and purchase switches apply when authorizing a new sale. Closing checkout never blocks a verified charge against valid prior approval. The management link remains authoritative for Apple renewal intent. A background notification cannot claim daily sign-in gems.

A provider refund arriving first blocks a later grant. Reversal removes only attributable unspent amounts and owned rewards. Opened starter rewards, possibly spent proceeds and overlapping subscription periods enter `state.refunds` with status `review`. Reconcile those against provider receipts and the append-only journal before making any manual correction. A signed charge without a matching approval, a price mismatch or a conflicting delivery goes into `state.held` and `ultra_apple_receipts.review_reason`. The device can finish it without granting an unverified entitlement. Review the provider transaction, matching consent and journal before a correction or refund. A held ID cannot pay again. Permanent unsupported notifications and deleted accounts receive HTTP 200. Verification, network and database outages receive HTTP 503.

`save` and `load` use independent revisions. Only the profile, progress and settings game objects are accepted, up to 192 KiB. These client snapshots are untrusted for competition, ownership and rewards. RLS permits a signed-in player to read their own save and wallet. Every mutation requires the server.

## Account deletion

An authenticated `delete` request requires explicit confirmation. The function resolves the user from the bearer token. Apple-linked accounts must reauthenticate, prove the same subject with a fresh code and nonce, and revoke the resulting Apple token before deletion. A failed exchange or revocation leaves the account intact. The Auth deletion cascades to user-specific saves, billing records, wallet data, policy and opt-in metrics. Apple subscription cancellation remains a separate step in subscription management.

Keep `OC_APPLE_IOS_SECRET` in server secrets for the native Apple developer JWT. For web revocation, set `OC_APPLE_WEB_ID` to the Services ID, `OC_APPLE_WEB_SECRET` to its developer JWT and `OC_APPLE_WEB_REDIRECT` to the exact registered HTTPS return URL, with no query. Use the matching public Services ID in `VITE_OC_APPLE_WEB_ID`. Only the Services ID belongs in the client. Rotate expiring credentials, and never persist Apple access or refresh tokens from this exchange.

## Local verification

From `top-speed-ultra/` with Node 24, install the disposable test dependency under the ignored output directory.

```sh
npm install --prefix tests/out/r8-db --no-save --ignore-scripts @electric-sql/pglite@0.3.15
node server/supabase/tests/ultra-accounts.mjs
```

The suite runs migrations 0001 through 0003 twice in an in-memory Postgres instance, exercises the Edge handler through local Auth, REST and signed-receipt fixtures, and checks database permissions. Apple certificate validation, live Supabase behavior and native device approval flows require separate verification.

## Optional sandbox client and analytics

The browser stays offline with no configuration. For an isolated test project, use its public Supabase URL and publishable browser key in the existing Vite variables and set `VITE_OC_CLOUD_SANDBOX=true`. Leave `VITE_PAYMENTS_LIVE` unset. Set the allowed origins for the game and Capacitor, enable Apple with the correct bundle and service identifiers, enable email sign-in, and allow the HTTPS game callback with `?ocu_auth=return`. Use the same browser tab for PKCE. Native sign-in exchanges a nonce-bound Apple ID token. Credentials are never read from the game save.

Open Profile → Account & saves. Check the remote revision before saving or restoring. Backups are explicit and cover the driving profile, progress and game settings only. Verify account and consent before uploading a shared device's progress. The local wallet is never uploaded. Restore uses a journal on the next launch, leaving a local backup and preserving purchases. Sign-out returns to the original offline partition. An unavailable server cannot create unsigned entitlements. The legacy test store stays separate. A connected web account can use its gem balance but cannot submit a client-side cash payment.

After migration 0004, use the service role to read `ultra_retention` and `ultra_funnel`. Day zero is the first opted-in Pacific day. The denominator is players in the cohort. Divide returned by players for each mature day, ignoring nulls. Do not use telemetry to grant a reward, prove a purchase or establish revenue. Participation is device-selectable per account. Account deletion cascades through measurement rows. Set the retention schedule and complete the privacy review before inviting anyone.


## Paid cases are 13+ (2026-12-21)

Migration `0007_cases_13.sql` replaces `ultra_authorize`: the starter pack (it holds a case) no longer needs the adult band. Bands 0 and 1 are still refused, ages 13–17 still need the parent-or-guardian yes (`p_parent`, and `parentApproved` on a gem-spent case in `ultra-wallet`), the US-only check and the `cases` switch (Belgium) are unchanged. Run it after 0006. `tests/cases-13.mjs` checks the handler and that only the one line changed; on 2026-12-21 all seven migrations were also run twice on a throwaway local Postgres 16 and `ultra_authorize('starter')` approved a 13–17 account with the parent yes and an adult, and refused 13–17 without it, under 13, unknown age and both `cases`-off accounts.

## Gems found on the road (2026-12-21)

Pursuit's Autopilot lays a line of gems on the road, and a very rare ride of the loop track pays gems too (`owner-refs/briefs/pursuit-drops-2026-12-21.md`). Their limits are in the ledger rules both sides share (`FOUND` in `src/ultra/rules.ts`, copied by `npm run store:sync`): at most 15 a Pacific day on the road and one ride of at most 40, by the server's own clock. One claim is one receipt, "Found on the road" or "Found on the loop track", written once when the run or ride ends.

`ultra-wallet` accepts the action `{type:'found', from:'road'|'ride', gems, id, revision}`. As with every other activity it takes nothing on the phone's word: migration `0012_found_gems.sql` adds `road` and `ride` to `ultra_activity` with the number of gems (`units`), and `ultra_apply` needs a reporter's row with the same key, kind, number and Pacific day, used once. A find past the day's limit uses its row up without paying, so it can't be claimed tomorrow. No trusted reporter is deployed, so an online wallet takes no finds yet: driving earns into the device's own test wallet, as every other activity does (`src/ultra/cloud.ts` localGoal), and a live build shows silver ones that pay in-game cash. Before going live with this, the reporter must check a run (its length, heat and distance) before it writes the row.

Run 0012 after 0011 (0008 and 0009 belong to the Founder Edition and Ultra graphics, 0011 to the online rooms). `node --experimental-strip-types --no-warnings tests/pursuit-gems.mjs` checks the rule, the two-tab and closed-page cases, the handler and, where Postgres 16 is installed, the migration on a throwaway database.
