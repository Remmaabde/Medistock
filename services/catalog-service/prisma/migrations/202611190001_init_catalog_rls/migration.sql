CREATE TABLE "medicine_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "medicine_categories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "medicine_categories_tenant_id_idx" ON "medicine_categories"("tenant_id");
CREATE UNIQUE INDEX "medicine_categories_tenant_code_uniq" ON "medicine_categories"("tenant_id", "code") WHERE "tenant_id" IS NOT NULL;
CREATE UNIQUE INDEX "medicine_categories_global_code_uniq" ON "medicine_categories"("code") WHERE "tenant_id" IS NULL;

CREATE TABLE "medicines" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID,
  "category_id" UUID,
  "sku" TEXT,
  "generic_name" TEXT NOT NULL,
  "brand_name" TEXT,
  "strength" TEXT NOT NULL,
  "dosage_form" TEXT NOT NULL,
  "manufacturer" TEXT,
  "barcode" TEXT,
  "prescription_class" TEXT NOT NULL DEFAULT 'OTC',
  "storage_condition" TEXT NOT NULL DEFAULT 'ROOM_TEMP_15_25',
  "efda_registration_ref" TEXT,
  "base_unit" TEXT NOT NULL DEFAULT 'Tablet',
  "pack_unit" TEXT,
  "units_per_pack" INTEGER NOT NULL DEFAULT 1,
  "selling_price_etb" NUMERIC(12,2) NOT NULL DEFAULT 0,
  "tax_code" TEXT NOT NULL DEFAULT 'EXEMPT_0',
  "reorder_level" INTEGER NOT NULL DEFAULT 10,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "medicines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "medicines_units_per_pack_chk" CHECK ("units_per_pack" >= 1),
  CONSTRAINT "medicines_price_chk" CHECK ("selling_price_etb" >= 0),
  CONSTRAINT "medicines_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "medicine_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "medicines_tenant_id_idx" ON "medicines"("tenant_id");
CREATE INDEX "medicines_barcode_idx" ON "medicines"("barcode");
CREATE INDEX "medicines_generic_name_idx" ON "medicines"("generic_name");
CREATE UNIQUE INDEX "medicines_tenant_barcode_uniq" ON "medicines"("tenant_id", "barcode") WHERE "tenant_id" IS NOT NULL AND "barcode" IS NOT NULL;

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

-- Seed Global Ethiopian Essential Baseline Categories & Medicines (tenant_id IS NULL)
INSERT INTO "medicine_categories" ("id", "tenant_id", "code", "name", "description") VALUES
  ('10000000-0000-4000-8000-000000000001', NULL, 'ANTIBIOTICS', 'Antibiotics & Anti-Infectives', 'Bacterial & antimicrobial agents'),
  ('10000000-0000-4000-8000-000000000002', NULL, 'ANALGESICS', 'Analgesics & Antipyretics', 'Pain relief and fever management'),
  ('10000000-0000-4000-8000-000000000003', NULL, 'ANTIMALARIAL', 'Antimalarials', 'Malaria treatment protocols'),
  ('10000000-0000-4000-8000-000000000004', NULL, 'ENDOCRINE', 'Diabetes & Endocrine', 'Insulins and oral hypoglycemics'),
  ('10000000-0000-4000-8000-000000000005', NULL, 'GI_TRACT', 'Gastrointestinal', 'PPIs, ORS, and GI agents'),
  ('10000000-0000-4000-8000-000000000006', NULL, 'MEDICAL_DEVICES', 'Medical Devices & Supplies', 'Thermometers, syringes, diagnostics');

INSERT INTO "medicines" (
  "tenant_id", "category_id", "sku", "generic_name", "brand_name", "strength", "dosage_form",
  "manufacturer", "barcode", "prescription_class", "storage_condition", "efda_registration_ref",
  "base_unit", "pack_unit", "units_per_pack", "selling_price_etb", "tax_code", "reorder_level"
) VALUES
  (NULL, '10000000-0000-4000-8000-000000000001', 'ETH-AMX-500', 'Amoxicillin', 'Amoxil', '500mg', 'CAPSULE', 'EPHARM Ethiopia', '6291041500213', 'PRESCRIPTION_ONLY', 'ROOM_TEMP_15_25', 'EFDA-REF-1001', 'Capsule', 'Strip', 10, 145.00, 'EXEMPT_0', 30),
  (NULL, '10000000-0000-4000-8000-000000000002', 'ETH-PCM-500', 'Paracetamol', 'Panadol', '500mg', 'TABLET', 'Cadila Ethiopia', '6291041500999', 'OTC', 'ROOM_TEMP_15_25', 'EFDA-REF-1002', 'Tablet', 'Strip', 10, 45.00, 'EXEMPT_0', 50),
  (NULL, '10000000-0000-4000-8000-000000000003', 'ETH-ART-20', 'Artemether / Lumefantrine', 'Coartem', '20mg/120mg', 'TABLET', 'Novartis', '6291041500333', 'PRESCRIPTION_ONLY', 'ROOM_TEMP_15_25', 'EFDA-REF-1003', 'Tablet', 'Blister', 24, 320.00, 'EXEMPT_0', 20),
  (NULL, '10000000-0000-4000-8000-000000000005', 'ETH-OMP-20', 'Omeprazole', 'Losec', '20mg', 'CAPSULE', 'Julphar Ethiopia', '6291041500444', 'OTC', 'ROOM_TEMP_15_25', 'EFDA-REF-1004', 'Capsule', 'Strip', 10, 110.00, 'EXEMPT_0', 25),
  (NULL, '10000000-0000-4000-8000-000000000004', 'ETH-INS-100', 'Insulin Glargine', 'Lantus SoloStar', '100IU/ml', 'INJECTION', 'Sanofi', '6291041500555', 'PRESCRIPTION_ONLY', 'COLD_CHAIN_2_8', 'EFDA-REF-1005', 'Pen', 'Box', 5, 1850.00, 'EXEMPT_0', 10),
  (NULL, '10000000-0000-4000-8000-000000000005', 'ETH-ORS-01', 'Oral Rehydration Salts (ORS)', 'Lemlem ORS', '20.5g/L', 'OTHER', 'EPHARM Ethiopia', '6291041500666', 'OTC', 'ROOM_TEMP_15_25', 'EFDA-REF-1006', 'Sachet', 'Box', 20, 25.00, 'EXEMPT_0', 40),
  (NULL, '10000000-0000-4000-8000-000000000006', 'ETH-DEV-THM', 'Digital Clinical Thermometer', 'MediCheck', 'Standard', 'MEDICAL_DEVICE', 'Omron', '6291041500777', 'OTC', 'ROOM_TEMP_15_25', NULL, 'Piece', 'Box', 1, 420.00, 'VAT_15', 10);

-- ============================================================
-- PostgreSQL Row-Level Security (Read Global OR Own Tenant; Write ONLY Own Tenant)
-- ============================================================

ALTER TABLE "medicine_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medicine_categories" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_medicine_categories_read" ON "medicine_categories"
  FOR SELECT
  USING (
    "tenant_id" IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );
CREATE POLICY "rls_medicine_categories_write" ON "medicine_categories"
  FOR ALL
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

ALTER TABLE "medicines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "medicines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_medicines_read" ON "medicines"
  FOR SELECT
  USING (
    "tenant_id" IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );
CREATE POLICY "rls_medicines_write" ON "medicines"
  FOR ALL
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
