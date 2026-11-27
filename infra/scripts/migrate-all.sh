#!/usr/bin/env bash
set -euo pipefail

pnpm build:packages

for dir in services/*/; do
  svc="$(basename "$dir")"
  echo ">>> Generating & migrating @medistock/${svc}..."
  if [ ! -f "${dir}.env" ] && [ -f "${dir}.env.example" ]; then
    cp "${dir}.env.example" "${dir}.env"
  fi
  pnpm --filter "@medistock/${svc}" prisma:generate
  pnpm --filter "@medistock/${svc}" prisma:migrate
  pnpm --filter "@medistock/${svc}" build
done

echo "All discovered microservices migrated & built cleanly!"
