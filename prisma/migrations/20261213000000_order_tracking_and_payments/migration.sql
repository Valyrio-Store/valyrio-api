-- Order tracking, delivery data, PayPal payment snapshots and exact money columns.
-- Existing orders are kept: they were all paid through PayPal, so they become
-- `delivered` PayPal orders (they are more than a year old at the time of writing).

-- Enums
CREATE TYPE "order_status" AS ENUM ('pending_payment', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled');
CREATE TYPE "payment_method" AS ENUM ('paypal', 'whatsapp');
CREATE TYPE "payment_status" AS ENUM ('created', 'captured');

-- Orders
ALTER TABLE "ORDENES"
  ADD COLUMN "status" "order_status",
  ADD COLUMN "paymentMethod" "payment_method" NOT NULL DEFAULT 'paypal',
  ADD COLUMN "exchangeRate" DECIMAL(12,4),
  ADD COLUMN "totalNio" DECIMAL(12,2),
  ADD COLUMN "deliveryAddress" TEXT,
  ADD COLUMN "contactPhone" TEXT,
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Legacy rows: prices were charged in USD and the exchange rate was not stored,
-- so córdoba totals are estimated with the rate the old code used when creating the order.
UPDATE "ORDENES" SET
  "status" = 'delivered',
  "paidAt" = "createdAt",
  "moneda" = COALESCE("moneda", 'USD'),
  "exchangeRate" = 36.5,
  "totalNio" = ROUND(("total"::numeric * 36.5), 2);

ALTER TABLE "ORDENES"
  ALTER COLUMN "status" SET NOT NULL,
  ALTER COLUMN "moneda" SET NOT NULL,
  ALTER COLUMN "totalNio" SET NOT NULL,
  ALTER COLUMN "orderId" DROP NOT NULL,
  ALTER COLUMN "total" TYPE DECIMAL(12,2) USING ROUND("total"::numeric, 2),
  ALTER COLUMN "paymentMethod" DROP DEFAULT,
  DROP COLUMN "estado";

CREATE INDEX "ORDENES_usuario_fk_createdAt_idx" ON "ORDENES"("usuario_fk", "createdAt");
CREATE INDEX "ORDENES_status_createdAt_idx" ON "ORDENES"("status", "createdAt");

-- Order lines: the amounts are in the order currency, so the "_usd" suffix goes away.
ALTER TABLE "ORDEN_ITEM" RENAME COLUMN "precio_unitario_usd" TO "precio_unitario";
ALTER TABLE "ORDEN_ITEM" RENAME COLUMN "subtotal_usd" TO "subtotal";
ALTER TABLE "ORDEN_ITEM"
  ALTER COLUMN "precio_unitario" TYPE DECIMAL(12,2) USING ROUND("precio_unitario"::numeric, 2),
  ALTER COLUMN "subtotal" TYPE DECIMAL(12,2) USING ROUND("subtotal"::numeric, 2);

-- Invoices
ALTER TABLE "Factura" ALTER COLUMN "total" TYPE DECIMAL(12,2) USING ROUND("total"::numeric, 2);

-- Reports keep the currency they were generated in (old ones are in USD)
ALTER TABLE "REPORTE_QUINCENAL" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';

-- Order status history
CREATE TABLE "OrderEvent" (
  "id" SERIAL NOT NULL,
  "orderId" INTEGER NOT NULL,
  "status" "order_status" NOT NULL,
  "note" TEXT,
  "actorId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId", "createdAt");
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ORDENES"("orden_pk") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "USUARIO"("usuario_pk") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "OrderEvent" ("orderId", "status", "note", "createdAt")
SELECT "orden_pk", 'delivered', 'Imported from the previous system', "createdAt" FROM "ORDENES";

-- PayPal payments
CREATE TABLE "Payment" (
  "id" SERIAL NOT NULL,
  "paypalOrderId" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "status" "payment_status" NOT NULL DEFAULT 'created',
  "amount" DECIMAL(12,2) NOT NULL,
  "exchangeRate" DECIMAL(12,4) NOT NULL,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "capturedAt" TIMESTAMP(3),
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Payment_paypalOrderId_key" ON "Payment"("paypalOrderId");
CREATE INDEX "Payment_userId_idx" ON "Payment"("userId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "USUARIO"("usuario_pk") ON DELETE RESTRICT ON UPDATE CASCADE;
