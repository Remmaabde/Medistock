# Secrets — how they are handled (READ THIS)

**Real passwords and keys NEVER enter Git.** The manifests in
`../clusters/production/` reference Secrets by *name and key* only. The actual
Secret objects are created directly in the cluster with `kubectl`, from your
local machine, using this folder.

## The 7 Secrets

| Secret name                  | Used by                              | Keys |
| -------------------------- | ------------------------------------ | ---- |
| `medistock-db-secret`        | all services + migration jobs        | `APP_DB_PASSWORD`, `MIGRATOR_DB_PASSWORD` |
| `medistock-auth-secret`      | all services                         | `JWT_ACCESS_SECRET`, `INTERNAL_SERVICE_KEY` |
| `medistock-rabbitmq-secret`  | rabbitmq + 6 services                | `RABBITMQ_USER`, `RABBITMQ_PASSWORD` |
| `medistock-valkey-secret`    | valkey                               | `VALKEY_PASSWORD` |
| `medistock-payment-secret`   | sales-service                        | `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `TELEBIRR_*` |
| `medistock-notification-secret` | notification-service               | `SMTP_USER`, `SMTP_PASS`, `AFROMESSAGE_API_KEY`, `SIM_GATEWAY_TOKEN`, `ETHIOTELECOM_SMS_USER`, `ETHIOTELECOM_SMS_PASS` |
| `medistock-ai-secret`        | reporting-service                    | `AI_API_KEY` |

## Quick start

```bash
cd secrets
cp .env.secrets.example .env.secrets   # git-ignored
$EDITOR .env.secrets                    # fill in real values (blank = auto-generate)
./create-secrets.sh                     # creates/updates all 7 Secrets
```

The script auto-generates strong random values for the platform passwords
(DB roles, JWT, internal key, RabbitMQ, Valkey) when left blank, and writes
them back into `.env.secrets`. If the PostgreSQL roles already have passwords,
either paste those into `.env.secrets` first, or run the `ALTER ROLE` commands
the script prints.

`create-secrets.sh` is idempotent — re-run it any time you rotate a credential.
After rotating, restart workloads so new values load:

```bash
kubectl -n medistock rollout restart deploy statefulset
```

## Why Secrets are NOT in the kustomization

If a Secret manifest with placeholder values were part of the auto-synced
kustomization, Argo CD's `selfHeal` would **overwrite your real credentials
with the placeholders** on every sync. Keeping Secrets completely outside Git
and outside Argo's tracking is the safest design. Argo CD simply ignores them.

## Optional: image pull secret

The `reemedris/medistock-*` images on Docker Hub are pulled anonymously if the
repositories are public. If pulls fail with `unauthorized`, create a registry
credential:

```bash
kubectl -n medistock create secret docker-registry dockerhub-regcred \
  --docker-server=https://index.docker.io/v1/ \
  --docker-username=<dockerhub-username> \
  --docker-password=<dockerhub-token>
```

Then uncomment the `imagePullSecrets` block in each Deployment (or add
`imagePullSecrets: [{name: dockerhub-regcred}]` under each pod spec).

## Upgrade path: Sealed Secrets (recommended later)

If you install [Bitnami Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets)
(`kubectl apply -f https://github.com/bitnami-labs/sealed-secrets/releases/download/v0.27.0/controller.yaml`
— check for the latest release), you can move secrets INTO Git safely as
encrypted `SealedSecret` objects that only the cluster can decrypt:

```bash
# one-time: fetch the cluster's sealing public key
kubeseal --controller-namespace kube-system --fetch-cert > pub.pem

# per secret: encrypt, then commit the sealed output
kubectl -n medistock create secret generic medistock-db-secret \
  --from-literal=APP_DB_PASSWORD=... --from-literal=MIGRATOR_DB_PASSWORD=... \
  --dry-run=client -o yaml \
  | kubeseal --cert pub.pem --format yaml > sealed/medistock-db-secret.sealed.yaml
```

Then add the `sealed/*.sealed.yaml` files to `clusters/production/kustomization.yaml`
and stop using `create-secrets.sh` for those secrets. Until then, plain
out-of-band Secrets + this folder's script is the supported path.
