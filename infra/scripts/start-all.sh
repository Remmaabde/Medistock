#!/usr/bin/env bash
set -euo pipefail

echo "1/3 Starting Docker infrastructure (Postgres, Valkey, RabbitMQ, Nginx)..."
pnpm infra:up

echo "2/3 Ensuring packages are compiled..."
pnpm build:packages

echo "3/3 Launching all 8 microservices + Next.js web (Ctrl+C stops all)..."
pnpm --filter "@medistock/*-service" --filter "./apps/web" --parallel dev
