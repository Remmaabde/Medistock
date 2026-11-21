CREATE TABLE "suppliers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tin_number" TEXT,
  "efda_license_number" TEXT,
  "contact_person" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "city" TEXT,
  "payment_terms" TEXT NOT NULL DEFAULT 'NET_30',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "suppliers_tenant_code_uniq" ON "suppliers"("tenant_id", "code");
CREATE INDEX "suppliers_tenant_idx" ON "suppliers"("tenant_id");

CREATE TABLE "purchase_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "po_number" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "expected_delivery_date" DATE,
  "total_estimated_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_orders_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "purchase_orders_tenant_po_uniq" ON "purchase_orders"("tenant_id", "po_number");
CREATE INDEX "purchase_orders_tenant_branch_idx" ON "purchase_orders"("tenant_id", "branch_id");

CREATE TABLE "purchase_order_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "purchase_order_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "quantity_ordered" INTEGER NOT NULL,
  "quantity_received" INTEGER NOT NULL DEFAULT 0,
  "unit_cost_etb" NUMERIC(12,2) NOT NULL,
  CONSTRAINT "po_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "po_items_qty_chk" CHECK ("quantity_ordered" > 0 AND "quantity_received" >= 0),
  CONSTRAINT "po_items_po_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "po_items_po_idx" ON "purchase_order_items"("purchase_order_id");

CREATE TABLE "goods_receipts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "purchase_order_id" UUID,
  "grn_number" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "supplier_invoice_number" TEXT,
  "total_cost_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "received_by" UUID NOT NULL,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "grn_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON UPDATE CASCADE,
  CONSTRAINT "grn_po_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "grn_tenant_number_uniq" ON "goods_receipts"("tenant_id", "grn_number");
CREATE UNIQUE INDEX "grn_tenant_idempotency_uniq" ON "goods_receipts"("tenant_id", "idempotency_key");
CREATE INDEX "grn_tenant_branch_idx" ON "goods_receipts"("tenant_id", "branch_id");

CREATE TABLE "goods_receipt_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "goods_receipt_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "manufacturing_date" DATE,
  "expiry_date" DATE NOT NULL,
  "quantity_received" INTEGER NOT NULL,
  "unit_cost_etb" NUMERIC(12,2) NOT NULL,
  "inventory_batch_id" UUID,
  CONSTRAINT "grn_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "grn_items_qty_chk" CHECK ("quantity_received" > 0),
  CONSTRAINT "grn_items_grn_fkey" FOREIGN KEY ("goods_receipt_id") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "grn_items_grn_idx" ON "goods_receipt_items"("goods_receipt_id");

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

-- Row-Level Security on all tenant tables
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_suppliers_isolation" ON "suppliers"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "purchase_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_po_isolation" ON "purchase_orders"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "purchase_order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_order_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_po_items_isolation" ON "purchase_order_items"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "goods_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "goods_receipts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_grn_isolation" ON "goods_receipts"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "goods_receipt_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "goods_receipt_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_grn_items_isolation" ON "goods_receipt_items"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
