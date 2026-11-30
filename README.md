# MediStock — Multi-Tenant Pharmacy Management Platform

> **A domain-driven, microservices-based pharmacy management SaaS designed for pharmacies, clinics, and multi-branch healthcare businesses. Built with NestJS, Next.js, PostgreSQL, Docker, Kubernetes, and GitOps, with a focus on inventory accuracy, clinical safety, tenant isolation, and Ethiopian healthcare operations.**

<p align="center">
  <img src="https://img.shields.io/badge/Backend-NestJS%2011-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" />
  <img src="https://img.shields.io/badge/Frontend-Next.js%2016-black?style=for-the-badge&logo=next.js" />
  <img src="https://img.shields.io/badge/Database-PostgreSQL%2016-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Architecture-Microservices-7C3AED?style=for-the-badge" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/DevOps-Docker%20%7C%20Kubernetes-2496ED?style=flat-square&logo=docker&logoColor=white" />
  <img src="https://img.shields.io/badge/GitOps-ArgoCD-EF7B4D?style=flat-square&logo=argo" />
  <img src="https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?style=flat-square&logo=githubactions" />
  <img src="https://img.shields.io/badge/Monitoring-Prometheus%20%7C%20Grafana-E6522C?style=flat-square" />
  <img src="https://img.shields.io/badge/Localization-English%20%7C%20Amharic-059669?style=flat-square" />
</p>

---

## Table of Contents

