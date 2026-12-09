// Live booking check (Dec 9 2026): books on the REAL site the way clients do, signed in and as a guest, then lets the
// time go and cleans up. Written after signed-in bookings failed for days while every test passed: those tests used a
// pretend database that doesn't enforce the real one's rules. Run it after any change to booking, sign-in or the database.
//
//   NODE_USE_ENV_PROXY=1 node server/scripts/live-booking-check.mjs     (from lumevina/; Node 22.21+; the env-proxy flag only
//   matters behind an HTTPS proxy, like the one that adds the Management API token in a Claude Code session)
//
// Needs access to the Supabase Management API (SUPABASE_ACCESS_TOKEN, or a proxy that adds it) for the setup and clean-up
// steps; the bookings themselves go through the public booking function exactly as the website sends them.
//
// What it does, each run:
//   1. makes sure a test account exists (booking-check@example.com, never a real inbox) and gives it a fresh random password
//   2. signs in as it (the website's own sign-in endpoint) and books a Lumevina Custom Facial 3–8 weeks out, then a guest
//      booking with a second test email; each must come back with Stripe's payment step and a booking token
//   3. lets both times go (the same "release" the website sends when someone closes the payment window)
//   4. deletes what the run created: the two bookings, the test contacts, their rate-limit rows. The test account's Stripe
//      customer is kept in site_settings ("booking_check_customer") and reused, so Stripe doesn't fill up with test customers
// Nothing is charged, no email goes to anyone, nothing reaches Evelyn's calendar (only confirmed bookings do).

import { randomBytes } from "node:crypto";

const REF = "jvyfpinskbcuojpbvrhu";
const SUPABASE = `https://${REF}.supabase.co`;
const ANON = "sb_publishable_G_tN1usSB5Lup8AM6eR5XA_0XsaCvyL";        // public (it's in the website's own code)
const MGMT = process.env.SUPABASE_ACCESS_TOKEN || "placeholder";   // the agent proxy swaps in the real token
const USER = "booking-check@example.com", GUEST = "booking-check-guest@example.com";
const SERVICE = "lumevina-custom-facial";

const sql = async (query) => {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST", headers: { Authorization: `Bearer ${MGMT}`, "Content-Type": "application/json" }, body: JSON.stringify({ query }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`SQL failed (${r.status}): ${JSON.stringify(j).slice(0, 300)}`);
  return j;
};
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const book = async (body, jwt) => {
  const r = await fetch(`${SUPABASE}/functions/v1/book`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${jwt || ANON}` }, body: JSON.stringify(body),
  });
  return { status: r.status, j: await r.json().catch(() => ({})) };
};

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };

const cleanup = async () => {
  // keep the test account's Stripe customer for next time, then remove every row this run made
  await sql(`insert into site_settings (key, value)
      select 'booking_check_customer', to_jsonb(stripe_customer) from contacts where email = ${q(USER)} and stripe_customer is not null
      on conflict (key) do update set value = excluded.value`);
  await sql(`delete from bookings where guest_email in (${q(USER)}, ${q(GUEST)})`);
  await sql(`delete from contacts where email in (${q(USER)}, ${q(GUEST)})`);
  await sql(`delete from request_log where key like 'book:email:booking-check%'`);
};

const pw = randomBytes(18).toString("base64url");
try {
  // 1. the test account, with a fresh password (pgcrypto's crypt is what Supabase sign-in checks against)
  await sql(`do $$ declare uid uuid; begin
    select id into uid from auth.users where email = ${q(USER)};
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', ${q(USER)}, crypt(${q(pw)}, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{"name":"Booking Check"}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, jsonb_build_object('sub', uid::text, 'email', ${q(USER)}, 'email_verified', true), 'email', uid::text, now(), now(), now());
    else
      update auth.users set encrypted_password = crypt(${q(pw)}, gen_salt('bf')), email_confirmed_at = coalesce(email_confirmed_at, now()) where id = uid;
    end if; end $$;`);
  // reuse the Stripe customer from earlier runs
  const saved = await sql(`select value #>> '{}' as c from site_settings where key = 'booking_check_customer'`);
  if (saved?.[0]?.c) await sql(`insert into contacts (email, name, source, stripe_customer) values (${q(USER)}, 'Booking Check', 'website', ${q(saved[0].c)})
      on conflict (email) do update set stripe_customer = excluded.stripe_customer`);

  // 2a. sign in like the website does
  const auth = await fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: USER, password: pw }),
  });
  const session = await auth.json().catch(() => ({}));
  ok("the test account signs in", !!session.access_token, `${auth.status} ${JSON.stringify(session).slice(0, 160)}`);

  // 2b. a time that's open: Tuesday–Friday, 3 to 8 weeks out, 10 AM to 3 PM
  const tryBook = async (label, email, name, jwt) => {
    for (let days = 21; days <= 56; days++) {
      const d = new Date(Date.now() + days * 864e5);
      if (![2, 3, 4, 5].includes(d.getDay())) continue;
      const date = d.toISOString().slice(0, 10);
      for (const start of [600, 660, 720, 780, 840, 900]) {
        const r = await book({ action: "create", date, start_min: start, services: [SERVICE], name, email, phone: "", sms_ok: false,
          consent: { signature: name, policies: true }, returnUrl: "https://lumevina.com/", embedded: false }, jwt);
        if (["slot_taken", "hours", "members_first"].includes(r.j.reason)) continue;
        return { ...r, date, start };
      }
    }
    return { status: 0, j: { reason: "no open time found" } };
  };
  const made = [];
  if (session.access_token) {
    const r = await tryBook("signed in", USER, "Booking Check", session.access_token);
    ok("a signed-in client can book (time held, payment step opens)", !!(r.j.token && (r.j.url || r.j.client_secret)), `${r.status} ${JSON.stringify(r.j).slice(0, 200)}`);
    if (r.j.token) made.push(r.j.token);
  }
  const g = await tryBook("guest", GUEST, "Booking Check Guest", null);
  ok("a guest can book (time held, payment step opens)", !!(g.j.token && (g.j.url || g.j.client_secret)), `${g.status} ${JSON.stringify(g.j).slice(0, 200)}`);
  if (g.j.token) made.push(g.j.token);

  // 3. let the times go, as the website does when the payment window is closed
  for (const token of made) await book({ action: "release", token });
  const left = await sql(`select count(*)::int n from bookings where guest_email in (${q(USER)}, ${q(GUEST)}) and status <> 'cancelled'`);
  ok("both times were let go", made.length > 0 && left?.[0]?.n === 0, JSON.stringify(left));
} catch (e) {
  fail++; console.log("FAIL the check itself broke → " + (e?.message ?? e));
} finally {
  // 4. clean up, whatever happened
  await cleanup().then(() => console.log("cleaned up the test bookings and contacts"), (e) => { fail++; console.log("FAIL clean-up → " + e.message); });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
