# Private Free Drive test

This is offline by default. Nothing here deploys a service, adds a public sign-in flow or changes the Online button. Pursuit, chat, voice, progression and purchases stay separate.

## Local verification

Run from `top-speed-ultra/`. The database check reuses the accounts suite's disposable PGlite install. Both tests run without a Supabase project.

```sh
node --test tests/realtime-drive.mjs
npm install --prefix tests/out/r8-db --no-save @electric-sql/pglite@0.3.15
node --test server/supabase/tests/drive.mjs
```

The first command uses a fake signed-in client and clock. The SQL test exercises the actual migration against local Auth and Realtime stubs including a deliberately broad competing policy. Neither proves hosted delivery or mobile network performance.

## Owner hookup for a future private test

1. Use an isolated Supabase project with the account migrations, Realtime Broadcast from Database and private channel authorization. Disable public channels. Review and apply `supabase/migrations/0006_drive_test.sql`. Keep the Realtime schema outside the Data API, keep row security on, and allow only trusted functions to write into the reserved `oc-drive:` namespace.
2. Enroll only consenting test accounts with an eligible `ultra_policy` row, age band 13+ and social access. Provision each account's existing filtered, unique handle in admin-controlled `app_metadata.drive_handle`. Apply `safeHandle` in `src/net/driveProtocol.ts` at provisioning. It allows 3–16 ASCII letters, digits and underscores subject to the game's filter. The client cannot edit this field. Email, editable profile data and save names are never fallbacks.
3. From the private owner harness, during Free Drive with legacy proximity chat off, inject the signed-in Supabase client for that same account. The adapter uses only `rpc`, `channel` and `removeChannel`. Keep its Realtime auth synced with the current access token. Keep service credentials on the server.

```ts
await game.connectDrive({
  enabled: true,
  client,
  isCurrent: () => testEnabled && accountStillSignedIn && socialStillAllowed,
})
```

4. Check two enrolled accounts in separate browsers. Verify private subscription, late join, area changes, position updates, mutual suppression after blocking, sign-out, disconnect and expiry. Confirm a third account cannot subscribe to another account's inbox or publish to it. Test token renewal and measure message volume before expanding access.

## Limits and retention

Each authenticated account gets one opaque ticket and one active room. Each room admits nine cars. Private inboxes rotate with the room lease. Server-validated poses run at 4 Hz with three burst tokens, one pending request per sender, at most eight recipients and three seconds to expire. The server verifies account, lease, size, fields, car, coordinates, speed, acceleration and travel bounds. Clients repeat the checks. Handles and public session IDs are attached on the server. No personal account IDs, text or voice travel in the broadcast.

The slots table holds one latest in-game pose per ticket. New tickets prune rows older than one minute. Also schedule a privileged cleanup for idle periods with `delete from public.oc_drive_slots where seen < now() - interval '1 minute'`. Review the provider's own message retention before any real trial. Blocks and the latest report reason code per pair use separate private rows removed on account deletion. Set up review and retention of reports before granting public access.
