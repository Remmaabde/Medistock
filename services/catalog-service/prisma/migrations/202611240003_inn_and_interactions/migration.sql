CREATE INDEX "medicines_inn_lookup_idx" ON "medicines"("generic_name", "strength", "dosage_form");

CREATE TABLE "drug_interactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ingredient_a" TEXT NOT NULL,
  "ingredient_b" TEXT NOT NULL,
  "severity" TEXT NOT NULL,
  "warning_message" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "drug_interactions_pkey" PRIMARY KEY ("id")
);

INSERT INTO "drug_interactions" ("ingredient_a", "ingredient_b", "severity", "warning_message") VALUES
  ('Tramadol', 'Diazepam', 'MAJOR', 'Combined CNS & respiratory depression risk. Verify prescriber dose and counsel patient against sedation.'),
  ('Morphine', 'Diazepam', 'MAJOR', 'Severe respiratory depression and overdose risk when opioids are combined with benzodiazepines.'),
  ('Warfarin', 'Aspirin', 'MAJOR', 'Significantly increased bleeding risk. Consult prescriber before dispensing together.'),
  ('Warfarin', 'Ibuprofen', 'MAJOR', 'NSAIDs increase GI bleeding risk and potentiate Warfarin anticoagulation.'),
  ('Metformin', 'Ciprofloxacin', 'MODERATE', 'Fluoroquinolones can alter blood glucose levels in diabetic patients taking Metformin.'),
  ('Omeprazole', 'Clopidogrel', 'MODERATE', 'Omeprazole may reduce antiplatelet effectiveness of Clopidogrel; consider Pantoprazole alternative.'),
  ('Ciprofloxacin', 'Calcium', 'MODERATE', 'Take Ciprofloxacin at least 2 hours before or 6 hours after mineral supplements/antacids.');
