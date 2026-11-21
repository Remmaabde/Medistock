CREATE TABLE "organizations" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "legal_name" TEXT,
  "tin_number" TEXT,
  "efda_license_number" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "country" TEXT NOT NULL DEFAULT 'ET',
  "default_currency" TEXT NOT NULL DEFAULT 'ETB',
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Addis_Ababa',
  "default_locale" TEXT NOT NULL DEFAULT 'en',
  "calendar_mode" TEXT NOT NULL DEFAULT 'DUAL',
  "receipt_footer_en" TEXT,
  "receipt_footer_am" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "branches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "city" TEXT,
  "sub_city" TEXT,
  "woreda" TEXT,
  "phone" TEXT,
  "efda_branch_license" TEXT,
  "is_main_branch" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "branches_tenant_id_code_key" ON "branches"("tenant_id", "code");
CREATE INDEX "branches_tenant_id_idx" ON "branches"("tenant_id");

CREATE TABLE "tenant_tax_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "rate_percent" NUMERIC(5,2) NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_tax_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tenant_tax_configs_rate_check" CHECK ("rate_percent" >= 0 AND "rate_percent" <= 100),
  CONSTRAINT "tenant_tax_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "tenant_tax_configs_tenant_id_code_key" ON "tenant_tax_configs"("tenant_id", "code");
CREATE INDEX "tenant_tax_configs_tenant_id_idx" ON "tenant_tax_configs"("tenant_id");

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_type" TEXT NOT NULL,
  "event_version" TEXT NOT NULL DEFAULT '1.0',
  "tenant_id" UUID NOT NULL,
  "correlation_id" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMP(3),
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "outbox_events_published_at_occurred_at_idx" ON "outbox_events"("published_at", "occurred_at");

-- ============================================================
-- PostgreSQL Row-Level Security (Strict Multi-Tenant Isolation)
-- ============================================================

ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organizations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_organizations_isolation" ON "organizations"
  USING ("id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_branches_isolation" ON "branches"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "tenant_tax_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_tax_configs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_tenant_tax_configs_isolation" ON "tenant_tax_configs"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
