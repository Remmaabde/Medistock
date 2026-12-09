#!/usr/bin/env bash
# =============================================================================
# MediStock → medistock-gitops deploy script
# =============================================================================
# ONE command to deliver the entire production stack (Deployments, Services,
# ConfigMaps, Secrets, StatefulSets, Ingress, migration Jobs) to your GitOps
# repo. Argo CD does the rest automatically.
#
# Usage:
#   ./deploy.sh                 # uses ~/medistock-gitops (clones if missing)
#   ./deploy.sh /path/to/clone  # uses your existing clone
#
# What it does:
#   1. clones https://github.com/Remmaabde/medistock-gitops if needed
#   2. copies bootstrap/project.yaml + the full clusters/production/ tree
#   3. validates every YAML file (python3, if available)
#   4. commits + pushes to main  →  Argo CD auto-syncs within ~3 minutes
# =============================================================================
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"          # this folder: infra/gitops
REPO_URL="https://github.com/Remmaabde/medistock-gitops.git"
GITOPS_DIR="${1:-$HOME/medistock-gitops}"

echo ">> payload source : $SRC"
echo ">> gitops target  : $GITOPS_DIR"

# ---- 1. get the gitops repo -------------------------------------------------
if [ ! -d "$GITOPS_DIR/.git" ]; then
  echo ">> cloning $REPO_URL ..."
  git clone "$REPO_URL" "$GITOPS_DIR"
else
  echo ">> using existing clone"
fi
cd "$GITOPS_DIR"
git checkout main
git pull --ff-only || echo ">> (pull skipped — continuing with local state)"

# ---- 2. copy the payload ----------------------------------------------------
cp "$SRC/bootstrap/project.yaml" bootstrap/project.yaml
mkdir -p clusters/production
cp -r "$SRC/clusters/production/." clusters/production/
echo ">> payload copied"

# ---- 3. validate YAML (best effort) ----------------------------------------
if command -v python3 >/dev/null 2>&1; then
  python3 - <<'PY' || { echo "!! YAML validation FAILED — aborting"; exit 1; }
import yaml, glob, sys
bad = []
for f in glob.glob('clusters/production/**/*.yaml', recursive=True) + ['bootstrap/project.yaml', 'bootstrap/root-application.yaml']:
    try:
        list(yaml.safe_load_all(open(f)))
    except Exception as e:
        bad.append(f"{f}: {e}")
if bad:
    print("\n".join(bad)); sys.exit(1)
print(">> YAML validation: all files parse OK")
PY
else
  echo ">> python3 not found — skipping YAML validation"
fi

# ---- 4. commit + push -------------------------------------------------------
git add -A
if git diff --cached --quiet; then
  echo ">> already up to date — nothing to commit"
else
  git -c user.name="${GIT_NAME:-medistock-gitops-bot}" \
      -c user.email="${GIT_EMAIL:-gitops@medistock.et}" \
      commit -m "feat(production): full MediStock stack via Argo CD (deploy.sh)"
  git push origin main
  echo ">> PUSHED to $REPO_URL"
fi

# ---- 5. done. infra (postgres/rabbitmq/valkey) lives ONLY on the machine ----
# the apps connect to 172.31.38.210 directly; there are no cluster objects for it.

cat <<'NEXT'

============================================================
 DONE — Argo CD takes it from here.
============================================================
Your root Application (path: clusters/production, auto-sync + prune +
selfHeal) will pick this up within ~3 minutes and apply in wave order:

   -3  Secrets x7 + external postgres Service
   -2  app-config + web-routing-config + RabbitMQ + Valkey
    0  8 backend services (3001-3008, ClusterIP)
    1  web (LoadBalancer :8080)

Then find the frontend address:

   kubectl -n medistock get svc web      # EXTERNAL-IP column
   ./verify.sh http://<EXTERNAL-IP>:8080

NOTE: if the web LoadBalancer stays <pending> because Traefik already owns
port 80 on the nodes, edit `port: 8080` in clusters/production/web.yaml (or
point your rancher-lb front at <nodeIP>:8080).

If DB pods fail with auth errors, the roles on rancher-lb use different
passwords than secrets.yaml — either edit secrets.yaml and re-run deploy.sh,
or run the two ALTER ROLE statements printed in secrets.yaml.
NEXT
