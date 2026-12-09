# MediStock — Production GitOps Manifests (RKE2 / Rancher / Argo CD)

This folder is a **drop-in payload for the private GitOps repository**
`github.com/Remmaabde/medistock-gitops`. It contains every Kubernetes manifest
needed to run the complete MediStock platform in the `medistock` namespace,
managed end-to-end by the existing Argo CD root Application
(watches `clusters/production`, auto-sync + prune + selfHeal).

**Topology: no nginx, no Ingress.** The web frontend is a `LoadBalancer`
Service (the single public entry); the 8 backends are `ClusterIP` Services
reached through the frontend's Next.js runtime rewrites. API routing lives in
a GitOps-managed ConfigMap — change it by editing + pushing, no image rebuild.

Generated from the source repo's real configuration: service ports from
`.env.example` files, env wiring from `infra/docker-compose.prod.yml`, routing
map from `infra/nginx/nginx.docker.conf`, resources/replicas from
`infra/helm/medistock/values.yaml`, image names from
`.github/workflows/dockerhub-rancher-gitops.yml`
(`reemedris/medistock-<service>:latest` / `:sha-<commit>`).

---

## 1. Architecture at a glance

```
                      Internet / LAN
                            │
                            ▼
              ┌── LoadBalancer :8080 (web Service) ──┐
              │         EXTERNAL-IP on Rancher       │
              ▼                                      │
        ┌──────────────┐                             │
        │  web :3000   │   Next.js RUNTIME rewrites  │
        │  (Next.js)   │   (web-routing-config       │
        └──────┬───────┘    ConfigMap — no nginx!)   │
               │  same-origin /api/v1/*              │
   ┌───────────┼───────────────────────────────┐     │
   │ /api/v1/auth/*         → identity-service  :3001│
   │ /api/v1/tenants/*      → tenant-service    :3002│
   │ /api/v1/catalog/*      → catalog-service   :3003│
   │ /api/v1/inventory/*    → inventory-service :3004│
   │ /api/v1/procurement/*  → procurement-service :3005
   │ /api/v1/sales/*        → sales-service     :3006│
   │ /api/v1/notifications/*→ notification-service :3007
   │ /api/v1/reports/*      → reporting-service :3008│
   └───────────┼───────────────────────────────┘     │
               │   (all backends: ClusterIP)         │
   ┌───────────┴──────────────────────────────────────────┐
   │ EXTERNAL INFRA on host 172.31.38.210                  │
   │   (selector-less Services + manual Endpoints —        │
   │    applied out-of-band, Argo excludes kind Endpoints) │
   │   rabbitmq :5672 + :15672  (Docker)                   │
   │   valkey   :6379           (Docker)                   │
   │   postgres :5432           (native PostgreSQL 16)     │
   │   databases: medistock_{identity,tenant,catalog,      │
   │              inventory,procurement,sales,notification,│
   │              reporting}                               │
   │   roles: medistock_app (runtime, NOBYPASSRLS)         │
   │          medistock_migrator (owns tables, migrations)  │
   └───────────────────────────────────────────────────────┘
```

Key decisions:

* **No nginx, no Ingress.** The web LoadBalancer is the only public surface.
  Routing happens in Next.js `rewrites()` — and since `next.config.mjs` is
  mounted from the `web-routing-config` ConfigMap over the image's copy,
  **routing changes are pure GitOps** (edit → push → `rollout restart deploy/web`),
  no image rebuild. The same file is baked into future CI images via
  `apps/web/next.config.mjs` in the source repo.
* **Everything is same-origin.** The web image is built with
  `NEXT_PUBLIC_API_URL=""`, so the browser calls `/api/v1/...` relative paths.
  No CORS pain, works on any hostname/IP.
* **Backends stay ClusterIP** — reached only through the frontend's rewrites,
  nothing else needs to be public. Flip any Service to `type: NodePort`
  (one line in its file) if you want direct access for testing; then set
  `CORS_ORIGIN` in `app-config.yaml` to the frontend URL.
