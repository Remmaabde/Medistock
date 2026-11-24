#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${1:-medistock-postgres}"
BACKUP_DIR="${2:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

DATABASES=(
  "medistock_identity"
  "medistock_tenant"
  "medistock_catalog"
  "medistock_inventory"
  "medistock_procurement"
  "medistock_sales"
  "medistock_notification"
  "medistock_reporting"
)

for db in "${DATABASES[@]}"; do
  OUT="${BACKUP_DIR}/${db}_${TIMESTAMP}.dump"
  echo "[BACKUP] Dumping ${db} -> ${OUT}"
  docker exec "$CONTAINER" pg_dump -U postgres -Fc "$db" > "$OUT"

  # Restore verification into temporary DB
  VERIFY_DB="${db}_restore_verify"
  docker exec "$CONTAINER" psql -U postgres -c "DROP DATABASE IF EXISTS ${VERIFY_DB};" >/dev/null
  docker exec "$CONTAINER" psql -U postgres -c "CREATE DATABASE ${VERIFY_DB} OWNER medistock_migrator;" >/dev/null
  docker exec -i "$CONTAINER" pg_restore -U postgres -d "$VERIFY_DB" < "$OUT"
  docker exec "$CONTAINER" psql -U postgres -d "$VERIFY_DB" -c "\dt" >/dev/null
  docker exec "$CONTAINER" psql -U postgres -c "DROP DATABASE ${VERIFY_DB};" >/dev/null
  echo "[VERIFIED] ${db} backup restored & verified cleanly!"
done
