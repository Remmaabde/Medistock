ALTER TABLE "purchase_orders"
  ADD COLUMN "payment_terms_days" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "amount_paid_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "balance_due_etb" NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "due_date" DATE,
  ADD COLUMN "payment_status" TEXT NOT NULL DEFAULT 'UNPAID';

CREATE TABLE "supplier_payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "purchase_order_id" UUID NOT NULL,
  "amount_etb" NUMERIC(14,2) NOT NULL,
  "payment_method" TEXT NOT NULL,
  "reference" TEXT,
  "paid_by" UUID NOT NULL,
  "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_payments_amt_chk" CHECK ("amount_etb" > 0),
  CONSTRAINT "supplier_payments_po_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "supplier_payments_po_idx" ON "supplier_payments"("purchase_order_id", "paid_at");

ALTER TABLE "supplier_payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_payments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_supplier_payments" ON "supplier_payments"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
