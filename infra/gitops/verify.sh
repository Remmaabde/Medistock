#!/usr/bin/env bash
# =============================================================================
# MediStock — post-deploy verification (LoadBalancer topology)
# Usage:  ./verify.sh [frontend-url]   (default: http://172.31.38.210:8080)
# =============================================================================
# Checks: all workloads ready, postgres-external Endpoints correct, frontend
# answers, and every /api/v1/* rewrite reaches its backend service.
# A rewrite whose backend is DOWN returns 502 from Next.js; anything else
# (200/401/404 JSON from NestJS) means the routing chain works.
# =============================================================================
set -uo pipefail
NS=medistock
URL="${1:-http://172.31.38.210:8080}"
FAIL=0

check() {
  local label="$1"; shift
  if "$@" >/dev/null 2>&1; then
    echo "  ✅ $label"
  else
    echo "  ❌ $label"
    FAIL=1
  fi
}

echo "== 1. Workloads =="
kubectl -n $NS get deploy,statefulset,pods 2>/dev/null || { echo "  ❌ cannot reach cluster"; exit 1; }

echo "== 2. Expected components =="
for d in identity-service tenant-service catalog-service inventory-service \
         procurement-service sales-service notification-service reporting-service web; do
  check "deploy/$d available" kubectl -n $NS rollout status deploy/$d --timeout=5s
done

echo "== 3. External infrastructure wiring (Docker/native on host) =="
check "postgres-external endpoints = 172.31.38.210:5432" \
  bash -c "kubectl -n $NS get endpoints postgres-external -o jsonpath='{.subsets[0].addresses[0].ip}:{.subsets[0].ports[0].port}' 2>/dev/null | grep -q '172.31.38.210:5432'"
check "rabbitmq endpoints = 172.31.38.210:5672" \
  bash -c "kubectl -n $NS get endpoints rabbitmq -o jsonpath='{.subsets[0].addresses[0].ip}:{.subsets[0].ports[0].port}' 2>/dev/null | grep -q '172.31.38.210:5672'"
check "valkey endpoints = 172.31.38.210:6379" \
  bash -c "kubectl -n $NS get endpoints valkey -o jsonpath='{.subsets[0].addresses[0].ip}:{.subsets[0].ports[0].port}' 2>/dev/null | grep -q '172.31.38.210:6379'"

echo "== 4. LoadBalancer =="
check "web Service has an EXTERNAL-IP" \
  bash -c "kubectl -n $NS get svc web -o jsonpath='{.status.loadBalancer.ingress[0].ip}{.status.loadBalancer.ingress[0].hostname}' | grep -q ."

echo "== 5. Frontend + API routing ($URL) =="
check "frontend GET / returns 200" bash -c "curl -fsS -o /dev/null $URL/"
check "auth login endpoint responds (proves rewrite chain)" \
  bash -c "code=\$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{}' $URL/api/v1/auth/login); [ \"\$code\" -ge 400 ] && [ \"\$code\" -lt 500 ]"

# Each /api/v1/<prefix> must reach its backend: anything but 000/502/503/504 works
api_probe() {
  local name="$1" path="$2"
  check "$name reachable via $path" bash -c \
    "code=\$(curl -s -o /dev/null -w '%{http_code}' $URL$path); [ \"\$code\" -ge 100 ] && [ \"\$code\" -lt 500 ]"
}
api_probe identity-service   "/api/v1/auth/__probe"
api_probe tenant-service     "/api/v1/tenants/__probe"
api_probe catalog-service    "/api/v1/catalog/__probe"
api_probe inventory-service  "/api/v1/inventory/__probe"
api_probe procurement-service "/api/v1/procurement/__probe"
api_probe sales-service      "/api/v1/sales/__probe"
api_probe notification-service "/api/v1/notifications/__probe"
api_probe reporting-service  "/api/v1/reports/__probe"

echo
if [ "$FAIL" -eq 0 ]; then
  echo "🎉 ALL CHECKS PASSED — MediStock is live at $URL"
else
  echo "⚠  some checks failed — inspect with: kubectl -n $NS describe pod / logs"
fi
exit $FAIL
