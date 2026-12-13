#!/usr/bin/env bash
# Applies the migration + seed on a throw-away local PostgreSQL database and
# runs the RLS/permission tests. Requires a local PostgreSQL server and psql.
#   npm run test:db            (uses PGHOST/PGUSER/... from the environment)
set -euo pipefail
DB="tripclass_test_$$"
cd "$(dirname "$0")/.."
psql -v ON_ERROR_STOP=1 -q -d postgres -c "create database $DB" >/dev/null
trap 'psql -q -d postgres -c "drop database if exists $DB" >/dev/null' EXIT
run() { psql -v ON_ERROR_STOP=1 -q -X -d "$DB" "$@"; }
run -f supabase/tests/supabase_stubs.sql
for f in supabase/migrations/*.sql; do run -f "$f"; done
run -f supabase/seed.sql
run -f supabase/tests/rls_test.sql
