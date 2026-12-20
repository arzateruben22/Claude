#!/usr/bin/env bash
# Runs the whole site against a throwaway local Postgres that stands in for Supabase.
# Needs: Postgres 15+ (psql on PATH), Node 18+, Playwright with Chromium.
# Point the PG* variables at an EMPTY database you don't mind wiping, e.g.
#   PGHOST=/tmp PGPORT=5432 PGUSER=postgres PGDATABASE=basalt_test ./run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; site="$here/../.."
: "${PGDATABASE:?set PGDATABASE to an empty scratch database}"
psql -q -v ON_ERROR_STOP=1 -c "drop schema if exists public cascade; create schema public; grant all on schema public to postgres, public;" 2>&1 | grep -v NOTICE || true
psql -q -v ON_ERROR_STOP=1 -f "$here/supabase-stub.sql"
psql -q -v ON_ERROR_STOP=1 -f "$here/../schema.sql" 2>&1 | grep -v NOTICE || true
psql -q -c "insert into public.barbers (email) values ('teo@example.com') on conflict do nothing"
(cd "$here" && [ -d node_modules/pg ] || npm install --no-save --silent pg@8)
node "$here/shim.js" & shim=$!
(cd "$site" && exec python3 -m http.server 8765 >/dev/null 2>&1) & web=$!
trap 'kill $shim $web 2>/dev/null' EXIT
sleep 1
node "$here/e2e.js"