* **DB passwords expand into URLs at pod start** (`$(APP_DB_PASSWORD)`), so a
  password rotation is a single Secret key change — no URL editing.
* **Migrations never run on deploy.** They live in `migrations/` which is
  deliberately *not* in the kustomization; you trigger them explicitly.
* **Secrets are Argo-managed** (`secrets.yaml`, per request) using the
  documented `.env.example` defaults so the stack boots with zero edits; the
  file header explains rotation + the SealedSecrets upgrade path.

---

## 2. File-by-file reference

### `clusters/production/`

| File | What it is | Why |
| --- | --- | --- |
| `kustomization.yaml` | **The root kustomization** — lists every resource + the `images:` pin block | The Argo root Application renders this. This is the file Argo "sees" |
| `namespace.yaml` | `medistock` Namespace | Plain — deliberately no pod-security labels (rabbitmq/valkey images would be blocked by `restricted`) |
| `postgres-external-service.yaml` | selector-less ClusterIP Service `postgres-external:5432` | Gives the out-of-cluster PostgreSQL one stable DNS name for all 8 services |
| `postgres-external-endpoints.yaml` | manual Endpoints → `172.31.38.210:5432` — **applied out-of-band** | Argo's settings exclude kind `Endpoints` (that's the ExcludedResourceWarning). `deploy.sh` applies it with `kubectl` — see §5 |
| `app-config.yaml` | ConfigMap with all non-sensitive config (NODE_ENV, JWT expiry, **all 8 service URLs**, CORS, payment endpoints, SMTP/SMS settings, AI settings) | One place to tune behaviour; injected into every pod via `envFrom`; drives the web rewrites |
| `web-routing-config.yaml` | ConfigMap holding a full `next.config.mjs` (mounted over the image's copy) | The API routing table. Edit here to change routing — GitOps, no rebuild |
| `secrets.yaml` | The 7 Secrets, Argo-managed, ONE file to edit | As requested: "Argo creates config and secret". Values = `.env.example` defaults; header covers rotation + SealedSecrets |
| `rabbitmq.yaml` + `rabbitmq-endpoints.yaml` | selector-less Service `rabbitmq:5672/:15672` → **your existing Docker RabbitMQ** | No StatefulSet/PVC (that's what sat `Pending`). Same DNS name, so every `RABBITMQ_URL` is unchanged |
| `valkey.yaml` + `valkey-endpoints.yaml` | selector-less Service `valkey:6379` → **your existing Docker Valkey** | Same external pattern; no PVC, nothing Pending |
| `web.yaml` | Next.js Deployment (1 replica) + **LoadBalancer Service `web:8080`** | The single public entry. Mounts `web-routing-config`. Port 8080 because Traefik usually owns :80 — see header comment |
| `services/*.yaml` (×8) | Deployment + ClusterIP Service per backend | Ports 3001–3008. Startup/readiness probes on `/health` (DB-aware), liveness on TCP so DB blips don't restart the fleet. Resource requests/limits per `values.yaml` |
| `migrations/` (×10) | 8 one-shot `prisma migrate deploy` Jobs + kustomization + optional Argo Application | Run as `medistock_migrator`. Idempotent. TTL self-cleanup after 24h. **Not** auto-synced |

### `secrets/` (out-of-band toolkit — optional alternative)

| File | What it is |
| --- | --- |
| `README.md` | Secret model + SealedSecrets upgrade path |
| `.env.secrets.example` | Template of every credential key (safe to commit) |
| `create-secrets.sh` | Idempotent script that applies the 7 Secrets via `kubectl` instead of Git (use if you later remove `secrets.yaml` from the kustomization) |
| `.gitignore` | Blocks `.env.secrets` from ever being committed |

---

## 3. Sync-wave ordering (why Argo applies things in this order)

Argo CD waits for each wave to become healthy before applying the next:

| Wave | Resources | Reason |
| --- | --- | --- |
| -3 | `secrets.yaml`, `postgres-external` Service | Credentials + DB DNS must exist before anything starts |
| -2 | `app-config`, `web-routing-config`, `rabbitmq` + `valkey` Services | Config + broker Services (pointing at your Docker infra) before consumers |
| 0 | 8 backends | Services register DNS names |
| 1 | web (LoadBalancer) | Frontend last — its rewrites target the backend Services |

(Plus the out-of-band Endpoints, applied by `deploy.sh` at push time.)

---

## 4. Deployment — exact steps

### Step 0 — nothing! (unless your DB roles use custom passwords)

`secrets.yaml` ships with the documented `.env.example` passwords. If the
roles on `rancher-lb` use those, everything boots green. If not, either edit
the two values in `secrets.yaml`, or align PostgreSQL:

```sql
ALTER ROLE medistock_app      WITH PASSWORD 'app_dev_password';
ALTER ROLE medistock_migrator WITH PASSWORD 'migrator_dev_password';
```

### Step 1 — one command

```bash
cd infra/gitops
./deploy.sh          # copies payload to the gitops repo, validates, pushes,
                     # and applies the postgres-external Endpoints via kubectl
```

Within ~3 minutes the root Application syncs in wave order. Watch it:

```bash
kubectl -n medistock get pods -w
kubectl -n medistock get svc web          # EXTERNAL-IP column
```

### Step 2 — run database migrations (only when needed)

```bash
kubectl apply -k ~/medistock-gitops/clusters/production/migrations
kubectl -n medistock logs -l app.kubernetes.io/component=database-migration -f
kubectl -n medistock delete job -l app.kubernetes.io/component=database-migration
```

(Or apply `migrations/migrations-application.yaml` once and use the manual
**Sync** button in Argo CD.)

### Step 3 — verify

```bash
./verify.sh http://<EXTERNAL-IP>:8080
```

`verify.sh` checks all 10 workloads + RabbitMQ/Valkey, the postgres-external
Endpoints, the LoadBalancer, and probes every `/api/v1/*` prefix through the
frontend (a down backend shows up as 502 — everything else proves the rewrite
chain works).

---

## 5. The `ExcludedResourceWarning` on `/Endpoints postgres-external`

Your Argo CD `argocd-cm` settings exclude the `Endpoints` **kind** from
management (a common default). Because of that:

* Argo never applies `postgres-external-endpoints.yaml` → the app shows
  **OutOfSync** forever, and
* the Endpoints object doesn't exist → `postgres-external` has no backend →
  services can't reach PostgreSQL through that DNS name.

**Fix (in this payload, no cluster changes):** none of the three Endpoints
files (`postgres-external-endpoints.yaml`, `rabbitmq-endpoints.yaml`,
`valkey-endpoints.yaml`) is in the kustomization. `deploy.sh` applies them
once with `kubectl apply -f` — idempotent, re-run anytime. The Argo app goes
InSync immediately.

### Why RabbitMQ/Valkey pods were `Pending` (and are gone now)

The original manifests ran RabbitMQ/Valkey as in-cluster StatefulSets with
PVCs. Your cluster had no usable storage class for them (Longhorn is
residual), so the PVCs never bound → pods sat `Pending` forever. Since your
RabbitMQ and Valkey **already run in Docker** on the host (just like native
PostgreSQL), the manifests now point at those containers instead — three
selector-less Services + three Endpoints files, one pattern. Cleanup of the
failed in-cluster attempt:

```bash
kubectl -n medistock delete statefulset rabbitmq valkey --ignore-not-found
kubectl -n medistock delete pvc data-rabbitmq-0 data-valkey-0 --ignore-not-found
```

Check the Docker ports are published to the world (not loopback only):

```bash
docker ps | grep -E "rabbitmq|valkey"
# want:  0.0.0.0:5672->5672/tcp ... 0.0.0.0:6379->6379/tcp
# if you see 127.0.0.1:5672->… the cluster cannot reach it — re-create the
# container with the port published on 0.0.0.0 (default docker-compose does).
```

**Alternative (full GitOps, optional):** let Argo own it — remove the
`Endpoints` entry from `resource.exclusions` in the `argocd-cm` ConfigMap
(`kubectl -n argocd edit configmap argocd-cm`), restart Argo
(`kubectl -n argocd rollout restart deploy`), then add
`postgres-external-endpoints.yaml` back to `kustomization.yaml` and re-run
`./deploy.sh`.

---

## 6. Day-2 operations

**Deploy a new code build.** CI pushes `reemedris/medistock-<name>:sha-<commit>`
on every main merge. Pin it in GitOps:

```yaml
# clusters/production/kustomization.yaml
images:
  - name: reemedris/medistock-sales-service
    newTag: sha-1a2b3c4          # <- exact build
```

Commit + push (`./deploy.sh`); Argo rolls the Deployment with zero downtime.

**Change API routing.** Edit `web-routing-config.yaml`, push, then
`kubectl -n medistock rollout restart deploy/web` (ConfigMap mounts are read
at process start).

**Expose a backend directly (NodePort).** In its `services/<name>.yaml`, set
`spec.type: NodePort` on the Service, push, and set `CORS_ORIGIN` in
`app-config.yaml` to the frontend URL (cross-origin calls then need it).

**Rotate a credential.** Edit `secrets.yaml`, push (Argo updates the Secret),
then `kubectl -n medistock rollout restart deploy statefulset`. For DB
passwords, run the matching `ALTER ROLE ... PASSWORD` first.

**Scale a service.** Change `replicas:` in the manifest and push (kubectl
changes get reverted by selfHeal).

**Move PostgreSQL.** Edit only `postgres-external-endpoints.yaml` (`ip:`) and
re-run `./deploy.sh` (it re-applies the Endpoints).

**Enable real payments.** Fill `medistock-payment-secret` keys in
`secrets.yaml`, set `PAYMENT_SANDBOX_MODE: "false"` and the real
`WEB_APP_URL`/`PUBLIC_GATEWAY_URL` in `app-config.yaml`, push.

**Frontend on port 80 / with a domain.** The web LoadBalancer uses :8080
because RKE2's Traefik usually binds :80/:443 on the nodes. For clean URLs:
point your `rancher-lb` front at `<nodeIP>:8080`, or free :80 and change
`port:` in `web.yaml`. Add TLS at that front layer (or reintroduce an
Ingress later if you want cert-manager).

---

## 7. Design notes & known trade-offs

* **Next.js rewrites don't proxy WebSockets.** If you ever need WS/SSE to the
  browser, reintroduce an Ingress (Traefik is not nginx) for those paths.
* **`latest` tags** — mutable, but matches your CI flow. For strict
  immutability pin `sha-<commit>` per image in `kustomization.yaml`.
* **RabbitMQ/Valkey storage** — `storageClassName: local-path` (RKE2 built-in)
  deliberately avoids the residual Longhorn install.
* **Migration Jobs are immutable** — delete before re-applying (or let the 24h
  TTL clean them).
* **Valkey is idle** — provisioned for future caching at
  `valkey.medistock.svc.cluster.local:6379`.
* **EXPOSE_DEV_OTP=false** is enforced in `app-config.yaml`.

## 8. Troubleshooting quickies

| Symptom | Fix |
| --- | --- |
| `ExcludedResourceWarning / OutOfSync` on Endpoints | §5 — `deploy.sh` applies Endpoints out-of-band; don't add it to the kustomization while the exclusion exists |
| Pods `CreateContainerConfigError` | A Secret key is missing — check `secrets.yaml` has every key in `medistock-*-secret` |
| Pods `CrashLoopBackOff` with DB errors | `kubectl -n medistock get endpoints postgres-external` must show `172.31.38.210:5432`; verify role passwords match `secrets.yaml` |
| Web LB stuck `<pending>` | Port 80/8080 conflict with Traefik's hostPorts — see `web.yaml` header |
| API calls return 502 from the frontend | The target backend is down (`kubectl -n medistock get pods`); routing itself is fine |
| API calls 404 HTML | Rewrite not matched — check `web-routing-config.yaml` paths vs the request path |
| Migrations won't re-apply | `kubectl -n medistock delete job -l app.kubernetes.io/component=database-migration` first |
