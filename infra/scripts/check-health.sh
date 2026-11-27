#!/usr/bin/env bash
set -euo pipefail

echo "=== Infrastructure Containers ==="
docker compose --env-file .env -f infra/docker-compose.yml ps

echo ""
echo "=== Auto-Discovered Microservice Health Probes ==="
curl -fsS http://localhost:8080/health >/dev/null 2>&1 \
  && echo "[OK]   nginx-gateway (http://localhost:8080/health)" \
  || echo "[DOWN] nginx-gateway (http://localhost:8080/health)"

for dir in services/*/; do
  svc="$(basename "$dir")"
  port="$(grep -E '^PORT=' "${dir}.env" 2>/dev/null | cut -d= -f2 || true)"
  [ -z "$port" ] && continue
  url="http://localhost:${port}/health"
  if curl -fsS "$url" >/dev/null 2>&1; then
    echo "[OK]   $svc ($url)"
  else
    echo "[DOWN] $svc ($url)"
  fi
done
