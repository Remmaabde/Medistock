CREATE TABLE "stock_transfers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "transfer_number" TEXT NOT NULL,
  "source_branch_id" UUID NOT NULL,
  "destination_branch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "source_batch_id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "expiry_date" DATE NOT NULL,
  "purchase_price_etb" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "quantity" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'IN_TRANSIT',
  "notes" TEXT,
  "requested_by" UUID NOT NULL,
  "received_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "received_at" TIMESTAMP(3),
  CONSTRAINT "stock_transfers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "stock_transfers_qty_chk" CHECK ("quantity" > 0),
  CONSTRAINT "stock_transfers_diff_branches_chk" CHECK ("source_branch_id" <> "destination_branch_id")
);

CREATE UNIQUE INDEX "stock_transfers_number_uniq" ON "stock_transfers"("tenant_id", "transfer_number");
CREATE INDEX "stock_transfers_tenant_status_idx" ON "stock_transfers"("tenant_id", "status", "created_at");

ALTER TABLE "stock_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_transfers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_stock_transfers" ON "stock_transfers"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
