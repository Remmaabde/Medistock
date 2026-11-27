#!/usr/bin/env bash
set -euo pipefail

NAME="${1:?Usage: ./infra/scripts/new-service.sh <service-name> <port> (e.g. insurance-service 3009)}"
PORT="${2:?Usage: ./infra/scripts/new-service.sh <service-name> <port>}"
ROUTE_SLUG="${3:-${NAME%-service}}"
DB_NAME="medistock_${NAME%-service}"
TARGET="services/${NAME}"

if [ -d "$TARGET" ]; then
  echo "Error: $TARGET already exists"
  exit 1
fi

echo "1/4 Creating PostgreSQL database ${DB_NAME}..."
docker exec medistock-postgres psql -U postgres -c "CREATE DATABASE ${DB_NAME} OWNER medistock_migrator;" || true
docker exec medistock-postgres psql -U postgres -d "${DB_NAME}" -c "CREATE EXTENSION IF NOT EXISTS pgcrypto; GRANT ALL ON SCHEMA public TO medistock_migrator; GRANT USAGE ON SCHEMA public TO medistock_app; ALTER DEFAULT PRIVILEGES FOR ROLE medistock_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medistock_app; ALTER DEFAULT PRIVILEGES FOR ROLE medistock_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO medistock_app;"

echo "2/4 Scaffolding ${TARGET} + Dockerfile..."
mkdir -p "${TARGET}/src/"{prisma,auth,health} "${TARGET}/prisma/migrations"
cp services/tenant-service/{tsconfig.json,nest-cli.json} "${TARGET}/"
cp services/tenant-service/src/prisma/* "${TARGET}/src/prisma/"
cp services/tenant-service/src/auth/* "${TARGET}/src/auth/"

sed "s/tenant-service/${NAME}/g" services/tenant-service/package.json > "${TARGET}/package.json"
sed "s/3002/${PORT}/g; s/medistock_tenant/${DB_NAME}/g" services/tenant-service/.env.example > "${TARGET}/.env.example"
cp "${TARGET}/.env.example" "${TARGET}/.env"
sed "s/tenant-service/${NAME}/g" services/tenant-service/src/health/health.controller.ts > "${TARGET}/src/health/health.controller.ts"
sed "s/tenant-service/${NAME}/g; s/3002/${PORT}/g" services/tenant-service/Dockerfile > "${TARGET}/Dockerfile"

echo "3/4 Auto-registering ${NAME} into Helm chart (infra/helm/medistock/values.yaml)..."
cat << YAML >> infra/helm/medistock/values.yaml
  ${NAME}:
    port: ${PORT}
    replicas: 1
    path: /api/v1/${ROUTE_SLUG}
    dbName: ${DB_NAME}
    resources:
      requests: { cpu: 100m, memory: 192Mi }
      limits: { cpu: 400m, memory: 384Mi }
YAML

echo "4/4 Done! Next: git push -> GitHub Actions / GitLab CI automatically tests, builds, scans & ArgoCD deploys ${NAME}!"
