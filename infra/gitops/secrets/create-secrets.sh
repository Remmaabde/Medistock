#!/usr/bin/env bash
# =============================================================================
# MediStock — create/update Kubernetes Secrets from .env.secrets
# =============================================================================
# Run this ONCE (and again whenever a credential rotates):
#
#   cp .env.secrets.example .env.secrets   # then edit it
#   ./create-secrets.sh
#
# What it does:
#   * auto-generates strong values for platform passwords that are left blank
#     (DB roles, JWT, internal key, RabbitMQ, Valkey) and writes them back into
#     .env.secrets so you can sync them with PostgreSQL/ALTER ROLE
#   * creates/updates the 7 Secrets in the medistock namespace via
#     `kubectl apply` (idempotent — safe to re-run)
#
# Secrets are NEVER written to Git. This script talks only to your cluster.
# =============================================================================
set -euo pipefail

cd "$(dirname "$0")"

NS="${NS:-medistock}"
ENV_FILE="${ENV_FILE:-.env.secrets}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found."
  echo "Run:  cp .env.secrets.example .env.secrets  &&  edit it, then re-run."
  exit 1
fi

# --- load user values -------------------------------------------------------
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# --- generate strong values for blank platform secrets ----------------------
rnd() { openssl rand -hex 24; } # 48 hex chars = URL-safe, shell-safe

gen() { # gen VAR_NAME -> sets VAR if empty
  local var="$1"
  if [[ -z "${!var:-}" ]]; then
    printf -v "$var" '%s' "$(rnd)"
    echo "  generated $var"
    return 0
  fi
  return 1
}

GENERATED=0
for v in APP_DB_PASSWORD MIGRATOR_DB_PASSWORD JWT_ACCESS_SECRET INTERNAL_SERVICE_KEY \
         RABBITMQ_PASSWORD VALKEY_PASSWORD; do
  gen "$v" && GENERATED=1
done

if [[ "$GENERATED" == "1" ]]; then
  # persist generated values so they survive across runs
  TMP="$(mktemp)"
  cp "$ENV_FILE" "$TMP"
  for v in APP_DB_PASSWORD MIGRATOR_DB_PASSWORD JWT_ACCESS_SECRET INTERNAL_SERVICE_KEY \
           RABBITMQ_PASSWORD VALKEY_PASSWORD; do
    # replace the (empty) assignment with the generated value
    sed -i "s|^${v}=.*|${v}=${!v}|" "$TMP"
  done
  mv "$TMP" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo ""
  echo ">> New values were generated and saved into $ENV_FILE."
  echo ">> If these DB roles already exist on PostgreSQL, sync them:"
  echo "     ALTER ROLE medistock_app      WITH PASSWORD '${APP_DB_PASSWORD}';"
  echo "     ALTER ROLE medistock_migrator WITH PASSWORD '${MIGRATOR_DB_PASSWORD}';"
  echo ""
fi

# --- helper: apply one secret ----------------------------------------------
apply_secret() {
  local name="$1"; shift
  local args=()
  while [[ $# -gt 0 ]]; do
    args+=(--from-literal="$1=${!1:-}")
    shift
  done
  kubectl -n "$NS" create secret generic "$name" "${args[@]}" \
    --dry-run=client -o yaml | kubectl apply -f -
  echo "  applied secret/$name"
}

echo "Applying secrets into namespace '$NS' ..."

apply_secret medistock-db-secret \
  APP_DB_PASSWORD MIGRATOR_DB_PASSWORD

apply_secret medistock-auth-secret \
  JWT_ACCESS_SECRET INTERNAL_SERVICE_KEY

apply_secret medistock-rabbitmq-secret \
  RABBITMQ_USER RABBITMQ_PASSWORD

apply_secret medistock-valkey-secret \
  VALKEY_PASSWORD

apply_secret medistock-payment-secret \
  CHAPA_SECRET_KEY CHAPA_WEBHOOK_SECRET \
  TELEBIRR_FABRIC_APP_ID TELEBIRR_APP_SECRET TELEBIRR_MERCHANT_APP_ID TELEBIRR_SHORT_CODE \
  TELEBIRR_PRIVATE_KEY_PEM TELEBIRR_PUBLIC_KEY_PEM

apply_secret medistock-notification-secret \
  SMTP_USER SMTP_PASS AFROMESSAGE_API_KEY SIM_GATEWAY_TOKEN \
  ETHIOTELECOM_SMS_USER ETHIOTELECOM_SMS_PASS

apply_secret medistock-ai-secret \
  AI_API_KEY

echo ""
echo "Done. Verify with:  kubectl -n $NS get secrets"
echo "If Deployments were already running, restart them to pick up new values:"
echo "  kubectl -n $NS rollout restart deploy"
