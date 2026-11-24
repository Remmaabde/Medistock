#!/usr/bin/env bash
set -euo pipefail

SERVICES=(
  "identity-service"
  "tenant-service"
  "catalog-service"
  "inventory-service"
  "procurement-service"
  "sales-service"
  "notification-service"
  "reporting-service"
)

pnpm build:packages

for svc in "${SERVICES[@]}"; do
  echo ">>> Generating & migrating @medistock/${svc}..."
  if [ ! -f "services/${svc}/.env" ]; then
    cp "services/${svc}/.env.example" "services/${svc}/.env"
  fi
  pnpm --filter "@medistock/${svc}" prisma:generate
  pnpm --filter "@medistock/${svc}" prisma:migrate
  pnpm --filter "@medistock/${svc}" build
done

echo "All 8 microservices migrated & built cleanly."
