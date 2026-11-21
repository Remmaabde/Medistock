CREATE TABLE "sales_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "receipt_number" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "cashier_id" UUID NOT NULL,
  "customer_name" TEXT,
  "customer_phone" TEXT,
  "prescription_ref" TEXT,
  "subtotal_etb" NUMERIC(14,2) NOT NULL,
  "discount_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "tax_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "total_etb" NUMERIC(14,2) NOT NULL,
  "payment_method" TEXT NOT NULL,
  "payment_reference" TEXT,
  "amount_tendered" NUMERIC(14,2),
  "change_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_orders_amounts_chk" CHECK ("subtotal_etb" >= 0 AND "discount_etb" >= 0 AND "tax_etb" >= 0 AND "total_etb" >= 0)
);
CREATE UNIQUE INDEX "sales_orders_receipt_uniq" ON "sales_orders"("tenant_id", "branch_id", "receipt_number");
CREATE UNIQUE INDEX "sales_orders_idem_uniq" ON "sales_orders"("tenant_id", "idempotency_key");
CREATE INDEX "sales_orders_branch_created_idx" ON "sales_orders"("tenant_id", "branch_id", "created_at");

CREATE TABLE "sale_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "sales_order_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "medicine_name" TEXT NOT NULL,
  "strength" TEXT NOT NULL,
  "tax_code" TEXT NOT NULL,
  "tax_rate_percent" NUMERIC(5,2) NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price_etb" NUMERIC(12,2) NOT NULL,
  "line_tax_etb" NUMERIC(12,2) NOT NULL,
  "line_total_etb" NUMERIC(14,2) NOT NULL,
  CONSTRAINT "sale_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sale_items_qty_chk" CHECK ("quantity" > 0),
  CONSTRAINT "sale_items_order_fkey" FOREIGN KEY ("sales_order_id") REFERENCES "sales_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "sale_items_order_idx" ON "sale_items"("sales_order_id");

CREATE TABLE "sale_batch_allocations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "sales_order_id" UUID NOT NULL,
  "sale_item_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "expiry_date" DATE NOT NULL,
  "quantity" INTEGER NOT NULL,
  CONSTRAINT "sale_batch_allocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sale_batch_allocations_qty_chk" CHECK ("quantity" > 0),
  CONSTRAINT "sale_batch_allocations_item_fkey" FOREIGN KEY ("sale_item_id") REFERENCES "sale_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "sale_batch_allocations_order_idx" ON "sale_batch_allocations"("sales_order_id");

CREATE TABLE "sales_returns" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "sales_order_id" UUID NOT NULL,
  "return_number" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "refund_method" TEXT NOT NULL,
  "refund_total_etb" NUMERIC(14,2) NOT NULL,
  "processed_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sales_returns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_returns_order_fkey" FOREIGN KEY ("sales_order_id") REFERENCES "sales_orders"("id") ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sales_returns_number_uniq" ON "sales_returns"("tenant_id", "return_number");
CREATE UNIQUE INDEX "sales_returns_idem_uniq" ON "sales_returns"("tenant_id", "idempotency_key");
CREATE INDEX "sales_returns_branch_idx" ON "sales_returns"("tenant_id", "branch_id");

CREATE TABLE "sales_return_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "sales_return_id" UUID NOT NULL,
  "sale_item_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "quantity_returned" INTEGER NOT NULL,
  "condition" TEXT NOT NULL,
  "refund_amount_etb" NUMERIC(14,2) NOT NULL,
  CONSTRAINT "sales_return_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sales_return_items_qty_chk" CHECK ("quantity_returned" > 0),
  CONSTRAINT "sales_return_items_ret_fkey" FOREIGN KEY ("sales_return_id") REFERENCES "sales_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sales_return_items_item_fkey" FOREIGN KEY ("sale_item_id") REFERENCES "sale_items"("id") ON UPDATE CASCADE
);
CREATE INDEX "sales_return_items_ret_idx" ON "sales_return_items"("sales_return_id");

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

-- Row-Level Security on all Sales tables
ALTER TABLE "sales_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_sales_orders" ON "sales_orders"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sale_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sale_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_sale_items" ON "sale_items"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sale_batch_allocations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sale_batch_allocations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_sale_batch_allocations" ON "sale_batch_allocations"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sales_returns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales_returns" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_sales_returns" ON "sales_returns"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "sales_return_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales_return_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_sales_return_items" ON "sales_return_items"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
