CREATE TABLE "payment_webhook_routes" (
  "tx_ref" TEXT NOT NULL,
  "tenant_id" UUID NOT NULL,
  "provider" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_webhook_routes_pkey" PRIMARY KEY ("tx_ref")
);

CREATE TABLE "payment_intents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "provider" TEXT NOT NULL,
  "tx_ref" TEXT NOT NULL,
  "amount_etb" NUMERIC(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'ETB',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "checkout_url" TEXT,
  "provider_reference" TEXT,
  "raw_payload" JSONB,
  "sales_order_id" UUID,
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_intents_amount_chk" CHECK ("amount_etb" > 0)
);

CREATE UNIQUE INDEX "payment_intents_tx_ref_uniq" ON "payment_intents"("tx_ref");
CREATE INDEX "payment_intents_tenant_status_idx" ON "payment_intents"("tenant_id", "status");

ALTER TABLE "sales_orders" ADD COLUMN "payment_intent_tx_ref" TEXT;

ALTER TABLE "payment_intents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_intents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rls_payment_intents" ON "payment_intents"
  USING ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
