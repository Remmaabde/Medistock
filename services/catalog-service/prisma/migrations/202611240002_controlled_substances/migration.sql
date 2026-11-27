ALTER TABLE "medicines"
  ADD COLUMN "is_controlled_substance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "schedule_class" TEXT NOT NULL DEFAULT 'NONE';

ALTER TABLE "medicines" NO FORCE ROW LEVEL SECURITY;

INSERT INTO "medicines" (
  "tenant_id", "category_id", "sku", "generic_name", "brand_name", "strength", "dosage_form",
  "manufacturer", "barcode", "prescription_class", "is_controlled_substance", "schedule_class",
  "storage_condition", "efda_registration_ref", "base_unit", "pack_unit", "units_per_pack",
  "strips_per_box", "units_per_strip", "allow_loose_dispensing",
  "selling_price_etb", "box_price_etb", "strip_price_etb", "unit_price_etb", "tax_code", "reorder_level"
) VALUES
  (NULL, '10000000-0000-4000-8000-000000000002', 'ETH-TRM-50', 'Tramadol HCl', 'Tramal', '50mg', 'CAPSULE', 'EPHARM Ethiopia', '6291041500811', 'PSYCHOTROPIC', true, 'PSYCHOTROPIC', 'ROOM_TEMP_15_25', 'EFDA-CTRL-2001', 'Capsule', 'Strip', 10, 10, 10, true, 18.00, 1650.00, 175.00, 18.00, 'EXEMPT_0', 20),
  (NULL, '10000000-0000-4000-8000-000000000002', 'ETH-MRP-10', 'Morphine Sulfate', 'Morphine', '10mg', 'TABLET', 'Approved Importer', '6291041500822', 'CONTROLLED_NARCOTIC', true, 'NARCOTIC', 'ROOM_TEMP_15_25', 'EFDA-NARC-2002', 'Tablet', 'Strip', 10, 5, 10, true, 45.00, 2100.00, 440.00, 45.00, 'EXEMPT_0', 10),
  (NULL, '10000000-0000-4000-8000-000000000005', 'ETH-DZP-5', 'Diazepam', 'Valium', '5mg', 'TABLET', 'EPHARM Ethiopia', '6291041500833', 'PSYCHOTROPIC', true, 'PSYCHOTROPIC', 'ROOM_TEMP_15_25', 'EFDA-PSY-2003', 'Tablet', 'Strip', 10, 10, 10, true, 10.00, 900.00, 95.00, 10.00, 'EXEMPT_0', 20);

ALTER TABLE "medicines" FORCE ROW LEVEL SECURITY;
