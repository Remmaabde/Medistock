ALTER TABLE "medicines"
  ADD COLUMN "strips_per_box" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "units_per_strip" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "allow_loose_dispensing" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "box_price_etb" NUMERIC(12,2),
  ADD COLUMN "strip_price_etb" NUMERIC(12,2),
  ADD COLUMN "unit_price_etb" NUMERIC(12,2),
  ADD CONSTRAINT "medicines_strips_per_box_chk" CHECK ("strips_per_box" >= 1),
  ADD CONSTRAINT "medicines_units_per_strip_chk" CHECK ("units_per_strip" >= 1);

-- Configure realistic multi-unit packs on seeded Ethiopian baseline medicines
UPDATE "medicines"
SET "strips_per_box" = 10, "units_per_strip" = 10, "allow_loose_dispensing" = true,
    "box_price_etb" = 1400.00, "strip_price_etb" = 145.00, "unit_price_etb" = 15.00
WHERE "sku" = 'ETH-AMX-500';

UPDATE "medicines"
SET "strips_per_box" = 10, "units_per_strip" = 10, "allow_loose_dispensing" = true,
    "box_price_etb" = 420.00, "strip_price_etb" = 45.00, "unit_price_etb" = 5.00
WHERE "sku" = 'ETH-PCM-500';

UPDATE "medicines"
SET "strips_per_box" = 1, "units_per_strip" = 24, "allow_loose_dispensing" = false,
    "box_price_etb" = 320.00, "strip_price_etb" = 320.00, "unit_price_etb" = NULL
WHERE "sku" = 'ETH-ART-20';

UPDATE "medicines"
SET "strips_per_box" = 10, "units_per_strip" = 10, "allow_loose_dispensing" = true,
    "box_price_etb" = 1050.00, "strip_price_etb" = 110.00, "unit_price_etb" = 12.00
WHERE "sku" = 'ETH-OMP-20';

UPDATE "medicines"
SET "strips_per_box" = 5, "units_per_strip" = 1, "allow_loose_dispensing" = true,
    "box_price_etb" = 1850.00, "strip_price_etb" = 380.00, "unit_price_etb" = 380.00
WHERE "sku" = 'ETH-INS-100';
