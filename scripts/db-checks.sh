#!/usr/bin/env bash
# Build an empty local Postgres from the migrations and seed, then run every
# database check against it. Used by CI. To run it yourself:
#   DATABASE_URL=postgresql://postgres@localhost:55432/app npm run test:db
set -euo pipefail

case "${DATABASE_URL:-}" in
  *@localhost:* | *@127.0.0.1:*) ;;
  *) echo "DATABASE_URL must be a throwaway local Postgres" >&2; exit 1 ;;
esac

run() {
  echo "== $1"
  npx tsx --import ./scripts/neon-http-local.ts "scripts/$1.ts"
}

run run-migrations
npm run db:seed
run verify-catalog-rls
run activation-check
run payment-check
run commercial-org-check
run integration-tests
run demo-cleanup-check
run race-check
