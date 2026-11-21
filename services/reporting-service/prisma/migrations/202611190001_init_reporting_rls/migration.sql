CREATE TABLE "daily_sales_summaries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "summary_date" DATE NOT NULL,
  "order_count" INTEGER NOT NULL DEFAULT 0,
  "gross_sales_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "discount_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "tax_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "net_sales_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "refund_total_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "cash_total_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "telebirr_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "other_digital_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "daily_sales_summaries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "daily_sales_summary_uniq" ON "daily_sales_summaries"("tenant_id", "branch_id", "summary_date");
CREATE INDEX "daily_sales_summary_date_idx" ON "daily_sales_summaries"("tenant_id", "summary_date");

CREATE TABLE "audit_trail_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
  "event_type" TEXT NOT NULL,
  "correlation_id" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "audit_trail_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "audit_trail_event_uniq" ON "audit_trail_entries"("event_id");
CREATE INDEX "audit_trail_tenant_date_idx" ON "audit_trail_entries"("tenant_id", "occurred_at");

CREATE TABLE "processed_events" (
  "event_id" UUID NOT NULL,
  "event_type" TEXT NOT NULL,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "processed_events_pkey" PRIMARY KEY ("event_id")
);

ALTER TABLE "daily_sales_summaries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "daily_sales_summaries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_daily_sales_summaries" ON "daily_sales_summaries"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "audit_trail_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_trail_entries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_audit_trail_entries" ON "audit_trail_entries"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
