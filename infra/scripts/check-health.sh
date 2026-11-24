#!/usr/bin/env bash
set -euo pipefail

echo "=== Infrastructure Containers ==="
docker compose --env-file .env -f infra/docker-compose.yml ps

echo ""
echo "=== Microservice & Gateway Health Probes ==="
ENDPOINTS=(
  "http://localhost:8080/health|nginx-gateway"
  "http://localhost:3001/health|identity-service"
  "http://localhost:3002/health|tenant-service"
  "http://localhost:3003/health|catalog-service"
  "http://localhost:3004/health|inventory-service"
  "http://localhost:3005/health|procurement-service"
  "http://localhost:3006/health|sales-service"
  "http://localhost:3007/health|notification-service"
  "http://localhost:3008/health|reporting-service"
)

for entry in "${ENDPOINTS[@]}"; do
  IFS='|' read -r url name <<< "$entry"
  if curl -fsS "$url" >/dev/null 2>&1; then
    echo "[OK]   $name ($url)"
  else
    echo "[DOWN] $name ($url)"
  fi
done
