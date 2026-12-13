-- Track cart activity so idle carts can get one reminder email.
ALTER TABLE "CARRITO"
  ADD COLUMN "ultimaActividad" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "recordatorioEnviado" TIMESTAMP(3);

CREATE INDEX "CARRITO_recordatorioEnviado_ultimaActividad_idx" ON "CARRITO"("recordatorioEnviado", "ultimaActividad");
