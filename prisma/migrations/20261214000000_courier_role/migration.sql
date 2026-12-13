-- Couriers (role 3) deliver orders. An admin assigns one to each order.
INSERT INTO "ROL" ("rol_pk", "descripcion")
VALUES (3, 'Motorizado')
ON CONFLICT ("rol_pk") DO NOTHING;

ALTER TABLE "ORDENES" ADD COLUMN "courierId" INTEGER;

CREATE INDEX "ORDENES_courierId_status_idx" ON "ORDENES"("courierId", "status");

ALTER TABLE "ORDENES"
  ADD CONSTRAINT "ORDENES_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "USUARIO"("usuario_pk")
  ON DELETE SET NULL ON UPDATE CASCADE;
