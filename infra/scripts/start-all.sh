#!/usr/bin/env bash
set -euo pipefail

echo "1/4 Starting Docker infrastructure (Postgres, Valkey, RabbitMQ, Nginx)..."
pnpm infra:up

echo "2/4 Building shared workspace packages..."
pnpm build:packages

echo "3/4 Discovering services in services/* ..."
FILTERS=()
for dir in services/*/; do
  svc="$(basename "$dir")"
  echo "    + @medistock/${svc}"
  FILTERS+=(--filter "@medistock/${svc}")
done

echo "4/4 Launching all discovered microservices + Next.js web (Ctrl+C stops all)..."
pnpm "${FILTERS[@]}" --filter "./apps/web" --parallel dev
