CREATE TABLE "prescriptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "rx_code" TEXT NOT NULL,
  "patient_name" TEXT NOT NULL,
  "patient_phone" TEXT,
  "doctor_name" TEXT NOT NULL,
  "doctor_license" TEXT,
  "diagnosis_notes" TEXT,
  "dosage_instructions" TEXT NOT NULL,
  "refill_reminder_date" DATE,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "items" JSONB NOT NULL,
  "dispensed_sale_id" UUID,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "prescriptions_tenant_rx_uniq" ON "prescriptions"("tenant_id", "rx_code");
CREATE INDEX "prescriptions_tenant_branch_idx" ON "prescriptions"("tenant_id", "branch_id", "created_at");

ALTER TABLE "prescriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "prescriptions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_prescriptions" ON "prescriptions"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
