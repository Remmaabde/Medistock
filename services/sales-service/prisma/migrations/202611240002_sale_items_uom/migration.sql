ALTER TABLE "sale_items"
  ADD COLUMN "unit_type" TEXT NOT NULL DEFAULT 'UNIT',
  ADD COLUMN "conversion_factor" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "base_quantity_deducted" INTEGER NOT NULL DEFAULT 1;
