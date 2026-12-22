#!/usr/bin/env bash
# Optional, for reviewers: run the migrations (each twice) on a throwaway local Postgres (16 here) with a stub of the parts
# of Supabase it relies on (the API roles, auth.users, auth.uid()), then probe row-level security as the service role,
# a signed-in player and an anonymous visitor. Every "refused" line is expected: each is a read, a write or a call the
# policies must refuse, and the script fails unless all of them were. Usage: server/supabase/tests/run-local.sh  (needs
# initdb, pg_ctl and psql on PATH or in /usr/lib/postgresql/16/bin; never touches a real project). As root, Postgres runs as
# the postgres user. The Founder Edition has its own end-to-end tests through the real functions:
#   node server/supabase/tests/founder-run.mjs       the 333, the holds, the count, Apple
#   node server/supabase/tests/serial-webhook.mjs    the numbers, refunds and retries
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-/usr/lib/postgresql/16/bin}"
tmp="$(mktemp -d)"; port=54331
as=(); if [ "$(id -u)" = 0 ]; then as=(runuser -u postgres --); chown postgres "$tmp"; fi    # (Postgres refuses to run as root)
trap '"${as[@]}" "$bin/pg_ctl" -D "$tmp/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
"${as[@]}" "$bin/initdb" -D "$tmp/data" -A trust -U postgres >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$tmp/data" -o "-p $port -k $tmp -c listen_addresses=" -l "$tmp/log" -w start >/dev/null
psql=(psql -h "$tmp" -p "$port" -U postgres -X -q)
"${psql[@]}" -c 'create database store'
"${psql[@]}" -d store -v ON_ERROR_STOP=1 -f "$here/stub-supabase.sql"
for m in "$here"/../migrations/0*.sql; do
  "${psql[@]}" -d store -v ON_ERROR_STOP=1 -f "$m" 2>/dev/null
  "${psql[@]}" -d store -v ON_ERROR_STOP=1 -f "$m" 2>/dev/null
done
echo "migrations ran twice: $(cd "$here/../migrations" && ls 0*.sql | tr '\n' ' ')"
"${psql[@]}" -d store -t -f "$here/rls-probe.sql" > "$tmp/probe" 2>&1 || true
sed '/^$/d; s/^psql:[^E]*ERROR:/  refused:/' "$tmp/probe"
# every refusal in the probe is one it asks for, and there are this many: a write that got through, or any other error,
# makes the count come out wrong
want=46    # 13 on 0001's tables, 14 on 0002's, 19 on 0008's
refused="$(grep -cE 'ERROR:  (permission denied for|new row( for relation "[a-z_]+")? violates)' "$tmp/probe" || true)"
errors="$(grep -c 'ERROR:' "$tmp/probe" || true)"
if [ "$refused" != "$want" ] || [ "$errors" != "$want" ]; then echo "FAIL: $refused refused of $errors errors, $want expected"; exit 1; fi
echo "PASS: $refused forbidden reads, writes and calls refused, none got through"
