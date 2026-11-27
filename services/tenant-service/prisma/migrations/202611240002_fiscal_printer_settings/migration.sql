ALTER TABLE "organizations"
  ADD COLUMN "receipt_paper_width" TEXT NOT NULL DEFAULT '80mm',
  ADD COLUMN "fiscal_printer_url" TEXT;
