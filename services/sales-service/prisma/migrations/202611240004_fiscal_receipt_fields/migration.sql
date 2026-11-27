ALTER TABLE "sales_orders"
  ADD COLUMN "fiscal_receipt_number" TEXT,
  ADD COLUMN "fiscal_bridge_status" TEXT DEFAULT 'NOT_CONFIGURED';
