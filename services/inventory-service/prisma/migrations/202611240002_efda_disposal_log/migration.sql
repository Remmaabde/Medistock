CREATE TABLE "batch_disposals" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "batch_id" UUID NOT NULL,
  "medicine_id" UUID NOT NULL,
  "batch_number" TEXT NOT NULL,
  "quantity_disposed" INTEGER NOT NULL,
  "disposal_method" TEXT NOT NULL,
  "efda_certificate_ref" TEXT,
  "witness_name" TEXT NOT NULL,
  "notes" TEXT,
  "disposed_by" UUID NOT NULL,
  "disposed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "batch_disposals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_disposals_qty_chk" CHECK ("quantity_disposed" > 0)
);

CREATE INDEX "batch_disposals_tenant_idx" ON "batch_disposals"("tenant_id", "disposed_at");

ALTER TABLE "batch_disposals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "batch_disposals" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_batch_disposals" ON "batch_disposals"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
