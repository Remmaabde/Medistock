#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/medistock}"
ENV_FILE="${ENV_FILE:-.env.prod}"
COMPOSE_FILE="infra/docker-compose.deploy.yml"

cd "$APP_DIR"
git pull --ff-only origin main

set -a
source "$ENV_FILE"
set +a

echo ">>> Pulling pre-built images (${IMAGE_TAG:-latest})..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull

echo ">>> Ensuring PostgreSQL, Valkey & RabbitMQ are healthy..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d postgres valkey rabbitmq

echo ">>> Starting updated services & running Prisma migrations..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --remove-orphans

for svc in identity-service tenant-service catalog-service inventory-service procurement-service sales-service notification-service reporting-service; do
  db="medistock_${svc%-service}"
  echo ">>> Migrating ${db}..."
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T "$svc" \
    sh -c "DATABASE_URL=\"postgresql://medistock_migrator:${MIGRATOR_DB_PASSWORD}@postgres:5432/${db}?schema=public\" npx prisma migrate deploy"
done

echo ">>> Verifying Gateway Health..."
sleep 5
curl -fsS http://127.0.0.1:8080/health
echo ""
echo "Zero-touch deployment succeeded!"
