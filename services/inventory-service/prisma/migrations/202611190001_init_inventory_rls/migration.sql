CREATE TABLE "batches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "supplier_id" UUID,
  "batch_number" TEXT NOT NULL,
  "manufacturing_date" DATE,
  "expiry_date" DATE NOT NULL,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "purchase_price_etb" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "quantity_received" INTEGER NOT NULL,
  "quantity_available" INTEGER NOT NULL,
  "quantity_reserved" INTEGER NOT NULL DEFAULT 0,
  "quantity_damaged" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "quarantine_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batches_qty_non_negative_chk" CHECK (
    "quantity_received" >= 0 AND
    "quantity_available" >= 0 AND
    "quantity_reserved" >= 0 AND
    "quantity_damaged" >= 0
  ),
  CONSTRAINT "batches_price_non_negative_chk" CHECK ("purchase_price_etb" >= 0)
);

CREATE INDEX "batches_fefo_idx" ON "batches"("tenant_id", "branch_id", "medicine_id", "status", "expiry_date");
CREATE INDEX "batches_tenant_batch_num_idx" ON "batches"("tenant_id", "batch_number");

CREATE TABLE "stock_reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "reservation_ref" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RESERVED',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_reservations_qty_positive_chk" CHECK ("quantity" > 0),
  CONSTRAINT "stock_reservations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "stock_reservations_idempotent_uniq" ON "stock_reservations"("tenant_id", "reservation_ref", "batch_id");
CREATE INDEX "stock_reservations_ref_idx" ON "stock_reservations"("tenant_id", "reservation_ref");

CREATE TABLE "stock_movements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "movement_type" TEXT NOT NULL,
  "quantity_delta" INTEGER NOT NULL,
  "balance_after" INTEGER NOT NULL,
  "reference_type" TEXT,
  "reference_id" TEXT,
  "reason" TEXT,
  "actor_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_movements_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "stock_movements_branch_created_idx" ON "stock_movements"("tenant_id", "branch_id", "created_at");
CREATE INDEX "stock_movements_batch_created_idx" ON "stock_movements"("batch_id", "created_at");

CREATE TABLE "medicine_recalls" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "medicine_id" UUID,
  "batch_number" TEXT NOT NULL,
  "efda_reference" TEXT,
  "recall_reason" TEXT NOT NULL,
  "affected_batch_count" INTEGER NOT NULL DEFAULT 0,
  "total_quarantined_qty" INTEGER NOT NULL DEFAULT 0,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "medicine_recalls_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "medicine_recalls_tenant_created_idx" ON "medicine_recalls"("tenant_id", "created_at");

CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "event_type" TEXT NOT NULL,
  "event_version" TEXT NOT NULL DEFAULT '1.0',
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID,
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

ALTER TABLE "batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "batches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_batches_isolation" ON "batches"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "stock_reservations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_reservations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_stock_reservations_isolation" ON "stock_reservations"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_movements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_stock_movements_isolation" ON "stock_movements"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "medicine_recalls" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medicine_recalls" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_medicine_recalls_isolation" ON "medicine_recalls"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
