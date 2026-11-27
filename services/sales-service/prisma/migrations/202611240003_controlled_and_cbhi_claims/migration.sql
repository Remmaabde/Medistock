ALTER TABLE "sales_orders"
  ADD COLUMN "patient_national_id" TEXT,
  ADD COLUMN "prescriber_name" TEXT,
  ADD COLUMN "prescriber_license" TEXT,
  ADD COLUMN "cashier_email" TEXT,
  ADD COLUMN "payer_org_name" TEXT,
  ADD COLUMN "member_insurance_id" TEXT,
  ADD COLUMN "coverage_percent" INTEGER,
  ADD COLUMN "insurer_amount_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "patient_copay_amount_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "copay_payment_method" TEXT,
  ADD COLUMN "claim_status" TEXT NOT NULL DEFAULT 'NOT_APPLICABLE',
  ADD COLUMN "settled_at" TIMESTAMP(3),
  ADD COLUMN "settlement_reference" TEXT;

ALTER TABLE "sale_items"
  ADD COLUMN "is_controlled_substance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "schedule_class" TEXT NOT NULL DEFAULT 'NONE';

CREATE INDEX "sales_orders_claims_idx" ON "sales_orders"("tenant_id", "claim_status", "payer_org_name", "created_at");