- [Overview](#-overview)
- [The Problem](#-the-problem)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Microservices](#-microservices)
- [Technology Stack](#-technology-stack)
- [Security and Multi-Tenancy](#-security-and-multi-tenancy)
- [Core Engineering Decisions](#-core-engineering-decisions)
- [Ethiopian Localization and Integrations](#-ethiopian-localization-and-integrations)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Running the Application](#-running-the-application)
- [Testing](#-testing)
- [CI/CD and DevOps](#-cicd-and-devops)
- [Observability](#-observability)
- [Deployment](#-deployment)
- [Disaster Recovery](#-disaster-recovery)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [License](#-license)

---

## 💊 Overview

MediStock is a multi-tenant pharmacy management platform designed to digitize and simplify pharmacy operations.

It supports individual pharmacies, multi-branch pharmacy chains, clinic dispensaries, and healthcare inventory operations through a centralized platform.

Unlike traditional inventory applications, MediStock treats inventory accuracy, clinical safety, financial integrity, and tenant isolation as core architectural requirements.

The platform combines:

- Domain-driven microservices architecture.
- Independent database ownership.
- PostgreSQL Row-Level Security (RLS).
- FEFO-based medicine batch allocation.
- Event-driven communication using RabbitMQ.
- Transaction-safe inventory management.
- Role-based access control.
- Automated CI/CD and containerized deployments.
- Centralized monitoring and distributed tracing.
- Ethiopian payment and communication integrations.

The platform is designed around the operational requirements of Ethiopian pharmacies, including ETB transactions, Amharic localization, Ethiopian calendar support, and local payment integrations.

## 🎯 The Problem

Pharmacy operations involve more than recording products and processing sales.

Poor inventory management can result in:

- Selling expired medicines.
- Overselling stock during concurrent transactions.
- Losing track of medicine batch numbers.
- Inaccurate stock balances across branches.
- Unauthorized access to sensitive business information.
- Inconsistent purchase and sales records.
- Difficulty tracking controlled medicines.

MediStock addresses these challenges by enforcing important business rules at the backend and database levels rather than relying exclusively on frontend validation.

The objective is to build a system where critical operations remain consistent, traceable, and secure even under concurrent workloads.

---

## ✨ Key Features

### 1. Pharmacy Management

- Multi-tenant pharmacy registration.
- Multiple branches under one organization.
- Employee invitations and management.
- Role-based permissions.
- Branch-level access restrictions.
- Organization-specific tax and receipt configuration.

### 2. Inventory Management

- Medicine catalog and barcode lookup.
- Batch and lot tracking.
- Expiry-date monitoring.
- FEFO (First Expired, First Out) stock allocation.
- Multi-unit inventory management (Box, Strip, Unit).
- Stock reservations and releases.
- Inter-branch stock transfers.
- Physical stock reconciliation.
- Medicine recalls and disposal records.
- Low-stock notifications.

### 3. Point of Sale (POS)

- Medicine search and barcode scanning.
- Real-time stock availability.
- Generic medicine alternatives.
- Drug interaction alerts.
- Prescription validation workflows.
- Multiple payment methods.
- CBHI and corporate insurance billing.
- Thermal receipt printing (58mm / 80mm).
- Idempotent checkout operations.

### 4. Procurement Management

- Supplier management.
- Purchase order creation.
- Goods Received Notes (GRN).
- Batch and expiry registration.
- Supplier credit and installment tracking.
- Purchase cost tracking.
- Retail margin protection.

### 5. Reporting and Analytics

- Daily sales reports.
- Revenue and profit analysis.
- Inventory valuation.
- Expiry and stock reports.
- Branch performance analytics.
- Controlled medicine register exports.
- Audit history.
- CSV and PDF exports.

### 6. Notifications

- Email notifications.
- SMS notifications.
- OTP verification.
- Password recovery.
- Low-stock and expiry alerts.
- Employee invitations.
- In-app notifications.

### 7. AI Pharmacy Copilot

An AI-assisted pharmacy operations interface designed to help users interact with business information through natural language.

Supported provider integrations include:

- Ollama.
- OpenAI.
- Google Gemini.

---

## 🏗️ System Architecture

MediStock follows a domain-driven microservices architecture using a monorepo structure.

Each service owns its business domain and logical PostgreSQL database. Services communicate through REST APIs and asynchronous RabbitMQ events.

### High-Level Architecture

```text
                   ┌───────────────────────────┐
                   │       USERS / STAFF       │
                   │ Pharmacist | Cashier      │
                   │ Admin | Pharmacy Owner    │
                   └─────────────┬─────────────┘
                                 │
                                 ▼
                   ┌───────────────────────────┐
                   │       Next.js Web App     │
                   │       React 19            │
                   │       Port: 3000          │
                   └─────────────┬─────────────┘
                                 │
                                 ▼
                   ┌───────────────────────────┐
                   │       NGINX GATEWAY       │
                   │       Port: 8080          │
                   └─────────────┬─────────────┘
                                 │
             ┌───────────────────┼───────────────────┐
             │                   │                   │
             ▼                   ▼                   ▼
       Identity Service    Tenant Service     Catalog Service
          :3001               :3002               :3003
             │                   │                   │
             ▼                   ▼                   ▼
       Identity DB           Tenant DB           Catalog DB

             ┌───────────────────┼───────────────────┐
             │                   │                   │
             ▼                   ▼                   ▼
       Inventory Service  Procurement Service   Sales Service
          :3004               :3005               :3006
             │                   │                   │
             ▼                   ▼                   ▼
       Inventory DB       Procurement DB          Sales DB

             ┌───────────────────┼───────────────────┐
             │                   │
             ▼                   ▼
    Notification Service   Reporting Service
          :3007                 :3008
             │                   │
             ▼                   ▼
      Notification DB       Reporting DB


              SHARED INFRASTRUCTURE
    ┌─────────────────────────────────────────┐
    │ PostgreSQL 16  │ Valkey 8               │
    │ RabbitMQ 4     │ NGINX                  │
    │ Prometheus     │ Grafana                │
    │ Loki           │ Tempo                  │
    │ OpenTelemetry Collector                 │
    └─────────────────────────────────────────┘
```

### Request Lifecycle

1. A user accesses the Next.js application.
2. Requests are forwarded through the NGINX API gateway.
3. Authentication and authorization are handled by the Identity Service.
4. Backend services validate requests and enforce business rules.
5. Tenant context is established for database transactions.
6. Services communicate through REST APIs and RabbitMQ events.
7. Notification and Reporting services consume relevant domain events.
8. Logs, metrics, and distributed traces support operational monitoring.

---

## 🧩 Microservices

MediStock is divided into eight independent backend services.

| Service | Port | Responsibility |
|---|---:|---|
| Identity | 3001 | Authentication, JWT, OTP, users and permissions |
| Tenant | 3002 | Organizations, branches and configurations |
| Catalog | 3003 | Medicines, barcodes and product information |
| Inventory | 3004 | Batches, FEFO, stock and transfers |
| Procurement | 3005 | Suppliers, purchase orders and GRNs |
| Sales | 3006 | POS, payments, prescriptions and claims |
| Notification | 3007 | Email, SMS and notifications |
| Reporting | 3008 | Analytics, audit logs and AI Copilot |

### Database Ownership

Each service maintains its own logical PostgreSQL database.

```text
PostgreSQL 16
│
├── medistock_identity
├── medistock_tenant
├── medistock_catalog
├── medistock_inventory
├── medistock_procurement
├── medistock_sales
├── medistock_notification
└── medistock_reporting
```

This separation establishes clear service boundaries and reduces direct database coupling.

---

## 🔐 Security and Multi-Tenancy

Security is implemented across the application, service, and database layers.

### Authentication

- Password hashing using scrypt.
- JWT-based authentication.
- Rotating refresh tokens.
- Refresh-token reuse detection.
- OTP-based account verification.
- Password recovery.
- Forced password changes for invited employees.

### Role-Based Access Control (RBAC)

Permissions are enforced at the API level.

Example permissions:

```text
pos:sell
inventory:recall
inventory:transfer
procurement:receive_grn
report:read
employee:manage
tenant:manage
```

Users can only access authorized operations and branches.

### PostgreSQL Row-Level Security

One of the most important architectural decisions in MediStock is enforcing tenant isolation directly inside PostgreSQL.

Instead of relying exclusively on application-level tenant filters, PostgreSQL RLS provides an additional database-level security boundary.

Two database roles are separated:

| Role | Responsibility |
|---|---|
| `medistock_migrator` | Schema migrations and database administration |
| `medistock_app` | Runtime application access with restricted privileges |

The runtime application role uses:

```sql
NOSUPERUSER NOBYPASSRLS
```

Tenant context is established inside transactions:

```sql
SELECT set_config(
    'app.current_tenant_id',
    $1,
    true
);
```

Tenant-scoped tables use PostgreSQL policies with `FORCE ROW LEVEL SECURITY` where applicable.

This provides defense in depth against accidental cross-tenant data exposure.

---

## ⚙️ Core Engineering Decisions

MediStock is designed around several important engineering principles.

### 1. FEFO Inventory Allocation

FEFO stands for First Expired, First Out.

Instead of allocating stock based on insertion order, inventory is selected using expiry dates.

```sql
ORDER BY
    expiry_date ASC,
    received_at ASC,
    id ASC
```

Eligible batches are locked using:

```sql
SELECT ...
FOR UPDATE;
```

This helps prevent concurrent transactions from allocating the same available stock.

Expired, quarantined, and recalled batches cannot be allocated for sales.

### 2. ACID Transactions

Critical inventory operations use database transactions to maintain consistency.

Examples include:

- Stock reservation.
- Stock deduction.
- Goods receipt confirmation.
- Stock transfer.
- Inventory reconciliation.
- POS checkout.

Database constraints additionally protect against invalid stock quantities.

### 3. Idempotent POS Checkout

Repeated checkout requests should not create duplicate transactions.

MediStock uses idempotency keys to protect important operations from accidental retries.

```http
POST /api/v1/sales/checkout
Idempotency-Key: unique-request-id
```

Checkout workflows are designed around stock reservation, payment processing, and compensating actions when downstream operations fail.

### 4. Event-Driven Communication

RabbitMQ provides asynchronous communication between services.

```text
Domain Service
      │
      ▼
 RabbitMQ
      │
      ├── Notification Consumer
      │
      └── Reporting Consumer
```

Infrastructure includes:

- `medistock.events` exchange.
- `medistock.dlq` dead-letter queue.
- Idempotent event consumers.
- Event-driven notifications.
- Reporting projections.

### 5. Purchase Orders vs. Goods Received Notes

Purchase orders represent supplier commitments, not physical inventory.

Stock becomes available only after a GRN is confirmed.

This distinction prevents ordered quantities from being incorrectly treated as received stock.

---

## 🇪🇹 Ethiopian Localization and Integrations

MediStock is designed with Ethiopian pharmacy operations in mind.

### Localization

- Ethiopian Birr (ETB).
- English and Amharic interfaces.
- Gregorian and Ethiopian calendar dates.
- Ethiopian TIN information.
- EFDA license metadata.
- VAT and tax configuration.
- 58mm and 80mm thermal receipts.

### Payment Integrations

| Provider | Purpose |
|---|---|
| Chapa | Payment processing |
| Telebirr Direct | Direct mobile payment integration |
| CBHI | Community-based health insurance billing |
| Corporate Insurance | Insurance claims and split billing |

### SMS and Email

- Ethio Telecom SIM-based SMS gateway.
- AfroMessage.
- SMTP email notifications.

External integrations require their respective provider credentials and configuration.

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Backend | Node.js 22, NestJS 11, TypeScript |
| Frontend | Next.js 16, React 19 |
| UI | Tailwind CSS v4, shadcn/ui |
| State Management | Zustand |
| Database | PostgreSQL 16 |
| ORM | Prisma 6 |
| Caching | Valkey 8 |
| Messaging | RabbitMQ 4 |
| API Gateway | NGINX |
| Containerization | Docker, Docker Compose |
| Orchestration | Kubernetes |
| Package Management | pnpm |
| Monorepo | Turborepo |
| CI/CD | GitHub Actions, GitLab CI |
| Container Security | Trivy |
| GitOps | ArgoCD |
| Infrastructure as Code | OpenTofu |
| Monitoring | Prometheus, Grafana |
| Logging | Loki |
| Tracing | OpenTelemetry, Tempo |
| Testing | Jest, Supertest, k6 |

---

## 📁 Project Structure

```text
medistock/
│
├── .github/
│   └── workflows/
│       └── ci-cd.yml
│
├── apps/
│   └── web/
│       ├── app/
│       ├── components/
│       └── public/
│
├── services/
│   ├── identity-service/
│   ├── tenant-service/
│   ├── catalog-service/
│   ├── inventory-service/
│   ├── procurement-service/
│   ├── sales-service/
│   ├── notification-service/
│   └── reporting-service/
│
├── packages/
│   ├── contracts/
│   ├── tenancy/
│   ├── observability/
│   └── messaging/
│
├── infra/
│   ├── postgres/
│   ├── nginx/
│   ├── observability/
│   ├── helm/
│   ├── argocd/
│   ├── opentofu/
│   ├── k6/
│   ├── docker-compose.yml
│   └── scripts/
│
├── docs/
│   ├── architecture/
│   └── DISASTER_RECOVERY_RUNBOOK.md
│
├── .env.example
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

Make sure the following tools are installed:

| Requirement | Version |
|---|---|
| Node.js | 22+ |
| pnpm | 9+ |
| Docker | Latest stable |
| Docker Compose | v2 |
| Git | Latest stable |

Recommended hardware:

- Minimum 8 GB RAM.
- 16 GB RAM recommended.
- At least 5 GB free disk space.

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
cd medistock
```

Replace the repository URL with your actual GitHub repository.

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Update the environment variables according to your local environment.

Never commit real passwords, API keys, database credentials, or private keys.

### 3. Start Infrastructure

```bash
chmod +x infra/postgres/01-init-databases.sh
chmod +x infra/scripts/*.sh

pnpm infra:up
```

This starts the core infrastructure:

- PostgreSQL.
- Valkey.
- RabbitMQ.
- NGINX.

### 4. Install Dependencies

```bash
pnpm install
```

### 5. Run Database Migrations

```bash
./infra/scripts/migrate-all.sh
```

### 6. Start Backend and Frontend Services

```bash
./infra/scripts/start-all.sh
```

### 7. Verify Application Health

```bash
./infra/scripts/check-health.sh
```

---

## 🌐 Application Endpoints

Once the application is running:

| Component | Local URL |
|---|---|
| Web Application | http://localhost:3000 |
| NGINX Gateway | http://localhost:8080 |
| Identity API Docs | http://localhost:3001/docs |
| Tenant API Docs | http://localhost:3002/docs |
| Catalog API Docs | http://localhost:3003/docs |
| Inventory API Docs | http://localhost:3004/docs |
| Procurement API Docs | http://localhost:3005/docs |
| Sales API Docs | http://localhost:3006/docs |
| Notification API Docs | http://localhost:3007/docs |
| Reporting API Docs | http://localhost:3008/docs |
| RabbitMQ Management | http://localhost:15672 |

---

## 🧪 Testing

Testing focuses on business correctness, tenant isolation, concurrency, and application reliability.

### Backend Unit Tests

```bash
pnpm --filter @medistock/tenant-service test

pnpm --filter @medistock/inventory-service test

pnpm --filter @medistock/procurement-service test
```

### Frontend Type Checking

```bash
pnpm --filter ./apps/web exec tsc --noEmit
```

### Frontend Production Build

```bash
pnpm --filter ./apps/web build
```

### Load Testing

```bash
k6 run infra/k6/pos-concurrency-loadtest.js
```

Important testing scenarios include:

- Cross-tenant data isolation.
- Concurrent stock allocation.
- Expired batch prevention.
- Duplicate checkout prevention.
- Inventory reservation and release.
- Purchase order and GRN consistency.
- API validation and authorization.

---

## 🔄 CI/CD and DevOps

MediStock is designed with automated delivery and infrastructure reproducibility in mind.

### CI/CD Pipeline

The GitHub Actions workflow is designed to automate:

1. Service discovery.
2. Dependency installation.
3. Database initialization.
4. Prisma migrations.
5. Automated testing.
6. Docker image building.
7. Trivy vulnerability scanning.
8. Container image publishing.
9. Deployment automation.

### Container Registry

Supported image publishing targets include:

- GitHub Container Registry (GHCR).
- Amazon Elastic Container Registry (ECR).

### Kubernetes and GitOps

The deployment architecture includes:

- Kubernetes Helm charts.
- ArgoCD applications.
- Automated application synchronization.
- Pre-deployment database migration jobs.
- Horizontal Pod Autoscaling.
- Environment-specific deployment configuration.

### Infrastructure as Code

OpenTofu configurations are provided for AWS infrastructure, including:

- VPC networking.
- Amazon EKS.
- RDS PostgreSQL.
- ECR.
- S3.
- ArgoCD deployment integration.

The goal is to make deployments repeatable, observable, and easier to maintain.

---

## 📊 Observability

Reliable systems require more than knowing whether a container is running.

MediStock includes an observability architecture for collecting and analyzing metrics, logs, and distributed traces.

| Tool | Responsibility |
|---|---|
| Prometheus | Metrics collection |
| Grafana | Monitoring dashboards |
| Loki | Centralized log aggregation |
| Tempo | Distributed trace storage |
| OpenTelemetry | Instrumentation and telemetry |
| OTel Collector | Telemetry collection and processing |

Start the observability stack:

```bash
docker compose \
  -f infra/observability/docker-compose.observability.yml \
  up -d
```

Grafana:

```text
http://localhost:3090
```

---

## ☁️ Deployment

MediStock is designed to support different deployment environments.

### Local Development

Docker Compose provides a reproducible development environment.

### Ubuntu VPS

The deployment configuration includes:

```text
infra/docker-compose.deploy.yml
infra/scripts/vps-deploy.sh
```

### Kubernetes on AWS

The cloud deployment architecture uses:

```text
OpenTofu
   │
   ▼
AWS VPC
   │
   ├── EKS
   ├── RDS PostgreSQL
   ├── ECR
   └── S3
        │
        ▼
      ArgoCD
        │
        ▼
   MediStock Services
```

Deployment configuration is maintained separately from application source code.

---

## ♻️ Disaster Recovery

Database reliability and recoverability are important parts of the platform.

A backup and verification script is provided:

```bash
./infra/scripts/backup-and-verify.sh \
  medistock-postgres \
  ./backups
```

Disaster recovery documentation:

```text
docs/DISASTER_RECOVERY_RUNBOOK.md
```

The recovery strategy focuses on:

- Database backups.
- Backup verification.
- Restoration procedures.
- Service recovery.
- Infrastructure recovery.
- Operational documentation.

---

## 🗺️ Roadmap

The following areas represent ongoing development and future improvements.

- [ ] Complete end-to-end integration testing.
- [ ] Expand Kubernetes production deployment automation.
- [ ] Improve distributed tracing and service dashboards.
- [ ] Implement advanced inventory forecasting.
- [ ] Expand pharmacy analytics.
- [ ] Improve mobile and POS client support.
- [ ] Expand Ethiopian payment integrations.
- [ ] Strengthen performance and concurrency testing.
- [ ] Improve disaster recovery automation.
- [ ] Validate regulatory and operational requirements for production use.

---

## 🤝 Contributing

Contributions, suggestions, and technical discussions are welcome.

If you would like to contribute:

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Add or update tests.
5. Submit a pull request.

```bash
git checkout -b feature/your-feature
git add .
git commit -m "feat: add your feature"
git push origin feature/your-feature
```

---

## ⚖️ Regulatory Considerations

MediStock is a software engineering project and does not replace professional pharmacy, clinical, or regulatory oversight.

Before commercial deployment, pharmacy workflows, controlled-substance handling, tax calculations, fiscal integrations, and data retention requirements must be validated against current Ethiopian regulations and applicable EFDA and Ministry of Revenue requirements.

---

## 👩‍💻 Author

**Reem Abdella**

Computer Science | Software Engineering | DevOps | Site Reliability Engineering

Building reliable, scalable, and secure systems through software engineering and infrastructure automation.

- GitHub: https://github.com/Remmaabde
- LinkedIn: https://www.linkedin.com/in/reem-abdella/

---

## 📄 License

See the repository's `LICENSE` file for licensing terms.

---

<p align="center">
  <b>MediStock — Making Pharmacy Operations Smarter, Safer, and More Reliable.</b>
  <br/>
  Built with engineering, automation, and scalability in mind. 🇪🇹
</p>
