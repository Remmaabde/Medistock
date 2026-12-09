#!/usr/bin/env bash
# =============================================================================
# MediStock — crash/diagnose helper
# Usage:  ./debug.sh [pod-name-prefix]     (default: identity-service)
# =============================================================================
# Prints everything needed to pinpoint why backend pods crash:
#   1. current pod states
#   2. the container logs of the last crash (--previous)
#   3. external Endpoints wiring (postgres/rabbitmq/valkey)
#   4. a network reachability test to PostgreSQL from inside the cluster
# =============================================================================
set -uo pipefail
NS=medistock
SVC="${1:-identity-service}"

echo "== 1. Pod states =="
kubectl -n $NS get pods

echo
echo "== 2. Last crash logs (this is the answer — look for P1001/P1000/ECONNREFUSED) =="
POD=$(kubectl -n $NS get pods -l app.kubernetes.io/name=$SVC -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
if [ -n "$POD" ]; then
  echo "--- $POD (current) ---"
  kubectl -n $NS logs "$POD" --tail=25 2>/dev/null
  echo "--- $POD (previous crash) ---"
  kubectl -n $NS logs "$POD" --previous --tail=25 2>/dev/null || echo "(no previous logs)"
else
  echo "no pods found for $SVC"
fi

echo
echo "== 3. External wiring (must all show 172.31.38.210) =="
kubectl -n $NS get endpoints postgres-external rabbitmq valkey 2>/dev/null

echo
echo "== 4. Can the cluster reach PostgreSQL? =="
kubectl -n $NS run "netcheck-$$" --rm -i --restart=Never --image=busybox:1.36 --quiet -- \
  nc -zv -w 5 172.31.38.210 5432 2>&1 || true

cat <<'GUIDE'

── How to read the result ─────────────────────────────────────────────
  log line "P1001: Can't reach database host"
      → network: check step 3/4, postgres pg_hba.conf + listen_addresses
  log line "P1000: Authentication failed" / "password authentication failed"
      → passwords don't match. EITHER on postgres:
            ALTER ROLE medistock_app      WITH PASSWORD 'app_dev_password';
            ALTER ROLE medistock_migrator WITH PASSWORD 'migrator_dev_password';
        OR edit secrets.yaml with your real passwords + ./deploy.sh
  log line "ECONNREFUSED"
      → postgres not listening on that IP/port (ss -tlnp | grep 5432)
  step 3 empty rows
      → Endpoints not applied: ./deploy.sh (or kubectl apply -f *-endpoints.yaml)
  step 4 "open" vs "refused/timeout"
      → firewall/pg_hba must allow pod CIDR 10.42.0.0/16 + service CIDR 10.43.0.0/16
GUIDE
